import { describe, expect, it } from 'vitest';
import { answerContent, answerFilename, corpusSteps, onlineLabel, stepsTitle } from './corpusOverview';

describe('corpusSteps', () => {
  it('garde l’installation à faire et compte les étapes restantes', () => {
    const fresh = corpusSteps({ documents: 0, conversations: 0, welcomed: false });
    expect(fresh.map((s) => s.done)).toEqual([false, false, false, false]);
    expect(stepsTitle(fresh)).toBe('Encore quatre étapes avant la mise en ligne');
    const ready = corpusSteps({ documents: 148, conversations: 1, welcomed: true });
    expect(ready.map((s) => s.done)).toEqual([true, true, true, false]);
    expect(ready[0].detail).toBe('148 contenus lus');
    expect(ready[1].detail).toBe('1 conversation d’essai');
    expect(stepsTitle(ready)).toBe('Plus qu’une étape avant la mise en ligne');
  });
});

describe('onlineLabel', () => {
  it('nomme le site, sans doublon « www » ni adresse locale', () => {
    expect(onlineLabel(['https://www.exemple.fr', 'https://exemple.fr', 'http://localhost:3000'])).toBe('En ligne sur exemple.fr');
    expect(onlineLabel(['https://a.fr', 'https://b.fr', 'https://c.fr'])).toBe('En ligne sur a.fr et 2 autres sites');
    for (const none of [null, [], ['pas une adresse']]) expect(onlineLabel(none)).toBe('En ligne');
  });
});

describe('réponse à une question', () => {
  it('donne un nom de fichier sûr et stable, et garde la question dans le contenu', () => {
    expect(answerFilename('Livrez-vous à Lille / Roubaix ?')).toBe('Réponse - Livrez-vous à Lille Roubaix.md');
    expect(answerFilename('a'.repeat(300)).length).toBeLessThan(110);
    expect(answerContent(' Livrez-vous\nà Lille ? ', ' Oui. ')).toBe('# Livrez-vous à Lille ?\n\nOui.\n');
  });
});
