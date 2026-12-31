import { describe, expect, it } from 'vitest';
import { answerContent, answerFilename, corpusSteps, onlineLabel, stepsTitle, unansweredLink, downvotedLink } from './corpusOverview';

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

describe('unansweredLink', () => {
  it('mène là où l’on peut répondre, sinon là où les questions se lisent', () => {
    const link = (kind: 'site' | 'equipe' | 'analyse', isPublic: boolean) => unansweredLink({ id: 'c', kind, isPublic });
    expect(link('site', true)).toEqual({ href: '/dashboard/chatbots/c?tab=apercu#manque-titre', canAnswer: true });
    expect(link('equipe', false).canAnswer).toBe(true);
    expect(link('site', false)).toEqual({ href: '/dashboard/chatbots/c?tab=statistiques#sans-reponse', canAnswer: true });
    expect(link('analyse', false)).toEqual({ href: '/dashboard/chatbots/c?tab=conversations', canAnswer: false });
  });
});

describe('downvotedLink', () => {
  it('mène aux réponses mal notées, ou aux conversations pour une analyse', () => {
    expect(downvotedLink({ id: 'c', kind: 'site' })).toBe('/dashboard/chatbots/c?tab=statistiques#pas-utiles');
    expect(downvotedLink({ id: 'c', kind: 'analyse' })).toBe('/dashboard/chatbots/c?tab=conversations');
  });
});

describe('réponse à une question', () => {
  it('donne un nom de fichier sûr et stable, et garde la question dans le contenu', () => {
    expect(answerFilename('Livrez-vous à Lille / Roubaix ?')).toBe('Réponse - Livrez-vous à Lille Roubaix.md');
    expect(answerFilename('a'.repeat(300)).length).toBeLessThan(110);
    expect(answerContent(' Livrez-vous\nà Lille ? ', ' Oui. ')).toBe('# Livrez-vous à Lille ?\n\nOui.\n');
  });
});
