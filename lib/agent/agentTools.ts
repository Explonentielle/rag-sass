import type { CorpusKind } from '@/lib/ai/corpusModels';

// Outils de l'agent d'un corpus privé (docs/roadmap.md items 84 et 85) :
// catalogue, libellés et règle d'activation. Chaque outil s'active ou se
// désactive dans l'onglet Capacités ; on mémorise les outils désactivés
// (`chatbots.agent_tools_disabled`), pour qu'un nouvel outil soit actif
// d'office. Sûr côté navigateur.

export type AgentToolId = 'lecture' | 'calculs' | 'dates' | 'champs' | 'tableaux' | 'actions' | 'comparaison';

export interface AgentToolDef {
  id: AgentToolId;
  label: string;
  description: string;
  /** Types de corpus qui le proposent. */
  kinds: CorpusKind[];
  /** Ne sert qu'avec des documents (sans objet pour un corpus « consignes seules »). */
  needsDocuments: boolean;
}

export const AGENT_TOOLS: AgentToolDef[] = [
  {
    id: 'lecture',
    label: 'Lecture de tous les documents',
    description:
      'Pour une question sur toute une série, l’assistant lit chaque document concerné au lieu de quelques extraits. Plusieurs crédits par question de ce type.',
    kinds: ['equipe', 'analyse'],
    needsDocuments: true,
  },
  {
    id: 'champs',
    label: 'Champs relevés',
    description: 'Répond à partir des champs déjà relevés dans chaque pièce, sans la relire : immédiat et presque gratuit.',
    kinds: ['analyse'],
    needsDocuments: true,
  },
  {
    id: 'calculs',
    label: 'Calculs et regroupements',
    description: 'Somme, moyenne, minimum, maximum, nombre, au total ou par période (mois, année), calculés exactement.',
    kinds: ['equipe', 'analyse'],
    needsDocuments: false,
  },
  {
    id: 'dates',
    label: 'Dates et durées',
    description: 'Écart entre deux dates, ancienneté, date d’échéance, jours ouvrés (fériés français déduits).',
    kinds: ['equipe', 'analyse'],
    needsDocuments: false,
  },
  {
    id: 'comparaison',
    label: 'Comparaison de documents',
    description: 'Ce qui change entre deux documents : deux versions d’un contrat, deux devis, deux bulletins.',
    kinds: ['equipe', 'analyse'],
    needsDocuments: true,
  },
  {
    id: 'tableaux',
    label: 'Tableaux enregistrés',
    description: 'Un résultat détaillé (par exemple mois par mois) enregistré en document dans la Bibliothèque, sur demande.',
    kinds: ['equipe', 'analyse'],
    needsDocuments: false,
  },
  {
    id: 'actions',
    label: 'Actions créées en lot',
    description: 'Crée plusieurs actions d’un coup, avec leur échéance (par exemple une par contrat qui expire), après votre confirmation.',
    kinds: ['equipe', 'analyse'],
    needsDocuments: false,
  },
];

export function isAgentToolId(value: unknown): value is AgentToolId {
  return typeof value === 'string' && AGENT_TOOLS.some((t) => t.id === value);
}

/** Outils proposés pour ce type de corpus (avant les choix de l'utilisateur). */
export function agentToolsForKind(kind: CorpusKind): AgentToolDef[] {
  return AGENT_TOOLS.filter((t) => t.kinds.includes(kind));
}

/**
 * Une demande classée par la reformulation (item 87) appelle-t-elle un outil
 * actif ? Si oui, le modèle est obligé d'en utiliser un au premier tour.
 */
export function intentNeedsTool(intent: 'aucun' | 'serie' | 'comparaison' | 'calcul', enabled: Set<AgentToolId>): boolean {
  if (intent === 'serie') return enabled.has('lecture') || enabled.has('champs');
  if (intent === 'comparaison') return enabled.has('comparaison');
  if (intent === 'calcul') return enabled.has('calculs') || enabled.has('dates');
  return false;
}

/**
 * Outils actifs : proposés pour ce type, non désactivés, et utiles (pas
 * d'outil de lecture sans documents). Un corpus de site n'en a aucun.
 */
export function enabledAgentTools(
  kind: CorpusKind,
  disabled: readonly string[] | null | undefined,
  useDocuments: boolean
): Set<AgentToolId> {
  const off = new Set(disabled ?? []);
  return new Set(
    agentToolsForKind(kind)
      .filter((t) => !off.has(t.id) && (useDocuments || !t.needsDocuments))
      .map((t) => t.id)
  );
}
