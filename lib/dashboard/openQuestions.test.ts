import { describe, expect, it } from 'vitest';
import { answerFilename } from './corpusOverview';
import { openQuestions, questionKey } from './openQuestions';

const at = '2026-12-28T10:00:00Z';
const stats = {
  unanswered: [
    { question: 'Vous vendez des parpaings ?', count: 10, lastAskedAt: at },
    { question: 'Livrez-vous à Lille ?', count: 1, lastAskedAt: at },
  ],
  unansweredQuestions: 11,
};
const none = new Set<string>();

describe('openQuestions', () => {
  it('retire une question complétée de la liste et du total, autant de fois qu’elle a été posée', () => {
    expect(openQuestions('c', stats, none, none)).toEqual({ list: stats.unanswered, total: 11, ignored: [] });
    const after = openQuestions('c', stats, new Set([answerFilename('Vous vendez des parpaings ?')]), none);
    expect(after.total).toBe(1);
    expect(after.list.map((q) => q.question)).toEqual(['Livrez-vous à Lille ?']);
    expect(after.ignored).toEqual([]);
  });

  it('retire une question écartée et la garde à part pour la rétablir', () => {
    const after = openQuestions('c', stats, none, new Set([questionKey('c', 'livrez vous a lille')]));
    expect(after.total).toBe(10);
    expect(after.list.map((q) => q.question)).toEqual(['Vous vendez des parpaings ?']);
    expect(after.ignored.map((q) => q.question)).toEqual(['Livrez-vous à Lille ?']);
  });

  it('n’écarte une question que dans son corpus', () => {
    expect(openQuestions('c', stats, none, new Set([questionKey('autre', 'Livrez-vous à Lille ?')])).total).toBe(11);
  });
});
