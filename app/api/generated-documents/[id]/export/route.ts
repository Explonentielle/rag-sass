import { createClient } from '@/lib/supabase/server';
import { renderGeneratedDocument } from '@/lib/documents/generatedDocuments';
import { reportError } from '@/lib/reportError';

// Téléchargement d'un document généré en PDF ou en Word.
export async function GET(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response('Non authentifié.', { status: 401 });

  const format = new URL(request.url).searchParams.get('format') === 'docx' ? 'docx' : 'pdf';
  const { data: doc } = await supabase
    .from('generated_documents')
    .select('title, content, created_at')
    .eq('id', params.id)
    .maybeSingle();
  if (!doc) return new Response('Document introuvable.', { status: 404 });

  try {
    const file = await renderGeneratedDocument(doc, format);
    return new Response(new Uint8Array(file.buffer), {
      headers: {
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const { message } = reportError('generated_doc.export_failed', err, { id: params.id, format });
    return new Response(message, { status: 500 });
  }
}
