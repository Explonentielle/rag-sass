import { documentTitle, leadingMetaLines, MAX_CARD_LINES } from '@/lib/rag/chunkContext';
import { normalizeTerm, placeQueryTerms, placeTerms } from '@/lib/rag/geo';
import { fieldForColumn, isNumericField, type CatalogField } from '@/lib/catalog/catalogFields';
import { displayDay, parseIsoDay } from '@/lib/catalog/dates';

// Critères structurés (roadmap V2 P3.1 bis) : une recherche par similarité ne
// sait ni filtrer (« moins de 800 € », « épaisseur 100 mm ») ni trier (« le
// moins cher ») sur tout un catalogue. Les lignes « Clé : valeur » qui ouvrent
// une fiche sont lues selon les champs réglés sur son corpus
// (lib/catalog/catalogFields.ts) et rangées dans deux emplacements génériques
// de l'index commun : `facet_terms` (texte, listes, lieux) et `facet_numbers`
// (prix, nombres, durées), en paires clé/valeur `nested`. Un index partagé par
// tous les clients ne peut pas recevoir un champ par colonne de chaque client.
// Aucun appel au modèle : lecture mécanique.

export interface FacetTerm {
  key: string;
  value: string;
  text?: string;
}

export interface FacetNumber {
  key: string;
  value: number;
}

/** Champs Elasticsearch des critères, absents d'un document sans en-tête ni champs réglés. */
export interface ChunkFacets {
  facet_indexed?: boolean | null;
  facet_terms?: FacetTerm[];
  facet_numbers?: FacetNumber[];
}

export const FACET_MAPPING_PROPERTIES = {
  facet_indexed: { type: 'boolean' as const },
  facet_terms: {
    type: 'nested' as const,
    properties: {
      key: { type: 'keyword' as const },
      value: { type: 'keyword' as const },
      text: { type: 'text' as const, analyzer: 'french_content' },
    },
  },
  facet_numbers: {
    type: 'nested' as const,
    properties: {
      key: { type: 'keyword' as const },
      value: { type: 'double' as const },
    },
  },
};

/** Premier montant d'un texte de prix : « à partir de 1 234,50 € par personne » → 1234.5. */
export function parsePrice(value: string): number | undefined {
  const match = value.match(/(\d{1,3}(?:[\s  .]\d{3})+|\d+)(?:,(\d{1,2}))?/);
  if (!match) return undefined;
  const amount = Number(match[1].replace(/[\s  .]/g, '') + (match[2] ? `.${match[2]}` : ''));
  return Number.isFinite(amount) ? amount : undefined;
}

/** Durée en jours : « 8 jours / 7 nuits » → 8, « 7 nuits » → 8, « 2 semaines » → 14. */
export function parseDays(value: string): number | undefined {
  const term = normalizeTerm(value);
  const days = term.match(/(\d+) jours?\b/);
  if (days) return Number(days[1]);
  const nights = term.match(/(\d+) nuits?\b/);
  if (nights) return Number(nights[1]) + 1;
  const weeks = term.match(/(\d+) semaines?\b/);
  if (weeks) return Number(weeks[1]) * 7;
  return undefined;
}

/** Premier nombre d'une valeur technique : « 100 mm » → 100, « 0,032 W/m.K » → 0.032, « 1 200 kg » → 1200. */
export function parseNumber(value: string): number | undefined {
  const match = value.match(/-?\d{1,3}(?:[\s  ]\d{3})+(?:[.,]\d+)?|-?\d+(?:[.,]\d+)?/);
  if (!match) return undefined;
  const amount = Number(match[0].replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(amount) ? amount : undefined;
}

/** Valeur numérique d'une valeur de fiche selon le type du champ (prix, durée, nombre). */
export function numericValue(field: CatalogField, value: string): number | undefined {
  if (field.type === 'prix') return parsePrice(value);
  if (field.type === 'duree') return parseDays(value) ?? parseNumber(value);
  return parseNumber(value);
}

/** Valeur brute d'un champ dans les lignes « Clé : valeur » du premier segment d'un document. */
export function fieldValue(filename: string, firstChunk: string, fields: CatalogField[], key: string): string | null {
  for (const line of leadingMetaLines(firstChunk, documentTitle(filename), MAX_CARD_LINES)) {
    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const field = fieldForColumn(fields, line.slice(0, separator).replace(/^[-*•]\s*/, ''));
    if (field?.key === key) return line.slice(separator + 1).trim() || null;
  }
  return null;
}

/** Critères d'un document, lus dans les lignes « Clé : valeur » de son premier segment selon les champs du corpus. */
export function extractFacets(filename: string, firstChunk: string, fields: CatalogField[] | null): ChunkFacets {
  if (!fields || fields.length === 0) return {};
  const terms: FacetTerm[] = [];
  const numbers: FacetNumber[] = [];
  const seen = new Set<string>();

  for (const line of leadingMetaLines(firstChunk, documentTitle(filename), MAX_CARD_LINES)) {
    const separator = line.indexOf(':');
    const field = fieldForColumn(fields, line.slice(0, separator).replace(/^[-*•]\s*/, ''));
    const value = line.slice(separator + 1).trim();
    if (!field || !value || seen.has(field.key)) continue;
    seen.add(field.key);

    if (isNumericField(field)) {
      const amount = numericValue(field, value);
      if (amount !== undefined) numbers.push({ key: field.key, value: amount });
    } else if (field.type === 'lieu') {
      for (const term of placeTerms([value])) terms.push({ key: field.key, value: term });
    } else {
      terms.push({ key: field.key, value: normalizeTerm(value).slice(0, 200), text: value.slice(0, 300) });
    }
  }

  if (terms.length === 0 && numbers.length === 0) return {};
  return { facet_indexed: true, facet_terms: terms, facet_numbers: numbers };
}

// ---------------------------------------------------------------------------
// Côté question : critères extraits par la reformulation (lib/ai/openai.ts),
// exprimés sur les champs du corpus.
// ---------------------------------------------------------------------------

export interface FieldFilter {
  field: string;
  /** Valeurs acceptées d'un champ texte, liste ou lieu (l'une ou l'autre). */
  values: string[];
  min: number | null;
  max: number | null;
  /** Bornes exclues : « moins de 3 € » (prix < 3), « plus de 300 pages » ; sinon comprises (« 3 € maximum », « au moins 300 pages »). */
  strict?: boolean;
  /** Valeurs refusées d'un champ texte, liste ou lieu : « pas de pension complète » (roadmap V2 P3.17). */
  exclude?: string[];
}

export interface QueryCriteria {
  filters: FieldFilter[];
  sort: { field: string; order: 'asc' | 'desc' } | null;
}

export const EMPTY_CRITERIA: QueryCriteria = { filters: [], sort: null };

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()).slice(0, 10)
    : [];
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// Bornes exclues et égales (« moins de 3 € » lu min 3, max 3) : intervalle vide, ramené à « moins de ».
function strictBounds(field: string, min: number | null, max: number | null, strict: boolean): FieldFilter {
  if (!strict) return { field, values: [], min, max };
  return { field, values: [], min: min !== null && max !== null && min >= max ? null : min, max, strict: true };
}

/** Critères lus dans la sortie du modèle : champ inconnu, valeur absente ou tri sur un texte sont ignorés. */
export function parseCriteria(raw: unknown, fields: CatalogField[]): QueryCriteria {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_CRITERIA };
  const r = raw as Record<string, unknown>;
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const filters: FieldFilter[] = [];
  for (const item of Array.isArray(r.filters) ? r.filters : []) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const field = byKey.get(f.field as string);
    if (!field || filters.some((x) => x.field === field.key)) continue;
    const filter: FieldFilter = isNumericField(field)
      ? strictBounds(field.key, finiteNumber(f.min), finiteNumber(f.max), f.strict === true)
      : field.type === 'date'
        ? { field: field.key, values: stringList(f.values).filter((v) => parseIsoDay(v) !== null).slice(0, 2), min: null, max: null }
        : { field: field.key, values: stringList(f.values), min: null, max: null, exclude: stringList(f.exclude) };
    if (filter.exclude?.length === 0) delete filter.exclude;
    if (filter.values.length > 0 || filter.min !== null || filter.max !== null || filter.exclude?.length) filters.push(filter);
  }
  const s = r.sort as Record<string, unknown> | null | undefined;
  const sortField = s && typeof s === 'object' ? byKey.get(s.field as string) : undefined;
  const sort = sortField && isNumericField(sortField) ? { field: sortField.key, order: s!.order === 'desc' ? ('desc' as const) : ('asc' as const) } : null;
  return { filters, sort };
}

/** « Le moins cher », « la plus chère » : tri par prix imposé quand la reformulation l'oublie (une fois sur deux, roadmap V2 P3.29). */
export function withSuperlativeSort(c: QueryCriteria, question: string, fields: CatalogField[]): QueryCriteria {
  if (c.sort) return c;
  const asked = normalizeTerm(question).match(/\b(?:le|la|les) (moins|plus) cher(?:e|s|es)?\b/);
  const price = fields.find((f) => f.type === 'prix');
  if (!asked || !price) return c;
  return { ...c, sort: { field: price.key, order: asked[1] === 'moins' ? 'asc' : 'desc' } };
}

export function hasCriteria(c: QueryCriteria): boolean {
  return c.filters.length > 0 || c.sort !== null;
}

type EsClause = Record<string, unknown>;

function nested(path: 'facet_terms' | 'facet_numbers', must: EsClause[]): EsClause {
  return { nested: { path, ignore_unmapped: true, query: { bool: { filter: must } } } };
}

/** Clauses de filtre Elasticsearch des critères (le tri n'en fait pas partie). */
export function criteriaClauses(c: QueryCriteria, fields: CatalogField[]): EsClause[] {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const clauses: EsClause[] = [];
  for (const filter of c.filters) {
    const field = byKey.get(filter.field);
    // Dates : texte libre lu par le code après la recherche (lib/catalog/dates.ts), pas une clause.
    if (!field || field.type === 'date') continue;
    if (isNumericField(field)) {
      const range = {
        ...(filter.min !== null && { [filter.strict ? 'gt' : 'gte']: filter.min }),
        ...(filter.max !== null && { [filter.strict ? 'lt' : 'lte']: filter.max }),
      };
      clauses.push(nested('facet_numbers', [{ term: { 'facet_numbers.key': field.key } }, { range: { 'facet_numbers.value': range } }]));
    } else {
      const matching = (values: string[]) =>
        field.type === 'lieu'
          ? nested('facet_terms', [{ term: { 'facet_terms.key': field.key } }, { terms: { 'facet_terms.value': [...new Set(values.flatMap(placeQueryTerms))] } }])
          : // Expression dans la valeur, mots ramenés à leur racine : « tout compris »
            // trouve « Tout compris avec une offre culinaire », « circuits » trouve « Circuit ».
            // Plus la valeur exacte : une valeur faite d'un mot vide du français (« EN »,
            // « DE », « M »), retirée par l'analyseur, ne trouverait sinon rien.
            nested('facet_terms', [
              { term: { 'facet_terms.key': field.key } },
              {
                bool: {
                  should: values.flatMap((v) => [{ match_phrase: { 'facet_terms.text': v } }, { term: { 'facet_terms.value': normalizeTerm(v) } }]),
                  minimum_should_match: 1,
                },
              },
            ]);
      if (filter.values.length > 0) clauses.push(matching(filter.values));
      if (filter.exclude?.length) clauses.push({ bool: { must_not: [matching(filter.exclude)] } });
    }
  }
  return clauses;
}

/**
 * Filtre de la recherche hybride : un document sans critères reste toujours
 * cherchable (une FAQ, des conditions de vente à côté des fiches), un
 * document qui en a doit les remplir.
 */
export function hybridCriteriaFilter(c: QueryCriteria, fields: CatalogField[]): EsClause | null {
  const clauses = criteriaClauses(c, fields);
  if (clauses.length === 0) return null;
  return {
    bool: {
      should: [{ bool: { must_not: { exists: { field: 'facet_indexed' } } } }, { bool: { filter: clauses } }],
      minimum_should_match: 1,
    },
  };
}

export interface Relaxation {
  criteria: QueryCriteria;
  relaxed: string[];
  /** Fourchette d'origine d'un critère élargi : les fiches sont classées de la plus proche à la plus éloignée. */
  nearest?: { field: string; min: number; max: number };
}

/**
 * Critères de plus en plus larges quand rien ne remplit la demande entière.
 * D'abord un seul critère retiré à la fois, du moins important (le dernier
 * champ du corpus) au plus important, puis des retraits cumulés : un critère
 * mal compris ne fait plus tomber tous les autres (roadmap V2 P3.17). Le
 * critère du champ le plus important est toujours gardé, un refus explicite
 * (« pas de pension complète ») aussi. Le premier élément est la demande telle
 * quelle. Un budget ou une limite retirés trient par cette valeur, pour
 * montrer d'abord les plus proches ; une fourchette est d'abord élargie, puis
 * retirée sans tri.
 */
export function relaxations(c: QueryCriteria, fields: CatalogField[]): Relaxation[] {
  const rank = (key: string) => fields.findIndex((f) => f.key === key);
  const byImportance = [...c.filters].sort((a, b) => rank(a.field) - rank(b.field));
  const droppable = byImportance.slice(1).filter((f) => f.values.length > 0 || f.min !== null || f.max !== null).reverse();
  const label = (f: FieldFilter) => fields.find((x) => x.key === f.field)?.label ?? f.field;

  // Retirer un critère garde ses refus éventuels.
  const without = (criteria: QueryCriteria, dropped: FieldFilter): QueryCriteria => {
    const field = fields.find((f) => f.key === dropped.field);
    const sort =
      criteria.sort ??
      (field && isNumericField(field) && (dropped.max === null) !== (dropped.min === null)
        ? { field: dropped.field, order: dropped.max !== null ? ('asc' as const) : ('desc' as const) }
        : null);
    const kept = criteria.filters.flatMap((f) => {
      if (f.field !== dropped.field) return [f];
      return f.exclude?.length ? [{ field: f.field, values: [], min: null, max: null, exclude: f.exclude }] : [];
    });
    return { filters: kept, sort };
  };

  // Une fourchette (« 13 à 15 jours ») est d'abord élargie : les fiches de 10 ou 11 jours passent avant un week-end.
  const widened = (dropped: FieldFilter): Relaxation | null => {
    if (dropped.min === null || dropped.max === null) return null;
    const min = Math.floor(dropped.min * 0.65);
    const max = Math.ceil(dropped.max * 1.5);
    return {
      criteria: { ...c, filters: c.filters.map((f) => (f === dropped ? { ...f, min, max } : f)) },
      relaxed: [`${label(dropped)} exacte`],
      nearest: { field: dropped.field, min: dropped.min, max: dropped.max },
    };
  };

  const steps: Relaxation[] = [{ criteria: c, relaxed: [] }];
  for (const dropped of droppable) {
    const wider = widened(dropped);
    if (wider) steps.push(wider);
    steps.push({ criteria: without(c, dropped), relaxed: [label(dropped)] });
  }

  let current = c;
  const relaxed: string[] = [];
  for (const dropped of droppable) {
    current = without(current, dropped);
    relaxed.push(label(dropped));
    if (relaxed.length > 1) steps.push({ criteria: current, relaxed: [...relaxed] });
  }
  return steps;
}

function unitOf(field: CatalogField): string {
  if (field.type === 'prix') return ' €';
  if (field.type === 'duree') return ' jours';
  return field.unit ? ` ${field.unit}` : '';
}

/** Critères en clair, avec les noms des champs, pour la note donnée au modèle et la trace d'un essai. */
export function describeCriteria(c: QueryCriteria, fields: CatalogField[]): string {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const parts = c.filters.map((filter) => {
    const field = byKey.get(filter.field);
    const label = field?.label ?? filter.field;
    if (field?.type === 'date' && filter.values.length > 0) {
      const days = filter.values.map(displayDay);
      return days.length === 2 ? `${label} : du ${days[0]} au ${days[1]}` : `${label} : le ${days[0]}`;
    }
    if (filter.values.length > 0 || filter.exclude?.length) {
      return [
        filter.values.length > 0 ? `${label} : ${filter.values.join(' ou ')}` : null,
        filter.exclude?.length ? `${label} : sauf ${filter.exclude.join(', ')}` : null,
      ]
        .filter(Boolean)
        .join(' ; ');
    }
    const unit = field ? unitOf(field) : '';
    const { min, max } = filter;
    const range = filter.strict
      ? min !== null && max !== null
        ? `entre ${min} et ${max}${unit}, bornes exclues`
        : min !== null
          ? `plus de ${min}${unit}`
          : `moins de ${max}${unit}`
      : min !== null && max !== null
        ? `${min} à ${max}${unit}`
        : min !== null
          ? `au moins ${min}${unit}`
          : `au plus ${max}${unit}`;
    return `${label} : ${range}`;
  });
  if (c.sort) {
    const label = byKey.get(c.sort.field)?.label ?? c.sort.field;
    parts.push(`tri : ${label} ${c.sort.order === 'asc' ? 'croissant' : 'décroissant'}`);
  }
  return parts.join(' ; ');
}
