// Tests pour app/api/documents/status/route.ts : état de plusieurs documents en une requête.

import { beforeEach, describe, expect, it, vi } from 'vitest';

let user: { id: string } | null = { id: 'u1' };
const asked: string[][] = [];

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => ({
      select: () => ({
        in: async (_col: string, ids: string[]) => {
          asked.push(ids);
          // RLS : seuls les documents de l'organisation reviennent.
          return { data: ids.filter((id) => id !== 'autre-org').map((id) => ({ id, status: id === 'a' ? 'indexed' : 'processing' })), error: null };
        },
      }),
    }),
  }),
}));

const { POST } = await import('./route');

const post = (body: unknown) => POST(new Request('http://localhost/api/documents/status', { method: 'POST', body: JSON.stringify(body) }));

describe('POST /api/documents/status', () => {
  beforeEach(() => {
    user = { id: 'u1' };
    asked.length = 0;
  });

  it('gives the status of every document of the organization in one read', async () => {
    const res = await post({ ids: ['a', 'b', 'autre-org'] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ statuses: { a: 'indexed', b: 'processing' } });
    expect(asked).toEqual([['a', 'b', 'autre-org']]);
  });

  it('refuses an anonymous caller and a malformed list', async () => {
    expect((await post({ ids: 'a' })).status).toBe(400);
    user = null;
    expect((await post({ ids: ['a'] })).status).toBe(401);
    expect(asked).toEqual([]);
  });
});
