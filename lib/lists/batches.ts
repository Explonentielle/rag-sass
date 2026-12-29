/** Lignes au plus par requête d'action groupée ; une sélection plus grande part en plusieurs requêtes. */
export const BULK_BATCH_MAX = 200;

export interface BatchReply {
  ok: boolean;
  count?: number;
  failed?: number;
  error?: string;
}

export interface BatchResult {
  /** Identifiants des lots acceptés, à retirer de l'écran. */
  doneIds: string[];
  count: number;
  failed: number;
  error: string | null;
}

/** Envoie les identifiants par lots, l'un après l'autre ; s'arrête au premier lot refusé, ce qui est fait reste fait. */
export async function runInBatches(
  ids: string[],
  send: (batch: string[]) => Promise<BatchReply>,
  options: { size?: number; onProgress?: (done: number, total: number) => void } = {}
): Promise<BatchResult> {
  const size = options.size ?? BULK_BATCH_MAX;
  const result: BatchResult = { doneIds: [], count: 0, failed: 0, error: null };
  for (let i = 0; i < ids.length; i += size) {
    const batch = ids.slice(i, i + size);
    const reply = await send(batch).catch((): BatchReply => ({ ok: false, error: 'Impossible de contacter le serveur.' }));
    if (!reply.ok) {
      result.error = reply.error || 'L’action a échoué.';
      break;
    }
    result.doneIds.push(...batch);
    result.failed += reply.failed ?? 0;
    result.count += reply.count ?? batch.length - (reply.failed ?? 0);
    options.onProgress?.(result.doneIds.length, ids.length);
  }
  return result;
}

/** Envoi d'un lot en JSON ; le serveur répond `{ count, failed? }` ou `{ error }`. */
export async function postBatch(url: string, body: Record<string, unknown>): Promise<BatchReply> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const reply = await res.json().catch(() => ({}));
  return { ok: res.ok, count: reply.count, failed: reply.failed, error: reply.error };
}

/** Identifiants reçus par une route d'action groupée : uniques, 200 au plus. */
export function parseBulkIds(raw: unknown): { ids: string[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { error: 'Aucune ligne sélectionnée.' };
  if (!raw.every((id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id))) return { error: 'Identifiants invalides.' };
  const ids = [...new Set(raw as string[])];
  return ids.length > BULK_BATCH_MAX ? { error: `${BULK_BATCH_MAX} lignes au plus par action.` } : { ids };
}
