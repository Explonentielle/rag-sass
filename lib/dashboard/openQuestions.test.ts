import { expect, it } from 'vitest';
import { answerFilename } from './corpusOverview';
import { openQuestions } from './openQuestions';

it('retire une question complétée de la liste et du total, autant de fois qu’elle a été posée', () => {
  const at = '2026-12-28T10:00:00Z';
  const stats = { unanswered: [{ question: 'Vous vendez des parpaings ?', count: 10, lastAskedAt: at }, { question: 'Livrez-vous à Lille ?', count: 1, lastAskedAt: at }], unansweredQuestions: 11 };
  expect(openQuestions(stats, new Set())).toEqual({ list: stats.unanswered, total: 11 });
  const after = openQuestions(stats, new Set([answerFilename('Vous vendez des parpaings ?')]));
  expect(after.total).toBe(1);
  expect(after.list.map((q) => q.question)).toEqual(['Livrez-vous à Lille ?']);
});
