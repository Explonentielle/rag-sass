// Tests de la configuration de la copie hors du VPS (roadmap V2 P6.17) : désactivée, incomplète, chiffrée, sans secret en argument.

import { describe, expect, it } from 'vitest';
import { offsiteConfigFromEnv, offsiteSyncArgs } from './offsite';

const FULL = {
  BACKUP_S3_ENDPOINT: 'https://s3.gra.io.cloud.ovh.net',
  BACKUP_S3_REGION: 'gra',
  BACKUP_S3_BUCKET: 'corpus-backups',
  BACKUP_S3_ACCESS_KEY_ID: 'AKIA-SECRET-ID',
  BACKUP_S3_SECRET_ACCESS_KEY: 'very-secret-key',
};

describe('offsiteConfigFromEnv', () => {
  it('is disabled when no variable is set (local backup only)', () => {
    expect(offsiteConfigFromEnv({})).toEqual({ status: 'disabled' });
  });

  it('is incomplete, listing the missing names, when only some are set', () => {
    expect(offsiteConfigFromEnv({ BACKUP_S3_ENDPOINT: 'https://x', BACKUP_S3_BUCKET: 'b' })).toEqual({
      status: 'incomplete',
      missing: ['BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_SECRET_ACCESS_KEY'],
    });
  });

  it('builds an rclone S3 remote from the variables, under the default prefix', () => {
    const setting = offsiteConfigFromEnv(FULL);
    if (setting.status !== 'ok') throw new Error('attendu ok');
    expect(setting.config.base).toBe('corpuss3:corpus-backups/corpus-ai');
    expect(setting.config.env).toMatchObject({
      RCLONE_CONFIG_CORPUSS3_TYPE: 's3',
      RCLONE_CONFIG_CORPUSS3_ENDPOINT: 'https://s3.gra.io.cloud.ovh.net',
      RCLONE_CONFIG_CORPUSS3_REGION: 'gra',
      RCLONE_CONFIG_CORPUSS3_SECRET_ACCESS_KEY: 'very-secret-key',
    });
    expect(setting.config.encryptionPassword).toBeNull();
  });

  it('wraps the remote in an rclone crypt remote when an encryption password is set', () => {
    const setting = offsiteConfigFromEnv({ ...FULL, BACKUP_S3_PREFIX: '/prod/', BACKUP_ENCRYPTION_PASSWORD: 'long passphrase' });
    if (setting.status !== 'ok') throw new Error('attendu ok');
    expect(setting.config.base).toBe('corpuscrypt:');
    expect(setting.config.env.RCLONE_CONFIG_CORPUSCRYPT_REMOTE).toBe('corpuss3:corpus-backups/prod');
    expect(setting.config.secrets).toContain('long passphrase');
  });

  it('syncs into current/, moves replaced files to deleted/<date>, skips the lock, and passes no secret as argument', () => {
    const setting = offsiteConfigFromEnv({ ...FULL, BACKUP_ENCRYPTION_PASSWORD: 'long passphrase' });
    if (setting.status !== 'ok') throw new Error('attendu ok');
    const args = offsiteSyncArgs(setting.config, '/backups', '2026-12-23');
    expect(args.slice(0, 3)).toEqual(['sync', '/backups', 'corpuscrypt:current']);
    expect(args).toContain('--backup-dir=corpuscrypt:deleted/2026-12-23');
    expect(args).toContain('--exclude=/.lock');
    expect(args.join(' ')).not.toMatch(/very-secret-key|AKIA-SECRET-ID|long passphrase/);
    const plain = offsiteConfigFromEnv(FULL);
    if (plain.status !== 'ok') throw new Error('attendu ok');
    expect(offsiteSyncArgs(plain.config, '/backups', '2026-12-23')[2]).toBe('corpuss3:corpus-backups/corpus-ai/current');
  });
});
