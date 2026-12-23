import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminClient } from '@/lib/supabase/admin';
import { getEsClient } from '@/lib/rag/elasticsearch';
import { isMissingTableError } from '@/lib/catalog/loadCatalogTemplates';
import { logInfo, logWarn } from '@/lib/logger';
import { BACKUP_HEARTBEAT_NAME, WORKER_HEARTBEAT_NAME } from '@/lib/monitoring/heartbeat';
import type { Database } from '@/types/database';

// Surveillance de la production (roadmap V2 P6.16) : une vérification par service, chacune bornée dans le temps,
// partagée par la route publique /api/health et le filet quotidien du cron purge-conversations.

export type CheckStatus = 'ok' | 'ko';
export type CheckName = 'supabase' | 'elasticsearch' | 'ocr' | 'worker' | 'backup';

export interface HealthReport {
  ok: boolean;
  checks: Record<CheckName, CheckStatus>;
}

type Admin = SupabaseClient<Database>;

export const CHECK_TIMEOUT_MS = 3_000;
/** Battement plus vieux que ça : travailleur en panne (il en écrit un par minute). */
export const HEARTBEAT_MAX_AGE_MS = 5 * 60_000;
/** Dernière sauvegarde réussie plus vieille que ça : la sauvegarde quotidienne a manqué (roadmap V2 P6.17). */
export const BACKUP_MAX_AGE_MS = 26 * 3600_000;
/** Tâche en file depuis plus longtemps, sans tâche en cours vivante : travailleur bloqué ou arrêté. */
export const QUEUED_MAX_AGE_MS = 15 * 60_000;
/** Même seuil que la reprise d'une tâche abandonnée par claim_import_job (migration 0050). */
export const RUNNING_JOB_ALIVE_MS = 10 * 60_000;
/** Résultat partagé entre les appels proches : borne la charge sur les services quel que soit le nombre d'appelants. */
export const HEALTH_CACHE_MS = 10_000;

// Derrière Caddy, un service arrêté répond par la passerelle (502 à 504) : c'est une panne, pas une réponse du service.
const GATEWAY_STATUSES = new Set([502, 503, 504]);

class CheckFailure extends Error {
  constructor(
    readonly reason: string,
    readonly fields: Record<string, unknown> = {}
  ) {
    super(reason);
  }
}

class CheckTimeout extends Error {}

const loggedOnce = new Set<string>();

function logInfoOnce(event: string, fields: Record<string, unknown> = {}) {
  if (loggedOnce.has(event)) return;
  loggedOnce.add(event);
  logInfo(event, fields);
}

/** Nom, code et statut d'une erreur, jamais son message : il peut contenir une adresse. */
function errorSummary(err: unknown): Record<string, unknown> {
  if (!(err instanceof Error)) return { error: typeof err };
  const withCode = err as Error & { code?: unknown; cause?: { code?: unknown }; meta?: { statusCode?: unknown } };
  return {
    error: err.name,
    ...(typeof withCode.code === 'string' && { code: withCode.code }),
    ...(typeof withCode.cause?.code === 'string' && { code: withCode.cause.code }),
    ...(typeof withCode.meta?.statusCode === 'number' && { status: withCode.meta.statusCode }),
  };
}

async function guarded(name: CheckName, run: () => Promise<void>): Promise<CheckStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new CheckTimeout()), CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([run(), timeout]);
    return 'ok';
  } catch (err) {
    if (err instanceof CheckTimeout) logWarn('health.check_failed', { check: name, reason: 'timeout' });
    else if (err instanceof CheckFailure) logWarn('health.check_failed', { check: name, reason: err.reason, ...err.fields });
    else logWarn('health.check_failed', { check: name, reason: 'exception', ...errorSummary(err) });
    return 'ko';
  } finally {
    clearTimeout(timer);
  }
}

export async function checkSupabase(admin: Admin): Promise<void> {
  const { error } = await admin.from('organizations').select('id').limit(1);
  if (error) throw new CheckFailure('query', { code: error.code });
}

export async function checkElasticsearch(): Promise<void> {
  const alive = await getEsClient().ping(undefined, { requestTimeout: CHECK_TIMEOUT_MS, maxRetries: 0 });
  if (!alive) throw new CheckFailure('ping');
}

/** Toute réponse HTTP du service compte comme joignable (401, 404...), sauf une erreur de passerelle de Caddy. */
export async function checkOcr(): Promise<void> {
  const url = process.env.OCR_SERVICE_URL;
  if (!url) {
    // Service optionnel (docs/deployment.md étape 1b) : non configuré, il ne peut pas être en panne.
    logInfoOnce('health.ocr_not_configured');
    return;
  }
  let response: Response;
  try {
    response = await fetch(url, { method: 'GET', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
  } catch (err) {
    throw new CheckFailure('network', errorSummary(err));
  }
  await response.body?.cancel().catch(() => undefined);
  if (GATEWAY_STATUSES.has(response.status)) throw new CheckFailure('gateway', { status: response.status });
}

/** Une tâche attend depuis trop longtemps et aucune tâche en cours ne donne signe de vie. */
async function hasStalledQueue(admin: Admin, now: number): Promise<boolean> {
  const { data: queued, error } = await admin
    .from('import_jobs')
    .select('id')
    .eq('status', 'queued')
    .lt('created_at', new Date(now - QUEUED_MAX_AGE_MS).toISOString())
    .limit(1);
  if (error) throw new CheckFailure('queue_query', { code: error.code });
  if (!queued?.length) return false;
  const { data: running, error: runningError } = await admin
    .from('import_jobs')
    .select('id')
    .eq('status', 'running')
    .gt('heartbeat_at', new Date(now - RUNNING_JOB_ALIVE_MS).toISOString())
    .limit(1);
  if (runningError) throw new CheckFailure('queue_query', { code: runningError.code });
  return !running?.length;
}

export async function checkWorker(admin: Admin, now: number): Promise<void> {
  const { data, error } = await admin
    .from('service_heartbeats')
    .select('seen_at')
    .eq('name', WORKER_HEARTBEAT_NAME)
    .maybeSingle();
  let heartbeat: 'recent' | 'unknown' = 'unknown';
  if (error) {
    if (!isMissingTableError(error)) throw new CheckFailure('heartbeat_query', { code: error.code });
    // Migration 0072 pas encore appliquée : seule une file bloquée signale une panne, jamais l'absence de table.
    logInfoOnce('health.heartbeat_table_missing');
  } else if (!data) {
    // Table créée mais travailleur pas encore reconstruit : même règle que sans table.
    logInfoOnce('health.heartbeat_never_seen');
  } else {
    const ageMs = now - Date.parse(data.seen_at);
    if (!(ageMs <= HEARTBEAT_MAX_AGE_MS)) throw new CheckFailure('heartbeat_stale', { ageSeconds: Math.round(ageMs / 1000) });
    heartbeat = 'recent';
  }
  // Un battement récent ne prouve pas que la boucle avance : une file bloquée reste une panne.
  if (await hasStalledQueue(admin, now)) throw new CheckFailure('queue_stalled', { heartbeat });
}

/** Sauvegarde quotidienne : « ko » seulement si la dernière réussite est trop vieille, jamais avant la première. */
export async function checkBackup(admin: Admin, now: number): Promise<void> {
  const { data, error } = await admin
    .from('service_heartbeats')
    .select('seen_at')
    .eq('name', BACKUP_HEARTBEAT_NAME)
    .maybeSingle();
  if (error) {
    if (!isMissingTableError(error)) throw new CheckFailure('heartbeat_query', { code: error.code });
    logInfoOnce('health.heartbeat_table_missing');
    return;
  }
  if (!data) {
    // Service de sauvegarde pas encore mis en service : pas de fausse alerte.
    logInfoOnce('health.backup_never_seen');
    return;
  }
  const ageMs = now - Date.parse(data.seen_at);
  if (!(ageMs <= BACKUP_MAX_AGE_MS)) throw new CheckFailure('backup_stale', { ageHours: Math.round(ageMs / 3600_000) });
}

/** Toutes les vérifications en parallèle, sans cache : pour le filet quotidien et les tests. */
export async function runHealthChecks(admin: Admin = getAdminClient(), now: number = Date.now()): Promise<HealthReport> {
  const [supabase, elasticsearch, ocr, worker, backup] = await Promise.all([
    guarded('supabase', () => checkSupabase(admin)),
    guarded('elasticsearch', () => checkElasticsearch()),
    guarded('ocr', () => checkOcr()),
    guarded('worker', () => checkWorker(admin, now)),
    guarded('backup', () => checkBackup(admin, now)),
  ]);
  const checks = { supabase, elasticsearch, ocr, worker, backup };
  return { ok: Object.values(checks).every((status) => status === 'ok'), checks };
}

let cached: { at: number; report: Promise<HealthReport> } | null = null;

/** Comme runHealthChecks, avec un résultat réutilisé pendant HEALTH_CACHE_MS (appels simultanés compris). */
export function getHealthReport(now: number = Date.now()): Promise<HealthReport> {
  if (cached && now - cached.at < HEALTH_CACHE_MS) return cached.report;
  const report = runHealthChecks(getAdminClient(), now);
  cached = { at: now, report };
  return report;
}

/** Pour les tests : oublie le dernier résultat et les journaux déjà émis une fois. */
export function resetHealthState(): void {
  cached = null;
  loggedOnce.clear();
}
