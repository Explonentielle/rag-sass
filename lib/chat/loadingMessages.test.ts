// Tests pour lib/chat/loadingMessages.ts — résolution des messages de
// chargement personnalisés vs valeurs par défaut (roadmap item 47).

import { describe, it, expect } from 'vitest';
import { resolveLoadingMessages, DEFAULT_LOADING_MESSAGES, describeLoadingStep } from './loadingMessages';

describe('resolveLoadingMessages', () => {
  it('returns the defaults when no custom messages are given', () => {
    expect(resolveLoadingMessages(undefined)).toEqual(DEFAULT_LOADING_MESSAGES);
    expect(resolveLoadingMessages(null)).toEqual(DEFAULT_LOADING_MESSAGES);
    expect(resolveLoadingMessages([])).toEqual(DEFAULT_LOADING_MESSAGES);
  });

  it('returns the custom messages, trimmed, when provided', () => {
    expect(resolveLoadingMessages(['  Un instant...  ', 'Je prépare votre réponse...'])).toEqual([
      'Un instant...',
      'Je prépare votre réponse...',
    ]);
  });

  it('falls back to defaults if every custom message is blank', () => {
    expect(resolveLoadingMessages(['   ', ''])).toEqual(DEFAULT_LOADING_MESSAGES);
  });

  it('drops only the blank entries, keeps the real ones', () => {
    expect(resolveLoadingMessages(['Un instant...', '  ', 'Presque fini...'])).toEqual([
      'Un instant...',
      'Presque fini...',
    ]);
  });
});

describe('describeLoadingStep', () => {
  it('names the searched topic, shortened past 50 characters', () => {
    expect(describeLoadingStep({ step: 'searching', topic: 'isolant' })).toBe('Je cherche "isolant" dans nos informations…');
    expect(describeLoadingStep({ step: 'searching' })).toBe('Je cherche dans nos informations…');
    expect(describeLoadingStep({ step: 'searching', topic: 'x'.repeat(80) })).toBe(`Je cherche "${'x'.repeat(50)}…" dans nos informations…`);
  });

  it('counts the documents being read', () => {
    expect(describeLoadingStep({ step: 'reading', count: 3 })).toBe('Je lis 3 documents…');
    expect(describeLoadingStep({ step: 'reading' })).toBe('Je lis le document…');
  });

  it('keeps the current message for an unknown step', () => {
    expect(describeLoadingStep({ step: 'unknown' })).toBeNull();
  });
});
