import { describe, expect, it } from 'vitest';
import { contactsNotFromVisitor } from './toolGuards';

describe('contactsNotFromVisitor', () => {
  it('accepte un email écrit par le visiteur, quelle que soit la casse', () => {
    expect(contactsNotFromVisitor(['Jean, Jean.Dupont@Exemple.fr'], ['mon mail : jean.dupont@exemple.fr'])).toEqual([]);
  });

  it('refuse un email absent des messages du visiteur', () => {
    expect(contactsNotFromVisitor(['pirate@exemple.net'], ['Rappelez-moi demain'])).toEqual(['pirate@exemple.net']);
  });

  it('reconnaît un même numéro écrit avec ou sans indicatif et séparateurs', () => {
    expect(contactsNotFromVisitor(['+33 6 12 34 56 78'], ['appelez le 06.12.34.56.78'])).toEqual([]);
  });

  it('refuse un numéro absent des messages du visiteur', () => {
    expect(contactsNotFromVisitor(['0799887766'], ['appelez le 06 12 34 56 78'])).toHaveLength(1);
  });

  it('laisse passer un champ sans coordonnées, comme un refus de les donner', () => {
    expect(contactsNotFromVisitor(['A refusé de donner ses coordonnées'], ['non merci'])).toEqual([]);
  });

  it("ne prend pas une date ou une heure pour un numéro", () => {
    expect(contactsNotFromVisitor(['Jean, disponible le 2026-12-01 à 14:00'], ['Jean'])).toEqual([]);
  });
});
