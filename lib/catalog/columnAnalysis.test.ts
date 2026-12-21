import { beforeEach, describe, expect, it, vi } from 'vitest';

const structuredOutput = vi.fn();
vi.mock('@/lib/ai/openai', () => ({ structuredOutput: (...args: unknown[]) => structuredOutput(...args) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

import { analyzeCatalogColumns, applyColumnRules, candidateColumns, extractField, verifiedFields } from '@/lib/catalog/columnAnalysis';
import { detectColumns, type CatalogRow } from '@/lib/catalog/parseCatalog';

const COLORS = ['rouge', 'bleu', 'vert', 'noir', 'blanc', 'jaune'];

function shirts(): CatalogRow[] {
  return COLORS.map((color, i) => ({
    Nom: `T-shirt ${i}`,
    Description: `Couleur=${color};Taille=${['S', 'M', 'L'][i % 3]};Matière=coton bio, coupe droite et col rond`,
  }));
}

function books(): CatalogRow[] {
  return ['Nicholas Evans', 'Fred Vargas', 'Joël Dicker', 'Michel Bussi', 'Amélie Nothomb', 'Stieg Larsson'].map((author, i) => ({
    Titre: `Livre ${i}`,
    Description: `Ce volume de ${300 + i} pages, signé par ${author}, enrichira vos lectures.`,
  }));
}

beforeEach(() => structuredOutput.mockReset());

describe('extractField', () => {
  it('prend le texte entre les deux repères, casse ignorée', () => {
    expect(extractField('Couleur=Rouge;Taille=M', { label: 'Couleur', before: 'couleur=', after: ';' })).toBe('Rouge');
    expect(extractField('Couleur=Rouge;Taille=M', { label: 'Taille', before: 'Taille=', after: ';' })).toBe('M');
    expect(extractField('Sans repère', { label: 'Taille', before: 'Taille=', after: ';' })).toBeNull();
  });
});

describe('candidateColumns', () => {
  it('retient les colonnes de texte assez longues, jamais le titre', () => {
    const rows = shirts();
    expect(candidateColumns(rows, detectColumns(rows))).toEqual(['Description']);
  });
});

describe('analyzeCatalogColumns', () => {
  it('garde une règle vérifiée sur tout le fichier et la décrit au client', async () => {
    structuredOutput.mockResolvedValue(
      JSON.stringify({
        mixed: true,
        fields: [
          { label: 'Couleur', before: 'Couleur=', after: ';' },
          { label: 'Taille', before: 'Taille=', after: ';' },
          { label: 'Garantie', before: 'Garantie ', after: '' },
        ],
      })
    );
    const rows = shirts();
    const analysis = await analyzeCatalogColumns(rows, detectColumns(rows));
    expect(analysis?.rules).toEqual([
      {
        column: 'Description',
        fields: [
          { label: 'Couleur', before: 'Couleur=', after: ';' },
          { label: 'Taille', before: 'Taille=', after: ';' },
        ],
      },
    ]);
    expect(analysis?.notes[0]).toContain('Couleur et Taille en ont été extraits');
    const [first] = applyColumnRules(rows, analysis!.rules);
    expect(first).toMatchObject({ Couleur: 'rouge', Taille: 'S', Description: rows[0].Description });
  });

  it('lit une phrase rédigée par ses repères', async () => {
    structuredOutput.mockResolvedValue(
      JSON.stringify({
        mixed: true,
        fields: [
          { label: 'Pages', before: 'volume de ', after: ' pages' },
          { label: 'Auteur', before: 'signé par ', after: ',' },
        ],
      })
    );
    const rows = books();
    const analysis = await analyzeCatalogColumns(rows, detectColumns(rows));
    const [first] = applyColumnRules(rows, analysis!.rules);
    expect(first).toMatchObject({ Pages: '300', Auteur: 'Nicholas Evans' });
  });

  it('signale une colonne mélangée que la règle proposée ne sépare pas', async () => {
    structuredOutput.mockResolvedValue(JSON.stringify({ mixed: true, fields: [{ label: 'Auteur', before: 'écrit par ', after: '.' }] }));
    const rows = books();
    const analysis = await analyzeCatalogColumns(rows, detectColumns(rows));
    expect(analysis?.rules).toEqual([]);
    expect(analysis?.notes[0]).toContain('n’a pas pu séparer de façon fiable');
  });

  it('ne signale rien pour un texte rédigé ni quand le modèle échoue', async () => {
    structuredOutput.mockResolvedValueOnce(JSON.stringify({ mixed: false, fields: [] }));
    const rows = books();
    expect(await analyzeCatalogColumns(rows, detectColumns(rows))).toBeNull();
    structuredOutput.mockRejectedValueOnce(new Error('réseau'));
    expect(await analyzeCatalogColumns(rows, detectColumns(rows))).toBeNull();
  });

  it('écarte les repères vides ou trop longs et les libellés en double', async () => {
    structuredOutput.mockResolvedValue(
      JSON.stringify({
        mixed: true,
        fields: [
          { label: 'Couleur', before: '', after: '' },
          { label: 'Taille', before: 'Taille=', after: ';' },
          { label: 'taille', before: 'Taille=', after: ';' },
          { label: 'Matière', before: 'x'.repeat(61), after: '' },
        ],
      })
    );
    const rows = shirts();
    const analysis = await analyzeCatalogColumns(rows, detectColumns(rows));
    expect(analysis?.rules[0].fields.map((f) => f.label)).toEqual(['Taille']);
  });
});

describe('verifiedFields', () => {
  it('écarte une information trouvée sur trop peu de produits', () => {
    const rows = shirts();
    rows.slice(0, 4).forEach((r) => (r.Description = 'Sans caractéristiques'));
    expect(verifiedFields(rows, 'Description', [{ label: 'Couleur', before: 'Couleur=', after: ';' }])).toEqual([]);
  });
});

describe('applyColumnRules', () => {
  it('nomme une colonne extraite d’après sa provenance quand le nom est déjà pris', () => {
    const rows = shirts().map((r) => ({ ...r, Couleur: 'Multicolore' }));
    const [first] = applyColumnRules(rows, [{ column: 'Description', fields: [{ label: 'Couleur', before: 'Couleur=', after: ';' }] }]);
    expect(first.Couleur).toBe('Multicolore');
    expect(first['Couleur (Description)']).toBe('rouge');
  });
});
