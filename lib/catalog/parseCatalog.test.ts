// Tests pour lib/catalog/parseCatalog.ts : lecture d'un catalogue, une ligne = une fiche produit (item 105).

import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { catalogProducts, detectCatalogFormat, parseCatalog } from './parseCatalog';

describe('detectCatalogFormat', () => {
  it('reads the format from the extension', () => {
    expect(detectCatalogFormat('catalogue.csv')).toBe('csv');
    expect(detectCatalogFormat('produits.JSONL')).toBe('json');
    expect(detectCatalogFormat('tarifs.xlsx')).toBe('xlsx');
    expect(detectCatalogFormat('notice.pdf')).toBeNull();
  });
});

describe('parseCatalog', () => {
  it('reads a French CSV with semicolons and accents', () => {
    const csv = '﻿Nom;Prix;Départ\nCircuit Maroc;576 €;Nantes\nSéjour Crète;562 €;Genève\n';
    expect(parseCatalog(Buffer.from(csv), 'csv')).toEqual([
      { Nom: 'Circuit Maroc', Prix: '576 €', Départ: 'Nantes' },
      { Nom: 'Séjour Crète', Prix: '562 €', Départ: 'Genève' },
    ]);
  });

  it('reads a JSON list, a wrapped list and JSON Lines, flattening one level', () => {
    const list = JSON.stringify([{ name: 'A', price: { min: 5, currency: 'EUR' } }]);
    expect(parseCatalog(Buffer.from(list), 'json')).toEqual([{ name: 'A', 'price min': '5', 'price currency': 'EUR' }]);
    expect(parseCatalog(Buffer.from(JSON.stringify({ products: [{ name: 'B' }] })), 'json')).toEqual([{ name: 'B' }]);
    expect(parseCatalog(Buffer.from('{"name":"C"}\n{"name":"D"}\n'), 'json')).toEqual([{ name: 'C' }, { name: 'D' }]);
  });

  it('reads the first sheet of an Excel file', () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ Désignation: 'Ciment 35 kg', 'Code article': 'C35' }]), 'Produits');
    const buffer = Buffer.from(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
    expect(parseCatalog(buffer, 'xlsx')).toEqual([{ Désignation: 'Ciment 35 kg', 'Code article': 'C35' }]);
  });
});

describe('catalogProducts', () => {
  it('turns each row into a product sheet with its key, link and key/value lines', () => {
    const { products, skipped } = catalogProducts([
      {
        Titre: 'Circuit Coralia Grand Sud Marocain',
        Référence: '146347',
        Prix: 'à partir de 576 €',
        Départ: 'Barcelone',
        URL: 'https://exemple.fr/circuits/146347',
        Descriptif: 'Jour 1 : arrivée à Marrakech.',
      },
    ]);
    expect(skipped).toBe(0);
    expect(products).toEqual([
      {
        key: '146347',
        title: 'Circuit Coralia Grand Sud Marocain',
        filename: 'Circuit Coralia Grand Sud Marocain.md',
        markdown:
          '# Circuit Coralia Grand Sud Marocain\n\n- Référence : 146347\n- Prix : à partir de 576 €\n- Départ : Barcelone\n- Lien : https://exemple.fr/circuits/146347\n\n## Description\n\nJour 1 : arrivée à Marrakech.\n',
        url: 'https://exemple.fr/circuits/146347',
      },
    ]);
  });

  it('falls back to the link then the title as key, skips rows without a title, and keeps duplicate keys apart', () => {
    const { products, skipped } = catalogProducts([
      { name: 'Ciment', link: 'https://exemple.fr/ciment' },
      { name: 'Sable' },
      { name: 'Sable' },
      { name: '', link: 'https://exemple.fr/vide' },
    ]);
    expect(skipped).toBe(1);
    expect(products.map((p) => p.key)).toEqual(['https://exemple.fr/ciment', 'sable', 'sable#2']);
  });

  // Roadmap V2 P3.27 : le compte rendu de qualité retrouve la fiche de chaque ligne du fichier.
  it('gives the key of the product made from each line, null for a skipped line', () => {
    const { rowKeys } = catalogProducts([{ name: 'Sable' }, { name: '' }, { name: 'Sable' }]);
    expect(rowKeys).toEqual(['sable', null, 'sable#2']);
  });

  it('writes the product images after the link, keeping only web addresses', () => {
    const { products } = catalogProducts([
      { Nom: 'Circuit Maroc', Lien: 'https://agence.fr/maroc', Photos: 'https://agence.fr/a.jpg, https://agence.fr/b.jpg pas-une-image.jpg', Prix: '576 €' },
    ]);
    expect(products[0].markdown).toContain('- Lien : https://agence.fr/maroc\n- Image : https://agence.fr/a.jpg, https://agence.fr/b.jpg');
    expect(products[0].markdown).not.toContain('Photos');
  });

  it('moves long values into their own section instead of a key/value line', () => {
    const long = 'Caractéristique technique. '.repeat(20);
    const { products } = catalogProducts([{ nom: 'Parpaing', 'Fiche technique': long }]);
    expect(products[0].markdown).toContain(`## Fiche technique\n\n${long.trim()}`);
    expect(products[0].markdown).not.toContain('- Fiche technique :');
  });
});
