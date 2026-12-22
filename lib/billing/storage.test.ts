// Tests pour lib/billing/storage.ts et formatBytes : espace de stockage des originaux (item 100).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn() }));

const { storageCapError, totalBytes, checkStorageCap } = await import('./storage');
const { formatBytes } = await import('./credits');

const MB = 1024 * 1024;

describe('formatBytes', () => {
  it('picks a readable unit', () => {
    expect(formatBytes(0)).toBe('0 octets');
    expect(formatBytes(2048)).toBe('2 Ko');
    expect(formatBytes(1.5 * MB)).toBe('1,5 Mo');
    expect(formatBytes(20 * 1024 * MB)).toBe('20 Go');
  });
});

describe('storageCapError', () => {
  it('lets a file through while it fits in the plan space, and refuses it beyond', () => {
    expect(storageCapError('solo', 900 * MB, 100 * MB)).toBeNull();
    const refused = storageCapError('solo', 1000 * MB, 50 * MB);
    expect(refused).toContain('Espace de stockage plein');
    expect(refused).toContain('1 Go');
  });

  it('never blocks a plan without a storage cap', () => {
    expect(storageCapError('metier', 500 * 1024 * MB, 1024 * MB)).toBeNull();
  });
});

describe('totalBytes', () => {
  it('adds up every original', () => {
    expect(totalBytes(new Map([['a', 10], ['b', 32]]))).toBe(42);
    expect(totalBytes(new Map())).toBe(0);
  });
});

describe('checkStorageCap', () => {
  function fakeSupabase(plan: string, sizes: number[], rpcError: string | null = null) {
    return {
      from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { plan } }) }) }) }),
      rpc: async () => ({
        // Total calculé en base (org_storage_bytes, migration 0068).
        data: rpcError ? null : sizes.reduce((a, b) => a + b, 0),
        error: rpcError ? { message: rpcError } : null,
      }),
    } as never;
  }

  it('sums the originals of the organization before accepting a new file', async () => {
    expect(await checkStorageCap(fakeSupabase('free', [60 * MB]), 'org1', 30 * MB)).toEqual({ ok: true });
    expect(await checkStorageCap(fakeSupabase('free', [60 * MB, 30 * MB]), 'org1', 20 * MB)).toMatchObject({ ok: false });
  });

  it('counts nothing already used when the sizes cannot be read, but still refuses a file larger than the plan', async () => {
    expect(await checkStorageCap(fakeSupabase('free', [], 'boom'), 'org1', 10 * MB)).toEqual({ ok: true });
    expect(await checkStorageCap(fakeSupabase('free', [], 'boom'), 'org1', 500 * MB)).toMatchObject({ ok: false });
  });
});
