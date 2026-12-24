import { describe, expect, it } from 'vitest';
import { publicStatus } from './publicStatus';

const checks = { supabase: 'ok', elasticsearch: 'ok', ocr: 'ok', worker: 'ok', backup: 'ok' } as const;

describe('publicStatus', () => {
  it('reports the service that is down', () => {
    const status = publicStatus({ ok: false, checks: { ...checks, ocr: 'ko' } });
    expect(status.ok).toBe(false);
    expect(status.services.filter((s) => !s.ok).map((s) => s.label)).toEqual(['Lecture des documents scannés']);
  });

  it('does not alarm customers about a late backup', () => {
    const status = publicStatus({ ok: false, checks: { ...checks, backup: 'ko' } });
    expect(status.ok).toBe(true);
    expect(JSON.stringify(status)).not.toMatch(/backup|sauvegarde/i);
  });
});
