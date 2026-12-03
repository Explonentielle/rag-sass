import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { renderGeneratedDocument } from '@/lib/documents/generatedDocuments';
import { createNotionPage, saveFileToCloud, type FileExportProvider } from '@/lib/connectors/cloudExports';
import { checkConnectorAccess } from '@/lib/connectors/connectorAccess';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';
import type { GeneratedDocumentExport } from '@/types/database';

export const maxDuration = 60;

const MAX_EXPORTS_KEPT = 20;

// Enregistre un document généré chez un fournisseur connecté (docs/roadmap.md
// item 83) : fichier PDF ou Word dans Drive, OneDrive ou Dropbox, ou page
// Notion. Garde la trace des enregistrements sur le document.
export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const access = await checkConnectorAccess({ manage: false });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  const body = await request.json().catch(() => null);
  const destination = body?.destination;
  if (!['google', 'microsoft', 'dropbox', 'notion'].includes(destination)) {
    return NextResponse.json({ error: 'Destination inconnue.' }, { status: 400 });
  }

  // RLS : un document d'une autre organisation n'est pas trouvé.
  const { data: doc } = await supabase
    .from('generated_documents')
    .select('id, organization_id, title, content, created_at, exports')
    .eq('id', params.id)
    .maybeSingle();
  if (!doc || doc.organization_id !== access.org.id) {
    return NextResponse.json({ error: 'Document introuvable.' }, { status: 404 });
  }

  try {
    const admin = getAdminClient();
    let saved: { url: string | null; label: string };
    if (destination === 'notion') {
      const target = body?.notionTarget;
      const kind = target?.kind === 'data_source' ? 'data_source' : 'page';
      if (typeof target?.id !== 'string' || !target.id) {
        return NextResponse.json({ error: 'Choisissez la page ou la base Notion de destination.' }, { status: 400 });
      }
      saved = await createNotionPage(admin, access.org.id, { id: target.id, kind }, doc.title, doc.content);
    } else {
      const file = await renderGeneratedDocument(doc, body?.format === 'docx' ? 'docx' : 'pdf');
      saved = await saveFileToCloud(admin, access.org.id, destination as FileExportProvider, file);
    }

    const entry: GeneratedDocumentExport = { provider: destination, url: saved.url, label: saved.label, at: new Date().toISOString() };
    const exports = [entry, ...(doc.exports ?? [])].slice(0, MAX_EXPORTS_KEPT);
    const { error } = await supabase.from('generated_documents').update({ exports }).eq('id', doc.id);
    if (error) throw new Error(error.message);

    logInfo('generated_doc.saved_to_cloud', { id: doc.id, destination });
    return NextResponse.json(entry);
  } catch (err) {
    const { message } = reportError('generated_doc.save_failed', err, { id: doc.id, destination });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
