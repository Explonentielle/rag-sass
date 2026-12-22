import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
const { checkPublicQuestionRate, ipFingerprint } = await import('./sharedRateLimit');

// Base simulée : la réponse du compteur pour chaque fenêtre (minute, jour), et les clés reçues.
function admin(answers: Record<'m' | 'd', { allowed: boolean; retry_after: number } | Error>) {
  const keys: string[] = [];
  const client = {
    rpc: async (_fn: string, args: { p_key: string }) => {
      keys.push(args.p_key);
      const answer = answers[args.p_key.split(':')[1] as 'm' | 'd'];
      if (answer instanceof Error) throw answer;
      return { data: [answer], error: null };
    },
  } as never;
  return { client, keys };
}

describe('checkPublicQuestionRate', () => {
  it('counts per minute then per day, under a hashed address', async () => {
    const { client, keys } = admin({ m: { allowed: true, retry_after: 30 }, d: { allowed: true, retry_after: 3600 } });
    expect(await checkPublicQuestionRate(client, 'c1', '203.0.113.7')).toEqual({ allowed: true });
    expect(keys).toHaveLength(2);
    expect(keys.join(' ')).not.toContain('203.0.113.7');
    expect(keys[0]).toBe(`public-question:m:c1:${ipFingerprint('203.0.113.7')}`);
  });

  it('refuses beyond the minute or the day limit, with the wait', async () => {
    expect(await checkPublicQuestionRate(admin({ m: { allowed: false, retry_after: 12 }, d: { allowed: true, retry_after: 1 } }).client, 'c1', '1.2.3.4')).toEqual({
      allowed: false,
      retryAfterSeconds: 12,
      scope: 'minute',
    });
    expect(await checkPublicQuestionRate(admin({ m: { allowed: true, retry_after: 1 }, d: { allowed: false, retry_after: 5000 } }).client, 'c1', '1.2.3.4')).toMatchObject({
      allowed: false,
      scope: 'day',
    });
  });

  it('lets the question through when the database does not answer (the in-memory limit still applies)', async () => {
    expect(await checkPublicQuestionRate(admin({ m: new Error('down'), d: new Error('down') }).client, 'c1', '1.2.3.4')).toEqual({ allowed: true });
  });

  it('gives a stable fingerprint that hides the address', () => {
    expect(ipFingerprint('1.2.3.4')).toBe(ipFingerprint('1.2.3.4'));
    expect(ipFingerprint('1.2.3.4')).not.toBe(ipFingerprint('1.2.3.5'));
    expect(ipFingerprint('1.2.3.4')).toMatch(/^[0-9a-f]{16}$/);
  });
});
