// Tests pour lib/catalog/importJobs.ts : préparation, lancement et résumé d'un import de catalogue (item 105).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/billing/storage', () => ({
  getOriginalSizes: vi.fn(async () => new Map([['org1/c1/imports/u-catalogue.csv', 1024]])),
  checkStorageCap: vi.fn(async () => ({ ok: true })),
}));

const { acceptsCatalog, describeImportJob, prepareCatalogImport, startCatalogImport } = await import('./importJobs');
const { checkStorageCap } = await import('@/lib/billing/storage');

const baseJob = {
  id: 'job1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  kind: 'catalog' as const,
  status: 'awaiting_upload' as const,
  filename: 'catalogue.csv',
  file_format: 'csv' as const,
  storage_path: 'org1/c1/imports/u-catalogue.csv',
  total: 0,
  processed: 0,
  created_count: 0,
  updated_count: 0,
  unchanged_count: 0,
  failed_count: 0,
  error_message: null,
  created_by: null,
  api_key_id: null,
  created_at: '2026-12-08T10:00:00Z',
  started_at: null,
  finished_at: null,
  heartbeat_at: null,
  detected_fields: null,
  confirm_fields: false,
  remove_missing: false,
  removed_count: 0,
  skipped_count: 0,
  new_fields: null,
  analysis: null,
  quality: null,
  file_removed_at: null,
};

function fakeClient(plan = 'pro') {
  const updates: Record<string, unknown>[] = [];
  const inserted: Record<string, unknown>[] = [];
  const removed: string[][] = [];
  const client = {
    storage: {
      from: () => ({
        createSignedUploadUrl: async (path: string) => ({ data: { path, token: 't', signedUrl: `https://s.test/${path}` }, error: null }),
        remove: async (paths: string[]) => (removed.push(paths), { error: null }),
      }),
    },
    from: (table: string) => ({
      // Palier de l'organisation : le catalogue est réservé au Pro et au-delà (2026-12-21).
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'organizations' ? { plan } : null, error: null }) }) }),
      insert: (row: Record<string, unknown>) => ({
        select: () => ({ single: async () => (inserted.push(row), { data: { ...baseJob, ...row }, error: null }) }),
      }),
      update: (row: Record<string, unknown>) => ({ eq: async () => (updates.push(row), { error: null }) }),
    }),
  };
  return { client: client as never, updates, inserted, removed };
}

describe('acceptsCatalog', () => {
  it('accepts every corpus but document analysis', () => {
    expect(acceptsCatalog('site_widget')).toBe(true);
    expect(acceptsCatalog('second_cerveau')).toBe(true);
    expect(acceptsCatalog('paperwork_digitizer')).toBe(false);
  });
});

describe('prepareCatalogImport', () => {
  it('creates a job waiting for its file, stored under the organization folder', async () => {
    const { client, inserted } = fakeClient();
    const res = await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'Catalogue 2026.xlsx' });
    expect(res.ok).toBe(true);
    expect(inserted[0]).toMatchObject({ organization_id: 'org1', chatbot_id: 'c1', file_format: 'xlsx' });
    expect(String(inserted[0].storage_path)).toMatch(/^org1\/c1\/imports\//);
  });

  it('refuses an organization whose plan does not include the catalogue', async () => {
    const { client, inserted } = fakeClient('solo');
    const res = await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'catalogue.csv' });
    expect(res).toEqual({ ok: false, error: 'Le catalogue produits est disponible à partir du palier Pro.' });
    expect(inserted).toHaveLength(0);
  });

  it('refuses an unsupported format', async () => {
    const { client, inserted } = fakeClient();
    expect((await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'a.pdf' })).ok).toBe(false);
    expect(inserted).toHaveLength(0);
  });
});

describe('startCatalogImport', () => {
  it('queues the job once its file has arrived', async () => {
    const { client, updates } = fakeClient();
    expect(await startCatalogImport(client, baseJob)).toEqual({ ok: true });
    expect(updates).toEqual([{ status: 'queued' }]);
  });

  it('waits for the file, and removes it when it does not fit in the storage of the plan', async () => {
    const { client, updates, removed } = fakeClient();
    const missing = await startCatalogImport(client, { ...baseJob, storage_path: 'org1/c1/imports/absent.csv' });
    expect(missing.ok).toBe(false);
    expect(updates).toHaveLength(0);

    vi.mocked(checkStorageCap).mockResolvedValueOnce({ ok: false, error: 'Espace de stockage plein.' });
    const full = await startCatalogImport(client, baseJob);
    expect(full.ok).toBe(false);
    expect(removed).toEqual([['org1/c1/imports/u-catalogue.csv']]);
    expect(updates).toEqual([{ status: 'error', error_message: 'Espace de stockage plein.' }]);
  });
});

describe('describeImportJob', () => {
  it('gives the progress of a running import and the outcome of a finished one', () => {
    expect(describeImportJob({ ...baseJob, status: 'running', total: 15000, processed: 2300, created_count: 2000, updated_count: 200, unchanged_count: 100 })).toBe(
      '« catalogue.csv » : 2300 produits traités sur 15000 (2000 ajoutés, 200 mis à jour, 100 inchangés, 0 en échec).'
    );
    expect(describeImportJob({ ...baseJob, status: 'error', error_message: 'Aucun produit trouvé.' })).toBe('« catalogue.csv » : échec. Aucun produit trouvé.');
  });
});
