import { describe, expect, it } from 'vitest';
import { filterConversations, listPeople, NO_CONVERSATION_FILTER, type ConversationFilters, type FilterableConversation } from './conversationFilters';

const NOW = Date.parse('2026-12-29T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

function conversation(id: string, over: Partial<FilterableConversation> = {}): FilterableConversation {
  return { id, updatedAt: daysAgo(2), title: `Question ${id}`, identity: { type: 'visitor', visitorId: 'aaaaaaaa-1' }, files: [], contact: null, ...over };
}

const LIST = [
  conversation('a'),
  conversation('b', { updatedAt: daysAgo(40), contact: 'marie@exemple.fr' }),
  conversation('c', { identity: { type: 'visitor', visitorId: 'bbbbbbbb-2' }, files: [{ filename: 'plan.pdf' }] }),
  conversation('d', { identity: { type: 'user', userId: 'cccccccc-3' }, title: null, updatedAt: daysAgo(70) }),
];

const ids = (filters: Partial<ConversationFilters>, labels = new Map<string, string>()) =>
  filterConversations(LIST, { ...NO_CONVERSATION_FILTER, ...filters }, labels, NOW).map((c) => c.id);

describe('filterConversations', () => {
  it('garde tout sans filtre', () => expect(ids({})).toEqual(['a', 'b', 'c', 'd']));

  it('filtre par personne, ou par visiteurs et équipe', () => {
    expect(ids({ person: 'visitor:aaaaaaaa-1' })).toEqual(['a', 'b']);
    expect(ids({ person: 'visitor' })).toEqual(['a', 'b', 'c']);
    expect(ids({ person: 'user' })).toEqual(['d']);
  });

  it('filtre les récentes comme les anciennes', () => {
    expect(ids({ period: '7' })).toEqual(['a', 'c']);
    expect(ids({ period: 'old30' })).toEqual(['b', 'd']);
    expect(ids({ period: 'old60' })).toEqual(['d']);
  });

  it('filtre par contenu', () => {
    expect(ids({ content: 'contact' })).toEqual(['b']);
    expect(ids({ content: 'files' })).toEqual(['c']);
    expect(ids({ content: 'empty' })).toEqual(['d']);
  });

  it('cherche dans le titre, les coordonnées, le fichier, l’identifiant et le nom affiché', () => {
    expect(ids({ query: 'question C' })).toEqual(['c']);
    expect(ids({ query: 'marie@' })).toEqual(['b']);
    expect(ids({ query: 'plan.pdf' })).toEqual(['c']);
    expect(ids({ query: 'bbbbbbbb' })).toEqual(['c']);
    expect(ids({ query: 'paul@' }, new Map([['user:cccccccc-3', 'paul@exemple.fr']]))).toEqual(['d']);
  });
});

describe('listPeople', () => {
  it('compte les conversations et nomme chacun au mieux', () => {
    expect(listPeople(LIST, new Map([['cccccccc-3', 'paul@exemple.fr']]))).toEqual([
      { key: 'visitor:aaaaaaaa-1', type: 'visitor', label: 'marie@exemple.fr', count: 2 },
      { key: 'user:cccccccc-3', type: 'user', label: 'paul@exemple.fr', count: 1 },
      { key: 'visitor:bbbbbbbb-2', type: 'visitor', label: 'Visiteur bbbbbbbb', count: 1 },
    ]);
  });
});
