import { describe, expect, it } from 'vitest';
import { hintsExample, isSecondaryValue, toggleSecondaryValue } from './fieldHelp';

describe('hintsExample', () => {
  it('builds the example from a real value of the field', () => {
    expect(hintsExample('liste', ['Occasion', 'Neuf'], '')).toBe('« pas d’occasion », « sans occasion » : exclure Occasion');
    expect(hintsExample('liste', ['Rupture'], '')).toBe('« pas de rupture », « sans rupture » : exclure Rupture');
  });

  it('gives an example matching the type, with the unit of a number', () => {
    expect(hintsExample('nombre', [], 'mm')).toBe('« épais », « costaud » : au moins 100 mm');
    expect(hintsExample('prix', [], '')).toContain('moins de 50 €');
  });
});

describe('secondary values', () => {
  it('toggles a value on and off, case aside, keeping the others', () => {
    expect(toggleSecondaryValue('', 'Option')).toBe('Option');
    expect(toggleSecondaryValue('Option, assurance', 'Excursion')).toBe('Option, assurance, Excursion');
    expect(toggleSecondaryValue('option, Assurance', 'Option')).toBe('Assurance');
    expect(isSecondaryValue('option, assurance', 'Assurance')).toBe(true);
    expect(isSecondaryValue('option', 'Circuit')).toBe(false);
  });
});
