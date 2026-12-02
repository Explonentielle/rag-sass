import { AsyncLocalStorage } from 'node:async_hooks';

// Compteur de consommation d'une action (docs/roadmap.md item 81). Chaque
// appel au modèle (lib/openai.ts) ajoute ses tokens au compteur de l'action
// en cours, sans avoir à faire remonter les chiffres à travers toutes les
// fonctions. Serveur uniquement.

export interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
  /** Part de inputTokens servie par le cache de prompt d'OpenAI (item 92) : mesurée, pas encore déduite des crédits. */
  cachedInputTokens: number;
}

const storage = new AsyncLocalStorage<UsageTotals>();

/** Exécute `fn` avec un compteur neuf ; le lire ensuite avec currentUsage(). */
export function withUsageMeter<T>(fn: () => T): T {
  return storage.run({ inputTokens: 0, outputTokens: 0, audioSeconds: 0, cachedInputTokens: 0 }, fn);
}

/** Compteur de l'action en cours, ou null hors d'une action mesurée. */
export function currentUsage(): UsageTotals | null {
  return storage.getStore() ?? null;
}

export function recordTokenUsage(
  usage:
    | { prompt_tokens?: number | null; completion_tokens?: number | null; cached_tokens?: number | null }
    | null
    | undefined
): void {
  const totals = storage.getStore();
  if (!totals || !usage) return;
  totals.inputTokens += usage.prompt_tokens ?? 0;
  totals.outputTokens += usage.completion_tokens ?? 0;
  totals.cachedInputTokens += usage.cached_tokens ?? 0;
}

export function recordAudioSeconds(seconds: number | null | undefined): void {
  const totals = storage.getStore();
  if (!totals || !seconds || seconds < 0) return;
  totals.audioSeconds += seconds;
}
