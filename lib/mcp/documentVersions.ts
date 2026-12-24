import type { SupabaseClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';
import type { Database, McpWritePrevious } from '@/types/database';
import { hashText } from '@/lib/connectors/sourceRefreshRules';
import { markdownToPlainText } from '@/lib/documents/markdownBlocks';
import { reindexDocumentFromText } from '@/lib/rag/ingest';
import { storeOriginal } from '@/lib/rag/originals';
import { removeStorageFiles } from '@/lib/storageRemove';
import { logWarn } from '@/lib/logger';

// Ancienne version d'un document modifié par MCP (roadmap V2 P5.8) : l'original est copié dans Storage avant d'être
// remplacé, et l'entrée du journal en garde le chemin. Effacé avec le journal (90 jours) ou avec le document.

const BUCKET = 'documents';
type Admin = SupabaseClient<Database>;
type DocumentVersion = Extract<McpWritePrevious, { kind: 'document' }>;

const versionFolder = (organizationId: string, chatbotId: string) => `${organizationId}/${chatbotId}/versions/`;

/** Copie l'original actuel ; null si la copie échoue : la modification se fait quand même, sans retour possible. */
export async function keepDocumentVersion(
  admin: Admin,
  doc: { id: string; filename: string; storage_path: string | null },
  corpus: { organizationId: string; chatbotId: string }
): Promise<DocumentVersion | null> {
  if (!doc.storage_path) return null;
  const path = `${versionFolder(corpus.organizationId, corpus.chatbotId)}${uuidv4()}.md`;
  try {
    const { error } = await admin.storage.from(BUCKET).copy(doc.storage_path, path);
    if (error) throw new Error(error.message);
    return { kind: 'document', documentId: doc.id, filename: doc.filename, path };
  } catch (err) {
    logWarn('mcp.version_copy_failed', { documentId: doc.id, error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

/** Remet l'ancienne version ; la réindexation renvoyée est à lancer en arrière-plan par l'appelant. */
export async function restoreDocumentVersion(
  admin: Admin,
  version: DocumentVersion,
  corpus: { organizationId: string; chatbotId: string }
): Promise<{ ok: true; filename: string; reindex: () => Promise<unknown> } | { ok: false; status: number; error: string }> {
  const { data: doc } = await admin
    .from('documents')
    .select('id, status, storage_path')
    .eq('id', version.documentId)
    .eq('chatbot_id', corpus.chatbotId)
    .maybeSingle();
  if (!doc) return { ok: false, status: 404, error: 'Ce document n’est plus dans le corpus : restaurez-le d’abord depuis la corbeille.' };
  if (doc.status === 'pending' || doc.status === 'processing') {
    return { ok: false, status: 409, error: 'Ce document est en cours de lecture : réessayez dans un instant.' };
  }
  // Le chemin vient du journal : jamais un fichier rangé ailleurs que dans les versions de ce corpus.
  const inFolder = version.path.startsWith(versionFolder(corpus.organizationId, corpus.chatbotId)) && !version.path.includes('..');
  const { data: blob } = inFolder ? await admin.storage.from(BUCKET).download(version.path) : { data: null };
  if (!blob) return { ok: false, status: 410, error: 'L’ancienne version de ce document n’est plus conservée.' };
  const markdown = await blob.text();

  const { error } = await admin
    .from('documents')
    .update({ filename: version.filename, status: 'pending', content_hash: hashText(markdown), error_message: null })
    .eq('id', doc.id);
  if (error) return { ok: false, status: 500, error: 'Le document n’a pas pu être restauré.' };
  await storeOriginal(admin, {
    ...corpus,
    documentId: doc.id,
    filename: version.filename,
    body: markdown,
    contentType: 'text/markdown; charset=utf-8',
    previousPath: doc.storage_path,
  });
  const reindex = () =>
    reindexDocumentFromText(admin, {
      ...corpus,
      documentId: doc.id,
      filename: version.filename,
      text: markdownToPlainText(markdown, { keepHeadings: true }),
      useAiIndexing: false,
    });
  return { ok: true, filename: version.filename, reindex };
}

const PURGE_LIMIT = 500;

/** Purge quotidienne, avant celle du journal : versions trop vieilles, ou d'un document effacé pour de bon. */
export async function purgeDocumentVersions(admin: Admin, before: string): Promise<{ removed: number }> {
  let removed = 0;
  let after = '';
  for (;;) {
    let query = admin.from('mcp_writes').select('id, created_at, previous').eq('tool', 'update_document').not('previous', 'is', null);
    if (after) query = query.gt('id', after);
    const { data, error } = await query.order('id').limit(PURGE_LIMIT);
    if (error) throw new Error(`Lecture des anciennes versions : ${error.message}`);
    const rows = (data ?? []).flatMap((r) => (r.previous?.kind === 'document' ? [{ id: r.id, createdAt: r.created_at, ...r.previous }] : []));
    if (rows.length > 0) {
      const ids = [...new Set(rows.map((r) => r.documentId))];
      const known = new Set<string>();
      for (let i = 0; i < ids.length; i += 100) {
        const batch = ids.slice(i, i + 100);
        const [live, trashed] = await Promise.all([
          admin.from('documents').select('id').in('id', batch),
          admin.from('document_trash').select('id').in('id', batch),
        ]);
        if (live.error || trashed.error) throw new Error('Lecture des documents des anciennes versions impossible.');
        for (const row of [...(live.data ?? []), ...(trashed.data ?? [])]) known.add(row.id);
      }
      const expired = rows.filter((r) => Date.parse(r.createdAt) < Date.parse(before) || !known.has(r.documentId));
      if (expired.length > 0) {
        const { error: removeError } = await removeStorageFiles(admin, BUCKET, expired.map((r) => r.path));
        if (removeError) throw new Error(`Suppression des anciennes versions : ${removeError}`);
        for (let i = 0; i < expired.length; i += 100) {
          await admin.from('mcp_writes').update({ previous: null }).in('id', expired.slice(i, i + 100).map((r) => r.id));
        }
        removed += expired.length;
      }
    }
    if (!data || data.length < PURGE_LIMIT) return { removed };
    after = data[data.length - 1].id;
  }
}
