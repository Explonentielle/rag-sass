import { describe, expect, it } from 'vitest';
import { mergeResumedCounters } from './runCatalogImport';

const counters = (created: number, updated: number, unchanged: number) => ({
  processed: created + updated + unchanged,
  created_count: created,
  updated_count: updated,
  unchanged_count: unchanged,
  failed_count: 0,
  skipped_count: 0,
  removed_count: 0,
});

describe('mergeResumedCounters', () => {
  it('ne change rien pour un import qui n’a pas été repris', () => {
    expect(mergeResumedCounters({ created: 0, updated: 0 }, counters(3528, 0, 0))).toMatchObject({
      created_count: 3528,
      updated_count: 0,
      unchanged_count: 0,
    });
  });

  // Catalogue d'un client, 2026-12-23 : travailleur relancé en cours d'import, bilan « 662 créés » pour 3 528 produits.
  it('garde les créations du premier passage, revues « inchangées » par le second', () => {
    expect(mergeResumedCounters({ created: 2866, updated: 0 }, counters(662, 0, 2866))).toMatchObject({
      created_count: 3528,
      updated_count: 0,
      unchanged_count: 0,
    });
  });

  it('garde aussi les mises à jour et les vrais inchangés d’un réimport repris', () => {
    expect(mergeResumedCounters({ created: 10, updated: 40 }, counters(5, 2, 150))).toMatchObject({
      created_count: 15,
      updated_count: 42,
      unchanged_count: 100,
    });
  });
});
