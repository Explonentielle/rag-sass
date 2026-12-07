import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { pageSnapshotName } from '@/lib/rag/originals';
import { logWarn } from '@/lib/logger';

// Ouvre l'original d'un document (docs/roadmap.md item 100) : le fichier
// gardé dans Storage, par un lien signé d'une minute. PDF et images s'ouvrent
// dans le navigateur ; le reste (dont le HTML d'une page web, jamais affiché
// depuis le domaine de Storage) se télécharge.

const INLINE_TYPES = new Set(['pdf', 'image']);

export async function GET(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  // RLS : seul un document de l'organisation de l'utilisateur est trouvé.
  const { data: doc } = await supabase
    .from('documents')
    .select('id, filename, file_type, storage_path, source_url, source_provider, external_id')
    .eq('id', id)
    .maybeSingle();
  if (!doc) return NextResponse.json({ error: 'Document introuvable.' }, { status: 404 });

  if (doc.storage_path) {
    const downloadName = doc.file_type === 'url' ? pageSnapshotName(doc.source_url ?? '') : doc.filename;
    const { data, error } = await supabase.storage
      .from('documents')
      .createSignedUrl(doc.storage_path, 60, INLINE_TYPES.has(doc.file_type) ? undefined : { download: downloadName });
    if (error || !data) {
      logWarn('document_original.sign_failed', { documentId: doc.id, error: error?.message });
      return NextResponse.json({ error: 'Original indisponible pour le moment.' }, { status: 502 });
    }
    return NextResponse.redirect(data.signedUrl);
  }

  // Document généré mis en mémoire : son original est dans la bibliothèque.
  if (doc.source_provider === 'generated' && doc.external_id) {
    return NextResponse.redirect(new URL(`/dashboard/bibliotheque/generes/${doc.external_id}`, request.url));
  }

  // Page importée avant l'item 100, sans instantané : la page en ligne, telle qu'elle est aujourd'hui.
  if (doc.file_type === 'url' && doc.source_url && /^https?:\/\//i.test(doc.source_url)) {
    return NextResponse.redirect(doc.source_url);
  }

  return NextResponse.json({ error: 'Aucun original conservé pour ce document.' }, { status: 404 });
}
