import type { CatalogColumns, CatalogRow } from '@/lib/catalog/parseCatalog';
import {
  CATALOG_FIELDS_MAX,
  CATALOG_PRESETS,
  EXAMPLES_MAX,
  fieldForColumn,
  fieldKey,
  parseCatalogFields,
  type CatalogField,
  type CatalogFieldType,
} from '@/lib/catalog/catalogFields';
import { parseDays, parseNumber, parsePrice } from '@/lib/rag/facets';
import { isKnownPlace, normalizeTerm } from '@/lib/rag/geo';
import { parseDepartureDates } from '@/lib/catalog/dates';

// Champs proposés à l'import d'un catalogue sans champs réglés (roadmap V2
// P3.1 bis) : d'après le nom de chaque colonne (reconnu dans un preset) et un
// échantillon de ses valeurs. Le client confirme ou corrige avant l'import.

const SAMPLE_ROWS = 2000;
const MIN_FILLED_SHARE = 0.1;
const MAX_AVERAGE_LENGTH = 80;
const MAX_LIST_VALUES = 40;
const IDENTIFIER_NAME = /^(?:r[ée]f(?:[ée]rence)?s?|id|identifiant|code|sku|ean|gtin|isbn|code barre|code article)$/;
// Colonnes techniques d'un export (fichier source, compteurs, horodatages) : jamais un critère de client.
const TECHNICAL_NAME = /\b(?:file|fichier|path|chemin|hash|checksum|lines?|count|fetched|created|updated|modified|timestamp|horodatage)\b/;
const NAME_HINTS: [RegExp, CatalogFieldType][] = [
  [/\b(?:prix|price|tarif|cost|cout)\b/, 'prix'],
  [/\b(?:duree|duration)\b/, 'duree'],
];
// Noms propres (auteur, éditeur, marque) : des milliers de valeurs, cherchées par expression plutôt que listées.
const NAME_FIELD = /\b(?:auteurs?|authors?|ecrivains?|editeurs?|editions?|publishers?|marques?|brands?|fabricants?|manufacturers?)\b/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d|$)/;
const FILENAME = /^[^\s/]+\.[a-z0-9]{2,4}$/i;
const NUMBER_WITH_UNIT =/^-?\d+(?:[.,]\d+)?\s*([a-zA-Zµ²³%°/.]{1,8})?$/;

const TYPE_ORDER: Record<CatalogFieldType, number> = { lieu: 0, liste: 1, date: 2, prix: 3, duree: 4, nombre: 5, texte: 6 };
const PRESET_FIELDS = CATALOG_PRESETS.flatMap((p) => p.fields);

function share(values: string[], test: (v: string) => boolean): number {
  return values.filter(test).length / values.length;
}

function mostCommon(values: string[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([v]) => v);
}

function inferType(values: string[]): CatalogFieldType | null {
  if (share(values, (v) => /€|\beur\b/i.test(v) && parsePrice(v) !== undefined) >= 0.8) return 'prix';
  if (share(values, (v) => /jour|nuit|semaine/i.test(v) && parseDays(v) !== undefined) >= 0.8) return 'duree';
  if (share(values, (v) => NUMBER_WITH_UNIT.test(v)) >= 0.9) return 'nombre';
  if (share(values, isKnownPlace) >= 0.6) return 'lieu';
  if (share(values, (v) => parseDepartureDates(v) !== null) >= 0.8) return 'date';
  const distinct = new Set(values.map((v) => normalizeTerm(v))).size;
  if (distinct <= MAX_LIST_VALUES || distinct <= values.length * 0.3) return 'liste';
  return null;
}

function inferUnit(values: string[]): string | null {
  const units = values.map((v) => v.match(NUMBER_WITH_UNIT)?.[1]).filter((u): u is string => !!u);
  return units.length >= values.length * 0.5 ? mostCommon(units, 1)[0] : null;
}

export function detectCatalogFields(rows: CatalogRow[], columns: CatalogColumns): CatalogField[] {
  const sample = rows.slice(0, SAMPLE_ROWS);
  if (sample.length === 0) return [];
  const reserved = new Set([columns.title, columns.url, columns.image, columns.key, columns.description].filter(Boolean));
  const names = Array.from(new Set(sample.flatMap((r) => Object.keys(r)))).filter((c) => !reserved.has(c));

  const fields: CatalogField[] = [];
  for (const column of names) {
    const name = normalizeTerm(column);
    if (IDENTIFIER_NAME.test(name) || TECHNICAL_NAME.test(name)) continue;
    const values = sample.map((r) => r[column]?.trim() ?? '').filter(Boolean);
    if (values.length < Math.max(1, sample.length * MIN_FILLED_SHARE)) continue;
    if (values.some((v) => v.includes('\n')) || values.reduce((n, v) => n + v.length, 0) / values.length > MAX_AVERAGE_LENGTH) continue;
    if (share(values, (v) => /^https?:\/\//i.test(v)) > 0.5) continue;
    if (share(values, (v) => ISO_DATE.test(v) || FILENAME.test(v)) >= 0.8) continue;

    const preset = fieldForColumn(PRESET_FIELDS, column);
    const hint = NAME_HINTS.find(([pattern]) => pattern.test(name))?.[1];
    const parses = (v: string) => (hint === 'duree' ? (parseDays(v) ?? parseNumber(v)) : parsePrice(v)) !== undefined;
    const inferred = preset?.type ?? (hint && share(values, parses) >= 0.8 ? hint : inferType(values));
    const allDistinct = values.length >= 3 && new Set(values.map((v) => normalizeTerm(v))).size === values.length;
    const type = NAME_FIELD.test(name) && (!inferred || (inferred === 'liste' && allDistinct && !preset)) ? 'texte' : inferred;
    if (!type) continue;
    // Valeurs toutes différentes (noms, références libres) : pas une liste sur laquelle filtrer.
    if (!preset && type === 'liste' && allDistinct) continue;
    const columnName = column.replace(/\s+/g, ' ').trim().slice(0, 60);
    // Reconnue par un modèle : son nom de champ et ses autres noms de colonne, pour lire aussi
    // les fiches écrites autrement dans le même corpus (« Prix » et « priceFrom »).
    const label = preset?.label ?? columnName;
    fields.push({
      key: fieldKey(label),
      label,
      type,
      unit: type === 'nombre' ? (preset?.unit ?? inferUnit(values)) : null,
      columns: [columnName, ...(preset?.columns ?? [])],
      examples: type === 'liste' ? mostCommon(values, EXAMPLES_MAX).map((v) => v.slice(0, 60)) : [],
    });
  }

  const ordered = fields
    .map((f, i) => ({ f, i }))
    .sort((a, b) => TYPE_ORDER[a.f.type] - TYPE_ORDER[b.f.type] || a.i - b.i)
    .map(({ f }) => f)
    .slice(0, CATALOG_FIELDS_MAX);
  // Même validation qu'un réglage manuel : clés uniques, longueurs bornées.
  return parseCatalogFields(ordered) ?? [];
}
