// Identité de marque (roadmap V2 P6.22) : droits, validation et logos effacés.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
const invalidate = vi.fn();
vi.mock('@/lib/chat/cachedWidgetConfig', () => ({ invalidateWidgetConfig: invalidate }));

const state = { role: 'admin' as string | null, logo: null as string | null, saveRows: [{ id: 'o1' }] as { id: string }[] };
const updates: unknown[] = [];
const uploaded: string[] = [];
const removed: string[] = [];

const session = {
  auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  from: (table: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: table === 'users_organizations' ? (state.role ? { role: state.role } : null) : { brand_logo_path: state.logo }, error: null }),
      then: (ok: (v: unknown) => unknown) => ok({ data: [{ id: 'c1' }, { id: 'c2' }], error: null }),
      update: (row: unknown) => (updates.push(row), { eq: () => ({ select: async () => ({ data: state.saveRows, error: null }) }) }),
    };
    return q;
  },
};
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session }));
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    storage: {
      from: () => ({
        upload: async (path: string) => (uploaded.push(path), { error: null }),
        remove: async (paths: string[]) => (removed.push(...paths), { data: paths.map((name) => ({ name })), error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }),
      }),
    },
  }),
}));

const { PATCH, POST, DELETE } = await import('./route');
const params = { params: Promise.resolve({ id: 'o1' }) };
const patch = (body: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }), params);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const post = () => {
  const form = new FormData();
  form.set('file', new File([png], 'logo.png'));
  return POST(new Request('http://x', { method: 'POST', body: form }), params);
};

beforeEach(() => {
  Object.assign(state, { role: 'admin', logo: null, saveRows: [{ id: 'o1' }] });
  updates.length = uploaded.length = removed.length = 0;
  invalidate.mockClear();
});

describe('organization brand route', () => {
  it('saves the name and color, and refreshes every installed widget', async () => {
    expect((await patch({ name: ' Léa ', color: '#0F766E' })).status).toBe(200);
    expect(updates).toEqual([{ brand_name: 'Léa', brand_color: '#0f766e' }]);
    expect(invalidate.mock.calls.map((c) => c[0])).toEqual(['c1', 'c2']);
  });

  it('refuses a member, an outsider, a bad color and a long name', async () => {
    for (const role of ['member', null]) {
      state.role = role;
      expect((await patch({ name: 'x', color: null })).status).toBe(403);
      expect((await post()).status).toBe(403);
    }
    state.role = 'owner';
    expect((await patch({ name: 'x', color: 'rouge' })).status).toBe(400);
    expect((await patch({ name: 'x'.repeat(41), color: null })).status).toBe(400);
    expect(updates).toHaveLength(0);
    expect(uploaded).toHaveLength(0);
  });

  it('replaces the logo and deletes the old one, only inside the organization folder', async () => {
    state.logo = 'org-o1/ancien.png';
    expect((await post()).status).toBe(200);
    expect(uploaded[0]).toMatch(/^org-o1\/.+\.png$/);
    expect(removed).toEqual(['org-o1/ancien.png']);

    removed.length = 0;
    state.logo = 'org-o2/autre.png';
    expect((await DELETE(new Request('http://x'), params)).status).toBe(200);
    expect(removed).toEqual([]);
  });

  it('reports a refused save and does not keep the uploaded file', async () => {
    state.saveRows = [];
    expect((await post()).status).toBe(500);
    expect(removed).toEqual(uploaded);
  });
});
