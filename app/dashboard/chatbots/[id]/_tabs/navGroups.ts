import { corpusTabs, type CorpusKind, type CorpusTab } from '@/lib/ai/corpusModels';

// Regroupement des onglets à l'affichage seulement (refonte P6.6) : les
// identifiants, les adresses (?tab=...) et resolveCorpusTab restent ceux de
// lib/ai/corpusModels.ts. Le parcours d'abord (connaissances, essai,
// installation, suivi), les réglages ensuite.

export interface CorpusNavGroup {
  id: string;
  label: string;
  tabs: { id: CorpusTab; label: string }[];
}

const SUB_LABELS: Partial<Record<CorpusTab, string>> = {
  statistiques: 'Statistiques',
  conversations: 'Conversations',
  comportement: 'Comportement',
  champs: 'Champs à relever',
  capacites: 'Capacités',
  leads: 'Prospects et intégrations',
  reglages: 'Général',
};

const GROUPS: Record<CorpusKind, { id: string; label: string; tabs: CorpusTab[] }[]> = {
  site: [
    { id: 'apercu', label: 'Aperçu', tabs: ['apercu'] },
    { id: 'connaissances', label: 'Connaissances', tabs: ['connaissances'] },
    { id: 'tester', label: 'Tester', tabs: ['utiliser'] },
    { id: 'personnaliser', label: 'Personnaliser', tabs: ['apparence'] },
    { id: 'installer', label: 'Installer', tabs: ['widget'] },
    { id: 'suivi', label: 'Suivi', tabs: ['statistiques', 'conversations', 'prospects'] },
    { id: 'reglages', label: 'Réglages', tabs: ['comportement', 'capacites', 'leads', 'reglages'] },
  ],
  equipe: [
    { id: 'apercu', label: 'Aperçu', tabs: ['apercu'] },
    { id: 'connaissances', label: 'Connaissances', tabs: ['connaissances'] },
    { id: 'interroger', label: 'Interroger', tabs: ['utiliser'] },
    { id: 'historique', label: 'Historique', tabs: ['historique'] },
    { id: 'reglages', label: 'Réglages', tabs: ['comportement', 'capacites', 'reglages'] },
  ],
  analyse: [
    { id: 'analyse', label: 'Analyse', tabs: ['utiliser'] },
    { id: 'conversations', label: 'Conversations', tabs: ['conversations'] },
    { id: 'reglages', label: 'Réglages', tabs: ['champs', 'capacites', 'reglages'] },
  ],
};

/** Groupes du type, limités aux onglets qui existent vraiment pour lui. */
export function corpusNavGroups(kind: CorpusKind): CorpusNavGroup[] {
  const available = new Map(corpusTabs(kind).map((t) => [t.id, t.label]));
  return GROUPS[kind]
    .map((g) => ({
      id: g.id,
      label: g.label,
      tabs: g.tabs
        .filter((id) => available.has(id))
        .map((id) => ({ id, label: SUB_LABELS[id] ?? available.get(id) ?? id })),
    }))
    .filter((g) => g.tabs.length > 0);
}
