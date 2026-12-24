// Tests pour lib/documents/statusPolling.ts : suivi groupé de la lecture des documents, intervalle croissant.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { POLL_MAX_MS, POLL_START_MS, nextPollDelay, parseStatusIds, stillPending, waitForDocuments } from './statusPolling';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('nextPollDelay', () => {
  it('starts at 5 s, slows down while nothing changes, never above 20 s', () => {
    expect(nextPollDelay(POLL_START_MS, false)).toBe(7500);
    expect(nextPollDelay(7500, false)).toBe(11250);
    expect(nextPollDelay(16875, false)).toBe(POLL_MAX_MS);
    expect(nextPollDelay(POLL_MAX_MS, false)).toBe(POLL_MAX_MS);
  });

  it('goes back to 5 s as soon as a document changed', () => {
    expect(nextPollDelay(POLL_MAX_MS, true)).toBe(POLL_START_MS);
  });
});

describe('parseStatusIds', () => {
  it('accepts 1 to 200 ids, without duplicates', () => {
    expect(parseStatusIds(['a', 'b', 'a'])).toEqual(['a', 'b']);
    expect(parseStatusIds([])).toBeNull();
    expect(parseStatusIds('a')).toBeNull();
    expect(parseStatusIds(['a', 3])).toBeNull();
    expect(parseStatusIds(Array.from({ length: 201 }, (_, i) => `d${i}`))).toBeNull();
  });
});

describe('stillPending', () => {
  it('keeps the documents still being read; a missing one counts as finished', () => {
    expect(stillPending(['a', 'b', 'c', 'd'], { a: 'processing', b: 'indexed', c: 'error' })).toEqual(['a']);
  });
});

describe('waitForDocuments', () => {
  it('asks once per round for all documents, until they are all read', async () => {
    vi.useFakeTimers();
    const answers = [
      { a: 'processing', b: 'pending' },
      { a: 'indexed', b: 'processing' },
      { b: 'indexed' },
    ];
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body));
        return { ok: true, json: async () => ({ statuses: answers.shift() }) };
      })
    );
    const progress: string[][] = [];
    const done = waitForDocuments(['a', 'b'], Date.now() + 60_000, { onProgress: (p) => progress.push(p) });
    await vi.advanceTimersByTimeAsync(POLL_START_MS);
    await vi.advanceTimersByTimeAsync(7500);
    await vi.advanceTimersByTimeAsync(POLL_START_MS);
    await done;
    expect(bodies).toEqual([{ ids: ['a', 'b'] }, { ids: ['a', 'b'] }, { ids: ['b'] }]);
    expect(progress).toEqual([['b'], []]);
  });

  it('stops when asked, without another request', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    let stop = false;
    const done = waitForDocuments(['a'], Date.now() + 60_000, { shouldStop: () => stop });
    stop = true;
    await vi.advanceTimersByTimeAsync(POLL_START_MS);
    await done;
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
