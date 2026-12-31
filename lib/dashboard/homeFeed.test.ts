import { describe, expect, it } from 'vitest';
import { mergeUnanswered } from './homeFeed';

const q = (question: string, count: number, day: string) => ({ question, count, lastAskedAt: `2026-12-${day}T10:00:00Z` });

describe('mergeUnanswered', () => {
  it('puts the most asked first, then the most recent, and keeps the corpus of each question', () => {
    const merged = mergeUnanswered(
      [
        { id: 'a', name: 'Mode', unanswered: [q('Livrez-vous en Belgique ?', 1, '30'), q('Une carte cadeau ?', 3, '27')] },
        { id: 'b', name: 'Vélos', unanswered: [q('Un prêt de vélo ?', 1, '31')] },
      ],
      2
    );
    expect(merged.map((m) => [m.question, m.corpusId, m.corpusName])).toEqual([
      ['Une carte cadeau ?', 'a', 'Mode'],
      ['Un prêt de vélo ?', 'b', 'Vélos'],
    ]);
  });

  it('is empty when every question got an answer', () => {
    expect(mergeUnanswered([{ id: 'a', name: 'Mode', unanswered: [] }], 5)).toEqual([]);
  });
});
