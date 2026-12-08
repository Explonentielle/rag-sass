// Tests pour lib/mcp/apiKeys.ts : clés d'API du serveur MCP (item 97).

import { describe, it, expect, vi } from 'vitest';
import {
  API_KEY_PREFIX,
  generateApiKey,
  hashApiKey,
  looksLikeApiKey,
  parseBearer,
  resolveKeyCorpora,
  verifyApiKey,
} from './apiKeys';

describe('generateApiKey', () => {
  it('creates a random key with a visible prefix and stores only its hash', () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.key).not.toBe(b.key);
    expect(a.key.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(looksLikeApiKey(a.key)).toBe(true);
    expect(a.key.startsWith(a.prefix)).toBe(true);
    expect(a.prefix.length).toBeLessThan(a.key.length / 2);
    expect(a.hash).toBe(hashApiKey(a.key));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('parseBearer', () => {
  it('reads the token of a Bearer header, and nothing else', () => {
    expect(parseBearer('Bearer corpus_abc')).toBe('corpus_abc');
    expect(parseBearer('bearer   corpus_abc ')).toBe('corpus_abc');
    expect(parseBearer('Basic abc')).toBeNull();
    expect(parseBearer('Bearer a b')).toBeNull();
    expect(parseBearer(null)).toBeNull();
  });
});

describe('resolveKeyCorpora', () => {
  const org = ['c1', 'c2'];

  it('opens every corpus when none is chosen', () => {
    expect(resolveKeyCorpora(null, org)).toEqual({ ok: true, chatbotIds: null });
    expect(resolveKeyCorpora(undefined, org)).toEqual({ ok: true, chatbotIds: null });
  });

  it('keeps a deduplicated list of the organization corpora', () => {
    expect(resolveKeyCorpora(['c2', 'c2'], org)).toEqual({ ok: true, chatbotIds: ['c2'] });
  });

  it('refuses an empty list or a corpus of another organization', () => {
    expect(resolveKeyCorpora([], org).ok).toBe(false);
    expect(resolveKeyCorpora(['c1', 'autre'], org).ok).toBe(false);
    expect(resolveKeyCorpora('c1', org).ok).toBe(false);
  });
});

// Client admin simulé : une seule ligne de clé, et l'enregistrement de la date d'utilisation.
function fakeAdmin(row: Record<string, unknown> | null) {
  const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }));
  const admin = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
      update,
    }),
  };
  return { admin: admin as never, update };
}

describe('verifyApiKey', () => {
  const { key, hash } = generateApiKey();
  const row = (overrides: Record<string, unknown> = {}) => ({
    id: 'k1',
    organization_id: 'org1',
    key_hash: hash,
    chatbot_ids: ['c1'],
    last_used_at: null,
    revoked_at: null,
    organizations: { plan: 'solo', overage_mode: 'block' },
    ...overrides,
  });

  it('accepts a valid key and returns its organization and corpora', async () => {
    const { admin, update } = fakeAdmin(row());
    const check = await verifyApiKey(admin, key);
    expect(check).toEqual({
      ok: true,
      context: {
        keyId: 'k1',
        organizationId: 'org1',
        plan: 'solo',
        overageMode: 'block',
        chatbotIds: ['c1'],
        canWrite: false,
        canUpdate: false,
        canDelete: false,
        canConfigure: false,
      },
    });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('carries the write permission of the key, read-only when absent', async () => {
    const writer = await verifyApiKey(fakeAdmin(row({ can_write: true })).admin, key);
    expect(writer).toMatchObject({ ok: true, context: { canWrite: true } });
    const older = await verifyApiKey(fakeAdmin(row({ can_write: undefined })).admin, key);
    expect(older).toMatchObject({ ok: true, context: { canWrite: false } });
  });

  it('carries the update and delete permissions of the key, off when absent (item 104)', async () => {
    const full = await verifyApiKey(fakeAdmin(row({ can_write: true, can_update: true, can_delete: true })).admin, key);
    expect(full).toMatchObject({ ok: true, context: { canWrite: true, canUpdate: true, canDelete: true } });
    const older = await verifyApiKey(fakeAdmin(row({ can_write: true })).admin, key);
    expect(older).toMatchObject({ ok: true, context: { canWrite: true, canUpdate: false, canDelete: false } });
  });

  it('carries the configuration permission of the key, off when absent (item 107)', async () => {
    const configurer = await verifyApiKey(fakeAdmin(row({ can_configure: true })).admin, key);
    expect(configurer).toMatchObject({ ok: true, context: { canConfigure: true } });
    const older = await verifyApiKey(fakeAdmin(row()).admin, key);
    expect(older).toMatchObject({ ok: true, context: { canConfigure: false } });
  });

  it('does not rewrite the last use date on every call', async () => {
    const { admin, update } = fakeAdmin(row({ last_used_at: new Date().toISOString() }));
    await verifyApiKey(admin, key);
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses a malformed, unknown or revoked key with 401', async () => {
    expect(await verifyApiKey(fakeAdmin(row()).admin, 'pas-une-cle')).toMatchObject({ ok: false, status: 401 });
    expect(await verifyApiKey(fakeAdmin(null).admin, key)).toMatchObject({ ok: false, status: 401 });
    expect(await verifyApiKey(fakeAdmin(row({ revoked_at: '2026-12-01' })).admin, key)).toMatchObject({ ok: false, status: 401 });
  });

  it('refuses the free plan with 403', async () => {
    const check = await verifyApiKey(fakeAdmin(row({ organizations: { plan: 'free', overage_mode: 'block' } })).admin, key);
    expect(check).toMatchObject({ ok: false, status: 403 });
  });
});
