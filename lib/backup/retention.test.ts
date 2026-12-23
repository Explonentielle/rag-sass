// Tests de la rétention et du calendrier des sauvegardes (roadmap V2 P6.17) : 7 quotidiennes, 4 hebdomadaires, rattrapage.

import { describe, expect, it } from 'vitest';
import {
  backupStamp,
  expiredDatedFolders,
  firstRunAt,
  isoWeekKey,
  nextRunAfter,
  nextScheduledRun,
  parseBackupStamp,
  selectRetained,
} from './retention';
import { snapshotsToDelete, snapshotName } from './elasticsearch';

const DAY = 24 * 3600_000;
const NOW = Date.parse('2026-12-23T02:15:00Z');

/** Une sauvegarde par jour à 2 h 15 pendant n jours, la plus récente aujourd'hui. */
function daily(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `d${i}`, time: NOW - i * DAY }));
}

describe('selectRetained', () => {
  it('keeps everything while there are fewer than 7 backups', () => {
    const { keep, remove } = selectRetained(daily(5));
    expect(keep).toHaveLength(5);
    expect(remove).toHaveLength(0);
  });

  it('keeps the 7 latest days and the latest backup of the 4 latest weeks, after 60 days', () => {
    const items = daily(60);
    const { keep, remove } = selectRetained(items);
    const kept = keep.map((k) => k.id);
    // 7 derniers jours : du 23 au 17 décembre.
    expect(kept.slice(0, 7)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6']);
    // Semaines ISO : 52 (21 au 23/12, déjà gardée par d0), 51 (dimanche 20/12 = d3), 50 (13/12 = d10), 49 (6/12 = d17).
    expect(kept).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd10', 'd17']);
    expect(keep.length + remove.length).toBe(60);
    expect(remove.map((r) => r.id)).toContain('d7');
    expect(remove.map((r) => r.id)).toContain('d59');
  });

  it('keeps only the latest backup of a day when several ran the same day', () => {
    const items = [
      { id: 'morning', time: NOW },
      { id: 'manual', time: NOW + 3 * 3600_000 },
      ...daily(10).slice(1),
    ];
    const { keep, remove } = selectRetained(items);
    expect(keep.map((k) => k.id)).toContain('manual');
    expect(remove.map((r) => r.id)).toContain('morning');
  });

  it('never wipes old backups after an interruption: counts days that have a backup, not calendar days', () => {
    const old = daily(9).map((item) => ({ ...item, time: item.time - 40 * DAY }));
    const { keep } = selectRetained([{ id: 'today', time: NOW }, ...old]);
    expect(keep).toHaveLength(7);
    expect(keep[0].id).toBe('today');
  });

  it('keeps an item with an unreadable date rather than deleting it', () => {
    const { keep } = selectRetained([...daily(20), { id: 'weird', time: Number.NaN }]);
    expect(keep.map((k) => k.id)).toContain('weird');
  });

  it('uses ISO weeks (monday to sunday, UTC)', () => {
    expect(isoWeekKey(Date.parse('2026-12-21T00:00:00Z'))).toBe('2026-W52');
    expect(isoWeekKey(Date.parse('2026-12-20T23:59:59Z'))).toBe('2026-W51');
    expect(isoWeekKey(Date.parse('2027-01-01T12:00:00Z'))).toBe('2026-W53');
  });
});

describe('snapshotsToDelete', () => {
  it('applies the retention to automatic snapshots only, and drops failed ones', () => {
    const snapshots = [
      ...daily(10).map((d, i) => ({ name: `auto-${i}`, time: d.time, state: 'SUCCESS', indices: 1 })),
      { name: 'auto-broken', time: NOW - DAY / 2, state: 'PARTIAL', indices: 1 },
      { name: 'auto-running', time: NOW, state: 'IN_PROGRESS', indices: 1 },
      { name: 'before-migration', time: NOW - 90 * DAY, state: 'SUCCESS', indices: 1 },
    ];
    const toDelete = snapshotsToDelete(snapshots);
    expect(toDelete).toContain('auto-broken');
    expect(toDelete).toContain('auto-7');
    expect(toDelete).not.toContain('auto-0');
    expect(toDelete).not.toContain('auto-running');
    expect(toDelete).not.toContain('before-migration');
  });

  it('names snapshots in lowercase, as Elasticsearch requires', () => {
    expect(snapshotName(new Date(NOW))).toBe('auto-2026-12-23t021500z');
  });
});

describe('stamps and dated folders', () => {
  it('round-trips a backup stamp', () => {
    expect(backupStamp(new Date(NOW))).toBe('2026-12-23T021500Z');
    expect(parseBackupStamp('2026-12-23T021500Z')).toBe(NOW);
    expect(parseBackupStamp('2026-12-23T021500Z.partial')).toBeNaN();
  });

  it('lists only dated folders older than the limit', () => {
    const names = ['2026-12-01/', '2026-12-10/', '2026-12-22', 'notes/'];
    expect(expiredDatedFolders(names, NOW, 14)).toEqual(['2026-12-01/']);
  });
});

describe('schedule', () => {
  it('runs at the next full hour UTC, tomorrow if already passed', () => {
    expect(new Date(nextScheduledRun(Date.parse('2026-12-23T01:00:00Z'), 2)).toISOString()).toBe('2026-12-23T02:00:00.000Z');
    expect(new Date(nextScheduledRun(Date.parse('2026-12-23T02:00:00Z'), 2)).toISOString()).toBe('2026-12-24T02:00:00.000Z');
  });

  it('catches up shortly after start when the last success is missing or older than 25 hours', () => {
    const now = Date.parse('2026-12-23T10:00:00Z');
    expect(firstRunAt(now, 2, null)).toBe(now + 2 * 60_000);
    expect(firstRunAt(now, 2, now - 26 * 3600_000)).toBe(now + 2 * 60_000);
    expect(new Date(firstRunAt(now, 2, now - 8 * 3600_000)).toISOString()).toBe('2026-12-24T02:00:00.000Z');
  });

  it('retries once 2 hours after a first failure, then waits for the scheduled hour', () => {
    const now = Date.parse('2026-12-23T02:30:00Z');
    expect(new Date(nextRunAfter(now, 2, false, 1)).toISOString()).toBe('2026-12-23T04:30:00.000Z');
    expect(new Date(nextRunAfter(now, 2, false, 2)).toISOString()).toBe('2026-12-24T02:00:00.000Z');
    expect(new Date(nextRunAfter(now, 2, true, 0)).toISOString()).toBe('2026-12-24T02:00:00.000Z');
    const late = Date.parse('2026-12-24T01:00:00Z');
    expect(new Date(nextRunAfter(late, 2, false, 1)).toISOString()).toBe('2026-12-24T02:00:00.000Z');
  });
});
