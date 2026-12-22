// Conversion des tokens consommés en crédits (docs/roadmap.md item 81).
// Sûr côté navigateur.
//
// 1 crédit ≈ 2,5 questions courantes (révision du 2026-11-29), appels annexes
// compris (reformulation de la question, tri des passages, réponse). Une
// question en consomme donc une fraction, comptée au centième. Les tokens de
// sortie pèsent OUTPUT_TOKEN_WEIGHT fois ceux d'entrée, le rapport de prix du
// modèle (gpt-5.6-luna : 0,20 $ / 1,20 $ par million). La pondération est
// fixe : un changement de modèle ne doit pas changer la consommation vue par
// le client, c'est la marge qui l'absorbe.
//
// Une question courante représente environ 12 000 tokens d'entrée et 700 de
// sortie sur l'ensemble des appels, soit ~16 000 tokens pondérés : avec
// 40 000 tokens pondérés par crédit, elle coûte ~0,4 crédit. À recalibrer
// avec les vraies valeurs de la table usage_events.

export const OUTPUT_TOKEN_WEIGHT = 6;
export const CREDIT_WEIGHTED_TOKENS = 40_000;
/** Coût minimal d'une question (même une salutation mobilise le modèle). */
export const MIN_QUESTION_CREDITS = 0.1;
/** Questions courantes couvertes par un crédit, pour l'affichage. */
export const QUESTIONS_PER_CREDIT = 2.5;

export type CreditedAction = 'question' | 'document' | 'tasks';

/**
 * Crédits d'une action, arrondis au centième supérieur. Une question coûte
 * au moins MIN_QUESTION_CREDITS ; les autres actions comptent leur
 * consommation réelle (0 si aucun appel au modèle).
 */
export function creditsForTokens(inputTokens: number, outputTokens: number, action: CreditedAction): number {
  const weighted = Math.max(0, inputTokens) + Math.max(0, outputTokens) * OUTPUT_TOKEN_WEIGHT;
  const credits = Math.ceil((weighted / CREDIT_WEIGHTED_TOKENS) * 100) / 100;
  return action === 'question' ? Math.max(MIN_QUESTION_CREDITS, credits) : credits;
}

// Dictée (roadmap V2 P6.10) : gpt-transcribe coûte 0,0045 $ la minute (whisper-1 : 0,006 $), un crédit ~0,008 $ de modèle (40 000 tokens à 0,20 $ le million).
export const DICTATION_CREDITS_PER_MINUTE = 0.75;
/** Coût minimal d'une dictée : l'appel est facturé même pour deux secondes. */
export const MIN_DICTATION_CREDITS = 0.02;

/** Crédits d'une dictée d'après sa durée, arrondis au centième supérieur ; 0 sans audio. */
export function creditsForDictation(audioSeconds: number): number {
  if (!(audioSeconds > 0)) return 0;
  const credits = Math.ceil(((audioSeconds / 60) * DICTATION_CREDITS_PER_MINUTE) * 100) / 100;
  return Math.max(MIN_DICTATION_CREDITS, credits);
}

export const USAGE_ALERT_THRESHOLDS = [80, 100] as const;

/**
 * Seuils d'alerte atteints avec `used` crédits consommés. Atteints plutôt que
 * franchis : une alerte dont l'email a échoué est retentée à la consommation
 * suivante (lib/billing/usage.ts, une seule par seuil et par mois).
 */
export function reachedThresholds(used: number, limit: number | null): number[] {
  if (limit === null || limit <= 0) return [];
  return USAGE_ALERT_THRESHOLDS.filter((t) => used >= (limit * t) / 100);
}

/** Part du quota consommée, plafonnée à 100 pour l'affichage. */
export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

/** Affichage d'un nombre de crédits : au plus une décimale. */
export function formatCredits(value: number): string {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}

/** Taille lisible d'un fichier ou d'un espace de stockage (item 100) : Ko, Mo ou Go, au plus une décimale. */
export function formatBytes(bytes: number): string {
  const units = ['octets', 'Ko', 'Mo', 'Go'];
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: unit === 0 ? 0 : 1 })} ${units[unit]}`;
}

/** Nombre approximatif de questions courantes couvertes par un quota. */
export function approxQuestions(credits: number): number {
  return Math.round(credits * QUESTIONS_PER_CREDIT);
}
