import { mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { unlinkSync } from 'node:fs';
import path from 'node:path';
import { BackupError, errorFields } from '@/lib/backup/errors';
import { logError, logInfo, logWarn } from '@/lib/logger';

// Passage de sauvegarde (roadmap V2 P6.17) : chaque étape tentée même après un échec, battement `backup` seulement si tout réussit.

export type StepName = 'elasticsearch' | 'postgres' | 'storage' | 'offsite';

export interface StepResult {
  step: StepName;
  ok: boolean;
  durationMs: number;
  fields: Record<string, unknown>;
}

export interface BackupStatus {
  lastSuccessAt: string | null;
  lastRun: { startedAt: string; finishedAt: string; ok: boolean; steps: StepResult[] } | null;
}

export interface BackupPaths {
  root: string;
  elasticsearch: string;
  postgres: string;
  storage: string;
  status: string;
  lock: string;
}

export function backupPaths(root: string): BackupPaths {
  return {
    root,
    elasticsearch: path.join(root, 'elasticsearch'),
    postgres: path.join(root, 'postgres'),
    storage: path.join(root, 'storage'),
    status: path.join(root, 'status.json'),
    lock: path.join(root, '.lock'),
  };
}

/** Un verrou plus vieux que ça vient d'un passage tué sans pouvoir le retirer. */
export const STALE_LOCK_MS = 6 * 3600_000;

/** Verrou exclusif : un seul passage à la fois, même entre le service et un `run --rm backup once`. */
export async function acquireLock(file: string, now: number): Promise<() => void> {
  await mkdir(path.dirname(file), { recursive: true });
  try {
    const handle = await open(file, 'wx');
    await handle.writeFile(JSON.stringify({ startedAt: new Date(now).toISOString() }));
    await handle.close();
  } catch (err) {
    if ((err as { code?: string }).code !== 'EEXIST') throw err;
    const age = now - (await stat(file)).mtimeMs;
    if (age < STALE_LOCK_MS) throw new BackupError('locked', { lockAgeMinutes: Math.round(age / 60_000) });
    logWarn('backup.stale_lock_replaced', { lockAgeMinutes: Math.round(age / 60_000) });
    await writeFile(file, JSON.stringify({ startedAt: new Date(now).toISOString() }));
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      unlinkSync(file);
    } catch {
      // Déjà retiré.
    }
  };
}

export async function readStatus(file: string): Promise<BackupStatus> {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf-8')) as BackupStatus;
    return { lastSuccessAt: parsed.lastSuccessAt ?? null, lastRun: parsed.lastRun ?? null };
  } catch {
    return { lastSuccessAt: null, lastRun: null };
  }
}

async function writeStatus(file: string, status: BackupStatus): Promise<void> {
  await writeFile(`${file}.tmp`, JSON.stringify(status, null, 2), 'utf-8');
  await rename(`${file}.tmp`, file);
}

export interface BackupSteps {
  elasticsearch: () => Promise<Record<string, unknown>>;
  postgres: () => Promise<Record<string, unknown>>;
  storage: () => Promise<Record<string, unknown>>;
  /** null : copie hors du VPS non configurée (avertissement, pas un échec). */
  offsite: (() => Promise<Record<string, unknown>>) | null;
}

export interface RunContext {
  paths: BackupPaths;
  steps: BackupSteps;
  /** Battement `backup` dans service_heartbeats ; ne lève jamais (lib/monitoring/heartbeat.ts). */
  heartbeat: () => Promise<void>;
  now?: () => Date;
}

/** Passage complet sous verrou. Lève seulement si le verrou est pris ; sinon renvoie le détail de chaque étape. */
export async function runBackup(ctx: RunContext, onLock?: (release: () => void) => void): Promise<{ ok: boolean; steps: StepResult[] }> {
  const now = ctx.now ?? (() => new Date());
  const startedAt = now();
  const release = await acquireLock(ctx.paths.lock, startedAt.getTime());
  onLock?.(release);
  try {
    logInfo('backup.started', {});
    const steps: StepResult[] = [];
    const run = async (step: StepName, work: () => Promise<Record<string, unknown>>) => {
      const started = Date.now();
      try {
        const fields = await work();
        steps.push({ step, ok: true, durationMs: Date.now() - started, fields });
        logInfo('backup.step_done', { step, durationMs: Date.now() - started, ...fields });
      } catch (err) {
        const fields = errorFields(err);
        steps.push({ step, ok: false, durationMs: Date.now() - started, fields });
        logError('backup.step_failed', { step, durationMs: Date.now() - started, ...fields });
      }
    };
    await run('elasticsearch', ctx.steps.elasticsearch);
    await run('postgres', ctx.steps.postgres);
    await run('storage', ctx.steps.storage);
    // Copie hors du VPS en dernier : elle emporte ce que les étapes précédentes ont produit, rétention comprise.
    if (ctx.steps.offsite) await run('offsite', ctx.steps.offsite);
    else logWarn('backup.offsite_disabled', { hint: 'variables BACKUP_S3_* absentes : sauvegarde sur le disque du VPS seulement' });

    const ok = steps.every((s) => s.ok);
    const finishedAt = now();
    const previous = await readStatus(ctx.paths.status);
    await writeStatus(ctx.paths.status, {
      lastSuccessAt: ok ? finishedAt.toISOString() : previous.lastSuccessAt,
      lastRun: { startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), ok, steps },
    });
    if (ok) await ctx.heartbeat();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    if (ok) logInfo('backup.finished', { ok, durationMs });
    else logError('backup.finished', { ok, durationMs, failed: steps.filter((s) => !s.ok).map((s) => s.step) });
    return { ok, steps };
  } finally {
    release();
  }
}
