// Tests pour lib/catalog/runCatalogImport.ts : import de catalogue par le travailleur, synchronisation par différence (item 105).

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/rag/ingest', () => ({ reindexDocumentFromText: vi.fn(async () => ({ status: 'indexed' })) }));
// Compte rendu de qualité (P3.20) simulé : jamais d'appel au modèle dans les tests.
vi.mock('@/lib/catalog/qualityReport', () => ({ catalogQualityReport: vi.fn(async () => ({ rows: 0, rowLabel: 'ligne', issues: [], sampled: false })) }));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/documents/deleteDocument', () => ({ deleteDocument: vi.fn(async () => ({ ok: true })) }));

const { runCatalogImport } = await import('./runCatalogImport');
const { catalogProducts } = await import('./parseCatalog');
const { reindexDocumentFromText } = await import('@/lib/rag/ingest');
const { checkDocumentCap } = await import('@/lib/rag/documentCaps');
const { hashText } = await import('@/lib/connectors/sourceRefreshRules');
const { deleteDocument } = await import('@/lib/documents/deleteDocument');

const CSV = 'nom;ref;prix\nCircuit Maroc;M1;576 €\nSéjour Crète;C1;562 €\nCamping Bretagne;B1;108 €\n';

const job = {
  id: 'job1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  kind: 'catalog' as const,
  status: 'running' as const,
  filename: 'catalogue.csv',
  file_format: 'csv' as const,
  storage_path: 'org1/c1/imports/catalogue.csv',
  total: 0,
  processed: 0,
  created_count: 0,
  updated_count: 0,
  unchanged_count: 0,
  failed_count: 0,
  error_message: null,
  created_by: 'u1',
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

function fakeAdmin(
  options: { existing?: { id: string; external_id: string; content_hash: string; storage_path?: string | null }[]; status?: string } = {}
) {
  const jobUpdates: Record<string, unknown>[] = [];
  const inserted: Record<string, unknown>[] = [];
  const docUpdates: { row: Record<string, unknown>; id: unknown }[] = [];
  const admin = {
    storage: { from: () => ({ download: async () => ({ data: new Blob([CSV]), error: null }), remove: async () => ({ error: null }) }) },
    from(table: string) {
      // Champs du catalogue déjà réglés sur le corpus : l'import n'en propose pas (cas couvert par runCatalogImport.fields.test.ts).
      if (table === 'chatbots') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { catalog_fields: [], organization_id: 'org1' }, error: null }) }) }) };
      }
      if (table === 'import_jobs') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status: options.status ?? 'running' } }) }) }),
          update: (row: Record<string, unknown>) => ({ eq: async () => (jobUpdates.push(row), { error: null }) }),
        };
      }
      return {
        select: () => ({ eq: () => ({ eq: () => ({ range: async () => ({ data: options.existing ?? [], error: null }) }) }) }),
        insert: (row: Record<string, unknown>) => ({
          select: () => ({ single: async () => (inserted.push(row), { data: { id: `doc-${inserted.length}` }, error: null }) }),
        }),
        update: (row: Record<string, unknown>) => ({ eq: async (_c: string, id: unknown) => (docUpdates.push({ row, id }), { error: null }) }),
      };
    },
  };
  return { admin: admin as never, jobUpdates, inserted, docUpdates };
}

const products = catalogProducts([
  { nom: 'Circuit Maroc', ref: 'M1', prix: '576 €' },
  { nom: 'Séjour Crète', ref: 'C1', prix: '562 €' },
]).products;

describe('runCatalogImport', () => {
  beforeEach(() => {
    vi.mocked(reindexDocumentFromText).mockClear();
    vi.mocked(checkDocumentCap).mockClear();
    vi.mocked(deleteDocument).mockClear();
  });

  it('refuses an import aimed at a corpus or a file of another organization, before reading anything', async () => {
    const otherCorpus = fakeAdmin();
    await runCatalogImport(otherCorpus.admin, { ...job, organization_id: 'org-pirate', storage_path: 'org-pirate/c1/imports/x.csv' });
    expect(otherCorpus.inserted).toEqual([]);
    expect(otherCorpus.jobUpdates.at(-1)).toMatchObject({ status: 'error' });

    const otherFile = fakeAdmin();
    await runCatalogImport(otherFile.admin, { ...job, storage_path: 'org2/c9/imports/x.csv' });
    expect(otherFile.inserted).toEqual([]);
    expect(otherFile.jobUpdates.at(-1)).toMatchObject({ status: 'error' });
    expect(deleteDocument).not.toHaveBeenCalled();
  });

  it('creates and indexes one catalog document per product, with standard indexing, and finishes the job', async () => {
    const { admin, inserted, jobUpdates } = fakeAdmin();
    await runCatalogImport(admin, job);

    expect(inserted.map((r) => r.external_id)).toEqual(['M1', 'C1', 'B1']);
    expect(inserted.every((r) => r.source_provider === 'catalog' && r.chatbot_id === 'c1')).toBe(true);
    expect(checkDocumentCap).toHaveBeenCalledWith(admin, 'org1', 3);
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(3);
    expect(vi.mocked(reindexDocumentFromText).mock.calls.every(([, p]) => p.useAiIndexing === false)).toBe(true);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', processed: 3, created_count: 3, unchanged_count: 0 });
  });

  it('leaves an unchanged product alone and updates a changed one in place', async () => {
    const { admin, inserted, docUpdates, jobUpdates } = fakeAdmin({
      existing: [
        { id: 'd-maroc', external_id: 'M1', content_hash: hashText(products[0].markdown) },
        { id: 'd-crete', external_id: 'C1', content_hash: 'ancienne empreinte' },
      ],
    });
    await runCatalogImport(admin, job);

    expect(docUpdates.map((u) => u.id)).toEqual(['d-crete']);
    expect(inserted.map((r) => r.external_id)).toEqual(['B1']);
    expect(checkDocumentCap).toHaveBeenCalledWith(admin, 'org1', 1);
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(2);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', created_count: 1, updated_count: 1, unchanged_count: 1 });
  });

  // Roadmap V2 P3.27 : le compte rendu de qualité reçoit la fiche de chaque ligne, sauf celle dont l'indexation a échoué.
  it('gives the quality report the document of each line of the file', async () => {
    const { catalogQualityReport } = await import('@/lib/catalog/qualityReport');
    vi.mocked(catalogQualityReport).mockClear();
    vi.mocked(reindexDocumentFromText)
      .mockResolvedValueOnce({ status: 'indexed' } as never)
      .mockResolvedValueOnce({ status: 'error' } as never);
    const { admin } = fakeAdmin({
      existing: [
        { id: 'd-maroc', external_id: 'M1', content_hash: hashText(products[0].markdown) },
        { id: 'd-crete', external_id: 'C1', content_hash: 'ancienne empreinte' },
      ],
    });
    await runCatalogImport(admin, job);

    expect(vi.mocked(catalogQualityReport).mock.calls[0][3]).toEqual(['d-maroc', 'd-crete', undefined]);
  });

  it('stops before writing anything when the new products exceed the document cap of the plan', async () => {
    vi.mocked(checkDocumentCap).mockResolvedValueOnce({ ok: false, error: 'Le palier Solo permet 200 documents au total.' });
    const { admin, inserted, jobUpdates } = fakeAdmin();
    await runCatalogImport(admin, job);

    expect(inserted).toHaveLength(0);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'error', error_message: 'Le palier Solo permet 200 documents au total.' });
  });

  it('stops at the next batch when the job has been cancelled', async () => {
    const { admin, inserted } = fakeAdmin({ status: 'cancelled' });
    await runCatalogImport(admin, job);
    expect(inserted).toHaveLength(0);
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
  });

  it('removes the products missing from the file only when asked (roadmap V2 P3.3)', async () => {
    const existing = [
      { id: 'd-maroc', external_id: 'M1', content_hash: hashText(products[0].markdown) },
      { id: 'd-ancien', external_id: 'X9', content_hash: 'h', storage_path: null },
    ];
    const kept = fakeAdmin({ existing });
    await runCatalogImport(kept.admin, job);
    expect(deleteDocument).not.toHaveBeenCalled();

    const synced = fakeAdmin({ existing });
    await runCatalogImport(synced.admin, { ...job, remove_missing: true });
    expect(deleteDocument).toHaveBeenCalledTimes(1);
    expect(deleteDocument).toHaveBeenCalledWith(synced.admin, { id: 'd-ancien', storage_path: null, chatbot_id: 'c1' });
    expect(synced.jobUpdates.at(-1)).toMatchObject({ status: 'done', removed_count: 1, failed_count: 0 });
  });

  it('proposes the columns that no field of the corpus reads (P3.9)', async () => {
    const { admin, jobUpdates } = fakeAdmin();
    await runCatalogImport(admin, job);
    const proposed = jobUpdates.find((u) => 'new_fields' in u)?.new_fields as { label: string }[] | null;
    expect(proposed?.map((f) => f.label)).toEqual(['Prix']);
  });
});
