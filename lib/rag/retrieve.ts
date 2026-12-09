import { embedText, rerankChunks, rewriteQuery, type ChatTurn, type RewrittenQuery } from '@/lib/ai/openai';
import { facetSearch, hybridSearch, type RetrievedChunk } from '@/lib/rag/elasticsearch';
import { documentCard } from '@/lib/rag/chunkContext';
import {
  criteriaClauses,
  describeCriteria,
  hybridCriteriaFilter,
  relaxations,
  type CatalogSort,
  type QueryCriteria,
} from '@/lib/rag/facets';
import { logWarn } from '@/lib/logger';

// Recherche des extraits d'une question (roadmap V2 P3.1), commune
// au chat, au widget, à l'essai `ask_corpus` et à `search_corpus` :
// reformulation (avec les critères de la demande), recherche structurée sur
// les fiches qui ont des critères, recherche hybride filtrée sur ces mêmes
// critères, puis tri par pertinence.

const CATALOG_CARDS = 8;
const MAX_CHUNKS_PER_DOCUMENT = 2;

export interface CatalogMatch {
  requested: QueryCriteria;
  applied: QueryCriteria;
  relaxed: string[];
  total: number;
  cards: RetrievedChunk[];
}

export interface Retrieval {
  rewritten: RewrittenQuery;
  /** Résultat brut de la recherche hybride, avant le tri par pertinence. */
  candidates: RetrievedChunk[];
  /** Extraits donnés au modèle : fiches résumées d'abord, puis extraits gardés. */
  chunks: RetrievedChunk[];
  catalog: CatalogMatch | null;
}

interface Scope {
  organizationId: string;
  chatbotId: string;
}

async function matchCatalog(scope: Scope, requested: QueryCriteria, keywordQuery: string): Promise<CatalogMatch | null> {
  const steps = relaxations(requested);
  for (const step of steps) {
    const { total, hits } = await facetSearch({
      ...scope,
      clauses: criteriaClauses(step.criteria),
      queryText: keywordQuery,
      sort: step.criteria.sort,
      size: CATALOG_CARDS,
    });
    if (total > 0) {
      return {
        requested,
        applied: step.criteria,
        relaxed: step.relaxed,
        total,
        cards: hits.map((h) => ({ ...h, content: documentCard(h.document_filename, h.content) })),
      };
    }
    // Corpus sans aucune fiche à critères : inutile d'élargir.
    if (step.relaxed.length === 0) {
      const any = await facetSearch({ ...scope, clauses: [], queryText: '', sort: 'pertinence', size: 0 });
      if (any.total === 0) return null;
    }
  }
  return { requested, applied: requested, relaxed: steps[steps.length - 1].relaxed, total: 0, cards: [] };
}

export async function retrieveForQuestion(params: {
  organizationId: string;
  chatbotId: string;
  question: string;
  history?: ChatTurn[];
  onSearching?: (keywordQuery: string) => void;
}): Promise<Retrieval> {
  const { organizationId, chatbotId, question, history = [], onSearching } = params;
  const scope = { organizationId, chatbotId };

  const rewritten = await rewriteQuery(question, history);
  onSearching?.(rewritten.keywordQuery);

  const [queryEmbedding, catalog] = await Promise.all([
    embedText(rewritten.semanticQuery),
    rewritten.criteria
      ? matchCatalog(scope, rewritten.criteria, rewritten.keywordQuery).catch((err) => {
          logWarn('retrieve.catalog_failed', { chatbotId, error: err instanceof Error ? err.message : String(err) });
          return null;
        })
      : Promise.resolve(null),
  ]);

  // Sans aucune fiche qui s'approche de la demande, la recherche reste libre :
  // un lieu mal reconnu ne doit pas vider les extraits.
  const criteriaFilter = catalog && catalog.total > 0 ? hybridCriteriaFilter(catalog.applied) : null;
  const candidates = await hybridSearch({
    ...scope,
    queryText: rewritten.keywordQuery,
    queryEmbedding,
    criteriaFilter,
    maxPerDocument: MAX_CHUNKS_PER_DOCUMENT,
  });
  const reranked = await rerankChunks(question, candidates);

  const cards = catalog?.cards ?? [];
  const carded = new Set(cards.map((c) => c.document_id));
  const chunks = [...cards, ...reranked.filter((c) => !(c.chunk_index === 0 && carded.has(c.document_id)))];

  return { rewritten, candidates, chunks, catalog };
}

const SORT_LABELS: Record<CatalogSort, string> = {
  pertinence: 'par pertinence',
  prix_croissant: 'par prix croissant',
  prix_decroissant: 'par prix décroissant',
  duree_croissante: 'par durée croissante',
  duree_decroissante: 'par durée décroissante',
};

/** Note donnée au modèle avec les extraits : ce que la recherche structurée a trouvé sur tout le corpus. */
export function catalogNote(match: CatalogMatch): string {
  const requested = describeCriteria(match.requested);
  if (match.total === 0) {
    return `Recherche dans les fiches du corpus (critères demandés : ${requested}) : aucune fiche ne correspond, même en élargissant tous les critères sauf la destination. Dis-le clairement ; les extraits ci-dessous viennent seulement d'une recherche par le sens et ne remplissent pas la demande.`;
  }
  const shown = match.cards.length;
  const order = SORT_LABELS[match.applied.sort];
  const head =
    match.relaxed.length === 0
      ? `Recherche dans toutes les fiches du corpus (critères : ${requested}) : ${match.total} fiche${match.total > 1 ? 's remplissent' : ' remplit'} ces critères.`
      : `Recherche dans toutes les fiches du corpus (critères demandés : ${requested}) : aucune fiche ne remplit tous les critères. En retirant ${match.relaxed.join(', ')}, ${match.total} fiche${match.total > 1 ? 's s’en approchent' : ' s’en approche'} : présente-les comme des alternatives en disant quel critère n'est pas rempli.`;
  const listing =
    shown === match.total
      ? `${shown === 1 ? 'Elle est donnée' : `Elles sont données, classées ${order},`} en tête des extraits sous forme de fiche${shown > 1 ? 's' : ''} résumée${shown > 1 ? 's' : ''}.`
      : `Les ${shown} premières, classées ${order}, sont données en tête des extraits sous forme de fiches résumées.`;
  const scopeNote =
    match.applied.sort !== 'pertinence'
      ? ` Ce classement porte sur toutes les fiches retenues du corpus, pas seulement sur les extraits : la première est bien la première de ce classement parmi les ${match.total}.`
      : match.total > shown
        ? ` Il en existe d'autres : propose de préciser la demande.`
        : '';
  return `${head} ${listing}${scopeNote}`;
}
