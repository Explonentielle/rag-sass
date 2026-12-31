import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { embedText, embedTexts, rerankChunks, rewriteQuery, type ChatTurn, type RewrittenQuery } from '@/lib/ai/openai';
import { facetSearch, hybridSearch, referenceSearch, type RetrievedChunk } from '@/lib/rag/elasticsearch';
import { documentCard, documentTitle } from '@/lib/rag/chunkContext';
import { criteriaClauses, describeCriteria, EMPTY_CRITERIA, fieldValue, hasCriteria, hybridCriteriaFilter, numericValue, relaxations, type QueryCriteria, type Relaxation } from '@/lib/rag/facets';
import { departsWithin, requestedPeriod } from '@/lib/catalog/dates';
import { continentsOf, isContinent, normalizeTerm, resolvePlace } from '@/lib/rag/geo';
import { loadCatalogFields, type CatalogField } from '@/lib/catalog/catalogFields';
import { loadAnswerSteps, type AnswerSteps } from '@/lib/chat/answerSteps';
import type { SearchTimings } from '@/lib/chat/answerTimings';
import { logWarn } from '@/lib/logger';
import { availabilityField, availableFirst } from '@/lib/catalog/stock';

// Recherche des extraits d'une question (roadmap V2 P3.1 et P3.1 bis),
// commune au chat, au widget, à l'essai `ask_corpus` et à `search_corpus` :
// reformulation (avec les critères de la demande, sur les champs du catalogue
// du corpus), recherche structurée sur les fiches qui ont des critères,
// recherche hybride filtrée sur ces mêmes critères, puis tri par pertinence.

const CATALOG_CARDS = 8;
// Fiches lues au plus pour un critère de date, filtré par le code après la recherche.
const DATE_SCAN = 500;
// Fiches lues pour classer les alternatives d'une fourchette élargie par proximité.
const NEAREST_SCAN = 60;
// Fiches lues pour faire passer les disponibles devant (roadmap V2 P3.25) avant d'en garder CATALOG_CARDS.
const STOCK_SCAN = 64;
const MAX_CHUNKS_PER_DOCUMENT = 2;
const SUB_QUERY_CHUNKS = 4;
const RERANK_CHUNKS_COMPOSED = 8;
// Extraits gardés quand l'étape de tri est sautée, guides compris.
const UNSORTED_CHUNKS = 5;
const UNSORTED_GUIDES = 2;
const MAX_REFERENCES = 20;
const REFERENCE_CARDS = 14;
// Extraits de guides cherchés à part dans un corpus à catalogue : sans eux, les fiches prenaient toutes les places.
const GUIDE_CHUNKS = 3;
const NOT_A_CARD = { bool: { must_not: { term: { facet_indexed: true } } } };
const FIRST_CARD_CHUNK = { bool: { filter: [{ term: { chunk_index: 0 } }, { term: { facet_indexed: true } }] } };
// Fiches lues pour retrouver un produit nommé hors des critères retenus.
const NAMED_SCAN = 5;

export interface CatalogMatch {
  fields: CatalogField[];
  requested: QueryCriteria;
  applied: QueryCriteria;
  relaxed: string[];
  total: number;
  cards: RetrievedChunk[];
  /** Classement par proximité d'une fourchette élargie (« Durée : 13 à 15 jours »), sinon absent. */
  nearest?: string;
  /** Répartition des fiches retenues par type ou catégorie (roadmap V2 P3.13). */
  breakdown?: { field: string; values: { value: string; count: number }[] };
  /** Fiches nommées dans la question mais écartées par les critères (« le circuit des temples aux Alpes » hors budget). */
  named?: RetrievedChunk[];
}

export interface Retrieval {
  rewritten: RewrittenQuery;
  /** Résultat brut de la recherche hybride, avant le tri par pertinence. */
  candidates: RetrievedChunk[];
  /** Extraits donnés au modèle : fiches résumées d'abord, puis extraits gardés. */
  chunks: RetrievedChunk[];
  catalog: CatalogMatch | null;
  /** Titres des fiches ajoutées pour les références citées par les extraits (roadmap V2 P3.7). */
  referenced: string[];
  /** Documents de ces fiches : listés en sources seulement si la réponse s'en sert (answerSources). */
  referencedIds: string[];
  timings: SearchTimings;
  /** Étapes d'IA réglées pour ce corpus. */
  steps: AnswerSteps;
}

interface Scope {
  organizationId: string;
  chatbotId: string;
}

async function matchCatalog(
  scope: Scope,
  fields: CatalogField[],
  requested: QueryCriteria,
  keywordQuery: string
): Promise<CatalogMatch | null> {
  const steps = relaxations(requested, fields);
  for (const step of steps) {
    const { total, hits, breakdown } = await searchStep(scope, fields, step.criteria, keywordQuery, step.nearest);
    if (total > 0) {
      const by = breakdownField(fields, step.criteria);
      const nearField = step.nearest && fields.find((f) => f.key === step.nearest!.field);
      return {
        ...(nearField && step.nearest && { nearest: describeCriteria({ filters: [{ field: nearField.key, values: [], min: step.nearest.min, max: step.nearest.max }], sort: null }, fields) }),
        ...(by && breakdown && breakdown.length > 1 && { breakdown: { field: by.label, values: breakdown } }),
        fields,
        requested,
        applied: step.criteria,
        relaxed: step.relaxed,
        total,
        cards: hits.map((h) => ({ ...h, content: documentCard(h.document_filename, h.content) })),
      };
    }
    // Corpus sans aucune fiche à critères : inutile d'élargir.
    if (step.relaxed.length === 0) {
      const any = await facetSearch({ ...scope, clauses: [], queryText: '', sort: null, size: 0 });
      if (any.total === 0) return null;
    }
  }
  return { fields, requested, applied: requested, relaxed: steps[steps.length - 1].relaxed, total: 0, cards: [] };
}

// Champ de « nature » d'une fiche (type, catégorie, famille) : sa répartition
// distingue les produits principaux des options et accessoires.
const KIND_FIELD = /^(?:type|types|categorie|categories|famille|type de sejour|category|product type)$/;

function breakdownField(fields: CatalogField[], criteria: QueryCriteria): CatalogField | undefined {
  return fields.find(
    (f) => f.type === 'liste' && KIND_FIELD.test(normalizeTerm(f.label)) && !criteria.filters.some((x) => x.field === f.key)
  );
}

/**
 * Un classement ou un budget (« rien à moins de 1500 ? ») écarte les valeurs
 * secondaires réglées sur un champ du corpus (options, accessoires), sauf si
 * la demande filtre déjà ce champ (roadmap V2 P3.17).
 */
export function rankedCriteria(fields: CatalogField[], criteria: QueryCriteria): QueryCriteria {
  const budget = criteria.filters.some(
    (f) => fields.find((x) => x.key === f.field)?.type === 'prix' && (f.min !== null || f.max !== null)
  );
  if (!criteria.sort && !budget) return criteria;
  const secondary = fields.filter((f) => f.secondary?.length && !criteria.filters.some((x) => x.field === f.key));
  if (secondary.length === 0) return criteria;
  return {
    ...criteria,
    filters: [...criteria.filters, ...secondary.map((f) => ({ field: f.key, values: [], min: null, max: null, exclude: f.secondary! }))],
  };
}

/**
 * Une étape de la recherche structurée. Un critère de date (roadmap V2 P3.11)
 * n'est pas une clause Elasticsearch : les fiches qui remplissent les autres
 * critères sont lues, dans l'ordre demandé, et gardées si elles partent dans
 * la période ; une fiche aux dates illisibles (« selon le circuit ») est écartée.
 */
async function searchStep(
  scope: Scope,
  fields: CatalogField[],
  criteria: QueryCriteria,
  keywordQuery: string,
  nearest?: Relaxation['nearest']
) {
  const dateFilters = criteria.filters.filter((f) => fields.find((x) => x.key === f.field)?.type === 'date');
  const base = { ...scope, clauses: criteriaClauses(rankedCriteria(fields, criteria), fields), queryText: keywordQuery, sort: criteria.sort };
  const stock = availabilityField(fields);
  const inStockFirst = (hits: RetrievedChunk[]) =>
    stock ? availableFirst(hits, (hit) => fieldValue(hit.document_filename, hit.content, fields, stock.key)) : hits;
  if (dateFilters.length === 0) {
    const size = nearest ? NEAREST_SCAN : stock ? STOCK_SCAN : CATALOG_CARDS;
    const found = await facetSearch({ ...base, size, breakdown: breakdownField(fields, criteria)?.key ?? null });
    const ordered = nearest ? byProximity(found.hits, fields, nearest) : found.hits;
    return { ...found, hits: inStockFirst(ordered).slice(0, CATALOG_CARDS) };
  }

  const scanned = await facetSearch({ ...base, size: DATE_SCAN });
  if (scanned.total > DATE_SCAN) logWarn('retrieve.date_scan_truncated', { chatbotId: scope.chatbotId, total: scanned.total });
  const matching = scanned.hits.filter((hit) =>
    dateFilters.every((filter) => {
      const period = requestedPeriod(filter.values);
      const value = fieldValue(hit.document_filename, hit.content, fields, filter.field);
      return period !== null && value !== null && departsWithin(value, period) === true;
    })
  );
  const ordered = nearest ? byProximity(matching, fields, nearest) : matching;
  return { total: matching.length, hits: inStockFirst(ordered).slice(0, CATALOG_CARDS) };
}

/** Fiches de la plus proche à la plus éloignée de la fourchette d'origine ; ordre de pertinence à égalité. */
export function byProximity(hits: RetrievedChunk[], fields: CatalogField[], nearest: NonNullable<Relaxation['nearest']>): RetrievedChunk[] {
  const field = fields.find((f) => f.key === nearest.field);
  if (!field) return hits;
  const distance = (hit: RetrievedChunk) => {
    const raw = fieldValue(hit.document_filename, hit.content, fields, field.key);
    const value = raw === null ? undefined : numericValue(field, raw);
    if (value === undefined) return Number.POSITIVE_INFINITY;
    return value < nearest.min ? nearest.min - value : value > nearest.max ? value - nearest.max : 0;
  };
  return hits
    .map((hit, index) => ({ hit, index, d: distance(hit) }))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .map((x) => x.hit);
}

export async function retrieveForQuestion(params: {
  client: SupabaseClient<Database>;
  organizationId: string;
  chatbotId: string;
  question: string;
  history?: ChatTurn[];
  onSearching?: (keywordQuery: string) => void;
}): Promise<Retrieval> {
  const { client, organizationId, chatbotId, question, history = [], onSearching } = params;
  const scope = { organizationId, chatbotId };

  const startedAt = performance.now();
  const [fields, steps] = await Promise.all([loadCatalogFields(client, chatbotId), loadAnswerSteps(client, chatbotId)]);
  const rewriteAt = performance.now();
  const rewritten = await rewriteQuery(question, history, fields);
  const understand = performance.now() - rewriteAt;
  let sort = 0;
  const timedRerank = async (chunks: RetrievedChunk[], max?: number) => {
    const sortAt = performance.now();
    const kept = await rerankChunks(question, chunks, max);
    sort += performance.now() - sortAt;
    return kept;
  };
  onSearching?.(rewritten.keywordQuery);

  const subQueries = rewritten.subQueries ?? [];
  // Décompte sans critère (« combien de produits de chaque type ? ») : tout le catalogue, pas les seuls extraits.
  const criteria = rewritten.criteria ?? (rewritten.agentIntent === 'serie' ? EMPTY_CRITERIA : null);
  const [queryEmbedding, subEmbeddings, catalog] = await Promise.all([
    embedText(rewritten.semanticQuery),
    subQueries.length > 0 ? embedTexts(subQueries) : Promise.resolve([]),
    fields && criteria
      ? matchCatalog(scope, fields, criteria, rewritten.keywordQuery).catch((err) => {
          logWarn('retrieve.catalog_failed', { chatbotId, error: err instanceof Error ? err.message : String(err) });
          return null;
        })
      : Promise.resolve(null),
  ]);

  // Alternatives (critères relâchés) : un massage n'est pas une alternative à
  // une croisière (roadmap V2 P3.13). Le tri par pertinence écarte celles sans
  // rapport, l'ordre du classement est gardé.
  if (catalog && catalog.relaxed.length > 0 && catalog.cards.length > 0 && steps.sort !== 'never') {
    const relevant = new Set((await timedRerank(catalog.cards, CATALOG_CARDS)).map((c) => c.document_id));
    const before = catalog.cards.length;
    catalog.cards = catalog.cards.filter((c) => relevant.has(c.document_id));
    // Des alternatives écartées : le reste du compte n'est plus fiable, seules celles données comptent.
    if (catalog.cards.length < before) catalog.total = catalog.cards.length;
  }

  // Sans aucune fiche qui s'approche de la demande, la recherche reste libre :
  // une valeur mal reconnue ne doit pas vider les extraits.
  const criteriaFilter = catalog && catalog.total > 0 ? hybridCriteriaFilter(catalog.applied, catalog.fields) : null;
  // Demande composée (roadmap V2 P3.8) : chaque produit est cherché à part et
  // sans les critères, qui ne visent souvent que l'un d'eux (« Famille : Plaque
  // de plâtre » écartait l'enduit de « plaques et sacs d'enduit »).
  // Corpus à catalogue : les guides sont aussi cherchés seuls, une question
  // d'information (« quel temps au Vietnam en février ? ») ne trouvait sinon
  // que des fiches qui citent le lieu.
  // Un produit nommé hors des critères gardés de la conversation était dit introuvable (démo voyage, 2026-12-15).
  const lookForNamed = catalog !== null && criteriaFilter !== null && hasCriteria(catalog.applied);
  const [[main, ...subs], guides, namedHits] = await Promise.all([
    Promise.all([
      hybridSearch({
        ...scope,
        queryText: rewritten.keywordQuery,
        queryEmbedding,
        criteriaFilter,
        maxPerDocument: MAX_CHUNKS_PER_DOCUMENT,
      }),
      ...subQueries.map((queryText, i) =>
        hybridSearch({ ...scope, queryText, queryEmbedding: subEmbeddings[i], maxChunks: SUB_QUERY_CHUNKS, maxPerDocument: 1 })
      ),
    ]),
    fields
      ? hybridSearch({ ...scope, queryText: rewritten.keywordQuery, queryEmbedding, criteriaFilter: NOT_A_CARD, maxChunks: GUIDE_CHUNKS, maxPerDocument: 1 })
      : Promise.resolve([]),
    lookForNamed
      ? hybridSearch({ ...scope, queryText: question, queryEmbedding, criteriaFilter: FIRST_CARD_CHUNK, maxChunks: NAMED_SCAN, maxPerDocument: 1 }).catch(
          (err) => {
            logWarn('retrieve.named_failed', { chatbotId, error: err instanceof Error ? err.message : String(err) });
            return [];
          }
        )
      : Promise.resolve([]),
  ]);
  if (catalog && namedHits.length > 0) {
    const shown = new Set(catalog.cards.map((c) => c.document_id));
    const named = namedHits
      .filter((c) => !shown.has(c.document_id) && namesCard(question, c.document_filename))
      .map((c) => ({ ...c, content: documentCard(c.document_filename, c.content) }));
    if (named.length > 0) catalog.named = named;
  }
  const searched = subs.length > 0 ? interleave([main, ...subs]) : main;
  const known = new Set(searched.map((c) => `${c.document_id}:${c.chunk_index}`));
  const candidates = [...searched, ...guides.filter((c) => !known.has(`${c.document_id}:${c.chunk_index}`))];
  const skipSort = steps.sort === 'never' || (steps.sort === 'auto' && earlyCardSources({ catalog, rewritten }).length > 0);
  const reranked = skipSort
    ? unsortedChunks(searched, candidates.slice(searched.length), subs.length > 0 ? RERANK_CHUNKS_COMPOSED : UNSORTED_CHUNKS)
    : await timedRerank(candidates, subs.length > 0 ? RERANK_CHUNKS_COMPOSED : undefined);

  const cards = [...(catalog?.cards ?? []), ...(catalog?.named ?? [])];
  const carded = new Set(cards.map((c) => c.document_id));
  const kept = [...cards, ...reranked.filter((c) => !(c.chunk_index === 0 && carded.has(c.document_id)))];
  // Références des guides et extraits d'abord, celles des fiches résumées ensuite.
  const referencedChunks = fields ? await referencedCards(scope, [...kept.slice(cards.length), ...kept.slice(0, cards.length)]) : [];
  const chunks = [...kept, ...referencedChunks];

  return {
    rewritten,
    candidates,
    chunks,
    catalog,
    referenced: referencedChunks.map((c) => documentTitle(c.document_filename)),
    referencedIds: referencedChunks.map((c) => c.document_id),
    timings: { understand, search: performance.now() - startedAt - understand - sort, sort: skipSort ? null : sort },
    steps,
  };
}

/** Extraits gardés sans le tri de l'IA : l'ordre de la recherche, avec une place pour les guides. */
function unsortedChunks(searched: RetrievedChunk[], guides: RetrievedChunk[], max: number): RetrievedChunk[] {
  const kept = guides.slice(0, UNSORTED_GUIDES).map((c) => ({ ...c, unsorted: true }));
  return [...searched.slice(0, max - kept.length), ...kept];
}

const stem = (word: string) => word.replace(/[sx]$/, '');

const NAME_STOPWORDS = new Set(['avec', 'pour', 'dans', 'sans', 'sous', 'chez', 'plus', 'tout', 'toute', 'tous', 'leur', 'notre', 'votre']);

/** Mots qui distinguent un nom : au moins 4 lettres ou un chiffre, sans mots de liaison. */
function nameWords(text: string): string[] {
  const words = normalizeTerm(text)
    .split(' ')
    .filter((w) => (w.length >= 4 || /\d/.test(w)) && !NAME_STOPWORDS.has(w))
    .map(stem);
  return [...new Set(words)];
}

/** Vrai si la question reprend le nom d'une fiche : au moins deux de ses mots distinctifs et 60 % d'entre eux. */
export function namesCard(question: string, filename: string): boolean {
  const title = nameWords(documentTitle(filename));
  if (title.length < 2) return false;
  const asked = new Set(nameWords(question));
  const found = title.filter((w) => asked.has(w)).length;
  return found >= 2 && found / title.length >= 0.6;
}

/** Mots significatifs d'un texte, dans l'ordre : au moins 3 lettres ou un chiffre, sans pluriel (« rails R48 » : rail r48). */
function significantWords(text: string): string[] {
  return normalizeTerm(text)
    .split(' ')
    .filter((w) => w.length >= 3 || /\d/.test(w))
    .map(stem);
}

/** Vrai si les mots du titre se suivent dans la réponse : « Montant M48 longueur 2,50 m » ne cite pas la fiche de 3 m. */
function citesTitle(answerWords: string[], filename: string): boolean {
  const title = significantWords(documentTitle(filename));
  if (title.length === 0) return false;
  return answerWords.some((_, start) => title.every((word, i) => answerWords[start + i] === word));
}

/**
 * Fiches montrables avant la réponse (roadmap V2 P3.31) : seulement celles qui remplissent les critères demandés.
 * Une question d'information (« délai de livraison ? »), une demande composée ou des critères relâchés attendent la réponse.
 */
export function earlyCardSources({ catalog, rewritten }: Pick<Retrieval, 'catalog' | 'rewritten'>): string[] {
  if (!catalog || catalog.relaxed.length > 0 || !hasCriteria(catalog.applied)) return [];
  if (rewritten.subQueries?.length || rewritten.agentIntent === 'serie') return [];
  return [...(catalog.named ?? []), ...catalog.cards].map((c) => c.document_filename);
}

/**
 * Documents à lister sous une réponse. Les guides et pages libres donnés au
 * modèle le sont toujours ; une fiche de catalogue seulement si la réponse
 * cite sa référence ou son titre. Avant la réponse (answer null), seules les
 * fiches ajoutées pour les références d'un guide (P3.7) sont retenues. Sans
 * ce tri, « plako ba 13 hydrofug » listait 9 plaques pour une seule citée.
 */
export function answerSources(chunks: RetrievedChunk[], referencedIds: string[], answer: string | null): string[] {
  const referenced = new Set(referencedIds);
  const answerWords = significantWords(answer ?? '');
  const cited = (chunk: RetrievedChunk) =>
    answer !== null &&
    (citedReferences([chunk.content]).some((ref) => answer.includes(ref)) || citesTitle(answerWords, chunk.document_filename));
  const kept = chunks.filter((c) => (answer === null ? !referenced.has(c.document_id) && !c.unsorted : !(c.card || c.unsorted) || cited(c)));
  return Array.from(new Map(kept.map((c) => [c.document_id, c.document_filename])).values());
}

// Références d'articles : lettres puis segments séparés par des tirets (NB-OSS-R48, NB-2024, NB-ACC-RESIL).
const REFERENCE_PATTERN = /\b[A-Z][A-Z0-9]{1,9}(?:-[A-Z0-9]{1,12}){1,4}\b/g;

/**
 * Références citées dans les extraits, sans doublon, dans l'ordre d'apparition.
 * Une référence a un chiffre, ou le même préfixe qu'une référence qui en a un
 * (NB-ACC-RESIL à côté de NB-2024) : « NF-DTU » seul n'en est pas une.
 */
export function citedReferences(texts: string[], max = MAX_REFERENCES): string[] {
  const matches = texts.flatMap((text) => [...text.matchAll(REFERENCE_PATTERN)].map((m) => m[0]));
  const prefixes = new Set(matches.filter((m) => /\d/.test(m)).map((m) => m.split('-')[0]));
  const seen = new Set<string>();
  for (const match of matches) {
    if (/\d/.test(match) || prefixes.has(match.split('-')[0])) seen.add(match);
    if (seen.size === max) break;
  }
  return [...seen];
}

/** Fiches résumées des références citées par les extraits gardés, hors fiches déjà données (roadmap V2 P3.7). */
async function referencedCards(scope: Scope, kept: RetrievedChunk[]): Promise<RetrievedChunk[]> {
  const references = citedReferences(kept.map((c) => c.content));
  if (references.length === 0) return [];
  const present = new Set(kept.map((c) => c.document_id));
  try {
    const hits = await referenceSearch({ ...scope, references, size: references.length + present.size });
    // Dans l'ordre où les extraits citent les références, pas dans celui du score.
    const rankOf = (h: RetrievedChunk) => {
      const i = references.findIndex((ref) => h.content.includes(ref));
      return i < 0 ? references.length : i;
    };
    return hits
      .filter((h) => !present.has(h.document_id))
      .sort((a, b) => rankOf(a) - rankOf(b))
      .slice(0, REFERENCE_CARDS)
      .map((h) => ({ ...h, content: documentCard(h.document_filename, h.content) }));
  } catch (err) {
    logWarn('retrieve.references_failed', { chatbotId: scope.chatbotId, error: err instanceof Error ? err.message : String(err) });
    return [];
  }
}

/** Fusion des recherches tour à tour, sans doublon : le meilleur extrait de chaque produit arrive en tête du tri. */
export function interleave(lists: RetrievedChunk[][]): RetrievedChunk[] {
  const seen = new Set<string>();
  const merged: RetrievedChunk[] = [];
  const longest = Math.max(...lists.map((l) => l.length));
  for (let rank = 0; rank < longest; rank++) {
    for (const list of lists) {
      const chunk = list[rank];
      if (!chunk) continue;
      const key = `${chunk.document_id}:${chunk.chunk_index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(chunk);
    }
  }
  return merged;
}

/** Note donnée au modèle avec les extraits : recherche structurée et fiches des références citées. */
export function retrievalNote(retrieval: Pick<Retrieval, 'catalog'> & { referenced?: string[] }): string | null {
  const notes = [
    retrieval.catalog ? catalogNote(retrieval.catalog) : null,
    retrieval.referenced?.length
      ? `Les fiches des références citées par un guide ou une fiche des extraits sont jointes en fin d'extraits (${retrieval.referenced.join(', ')}) : quand tu cites l'une de ces références, donne son prix et son stock d'après sa fiche, et signale une rupture.`
      : null,
  ].filter((n): n is string => n !== null);
  return notes.length > 0 ? notes.join('\n\n') : null;
}

/** Note donnée au modèle avec les extraits : ce que la recherche structurée a trouvé sur tout le corpus. */
export function catalogNote(match: CatalogMatch): string {
  const requested = describeCriteria(match.requested, match.fields);
  if (match.total === 0) {
    return `Recherche dans les fiches du corpus (critères demandés : ${requested}) : aucune fiche ne correspond, même en élargissant tous les critères sauf le plus important. Dis-le clairement ; les extraits ci-dessous viennent seulement d'une recherche par le sens et ne remplissent pas la demande.`;
  }
  const shown = match.cards.length;
  if (match.relaxed.length > 0 && shown === 0) {
    return `Recherche dans les fiches du corpus (critères demandés : ${requested}) : aucune fiche ne remplit tous les critères, et celles qui s'en approchent en retirant ${match.relaxed.join(', ')} ne correspondent pas à la demande. Dis-le clairement, sans proposer d'alternative tirée des extraits ci-dessous, qui viennent seulement d'une recherche par le sens.`;
  }
  const sort = match.applied.sort;
  const sortLabel = sort ? match.fields.find((f) => f.key === sort.field)?.label ?? sort.field : null;
  const order = match.nearest
    ? `de la plus proche à la plus éloignée de « ${match.nearest} »`
    : sort
      ? `par ${sortLabel} ${sort.order === 'asc' ? 'croissant' : 'décroissant'}`
      : 'par pertinence';
  const head = !hasCriteria(match.requested)
    ? `Le catalogue compte ${match.total} fiche${match.total > 1 ? 's' : ''} au total (compte fait sur toutes les fiches du corpus, pas sur les extraits) : c'est ce nombre qu'il faut donner pour un décompte.`
    : match.relaxed.length === 0
      ? `Recherche dans toutes les fiches du corpus (critères : ${requested}) : ${match.total} fiche${match.total > 1 ? 's remplissent' : ' remplit'} ces critères.`
      : `Recherche dans toutes les fiches du corpus (critères demandés : ${requested}) : aucune fiche ne remplit tous les critères. En retirant ${match.relaxed.join(', ')}, ${match.total} fiche${match.total > 1 ? 's s’en approchent' : ' s’en approche'} : présente-les comme des alternatives en disant quel critère n'est pas rempli.`;
  const listing =
    shown === match.total
      ? `${shown === 1 ? 'Elle est donnée' : `Elles sont données, classées ${order},`} en tête des extraits sous forme de fiche${shown > 1 ? 's' : ''} résumée${shown > 1 ? 's' : ''}.`
      : `Les ${shown} premières, classées ${order}, sont données en tête des extraits sous forme de fiches résumées.`;
  const scopeNote = sort
    ? ` Ce classement porte sur toutes les fiches retenues du corpus, pas seulement sur les extraits : la première est bien la première de ce classement parmi les ${match.total}.`
    : match.total > shown
      ? ` Il en existe d'autres : propose de préciser la demande.`
      : '';
  const sortedNotes = sort ? sortNotes(match, sort.field) : '';
  const placeNote = borderNote(match, sort?.field ?? null);
  const secondary = match.fields.filter((f) => f.secondary?.length).flatMap((f) => f.secondary!);
  const secondaryNote = secondary.length
    ? ` Les fiches ${secondary.join(', ')} ne sont pas des produits principaux : ne les compte pas comme tels dans un décompte et ne les propose pas à la place d'un produit, sauf demande explicite.`
    : '';
  // Le décompte des produits principaux est fait ici : laissé au modèle, il oubliait une catégorie d'options.
  const kindField = match.breakdown ? match.fields.find((f) => f.label === match.breakdown!.field) : undefined;
  const secondaryTerms = new Set((kindField?.secondary ?? []).map(normalizeTerm));
  const principal = match.breakdown?.values.filter((v) => !secondaryTerms.has(normalizeTerm(v.value))) ?? [];
  const principalCount = principal.reduce((sum, v) => sum + v.count, 0);
  const principalNote =
    match.breakdown && secondaryTerms.size > 0 && principal.length < match.breakdown.values.length
      ? ` Produits principaux : ${principalCount} sur ${match.total} (sans les ${match.total - principalCount} fiches ${match.breakdown.values
          .filter((v) => secondaryTerms.has(normalizeTerm(v.value)))
          .map((v) => v.value)
          .join(', ')}) ; c'est ce nombre qu'il faut donner pour un décompte de produits.`
      : '';
  const kindNote = match.breakdown
    ? ` Répartition des ${match.total} fiches par ${match.breakdown.field} : ${match.breakdown.values.map((v) => `${v.value} (${v.count})`).join(', ')}.${principalNote}${secondaryNote}`
    : '';
  return `${head} ${listing}${scopeNote}${sortedNotes}${placeNote}${kindNote}${namedNote(match, requested)}`;
}

function namedNote(match: CatalogMatch, requested: string): string {
  if (!match.named?.length) return '';
  const names = match.named.map((c) => documentTitle(c.document_filename)).join(', ');
  return ` Fiche${match.named.length > 1 ? 's' : ''} nommée${match.named.length > 1 ? 's' : ''} dans la demande mais hors des critères retenus (${requested}) : ${names}, donnée${match.named.length > 1 ? 's' : ''} après les autres. Ne dis jamais qu'elle n'existe pas : présente-la en disant quel critère elle ne remplit pas (par exemple le budget), puis rappelle les fiches qui le remplissent.`;
}

/**
 * Fiches rattachées à plusieurs continents quand la demande vise un continent
 * (roadmap V2 P3.15) : Istanbul pour « en Asie ». Rien sinon, pour ne pas
 * alourdir les réponses ordinaires.
 */
function borderNote(match: CatalogMatch, sortKey: string | null): string {
  const asked = match.applied.filters.filter((f) => match.fields.find((x) => x.key === f.field)?.type === 'lieu');
  const border = new Set<number>();
  for (const filter of asked) {
    const continents = filter.values.filter(isContinent).map(resolvePlace);
    if (continents.length === 0) continue;
    match.cards.forEach((card, i) => {
      const value = fieldValue(card.document_filename, card.content, match.fields, filter.field);
      const of = value ? continentsOf(value) : [];
      if (of.length > 1 && of.some((c) => continents.includes(c))) border.add(i);
    });
  }
  if (border.size === 0) return '';
  const names = [...border].map((i) => documentTitle(match.cards[i].document_filename));
  return ` ${names.join(', ')} : lieu rattaché à plusieurs continents. Ne l'écarte pas en silence : cite-la en précisant ce rattachement, puis ${firstInZone(match, border, sortKey)}`;
}

// Les ex aequo sont nommés ici : laissé au modèle, il ne gardait que la première (Rajasthan sans la Jordanie, P3.15).
function firstInZone(match: CatalogMatch, border: Set<number>, sortKey: string | null): string {
  const generic = 'donne aussi la première fiche située sans ambiguïté dans la zone (avec celles à égalité avec elle).';
  const inZone = match.cards.filter((_, i) => !border.has(i));
  if (!sortKey || inZone.length === 0) return generic;
  const valueOf = (c: (typeof inZone)[number]) => {
    const v = fieldValue(c.document_filename, c.content, match.fields, sortKey);
    return v ? leadingNumber(v) : null;
  };
  const first = valueOf(inZone[0]);
  if (first === null) return generic;
  const tied = inZone.filter((c) => valueOf(c) === first).map((c) => documentTitle(c.document_filename));
  return tied.length === 1
    ? `donne aussi la première fiche située sans ambiguïté dans la zone : ${tied[0]}.`
    : `donne aussi les ${tied.length} fiches situées sans ambiguïté dans la zone, à égalité en tête de ce classement : ${tied.join(', ')}. Cite-les toutes.`;
}

/** Ex aequo en tête et unités différentes dans un classement (roadmap V2 P3.15, P3.14). */
function sortNotes(match: CatalogMatch, sortKey: string): string {
  const notes: string[] = [];
  const values = match.cards.map((c) => fieldValue(c.document_filename, c.content, match.fields, sortKey));
  const first = values[0] ? leadingNumber(values[0]) : null;
  const tied = first === null ? 0 : values.filter((v) => v !== null && leadingNumber(v) === first).length;
  if (tied > 1) notes.push(` Les ${tied} premières fiches sont à égalité sur ce classement : cite-les toutes.`);
  const units = new Set(values.filter((v): v is string => v !== null).map(unitText).filter(Boolean));
  if (units.size > 1) {
    notes.push(` Les valeurs comparées ne sont pas dans la même unité (${[...units].slice(0, 4).join(', ')}) : dis-le, le classement ne compare pas des quantités équivalentes.`);
  }
  return notes.join('');
}

function leadingNumber(value: string): number | null {
  const match = value.match(/\d{1,3}(?:[\s  .]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(/[\s  .](?=\d{3})/g, '').replace(',', '.')) : null;
}

/** Unité d'une valeur, sans nombres ni mots de liaison : « 3,10 € HT la barre » → « barre ». */
export function unitText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\d+(?:[.,\s  ]\d+)*/g, ' ')
    .replace(/€|\beur\b|\bht\b|\bttc\b|à partir de|\bpar\b|\bla\b|\ble\b|\bles\b|\bl'|\bun\b|\bune\b|\bpersonne\b|\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
