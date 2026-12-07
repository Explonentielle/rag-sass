// Tests pour lib/rag/originals.ts : originaux des sources (item 100), avec un Storage simulé.

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn() }));

const { storeOriginal, pageSnapshotName } = await import('./originals');
const { originalLabel } = await import('@/components/OpenOriginalButton');

function fakeSupabase(opts: { uploadError?: string; updateError?: string } = {}) {
  const uploads: { path: string; body: Buffer; contentType?: string }[] = [];
  const removed: string[][] = [];
  const updates: Record<string, unknown>[] = [];
  const supabase = {
    storage: {
      from: () => ({
        upload: async (path: string, body: Buffer, o: { contentType?: string }) => {
          uploads.push({ path, body, contentType: o.contentType });
          return { error: opts.uploadError ? { message: opts.uploadError } : null };
        },
        remove: async (paths: string[]) => {
          removed.push(paths);
          return { error: null };
        },
      }),
    },
    from: () => ({
      update: (patch: Record<string, unknown>) => ({
        eq: async () => {
          updates.push(patch);
          return { error: opts.updateError ? { message: opts.updateError } : null };
        },
      }),
    }),
  };
  return { supabase: supabase as never, uploads, removed, updates };
}

const base = { organizationId: 'org1', chatbotId: 'c1', documentId: 'd1', contentType: 'text/markdown' };

describe('storeOriginal', () => {
  it('stores the original under the organization folder and links it to the document', async () => {
    const { supabase, uploads, updates, removed } = fakeSupabase();
    const path = await storeOriginal(supabase, { ...base, filename: 'Compte rendu.md', body: '# Titre\n\nTexte' });

    expect(path).toMatch(/^org1\/c1\/[0-9a-f-]{36}-Compte_rendu\.md$/);
    expect(uploads[0].body.toString('utf-8')).toBe('# Titre\n\nTexte');
    expect(updates).toEqual([{ storage_path: path }]);
    expect(removed).toEqual([]);
  });

  it('writes a new file then removes the previous one (no update rule on the bucket)', async () => {
    const { supabase, removed } = fakeSupabase();
    const path = await storeOriginal(supabase, { ...base, filename: 'site.html', body: '<html></html>', previousPath: 'org1/c1/old.html' });
    expect(path).not.toBe('org1/c1/old.html');
    expect(removed).toEqual([['org1/c1/old.html']]);
  });

  it('never blocks the document: an upload failure returns null and links nothing', async () => {
    const { supabase, updates } = fakeSupabase({ uploadError: 'Bucket plein' });
    expect(await storeOriginal(supabase, { ...base, filename: 'a.md', body: 'x' })).toBeNull();
    expect(updates).toEqual([]);
  });

  it('removes the uploaded file when the document cannot be linked to it', async () => {
    const { supabase, uploads, removed } = fakeSupabase({ updateError: 'RLS' });
    expect(await storeOriginal(supabase, { ...base, filename: 'a.md', body: 'x' })).toBeNull();
    expect(removed).toEqual([[uploads[0].path]]);
  });
});

describe('pageSnapshotName', () => {
  it('names the snapshot after the host', () => {
    expect(pageSnapshotName('https://www.exemple.fr/tarifs?x=1')).toBe('www.exemple.fr.html');
    expect(pageSnapshotName('pas une adresse')).toBe('page.html');
  });
});

describe('originalLabel', () => {
  const doc = { file_type: 'pdf', storage_path: null, source_url: null, source_provider: null };

  it('labels what can be opened, and nothing otherwise', () => {
    expect(originalLabel({ ...doc, storage_path: 'org1/c1/a.pdf' })).toBe('Original');
    expect(originalLabel({ ...doc, file_type: 'url', storage_path: 'org1/c1/p.html', source_url: 'https://a.fr' })).toBe('Page enregistrée');
    expect(originalLabel({ ...doc, file_type: 'url', source_url: 'https://a.fr' })).toBe('Page en ligne');
    expect(originalLabel({ ...doc, file_type: 'md', source_provider: 'generated' })).toBe('Document généré');
    expect(originalLabel(doc)).toBeNull();
  });
});
