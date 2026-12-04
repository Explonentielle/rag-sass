// Tests pour app/api/mcp/route.ts : le serveur MCP refuse toute requête sans clé valide (item 97).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/admin', () => ({
  // Aucune clé en base : toute recherche par hachage revient vide.
  getAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  }),
}));

const { POST } = await import('./route');

const request = (headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });

describe('POST /api/mcp', () => {
  it('answers 401 with a Bearer challenge when no key is sent', async () => {
    const res = await POST(request());
    expect(res.status).toBe(401);
    expect(res.headers.get('WWW-Authenticate')).toContain('Bearer');
  });

  it('answers 401 for a well-formed key that does not exist', async () => {
    const res = await POST(request({ Authorization: `Bearer corpus_${'a'.repeat(43)}` }));
    expect(res.status).toBe(401);
  });
});
