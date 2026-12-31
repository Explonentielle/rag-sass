// Durée de chaque étape d'une réponse, affichée sous les réponses de l'onglet Tester (roadmap V2 P3.36).

/** Étapes de la recherche, en millisecondes ; absentes quand le corpus ne lit pas de documents. */
export interface SearchTimings {
  understand: number;
  search: number;
  /** null : étape sautée (lib/chat/answerSteps.ts). */
  sort: number | null;
}

/** Une réponse complète, en millisecondes mesurées sur le serveur ; la somme des étapes donne le total. */
export interface AnswerTimings {
  /** Accès, quota, historique, outils. */
  prepare: number;
  retrieval: SearchTimings | null;
  /** Du dernier envoi au modèle à son premier mot, outils compris. */
  firstWord: number;
  write: number;
  /** Le modèle réfléchit avant d'écrire (thinksBeforeWriting, lib/ai/openai.ts). */
  thinks: boolean;
  toolCalls: number;
}

/** Instants relevés par la route de chat, en millisecondes. */
export function answerTimings(
  at: { start: number; writing: number; firstWord: number | null; end: number },
  retrieval: SearchTimings | null,
  model: Pick<AnswerTimings, 'thinks' | 'toolCalls'>
): AnswerTimings {
  const firstWord = at.firstWord ?? at.end;
  const searching = retrieval ? retrieval.understand + retrieval.search + (retrieval.sort ?? 0) : 0;
  return {
    prepare: Math.max(0, at.writing - at.start - searching),
    retrieval,
    firstWord: firstWord - at.writing,
    write: at.end - firstWord,
    ...model,
  };
}

export interface TimingStep {
  label: string;
  detail: string;
  ms: number;
  skipped?: boolean;
  /** Étape faite par l'IA. */
  ai: boolean;
}

export function timingSteps(t: AnswerTimings): TimingStep[] {
  const tools = t.toolCalls > 0 ? `, ${t.toolCalls} outil${t.toolCalls > 1 ? 's' : ''} utilisé${t.toolCalls > 1 ? 's' : ''}` : '';
  return [
    { label: 'Préparation', detail: 'accès, historique, réglages', ms: t.prepare, ai: false },
    ...(t.retrieval
      ? [
          { label: 'Comprendre la question', detail: 'mots-clés et critères', ms: t.retrieval.understand, ai: true },
          { label: 'Chercher', detail: 'dans vos contenus', ms: t.retrieval.search, ai: false },
          { label: 'Trier les résultats', detail: 'écarter le hors sujet', ms: t.retrieval.sort ?? 0, ai: true, skipped: t.retrieval.sort === null },
        ]
      : []),
    { label: 'Commencer la réponse', detail: `${t.thinks ? 'avec' : 'sans'} réflexion${tools}`, ms: t.firstWord, ai: true },
    { label: 'Écrire la réponse', detail: 'du premier au dernier mot', ms: t.write, ai: true },
  ];
}

/** Attente avant le premier mot, puis durée totale. */
export function timingTotals(t: AnswerTimings): { firstWord: number; total: number } {
  const total = timingSteps(t).reduce((sum, s) => sum + s.ms, 0);
  return { firstWord: total - t.write, total };
}

/** « 1,2 s » ; « moins de 0,1 s » en dessous. */
export function formatSeconds(ms: number): string {
  if (ms < 50) return 'moins de 0,1 s';
  return `${(ms / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}
