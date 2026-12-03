import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { normalizeRecipients, queueDocumentEmail, MAX_EMAIL_RECIPIENTS } from '@/lib/documents/generatedDocuments';
import { reportError } from '@/lib/reportError';

export const maxDuration = 60;

const MAX_SCHEDULE_DAYS = 365;

// Envoie un document généré par email, tout de suite ou à une date choisie.
export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const recipients = normalizeRecipients(body?.recipients);
  if (!recipients) {
    return NextResponse.json(
      { error: `Indiquez entre 1 et ${MAX_EMAIL_RECIPIENTS} adresses email valides.` },
      { status: 400 }
    );
  }
  const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
  if (!subject) return NextResponse.json({ error: "L'objet de l'email est requis." }, { status: 400 });
  const message = typeof body?.message === 'string' && body.message.trim() ? body.message.trim() : null;
  const format = body?.format === 'docx' ? 'docx' : 'pdf';

  let sendAt: string | null = null;
  if (typeof body?.sendAt === 'string' && body.sendAt) {
    const when = new Date(body.sendAt);
    if (Number.isNaN(when.getTime())) return NextResponse.json({ error: "Date d'envoi invalide." }, { status: 400 });
    if (when.getTime() > Date.now() + MAX_SCHEDULE_DAYS * 86_400_000) {
      return NextResponse.json({ error: "L'envoi ne peut pas être planifié à plus d'un an." }, { status: 400 });
    }
    sendAt = when.toISOString();
  }

  const { data: doc } = await supabase
    .from('generated_documents')
    .select('id, organization_id')
    .eq('id', params.id)
    .maybeSingle();
  if (!doc) return NextResponse.json({ error: 'Document introuvable.' }, { status: 404 });

  try {
    const result = await queueDocumentEmail(supabase, {
      documentId: doc.id,
      organizationId: doc.organization_id,
      createdBy: user.id,
      recipients,
      subject,
      message,
      format,
      sendAt,
    });
    if (result.status === 'failed') {
      return NextResponse.json(
        { error: "L'envoi a échoué. Vérifiez les adresses ou réessayez dans un instant." },
        { status: 502 }
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    const { message: errorMessage } = reportError('generated_doc.email_route_failed', err, { id: params.id });
    return NextResponse.json({ error: errorMessage }, { status: 400 });
  }
}
