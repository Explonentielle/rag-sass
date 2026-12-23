import { afterEach, describe, expect, it, vi } from 'vitest';
import { VISITOR_ID_KEY, generateVisitorId, getOrCreateVisitorId } from './visitorId';
import { isValidVisitorId } from './publicChatAccess';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('generateVisitorId', () => {
  it('produces an id accepted by /api/public-chat', () => {
    const id = generateVisitorId();
    expect(id).toMatch(UUID_V4);
    expect(isValidVisitorId(id)).toBe(true);
  });

  it('still works without crypto.randomUUID (site builder previews)', () => {
    vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(171) });
    expect(generateVisitorId()).toMatch(UUID_V4);
    vi.stubGlobal('crypto', undefined);
    expect(generateVisitorId()).toMatch(UUID_V4);
  });
});

describe('getOrCreateVisitorId', () => {
  it('creates and stores an id on the first visit', () => {
    const storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    const visitor = getOrCreateVisitorId();
    expect(visitor.fresh).toBe(true);
    expect(storage.data.get(VISITOR_ID_KEY)).toBe(visitor.id);
  });

  it('reuses the stored id, shared by the bubble and the search bar', () => {
    vi.stubGlobal('localStorage', memoryStorage({ [VISITOR_ID_KEY]: 'abcdef12-3456-4789-8abc-def012345678' }));
    expect(getOrCreateVisitorId()).toEqual({ id: 'abcdef12-3456-4789-8abc-def012345678', fresh: false });
  });

  it('falls back to an unsaved id when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    const visitor = getOrCreateVisitorId();
    expect(visitor.fresh).toBe(true);
    expect(visitor.id).toMatch(UUID_V4);
  });
});
