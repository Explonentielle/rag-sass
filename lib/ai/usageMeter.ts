import { AsyncLocalStorage } from 'node:async_hooks';

// Compteur de consommation d'une action (docs/roadmap.md item 81). Chaque
// appel au modèle (lib/ai/openai.ts) ajoute ses tokens au compteur de l'action
// en cours, sans avoir à faire remonter les chiffres à travers toutes les
// fonctions. Serveur uniquement.

export interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
  /** Part de inputTokens servie par le cache de prompt d'OpenAI (item 92) : mesurée, pas encore déduite des crédits. */
  cachedInputTokens: number;
  /** Part de inputTokens écrite dans ce cache (facturée 1,25 fois le prix d'entrée chez OpenAI) : mesurée seulement. */
  cacheWriteTokens: number;
}

const storage = new AsyncLocalStorage<UsageTotals>();

/** Exécute `fn` avec un compteur neuf ; le lire ensuite avec currentUsage(). */
export function withUsageMeter<T>(fn: () => T): T {
  return storage.run({ inputTokens: 0, outputTokens: 0, audioSeconds: 0, cachedInputTokens: 0, cacheWriteTokens: 0 }, fn);
}

/** Compteur de l'action en cours, ou null hors d'une action mesurée. */
export function currentUsage(): UsageTotals | null {
  return storage.getStore() ?? null;
}

export function recordTokenUsage(
  usage:
    | {
        prompt_tokens?: number | null;
        completion_tokens?: number | null;
        cached_tokens?: number | null;
        cache_write_tokens?: number | null;
      }
    | null
    | undefined
): void {
  const totals = storage.getStore();
  if (!totals || !usage) return;
  totals.inputTokens += usage.prompt_tokens ?? 0;
  totals.outputTokens += usage.completion_tokens ?? 0;
  totals.cachedInputTokens += usage.cached_tokens ?? 0;
  totals.cacheWriteTokens += usage.cache_write_tokens ?? 0;
}

export function recordAudioSeconds(seconds: number | null | undefined): void {
  const totals = storage.getStore();
  if (!totals || !seconds || seconds < 0) return;
  totals.audioSeconds += seconds;
}
