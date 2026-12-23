// Tests pour lib/catalog/runCatalogImport.ts : import créé par la mise à jour automatique du catalogue (roadmap V2 P3.26).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogField, ImportJobRow } from '@/types/database';

vi.mock('@/lib/rag/ingest', () => ({ reindexDocumentFromText: vi.fn(async () => ({ status: 'indexed' })) }));
vi.mock('@/lib/catalog/qualityReport', () => ({ catalogQualityReport: vi.fn(async () => ({ rows: 0, rowLabel: 'ligne', issues: [], sampled: false })) }));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/documents/deleteDocument', () => ({ deleteDocument: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/billing/storage', () => ({ checkStorageCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/catalog/catalogSync', () => ({ fetchCatalogFeed: vi.fn(), recordSyncOutcome: vi.fn(async () => undefined) }));

const { runCatalogImport } = await import('./runCatalogImport');
const { fetchCatalogFeed, recordSyncOutcome } = await import('@/lib/catalog/catalogSync');
const { checkStorageCap } = await import('@/lib/billing/storage');
const { deleteDocument } = await import('@/lib/documents/deleteDocument');
const { reindexDocumentFromText } = await import('@/lib/rag/ingest');

const CSV = 'nom;ref;prix;formule\nCircuit Maroc;M1;599 €;Demi-pension\nSéjour Crète;C1;562 €;Tout compris\n';
const FIELDS: CatalogField[] = [{ key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] }];

const job: ImportJobRow = {
  id: 'job1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  kind: 'catalog',
  status: 'running',
  filename: 'flux.csv',
  file_format: 'csv',
  storage_path: 'org1/c1/imports/x-flux.csv',
  total: 0,
  processed: 0,
  created_count: 0,
  updated_count: 0,
  unchanged_count: 0,
  failed_count: 0,
  error_message: null,
  created_by: null,
  api_key_id: null,
  created_at: '2026-12-23T05:00:00Z',
  started_at: null,
  finished_at: null,
  heartbeat_at: null,
  detected_fields: null,
  confirm_fields: true,
  remove_missing: true,
  removed_count: 0,
  skipped_count: 0,
  new_fields: null,
  analysis: null,
  quality: null,
  file_removed_at: null,
  read_product_pages: false,
  source_url: 'https://boutique.test/flux.csv',
  auto_sync: true,
};

function fakeAdmin(catalogFields: CatalogField[] | null) {
  const jobUpdates: Record<string, unknown>[] = [];
  const chatbotUpdates: Record<string, unknown>[] = [];
  const download = vi.fn(async () => ({ data: new Blob(['autre']), error: null }));
  const admin = {
    storage: { from: () => ({ download, remove: async () => ({ error: null }) }) },
    from(table: string) {
      if (table === 'import_jobs') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status: 'running' } }) }) }),
          update: (row: Record<string, unknown>) => ({ eq: async () => (jobUpdates.push(row), { error: null }) }),
        };
      }
      if (table === 'chatbots') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { catalog_fields: catalogFields, organization_id: 'org1' }, error: null }) }) }),
          update: (row: Record<string, unknown>) => ({ eq: async () => (chatbotUpdates.push(row), { error: null }) }),
        };
      }
      return {
        // Un produit déjà là et absent du flux : retiré, puisque le dernier import l'avait demandé.
        select: () => ({ eq: () => ({ eq: () => ({ range: async () => ({ data: [{ id: 'old', external_id: 'X9', content_hash: 'h', storage_path: null }], error: null }) }) }) }),
        insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'doc' }, error: null }) }) }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
    },
  };
  return { admin: admin as never, jobUpdates, chatbotUpdates, download };
}

describe('runCatalogImport, automatic update of a catalogue imported by address', () => {
  beforeEach(() => {
    vi.mocked(fetchCatalogFeed).mockReset();
    vi.mocked(recordSyncOutcome).mockClear();
    vi.mocked(deleteDocument).mockClear();
    vi.mocked(reindexDocumentFromText).mockClear();
    vi.mocked(checkStorageCap).mockClear();
  });

  it('reads the feed at its address instead of Storage, reimports with the saved options, and counts a success', async () => {
    vi.mocked(fetchCatalogFeed).mockResolvedValue({ ok: true, buffer: Buffer.from(CSV), filename: 'flux.csv', format: 'csv' });
    const { admin, jobUpdates, chatbotUpdates, download } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, job);

    expect(fetchCatalogFeed).toHaveBeenCalledWith('https://boutique.test/flux.csv');
    expect(download).not.toHaveBeenCalled();
    expect(checkStorageCap).toHaveBeenCalledWith(admin, 'org1', Buffer.byteLength(CSV));
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(2);
    expect(deleteDocument).toHaveBeenCalledTimes(1);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', created_count: 2, removed_count: 1 });
    expect(recordSyncOutcome).toHaveBeenCalledWith(admin, expect.objectContaining({ id: 'job1' }), true);

    // Colonne nouvelle signalée comme à un réimport, jamais ajoutée seule aux champs du corpus.
    const newFields = jobUpdates.find((u) => u.new_fields)?.new_fields as CatalogField[];
    expect(newFields.map((f) => f.key)).toEqual(['formule']);
    expect(chatbotUpdates).toEqual([]);
  });

  it('fails without touching the catalogue when the address does not answer, and counts the failure', async () => {
    vi.mocked(fetchCatalogFeed).mockResolvedValue({ ok: false, error: 'Le flux n’a pas pu être récupéré à son adresse.' });
    const { admin, jobUpdates } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, job);

    expect(reindexDocumentFromText).not.toHaveBeenCalled();
    expect(deleteDocument).not.toHaveBeenCalled();
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'error', error_message: 'Le flux n’a pas pu être récupéré à son adresse.' });
    expect(recordSyncOutcome).toHaveBeenCalledWith(admin, expect.objectContaining({ id: 'job1' }), false);
  });

  it('never asks for a field confirmation: without confirmed fields, it stops in error', async () => {
    vi.mocked(fetchCatalogFeed).mockResolvedValue({ ok: true, buffer: Buffer.from(CSV), filename: 'flux.csv', format: 'csv' });
    const { admin, jobUpdates, chatbotUpdates } = fakeAdmin(null);
    await runCatalogImport(admin, job);

    expect(jobUpdates.some((u) => u.status === 'awaiting_confirmation')).toBe(false);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'error' });
    expect(String(jobUpdates.at(-1)?.error_message)).toContain('Champs du catalogue jamais confirmés');
    expect(chatbotUpdates).toEqual([]);
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
  });

  it('applies the same storage rule as a manual import', async () => {
    vi.mocked(fetchCatalogFeed).mockResolvedValue({ ok: true, buffer: Buffer.from(CSV), filename: 'flux.csv', format: 'csv' });
    vi.mocked(checkStorageCap).mockResolvedValueOnce({ ok: false, error: 'Espace de stockage plein.' });
    const { admin, jobUpdates } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, job);

    expect(jobUpdates.at(-1)).toMatchObject({ status: 'error', error_message: 'Espace de stockage plein.' });
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
  });

  it('leaves a manual import untouched: read from Storage, no sync accounting', async () => {
    const { admin, download } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, { ...job, auto_sync: false, source_url: 'https://boutique.test/flux.csv' });

    expect(fetchCatalogFeed).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledTimes(1);
    expect(recordSyncOutcome).not.toHaveBeenCalled();
  });
});
