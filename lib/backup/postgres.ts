import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { BackupError, diagnosticLine } from '@/lib/backup/errors';
import { runCommand } from '@/lib/backup/command';
import { backupStamp, parseBackupStamp, selectRetained } from '@/lib/backup/retention';

// Copie de la base par pg_dump au format custom (roadmap V2 P6.17) ; SUPABASE_DB_URL passe en variables PG*, jamais en argument.

export interface PgConnection {
  env: Record<string, string>;
  /** Morceaux à expurger de toute sortie journalisée. */
  secrets: string[];
}

export interface PgDumpSpec {
  name: 'public' | 'auth';
  args: string[];
}

/**
 * public : schéma et données de l'application (tables, fonctions, règles RLS, droits). auth : données des comptes
 * seulement (le schéma auth appartient à Supabase et existe déjà dans tout projet) ; sans elles, un nouveau projet
 * n'aurait plus aucun compte et les clés étrangères vers auth.users ne se recréeraient pas.
 */
export const PG_DUMPS: PgDumpSpec[] = [
  { name: 'public', args: ['--schema=public', '--no-owner'] },
  { name: 'auth', args: ['--schema=auth', '--data-only', '--exclude-table-data=auth.schema_migrations'] },
];

export function pgConnectionFromUrl(url: string | undefined): PgConnection {
  if (!url) throw new BackupError('db_url_missing');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BackupError('db_url_invalid');
  }
  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') throw new BackupError('db_url_invalid');
  const user = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);
  if (!parsed.hostname || !user || !password) throw new BackupError('db_url_invalid');
  const env: Record<string, string> = {
    PGHOST: parsed.hostname,
    PGPORT: parsed.port || '5432',
    PGUSER: user,
    PGPASSWORD: password,
    PGDATABASE: decodeURIComponent(parsed.pathname.replace(/^\//, '')) || 'postgres',
    PGSSLMODE: parsed.searchParams.get('sslmode') || 'require',
  };
  return { env, secrets: [url, password, user, parsed.hostname] };
}

/** Arguments de pg_dump pour un fichier : aucun secret, aucune adresse (tout passe par les variables PG*). */
export function pgDumpArgs(spec: PgDumpSpec, file: string): string[] {
  return ['--format=custom', '--no-password', `--file=${file}`, ...spec.args];
}

export const PG_DUMP_TIMEOUT_MS = 2 * 3600_000;

export interface PgRun {
  stamp: string;
  time: number;
  files: { name: string; bytes: number }[];
}

/** Passages complets présents sur le disque (les dossiers « .partial » d'un passage interrompu sont ignorés). */
export async function listPgRuns(dir: string): Promise<PgRun[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const runs: PgRun[] = [];
  for (const stamp of entries) {
    const time = parseBackupStamp(stamp);
    if (!Number.isFinite(time)) continue;
    const files: PgRun['files'] = [];
    for (const name of await readdir(path.join(dir, stamp)).catch(() => [] as string[])) {
      const info = await stat(path.join(dir, stamp, name)).catch(() => null);
      if (info?.isFile()) files.push({ name, bytes: info.size });
    }
    runs.push({ stamp, time, files: files.sort((a, b) => a.name.localeCompare(b.name)) });
  }
  return runs.sort((a, b) => b.time - a.time);
}

/** Les deux copies dans un dossier temporaire, renommé seulement si toutes ont réussi ; puis la rétention. */
export async function backupPostgres(
  dir: string,
  dbUrl: string | undefined,
  now: Date
): Promise<{ stamp: string; bytes: number; files: number; removed: number }> {
  const connection = pgConnectionFromUrl(dbUrl);
  await mkdir(dir, { recursive: true });
  for (const entry of await readdir(dir)) {
    if (entry.endsWith('.partial')) await rm(path.join(dir, entry), { recursive: true, force: true });
  }
  const stamp = backupStamp(now);
  const partial = path.join(dir, `${stamp}.partial`);
  await mkdir(partial, { recursive: true });
  let bytes = 0;
  try {
    for (const spec of PG_DUMPS) {
      const file = path.join(partial, `${spec.name}.dump`);
      const result = await runCommand('pg_dump', pgDumpArgs(spec, file), { env: connection.env, timeoutMs: PG_DUMP_TIMEOUT_MS });
      if (result.exitCode !== 0) {
        throw new BackupError('pg_dump_failed', {
          dump: spec.name,
          exitCode: result.exitCode,
          detail: diagnosticLine(result.stderr, connection.secrets),
        });
      }
      bytes += (await stat(file)).size;
    }
  } catch (err) {
    await rm(partial, { recursive: true, force: true });
    throw err;
  }
  await rename(partial, path.join(dir, stamp));

  const { remove } = selectRetained((await listPgRuns(dir)).map((run) => ({ id: run.stamp, time: run.time })));
  for (const run of remove) await rm(path.join(dir, run.id), { recursive: true, force: true });
  return { stamp, bytes, files: PG_DUMPS.length, removed: remove.length };
}
