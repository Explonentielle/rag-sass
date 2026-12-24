import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, McpWritePrevious } from '@/types/database';
import { MCP_SETTINGS } from '@/lib/mcp/mcpSettings';
import { updateCorpusSettings } from '@/lib/chatbots/updateSettings';
import { saveCatalogFields } from '@/lib/catalog/catalogFields';
import { refreshOrQueueFacets } from '@/lib/catalog/facetsJob';
import { getAdminClient } from '@/lib/supabase/admin';
import { invalidateWidgetConfig } from '@/lib/chat/cachedWidgetConfig';
import { restoreDocumentVersion } from '@/lib/mcp/documentVersions';
import { waitUntil } from '@vercel/functions';
import { logError, logInfo, logWarn } from '@/lib/logger';

// Restauration d'une écriture MCP depuis le journal (migration 0066) : remet
// l'ancien comportement, les anciens réglages ou les anciens champs du
// catalogue. Avec le client de l'utilisateur connecté : les règles RLS
// décident (journal lisible par un administrateur, corpus modifiable par lui).

export type RestoreResult = { ok: true; message: string } | { ok: false; status: number; error: string };

/** Corps attendu par updateCorpusSettings à partir des anciennes valeurs (noms des paramètres MCP). */
export function settingsBody(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    MCP_SETTINGS.filter(([param]) => param in values).map(([param, bodyKey]) => [bodyKey, values[param]])
  );
}

export async function restoreMcpWrite(supabase: SupabaseClient<Database>, entryId: string): Promise<RestoreResult> {
  const { data: entry } = await supabase
    .from('mcp_writes')
    .select('id, organization_id, chatbot_id, tool, previous, restored_at')
    .eq('id', entryId)
    .maybeSingle();
  if (!entry) return { ok: false, status: 404, error: 'Modification introuvable.' };
  if (entry.restored_at) return { ok: false, status: 409, error: 'Cette version a déjà été restaurée.' };
  const previous = entry.previous as McpWritePrevious | null;
  if (!previous || !entry.chatbot_id) return { ok: false, status: 400, error: 'Cette modification ne se restaure pas depuis le journal.' };

  const { data: corpus } = await supabase
    .from('chatbots')
    .select('id, organization_id')
    .eq('id', entry.chatbot_id)
    .eq('organization_id', entry.organization_id)
    .maybeSingle();
  if (!corpus) return { ok: false, status: 404, error: 'Le corpus de cette modification n’existe plus.' };

  let message: string | undefined;
  if (previous.kind === 'behavior') {
    const { data, error } = await supabase
      .from('chatbots')
      .update({ system_prompt_template: previous.systemPrompt })
      .eq('id', corpus.id)
      .select('id');
    if (error || !data?.length) return { ok: false, status: 403, error: 'Le comportement n’a pas pu être restauré (droits insuffisants ?).' };
    message = 'Ancien comportement restauré.';
  } else if (previous.kind === 'settings') {
    const result = await updateCorpusSettings(supabase, corpus.id, settingsBody(previous.values));
    if (!result.ok) return { ok: false, status: 400, error: result.error };
    invalidateWidgetConfig(corpus.id);
    message = 'Anciens réglages restaurés.';
  } else if (previous.kind === 'document') {
    // Accès vérifié plus haut (RLS) : client serveur, l'ancienne version se lit et s'écrit dans Storage.
    const result = await restoreDocumentVersion(getAdminClient(), previous, { organizationId: corpus.organization_id, chatbotId: corpus.id });
    if (!result.ok) return result;
    waitUntil(
      result.reindex().catch((err) =>
        logError('mcp.version_reindex_failed', { documentId: previous.documentId, error: err instanceof Error ? err.message : String(err) })
      )
    );
    message = `Ancienne version de « ${result.filename} » restaurée, relecture en cours.`;
  } else {
    const fields = previous.fields ?? [];
    if (!(await saveCatalogFields(supabase, corpus.id, fields))) {
      return { ok: false, status: 403, error: 'Les champs n’ont pas pu être restaurés (droits insuffisants ?).' };
    }
    try {
      // Accès vérifié par la restauration ci-dessus (RLS) : client serveur pour la mise en file d'un gros recalcul.
      const refreshed = await refreshOrQueueFacets(getAdminClient(), { organizationId: corpus.organization_id, chatbotId: corpus.id }, fields);
      if (refreshed.queued) message = 'Anciens champs du catalogue restaurés, critères en cours de recalcul en arrière-plan.';
    } catch (err) {
      logWarn('mcp.restore_refresh_failed', { chatbotId: corpus.id, error: err instanceof Error ? err.message : String(err) });
      return { ok: true, message: 'Anciens champs restaurés, mais les critères des documents n’ont pas été recalculés : réenregistrez-les depuis la section Catalogue.' };
    }
    message ??= 'Anciens champs du catalogue restaurés, critères recalculés.';
  }

  await supabase.from('mcp_writes').update({ restored_at: new Date().toISOString() }).eq('id', entry.id);
  logInfo('mcp.write_restored', { entryId: entry.id, chatbotId: corpus.id, kind: previous.kind });
  return { ok: true, message: message ?? 'Restauré.' };
}
