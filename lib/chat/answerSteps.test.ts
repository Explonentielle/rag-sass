import { describe, expect, it } from 'vitest';
import { ANSWER_PROFILES, answerProfile, DEFAULT_ANSWER_STEPS, loadAnswerSteps, parseAnswerSteps } from './answerSteps';

describe('étapes de réponse', () => {
  it('Équilibré garde le fonctionnement d’avant le réglage', () => {
    expect(DEFAULT_ANSWER_STEPS).toEqual({ sort: 'always', think: 'auto' });
    expect(answerProfile(DEFAULT_ANSWER_STEPS)).toBe('balanced');
  });

  it('refuse une valeur inconnue ou incomplète', () => {
    for (const p of ANSWER_PROFILES) expect(parseAnswerSteps(p.steps)).toEqual(p.steps);
    for (const bad of [null, 'fast', {}, { sort: 'auto' }, { sort: 'x', think: 'on' }]) expect(parseAnswerSteps(bad)).toBeNull();
  });

  it('un mélange n’est aucun profil', () => {
    expect(answerProfile({ sort: 'never', think: 'on' })).toBeNull();
  });

  it('répond quand même si la colonne ne peut pas être lue', async () => {
    expect(await loadAnswerSteps({} as never, 'c')).toEqual(DEFAULT_ANSWER_STEPS);
  });
});
