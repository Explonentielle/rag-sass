// Tests pour app/api/chatbots/[id]/route.ts (PATCH) : un réglage envoyé seul est bien enregistré.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates: Record<string, unknown>[] = [];

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: { use_case: 'second_cerveau', organization_id: 'o1' }, error: null }) }) }),
      update: (values: Record<string, unknown>) => ({
        eq: async () => {
          updates.push(values);
          return { error: null };
        },
      }),
    }),
  }),
}));

const { PATCH } = await import('./route');

const patch = (body: unknown) =>
  PATCH(new Request('http://localhost/api/chatbots/c1', { method: 'PATCH', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: 'c1' }),
  });

describe('PATCH /api/chatbots/[id]', () => {
  beforeEach(() => {
    updates.length = 0;
  });

  it('changes the corpus type sent alone', async () => {
    const res = await patch({ corpusType: 'site' });
    expect(res.status).toBe(200);
    expect(updates).toEqual([{ corpus_type: 'site' }]);
  });

  it('saves the knowledge sections sent alone', async () => {
    const res = await patch({ sections: null });
    expect(res.status).toBe(200);
    expect(updates).toEqual([{ sections: null }]);
  });

  it('saves the widget color sent alone and refuses a malformed one', async () => {
    expect((await patch({ widgetColor: '#0F766E' })).status).toBe(200);
    expect((await patch({ widgetColor: '' })).status).toBe(200);
    expect(updates).toEqual([{ widget_color: '#0f766e' }, { widget_color: null }]);
    expect((await patch({ widgetColor: 'red' })).status).toBe(400);
    expect(updates).toHaveLength(2);
  });

  it('refuses a request that changes nothing', async () => {
    const res = await patch({});
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Rien à mettre à jour.');
    expect(updates).toEqual([]);
  });
});
