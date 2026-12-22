import { describe, expect, it } from 'vitest';
import { allRows, ROWS_PAGE } from './allRows';

const table = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('allRows', () => {
  it('reads page after page until a short page', async () => {
    const ranges: [number, number][] = [];
    const { rows, error } = await allRows(async (from, to) => {
      ranges.push([from, to]);
      return { data: table(2 * ROWS_PAGE + 3).slice(from, to + 1), error: null };
    });
    expect(rows).toEqual(table(2003));
    expect(error).toBeNull();
    expect(ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('asks one more page when the last one is exactly full', async () => {
    let calls = 0;
    const { rows } = await allRows(async (from, to) => {
      calls++;
      return { data: table(ROWS_PAGE).slice(from, to + 1), error: null };
    });
    expect(rows).toHaveLength(1000);
    expect(calls).toBe(2);
  });

  it('stops on an error and keeps the rows already read', async () => {
    const { rows, error } = await allRows(async (from, to) =>
      from === 0 ? { data: table(1500).slice(from, to + 1), error: null } : { data: null, error: { message: 'délai dépassé' } }
    );
    expect(rows).toHaveLength(1000);
    expect(error).toBe('délai dépassé');
  });
});
