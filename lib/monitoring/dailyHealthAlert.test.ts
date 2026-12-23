// Tests du filet quotidien de la surveillance (roadmap V2 P6.16) : email au fondateur seulement en cas de panne.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import type { HealthReport } from './health';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const mocks = vi.hoisted(() => ({ runHealthChecks: vi.fn(), sendEmail: vi.fn() }));
vi.mock('@/lib/monitoring/health', () => ({ runHealthChecks: mocks.runHealthChecks }));
vi.mock('@/lib/email', () => ({ sendEmail: mocks.sendEmail }));

const { runDailyHealthAlert } = await import('./dailyHealthAlert');

const admin = {} as SupabaseClient<Database>;
const NOW = new Date('2026-12-23T03:00:00Z');
const healthy: HealthReport = { ok: true, checks: { supabase: 'ok', elasticsearch: 'ok', ocr: 'ok', worker: 'ok', backup: 'ok' } };
const down: HealthReport = { ok: false, checks: { supabase: 'ok', elasticsearch: 'ko', ocr: 'ok', worker: 'ko', backup: 'ok' } };

beforeEach(() => {
  mocks.runHealthChecks.mockReset();
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
  vi.stubEnv('PRODUCT_OWNER_EMAIL', 'fondateur@exemple.fr');
});

afterEach(() => vi.unstubAllEnvs());

describe('runDailyHealthAlert', () => {
  it('sends nothing when every service is up', async () => {
    mocks.runHealthChecks.mockResolvedValue(healthy);
    expect(await runDailyHealthAlert(admin, NOW)).toEqual({ ok: true, notified: false });
    expect(mocks.runHealthChecks).toHaveBeenCalledWith(admin, NOW.getTime());
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('emails the founder with the failing services when one is down', async () => {
    mocks.runHealthChecks.mockResolvedValue(down);
    expect(await runDailyHealthAlert(admin, NOW)).toEqual({ ok: false, notified: true });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const email = mocks.sendEmail.mock.calls[0][0];
    expect(email.to).toBe('fondateur@exemple.fr');
    expect(email.subject).toBe('Corpus.ai : services en panne (elasticsearch, worker)');
    expect(email.body).toContain('Elasticsearch (recherche, VPS)');
    expect(email.body).toContain("travailleur d'import (VPS)");
    expect(email.body).not.toContain('Supabase');
    expect(email.body).toContain('2026-12-23 à 03:00');
  });

  it('does not throw without a recipient address', async () => {
    vi.stubEnv('PRODUCT_OWNER_EMAIL', '');
    mocks.runHealthChecks.mockResolvedValue(down);
    expect(await runDailyHealthAlert(admin, NOW)).toEqual({ ok: false, notified: false });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
