import { describe, expect, it } from 'vitest';
import { matchesName, sortCorpora, type CorpusCardData } from './corpusCards';

const card = (id: string, day: string, questions: number | null, unanswered = 0): CorpusCardData => ({
  id, name: id, createdAt: `2026-12-${day}T10:00:00Z`, type: 'catalogue', kind: 'site', isPublic: true, photo: null,
  stats: questions === null ? null : { questions, unanswered, daily: [] },
});

describe('sortCorpora', () => {
  const corpora = [card('ancien', '01', 12, 1), card('muet', '20', null), card('recent', '30', 0), card('manques', '10', 5, 4)];
  const order = (sort: Parameters<typeof sortCorpora>[1]) => sortCorpora(corpora, sort).map((c) => c.id);

  it('sorts by date, questions or missing answers, the most recent first on a tie', () => {
    expect(order('recent')).toEqual(['recent', 'muet', 'manques', 'ancien']);
    expect(order('questions')).toEqual(['ancien', 'manques', 'recent', 'muet']);
    expect(order('unanswered')).toEqual(['manques', 'ancien', 'recent', 'muet']);
  });
});

describe('matchesName', () => {
  it('ignores accents, case and outer spaces', () => {
    expect(matchesName('Démo Matériaux', ' materiaux ')).toBe(true);
    expect(matchesName('Démo Matériaux', 'mode')).toBe(false);
  });
});
