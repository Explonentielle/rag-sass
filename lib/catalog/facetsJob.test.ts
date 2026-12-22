import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/reportError', () => ({ reportError: (_e: string, err: unknown) => ({ message: err instanceof Error ? err.message : 'x' }) }));
vi.mock('@/lib/catalog/catalogFields', () => ({ loadCatalogFields: vi.fn(async () => []) }));
vi.mock('@/lib/rag/refreshFacets', () => ({
  refreshCorpusFacets: vi.fn(async (_s: unknown, _f: unknown, onPage?: (n: number) => Promise<void>) => {
    await onPage?.(200);
    return { documents: 250, withCriteria: 240 };
  }),
}));

const { refreshOrQueueFacets, runFacetsJob, describeFacetsRefresh, FACETS_SYNC_MAX } = await import('./facetsJob');
const { refreshCorpusFacets } = await import('@/lib/rag/refreshFacets');

function admin(documents: number) {
  const inserted: Record<string, unknown>[] = [];
  const updates: Record<string, unknown>[] = [];
  const client = {
    from: () => ({
      select: () => ({ eq: async () => ({ count: documents }) }),
      insert: async (row: Record<string, unknown>) => (inserted.push(row), { error: null }),
      update: (row: Record<string, unknown>) => ({ eq: async () => (updates.push(row), { error: null }) }),
    }),
  } as never;
  return { client, inserted, updates };
}
const scope = { organizationId: 'o1', chatbotId: 'c1' };

describe('refreshOrQueueFacets', () => {
  it('recomputes at once for an average corpus', async () => {
    const { client, inserted } = admin(250);
    expect(await refreshOrQueueFacets(client, scope, [])).toEqual({ queued: false, documents: 250, withCriteria: 240 });
    expect(inserted).toEqual([]);
  });

  it('hands a large corpus to the worker as a job without file', async () => {
    vi.mocked(refreshCorpusFacets).mockClear();
    const { client, inserted } = admin(FACETS_SYNC_MAX + 1);
    const result = await refreshOrQueueFacets(client, scope, [], 'u1');
    expect(result).toEqual({ queued: true, documents: FACETS_SYNC_MAX + 1 });
    expect(refreshCorpusFacets).not.toHaveBeenCalled();
    expect(inserted[0]).toMatchObject({ kind: 'facets', status: 'queued', storage_path: '', total: FACETS_SYNC_MAX + 1, created_by: 'u1' });
    expect(describeFacetsRefresh(result)).toContain('en arrière-plan');
  });
});

describe('runFacetsJob', () => {
  it('reports progress page by page, then finishes the job', async () => {
    const { client, updates } = admin(0);
    await runFacetsJob(client, { id: 'j1', organization_id: 'o1', chatbot_id: 'c1' } as never);
    expect(updates[0]).toMatchObject({ processed: 200 });
    expect(updates.at(-1)).toMatchObject({ status: 'done', processed: 250, updated_count: 240 });
  });
});
