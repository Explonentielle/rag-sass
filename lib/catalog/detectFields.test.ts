import { describe, expect, it } from 'vitest';
import { detectColumns, type CatalogRow } from '@/lib/catalog/parseCatalog';
import { detectCatalogFields } from '@/lib/catalog/detectFields';

const travel: CatalogRow[] = [
  { Titre: 'Camping Les Pins', Référence: '703463', Type: 'camping', Destination: 'France > Bretagne', Départ: '', Formule: 'Logement seul', Prix: 'à partir de 201 €', Durée: '4 jours / 3 nuits', URL: 'https://exemple.fr/1' },
  { Titre: 'Circuit Maroc', Référence: '146347', Type: 'circuit', Destination: 'Maghreb > Maroc > Marrakech', Départ: 'Paris', Formule: 'Pension complète', Prix: 'à partir de 576 €', Durée: '8 jours / 7 nuits', URL: 'https://exemple.fr/2' },
  { Titre: 'Hôtel Lanzarote', Référence: '264327', Type: "séjour à l'étranger", Destination: 'Péninsule Ibérique > Canaries > Lanzarote', Départ: 'Nantes', Formule: 'Tout compris', Prix: 'à partir de 240 €', Durée: '4 jours / 2 nuits', URL: 'https://exemple.fr/3' },
];

const materials: CatalogRow[] = Array.from({ length: 30 }, (_, i) => ({
  Désignation: `Panneau isolant ${i}`,
  Gamme: i % 2 ? 'Laine de verre' : 'Laine de roche',
  Épaisseur: `${60 + i * 10} mm`,
  'Lambda (W/m.K)': `0,0${30 + (i % 5)}`,
  'Code article': `ISO-${1000 + i}`,
  Descriptif: `Panneau semi-rigide pour l'isolation des combles et des murs par l'intérieur, référence ${i}, conforme aux exigences de la réglementation thermique en vigueur.`,
}));

describe('detectCatalogFields', () => {
  it('proposes the travel fields, places first, with the values of the lists', () => {
    const fields = detectCatalogFields(travel, detectColumns(travel));
    expect(fields.map((f) => `${f.key}:${f.type}`)).toEqual([
      'destination:lieu',
      'depart:lieu',
      'categorie:liste',
      'formule:liste',
      'prix:prix',
      'duree:duree',
    ]);
    expect(fields.find((f) => f.key === 'formule')?.examples).toEqual(['Logement seul', 'Pension complète', 'Tout compris']);
  });

  it('proposes technical fields with their unit, and leaves out identifiers and long descriptions', () => {
    const fields = detectCatalogFields(materials, detectColumns(materials));
    expect(fields.map((f) => `${f.key}:${f.type}${f.unit ? `:${f.unit}` : ''}`)).toEqual([
      'categorie:liste',
      'epaisseur:nombre:mm',
      'lambda_w_m_k:nombre',
    ]);
  });

  it('proposes nothing for an empty file', () => {
    expect(detectCatalogFields([], { title: null, url: null, image: null, key: null, description: null })).toEqual([]);
  });
});

describe('detectCatalogFields on a JSON export', () => {
  const rows: CatalogRow[] = [
    { pid: '222606', url: 'https://exemple.fr/1', name: 'Hôtel Ibis Londres', category: "séjour à l'étranger", destination: 'Europe du Nord > Grande Bretagne > Londres', duration: '3 jours / 2 nuits', departure: 'Nantes', priceFrom: '193', availability: 'InStock', file: '222606-hotel-ibis.md', fetchedAt: '2026-12-08T15:56:55.502Z', detailLines: '175' },
    { pid: '738334', url: 'https://exemple.fr/2', name: 'Hotel Stalis Resort', category: "séjour à l'étranger", destination: 'Bassin Méditerranéen > Grèce > Crète', duration: '5 jours / 4 nuits', departure: 'Bâle/Mulhouse', priceFrom: '282', availability: 'InStock', file: '738334-hotel-stalis.md', fetchedAt: '2026-12-08T15:56:57.629Z', detailLines: '137' },
    { pid: '636665', url: 'https://exemple.fr/3', name: 'Hôtel Amari Pattaya', category: "séjour à l'étranger", destination: 'Asie > Thailande > Pattaya', duration: '8 jours / 5 nuits', departure: 'Francfort', priceFrom: '', availability: 'OutOfStock', file: '636665-hotel-amari.md', fetchedAt: '2026-12-08T15:56:59.734Z', detailLines: '239' },
  ];

  it('reads English and camelCase column names, and leaves out source files, timestamps and counters', () => {
    const fields = detectCatalogFields(rows, detectColumns(rows));
    expect(fields.map((f) => `${f.label}:${f.type}`)).toEqual([
      'Destination:lieu',
      'Départ:lieu',
      'Catégorie:liste',
      'Disponibilité:liste',
      'Prix:prix',
      'Durée:duree',
    ]);
    // Les fiches écrites en français dans le même corpus sont lues avec les mêmes champs.
    expect(fields.find((f) => f.label === 'Prix')?.columns).toEqual(expect.arrayContaining(['priceFrom', 'prix']));
  });
});
