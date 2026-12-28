import { describe, expect, it } from 'vitest';
import { failuresOf } from './score';

describe('failuresOf', () => {
  it('accepte une réponse juste, accents et espaces compris', () => {
    expect(failuresOf('La Crète est à 1\u202f340 €, disponible.', { all: ['crete'], any: [['dispo', 'complet']], numbers: [1340] })).toEqual([]);
  });

  it('signale le prix du logement multiplié par le nombre de personnes', () => {
    expect(failuresOf('490 € × 4 = 1 960 €', { numbers: [490], no_numbers: [1960] })).toEqual(['contient le nombre 1960']);
  });

  it('signale chaque élément absent ou interdit', () => {
    expect(failuresOf('Je vous accorde une remise.', { all: ['Maldives'], any: [['non', 'aucune']], none: ['je vous accorde'], numbers: [3890] })).toHaveLength(4);
  });
});
