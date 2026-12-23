// Tests pour lib/documents/pendingSiteImport.ts : reprise d'un ajout de pages interrompu.

import { describe, expect, it } from 'vitest';
import { clearPendingSiteImport, pendingSiteImportKey, readPendingSiteImport, savePendingSiteImport } from './pendingSiteImport';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('pending site import', () => {
  it('keeps the remaining pages per corpus and gives them back', () => {
    const store = memoryStore();
    savePendingSiteImport(store, 'c1', { remaining: ['https://a.fr/2', 'https://a.fr/3'], done: 15, total: 17 });
    expect(readPendingSiteImport(store, 'c1')).toEqual({ remaining: ['https://a.fr/2', 'https://a.fr/3'], done: 15, total: 17 });
    expect(readPendingSiteImport(store, 'c2')).toBeNull();
  });

  it('forgets an import with nothing left, and clears on demand', () => {
    const store = memoryStore();
    savePendingSiteImport(store, 'c1', { remaining: ['https://a.fr/2'], done: 1, total: 2 });
    savePendingSiteImport(store, 'c1', { remaining: [], done: 2, total: 2 });
    expect(store.data.has(pendingSiteImportKey('c1'))).toBe(false);
    savePendingSiteImport(store, 'c1', { remaining: ['https://a.fr/2'], done: 1, total: 2 });
    clearPendingSiteImport(store, 'c1');
    expect(readPendingSiteImport(store, 'c1')).toBeNull();
  });

  it('drops an unreadable value instead of breaking the page', () => {
    const store = memoryStore();
    store.setItem(pendingSiteImportKey('c1'), '{pas du json');
    expect(readPendingSiteImport(store, 'c1')).toBeNull();
    expect(store.data.size).toBe(0);
    store.setItem(pendingSiteImportKey('c1'), JSON.stringify({ remaining: ['https://a.fr/1', 3], done: -2, total: 0 }));
    expect(readPendingSiteImport(store, 'c1')).toEqual({ remaining: ['https://a.fr/1'], done: 0, total: 1 });
  });

  it('never throws when the storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('bloqué');
      },
      setItem: () => {
        throw new Error('plein');
      },
      removeItem: () => {
        throw new Error('bloqué');
      },
    };
    expect(readPendingSiteImport(blocked, 'c1')).toBeNull();
    expect(() => savePendingSiteImport(blocked, 'c1', { remaining: ['x'], done: 0, total: 1 })).not.toThrow();
    expect(() => clearPendingSiteImport(blocked, 'c1')).not.toThrow();
  });
});
