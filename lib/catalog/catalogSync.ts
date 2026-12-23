import { v4 as uuidv4 } from 'uuid';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogFileFormat, CatalogSourceRow, Database, ImportJobRow, ImportJobStatus, OrgPlan } from '@/types/database';
import { CATALOG_ALLOWED_PLANS } from '@/lib/billing/plans';
import { catalogFilenameFromUrl, detectCatalogFormat } from '@/lib/catalog/parseCatalog';
import { sanitizeFilenameForPath } from '@/lib/chat/visitorFileRules';
import { SYNC_FAILURES_BEFORE_PAUSE } from '@/lib/catalog/catalogSyncText';
import { sendEmail } from '@/lib/email';
import { logInfo, logWarn } from '@/lib/logger';

// Mise à jour automatique d'un catalogue importé par son adresse (roadmap V2
// P3.26, migration 0071). Le cron refresh-sources met chaque jour une tâche en
// file par source active ; le travailleur du VPS télécharge le flux et le
// réimporte par différence (runCatalogImport.ts), puis compte les échecs.
// Les journaux ne portent jamais l'adresse du flux : identifiants et compteurs.

type Admin = SupabaseClient<Database>;
type ImportJobInsert = Database['public']['Tables']['import_jobs']['Insert'];

/** Taille maximale d'un flux lu depuis son adresse, à l'import manuel comme à la mise à jour automatique. */
export const CATALOG_FEED_MAX_BYTES = 50 * 1024 * 1024;
// Même ordre que la durée maximale de la route d'import par adresse (60 s) : un serveur trop lent ne bloque pas le travailleur.
const FEED_TIMEOUT_MS = 60_000;
// Marge sous 24 h : un cron relancé à la main le même jour ne refait pas une mise à jour déjà lancée.
const SYNC_MIN_INTERVAL_MS = 20 * 60 * 60 * 1000;
// Un envoi de fichier commencé puis abandonné ne bloque la mise à jour qu'une heure (purgé à 7 jours sinon).
const FRESH_UPLOAD_MS = 60 * 60 * 1000;
const MAX_SOURCES_PER_RUN = 500;
const BUSY_STATUSES: ImportJobStatus[] = ['awaiting_upload', 'awaiting_confirmation', 'queued', 'running'];

export type SyncSkipReason = 'not_due' | 'plan' | 'busy' | 'file_import';

export interface CatalogSyncRunSummary {
  queued: number;
  skipped: Record<SyncSkipReason, number>;
  failed: number;
  notified: number;
  error?: string;
}

type SourceCandidate = CatalogSourceRow & { organizations: { plan: OrgPlan } | null };

/** Raison de ne pas lancer la mise à jour sans lire les imports : déjà faite aujourd'hui, ou palier sans catalogue. */
export function syncSkipBeforeQueries(source: Pick<CatalogSourceRow, 'last_sync_at'>, plan: OrgPlan | null, now: Date): SyncSkipReason | null {
  if (source.last_sync_at && now.getTime() - new Date(source.last_sync_at).getTime() < SYNC_MIN_INTERVAL_MS) return 'not_due';
  if (!plan || !CATALOG_ALLOWED_PLANS.includes(plan)) return 'plan';
  return null;
}

/** Import en cours sur le corpus : un envoi de fichier pas encore reçu ne compte que pendant une heure. */
export function hasImportInProgress(jobs: Pick<ImportJobRow, 'status' | 'created_at'>[], now: Date): boolean {
  return jobs.some(
    (j) => BUSY_STATUSES.includes(j.status) && (j.status !== 'awaiting_upload' || now.getTime() - new Date(j.created_at).getTime() < FRESH_UPLOAD_MS)
  );
}

/** Tâche d'import créée par la mise à jour automatique, avec les options du dernier import par adresse. */
export function syncJobInsert(source: CatalogSourceRow): ImportJobInsert | null {
  const format = detectCatalogFormat(source.filename);
  if (!format) return null;
  return {
    organization_id: source.organization_id,
    chatbot_id: source.chatbot_id,
    filename: source.filename,
    file_format: format,
    storage_path: `${source.organization_id}/${source.chatbot_id}/imports/${uuidv4()}-${sanitizeFilenameForPath(source.filename)}`,
    status: 'queued',
    // Jamais d'attente de confirmation : sans champs confirmés, le travailleur arrête l'import en échec.
    confirm_fields: true,
    remove_missing: source.remove_missing,
    read_product_pages: source.read_product_pages,
    source_url: source.url,
    auto_sync: true,
  };
}

/** Compteur d'échecs après une mise à jour automatique ; pause au 3e échec consécutif. */
export function nextSyncFailureState(
  failures: number,
  succeeded: boolean,
  now: Date
): Pick<CatalogSourceRow, 'consecutive_failures'> & Partial<Pick<CatalogSourceRow, 'paused_at' | 'pause_notified_at'>> {
  if (succeeded) return { consecutive_failures: 0 };
  const next = failures + 1;
  if (next >= SYNC_FAILURES_BEFORE_PAUSE) return { consecutive_failures: next, paused_at: now.toISOString(), pause_notified_at: null };
  return { consecutive_failures: next };
}

/** Enregistre l'adresse et les options d'un import lancé depuis une adresse ; le réglage de mise à jour n'est pas touché. */
export async function saveCatalogSource(
  admin: Admin,
  params: { organizationId: string; chatbotId: string; url: string; filename: string; removeMissing: boolean; readProductPages: boolean }
): Promise<void> {
  const { error } = await admin.from('catalog_sources').upsert(
    {
      chatbot_id: params.chatbotId,
      organization_id: params.organizationId,
      url: params.url,
      filename: params.filename,
      remove_missing: params.removeMissing,
      read_product_pages: params.readProductPages,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'chatbot_id' }
  );
  // Table absente avant la migration 0071 : l'import continue, sans mise à jour automatique possible.
  if (error) logWarn('catalog_sync.source_save_failed', { chatbotId: params.chatbotId, code: error.code });
}

/** Lecture protégée d'un flux par le travailleur : SSRF, 50 Mo, délai ; jamais d'exception. */
export async function fetchCatalogFeed(
  url: string
): Promise<{ ok: true; buffer: Buffer; filename: string; format: CatalogFileFormat } | { ok: false; error: string }> {
  const { fetchPublicFile, UnsupportedDocumentError } = await import('@/lib/rag/extract');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Délai dépassé.')), FEED_TIMEOUT_MS);
  });
  try {
    const file = await Promise.race([fetchPublicFile(url, CATALOG_FEED_MAX_BYTES), timeout]);
    const filename = catalogFilenameFromUrl(file.url, file.contentType, file.buffer.subarray(0, 512).toString('utf-8'));
    const format = filename ? detectCatalogFormat(filename) : null;
    if (!filename || !format) return { ok: false, error: 'Format non reconnu : il faut un flux XML (Google Merchant, RSS), un JSON ou un CSV.' };
    return { ok: true, buffer: file.buffer, filename, format };
  } catch (err) {
    if (err instanceof UnsupportedDocumentError) return { ok: false, error: err.message };
    return { ok: false, error: 'Le flux n’a pas pu être récupéré à son adresse (site indisponible, adresse refusée ou réponse trop lente).' };
  } finally {
    clearTimeout(timer);
  }
}

/** Fin d'une mise à jour automatique, par le travailleur : remet le compteur à zéro ou compte l'échec. */
export async function recordSyncOutcome(admin: Admin, job: Pick<ImportJobRow, 'id' | 'chatbot_id'>, succeeded: boolean, now: Date = new Date()): Promise<void> {
  const { data: source, error } = await admin
    .from('catalog_sources')
    .select('consecutive_failures, last_sync_job_id')
    .eq('chatbot_id', job.chatbot_id)
    .maybeSingle();
  // Source supprimée, ou mise à jour relancée depuis : ce résultat ne compte plus.
  if (error || !source || source.last_sync_job_id !== job.id) return;
  const next = nextSyncFailureState(source.consecutive_failures, succeeded, now);
  await admin
    .from('catalog_sources')
    .update({ ...next, updated_at: now.toISOString() })
    .eq('chatbot_id', job.chatbot_id);
  if (next.paused_at) logWarn('catalog_sync.paused', { chatbotId: job.chatbot_id, jobId: job.id, failures: next.consecutive_failures });
}

async function importStateOf(admin: Admin, chatbotId: string, now: Date): Promise<{ busy: boolean; lastFromUrl: boolean }> {
  const { data: running, error: runningError } = await admin
    .from('import_jobs')
    .select('status, created_at')
    .eq('chatbot_id', chatbotId)
    .in('status', BUSY_STATUSES)
    .limit(10);
  if (runningError) throw new Error(`Lecture des imports en cours : ${runningError.message}`);
  if (hasImportInProgress(running ?? [], now)) return { busy: true, lastFromUrl: true };

  const { data: last, error: lastError } = await admin
    .from('import_jobs')
    .select('source_url')
    .eq('chatbot_id', chatbotId)
    .eq('kind', 'catalog')
    .eq('status', 'done')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) throw new Error(`Lecture du dernier import : ${lastError.message}`);
  // Un fichier envoyé depuis l'ordinateur après le flux : le catalogue ne vient plus de l'adresse.
  return { busy: false, lastFromUrl: !last || !!last.source_url };
}

/** Met en file la mise à jour quotidienne de chaque catalogue actif ; une source en échec n'arrête pas les autres. */
export async function scheduleCatalogSyncs(admin: Admin, now: Date = new Date()): Promise<Omit<CatalogSyncRunSummary, 'notified'>> {
  const summary = { queued: 0, skipped: { not_due: 0, plan: 0, busy: 0, file_import: 0 }, failed: 0 };
  const { data, error } = await admin
    .from('catalog_sources')
    .select('*, organizations(plan)')
    .eq('sync_frequency', 'daily')
    .is('paused_at', null)
    .order('last_sync_at', { ascending: true, nullsFirst: true })
    .limit(MAX_SOURCES_PER_RUN)
    .returns<SourceCandidate[]>();
  if (error) throw new Error(`Lecture des catalogues à mettre à jour : ${error.message}`);

  for (const source of data ?? []) {
    const logCtx = { chatbotId: source.chatbot_id, organizationId: source.organization_id };
    try {
      let reason = syncSkipBeforeQueries(source, source.organizations?.plan ?? null, now);
      if (!reason) {
        const state = await importStateOf(admin, source.chatbot_id, now);
        reason = state.busy ? 'busy' : state.lastFromUrl ? null : 'file_import';
      }
      if (reason) {
        summary.skipped[reason] += 1;
        if (reason !== 'not_due') logInfo('catalog_sync.skipped', { ...logCtx, reason });
        continue;
      }
      const insert = syncJobInsert(source);
      if (!insert) throw new Error('Format du flux enregistré non reconnu.');
      const { data: job, error: insertError } = await admin.from('import_jobs').insert(insert).select('id').single();
      if (insertError || !job) throw new Error(`Création de l'import : ${insertError?.message ?? 'vide'}`);
      await admin
        .from('catalog_sources')
        .update({ last_sync_at: now.toISOString(), last_sync_job_id: job.id, updated_at: now.toISOString() })
        .eq('chatbot_id', source.chatbot_id);
      summary.queued += 1;
      logInfo('catalog_sync.queued', { ...logCtx, jobId: job.id });
    } catch (err) {
      summary.failed += 1;
      logWarn('catalog_sync.queue_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return summary;
}

async function adminEmails(admin: Admin, organizationId: string): Promise<string[]> {
  const { data } = await admin.from('users_organizations').select('user_id').eq('organization_id', organizationId).in('role', ['owner', 'admin']);
  const emails: string[] = [];
  for (const { user_id } of data ?? []) {
    const { data: user } = await admin.auth.admin.getUserById(user_id);
    if (user.user?.email) emails.push(user.user.email);
  }
  return emails;
}

export function pausedSyncEmail(corpusName: string, lastError: string | null): { subject: string; body: string } {
  return {
    subject: `Mise à jour automatique du catalogue en pause (${corpusName})`,
    body: [
      `La mise à jour automatique du catalogue du corpus « ${corpusName} » a échoué ${SYNC_FAILURES_BEFORE_PAUSE} fois de suite : elle est en pause, et le catalogue garde ses produits tels qu'ils étaient lors de la dernière mise à jour réussie.`,
      lastError ? `Dernier échec : ${lastError}` : null,
      'Vérifiez que l’adresse du flux répond toujours, puis relancez la mise à jour dans le corpus : Connaissances, section Catalogue.',
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
}

/** Email aux propriétaires et administrateurs pour chaque mise à jour mise en pause, une fois ; retenté au passage suivant sinon. */
export async function notifyPausedSyncs(admin: Admin, now: Date = new Date()): Promise<number> {
  const { data, error } = await admin
    .from('catalog_sources')
    .select('chatbot_id, organization_id, last_sync_job_id, chatbots(name)')
    .eq('sync_frequency', 'daily')
    .not('paused_at', 'is', null)
    .is('pause_notified_at', null)
    .limit(100)
    .returns<(Pick<CatalogSourceRow, 'chatbot_id' | 'organization_id' | 'last_sync_job_id'> & { chatbots: { name: string } | null })[]>();
  if (error) throw new Error(`Lecture des mises à jour en pause : ${error.message}`);

  let notified = 0;
  for (const source of data ?? []) {
    const logCtx = { chatbotId: source.chatbot_id, organizationId: source.organization_id };
    const lastJob = source.last_sync_job_id
      ? (await admin.from('import_jobs').select('error_message').eq('id', source.last_sync_job_id).maybeSingle()).data
      : null;
    const { subject, body } = pausedSyncEmail(source.chatbots?.name ?? 'sans nom', lastJob?.error_message ?? null);
    let sent = 0;
    for (const to of await adminEmails(admin, source.organization_id)) {
      await sendEmail({ to, subject, body })
        .then(() => sent++)
        .catch((err) => logWarn('catalog_sync.pause_email_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) }));
    }
    if (sent === 0) continue;
    await admin.from('catalog_sources').update({ pause_notified_at: now.toISOString() }).eq('chatbot_id', source.chatbot_id);
    notified += 1;
    logInfo('catalog_sync.pause_notified', { ...logCtx, recipients: sent });
  }
  return notified;
}

/** Étape du cron refresh-sources : jamais d'exception, la relecture des pages web suit quoi qu'il arrive. */
export async function runCatalogSyncStep(admin: Admin, now: Date = new Date()): Promise<CatalogSyncRunSummary> {
  const summary: CatalogSyncRunSummary = { queued: 0, skipped: { not_due: 0, plan: 0, busy: 0, file_import: 0 }, failed: 0, notified: 0 };
  try {
    summary.notified = await notifyPausedSyncs(admin, now);
    Object.assign(summary, await scheduleCatalogSyncs(admin, now));
  } catch (err) {
    // Table absente avant la migration 0071, ou base indisponible.
    summary.error = err instanceof Error ? err.message : String(err);
    logWarn('catalog_sync.step_failed', { error: summary.error });
  }
  return summary;
}
