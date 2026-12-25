import { describe, expect, it } from 'vitest';
import { normalizeTerm, placeQueryTerms, placeTerms, resolvePlace } from '@/lib/rag/geo';

describe('normalizeTerm', () => {
  it('drops case, accents and punctuation', () => {
    expect(normalizeTerm("  Côte d'Azur ")).toBe('cote d azur');
    expect(normalizeTerm('Péninsule Ibérique')).toBe('peninsule iberique');
  });
});

describe('placeTerms', () => {
  it('keeps every level and adds the country, zones and continents of a known place', () => {
    const terms = placeTerms(['Péninsule Ibérique > Canaries > Lanzarote']);
    expect(terms).toEqual(expect.arrayContaining(['peninsule iberique', 'canaries', 'lanzarote', 'espagne', 'europe']));
  });

  it('places a transcontinental country on both continents', () => {
    expect(placeTerms(['Bassin Méditerranéen > Turquie > Istanbul'])).toEqual(
      expect.arrayContaining(['turquie', 'europe', 'asie', 'mediterranee'])
    );
  });

  it('keeps Egypt out of Asia', () => {
    const terms = placeTerms(['Bassin Méditerranéen > Egypte > Louxor']);
    expect(terms).toEqual(expect.arrayContaining(['egypte', 'afrique', 'moyen orient']));
    expect(terms).not.toContain('asie');
  });

  it('splits the city written after a dash, and keeps unknown places as they are', () => {
    expect(placeTerms(['France > Bretagne > Finistère - Bénodet'])).toEqual(
      expect.arrayContaining(['france', 'europe', 'bretagne', 'finistere', 'benodet'])
    );
  });

  it('reads the country before the cities listed in brackets', () => {
    expect(placeTerms(['Vietnam (Hanoï, baie d’Halong, Hué)'])).toEqual(
      expect.arrayContaining(['vietnam', 'asie', 'hanoi', 'hue'])
    );
    expect(placeTerms(['Inde (Delhi, Jaipur)'])).toEqual(expect.arrayContaining(['inde', 'asie']));
  });

  it('recognises an island written with its prefix', () => {
    expect(placeTerms(['Île Maurice'])).toEqual(expect.arrayContaining(['maurice', 'afrique', 'ocean indien']));
  });
});

describe('resolvePlace', () => {
  it('maps a synonym to the place name, and leaves anything else normalized', () => {
    expect(resolvePlace('USA')).toBe('etats unis');
    expect(resolvePlace('Grande-Bretagne')).toBe('royaume uni');
    expect(resolvePlace('Bassin méditerranéen')).toBe('mediterranee');
    expect(resolvePlace('Bretagne')).toBe('bretagne');
  });
});

describe('French regions and departments (roadmap V2 P3.30)', () => {
  it('places a region, a department or a resort in France', () => {
    for (const p of ['Vendée (Saint-Jean-de-Monts)', 'Bretagne (Perros-Guirec)', 'Ardèche (Vallon-Pont-d’Arc)', 'Pyrénées (Cauterets)', 'Alpes (Les Arcs)']) {
      expect(placeTerms([p])).toContain('france');
    }
  });

  it('never places the mountains of another country in France', () => {
    for (const p of ['Suisse (Alpes)', 'Japon (Tokyo, Kyoto, Alpes)', 'Espagne > Pyrénées', 'Vietnam > Nord', 'Grande-Bretagne']) {
      expect(placeTerms([p])).not.toContain('france');
    }
  });
});

describe('placeQueryTerms (roadmap V2 P3.30)', () => {
  it('asks for a country with the places it contains, under all their names', () => {
    expect(placeQueryTerms('France')).toEqual(expect.arrayContaining(['france', 'bretagne', 'vendee', 'corse', 'martinique', 'les arcs']));
    expect(placeQueryTerms('Espagne')).toEqual(expect.arrayContaining(['espagne', 'majorque', 'mallorca']));
    expect(placeQueryTerms('Espagne')).not.toContain('france');
  });

  it('keeps a precise or unknown place as it is', () => {
    expect(placeQueryTerms('Vendée')).toEqual(['vendee']);
    expect(placeQueryTerms('Perros-Guirec')).toEqual(['perros guirec']);
  });
});
