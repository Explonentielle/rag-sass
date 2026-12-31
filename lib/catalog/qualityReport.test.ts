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
    expect(byKind.missing_price.examples[0]).toEqual({ row: 5, name: 'Livre 3', value: '', url: 'https://boutique.fr/livre-3' });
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

// Roadmap V2 P3.27 : chaque produit cité garde sa fiche indexée et sa page, pour les boutons du compte rendu.
describe('qualityChecks, links of the cited products', () => {
  it('gives each example the document written for its line and its page, never for an ignored line', () => {
    const rows = books();
    rows[3].Prix = '';
    rows[9].Titre = '';
    const documentIds = rows.map((_, i) => (i === 9 ? null : `doc-${i}`));
    const byKind = Object.fromEntries(qualityChecks(rows, [field('Prix', 'prix')], 'csv', documentIds).map((i) => [i.kind, i]));

    expect(byKind.missing_price.examples[0]).toEqual({ row: 5, name: 'Livre 3', value: '', documentId: 'doc-3', url: 'https://boutique.fr/livre-3' });
    expect(byKind.missing_title.examples[0]).toEqual({ row: 11, name: '(sans nom)', url: 'https://boutique.fr/livre-9' });
  });

  it('keeps only http and https pages, and no document when the import gave none', () => {
    const rows = books();
    rows[2].Prix = '';
    rows[2].Lien = 'javascript:alert(1)';
    rows[3].Prix = '';
    rows[3].Lien = 'ftp://boutique.fr/livre-3';
    rows[4].Prix = '';
    rows[4].Lien = '';
    const issue = qualityChecks(rows, [field('Prix', 'prix')], 'csv').find((i) => i.kind === 'missing_price')!;
    for (const example of issue.examples) {
      expect(example).not.toHaveProperty('url');
      expect(example).not.toHaveProperty('documentId');
    }
  });
});

describe('qualityChecks, second prix field', () => {
  it('treats a struck-through price as optional: empty is fine, only an unreadable value is reported', () => {
    const rows = books().map((r, i) => ({ ...r, 'Prix barré': i === 1 ? '29,90 €' : i === 2 ? 'bientôt' : '' }));
    const issues = qualityChecks(rows, [field('Prix', 'prix'), field('Prix barré', 'prix')], 'csv');
    expect(issues.find((i) => i.kind === 'missing_price')).toBeUndefined();
    const unreadable = issues.find((i) => i.kind === 'unreadable_number')!;
    expect(unreadable).toMatchObject({ severity: 'medium', count: 1 });
    expect(unreadable.examples[0].value).toBe('bientôt');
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
    expect(report.issues[1].examples[0]).not.toHaveProperty('documentId');
    expect(report.issues[1].title).toContain('sur un échantillon de 25 lignes');
    expect(vi.mocked(structuredOutput).mock.calls[0][0].user).toContain('[2] Référence : L0 | Titre : Livre 0');
  });

  it('passes the documents of the import to the sample checks too', async () => {
    vi.mocked(structuredOutput).mockResolvedValueOnce(
      JSON.stringify({ issues: [{ kind: 'category_mismatch', title: 'Une BD classée en Cuisine', rows: [3], fix: 'Corrigez la catégorie.' }] })
    );
    const rows = books();
    const report = await catalogQualityReport(rows, [], 'csv', rows.map((_, i) => `doc-${i}`));
    expect(report.issues[0].examples[0]).toEqual({ row: 3, name: 'Livre 1', documentId: 'doc-1', url: 'https://boutique.fr/livre-1' });
  });

  it('keeps the checks without model when the model fails', async () => {
    vi.mocked(structuredOutput).mockRejectedValueOnce(new Error('quota'));
    const report = await catalogQualityReport(books(), [], 'json');
    expect(report).toEqual({ rows: 25, rowLabel: 'produit n°', issues: [], sampled: false });
  });
});
