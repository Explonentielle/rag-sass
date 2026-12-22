import { CHUNKS_INDEX, ensureChunksIndex, getEsClient } from '@/lib/rag/elasticsearch';
import { chunkBody } from '@/lib/rag/chunkContext';
import { extractFacets, type ChunkFacets } from '@/lib/rag/facets';
import type { CatalogField } from '@/lib/catalog/catalogFields';

// Recalcul des critères d'un corpus quand ses champs changent (roadmap V2
// P3.1 bis) : les critères sont relus dans le premier segment de chaque
// document et recopiés sur tous ses segments, directement dans Elasticsearch.
// Ni texte relu, ni vecteur recalculé : rapide et sans coût, y compris pour
// les produits importés (dont l'original n'est pas gardé).

const DOCUMENTS_PAGE = 200;
const CHUNKS_PAGE = 5000;

// Champs de la première version (voyage), remplacés par facet_terms et facet_numbers.
const LEGACY_FIELDS = {
  facet_types: null,
  facet_places: null,
  facet_departures: null,
  facet_board: null,
  facet_price: null,
  facet_days: null,
};

interface Scope {
  organizationId: string;
  chatbotId: string;
}

function scopeFilter({ organizationId, chatbotId }: Scope) {
  return [{ term: { organization_id: organizationId } }, { term: { chatbot_id: chatbotId } }];
}

async function applyFacets(scope: Scope, facetsByDocument: Map<string, ChunkFacets>): Promise<void> {
  const es = getEsClient();
  let searchAfter: (string | number)[] | undefined;
  for (;;) {
    const page = await es.search({
      index: CHUNKS_INDEX,
      size: CHUNKS_PAGE,
      query: { bool: { filter: [...scopeFilter(scope), { terms: { document_id: [...facetsByDocument.keys()] } }] } },
      sort: [{ document_id: 'asc' }, { chunk_index: 'asc' }],
      _source: ['document_id'],
      ...(searchAfter && { search_after: searchAfter }),
    });
    const hits = page.hits.hits;
    if (hits.length === 0) return;
    const operations = hits.flatMap((hit) => {
      const documentId = (hit._source as { document_id: string }).document_id;
      const facets = facetsByDocument.get(documentId) ?? {};
      const doc = { ...LEGACY_FIELDS, facet_indexed: null, facet_terms: [], facet_numbers: [], ...facets };
      return [{ update: { _index: hit._index, _id: hit._id! } }, { doc }];
    });
    const result = await es.bulk({ operations, refresh: false });
    if (result.errors) throw new Error('Mise à jour des critères incomplète dans Elasticsearch.');
    if (hits.length < CHUNKS_PAGE) return;
    searchAfter = hits[hits.length - 1].sort as (string | number)[];
  }
}

/** Recalcule les critères de tous les documents d'un corpus selon ses champs ; renvoie le nombre de documents et de documents à critères. */
export async function refreshCorpusFacets(
  scope: Scope,
  fields: CatalogField[],
  /** Après chaque page de documents : avancement d'un recalcul suivi par le travailleur (migration 0068). */
  onPage?: (documents: number) => Promise<void>
): Promise<{ documents: number; withCriteria: number }> {
  await ensureChunksIndex();
  const es = getEsClient();
  let documents = 0;
  let withCriteria = 0;
  let searchAfter: (string | number)[] | undefined;

  for (;;) {
    const page = await es.search({
      index: CHUNKS_INDEX,
      size: DOCUMENTS_PAGE,
      query: { bool: { filter: [...scopeFilter(scope), { term: { chunk_index: 0 } }] } },
      sort: [{ document_id: 'asc' }],
      _source: ['document_id', 'document_filename', 'content'],
      ...(searchAfter && { search_after: searchAfter }),
    });
    const hits = page.hits.hits;
    if (hits.length === 0) break;

    const facetsByDocument = new Map<string, ChunkFacets>();
    for (const hit of hits) {
      const source = hit._source as { document_id: string; document_filename: string; content: string };
      const facets = extractFacets(source.document_filename, chunkBody(source.content), fields);
      facetsByDocument.set(source.document_id, facets);
      if (facets.facet_indexed) withCriteria++;
    }
    await applyFacets(scope, facetsByDocument);
    documents += hits.length;
    await onPage?.(documents);

    if (hits.length < DOCUMENTS_PAGE) break;
    searchAfter = hits[hits.length - 1].sort as (string | number)[];
  }

  await es.indices.refresh({ index: CHUNKS_INDEX });
  return { documents, withCriteria };
}
