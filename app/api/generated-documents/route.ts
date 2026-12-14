import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { GENERATED_DOCS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { draftDocument, embedText } from '@/lib/ai/openai';
import { hybridSearch } from '@/lib/rag/elasticsearch';
import { createGeneratedDocument } from '@/lib/documents/generatedDocuments';
import { formatDue, isTaskOverdue, normalizeTime } from '@/lib/tasks/taskDates';
import { checkQuota, recordUsageEvent } from '@/lib/billing/usage';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { reportError } from '@/lib/reportError';
import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessToken } from '@/lib/connectors/connections';
import { notionPageMarkdown } from '@/lib/connectors/connectorSources';
import { parseNotionId } from '@/lib/connectors/notionIds';
import { splitChatTables } from '@/lib/documents/markdownBlocks';

export const maxDuration = 120;

const MAX_PROMPT_CHARS = 4000;
// Réponse du chat contenant un tableau, enregistrée telle quelle.
const MAX_TABLE_CHARS = 30_000;

// Crée un document généré : rédigé par le modèle à partir d'une demande (et
// des documents d'un corpus si l'un est choisi), ou construit à partir de la
// liste de tâches en cours.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const org = await getCurrentOrg();
  if (!org) return NextResponse.json({ error: 'Aucune organisation active.' }, { status: 400 });
  if (!GENERATED_DOCS_ALLOWED_PLANS.includes(org.plan)) {
    return NextResponse.json({ error: 'Les documents générés sont inclus à partir du palier Solo.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const mode = body?.mode;

  try {
    if (mode === 'tasks') {
      const { id } = await createGeneratedDocument(supabase, {
        organizationId: org.id,
        chatbotId: null,
        createdBy: user.id,
        ...(await buildTaskListDocument(supabase, org.id)),
        origin: 'tasks',
      });
      return NextResponse.json({ id });
    }

    // Tableau d'une réponse du chat (item 87, bouton « Enregistrer ce tableau ») :
    // enregistré tel quel, sans appel au modèle.
    if (mode === 'table') {
      const content = typeof body?.content === 'string' ? body.content.trim() : '';
      if (!content || content.length > MAX_TABLE_CHARS || !splitChatTables(content).some((s) => s.type === 'table')) {
        return NextResponse.json({ error: 'Aucun tableau à enregistrer.' }, { status: 400 });
      }
      const chatbotIdInput = typeof body?.chatbotId === 'string' ? body.chatbotId : '';
      const { data: chatbot } = await supabase
        .from('chatbots')
        .select('id, organization_id, allow_document_generation')
        .eq('id', chatbotIdInput)
        .maybeSingle();
      if (!chatbot || chatbot.organization_id !== org.id) {
        return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
      }
      if (!chatbot.allow_document_generation) {
        return NextResponse.json(
          { error: 'La création de documents est désactivée pour ce corpus (onglet Capacités).' },
          { status: 403 }
        );
      }
      const title = (typeof body?.title === 'string' ? body.title.trim() : '').slice(0, 200) || 'Tableau';
      const { id } = await createGeneratedDocument(supabase, {
        organizationId: org.id,
        chatbotId: chatbot.id,
        createdBy: user.id,
        title,
        content,
        origin: 'chat',
      });
      return NextResponse.json({ id });
    }

    if (mode !== 'prompt') return NextResponse.json({ error: 'Type de création inconnu.' }, { status: 400 });

    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) return NextResponse.json({ error: 'Décrivez le document à rédiger.' }, { status: 400 });
    if (prompt.length > MAX_PROMPT_CHARS) {
      return NextResponse.json({ error: `Demande trop longue (${MAX_PROMPT_CHARS} caractères au maximum).` }, { status: 400 });
    }

    const { data: billing } = await supabase.from('organizations').select('overage_mode').eq('id', org.id).single();
    const { blocked } = await checkQuota(supabase, {
      organizationId: org.id,
      plan: org.plan,
      overageMode: billing?.overage_mode ?? 'block',
    });
    if (blocked) return NextResponse.json({ error: 'Quota de crédits atteint pour ce mois.' }, { status: 402 });

    // Corpus source facultatif : ses passages pertinents nourrissent la rédaction.
    let chatbotId: string | null = null;
    if (typeof body?.chatbotId === 'string' && body.chatbotId) {
      const { data: chatbot } = await supabase
        .from('chatbots')
        .select('id, organization_id, allow_document_generation')
        .eq('id', body.chatbotId)
        .single();
      if (!chatbot || chatbot.organization_id !== org.id) {
        return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
      }
      if (!chatbot.allow_document_generation) {
        return NextResponse.json(
          { error: 'La création de documents est désactivée pour ce corpus (onglet Capacités).' },
          { status: 403 }
        );
      }
      chatbotId = chatbot.id;
    }

    // Modèle Notion facultatif (page ou modèle de base) : sa structure guide la rédaction.
    let model: string | null = null;
    if (typeof body?.notionModel === 'string' && body.notionModel.trim()) {
      const pageId = parseNotionId(body.notionModel);
      if (!pageId) return NextResponse.json({ error: 'Lien ou identifiant de modèle Notion illisible.' }, { status: 400 });
      const token = await getAccessToken(getAdminClient(), org.id, 'notion', 'files_read');
      model = await notionPageMarkdown(token, pageId);
      if (!model) {
        return NextResponse.json(
          { error: 'Ce modèle Notion est vide ou n’est pas partagé avec Corpus.ai.' },
          { status: 400 }
        );
      }
    }

    const { draft, usage } = await withUsageMeter(async () => {
      const chunks = chatbotId
        ? await hybridSearch({
            organizationId: org.id,
            chatbotId,
            queryText: prompt,
            queryEmbedding: await embedText(prompt),
            maxChunks: 12,
          })
        : [];
      return { draft: await draftDocument(prompt, chunks, model), usage: currentUsage() };
    });
    await recordUsageEvent({ organizationId: org.id, chatbotId, kind: 'document', usage });
    if (!draft) {
      return NextResponse.json({ error: "La rédaction n'a pas abouti. Reformulez la demande ou réessayez." }, { status: 502 });
    }

    const { id } = await createGeneratedDocument(supabase, {
      organizationId: org.id,
      chatbotId,
      createdBy: user.id,
      title: draft.title,
      content: draft.content,
      origin: 'manual',
    });
    return NextResponse.json({ id });
  } catch (err) {
    const { message } = reportError('generated_doc.create_failed', err, { orgId: org.id });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function buildTaskListDocument(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string
): Promise<{ title: string; content: string }> {
  const { data } = await supabase
    .from('tasks')
    .select('title, description, due_date, due_time, priority')
    .eq('organization_id', organizationId)
    .eq('status', 'pending')
    .order('due_date', { ascending: true, nullsFirst: false });
  const tasks = data ?? [];

  const line = (t: (typeof tasks)[number]) => {
    const due = t.due_date ? ` (échéance : ${formatDue(t.due_date, normalizeTime(t.due_time))})` : '';
    const flag = t.priority === 'high' ? ' **priorité haute**' : '';
    const detail = t.description ? ` : ${t.description.replace(/\s+/g, ' ')}` : '';
    return `- ${t.title}${due}${flag}${detail}`;
  };
  const overdue = tasks.filter((t) => isTaskOverdue(t.due_date, t.due_time));
  const rest = tasks.filter((t) => !overdue.includes(t));
  const today = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' });

  const sections = [
    `${tasks.length} action${tasks.length > 1 ? 's' : ''} en cours au ${today}.`,
    overdue.length ? `## En retard\n\n${overdue.map(line).join('\n')}` : '',
    rest.length ? `## À faire\n\n${rest.map(line).join('\n')}` : '',
    tasks.length === 0 ? 'Aucune action en cours.' : '',
  ].filter(Boolean);

  return { title: `Plan d’actions du ${today}`, content: sections.join('\n\n') };
}
