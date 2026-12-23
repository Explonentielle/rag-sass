// Tests pour lib/auth/pendingOrg.ts : organisation créée au premier accès avec le nom saisi à l'inscription (roadmap V2 P6.20).

import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { createPendingOrg } = await import('./pendingOrg');

function fakeSupabase(rpcError: { code: string; message: string } | null = null) {
  const rpc = vi.fn(async () => ({ data: rpcError ? null : { id: 'org-1' }, error: rpcError }));
  const updateUser = vi.fn(async () => ({ data: {}, error: null }));
  return { client: { rpc, auth: { updateUser } } as unknown as SupabaseClient<Database>, rpc, updateUser };
}

const user = (metadata: Record<string, unknown>) => ({ id: 'u1', user_metadata: metadata });

describe('createPendingOrg', () => {
  it('creates the organization with the name typed at sign up, through create_organization, then forgets the name', async () => {
    const { client, rpc, updateUser } = fakeSupabase();
    expect(await createPendingOrg(client, user({ pending_org_name: '  Agence Soleil ' }))).toEqual({ status: 'created' });
    expect(rpc).toHaveBeenCalledWith('create_organization', { org_name: 'Agence Soleil' });
    expect(updateUser).toHaveBeenCalledWith({ data: { pending_org_name: null } });
  });

  it('does nothing for a Google account, an old account or a name already used', async () => {
    for (const metadata of [{ full_name: 'Jean Martin' }, {}, { pending_org_name: null }, { pending_org_name: 'x'.repeat(121) }]) {
      const { client, rpc } = fakeSupabase();
      expect(await createPendingOrg(client, user(metadata))).toEqual({ status: 'none' });
      expect(rpc).not.toHaveBeenCalled();
    }
    const { client, rpc } = fakeSupabase();
    expect(await createPendingOrg(client, null)).toEqual({ status: 'none' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('falls back to the form, name filled in and reason shown, when the creation fails', async () => {
    const { client, updateUser } = fakeSupabase({ code: 'P0001', message: 'Vous possédez déjà 5 organisations : supprimez-en une avant d’en créer une autre.' });
    expect(await createPendingOrg(client, user({ pending_org_name: 'Agence Soleil' }))).toEqual({
      status: 'failed',
      name: 'Agence Soleil',
      error: 'Vous possédez déjà 5 organisations : supprimez-en une avant d’en créer une autre.',
    });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('never shows a raw database message', async () => {
    const { client } = fakeSupabase({ code: 'XX000', message: 'internal error at line 12' });
    const result = await createPendingOrg(client, user({ pending_org_name: 'Agence Soleil' }));
    expect(result.status).toBe('failed');
    expect(result.status === 'failed' && result.error).not.toContain('internal error');
  });
});
