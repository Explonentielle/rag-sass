// Suivi de la lecture des documents depuis le navigateur (mesure du 2026-12-24 : une requête par document toutes les
// 2 s faisait l'essentiel du CPU Vercel pendant un ajout). Une seule requête pour tous les documents suivis, toutes
// les 5 s, puis de plus en plus espacée tant que rien ne change.

export const POLL_START_MS = 5000;
export const POLL_MAX_MS = 20000;
/** Au plus par requête, comme la suppression groupée. */
export const STATUS_BATCH_MAX = 200;

/** Délai avant la prochaine interrogation : retour à 5 s dès qu'un document a changé, sinon ×1,5 jusqu'à 20 s. */
export function nextPollDelay(current: number, changed: boolean): number {
  if (changed) return POLL_START_MS;
  return Math.min(POLL_MAX_MS, Math.round(current * 1.5));
}

export function isFinalStatus(status: string | undefined): boolean {
  return status === 'indexed' || status === 'error';
}

/** Identifiants acceptés par la route groupée : chaînes non vides, sans doublon, 200 au plus. */
export function parseStatusIds(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  if (!input.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)) return null;
  const ids = Array.from(new Set(input as string[]));
  return ids.length > STATUS_BATCH_MAX ? null : ids;
}

/**
 * État de plusieurs documents en une requête. Un document absent de la réponse (supprimé, autre organisation) est
 * traité comme terminé par l'appelant ; un échec réseau renvoie null pour réessayer au tour suivant.
 */
export async function fetchDocumentStatuses(ids: string[]): Promise<Record<string, string> | null> {
  const statuses: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += STATUS_BATCH_MAX) {
    const res = await fetch('/api/documents/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: ids.slice(i, i + STATUS_BATCH_MAX) }),
    }).catch(() => null);
    if (!res?.ok) return null;
    const body = (await res.json().catch(() => null)) as { statuses?: Record<string, string> } | null;
    if (!body?.statuses) return null;
    Object.assign(statuses, body.statuses);
  }
  return statuses;
}

/** Documents encore en cours de lecture, d'après la réponse groupée (absent = terminé). */
export function stillPending(ids: string[], statuses: Record<string, string>): string[] {
  return ids.filter((id) => id in statuses && !isFinalStatus(statuses[id]));
}

/**
 * Attend la fin de lecture de ces documents (ou le délai), avec une seule requête par tour.
 * `shouldStop` permet d'arrêter l'attente (ajout de pages interrompu).
 */
export async function waitForDocuments(
  ids: string[],
  deadline: number,
  options: { shouldStop?: () => boolean; onProgress?: (pending: string[]) => void } = {}
): Promise<void> {
  let pending = ids;
  let delay = POLL_START_MS;
  while (pending.length > 0 && Date.now() < deadline && !options.shouldStop?.()) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (options.shouldStop?.()) return;
    const statuses = await fetchDocumentStatuses(pending);
    if (!statuses) {
      delay = nextPollDelay(delay, false);
      continue;
    }
    const next = stillPending(pending, statuses);
    const changed = next.length < pending.length;
    pending = next;
    if (changed) options.onProgress?.(pending);
    delay = nextPollDelay(delay, changed);
  }
}
