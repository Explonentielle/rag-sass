import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, DocumentExportFormat, GeneratedDocumentOrigin } from '@/types/database';
import { getAdminClient } from '@/lib/supabase/admin';
import { reindexDocumentFromText } from '@/lib/rag/ingest';
import { deleteDocumentChunks } from '@/lib/rag/elasticsearch';
import { markdownToPlainText } from '@/lib/documents/markdownBlocks';
import { exportFilename, renderDocx, renderPdf } from '@/lib/documents/docRender';
import { sendEmail } from '@/lib/email';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import { UserFacingError } from '@/lib/userErrors';
import { logError, logInfo, logWarn } from '@/lib/logger';

// Documents générés (docs/roadmap.md item 74) : création, ajout à la mémoire
// d'un corpus, export et envoi par email, immédiat ou planifié. Serveur
// uniquement.

type Client = SupabaseClient<Database>;

export const MAX_EMAIL_RECIPIENTS = 5;
/** Envois de documents par organisation et par jour : garde-fou contre l'abus. */
export const MAX_DOCUMENT_EMAILS_PER_DAY = 50;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeRecipients(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const emails = Array.from(
    new Set(
      raw
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean)
    )
  );
  if (emails.length === 0 || emails.length > MAX_EMAIL_RECIPIENTS) return null;
  return emails.every((e) => e.length <= 254 && EMAIL_RE.test(e)) ? emails : null;
}

function formatDateFr(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' });
}

export async function renderGeneratedDocument(
  doc: { title: string; content: string; created_at: string },
  format: DocumentExportFormat
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  const subtitle = `Document du ${formatDateFr(doc.created_at)}`;
  if (format === 'docx') {
    return {
      buffer: await renderDocx(doc.title, doc.content, subtitle),
      filename: exportFilename(doc.title, 'docx'),
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }
  return {
    buffer: await renderPdf(doc.title, doc.content, subtitle),
    filename: exportFilename(doc.title, 'pdf'),
    contentType: 'application/pdf',
  };
}

/**
 * Enregistre un document généré, puis applique les réglages automatiques de
 * son corpus d'origine (ajout à la mémoire, envoi par email), désactivés par
 * défaut. Un échec de ces étapes automatiques n'annule pas le document.
 */
export async function createGeneratedDocument(
  supabase: Client,
  params: {
    organizationId: string;
    chatbotId: string | null;
    createdBy: string | null;
    title: string;
    content: string;
    origin: GeneratedDocumentOrigin;
  }
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from('generated_documents')
    .insert({
      organization_id: params.organizationId,
      chatbot_id: params.chatbotId,
      created_by: params.createdBy,
      title: params.title.trim().slice(0, 200) || 'Document',
      content: params.content,
      origin: params.origin,
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`generated_documents insert: ${error?.message}`);

  if (params.chatbotId) {
    const { data: chatbot } = await supabase
      .from('chatbots')
      .select('generated_auto_memory, generated_auto_email')
      .eq('id', params.chatbotId)
      .single();
    if (chatbot?.generated_auto_memory) {
      await addToMemory(supabase, data.id, params.chatbotId).catch((err) =>
        logWarn('generated_doc.auto_memory_failed', { id: data.id, error: err instanceof Error ? err.message : String(err) })
      );
    }
    if (chatbot?.generated_auto_email) {
      await queueDocumentEmail({
        documentId: data.id,
        organizationId: params.organizationId,
        createdBy: params.createdBy,
        recipients: [chatbot.generated_auto_email],
        subject: `Nouveau document : ${params.title}`,
        message: null,
        format: 'pdf',
        sendAt: null,
      }).catch((err) =>
        logWarn('generated_doc.auto_email_failed', { id: data.id, error: err instanceof Error ? err.message : String(err) })
      );
    }
  }

  logInfo('generated_doc.created', { id: data.id, origin: params.origin });
  return { id: data.id };
}

/**
 * Ajoute (ou met à jour) un document généré dans la mémoire d'un corpus : il
 * devient un document du corpus, indexé et cité comme les autres.
 */
export async function addToMemory(supabase: Client, documentId: string, chatbotId: string): Promise<void> {
  const { data: doc } = await supabase
    .from('generated_documents')
    .select('id, title, content, organization_id, memory_document_id')
    .eq('id', documentId)
    .single();
  if (!doc) throw new UserFacingError('Document introuvable.');

  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, organization_id, use_ai_indexing')
    .eq('id', chatbotId)
    .single();
  if (!chatbot || chatbot.organization_id !== doc.organization_id) throw new UserFacingError('Corpus introuvable.');

  let memoryId = doc.memory_document_id;
  if (memoryId) {
    const { data: existing } = await supabase.from('documents').select('chatbot_id').eq('id', memoryId).maybeSingle();
    if (existing && existing.chatbot_id !== chatbotId) {
      throw new UserFacingError("Ce document est déjà dans la mémoire d'un autre corpus. Retirez-le d'abord.");
    }
    if (!existing) memoryId = null;
  }

  const filename = `${doc.title}.md`;
  if (!memoryId) {
    const cap = await checkDocumentCap(supabase, chatbot.organization_id);
    if (!cap.ok) throw new UserFacingError(cap.error);
    const { data: inserted, error } = await supabase
      .from('documents')
      .insert({
        chatbot_id: chatbotId,
        filename,
        file_type: 'md',
        status: 'pending',
        source_provider: 'generated',
        external_id: doc.id,
      })
      .select('id')
      .single();
    if (error || !inserted) throw new Error(`documents insert: ${error?.message}`);
    memoryId = inserted.id;
    await supabase.from('generated_documents').update({ memory_document_id: memoryId }).eq('id', doc.id);
  } else {
    await supabase.from('documents').update({ filename }).eq('id', memoryId);
  }

  const result = await reindexDocumentFromText(supabase, {
    documentId: memoryId,
    chatbotId,
    organizationId: chatbot.organization_id,
    filename,
    text: markdownToPlainText(`# ${doc.title}\n\n${doc.content}`, { keepHeadings: true }),
    useAiIndexing: false,
  });
  if (result.status !== 'indexed') throw new UserFacingError(result.errorMessage ?? "L'indexation a échoué.");
}

export async function removeFromMemory(supabase: Client, documentId: string): Promise<void> {
  const { data: doc } = await supabase
    .from('generated_documents')
    .select('memory_document_id')
    .eq('id', documentId)
    .single();
  if (!doc?.memory_document_id) return;
  await deleteDocumentChunks(doc.memory_document_id);
  const { error } = await supabase.from('documents').delete().eq('id', doc.memory_document_id);
  if (error) throw new Error(error.message);
  await supabase.from('generated_documents').update({ memory_document_id: null }).eq('id', documentId);
}

/**
 * Enregistre un envoi par email ; s'il n'est pas planifié, l'envoie tout de
 * suite. Les destinataires sont toujours fournis par l'utilisateur ou par un
 * réglage du corpus, jamais choisis par le modèle.
 */
export async function queueDocumentEmail(
  params: {
    documentId: string;
    organizationId: string;
    createdBy: string | null;
    recipients: string[];
    subject: string;
    message: string | null;
    format: DocumentExportFormat;
    sendAt: string | null;
  }
): Promise<{ id: string; status: 'scheduled' | 'sent' | 'failed' }> {
  const admin = getAdminClient();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from('scheduled_emails')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', params.organizationId)
    .gte('created_at', since);
  if ((count ?? 0) >= MAX_DOCUMENT_EMAILS_PER_DAY) {
    throw new UserFacingError(`Limite de ${MAX_DOCUMENT_EMAILS_PER_DAY} envois par jour atteinte. Réessayez demain.`);
  }

  const now = Date.now();
  const scheduled = params.sendAt && new Date(params.sendAt).getTime() > now + 60_000;
  const { data, error } = await admin
    .from('scheduled_emails')
    .insert({
      organization_id: params.organizationId,
      generated_document_id: params.documentId,
      recipients: params.recipients,
      subject: params.subject.slice(0, 200),
      message: params.message?.slice(0, 4000) ?? null,
      format: params.format,
      send_at: scheduled ? new Date(params.sendAt!).toISOString() : new Date(now).toISOString(),
      status: scheduled ? 'scheduled' : 'sending',
      created_by: params.createdBy,
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`scheduled_emails insert: ${error?.message}`);
  if (scheduled) return { id: data.id, status: 'scheduled' };

  const ok = await deliverScheduledEmail(admin, data.id);
  return { id: data.id, status: ok ? 'sent' : 'failed' };
}

async function deliverScheduledEmail(admin: Client, emailId: string): Promise<boolean> {
  const { data: email } = await admin
    .from('scheduled_emails')
    .select('id, recipients, subject, message, format, generated_documents!inner(title, content, created_at)')
    .eq('id', emailId)
    .single();
  if (!email) return false;
  const doc = Array.isArray(email.generated_documents) ? email.generated_documents[0] : email.generated_documents;

  try {
    const file = await renderGeneratedDocument(doc, email.format);
    const body = [email.message?.trim(), `Vous trouverez en pièce jointe le document « ${doc.title} ».`]
      .filter(Boolean)
      .join('\n\n');
    for (const to of email.recipients) {
      await sendEmail({ to, subject: email.subject, body, attachments: [{ filename: file.filename, content: file.buffer }] });
    }
    await admin
      .from('scheduled_emails')
      .update({ status: 'sent', sent_at: new Date().toISOString(), error: null })
      .eq('id', email.id);
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError('generated_doc.email_failed', { emailId: email.id, error: message });
    await admin
      .from('scheduled_emails')
      .update({ status: 'failed', error: "L'envoi a échoué. Vérifiez les adresses ou réessayez plus tard." })
      .eq('id', email.id);
    return false;
  }
}

/** Envoie les emails planifiés arrivés à échéance (appelé par le cron fréquent). */
export async function sendDueScheduledEmails(admin: Client): Promise<{ sent: number; failed: number }> {
  const { data: due, error } = await admin
    .from('scheduled_emails')
    .update({ status: 'sending' })
    .eq('status', 'scheduled')
    .lte('send_at', new Date().toISOString())
    .select('id');
  if (error) {
    logWarn('scheduled_emails.claim_failed', { error: error.message });
    return { sent: 0, failed: 0 };
  }
  let sent = 0;
  let failed = 0;
  for (const { id } of (due ?? []).slice(0, 20)) {
    if (await deliverScheduledEmail(admin, id)) sent += 1;
    else failed += 1;
  }
  // Au-delà de 20, remis en file pour le passage suivant.
  const leftover = (due ?? []).slice(20).map((d) => d.id);
  if (leftover.length) await admin.from('scheduled_emails').update({ status: 'scheduled' }).in('id', leftover);
  return { sent, failed };
}
