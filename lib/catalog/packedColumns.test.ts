import { describe, expect, it } from 'vitest';
import { splitPackedColumns } from '@/lib/catalog/packedColumns';
import { detectColumns, type CatalogRow } from '@/lib/catalog/parseCatalog';
import { detectCatalogFields } from '@/lib/catalog/detectFields';

const AUTHORS = ['Stieg LARSSON', 'Nicholas EVANS', 'Fred VARGAS', 'Amélie NOTHOMB', 'Joël DICKER', 'Michel BUSSI'];

function books(): CatalogRow[] {
  return AUTHORS.map((author, i) => ({
    Titre: `Livre ${i}`,
    État: 'Occasion',
    Description: `Paru : 200${i}-01-01, Edition ${i % 2 ? 'FOLIO' : 'POCKET'}, Pages ${300 + i}, Etat B, Langue FR, Auteur ${author}, `,
  }));
}

describe('splitPackedColumns', () => {
  it('découpe une colonne faite de « Libellé valeur » en une colonne par libellé', () => {
    const rows = books();
    const [first] = splitPackedColumns(rows, detectColumns(rows));
    expect(first).toEqual({
      Titre: 'Livre 0',
      État: 'Occasion',
      Paru: '2000-01-01',
      Edition: 'POCKET',
      Pages: '300',
      'Etat (Description)': 'B',
      Langue: 'FR',
      Auteur: 'Stieg LARSSON',
    });
  });

  it('garde la suite d’une valeur coupée par une virgule et ignore un libellé sans valeur', () => {
    const rows = books();
    rows[0].Description = 'Paru : 2000-01-01, Edition POCKET, Pages 300, Etat , Langue FR, Auteur DUPONT, Jean';
    const [first] = splitPackedColumns(rows, detectColumns(rows));
    expect(first.Auteur).toBe('DUPONT, Jean');
    expect(first.Langue).toBe('FR');
    expect(first['Etat (Description)']).toBeUndefined();
  });

  it('laisse intacte une description rédigée', () => {
    const rows: CatalogRow[] = AUTHORS.map((a, i) => ({
      Titre: `Livre ${i}`,
      Description: `Un roman de ${a}, drôle et touchant. Livré en 48 h, emballage soigné, idéal pour offrir.`,
    }));
    expect(splitPackedColumns(rows, detectColumns(rows))).toEqual(rows);
  });

  it('propose l’auteur comme critère texte malgré des valeurs toutes différentes', () => {
    const rows = splitPackedColumns(books(), detectColumns(books()));
    const fields = detectCatalogFields(rows, detectColumns(rows));
    expect(fields.find((f) => f.label === 'Auteur')?.type).toBe('texte');
    expect(fields.find((f) => f.label === 'Pages')?.type).toBe('nombre');
  });
});
