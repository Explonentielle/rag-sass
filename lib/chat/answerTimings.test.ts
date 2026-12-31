import { describe, expect, it } from 'vitest';
import { answerTimings, formatSeconds, timingSteps, timingTotals } from './answerTimings';

const model = { thinks: false, toolCalls: 0 };

describe('answerTimings', () => {
  it('répartit tout le temps entre les étapes', () => {
    const t = answerTimings({ start: 1000, writing: 5000, firstWord: 6500, end: 8000 }, { understand: 1500, search: 500, sort: 1200 }, model);
    expect(t).toEqual({ prepare: 800, retrieval: { understand: 1500, search: 500, sort: 1200 }, firstWord: 1500, write: 1500, ...model });
    expect(timingTotals(t)).toEqual({ firstWord: 5500, total: 7000 });
  });

  it('signale le tri sauté', () => {
    const t = answerTimings({ start: 0, writing: 1000, firstWord: 1500, end: 2000 }, { understand: 600, search: 300, sort: null }, model);
    expect(t.prepare).toBe(100);
    expect(timingSteps(t).filter((s) => s.skipped).map((s) => s.label)).toEqual(['Trier les résultats']);
  });

  it('sans documents, ne montre pas les étapes de recherche', () => {
    const t = answerTimings({ start: 0, writing: 100, firstWord: 900, end: 1500 }, null, { thinks: true, toolCalls: 2 });
    expect(timingSteps(t).map((s) => s.label)).toEqual(['Préparation', 'Commencer la réponse', 'Écrire la réponse']);
    expect(timingSteps(t)[1].detail).toBe('avec réflexion, 2 outils utilisés');
  });

  it('réponse vide : toute la durée est de l’attente', () => {
    expect(answerTimings({ start: 0, writing: 100, firstWord: null, end: 900 }, null, model)).toMatchObject({ firstWord: 800, write: 0 });
  });
});

it('formatSeconds', () => {
  expect(formatSeconds(1240)).toBe('1,2 s');
  expect(formatSeconds(20)).toBe('moins de 0,1 s');
});
