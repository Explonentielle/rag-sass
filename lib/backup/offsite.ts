import { BackupError, diagnosticLine } from '@/lib/backup/errors';
import { runCommand } from '@/lib/backup/command';
import { expiredDatedFolders } from '@/lib/backup/retention';

// Copie hors du VPS par rclone vers un stockage compatible S3 (roadmap V2 P6.17) : le même disque ne protège pas d'une perte du VPS.

/** Fichiers supprimés ou remplacés côté distant gardés ce nombre de jours dans deleted/<date> (garde-fou d'un disque vidé). */
export const OFFSITE_DELETED_RETENTION_DAYS = 14;
const RCLONE_TIMEOUT_MS = 6 * 3600_000;
const S3_REMOTE = 'corpuss3';
const CRYPT_REMOTE = 'corpuscrypt';

const REQUIRED = ['BACKUP_S3_ENDPOINT', 'BACKUP_S3_BUCKET', 'BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_SECRET_ACCESS_KEY'] as const;

export interface OffsiteConfig {
  /** Racine distante au sens de rclone, sous laquelle vivent current/ et deleted/. */
  base: string;
  env: Record<string, string>;
  encryptionPassword: string | null;
  secrets: string[];
}

export type OffsiteSetting = { status: 'disabled' } | { status: 'incomplete'; missing: string[] } | { status: 'ok'; config: OffsiteConfig };

export function offsiteConfigFromEnv(env: Record<string, string | undefined>): OffsiteSetting {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length === REQUIRED.length) return { status: 'disabled' };
  if (missing.length) return { status: 'incomplete', missing: [...missing] };
  const prefix = (env.BACKUP_S3_PREFIX || 'corpus-ai').replace(/^\/+|\/+$/g, '');
  const s3 = `RCLONE_CONFIG_${S3_REMOTE.toUpperCase()}_`;
  const rcloneEnv: Record<string, string> = {
    [`${s3}TYPE`]: 's3',
    [`${s3}PROVIDER`]: 'Other',
    [`${s3}ENDPOINT`]: env.BACKUP_S3_ENDPOINT!,
    [`${s3}ACCESS_KEY_ID`]: env.BACKUP_S3_ACCESS_KEY_ID!,
    [`${s3}SECRET_ACCESS_KEY`]: env.BACKUP_S3_SECRET_ACCESS_KEY!,
    // Le compartiment existe déjà : pas de droit de création ni de listing des compartiments à donner à la clé.
    [`${s3}NO_CHECK_BUCKET`]: 'true',
    ...(env.BACKUP_S3_REGION && { [`${s3}REGION`]: env.BACKUP_S3_REGION }),
  };
  const s3Base = `${S3_REMOTE}:${env.BACKUP_S3_BUCKET}/${prefix}`;
  const encryptionPassword = env.BACKUP_ENCRYPTION_PASSWORD || null;
  if (encryptionPassword) {
    rcloneEnv[`RCLONE_CONFIG_${CRYPT_REMOTE.toUpperCase()}_TYPE`] = 'crypt';
    rcloneEnv[`RCLONE_CONFIG_${CRYPT_REMOTE.toUpperCase()}_REMOTE`] = s3Base;
  }
  return {
    status: 'ok',
    config: {
      base: encryptionPassword ? `${CRYPT_REMOTE}:` : s3Base,
      env: rcloneEnv,
      encryptionPassword,
      secrets: [env.BACKUP_S3_ACCESS_KEY_ID!, env.BACKUP_S3_SECRET_ACCESS_KEY!, ...(encryptionPassword ? [encryptionPassword] : [])],
    },
  };
}

function join(base: string, sub: string): string {
  return base.endsWith(':') ? `${base}${sub}` : `${base}/${sub}`;
}

/** Variables rclone complètes : le mot de passe de chiffrement doit être « obscurci » par rclone lui-même. */
async function rcloneEnv(config: OffsiteConfig): Promise<Record<string, string>> {
  if (!config.encryptionPassword) return config.env;
  const result = await runCommand('rclone', ['obscure', '-'], { env: {}, stdin: config.encryptionPassword, timeoutMs: 30_000 });
  if (result.exitCode !== 0 || !result.stdout.trim()) throw new BackupError('offsite_obscure_failed', { exitCode: result.exitCode });
  return { ...config.env, [`RCLONE_CONFIG_${CRYPT_REMOTE.toUpperCase()}_PASSWORD`]: result.stdout.trim() };
}

async function rclone(config: OffsiteConfig, env: Record<string, string>, args: string[], reason: string) {
  const result = await runCommand('rclone', args, { env, timeoutMs: RCLONE_TIMEOUT_MS });
  if (result.exitCode !== 0) {
    throw new BackupError(reason, { exitCode: result.exitCode, detail: diagnosticLine(result.stderr, config.secrets) });
  }
  return result;
}

/** Arguments de la synchronisation : miroir de la copie locale dans current/, l'ancien contenu remplacé ou supprimé va dans deleted/<date>. */
export function offsiteSyncArgs(config: OffsiteConfig, localDir: string, today: string): string[] {
  return [
    'sync',
    localDir,
    join(config.base, 'current'),
    `--backup-dir=${join(config.base, `deleted/${today}`)}`,
    '--exclude=/.lock',
    '--fast-list',
    '--transfers=4',
    '--checkers=8',
    '--retries=3',
    '--stats=0',
  ];
}

export async function syncOffsite(config: OffsiteConfig, localDir: string, now: Date): Promise<{ durationMs: number; purgedFolders: number }> {
  const started = Date.now();
  const env = await rcloneEnv(config);
  await rclone(config, env, offsiteSyncArgs(config, localDir, now.toISOString().slice(0, 10)), 'offsite_sync_failed');

  const listing = await rclone(config, env, ['lsf', '--dirs-only', join(config.base, 'deleted')], 'offsite_list_failed').catch(() => null);
  const expired = expiredDatedFolders(listing ? listing.stdout.split(/\r?\n/).filter(Boolean) : [], now.getTime(), OFFSITE_DELETED_RETENTION_DAYS);
  for (const folder of expired) {
    await rclone(config, env, ['purge', join(config.base, `deleted/${folder.replace(/\/$/, '')}`)], 'offsite_purge_failed');
  }
  return { durationMs: Date.now() - started, purgedFolders: expired.length };
}

/** Recopie current/ dans le dossier local, sans jamais rien y supprimer (nouveau VPS, disque perdu). */
export async function fetchOffsite(config: OffsiteConfig, localDir: string): Promise<{ durationMs: number }> {
  const started = Date.now();
  const env = await rcloneEnv(config);
  await rclone(config, env, ['copy', join(config.base, 'current'), localDir, '--fast-list', '--transfers=4', '--retries=3', '--stats=0'], 'offsite_fetch_failed');
  return { durationMs: Date.now() - started };
}
