import type { ChatbotUseCase, DocumentFormat, OrgPlan } from '@/types/database';
import { PAPERWORK_DIGITIZER_ALLOWED_PLANS } from '@/lib/billing/plans';

// Un « corpus » (nom provisoire) est l'unique objet du produit : en base, une
// ligne de `chatbots`. Son modèle de départ (`use_case`) ne fait que pré-régler
// ce qu'il sait faire et quels onglets sa page affiche. Sûr côté navigateur.

export type CorpusKind = 'site' | 'equipe' | 'analyse';

export function corpusKind(useCase: ChatbotUseCase): CorpusKind {
  if (useCase === 'paperwork_digitizer') return 'analyse';
  if (useCase === 'second_cerveau') return 'equipe';
  return 'site';
}

export type CorpusModelId = 'site' | 'equipe' | 'analyse' | 'vierge';

export interface CorpusModel {
  id: CorpusModelId;
  kind: CorpusKind;
  useCase: ChatbotUseCase;
  label: string;
  /** Une ligne sous le titre de la carte. */
  tagline: string;
  /** Ce que le modèle pré-règle, en quelques puces. */
  features: string[];
  /** Paliers autorisés, null = tous. */
  allowedPlans: OrgPlan[] | null;
  /** Création de tâches à partir des réunions enregistrées, activée d'office. */
  taskCreation: boolean;
}

export const CORPUS_MODELS: CorpusModel[] = [
  {
    id: 'site',
    kind: 'site',
    useCase: 'site_widget',
    label: 'Chatbot de site',
    tagline: 'Répond à vos visiteurs, directement sur votre site web.',
    features: [
      'Widget à intégrer en une ligne de code',
      'Qualification des prospects et notification par email',
      'Statistiques et questions restées sans réponse',
    ],
    allowedPlans: null,
    taskCreation: false,
  },
  {
    id: 'equipe',
    kind: 'equipe',
    useCase: 'second_cerveau',
    label: 'Assistant',
    tagline: 'Retrouve vos documents, notes et enregistrements, pour vous ou votre équipe.',
    features: [
      'Notes vocales et enregistrements transcrits, interrogeables',
      'Actions à mener relevées dans vos enregistrements, avec rappel',
      "Jamais accessible depuis l'extérieur",
    ],
    allowedPlans: null,
    taskCreation: true,
  },
  {
    id: 'analyse',
    kind: 'analyse',
    useCase: 'paperwork_digitizer',
    label: 'Analyseur de documents',
    tagline: 'Extrait les informations clés de vos factures, devis, contrats ou plannings.',
    features: [
      'Champs extraits automatiquement pour chaque document',
      'Export CSV vers votre tableur ou votre comptabilité',
      'Questions en langage naturel sur l’ensemble des documents',
    ],
    allowedPlans: PAPERWORK_DIGITIZER_ALLOWED_PLANS,
    taskCreation: false,
  },
  {
    id: 'vierge',
    kind: 'equipe',
    useCase: 'second_cerveau',
    label: 'Corpus vierge',
    tagline: 'Aucune fonctionnalité activée : vous composez tout vous-même.',
    features: [
      'Privé par défaut, publiable sur votre site ensuite',
      'Capacités à activer une à une',
      'Pour un usage qui ne rentre dans aucun modèle',
    ],
    allowedPlans: null,
    taskCreation: false,
  },
];

export const KIND_LABELS: Record<CorpusKind, string> = {
  site: 'Site web',
  equipe: 'Assistant',
  analyse: 'Analyse de documents',
};

export function isCorpusKind(value: unknown): value is CorpusKind {
  return value === 'site' || value === 'equipe' || value === 'analyse';
}

export const DOCUMENT_FORMAT_LABELS: Record<DocumentFormat, string> = {
  facture: 'Facture',
  devis: 'Devis',
  bon_commande: 'Bon de commande',
  bon_livraison: 'Bon de livraison',
  note_frais: 'Note de frais',
  fiche_paie: 'Fiche de paie',
  contrat: 'Contrat',
  planning: 'Planning',
  libre: 'Libre',
};

// ---------------------------------------------------------------------------
// Onglets de la page d'un corpus : seuls ceux qui ont un sens pour son type.
// ---------------------------------------------------------------------------

export type CorpusTab =
  | 'utiliser'
  | 'connaissances'
  | 'comportement'
  | 'champs'
  | 'capacites'
  | 'widget'
  | 'leads'
  | 'statistiques'
  | 'conversations'
  | 'historique'
  | 'reglages';

export interface CorpusTabDef {
  id: CorpusTab;
  label: string;
}

export function corpusTabs(kind: CorpusKind): CorpusTabDef[] {
  if (kind === 'analyse') {
    // Ses champs sont relevés selon le type de document : « Champs à relever »
    // remplace Comportement (consignes du chat de questions comprises).
    return [
      { id: 'utiliser', label: 'Analyse' },
      { id: 'champs', label: 'Champs à relever' },
      { id: 'capacites', label: 'Capacités' },
      { id: 'conversations', label: 'Conversations' },
      { id: 'reglages', label: 'Réglages' },
    ];
  }
  if (kind === 'equipe') {
    // Assistant privé : peu de volume, statistiques et conversations tiennent
    // dans un seul onglet.
    return [
      { id: 'utiliser', label: 'Interroger' },
      { id: 'connaissances', label: 'Connaissances' },
      { id: 'comportement', label: 'Comportement' },
      { id: 'capacites', label: 'Capacités' },
      { id: 'historique', label: 'Historique' },
      { id: 'reglages', label: 'Réglages' },
    ];
  }
  return [
    { id: 'utiliser', label: 'Tester' },
    { id: 'connaissances', label: 'Connaissances' },
    { id: 'comportement', label: 'Comportement' },
    { id: 'capacites', label: 'Capacités' },
    { id: 'widget', label: 'Widget' },
    { id: 'leads', label: 'Leads et intégrations' },
    { id: 'statistiques', label: 'Statistiques' },
    { id: 'conversations', label: 'Conversations' },
    { id: 'reglages', label: 'Réglages' },
  ];
}

// Anciens liens (favoris, emails) vers un onglet regroupé ou renommé pour ce type.
const TAB_ALIASES: Partial<Record<CorpusTab, CorpusTab>> = {
  statistiques: 'historique',
  conversations: 'historique',
  comportement: 'champs',
};

/**
 * Onglet à afficher : celui demandé s'il existe pour ce type (ou celui qui
 * l'a remplacé). Par défaut, « Connaissances » tant qu'un corpus documentaire
 * est vide (c'est la première chose à faire), sinon le premier onglet.
 */
export function resolveCorpusTab(kind: CorpusKind, requested: unknown, hasDocuments: boolean): CorpusTab {
  const tabs = corpusTabs(kind);
  const match = tabs.find((t) => t.id === requested);
  if (match) return match.id;
  const alias =
    typeof requested === 'string' && Object.prototype.hasOwnProperty.call(TAB_ALIASES, requested)
      ? TAB_ALIASES[requested as CorpusTab]
      : undefined;
  if (alias && tabs.some((t) => t.id === alias)) return alias;
  if (!hasDocuments && tabs.some((t) => t.id === 'connaissances')) return 'connaissances';
  return tabs[0].id;
}
