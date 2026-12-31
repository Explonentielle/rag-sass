import { Client } from '@elastic/elasticsearch';
import { FACET_MAPPING_PROPERTIES, type ChunkFacets } from '@/lib/rag/facets';

const EMBEDDING_DIMS = 1536;

// CHUNKS_INDEX is an ALIAS, not a raw index name — every query/index/delete
// call in this file targets it exactly like a plain index name (ES treats
// the two interchangeably for search/index/delete), but an alias can be
// repointed to a new physical index later without touching a single line
// of app code. That's what a mapping/analyzer change needs: ES never lets
// you alter the analyzer of an already-mapped field on a live index — the
// only way is to create a new index with the new mapping and reindex into
// it (see docs/roadmap.md item 39 and scripts/migrate-french-analyzer.mts,
// the one-time script that did this the first time, going from a plain
// `documents_chunks` index to this alias scheme).
export const CHUNKS_INDEX = process.env.ELASTICSEARCH_INDEX || 'documents_chunks';

/** Physical index name behind the CHUNKS_INDEX alias, versioned so a future
 * mapping change has somewhere new to reindex into. */
export function chunksPhysicalIndexName(version: number): string {
  return `${CHUNKS_INDEX}-${String(version).padStart(6, '0')}`;
}

// French analysis for the `content` field (docs/roadmap.md item 39): the
// default "standard" analyzer does plain tokenizing + lowercasing only —
// no stemming, so "vacances" and "vacance" are unrelated tokens to BM25,
// even though they mean the same thing. Recipe is ES's own documented
// French analyzer, just declared explicitly (rather than the opaque
// built-in `"french"` analyzer name) so the behavior is visible here
// instead of hidden behind a magic string:
// - french_elision: folds "d'hiver" -> "hiver", "l'école" -> "école", etc.
// - french_stop: removes common French stopwords ("le", "de", "et"...).
// - french_stemmer (light_french): folds singular/plural and common
//   inflections ("vacances"/"vacance" both stem to the same token) — the
//   "light" variant is less aggressive than the full Snowball stemmer,
//   which over-stems and merges unrelated words together.
const CHUNKS_ANALYSIS_SETTINGS = {
  analysis: {
    filter: {
      french_elision: {
        type: 'elision' as const,
        articles_case: true,
        articles: ['l', 'm', 't', 'qu', 'n', 's', 'j', 'd', 'c', 'jusqu', 'quoiqu', 'lorsqu', 'puisqu'],
      },
      french_stop: { type: 'stop' as const, stopwords: '_french_' as const },
      french_stemmer: { type: 'stemmer' as const, language: 'light_french' },
    },
    analyzer: {
      french_content: {
        type: 'custom' as const,
        tokenizer: 'standard',
        filter: ['french_elision', 'lowercase', 'french_stop', 'french_stemmer'],
      },
    },
  },
};

export const CHUNKS_MAPPING_PROPERTIES = {
  content: { type: 'text' as const, analyzer: 'french_content' },
  embedding: {
    type: 'dense_vector' as const,
    dims: EMBEDDING_DIMS,
    index: true,
    similarity: 'cosine' as const,
  },
  organization_id: { type: 'keyword' as const },
  chatbot_id: { type: 'keyword' as const },
  document_id: { type: 'keyword' as const },
  document_filename: { type: 'keyword' as const },
  chunk_index: { type: 'integer' as const },
  ...FACET_MAPPING_PROPERTIES,
};

let client: Client | null = null;

/**
 * Elasticsearch client, configured entirely from env vars so the same code
 * works against the local docker-compose node (no auth) and a hosted
 * cluster (username/password or API key) without code changes.
 */
export function getEsClient(): Client {
  if (client) return client;

  const node = process.env.ELASTICSEARCH_URL || 'http://localhost:9200';
  const apiKey = process.env.ELASTICSEARCH_API_KEY;
  const username = process.env.ELASTICSEARCH_USERNAME;
  const password = process.env.ELASTICSEARCH_PASSWORD;

  client = new Client({
    node,
    ...(apiKey
      ? { auth: { apiKey } }
      : username && password
        ? { auth: { username, password } }
        : {}),
  });

  return client;
}

export interface ChunkDoc extends ChunkFacets {
  content: string;
  embedding: number[];
  organization_id: string;
  chatbot_id: string;
  document_id: string;
  document_filename: string;
  chunk_index: number;
}

/**
 * Creates the CHUNKS_INDEX alias (pointing at a fresh physical index) if it
 * doesn't exist yet. Safe to call on every server start: a no-op once the
 * alias is present. Only handles a from-scratch environment — migrating an
 * already-existing plain index (no alias) to this scheme is a one-time,
 * manual step, see scripts/migrate-french-analyzer.mts.
 */
export async function ensureChunksIndex(): Promise<void> {
  const es = getEsClient();
  const aliasExists = await es.indices.existsAlias({ name: CHUNKS_INDEX });
  if (aliasExists) {
    await ensureFacetMapping();
    return;
  }

  await es.indices.create({
    index: chunksPhysicalIndexName(1),
    settings: CHUNKS_ANALYSIS_SETTINGS,
    mappings: { properties: CHUNKS_MAPPING_PROPERTIES },
    aliases: { [CHUNKS_INDEX]: {} },
  });
}

let facetMappingReady = false;

// Champs des critères structurés (roadmap V2 P3.1) ajoutés à un index
// déjà en place : Elasticsearch accepte de nouveaux champs sans réindexer.
async function ensureFacetMapping(): Promise<void> {
  if (facetMappingReady) return;
  await getEsClient().indices.putMapping({ index: CHUNKS_INDEX, properties: FACET_MAPPING_PROPERTIES });
  facetMappingReady = true;
}

const DOCUMENT_CHUNKS_MAX = 500; // generous ceiling for a single document's chunk count, not a real-world limit

/** A document's chunks exactly as indexed, in order — for inspecting what
 * was actually produced by ingestion (docs/roadmap.md item 45), especially
 * useful with AI-assisted indexing (item 18) where the output isn't
 * deterministic and worth double-checking. */
export async function getDocumentChunks(
  documentId: string
): Promise<{ content: string; chunkIndex: number }[]> {
  const es = getEsClient();
  const result = await es.search({
    index: CHUNKS_INDEX,
    query: { term: { document_id: documentId } },
    size: DOCUMENT_CHUNKS_MAX,
    sort: [{ chunk_index: 'asc' }],
    _source: ['content', 'chunk_index'],
  });

  return result.hits.hits.map((hit) => {
    const source = hit._source as { content: string; chunk_index: number };
    return { content: source.content, chunkIndex: source.chunk_index };
  });
}

const DELETE_ATTEMPTS = 3;

// Un segment réécrit pendant la suppression (réindexation simultanée) ne fait plus échouer tout l'appel : les autres
// partent, puis on repasse sur les restants.
async function deleteChunksWhere(term: Record<string, string>): Promise<void> {
  const es = getEsClient();
  let conflicts = 0;
  for (let attempt = 0; attempt < DELETE_ATTEMPTS; attempt++) {
    const result = await es.deleteByQuery({ index: CHUNKS_INDEX, query: { term }, refresh: true, conflicts: 'proceed' });
    conflicts = result?.version_conflicts ?? 0;
    if (conflicts === 0) return;
  }
  throw new Error(`Suppression incomplète dans l'index : ${conflicts} segments en conflit.`);
}

/** Deletes all chunks belonging to a document (used on re-upload or delete). */
export async function deleteDocumentChunks(documentId: string): Promise<void> {
  await deleteChunksWhere({ document_id: documentId });
}

/** Deletes every chunk belonging to one chatbot in one query — used when
 * deleting a chatbot, instead of looping `deleteDocumentChunks` per
 * document. */
export async function deleteChatbotChunks(chatbotId: string): Promise<void> {
  await deleteChunksWhere({ chatbot_id: chatbotId });
}

/** Deletes every chunk belonging to an organization in one query — used
 * when deleting an org, instead of looping `deleteDocumentChunks` per
 * document. */
export async function deleteOrganizationChunks(organizationId: string): Promise<void> {
  await deleteChunksWhere({ organization_id: organizationId });
}

/** Corpus qui ont des segments dans l'index (nettoyage des segments orphelins, lib/maintenance/orphanSweep.ts). */
export async function listIndexedChatbotIds(max = 10_000): Promise<string[]> {
  const es = getEsClient();
  const result = await es.search({
    index: CHUNKS_INDEX,
    size: 0,
    aggs: { chatbots: { terms: { field: 'chatbot_id', size: max } } },
  });
  const buckets = (result.aggregations?.chatbots as { buckets?: { key: string }[] } | undefined)?.buckets ?? [];
  return buckets.map((b) => String(b.key));
}

export interface RetrievedChunk {
  content: string;
  document_id: string;
  document_filename: string;
  chunk_index: number;
  score: number;
  /** Fiche d'un catalogue (document à critères), par opposition à un guide ou une page libre. */
  card?: boolean;
  /** Guide donné sans avoir été trié : listé en source seulement si la réponse le cite. */
  unsorted?: boolean;
}

const RRF_RANK_CONSTANT = 60;

// Retrieval sizing: instead of always returning a fixed number of chunks
// (previously a hard-coded topK: 5), we fetch a generous candidate pool,
// fuse it via RRF, then keep however many chunks stay competitive with the
// best match — a narrow question with one clearly-best chunk returns few
// results, a broad question with several similarly-strong matches returns
// more, up to MAX_CHUNKS. See docs/roadmap.md item 1.
const CANDIDATE_POOL_SIZE = 15; // also doubles as the hard cap on returned chunks
const MIN_SCORE_RATIO = 0.6; // keep chunks scoring >= 60% of the top chunk's fused score

/**
 * Hybrid retrieval: full-text (BM25) on `content` fused with kNN on
 * `embedding`, filtered to one chatbot's organization scope. Always filter
 * by both organization_id and chatbot_id: this is the multi-tenant
 * boundary.
 *
 * Fusion is Reciprocal Rank Fusion computed in application code (two
 * separate searches, combined by rank) rather than Elasticsearch's native
 * `retriever.rrf`, which requires a Platinum license and isn't something we
 * want to depend on for a self-hosted Basic-license cluster. Same formula
 * ES uses natively: score(doc) = sum over retrievers of 1 / (k + rank),
 * with k = 60 (ES's own default).
 */
export async function hybridSearch(params: {
  organizationId: string;
  chatbotId: string;
  queryText: string;
  queryEmbedding: number[];
  maxChunks?: number;
  minScoreRatio?: number;
  /** Filtre de critères en plus du périmètre (lib/rag/facets.ts, hybridCriteriaFilter). */
  criteriaFilter?: Record<string, unknown> | null;
  /** Segments gardés au plus par document, pour voir plus de documents différents. */
  maxPerDocument?: number;
}): Promise<RetrievedChunk[]> {
  const {
    organizationId,
    chatbotId,
    queryText,
    queryEmbedding,
    maxChunks = CANDIDATE_POOL_SIZE,
    minScoreRatio = MIN_SCORE_RATIO,
    criteriaFilter,
    maxPerDocument,
  } = params;
  const es = getEsClient();

  const filter: Record<string, unknown>[] = [
    { term: { organization_id: organizationId } },
    { term: { chatbot_id: chatbotId } },
    ...(criteriaFilter ? [criteriaFilter] : []),
  ];

  const rankWindowSize = Math.max(CANDIDATE_POOL_SIZE, maxChunks);

  const [textResult, knnResult] = await Promise.all([
    es.search({
      index: CHUNKS_INDEX,
      size: rankWindowSize,
      query: {
        bool: {
          must: [{ match: { content: queryText } }],
          filter,
        },
      },
      _source: ['content', 'document_id', 'document_filename', 'chunk_index', 'facet_indexed'],
    }),
    es.search({
      index: CHUNKS_INDEX,
      size: rankWindowSize,
      knn: {
        field: 'embedding',
        query_vector: queryEmbedding,
        k: rankWindowSize,
        num_candidates: Math.max(50, rankWindowSize * 5),
        filter,
      },
      _source: ['content', 'document_id', 'document_filename', 'chunk_index', 'facet_indexed'],
    }),
  ]);

  const fused = new Map<string, { source: any; score: number }>();

  const addRankedHits = (hits: any[]) => {
    hits.forEach((hit, i) => {
      const rank = i + 1;
      const contribution = 1 / (RRF_RANK_CONSTANT + rank);
      const existing = fused.get(hit._id);
      if (existing) {
        existing.score += contribution;
      } else {
        fused.set(hit._id, { source: hit._source, score: contribution });
      }
    });
  };

  addRankedHits(textResult.hits.hits);
  addRankedHits(knnResult.hits.hits);

  const ranked = Array.from(fused.values()).sort((a, b) => b.score - a.score);
  const topScore = ranked[0]?.score ?? 0;
  const scoreFloor = topScore * minScoreRatio;
  const perDocument = new Map<string, number>();

  return ranked
    .filter((r) => r.score >= scoreFloor)
    .filter((r) => {
      if (!maxPerDocument) return true;
      const seen = perDocument.get(r.source.document_id) ?? 0;
      perDocument.set(r.source.document_id, seen + 1);
      return seen < maxPerDocument;
    })
    .slice(0, maxChunks)
    .map(({ source, score }) => ({
      content: source.content,
      document_id: source.document_id,
      document_filename: source.document_filename,
      chunk_index: source.chunk_index,
      score,
      ...(source.facet_indexed === true && { card: true }),
    }));
}

/**
 * Recherche structurée sur les documents qui ont des critères (roadmap V2
 * P3.1 bis) : un résultat par document (son premier segment, celui de
 * l'en-tête), filtré sur tout le corpus, trié sur un champ numérique si demandé,
 * sinon par pertinence des mots-clés, avec le nombre exact de documents qui
 * remplissent les critères.
 */
export async function facetSearch(params: {
  organizationId: string;
  chatbotId: string;
  clauses: Record<string, unknown>[];
  queryText: string;
  /** Tri sur un champ numérique du corpus (clé de facet_numbers), sinon pertinence des mots-clés. */
  sort: { field: string; order: 'asc' | 'desc' } | null;
  size: number;
  /** Champ liste dont on veut la répartition des fiches retenues (roadmap V2 P3.13). */
  breakdown?: string | null;
}): Promise<{ total: number; hits: RetrievedChunk[]; breakdown?: { value: string; count: number }[] }> {
  const { organizationId, chatbotId, clauses, queryText, sort, size, breakdown } = params;
  const result = await getEsClient().search({
    index: CHUNKS_INDEX,
    size,
    track_total_hits: true,
    query: {
      bool: {
        filter: [
          { term: { organization_id: organizationId } },
          { term: { chatbot_id: chatbotId } },
          { term: { chunk_index: 0 } },
          { term: { facet_indexed: true } },
          ...clauses,
        ],
        ...(queryText.trim() && { should: [{ match: { content: queryText } }] }),
      },
    },
    ...(sort && {
      sort: [
        {
          'facet_numbers.value': {
            order: sort.order,
            mode: sort.order === 'asc' ? ('min' as const) : ('max' as const),
            missing: '_last',
            nested: { path: 'facet_numbers', filter: { term: { 'facet_numbers.key': sort.field } } },
          },
        },
        '_score',
      ],
    }),
    ...(breakdown && {
      aggs: {
        breakdown: {
          nested: { path: 'facet_terms' },
          aggs: {
            field: {
              filter: { term: { 'facet_terms.key': breakdown } },
              aggs: { values: { terms: { field: 'facet_terms.value', size: 12 } } },
            },
          },
        },
      },
    }),
    _source: ['content', 'document_id', 'document_filename', 'chunk_index'],
  });

  const buckets = (
    result.aggregations as { breakdown?: { field?: { values?: { buckets?: { key: string; doc_count: number }[] } } } } | undefined
  )?.breakdown?.field?.values?.buckets;
  const total = typeof result.hits.total === 'number' ? result.hits.total : (result.hits.total?.value ?? 0);
  const hits = result.hits.hits.map((hit) => {
    const source = hit._source as { content: string; document_id: string; document_filename: string; chunk_index: number };
    return { ...source, score: hit._score ?? 0, card: true };
  });
  return { total, hits, ...(buckets && { breakdown: buckets.map((b) => ({ value: String(b.key), count: b.doc_count })) }) };
}

/**
 * Fiches des références citées par un extrait (roadmap V2 P3.7) : un guide
 * cite NB-OSS-R48 sans prix ni stock, la fiche du produit les donne. Premier
 * segment des documents à critères qui contiennent l'une des références.
 */
export async function referenceSearch(params: {
  organizationId: string;
  chatbotId: string;
  references: string[];
  size: number;
}): Promise<RetrievedChunk[]> {
  const { organizationId, chatbotId, references, size } = params;
  if (references.length === 0) return [];
  const result = await getEsClient().search({
    index: CHUNKS_INDEX,
    size,
    query: {
      bool: {
        filter: [
          { term: { organization_id: organizationId } },
          { term: { chatbot_id: chatbotId } },
          { term: { chunk_index: 0 } },
          { term: { facet_indexed: true } },
        ],
        should: references.map((ref) => ({ match_phrase: { content: ref } })),
        minimum_should_match: 1,
      },
    },
    _source: ['content', 'document_id', 'document_filename', 'chunk_index'],
  });
  return result.hits.hits.map((hit) => {
    const source = hit._source as { content: string; document_id: string; document_filename: string; chunk_index: number };
    return { ...source, score: hit._score ?? 0, card: true };
  });
}
