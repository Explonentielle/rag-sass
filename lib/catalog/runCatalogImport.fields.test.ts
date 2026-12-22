// Tests pour lib/catalog/runCatalogImport.ts : champs du catalogue proposés,
// confirmés ou appliqués à l'import (roadmap V2 P3.1 bis).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogField, ImportJobRow } from '@/types/database';

vi.mock('@/lib/rag/ingest', () => ({ reindexDocumentFromText: vi.fn(async () => ({ status: 'indexed' })) }));
// Compte rendu de qualité (P3.20) simulé : jamais d'appel au modèle dans les tests.
vi.mock('@/lib/catalog/qualityReport', () => ({ catalogQualityReport: vi.fn(async () => ({ rows: 0, rowLabel: 'ligne', issues: [], sampled: false })) }));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { runCatalogImport, withFileExamples } = await import('./runCatalogImport');
const { reindexDocumentFromText } = await import('@/lib/rag/ingest');

const CSV = 'nom;formule;prix\nCircuit Maroc;Demi-pension;576 €\nSéjour Crète;Tout compris;562 €\n';

const job: ImportJobRow = {
  id: 'job1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  kind: 'catalog',
  status: 'running',
  filename: 'catalogue.csv',
  file_format: 'csv',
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
  created_at: '2026-12-09T10:00:00Z',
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

function fakeAdmin(catalogFields: CatalogField[] | null) {
  const jobUpdates: Record<string, unknown>[] = [];
  const chatbotUpdates: Record<string, unknown>[] = [];
  const inserted: Record<string, unknown>[] = [];
  const admin = {
    storage: { from: () => ({ download: async () => ({ data: new Blob([CSV]), error: null }) }) },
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
        select: () => ({ eq: () => ({ eq: () => ({ range: async () => ({ data: [], error: null }) }) }) }),
        insert: (row: Record<string, unknown>) => ({
          select: () => ({ single: async () => (inserted.push(row), { data: { id: `doc-${inserted.length}` }, error: null }) }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
    },
  };
  return { admin: admin as never, jobUpdates, chatbotUpdates, inserted };
}

describe('runCatalogImport, catalog fields', () => {
  beforeEach(() => vi.mocked(reindexDocumentFromText).mockClear());

  it('stops and proposes fields for a corpus without fields when the import comes from the application', async () => {
    const { admin, jobUpdates, chatbotUpdates, inserted } = fakeAdmin(null);
    await runCatalogImport(admin, { ...job, confirm_fields: true });

    expect(jobUpdates).toHaveLength(1);
    expect(jobUpdates[0]).toMatchObject({ status: 'awaiting_confirmation', total: 2 });
    expect((jobUpdates[0].detected_fields as CatalogField[]).map((f) => `${f.key}:${f.type}`)).toEqual(['formule:liste', 'prix:prix']);
    expect(chatbotUpdates).toEqual([]);
    expect(inserted).toEqual([]);
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
  });

  it('applies the proposed fields at once for an import through MCP, and indexes with them', async () => {
    const { admin, chatbotUpdates, inserted } = fakeAdmin(null);
    await runCatalogImport(admin, job);

    const saved = chatbotUpdates[0].catalog_fields as CatalogField[];
    expect(saved.map((f) => f.key)).toEqual(['formule', 'prix']);
    expect(inserted).toHaveLength(2);
    expect(vi.mocked(reindexDocumentFromText).mock.calls.every(([, p]) => p.catalogFields === saved)).toBe(true);
  });

  it('fills the values of a list field set without any, and indexes with them', async () => {
    const fields: CatalogField[] = [
      { key: 'formule', label: 'Formule', type: 'liste', unit: null, columns: ['formule'], examples: [], hints: 'être libre : sans pension' },
      { key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] },
    ];
    const { admin, chatbotUpdates } = fakeAdmin(fields);
    await runCatalogImport(admin, job);

    const saved = chatbotUpdates[0]?.catalog_fields as CatalogField[];
    expect(saved.find((f) => f.key === 'formule')).toMatchObject({ examples: ['Demi-pension', 'Tout compris'], hints: 'être libre : sans pension' });
    expect(saved.find((f) => f.key === 'prix')).toEqual(fields[1]);
    expect(vi.mocked(reindexDocumentFromText).mock.calls.every(([, p]) => p.catalogFields === saved)).toBe(true);
  });

  it('never changes a list field that already has values, nor one missing from the file', () => {
    const detected: CatalogField[] = [
      { key: 'formule', label: 'Formule', type: 'liste', unit: null, columns: ['formule'], examples: ['Demi-pension'] },
    ];
    const known: CatalogField = { key: 'formule', label: 'Formule', type: 'liste', unit: null, columns: [], examples: ['Pension complète'] };
    const absent: CatalogField = { key: 'marque', label: 'Marque', type: 'liste', unit: null, columns: [], examples: [] };
    expect(withFileExamples([known, absent], detected)).toBeNull();
  });

  it('keeps the fields already set on the corpus', async () => {
    const fields: CatalogField[] = [{ key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] }];
    const { admin, chatbotUpdates } = fakeAdmin(fields);
    await runCatalogImport(admin, { ...job, confirm_fields: true });

    expect(chatbotUpdates).toEqual([]);
    expect(vi.mocked(reindexDocumentFromText).mock.calls.map(([, p]) => p.catalogFields)).toEqual([fields, fields]);
  });
});
