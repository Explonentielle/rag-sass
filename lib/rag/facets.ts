import { documentTitle, leadingMetaLines } from '@/lib/rag/chunkContext';
import { normalizeTerm, placeTerms, resolvePlace } from '@/lib/rag/geo';

// Critères structurés (roadmap V2 P3.1) : une recherche par
// similarité ne sait ni filtrer (« moins de 800 € », « au départ de Nantes »)
// ni trier (« le moins cher ») sur tout un catalogue. Les lignes « Clé :
// valeur » qui ouvrent une fiche (en-tête d'un import de catalogue, d'un
// Markdown) deviennent des champs Elasticsearch filtrables, recopiés sur
// chaque segment du document. Aucun appel au modèle : lecture mécanique.

/** Champs Elasticsearch des critères, absents d'un document sans en-tête. */
export interface ChunkFacets {
  facet_indexed?: boolean;
  facet_types?: string[];
  facet_places?: string[];
  facet_departures?: string[];
  facet_board?: string;
  facet_price?: number;
  facet_days?: number;
}

export const FACET_MAPPING_PROPERTIES = {
  facet_indexed: { type: 'boolean' as const },
  facet_types: { type: 'keyword' as const },
  facet_places: { type: 'keyword' as const },
  facet_departures: { type: 'keyword' as const },
  facet_board: { type: 'keyword' as const },
  facet_price: { type: 'float' as const },
  facet_days: { type: 'integer' as const },
};

type FacetKind = 'type' | 'place' | 'departure' | 'board' | 'price' | 'days';

const KEY_KINDS: Record<string, FacetKind> = {
  type: 'type',
  'type de produit': 'type',
  'type de sejour': 'type',
  categorie: 'type',
  destination: 'place',
  lieu: 'place',
  pays: 'place',
  region: 'place',
  ville: 'place',
  localisation: 'place',
  depart: 'departure',
  'ville de depart': 'departure',
  'aeroport de depart': 'departure',
  'depart de': 'departure',
  formule: 'board',
  pension: 'board',
  'formule repas': 'board',
  prix: 'price',
  tarif: 'price',
  'prix ttc': 'price',
  'prix par personne': 'price',
  duree: 'days',
};

/** Pluriel simple ramené au singulier, mot à mot : « circuits » et « circuit » se rejoignent. */
function singular(term: string): string {
  return term
    .split(' ')
    .map((w) => (w.length > 3 && /[sx]$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w))
    .join(' ');
}

/** Type de produit : la valeur entière et son premier mot (« séjour à l'étranger » répond à « séjour »). */
export function typeTerms(value: string): string[] {
  const term = singular(normalizeTerm(value));
  if (!term) return [];
  const first = term.split(' ')[0];
  return first !== term && first.length >= 4 ? [term, first] : [term];
}

const BOARD_FAMILIES: [RegExp, string][] = [
  [/tout (?:compris|inclus)|all inclusive|ultra inclusive/, 'tout compris'],
  [/pension complete/, 'pension complete'],
  [/demi pension/, 'demi pension'],
  [/petit dejeuner/, 'petit dejeuner'],
  [/logement seul|sans repas|hebergement seul/, 'logement seul'],
];

/** Formule ramenée à sa famille (« Tout compris avec une offre culinaire » → « tout compris »). */
export function normalizeBoard(value: string): string {
  const term = normalizeTerm(value);
  for (const [pattern, family] of BOARD_FAMILIES) if (pattern.test(term)) return family;
  return term.slice(0, 60);
}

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

function departureTerms(value: string): string[] {
  return value
    .split(/\s*(?:,|\/|;|\bou\b|\bet\b)\s*/)
    .map((v) => normalizeTerm(v))
    .filter(Boolean);
}

/** Critères d'un document, lus dans les lignes « Clé : valeur » de son premier segment. */
export function extractFacets(filename: string, firstChunk: string): ChunkFacets {
  const facets: ChunkFacets = {};
  const types = new Set<string>();
  const places: string[] = [];
  const departures = new Set<string>();

  for (const line of leadingMetaLines(firstChunk, documentTitle(filename))) {
    const separator = line.indexOf(':');
    const kind = KEY_KINDS[normalizeTerm(line.slice(0, separator).replace(/^[-*•]\s*/, ''))];
    const value = line.slice(separator + 1).trim();
    if (!kind || !value) continue;
    if (kind === 'type') typeTerms(value).forEach((t) => types.add(t));
    else if (kind === 'place') places.push(value);
    else if (kind === 'departure') departureTerms(value).forEach((d) => departures.add(d));
    else if (kind === 'board' && facets.facet_board === undefined) facets.facet_board = normalizeBoard(value);
    else if (kind === 'price' && facets.facet_price === undefined) facets.facet_price = parsePrice(value);
    else if (kind === 'days' && facets.facet_days === undefined) facets.facet_days = parseDays(value);
  }

  if (types.size) facets.facet_types = Array.from(types);
  if (places.length) facets.facet_places = placeTerms(places);
  if (departures.size) facets.facet_departures = Array.from(departures);
  for (const key of Object.keys(facets) as (keyof ChunkFacets)[]) if (facets[key] === undefined) delete facets[key];
  if (Object.keys(facets).length > 0) facets.facet_indexed = true;
  return facets;
}

// ---------------------------------------------------------------------------
// Côté question : critères extraits par la reformulation (lib/ai/openai.ts).
// ---------------------------------------------------------------------------

export type CatalogSort = 'pertinence' | 'prix_croissant' | 'prix_decroissant' | 'duree_croissante' | 'duree_decroissante';

export interface QueryCriteria {
  places: string[];
  departures: string[];
  types: string[];
  board: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  minDays: number | null;
  maxDays: number | null;
  sort: CatalogSort;
}

export const EMPTY_CRITERIA: QueryCriteria = {
  places: [],
  departures: [],
  types: [],
  board: null,
  minPrice: null,
  maxPrice: null,
  minDays: null,
  maxDays: null,
  sort: 'pertinence',
};

const SORTS: CatalogSort[] = ['pertinence', 'prix_croissant', 'prix_decroissant', 'duree_croissante', 'duree_decroissante'];

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()).slice(0, 10)
    : [];
}

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Critères lus dans la sortie du modèle, tout champ invalide étant ignoré. */
export function parseCriteria(raw: unknown): QueryCriteria {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_CRITERIA };
  const r = raw as Record<string, unknown>;
  return {
    places: stringList(r.places),
    departures: stringList(r.departures),
    types: stringList(r.types),
    board: typeof r.board === 'string' && r.board.trim() ? r.board.trim() : null,
    minPrice: positiveNumber(r.minPrice),
    maxPrice: positiveNumber(r.maxPrice),
    minDays: positiveNumber(r.minDays),
    maxDays: positiveNumber(r.maxDays),
    sort: SORTS.includes(r.sort as CatalogSort) ? (r.sort as CatalogSort) : 'pertinence',
  };
}

export function hasCriteria(c: QueryCriteria): boolean {
  return (
    c.places.length > 0 ||
    c.departures.length > 0 ||
    c.types.length > 0 ||
    c.board !== null ||
    c.minPrice !== null ||
    c.maxPrice !== null ||
    c.minDays !== null ||
    c.maxDays !== null ||
    c.sort !== 'pertinence'
  );
}

type EsClause = Record<string, unknown>;

/** Clauses de filtre Elasticsearch des critères (le tri n'en fait pas partie). */
export function criteriaClauses(c: QueryCriteria): EsClause[] {
  const clauses: EsClause[] = [];
  if (c.places.length) clauses.push({ terms: { facet_places: c.places.map(resolvePlace) } });
  if (c.departures.length) clauses.push({ terms: { facet_departures: c.departures.map((d) => normalizeTerm(d)) } });
  if (c.types.length) clauses.push({ terms: { facet_types: c.types.flatMap(typeTerms) } });
  if (c.board) clauses.push({ term: { facet_board: normalizeBoard(c.board) } });
  if (c.minPrice !== null || c.maxPrice !== null) {
    clauses.push({ range: { facet_price: { ...(c.minPrice !== null && { gte: c.minPrice }), ...(c.maxPrice !== null && { lte: c.maxPrice }) } } });
  }
  if (c.minDays !== null || c.maxDays !== null) {
    clauses.push({ range: { facet_days: { ...(c.minDays !== null && { gte: c.minDays }), ...(c.maxDays !== null && { lte: c.maxDays }) } } });
  }
  return clauses;
}

/**
 * Filtre de la recherche hybride : un document sans critères reste toujours
 * cherchable (une FAQ, des conditions de vente à côté des fiches), un
 * document qui en a doit les remplir.
 */
export function hybridCriteriaFilter(c: QueryCriteria): EsClause | null {
  const clauses = criteriaClauses(c);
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
}

/**
 * Critères de plus en plus larges quand rien ne remplit la demande entière :
 * la formule d'abord, la destination en dernier (une offre ailleurs n'est
 * plus une alternative). Le premier élément est la demande telle quelle.
 */
export function relaxations(c: QueryCriteria): Relaxation[] {
  const steps: Relaxation[] = [{ criteria: c, relaxed: [] }];
  let current = c;
  const relaxed: string[] = [];
  const drop = (label: string, active: boolean, change: Partial<QueryCriteria>) => {
    if (!active) return;
    current = { ...current, ...change };
    relaxed.push(label);
    steps.push({ criteria: current, relaxed: [...relaxed] });
  };
  drop('formule', c.board !== null, { board: null });
  drop('durée', c.minDays !== null || c.maxDays !== null, { minDays: null, maxDays: null });
  drop('budget', c.minPrice !== null || c.maxPrice !== null, {
    minPrice: null,
    maxPrice: null,
    sort: c.sort === 'pertinence' && c.maxPrice !== null ? 'prix_croissant' : c.sort,
  });
  drop('ville de départ', c.departures.length > 0, { departures: [] });
  drop('type', c.types.length > 0, { types: [] });
  return steps;
}

/** Critères en clair, pour la note donnée au modèle et la trace d'un essai. */
export function describeCriteria(c: QueryCriteria): string {
  const parts: string[] = [];
  if (c.places.length) parts.push(`destination : ${c.places.join(' ou ')}`);
  if (c.types.length) parts.push(`type : ${c.types.join(' ou ')}`);
  if (c.departures.length) parts.push(`départ : ${c.departures.join(' ou ')}`);
  if (c.board) parts.push(`formule : ${c.board}`);
  const range = (min: number | null, max: number | null, unit: string) =>
    min !== null && max !== null ? `${min} à ${max} ${unit}` : min !== null ? `au moins ${min} ${unit}` : `au plus ${max} ${unit}`;
  if (c.minPrice !== null || c.maxPrice !== null) parts.push(`prix : ${range(c.minPrice, c.maxPrice, '€')}`);
  if (c.minDays !== null || c.maxDays !== null) parts.push(`durée : ${range(c.minDays, c.maxDays, 'jours')}`);
  if (c.sort !== 'pertinence') parts.push(`tri : ${c.sort.replace('_', ' ')}`);
  return parts.join(' ; ');
}
