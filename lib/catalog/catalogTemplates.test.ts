import { describe, expect, it, vi } from 'vitest';
import { CATALOG_FIELDS_MAX, CATALOG_PRESETS } from '@/lib/catalog/catalogFields';
import {
  CATALOG_TEMPLATE_LABEL_MAX,
  catalogTemplateChoices,
  parseTemplateFields,
  parseTemplateLabel,
  toTemplateSummary,
} from '@/lib/catalog/catalogTemplates';
import { isMissingTableError, loadCatalogTemplates } from '@/lib/catalog/loadCatalogTemplates';

vi.mock('@/lib/logger', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));

const field = (label: string, extra: Record<string, unknown> = {}) => ({ label, type: 'liste', columns: [label.toLowerCase()], examples: ['A', 'B'], ...extra });

describe('parseTemplateLabel', () => {
  it('trims and collapses spaces', () => {
    expect(parseTemplateLabel('  Boutique   de livres ')).toBe('Boutique de livres');
  });

  it('refuses an empty, missing or too long name', () => {
    expect(parseTemplateLabel('   ')).toBeNull();
    expect(parseTemplateLabel(undefined)).toBeNull();
    expect(parseTemplateLabel(42)).toBeNull();
    expect(parseTemplateLabel('x'.repeat(CATALOG_TEMPLATE_LABEL_MAX))).toHaveLength(CATALOG_TEMPLATE_LABEL_MAX);
    expect(parseTemplateLabel('x'.repeat(CATALOG_TEMPLATE_LABEL_MAX + 1))).toBeNull();
  });
});

describe('parseTemplateFields', () => {
  it('keeps the reading settings and drops the known values of the file', () => {
    const fields = parseTemplateFields([
      field('Catégorie', { secondary: ['accessoire'], hints: '« pas cher » : moins de 10 €' }),
      { label: 'Prix', type: 'prix', columns: ['prix'], unit: null },
    ]);
    expect(fields).toEqual([
      { key: 'categorie', label: 'Catégorie', type: 'liste', unit: null, columns: ['catégorie'], examples: [], secondary: ['accessoire'], hints: '« pas cher » : moins de 10 €' },
      { key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: ['prix'], examples: [] },
    ]);
  });

  it('keeps the order of the fields', () => {
    expect(parseTemplateFields([field('Marque'), field('Catégorie'), field('Format')])?.map((f) => f.label)).toEqual(['Marque', 'Catégorie', 'Format']);
  });

  it('refuses an empty list, an invalid field or too many fields', () => {
    expect(parseTemplateFields([])).toBeNull();
    expect(parseTemplateFields('Catégorie')).toBeNull();
    expect(parseTemplateFields([{ label: 'Catégorie', type: 'inconnu' }])).toBeNull();
    expect(parseTemplateFields(Array.from({ length: CATALOG_FIELDS_MAX + 1 }, (_, i) => field(`Champ ${i}`)))).toBeNull();
    expect(parseTemplateFields(Array.from({ length: CATALOG_FIELDS_MAX }, (_, i) => field(`Champ ${i}`)))).toHaveLength(CATALOG_FIELDS_MAX);
  });
});

describe('catalogTemplateChoices', () => {
  const orgFields = parseTemplateFields([field('Format')])!;

  it('lists the app presets first, then the organization templates by name', () => {
    const choices = catalogTemplateChoices([
      { id: 't2', label: 'Vins', fields: orgFields },
      { id: 't1', label: 'boutique de livres', fields: orgFields },
    ]);
    expect(choices.map((c) => c.value)).toEqual([...CATALOG_PRESETS.map((p) => p.id), 'org:t1', 'org:t2']);
    expect(choices.map((c) => c.group)).toEqual([...CATALOG_PRESETS.map(() => 'app'), 'organization', 'organization']);
    expect(choices[0].label).toBe(`${CATALOG_PRESETS[0].label} : ${CATALOG_PRESETS[0].description}`);
    expect(choices.at(-1)).toEqual({ value: 'org:t2', label: 'Vins', fields: orgFields, group: 'organization' });
  });

  it('keeps an organization template apart from a preset of the same name', () => {
    const choices = catalogTemplateChoices([{ id: 'catalogue', label: 'Catalogue', fields: orgFields }]);
    expect(choices.filter((c) => c.value === 'catalogue')).toHaveLength(1);
    expect(choices.find((c) => c.value === 'org:catalogue')?.fields).toBe(orgFields);
  });

  it('only has the app presets without organization templates', () => {
    expect(catalogTemplateChoices().map((c) => c.value)).toEqual(CATALOG_PRESETS.map((p) => p.id));
  });
});

describe('toTemplateSummary', () => {
  it('drops a row whose fields no longer validate', () => {
    expect(toTemplateSummary({ id: 't1', label: 'Livres', fields: [field('Format')] })?.fields[0].examples).toEqual([]);
    expect(toTemplateSummary({ id: 't1', label: 'Livres', fields: null })).toBeNull();
  });
});

describe('loadCatalogTemplates', () => {
  const clientReturning = (result: { data: unknown; error: unknown }) =>
    ({ from: () => ({ select: () => ({ eq: () => ({ order: async () => result }) }) }) }) as never;

  it('returns the valid templates of the organization', async () => {
    const loaded = await loadCatalogTemplates(
      clientReturning({ data: [{ id: 't1', label: 'Livres', fields: [field('Format')] }, { id: 't2', label: 'Cassé', fields: 'x' }], error: null }),
      'o1'
    );
    expect(loaded.available).toBe(true);
    expect(loaded.templates.map((t) => t.id)).toEqual(['t1']);
  });

  it('returns an empty, unavailable list while the table is missing (migration 0069 not applied)', async () => {
    const loaded = await loadCatalogTemplates(clientReturning({ data: null, error: { code: 'PGRST205', message: 'not found' } }), 'o1');
    expect(loaded).toEqual({ templates: [], available: false });
  });

  it('never throws', async () => {
    const client = { from: () => { throw new Error('réseau'); } } as never;
    expect(await loadCatalogTemplates(client, 'o1')).toEqual({ templates: [], available: false });
  });

  it('recognizes a missing table', () => {
    expect(isMissingTableError({ code: 'PGRST205' })).toBe(true);
    expect(isMissingTableError({ code: '42P01' })).toBe(true);
    expect(isMissingTableError({ code: '42501' })).toBe(false);
    expect(isMissingTableError(null)).toBe(false);
  });
});
