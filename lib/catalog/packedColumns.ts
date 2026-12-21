import type { CatalogColumns, CatalogRow } from '@/lib/catalog/parseCatalog';
import { normalizeTerm } from '@/lib/rag/geo';

// Colonne qui regroupe plusieurs caractéristiques (roadmap V2 P3.19) : « Paru :
// 2006, Edition ACTES SUD, Pages 576, Langue FR, Auteur Stieg LARSSON ». Repérée
// sans modèle, aux mêmes libellés qui reviennent d'un produit à l'autre, puis
// découpée en colonnes : chacune peut devenir un critère du catalogue.

const SAMPLE_ROWS = 500;
const SEPARATOR = /(\s*[,;|\n]\s*)/;
// Libellé : un à quatre mots commençant par une majuscule, suivis de « : » ; ou un seul mot sans « : ».
const COLON_LABEL = /^(\p{Lu}[\p{L}'’]*(?:\s+[\p{L}'’]+){0,3})\s*:\s*(.+)$/u;
const WORD_LABEL = /^(\p{Lu}[\p{L}'’]+)\s+(.+)$/u;
const MIN_LABELS = 3;
const LABEL_SHARE = 0.2;
const PACKED_SHARE = 0.8;
const MAX_SEGMENT_VALUE = 80;

function segments(value: string): { text: string; separator: string }[] {
  const parts = value.split(SEPARATOR);
  const out: { text: string; separator: string }[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const text = parts[i].trim();
    if (text) out.push({ text, separator: parts[i - 1] ?? '' });
  }
  return out;
}

function labelOf(segment: string): { label: string; value: string } | null {
  const m = segment.match(COLON_LABEL) ?? segment.match(WORD_LABEL);
  return m ? { label: m[1].trim(), value: m[2].trim() } : null;
}

interface PackedColumn {
  column: string;
  /** Libellé normalisé → nom de la nouvelle colonne. */
  labels: Map<string, string>;
}

function detectPacked(rows: CatalogRow[], column: string): PackedColumn | null {
  const values = rows.slice(0, SAMPLE_ROWS).map((r) => r[column]?.trim() ?? '').filter(Boolean);
  if (values.length < 5) return null;

  const counts = new Map<string, { n: number; names: Map<string, number> }>();
  for (const value of values) {
    const seen = new Set<string>();
    for (const { text } of segments(value)) {
      const parsed = labelOf(text);
      if (!parsed) continue;
      const key = normalizeTerm(parsed.label);
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key) ?? { n: 0, names: new Map() };
      entry.n++;
      entry.names.set(parsed.label, (entry.names.get(parsed.label) ?? 0) + 1);
      counts.set(key, entry);
    }
  }
  const minCount = Math.max(3, values.length * LABEL_SHARE);
  const labels = new Map<string, string>();
  for (const [key, { n, names }] of counts) {
    if (n >= minCount) labels.set(key, [...names.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  }
  if (labels.size < MIN_LABELS) return null;

  // Presque toutes les valeurs doivent être faites de ces libellés, avec des valeurs courtes : pas un texte rédigé.
  const packed = values.filter((value) => {
    const parts = segments(value);
    const known = parts.filter((p) => {
      const parsed = labelOf(p.text);
      return parsed && labels.has(normalizeTerm(parsed.label)) && parsed.value.length <= MAX_SEGMENT_VALUE;
    });
    return known.length >= 2 && known.length >= parts.length * 0.7;
  });
  return packed.length >= values.length * PACKED_SHARE ? { column, labels } : null;
}

function splitValue(value: string, packed: PackedColumn): { found: Map<string, string>; rest: string } {
  const found = new Map<string, string>();
  let rest = '';
  let last: string | null = null;
  for (const { text, separator } of segments(value)) {
    // Libellé seul, sans valeur (« Etat , Langue FR ») : rien à garder.
    if (packed.labels.has(normalizeTerm(text))) {
      last = null;
      continue;
    }
    const parsed = labelOf(text);
    const name = parsed ? packed.labels.get(normalizeTerm(parsed.label)) : undefined;
    if (parsed && name) {
      const previous = found.get(name);
      if (previous === undefined) found.set(name, parsed.value);
      else if (normalizeTerm(previous) !== normalizeTerm(parsed.value)) found.set(name, `${previous}, ${parsed.value}`);
      last = name;
    } else if (last) {
      // Suite de la valeur précédente coupée par une virgule : « Auteur Dupont, Jean ».
      found.set(last, `${found.get(last)}${separator.trim() === ',' ? ', ' : separator}${text}`);
    } else {
      rest = rest ? `${rest}, ${text}` : text;
    }
  }
  return { found, rest };
}

/** Découpe les colonnes qui regroupent plusieurs caractéristiques « Libellé valeur » en une colonne par libellé. */
export function splitPackedColumns(rows: CatalogRow[], columns: CatalogColumns): CatalogRow[] {
  const reserved = new Set([columns.title, columns.url, columns.image, columns.key].filter(Boolean));
  const headers = [...new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r)))].filter((h) => !reserved.has(h));
  const packedColumns = headers.map((h) => detectPacked(rows, h)).filter((p): p is PackedColumn => p !== null);
  if (packedColumns.length === 0) return rows;

  // Un libellé qui porte le nom d'une colonne existante (« Etat » à côté de « État ») garde la trace de sa colonne d'origine.
  const existing = new Set(headers.concat([...reserved] as string[]).map(normalizeTerm));
  for (const packed of packedColumns) {
    for (const [key, name] of packed.labels) {
      if (existing.has(key)) packed.labels.set(key, `${name} (${packed.column})`);
    }
  }

  return rows.map((row) => {
    const next: CatalogRow = { ...row };
    for (const packed of packedColumns) {
      const value = row[packed.column]?.trim();
      if (!value) continue;
      const { found, rest } = splitValue(value, packed);
      if (found.size === 0) continue;
      if (rest) next[packed.column] = rest;
      else delete next[packed.column];
      for (const [name, v] of found) if (!next[name]) next[name] = v;
    }
    return next;
  });
}
