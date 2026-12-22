import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { defaultTemplateForModel } from '@/lib/ai/prompts';
import { CORPUS_MODELS, corpusTypeOf, parseCapabilities, parseSections } from '@/lib/ai/corpusModels';
import { PLAN_CHATBOT_LIMITS, PLAN_LABELS, PAPERWORK_DIGITIZER_ALLOWED_PLANS } from '@/lib/billing/plans';
import type { ChatbotUseCase, CorpusTypeId, DocumentFormat, OrgPlan } from '@/types/database';

const USE_CASES: ChatbotUseCase[] = ['site_widget', 'second_cerveau', 'paperwork_digitizer'];
const DOCUMENT_FORMATS: DocumentFormat[] = [
  'facture',
  'devis',
  'bon_commande',
  'bon_livraison',
  'note_frais',
  'fiche_paie',
  'contrat',
  'planning',
  'libre',
];

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const organizationId: string | undefined = body?.organizationId;
  const name: string | undefined = body?.name?.trim();
  // Full prompt text, resolved client-side from either a default or a
  // custom (org-owned) template — the server doesn't need to distinguish.
  const systemPromptTemplate: string | undefined = body?.systemPromptTemplate?.trim();
  // Defaults true (current behavior: answers grounded in uploaded
  // documents). false = "prompt-only" chatbot, no retrieval at all — see
  // docs/roadmap.md item 23.
  const useDocuments: boolean = body?.useDocuments !== false;
  // 'site_widget' (défaut, rétrocompatible) = chatbot pensé pour être
  // embarqué sur un site public ; 'second_cerveau' = usage interne, pas de
  // widget/embed (docs/roadmap.md item 52).
  const useCaseInput: string | undefined = body?.useCase;
  const requestedUseCase: ChatbotUseCase = USE_CASES.includes(useCaseInput as ChatbotUseCase)
    ? (useCaseInput as ChatbotUseCase)
    : 'site_widget';
  // Visibilité choisie à la création (roadmap V2 P6.3) : public = widget, privé
  // = équipe ; un analyseur reste un analyseur.
  const useCase: ChatbotUseCase =
    requestedUseCase === 'paperwork_digitizer' || (body?.visibility !== 'public' && body?.visibility !== 'private')
      ? requestedUseCase
      : body.visibility === 'public'
        ? 'site_widget'
        : 'second_cerveau';
  // Digitaliseur de paperasse (docs/roadmap.md item 24) : format choisi à la
  // création, oriente l'extraction par document (lib/ai/openai.ts
  // extractDocumentFields). Sans valeur reconnue, retombe sur 'libre'
  // plutôt que de bloquer la création.
  const documentFormatInput: string | undefined = body?.documentFormat;
  const documentFormat: DocumentFormat = DOCUMENT_FORMATS.includes(documentFormatInput as DocumentFormat)
    ? (documentFormatInput as DocumentFormat)
    : 'libre';

  // Tâches relevées dans les réunions enregistrées : seulement pour un corpus
  // privé, et seulement si le modèle de départ le demande (docs/roadmap.md
  // item 76 : « Assistant d'équipe » oui, « Corpus vierge » non).
  // Capacités cochées à la création (roadmap V2 P6.3), chacune seulement pour sa
  // visibilité ; sans liste, l'ancien réglage des tâches est gardé.
  const capabilities = body?.capabilities === undefined ? null : parseCapabilities(body.capabilities);
  const isPrivate = useCase === 'second_cerveau';
  const allowTaskCreation = isPrivate && (capabilities ? capabilities.includes('taches') : body?.allowTaskCreation === true);
  const capabilityColumns = capabilities
    ? {
        allow_document_generation: isPrivate && capabilities.includes('documents_generes'),
        allow_lead_qualification: useCase === 'site_widget' && capabilities.includes('prospects'),
        allow_visitor_uploads: useCase === 'site_widget' && capabilities.includes('fichiers_visiteurs'),
      }
    : {};
  // Sections affichées choisies à la création ; jamais d'enregistrements sur un corpus public.
  const sections = parseSections(body?.sections)?.filter((s) => s !== 'vocal' || isPrivate) ?? null;

  // Type de corpus (roadmap V2 P6.1) : décide de ce que sa page affiche ; sans
  // valeur reconnue, déduit de la visibilité comme pour un corpus existant.
  const corpusTypeInput: unknown = body?.corpusType;
  const corpusType: CorpusTypeId =
    typeof corpusTypeInput === 'string' && CORPUS_MODELS.some((m) => m.id === corpusTypeInput)
      ? (corpusTypeInput as CorpusTypeId)
      : corpusTypeOf({ use_case: useCase });

  if (!organizationId || !name) {
    return NextResponse.json({ error: 'organizationId et name sont requis.' }, { status: 400 });
  }

  // Membership: the organization is only readable (RLS organizations_select)
  // by its members, so finding it below is the membership check. The insert
  // itself goes through the admin client (migration 0061: no direct insert),
  // so the plan cap below can't be bypassed.
  // Entitlement cap (docs/roadmap.md item 56): 1 chatbot on free/solo,
  // unlimited on pme/metier. Checked here rather than relying on RLS
  // since it depends on a cross-table count, not just membership.
  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .select('id, plan')
    .eq('id', organizationId)
    .single();
  if (orgError || !org) {
    return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 });
  }
  // postgrest-js's type inference for a bare single-column .select('plan')
  // doesn't narrow to the Row type here (pre-existing gap, see the same
  // pattern in app/api/chatbots/[id]/route.ts): annotate explicitly.
  const plan: OrgPlan = org.plan;

  // Premium entitlement (docs/roadmap.md item 24), checked at creation
  // since (unlike AI indexing) there's no later toggle to gate instead.
  if (useCase === 'paperwork_digitizer' && !PAPERWORK_DIGITIZER_ALLOWED_PLANS.includes(plan)) {
    return NextResponse.json(
      { error: "L'analyseur de documents nécessite le palier Pro, PME ou Métier." },
      { status: 403 }
    );
  }
  // Type de corpus réservé à certains paliers (le catalogue à partir du Pro, décision du 2026-12-21).
  const model = CORPUS_MODELS.find((m) => m.id === corpusType);
  if (model?.allowedPlans && !model.allowedPlans.includes(plan)) {
    return NextResponse.json(
      { error: `Le type « ${model.label} » est disponible à partir du palier ${PLAN_LABELS[model.allowedPlans[0]]}.` },
      { status: 403 }
    );
  }

  const chatbotLimit = PLAN_CHATBOT_LIMITS[plan];
  if (chatbotLimit !== null) {
    const { count, error: countError } = await supabase
      .from('chatbots')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId);
    if (countError) {
      const { message } = reportDbError('chatbot.count_failed', countError, { organizationId });
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if ((count ?? 0) >= chatbotLimit) {
      return NextResponse.json(
        {
          error: `Le palier ${PLAN_LABELS[plan]} est limité à ${chatbotLimit} corpus. Passez à un palier supérieur pour en créer davantage.`,
        },
        { status: 403 }
      );
    }
  }

  const { data, error } = await getAdminClient()
    .from('chatbots')
    .insert({
      organization_id: organizationId,
      name,
      system_prompt_template:
        systemPromptTemplate ||
        defaultTemplateForModel(corpusType).template,
      use_documents: useDocuments,
      use_case: useCase,
      document_format: useCase === 'paperwork_digitizer' ? documentFormat : null,
      allow_task_creation: allowTaskCreation,
      corpus_type: corpusType,
      ...(sections && { sections }),
      ...capabilityColumns,
      // chatbots.is_public defaults to true at the column level (migration
      // 0007, meant for 'site_widget': no extra step to start embedding).
      // Set explicitly here rather than relying on that default — it's
      // also the real server-side gate (lib/chat/publicChatAccess.ts
      // getAccessibleChatbot), not just a UI convenience.
      is_public: useCase === 'site_widget',
    })
    .select('id')
    .single();

  if (error) {
    const { message } = reportDbError('chatbot.create_failed', error, { organizationId });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ id: data.id }, { status: 201 });
}
