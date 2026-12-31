// Écrit le catalogue d'une boutique de démonstration (CSV pour l'import, JSON pour les pages produit), avec lien et illustration.
import { writeFileSync } from 'node:fs';

// Page produit et illustration hébergées par Corpus.ai (app/demos/[shop]/[ref], public/demo) : à changer avec le nom de domaine.
const DEMO_ORIGIN = 'https://rag-sass-seven.vercel.app';

/** columns : en-têtes sans Lien, Image ni Description ; rows : objets indexés par ces en-têtes, plus Description. */
export function writeCatalogue(dir, shop, columns, rows) {
  const headers = [...columns, 'Lien', 'Image', 'Description'];
  const refs = new Set();
  const full = rows.map((row) => {
    const ref = row['Référence'];
    if (!ref || refs.has(ref)) throw new Error(`Référence manquante ou en double : ${ref}`);
    refs.add(ref);
    for (const key of Object.keys(row)) if (key !== 'Description' && !columns.includes(key)) throw new Error(`Colonne inconnue ${key} (${ref})`);
    return { ...Object.fromEntries(columns.map((c) => [c, row[c] ?? ''])), Lien: `${DEMO_ORIGIN}/demos/${shop}/${ref}`, Image: `${DEMO_ORIGIN}/demo/${shop}/${ref}.svg`, Description: row.Description ?? '' };
  });
  const quote = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const csv = [headers, ...full.map((r) => headers.map((h) => r[h]))].map((line) => line.map(quote).join(';')).join('\n') + '\n';
  writeFileSync(new URL('./catalogue.csv', dir), csv);
  writeFileSync(new URL('./catalogue.json', dir), JSON.stringify(full, null, 2) + '\n');
  console.log(`${shop} : ${full.length} produits`);
}
