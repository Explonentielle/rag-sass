import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogField } from '@/types/database';

vi.mock('@/lib/ai/openai', () => ({ structuredOutput: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { structuredOutput } = await import('@/lib/ai/openai');
const { catalogQualityReport, qualityChecks, rowNumber, sampleIndexes } = await import('./qualityReport');

const field = (label: string, type: CatalogField['type'], extra: Partial<CatalogField> = {}): CatalogField => ({
  key: label.toLowerCase(),
  label,
  type,
  unit: null,
  columns: [label],
  examples: [],
  ...extra,
});

// Fichier de 25 livres : prix, éditeur, état ; quelques défauts semés.
function books() {
  return Array.from({ length: 25 }, (_, i) => ({
    Référence: `L${i}`,
    Titre: `Livre ${i}`,
    Prix: `${10 + i},90 €`,
    Éditeur: i < 5 ? `Éditions ${i}` : '',
    État: 'Neuf',
    Lien: `https://boutique.fr/livre-${i}`,
  }));
}

beforeEach(() => vi.mocked(structuredOutput).mockReset());

describe('qualityChecks', () => {
  it('finds missing prices, duplicate references, untitled lines, a sparse field and a constant one, with file line numbers', () => {
    const rows = books();
    rows[3].Prix = '';
    rows[4].Prix = 'sur devis';
    rows[7].Référence = 'L6';
    rows[9].Titre = '';
    rows[12].Lien = 'boutique.fr/livre-12';
    const issues = qualityChecks(rows, [field('Prix', 'prix'), field('Éditeur', 'liste'), field('État', 'liste')], 'csv');
    const byKind = Object.fromEntries(issues.map((i) => [i.kind, i]));

    expect(byKind.missing_price).toMatchObject({ severity: 'high', count: 2 });
    expect(byKind.missing_price.examples[0]).toEqual({ row: 5, name: 'Livre 3', value: '' });
    expect(byKind.missing_price.examples[1].value).toBe('sur devis');
    expect(byKind.duplicate_reference).toMatchObject({ count: 2, examples: [expect.objectContaining({ row: 8 }), expect.objectContaining({ row: 9 })] });
    expect(byKind.missing_title).toMatchObject({ count: 1, examples: [{ row: 11, name: '(sans nom)' }] });
    expect(byKind.sparse_field.title).toContain('« Éditeur » rempli sur 21 %');
    expect(byKind.constant_field.title).toContain('« Neuf »');
    expect(byKind.bad_link).toMatchObject({ count: 1, examples: [expect.objectContaining({ row: 14, value: 'boutique.fr/livre-12' })] });
  });

  it('flags a list field whose values are almost all different', () => {
    const rows = books().map((r, i) => ({ ...r, Éditeur: `Éditions ${i}` }));
    const issues = qualityChecks(rows, [field('Éditeur', 'liste')], 'csv');
    expect(issues.map((i) => i.kind)).toEqual(['too_varied']);
  });

  it('says nothing about a clean file, and does not judge fill rates on a tiny one', () => {
    expect(qualityChecks(books(), [field('Prix', 'prix'), field('Lien', 'texte')], 'csv')).toEqual([]);
    expect(qualityChecks(books().slice(0, 5), [field('Éditeur', 'liste')], 'csv')).toEqual([]);
  });

  it('numbers lines like the file: header line for a spreadsheet, product rank for a feed', () => {
    expect(rowNumber(0, 'csv')).toBe(2);
    expect(rowNumber(0, 'xlsx')).toBe(2);
    expect(rowNumber(0, 'json')).toBe(1);
    expect(sampleIndexes(100, 4)).toEqual([0, 25, 50, 75]);
    expect(sampleIndexes(3, 30)).toEqual([0, 1, 2]);
  });
});

describe('catalogQualityReport', () => {
  it('adds the sample checks of the model on the lines it names, most serious problems first', async () => {
    vi.mocked(structuredOutput).mockResolvedValueOnce(
      JSON.stringify({
        issues: [
          { kind: 'category_mismatch', title: 'Une BD classée en Cuisine', rows: [3, 999], fix: 'Corrigez la catégorie de cette ligne.' },
          { kind: 'wrong_column', title: '', rows: [4], fix: 'x' },
        ],
      })
    );
    const rows = books();
    rows[3].Prix = '';
    const report = await catalogQualityReport(rows, [field('Prix', 'prix')], 'csv');
    expect(report).toMatchObject({ rows: 25, rowLabel: 'ligne', sampled: true });
    expect(report.issues.map((i) => i.kind)).toEqual(['missing_price', 'category_mismatch']);
    expect(report.issues[1]).toMatchObject({ severity: 'low', count: 1, examples: [{ row: 3, name: 'Livre 1' }] });
    expect(report.issues[1].title).toContain('sur un échantillon de 25 lignes');
    expect(vi.mocked(structuredOutput).mock.calls[0][0].user).toContain('[2] Référence : L0 | Titre : Livre 0');
  });

  it('keeps the checks without model when the model fails', async () => {
    vi.mocked(structuredOutput).mockRejectedValueOnce(new Error('quota'));
    const report = await catalogQualityReport(books(), [], 'json');
    expect(report).toEqual({ rows: 25, rowLabel: 'produit n°', issues: [], sampled: false });
  });
});
