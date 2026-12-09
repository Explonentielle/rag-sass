import type { ChatbotUseCase, CorpusTypeId, DocumentFormat, OrgPlan } from '@/types/database';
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

// Type de corpus (roadmap V2 P6.1, colonne `corpus_type`), choisi à la
// création : il pré-règle le comportement et décide des sections affichées.
// L'identifiant sert aussi de clé aux comportements de départ (lib/ai/prompts.ts) ;
// « vierge » n'est plus proposé à la création, gardé pour ces comportements.
export type CorpusModelId = CorpusTypeId | 'vierge';

/** Sections de l'onglet Connaissances, affichées selon le type du corpus. */
export type KnowledgeSection = 'catalogue' | 'pages' | 'documents' | 'vocal' | 'connecteurs' | 'indexation_ia';

export const ALL_KNOWLEDGE_SECTIONS: KnowledgeSection[] = ['catalogue', 'pages', 'documents', 'vocal', 'connecteurs', 'indexation_ia'];

/** Déclinaison d'un catalogue, choisie à la création : modèle de champs et comportement de départ. */
export interface CatalogVariant {
  id: 'voyage' | 'materiaux' | 'catalogue';
  label: string;
  templateId: string;
}

export interface CorpusModel {
  id: CorpusTypeId;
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
  /** Ce que l'onglet Connaissances affiche ; le reste est derrière « Afficher tous les réglages ». */
  sections: KnowledgeSection[];
  variants?: CatalogVariant[];
}

export const CORPUS_MODELS: CorpusModel[] = [
  {
    id: 'catalogue',
    kind: 'site',
    useCase: 'site_widget',
    label: 'Catalogue produits',
    tagline: 'Répond à vos clients à partir de votre catalogue : prix, caractéristiques, disponibilité.',
    features: [
      'Import de catalogue (CSV, Excel, JSON), réimport des seuls produits modifiés',
      'Recherche par critères : budget, dimensions, lieu, « le moins cher »',
      'Widget pour votre site, prospects et questions sans réponse',
    ],
    allowedPlans: null,
    taskCreation: false,
    sections: ['catalogue', 'pages', 'documents'],
    variants: [
      { id: 'voyage', label: 'Voyage (séjours, circuits, croisières)', templateId: 'catalogue-voyage' },
      { id: 'materiaux', label: 'Matériaux et produits techniques', templateId: 'catalogue-materiaux' },
      { id: 'catalogue', label: 'Autre catalogue', templateId: 'catalogue-conseil' },
    ],
  },
  {
    id: 'site',
    kind: 'site',
    useCase: 'site_widget',
    label: 'Site et FAQ',
    tagline: 'Répond à vos visiteurs à partir des pages de votre site et de vos documents.',
    features: [
      'Widget à intégrer en une ligne de code',
      'Qualification des prospects et notification par email',
      'Statistiques et questions restées sans réponse',
    ],
    allowedPlans: null,
    taskCreation: false,
    sections: ['pages', 'documents', 'indexation_ia'],
  },
  {
    id: 'equipe',
    kind: 'equipe',
    useCase: 'second_cerveau',
    label: 'Documents internes',
    tagline: 'Retrouve vos procédures, contrats et notes, pour vous ou votre équipe.',
    features: [
      'Documents, Google Drive, OneDrive, Notion, Dropbox',
      'Enregistrements de réunions transcrits, actions avec rappel',
      "Jamais accessible depuis l'extérieur",
    ],
    allowedPlans: null,
    taskCreation: true,
    sections: ['documents', 'connecteurs', 'vocal', 'pages', 'indexation_ia'],
  },
  {
    id: 'analyse',
    kind: 'analyse',
    useCase: 'paperwork_digitizer',
    label: 'Analyse de documents',
    tagline: 'Extrait les informations clés de vos factures, devis, contrats ou plannings.',
    features: [
      'Champs extraits automatiquement pour chaque document',
      'Export CSV vers votre tableur ou votre comptabilité',
      'Questions en langage naturel sur l’ensemble des documents',
    ],
    allowedPlans: PAPERWORK_DIGITIZER_ALLOWED_PLANS,
    taskCreation: false,
    sections: ['documents'],
  },
];

export function corpusModel(type: CorpusTypeId): CorpusModel {
  return CORPUS_MODELS.find((m) => m.id === type) ?? CORPUS_MODELS[1];
}

/**
 * Type d'un corpus : la colonne `corpus_type`, sinon (avant la migration 0053)
 * déduit de sa visibilité, et « catalogue » dès que des champs de catalogue
 * sont réglés.
 */
export function corpusTypeOf(chatbot: {
  use_case: ChatbotUseCase;
  corpus_type?: CorpusTypeId | null;
  catalog_fields?: unknown;
}): CorpusTypeId {
  if (chatbot.corpus_type) return chatbot.corpus_type;
  const kind = corpusKind(chatbot.use_case);
  if (kind === 'analyse') return 'analyse';
  if (chatbot.catalog_fields) return 'catalogue';
  return kind;
}

/** Sections de l'onglet Connaissances affichées d'office pour ce corpus. */
export function knowledgeSections(type: CorpusTypeId, extra: readonly string[] = []): KnowledgeSection[] {
  const shown = new Set<string>([...corpusModel(type).sections, ...extra]);
  return ALL_KNOWLEDGE_SECTIONS.filter((s) => shown.has(s));
}

export const CORPUS_TYPE_LABELS: Record<CorpusTypeId, string> = {
  catalogue: 'Catalogue produits',
  site: 'Site et FAQ',
  equipe: 'Documents internes',
  analyse: 'Analyse de documents',
};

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
