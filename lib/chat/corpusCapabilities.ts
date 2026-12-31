import type { CalendarBooking, CalendarProvider, ChatbotUseCase, OrgPlan, SourceRefreshFrequency } from '@/types/database';
import { corpusKind, type CorpusTab } from '@/lib/ai/corpusModels';
import { enabledAgentTools } from '@/lib/agent/agentTools';
import {
  AI_INDEXING_ALLOWED_PLANS,
  AUDIO_TRANSCRIPTION_ALLOWED_PLANS,
  CONNECTORS_ALLOWED_PLANS,
  DOCUMENT_AGENT_ALLOWED_PLANS,
  GENERATED_DOCS_ALLOWED_PLANS,
  LEAD_WEBHOOK_ALLOWED_PLANS,
  PLAN_ORDER,
  PRODUCT_CARDS_ALLOWED_PLANS,
  VISITOR_FILE_ANALYSIS_ALLOWED_PLANS,
} from '@/lib/billing/plans';

// Vue d'ensemble des capacités d'un corpus : ce qu'il sait faire, ce qui est
// activé, ce que le palier ne permet pas encore. Chaque capacité renvoie vers
// l'onglet où elle se règle. Sûr côté navigateur.

export type CapabilityStatus = 'active' | 'inactive' | 'locked';

export interface Capability {
  id: string;
  label: string;
  description: string;
  status: CapabilityStatus;
  /** Palier le plus bas qui l'inclut, quand le palier actuel ne l'inclut pas. */
  requiredPlan?: OrgPlan;
  /** Onglet où la régler ; null si elle se règle dans l'onglet Capacités. */
  tab: CorpusTab | null;
}

export interface CapabilityInput {
  use_case: ChatbotUseCase;
  use_documents: boolean;
  allow_email_tool: boolean;
  allow_task_creation: boolean;
  use_ai_indexing: boolean;
  source_refresh: SourceRefreshFrequency;
  allow_lead_qualification: boolean;
  lead_webhook_url: string | null;
  allow_visitor_uploads: boolean;
  /** Absent avant la migration 0059. */
  allow_visitor_dictation?: boolean;
  analyze_visitor_files: boolean;
  /** Fiches produit sous les réponses (migration 0062), activées par défaut. */
  show_product_cards?: boolean;
  calendar_provider: CalendarProvider | null;
  /** « request » par défaut : demande transmise au propriétaire. */
  calendar_booking?: CalendarBooking;
  generated_auto_memory: boolean;
  allow_document_generation: boolean;
  generated_auto_email: string | null;
  /** Outils de l'agent désactivés ; absent avant la migration 0044. */
  agent_tools_disabled?: string[] | null;
}

function gated(plan: OrgPlan | null, allowed: OrgPlan[], on: boolean): Pick<Capability, 'status' | 'requiredPlan'> {
  if (!plan || !allowed.includes(plan)) return { status: 'locked', requiredPlan: PLAN_ORDER.find((p) => allowed.includes(p)) };
  return { status: on ? 'active' : 'inactive' };
}

export function listCapabilities(c: CapabilityInput, plan: OrgPlan | null): Capability[] {
  const kind = corpusKind(c.use_case);
  const caps: Capability[] = [];

  if (kind === 'analyse') {
    caps.push(
      {
        id: 'extraction',
        label: 'Extraction des informations',
        description: 'Les champs clés de chaque document ajouté sont relevés automatiquement.',
        status: 'active',
        tab: 'utiliser',
      },
      {
        id: 'export',
        label: 'Export CSV',
        description: 'Toutes les informations extraites dans un tableau, pour votre tableur ou votre comptabilité.',
        status: 'active',
        tab: 'utiliser',
      }
    );
  }

  // Un corpus de site ne rédige pas de documents pour ses visiteurs : la
  // capacité ne concerne que les corpus privés.
  if (kind !== 'site') {
    caps.push({
      id: 'generated_docs',
      label: 'Documents générés',
      description:
        'Depuis le chat, demandez un compte rendu, un courrier ou une synthèse : il est enregistré dans la Bibliothèque.',
      ...gated(plan, GENERATED_DOCS_ALLOWED_PLANS, c.allow_document_generation),
      tab: null,
    });
  }

  // Un analyseur répond toujours à partir de ses documents : rien à régler.
  if (kind !== 'analyse') {
    caps.push({
      id: 'documents',
      label: 'Réponses fondées sur vos documents',
      description: 'Les réponses s’appuient sur les documents du corpus et citent leurs sources.',
      status: c.use_documents ? 'active' : 'inactive',
      tab: 'comportement',
    });
  }

  // Outils de l'agent (docs/roadmap.md items 84 et 85) : corpus privés, un
  // interrupteur par outil dans la carte.
  if (kind !== 'site') {
    const enabledTools = enabledAgentTools(kind, c.agent_tools_disabled, kind === 'analyse' || c.use_documents);
    caps.push({
      id: 'agent_tools',
      label: 'Outils du corpus',
      description:
        'Lecture de tous les documents, calculs, dates, comparaisons, tableaux et actions : le corpus s’en sert quand une question le demande. Une question qui relit beaucoup de documents consomme plusieurs crédits.',
      ...gated(plan, DOCUMENT_AGENT_ALLOWED_PLANS, enabledTools.size > 0),
      tab: null,
    });
  }

  if (kind !== 'analyse') {
    caps.push(
      {
        id: 'email',
        label: kind === 'site' ? 'Notifications par email' : "Envoi d'emails",
        description:
          kind === 'site'
            ? 'Vous êtes prévenu par email des demandes de rappel, des prospects et des fichiers reçus.'
            : 'Le corpus vous transmet par email une demande de rappel ou un message important.',
        status: c.allow_email_tool ? 'active' : 'inactive',
        tab: kind === 'site' ? 'leads' : 'comportement',
      },
      {
        id: 'ai_indexing',
        label: 'Lecture approfondie par l’IA',
        description: 'Les documents mal mis en forme sont remis au propre avant d’être lus.',
        ...gated(plan, AI_INDEXING_ALLOWED_PLANS, c.use_ai_indexing),
        tab: 'connaissances',
      },
      {
        id: 'source_refresh',
        label: 'Actualisation des pages web',
        description: 'Les pages de votre site ajoutées au corpus sont relues régulièrement et mises à jour.',
        status: c.source_refresh !== 'off' ? 'active' : 'inactive',
        tab: 'connaissances',
      }
    );
  }

  if (kind === 'equipe') {
    caps.push(
      {
        id: 'transcription',
        label: 'Enregistrements vocaux',
        description: 'Enregistrez une note vocale, un appel ou une réunion depuis le navigateur : c’est transcrit et devient interrogeable.',
        ...gated(plan, AUDIO_TRANSCRIPTION_ALLOWED_PLANS, true),
        tab: 'connaissances',
      },
      {
        id: 'tasks',
        label: 'Actions issues des enregistrements',
        description: 'Les actions mentionnées dans un enregistrement vocal rejoignent votre page Actions, avec rappel par email.',
        status: c.allow_task_creation ? 'active' : 'inactive',
        tab: null,
      },
      {
        id: 'calendar',
        label: 'Agenda (bientôt)',
        description:
          'Le corpus consulte vos disponibilités et, si le compte l’autorise, crée des rendez-vous à votre demande, après confirmation.',
        ...gated(plan, CONNECTORS_ALLOWED_PLANS, !!c.calendar_provider),
        tab: null,
      }
    );
  }

  if (kind === 'site') {
    caps.push(
      {
        id: 'lead_qualification',
        label: 'Qualification des prospects',
        description: 'Le widget qualifie les visiteurs intéressés et vous prévient des plus prometteurs.',
        status: c.allow_lead_qualification ? 'active' : 'inactive',
        tab: 'leads',
      },
      {
        id: 'webhook',
        label: 'Envoi vers votre CRM',
        description: 'Chaque nouveau prospect est transmis à votre CRM, à Zapier ou à Make.',
        ...gated(plan, LEAD_WEBHOOK_ALLOWED_PLANS, !!c.lead_webhook_url),
        tab: 'leads',
      },
      {
        id: 'calendar',
        label: 'Agenda et rendez-vous (bientôt)',
        description:
          c.calendar_booking === 'book'
            ? 'Le widget vérifie vos disponibilités et réserve les rendez-vous directement dans votre agenda.'
            : 'Le widget vérifie vos disponibilités et vous transmet les demandes de rendez-vous, que vous confirmez.',
        ...gated(plan, CONNECTORS_ALLOWED_PLANS, !!c.calendar_provider),
        tab: null,
      },
      {
        id: 'visitor_uploads',
        label: 'Fichiers des visiteurs',
        description: 'Les visiteurs peuvent joindre un document à leur message.',
        status: c.allow_visitor_uploads ? 'active' : 'inactive',
        tab: null,
      },
      {
        id: 'visitor_file_reading',
        label: 'Lecture des fichiers reçus',
        description: 'Le widget lit le document joint par le visiteur pour lui répondre.',
        ...gated(plan, VISITOR_FILE_ANALYSIS_ALLOWED_PLANS, c.analyze_visitor_files),
        tab: null,
      },
      {
        id: 'visitor_dictation',
        label: 'Dictée vocale des visiteurs',
        description: 'Les visiteurs peuvent dicter leur question au micro, décomptée sur vos crédits.',
        status: c.allow_visitor_dictation ? 'active' : 'inactive',
        tab: null,
      },
      {
        id: 'product_cards',
        label: 'Fiches produit',
        description: 'Les produits cités par une réponse s’affichent en cartes, avec image, prix et lien.',
        ...gated(plan, PRODUCT_CARDS_ALLOWED_PLANS, c.show_product_cards !== false),
        tab: null,
      }
    );
  }

  return caps;
}
