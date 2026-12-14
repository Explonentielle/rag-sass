import { describe, expect, it, vi } from 'vitest';
import {
  CATALOG_FIELDS_MAX,
  CATALOG_PRESETS,
  fieldForColumn,
  fieldKey,
  loadCatalogFields,
  parseCatalogFields,
} from '@/lib/catalog/catalogFields';

describe('fieldKey', () => {
  it('builds a stable key from the field name', () => {
    expect(fieldKey('Résistance thermique')).toBe('resistance_thermique');
    expect(fieldKey('  ')).toBe('champ');
  });
});

describe('fieldForColumn', () => {
  const fields = CATALOG_PRESETS.find((p) => p.id === 'voyage')!.fields;

  it('recognises a column by the field name or one of its column names, whatever the case and accents', () => {
    expect(fieldForColumn(fields, 'DESTINATION')?.key).toBe('destination');
    expect(fieldForColumn(fields, 'ville de depart')?.key).toBe('depart');
    expect(fieldForColumn(fields, 'Marque')).toBeUndefined();
  });
});

describe('parseCatalogFields', () => {
  it('keeps the reading settings: secondary values for lists only, hints for any field', () => {
    const fields = parseCatalogFields([
      { label: 'Type', type: 'liste', secondary: ['option', ' ', 'option'], hints: ' « pas cher » : entrée de gamme ' },
      { label: 'Prix', type: 'prix', secondary: ['x'] },
    ]);
    expect(fields?.[0]).toMatchObject({ secondary: ['option'], hints: '« pas cher » : entrée de gamme' });
    expect(fields?.[1]).not.toHaveProperty('secondary');
    expect(fields?.[1]).not.toHaveProperty('hints');
  });

  it('keeps valid fields, makes keys unique and keeps examples for lists only', () => {
    const fields = parseCatalogFields([
      { label: ' Prix ', type: 'prix', columns: ['tarif', '', 'tarif'], examples: ['x'] },
      { label: 'Prix', type: 'prix' },
      { label: 'Formule', type: 'liste', examples: ['Tout compris', 'Demi-pension'] },
      { label: 'Épaisseur', type: 'nombre', unit: 'mm' },
    ]);
    expect(fields).toEqual([
      { key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: ['tarif'], examples: [] },
      { key: 'prix_2', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] },
      { key: 'formule', label: 'Formule', type: 'liste', unit: null, columns: [], examples: ['Tout compris', 'Demi-pension'] },
      { key: 'epaisseur', label: 'Épaisseur', type: 'nombre', unit: 'mm', columns: [], examples: [] },
    ]);
  });

  it('refuses an unusable list', () => {
    expect(parseCatalogFields('voyage')).toBeNull();
    expect(parseCatalogFields([{ label: 'Prix', type: 'monnaie' }])).toBeNull();
    expect(parseCatalogFields([{ label: '', type: 'prix' }])).toBeNull();
    expect(parseCatalogFields(Array.from({ length: CATALOG_FIELDS_MAX + 1 }, (_, i) => ({ label: `C${i}`, type: 'texte' })))).toBeNull();
    expect(parseCatalogFields([])).toEqual([]);
  });

  it('accepts every preset as it is', () => {
    for (const preset of CATALOG_PRESETS) expect(parseCatalogFields(preset.fields)).toEqual(preset.fields);
  });
});

describe('loadCatalogFields', () => {
  const client = (result: unknown) =>
    ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: vi.fn(async () => result) }) }) }) }) as never;

  it('reads the fields of a corpus, null when never set', async () => {
    expect(await loadCatalogFields(client({ data: { catalog_fields: [{ label: 'Prix', type: 'prix' }] }, error: null }), 'c1')).toEqual([
      { key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] },
    ]);
    expect(await loadCatalogFields(client({ data: { catalog_fields: null }, error: null }), 'c1')).toBeNull();
  });

  it('treats a failing read as a corpus without fields, never as an error', async () => {
    expect(await loadCatalogFields(client({ data: null, error: { message: 'column does not exist' } }), 'c1')).toBeNull();
    expect(await loadCatalogFields({ from: () => { throw new Error('boom'); } } as never, 'c1')).toBeNull();
  });
});
