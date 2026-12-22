import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/chatbots/updateSettings', () => ({ updateCorpusSettings: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/catalog/catalogFields', () => ({ saveCatalogFields: vi.fn(async () => true) }));
// Recalcul tout de suite ou en arrière-plan selon la taille du corpus (audit du 2026-12-22).
vi.mock('@/lib/catalog/facetsJob', () => ({ refreshOrQueueFacets: vi.fn(async () => ({ queued: false, documents: 3, withCriteria: 3 })) }));
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({}) }));
vi.mock('@/lib/chat/cachedWidgetConfig', () => ({ invalidateWidgetConfig: vi.fn() }));

const { restoreMcpWrite, settingsBody } = await import('./restoreWrite');
const { updateCorpusSettings } = await import('@/lib/chatbots/updateSettings');
const { saveCatalogFields } = await import('@/lib/catalog/catalogFields');
const { refreshOrQueueFacets } = await import('@/lib/catalog/facetsJob');

// Client simulé : une entrée du journal, un corpus, et les mises à jour reçues.
function client(entry: Record<string, unknown> | null, corpus: Record<string, unknown> | null = { id: 'c1', organization_id: 'org1' }) {
  const updates: { table: string; row: Record<string, unknown> }[] = [];
  const supabase = {
    from(table: string) {
      const read = { eq: () => read, maybeSingle: async () => ({ data: table === 'mcp_writes' ? entry : corpus }) };
      return {
        select: () => read,
        update: (row: Record<string, unknown>) => {
          updates.push({ table, row });
          const chain = { eq: () => chain, select: async () => ({ data: [{ id: 'c1' }], error: null }), then: (r: (v: unknown) => unknown) => r({ error: null }) };
          return chain;
        },
      };
    },
  } as never;
  return { supabase, updates };
}

const entry = (previous: unknown, extra: Record<string, unknown> = {}) => ({
  id: 'w1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  tool: 'set_behavior',
  previous,
  restored_at: null,
  ...extra,
});

beforeEach(() => vi.clearAllMocks());

describe('settingsBody', () => {
  it('maps the MCP setting names to the dashboard body keys', () => {
    expect(settingsBody({ bot_name: 'Léa', widget_published: true, visibility: 'public' })).toEqual({ botName: 'Léa', isPublic: true, visibility: 'public' });
  });
});

describe('restoreMcpWrite', () => {
  it('puts the previous behavior back and marks the entry as restored', async () => {
    const { supabase, updates } = client(entry({ kind: 'behavior', systemPrompt: 'Ancien comportement.' }));
    expect(await restoreMcpWrite(supabase, 'w1')).toEqual({ ok: true, message: 'Ancien comportement restauré.' });
    expect(updates[0]).toEqual({ table: 'chatbots', row: { system_prompt_template: 'Ancien comportement.' } });
    expect(updates[1].table).toBe('mcp_writes');
    expect(updates[1].row).toHaveProperty('restored_at');
  });

  it('restores settings through the dashboard function, and catalog fields with their criteria recomputed', async () => {
    await restoreMcpWrite(client(entry({ kind: 'settings', values: { bot_name: 'Léa' } })).supabase, 'w1');
    expect(updateCorpusSettings).toHaveBeenCalledWith(expect.anything(), 'c1', { botName: 'Léa' });
    await restoreMcpWrite(client(entry({ kind: 'catalog_fields', fields: null })).supabase, 'w1');
    expect(saveCatalogFields).toHaveBeenCalledWith(expect.anything(), 'c1', []);
    expect(refreshOrQueueFacets).toHaveBeenCalledWith(expect.anything(), { organizationId: 'org1', chatbotId: 'c1' }, []);
  });

  it('refuses an unknown, already restored or non restorable entry', async () => {
    expect(await restoreMcpWrite(client(null).supabase, 'w9')).toMatchObject({ ok: false, status: 404 });
    expect(await restoreMcpWrite(client(entry({ kind: 'behavior', systemPrompt: 'x' }, { restored_at: '2026-12-22T10:00:00Z' })).supabase, 'w1')).toMatchObject({ ok: false, status: 409 });
    expect(await restoreMcpWrite(client(entry(null, { tool: 'add_document' })).supabase, 'w1')).toMatchObject({ ok: false, status: 400 });
    expect(await restoreMcpWrite(client(entry({ kind: 'behavior', systemPrompt: 'x' }), null).supabase, 'w1')).toMatchObject({ ok: false, status: 404 });
  });
});
