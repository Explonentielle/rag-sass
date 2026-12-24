// Tests pour lib/admin/platformCapacity.ts et components/ui/ProgressBar.tsx : jauges de l'administration.

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/rag/elasticsearch', () => ({ CHUNKS_INDEX: 'documents_chunks', getEsClient: vi.fn() }));

const { diskFromNodeStats } = await import('./platformCapacity');
const { progressWidthClass } = await import('@/components/ui/ProgressBar');

describe('diskFromNodeStats', () => {
  it('gives the used and total disk of the Elasticsearch machine', () => {
    expect(diskFromNodeStats({ nodes: { a: { fs: { total: { total_in_bytes: 100, available_in_bytes: 30 } } } } })).toEqual({ used: 70, limit: 100 });
  });

  it('gives nothing when the statistics are empty', () => {
    expect(diskFromNodeStats({})).toBeNull();
    expect(diskFromNodeStats({ nodes: { a: {} } })).toBeNull();
  });
});

describe('progressWidthClass', () => {
  it('rounds to steps of 5 % and stays between empty and full', () => {
    expect(progressWidthClass(0)).toBe('w-0');
    expect(progressWidthClass(37)).toBe('w-[35%]');
    expect(progressWidthClass(38)).toBe('w-[40%]');
    expect(progressWidthClass(250)).toBe('w-full');
    expect(progressWidthClass(-3)).toBe('w-0');
    expect(progressWidthClass(Number.NaN)).toBe('w-0');
  });
});
