// Conversion des tokens consommés en crédits (docs/roadmap.md item 81).
// Sûr côté navigateur.
//
// 1 crédit ≈ une question courante, appels annexes compris (reformulation de
// la question, tri des passages, réponse). Les tokens de sortie pèsent
// OUTPUT_TOKEN_WEIGHT fois ceux d'entrée, le rapport de prix du modèle
// (gpt-5.6-luna : 0,20 $ / 1,20 $ par million). La pondération est fixe : un
// changement de modèle ne doit pas changer la consommation vue par le
// client, c'est la marge qui l'absorbe.
//
// CREDIT_WEIGHTED_TOKENS est une estimation (une question courante : environ
// 12 000 tokens d'entrée et 700 de sortie sur l'ensemble des appels), à
// recalibrer avec les vraies valeurs de la table usage_events.

export const OUTPUT_TOKEN_WEIGHT = 6;
export const CREDIT_WEIGHTED_TOKENS = 20_000;

export type CreditedAction = 'question' | 'document' | 'tasks';

/**
 * Crédits d'une action. Une question coûte toujours au moins 1 crédit ;
 * les autres actions comptent leur consommation réelle, arrondie au crédit
 * supérieur (0 si aucun appel au modèle).
 */
export function creditsForTokens(inputTokens: number, outputTokens: number, action: CreditedAction): number {
  const weighted = Math.max(0, inputTokens) + Math.max(0, outputTokens) * OUTPUT_TOKEN_WEIGHT;
  const credits = Math.ceil(weighted / CREDIT_WEIGHTED_TOKENS);
  return action === 'question' ? Math.max(1, credits) : credits;
}

export const USAGE_ALERT_THRESHOLDS = [80, 100] as const;

/** Seuils d'alerte franchis en passant de `before` à `after` crédits consommés. */
export function crossedThresholds(before: number, after: number, limit: number | null): number[] {
  if (limit === null || limit <= 0) return [];
  return USAGE_ALERT_THRESHOLDS.filter((t) => {
    const mark = (limit * t) / 100;
    return before < mark && after >= mark;
  });
}

/** Part du quota consommée, plafonnée à 100 pour l'affichage. */
export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}
