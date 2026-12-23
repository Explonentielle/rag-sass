// Tests pour app/api/catalog-templates (roadmap V2 P3.21) : validation, palier, droits (RLS simulée) et table pas encore créée.

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));

type Result = { data: unknown; error: { code?: string; message: string } | null };

const state = {
  user: { id: 'u1' } as { id: string } | null,
  plan: 'pro',
  count: 0,
  countError: null as Result['error'],
  read: { data: { id: 't1', organization_id: 'o1' }, error: null } as Result,
  write: { data: { id: 't1', label: 'Livres', fields: [] }, error: null } as Result,
  removed: { data: [{ id: 't1' }], error: null } as Result,
  inserts: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: (table: string) => {
      if (table === 'organizations') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan: state.plan }, error: null }) }) }) };
      }
      return {
        select: (_columns: string, options?: { head?: boolean }) => ({
          eq: () => (options?.head ? Promise.resolve({ count: state.count, error: state.countError }) : { maybeSingle: async () => state.read }),
        }),
        insert: (values: Record<string, unknown>) => {
          state.inserts.push(values);
          return { select: () => ({ single: async () => state.write }) };
        },
        update: (values: Record<string, unknown>) => {
          state.updates.push(values);
          return { eq: () => ({ select: () => ({ maybeSingle: async () => state.write }) }) };
        },
        delete: () => ({ eq: () => ({ select: async () => state.removed }) }),
      };
    },
  }),
}));

const { POST } = await import('./route');
const { PATCH, DELETE } = await import('./[id]/route');

const fields = [{ label: 'Format', type: 'liste', columns: ['format'], examples: ['Poche', 'Broché'], secondary: ['marque-page'] }];
const json = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) });
const post = (body: unknown) => POST(new Request('http://localhost/api/catalog-templates', json(body)));
const params = { params: Promise.resolve({ id: 't1' }) };
const patch = (body: unknown) => PATCH(new Request('http://localhost/api/catalog-templates/t1', { ...json(body), method: 'PATCH' }), params);
const remove = () => DELETE(new Request('http://localhost/api/catalog-templates/t1', { method: 'DELETE' }), params);

beforeEach(() => {
  state.user = { id: 'u1' };
  state.plan = 'pro';
  state.count = 0;
  state.countError = null;
  state.read = { data: { id: 't1', organization_id: 'o1' }, error: null };
  state.write = { data: { id: 't1', label: 'Livres', fields: [] }, error: null };
  state.removed = { data: [{ id: 't1' }], error: null };
  state.inserts.length = 0;
  state.updates.length = 0;
});

describe('POST /api/catalog-templates', () => {
  it('saves the fields under the name, without the known values of the file', async () => {
    const res = await post({ organizationId: 'o1', label: '  Livres ', fields });
    expect(res.status).toBe(201);
    expect(state.inserts).toEqual([
      {
        organization_id: 'o1',
        label: 'Livres',
        fields: [{ key: 'format', label: 'Format', type: 'liste', unit: null, columns: ['format'], examples: [], secondary: ['marque-page'] }],
      },
    ]);
  });

  it('refuses a missing user, name or field list', async () => {
    state.user = null;
    expect((await post({ organizationId: 'o1', label: 'Livres', fields })).status).toBe(401);
    state.user = { id: 'u1' };
    expect((await post({ label: 'Livres', fields })).status).toBe(400);
    expect((await post({ organizationId: 'o1', label: ' ', fields })).status).toBe(400);
    expect((await post({ organizationId: 'o1', label: 'Livres', fields: [] })).status).toBe(400);
    expect(state.inserts).toEqual([]);
  });

  it('refuses an organization without the catalogue plan', async () => {
    state.plan = 'solo';
    const res = await post({ organizationId: 'o1', label: 'Livres', fields });
    expect(res.status).toBe(403);
    expect(state.inserts).toEqual([]);
  });

  it('refuses beyond the maximum number of templates', async () => {
    state.count = 50;
    expect((await post({ organizationId: 'o1', label: 'Livres', fields })).status).toBe(400);
    expect(state.inserts).toEqual([]);
  });

  it('answers with a neutral message while the table is missing', async () => {
    state.countError = { code: 'PGRST205', message: 'not found' };
    const res = await post({ organizationId: 'o1', label: 'Livres', fields });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/pas encore disponibles/);
  });

  it('passes on the refusal of the database for a simple member', async () => {
    state.write = { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } };
    const res = await post({ organizationId: 'o1', label: 'Livres', fields });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Vous n'avez pas les droits nécessaires pour cette action.");
  });
});

describe('PATCH /api/catalog-templates/[id]', () => {
  it('renames a template alone', async () => {
    const res = await patch({ label: 'Livres de poche' });
    expect(res.status).toBe(200);
    expect(state.updates).toHaveLength(1);
    expect(state.updates[0]).toMatchObject({ label: 'Livres de poche' });
    expect(state.updates[0]).not.toHaveProperty('fields');
    expect(state.updates[0]).toHaveProperty('updated_at');
  });

  it('refuses invalid fields or an empty request', async () => {
    expect((await patch({ fields: [] })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
    expect(state.updates).toEqual([]);
  });

  it('answers 403 when the database changes nothing (simple member)', async () => {
    state.write = { data: null, error: null };
    expect((await patch({ fields })).status).toBe(403);
  });

  it('answers 404 for a template of another organization', async () => {
    state.read = { data: null, error: null };
    expect((await patch({ label: 'Livres' })).status).toBe(404);
    expect(state.updates).toEqual([]);
  });

  it('refuses an organization without the catalogue plan', async () => {
    state.plan = 'free';
    expect((await patch({ label: 'Livres' })).status).toBe(403);
    expect(state.updates).toEqual([]);
  });
});

describe('DELETE /api/catalog-templates/[id]', () => {
  it('deletes a template', async () => {
    expect((await remove()).status).toBe(200);
  });

  it('answers 404 when nothing was deleted (simple member or other organization)', async () => {
    state.removed = { data: [], error: null };
    expect((await remove()).status).toBe(404);
  });
});
