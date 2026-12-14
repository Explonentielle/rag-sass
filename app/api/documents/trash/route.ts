import { NextResponse } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { reportDbError } from '@/lib/reportError';
import { parseDocumentIds } from '@/lib/documents/deleteDocuments';
import { purgeTrashedDocuments, restoreDocument } from '@/lib/documents/documentTrash';
import { logError, logInfo } from '@/lib/logger';

// Chaque restauration réindexe le document : peu à la fois, pour rester dans la durée d'une requête.
const RESTORE_MAX = 20;

// Corbeille des documents (roadmap V2 P6.7) : restaurer, ou supprimer
// définitivement (demande RGPD). RLS : seuls les documents de l'organisation
// de l'utilisateur sont lus.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== 'restore' && action !== 'delete') {
    return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
  }
  const parsed = parseDocumentIds(body?.documentIds);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  if (action === 'delete') {
    const { data, error } = await supabase.from('document_trash').select('id, document').in('id', parsed.ids);
    if (error) {
      const { message } = reportDbError('document_trash.lookup_failed', error, { count: parsed.ids.length });
      return NextResponse.json({ error: message }, { status: 400 });
    }
    try {
      const { purged } = await purgeTrashedDocuments(supabase, data ?? []);
      logInfo('document_trash.deleted', { requested: parsed.ids.length, purged });
      return NextResponse.json({ done: purged, failed: parsed.ids.length - purged });
    } catch (err) {
      logError('document_trash.delete_failed', { error: err instanceof Error ? err.message : String(err) });
      return NextResponse.json({ error: 'La suppression a échoué.' }, { status: 500 });
    }
  }

  if (parsed.ids.length > RESTORE_MAX) {
    return NextResponse.json({ error: `${RESTORE_MAX} documents au plus par restauration.` }, { status: 400 });
  }
  const reindexes: (() => Promise<unknown>)[] = [];
  const errors: string[] = [];
  for (const id of parsed.ids) {
    const restored = await restoreDocument(supabase, id, getAdminClient());
    if (restored.ok) reindexes.push(restored.reindex);
    else errors.push(restored.error);
  }
  // Réindexations l'une après l'autre, après la réponse ; la liste suit leur statut.
  waitUntil(
    (async () => {
      for (const reindex of reindexes) {
        await reindex().catch((err) =>
          logError('document_trash.reindex_failed', { error: err instanceof Error ? err.message : String(err) })
        );
      }
    })()
  );
  logInfo('document_trash.restored', { requested: parsed.ids.length, restored: reindexes.length });
  return NextResponse.json({ done: reindexes.length, failed: errors.length, error: errors[0] });
}
