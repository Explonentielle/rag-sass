import { v4 as uuidv4 } from 'uuid';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { sanitizeFilenameForPath } from '@/lib/chat/visitorFileRules';
import { logWarn } from '@/lib/logger';

// Originaux des sources (docs/roadmap.md item 100) : à côté du texte indexé,
// chaque document garde dans le bucket `documents` ce qui a été réellement lu
// (fichier envoyé, page web au moment de la lecture, texte ajouté par MCP), à
// rouvrir depuis le dashboard (app/api/documents/[id]/original).

/** Nom du fichier d'instantané d'une page web, d'après son adresse. */
export function pageSnapshotName(url: string): string {
  try {
    return `${new URL(url).hostname}.html`;
  } catch {
    return 'page.html';
  }
}

/**
 * Enregistre un original et le rattache au document. Chemin toujours neuf :
 * le bucket n'a pas de règle de mise à jour (migration 0002), un remplacement
 * écrit donc un nouveau fichier puis supprime l'ancien. Sans effet bloquant :
 * en cas d'échec, le document reste indexé, simplement sans original.
 */
export async function storeOriginal(
  supabase: SupabaseClient<Database>,
  params: {
    organizationId: string;
    chatbotId: string;
    documentId: string;
    filename: string;
    body: string | Buffer;
    contentType: string;
    previousPath?: string | null;
  }
): Promise<string | null> {
  const { organizationId, chatbotId, documentId, filename, body, contentType, previousPath } = params;
  const path = `${organizationId}/${chatbotId}/${uuidv4()}-${sanitizeFilenameForPath(filename)}`;
  try {
    const bytes = typeof body === 'string' ? Buffer.from(body, 'utf-8') : body;
    const { error: uploadError } = await supabase.storage.from('documents').upload(path, bytes, { contentType });
    if (uploadError) throw new Error(uploadError.message);

    const { error: updateError } = await supabase.from('documents').update({ storage_path: path }).eq('id', documentId);
    if (updateError) {
      await supabase.storage.from('documents').remove([path]);
      throw new Error(updateError.message);
    }

    if (previousPath && previousPath !== path) {
      const { error: removeError } = await supabase.storage.from('documents').remove([previousPath]);
      if (removeError) logWarn('original.previous_remove_failed', { documentId, error: removeError.message });
    }
    return path;
  } catch (err) {
    logWarn('original.store_failed', { documentId, chatbotId, error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
