import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, DocumentFormat } from '@/types/database';
import { extractText, extractPageFromUrl, UnsupportedDocumentError, type SupportedFileType } from '@/lib/rag/extract';
import { pageSnapshotName, storeOriginal } from '@/lib/rag/originals';
import { lightenPageHtml } from '@/lib/rag/pageSnapshot';
import { chunkText } from '@/lib/rag/chunking';
import { contextHeader, withContext } from '@/lib/rag/chunkContext';
import { extractFacets } from '@/lib/rag/facets';
import { loadCatalogFields, type CatalogField } from '@/lib/catalog/catalogFields';
import { embedTexts, structureChunksWithAI, extractDocumentFields, extractTasksFromText } from '@/lib/ai/openai';
import {
  ensureChunksIndex,
  getEsClient,
  deleteDocumentChunks,
  CHUNKS_INDEX,
  type ChunkDoc,
} from '@/lib/rag/elasticsearch';
import { hashText } from '@/lib/connectors/sourceRefreshRules';
import { reportError } from '@/lib/reportError';
import { logInfo, logWarn } from '@/lib/logger';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { recordUsageEvent } from '@/lib/billing/usage';
import { AI_INDEXING_ALLOWED_PLANS, PAPERWORK_DIGITIZER_ALLOWED_PLANS } from '@/lib/billing/plans';
import { isValidDueDate, todayInParis } from '@/lib/tasks/taskDates';
import { DEFAULT_REMINDER_MINUTES, TASK_TITLE_MAX } from '@/lib/tasks/taskInput';

const EMBEDDING_BATCH_SIZE = 50;

interface IngestionContext {
  documentId: string;
  chatbotId: string;
  organizationId: string;
  filename: string;
  /** Champs du catalogue déjà lus par l'appelant (import) ; sinon lus sur le corpus. */
  catalogFields?: CatalogField[] | null;
}

interface ResolvedChunks {
  chunks: string[];
  usedAiIndexing: boolean;
  aiIndexingRequested: boolean;
}

/**
 * Shared tail of the ingestion pipeline, common to a file upload and a URL
 * scrape: both resolve down to "here's the raw extracted text, go chunk it
 * (mechanically or via AI), embed it, index it in ES, and update the
 * document's status." Everything specific to *how* the text was obtained
 * lives in `getChunks` (download+extractText for a file, fetch+Readability
 * for a URL) — this function owns the status transitions
 * (pending -> processing -> indexed|error) and all the logging/error
 * handling, so neither caller has to duplicate it.
 */
// Mesure la consommation de toute l'ingestion (transcription, indexation
// assistée, extraction de champs ou de tâches) et l'enregistre en crédits et
// en minutes (docs/roadmap.md item 81), que l'ingestion réussisse ou non :
// les appels au modèle ont été faits dans les deux cas.
async function runIngestion(
  supabase: SupabaseClient<Database>,
  ctx: IngestionContext,
  getChunks: () => Promise<ResolvedChunks>
): Promise<{ status: 'indexed' | 'error'; errorMessage?: string; chunkCount?: number }> {
  return withUsageMeter(async () => {
    const result = await runIngestionUnmetered(supabase, ctx, getChunks);
    const usage = currentUsage();
    if (usage?.audioSeconds) {
      await recordUsageEvent({
        organizationId: ctx.organizationId,
        chatbotId: ctx.chatbotId,
        kind: 'transcription',
        usage: { inputTokens: 0, outputTokens: 0, audioSeconds: usage.audioSeconds, cachedInputTokens: 0, cacheWriteTokens: 0 },
      });
    }
    if (usage && (usage.inputTokens > 0 || usage.outputTokens > 0)) {
      await recordUsageEvent({
        organizationId: ctx.organizationId,
        chatbotId: ctx.chatbotId,
        kind: 'document',
        usage: { ...usage, audioSeconds: 0 },
      });
    }
    return result;
  });
}

async function runIngestionUnmetered(
  supabase: SupabaseClient<Database>,
  ctx: IngestionContext,
  getChunks: () => Promise<ResolvedChunks>
): Promise<{ status: 'indexed' | 'error'; errorMessage?: string; chunkCount?: number }> {
  const { documentId, chatbotId, organizationId, filename } = ctx;
  const logCtx = { documentId, chatbotId, organizationId, filename };

  logInfo('ingest.start', logCtx);

  try {
    await supabase.from('documents').update({ status: 'processing' }).eq('id', documentId);

    const { chunks, usedAiIndexing, aiIndexingRequested } = await getChunks();
    logInfo('ingest.chunked', {
      ...logCtx,
      chunkCount: chunks.length,
      usedAiIndexing,
      aiIndexingRequested,
    });

    if (chunks.length === 0) {
      throw new UnsupportedDocumentError('Aucun contenu exploitable trouvé dans ce document.');
    }

    await ensureChunksIndex();

    const es = getEsClient();
    let indexedCount = 0;
    const header = contextHeader(filename, chunks[0]);
    const contents = chunks.map((chunk) => withContext(header, chunk));
    const facets = extractFacets(filename, chunks[0], ctx.catalogFields !== undefined ? ctx.catalogFields : await loadCatalogFields(supabase, chatbotId));

    for (let i = 0; i < contents.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = contents.slice(i, i + EMBEDDING_BATCH_SIZE);
      const embeddings = await embedTexts(batch);

      const operations = batch.flatMap((content, j) => {
        const doc: ChunkDoc = {
          content,
          embedding: embeddings[j],
          organization_id: organizationId,
          chatbot_id: chatbotId,
          document_id: documentId,
          document_filename: filename,
          chunk_index: i + j,
          ...facets,
        };
        return [{ index: { _index: CHUNKS_INDEX } }, doc];
      });

      await es.bulk({ operations, refresh: false });
      indexedCount += batch.length;
    }

    await es.indices.refresh({ index: CHUNKS_INDEX });

    const { error: statusError } = await supabase
      .from('documents')
      .update({
        status: 'indexed',
        chunk_count: indexedCount,
        indexed_at: new Date().toISOString(),
        error_message: null,
      })
      .eq('id', documentId);
    // Sans cela le document resterait « en cours » à l'écran, sans aucune trace.
    if (statusError) throw new Error(`Statut du document non enregistré : ${statusError.message}`);

    logInfo('ingest.success', { ...logCtx, chunkCount: indexedCount, facetFields: Object.keys(facets).length });
    return { status: 'indexed', chunkCount: indexedCount };
  } catch (err) {
    // This text is stored and shown in the documents list: only our own
    // UnsupportedDocumentError wording (written for the user) passes through,
    // anything else (storage, OpenAI, Elasticsearch...) is replaced by a
    // plain sentence plus a reference, the full error staying in the logs.
    const { message } = reportError('ingest.failed', err, logCtx);

    await supabase
      .from('documents')
      .update({ status: 'error', error_message: message })
      .eq('id', documentId);

    return { status: 'error', errorMessage: message };
  }
}

// AI-assisted indexing never blocks ingestion: a failure (API error,
// unusable output) silently falls back to the mechanical chunker rather
// than failing the whole upload, same as every other best-effort LLM step
// in this app (query rewriting, reranking).
/**
 * Indexation assistée seulement si le palier l'inclut au moment d'indexer : le
 * réglage du corpus peut dater d'un palier supérieur, ou avoir été écrit sans
 * passer par l'application.
 */
async function aiIndexingFor(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  requested: boolean | undefined
): Promise<boolean> {
  if (!requested) return false;
  const { data } = await supabase.from('organizations').select('plan').eq('id', organizationId).maybeSingle();
  return !!data && AI_INDEXING_ALLOWED_PLANS.includes(data.plan);
}

// Extraction de champs seulement si le palier inclut l'analyse au moment d'indexer (palier baissé, type écrit hors de l'application).
async function documentFormatFor(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  requested: DocumentFormat | null | undefined
): Promise<DocumentFormat | null> {
  if (!requested) return null;
  const { data } = await supabase.from('organizations').select('plan').eq('id', organizationId).maybeSingle();
  return data && PAPERWORK_DIGITIZER_ALLOWED_PLANS.includes(data.plan) ? requested : null;
}

async function resolveChunks(text: string, useAiIndexing: boolean | undefined): Promise<ResolvedChunks> {
  const aiChunks = useAiIndexing ? await structureChunksWithAI(text) : null;
  return {
    chunks: aiChunks ?? chunkText(text),
    usedAiIndexing: aiChunks !== null,
    aiIndexingRequested: !!useAiIndexing,
  };
}

// Document field extraction (docs/roadmap.md item 24; item 70 merged the old
// contract analyzer into this same path, format 'contrat') runs alongside
// chunking, not inside runIngestion's own try/catch: a failure here must
// never flip the document's status to 'error' — the chat Q&A works off the
// indexed chunks regardless of whether fields were extracted. Writes
// straight to documents.extracted_fields rather than returning a value,
// since it's run via Promise.all alongside resolveChunks (see
// processDocument below) and has nothing to contribute to that result.
async function analyzeAndStoreDocumentFields(
  supabase: SupabaseClient<Database>,
  documentId: string,
  chatbotId: string,
  format: DocumentFormat,
  text: string
): Promise<void> {
  try {
    const fields = await extractDocumentFields(text, format);
    if (fields) {
      await supabase.from('documents').update({ extracted_fields: fields }).eq('id', documentId);
    }
  } catch (err) {
    logWarn('document_fields_analysis.failed', {
      chatbotId,
      documentId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// Tâches extraites d'un enregistrement audio (docs/roadmap.md item 72), à
// côté de resolveChunks/analyzeAndStoreDocumentFields : même philosophie
// best-effort, une tâche manquée ou un échec d'extraction ne bloque jamais
// l'indexation du document. Écrit directement dans la table `tasks` plutôt
// que de renvoyer une valeur, pour la même raison que
// analyzeAndStoreDocumentFields (lancé via Promise.all, rien à contribuer
// au résultat de resolveChunks).
async function extractAndStoreTasks(
  supabase: SupabaseClient<Database>,
  target: { documentId: string; chatbotId: string; organizationId: string; createdBy: string | null },
  referenceDate: string,
  text: string
): Promise<void> {
  const { documentId, chatbotId } = target;
  try {
    const tasks = await extractTasksFromText(text, referenceDate);
    if (tasks && tasks.length > 0) {
      const { error } = await supabase.from('tasks').insert(
        tasks.map((t) => {
          const dueDate = t.dueDate && isValidDueDate(t.dueDate) ? t.dueDate : null;
          return {
            organization_id: target.organizationId,
            chatbot_id: chatbotId,
            document_id: documentId,
            created_by: target.createdBy,
            title: t.title.trim().slice(0, TASK_TITLE_MAX),
            due_date: dueDate,
            remind_before_minutes: dueDate ? DEFAULT_REMINDER_MINUTES : null,
          };
        })
      );
      if (error) throw new Error(error.message);
    }
  } catch (err) {
    logWarn('task_extraction_storage.failed', {
      chatbotId,
      documentId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export interface ProcessDocumentParams {
  documentId: string;
  chatbotId: string;
  organizationId: string;
  storagePath: string;
  fileType: SupportedFileType;
  filename: string;
  // Premium (docs/roadmap.md item 18) — LLM-cleaned/segmented chunks
  // instead of the mechanical chunker. Caller (app/api/documents/upload/
  // route.ts) resolves this from chatbots.use_ai_indexing; defaults to
  // off so every other call site (scripts/smoke-test.mts) keeps working
  // unchanged.
  useAiIndexing?: boolean;
  // Premium (docs/roadmap.md item 24) — runs extractDocumentFields on the
  // extracted text and stores the result on documents.extracted_fields.
  // Caller resolves this from chatbots.document_format when
  // use_case === 'paperwork_digitizer'; undefined/null skips it.
  documentFormat?: DocumentFormat | null;
  // Premium (docs/roadmap.md item 72): runs extractTasksFromText on the
  // transcript and inserts any found task into the `tasks` table. Caller
  // resolves this from fileType === 'audio' && chatbots.allow_task_creation.
  extractTasks?: boolean;
  // Auteur de l'upload : créateur des tâches extraites, qui recevra leurs rappels.
  createdBy?: string | null;
}

/**
 * Runs the full ingestion pipeline for one uploaded file, updating its
 * status in Postgres at each step: pending -> processing -> indexed|error.
 *
 * Run inline in the upload request for this MVP (no job queue yet); fine
 * for the pilot's document sizes; move to a background worker if uploads
 * start timing out.
 */
export async function processDocument(
  supabase: SupabaseClient<Database>,
  params: ProcessDocumentParams
): Promise<{ status: 'indexed' | 'error'; errorMessage?: string; chunkCount?: number }> {
  const {
    documentId,
    chatbotId,
    organizationId,
    storagePath,
    fileType,
    filename,
    useAiIndexing,
    documentFormat,
    extractTasks,
    createdBy,
  } = params;

  return runIngestion(supabase, { documentId, chatbotId, organizationId, filename }, async () => {
    const { data: fileBlob, error: downloadError } = await supabase.storage
      .from('documents')
      .download(storagePath);
    if (downloadError || !fileBlob) {
      throw new Error(`Téléchargement du fichier échoué: ${downloadError?.message}`);
    }
    const buffer = Buffer.from(await fileBlob.arrayBuffer());
    const text = await extractText(buffer, fileType, filename);

    // Run together: by the time the document's status flips to 'indexed'
    // below, extracted_fields/tasks (if requested) have already been
    // attempted: the poller (components/ContractStatusPoller.tsx) refreshes
    // once on 'indexed' and expects the result to be ready.
    const [resolved] = await Promise.all([
      aiIndexingFor(supabase, organizationId, useAiIndexing).then((ai) => resolveChunks(text, ai)),
      documentFormatFor(supabase, organizationId, documentFormat).then((format) =>
        format ? analyzeAndStoreDocumentFields(supabase, documentId, chatbotId, format, text) : undefined
      ),
      extractTasks
        ? extractAndStoreTasks(
            supabase,
            { documentId, chatbotId, organizationId, createdBy: createdBy ?? null },
            todayInParis(),
            text
          )
        : Promise.resolve(),
    ]);
    return resolved;
  });
}

export interface ProcessUrlDocumentParams {
  documentId: string;
  chatbotId: string;
  organizationId: string;
  url: string;
  // Same premium flag as ProcessDocumentParams — see its comment.
  useAiIndexing?: boolean;
}

/**
 * Runs the full ingestion pipeline for one URL (docs/roadmap.md item 18,
 * point 5): fetches it, extracts its main content (lib/rag/extract.ts's
 * extractPageFromUrl, Readability-based; the HTML read is kept as the page original, item 100), then shares the exact same
 * chunk/embed/index tail as processDocument. The URL itself is stored as
 * the document's filename (see app/api/documents/upload-url/route.ts) —
 * also what ends up as the cited source in chat answers, which is more
 * useful here than a scraped page title.
 */
export async function processUrlDocument(
  supabase: SupabaseClient<Database>,
  params: ProcessUrlDocumentParams
): Promise<{ status: 'indexed' | 'error'; errorMessage?: string; chunkCount?: number }> {
  const { documentId, chatbotId, organizationId, url, useAiIndexing } = params;

  const captured: { hash: string | null; html: string | null } = { hash: null, html: null };
  const result = await runIngestion(supabase, { documentId, chatbotId, organizationId, filename: url }, async () => {
    const page = await extractPageFromUrl(url);
    captured.hash = hashText(page.text);
    captured.html = page.html;
    return resolveChunks(page.text, await aiIndexingFor(supabase, organizationId, useAiIndexing));
  });

  // Remembered so the automatic refresh (docs/roadmap.md item 61) can tell
  // later that the page hasn't changed instead of re-embedding it.
  if (result.status === 'indexed' && captured.hash) {
    await supabase
      .from('documents')
      .update({ content_hash: captured.hash, last_checked_at: new Date().toISOString() })
      .eq('id', documentId);
  }
  // La page telle qu'elle a été lue, à rouvrir depuis le dashboard (item 100).
  if (result.status === 'indexed' && captured.html) {
    await storeOriginal(supabase, {
      organizationId,
      chatbotId,
      documentId,
      filename: pageSnapshotName(url),
      body: lightenPageHtml(captured.html),
      contentType: 'text/html; charset=utf-8',
    });
  }
  return result;
}

export interface ReindexFromTextParams {
  documentId: string;
  chatbotId: string;
  organizationId: string;
  filename: string;
  text: string;
  useAiIndexing?: boolean;
  catalogFields?: CatalogField[] | null;
}

/**
 * Replaces a document's indexed chunks with a fresh indexing of `text`
 * (docs/roadmap.md item 61, automatic refresh of web pages). The caller has
 * already fetched and extracted the new content, so a failing fetch never
 * reaches this point and never costs the document its existing chunks; the
 * old chunks are removed only right before the new ones are written.
 */
export async function reindexDocumentFromText(
  supabase: SupabaseClient<Database>,
  params: ReindexFromTextParams
): Promise<{ status: 'indexed' | 'error'; errorMessage?: string; chunkCount?: number }> {
  const { documentId, chatbotId, organizationId, filename, text, useAiIndexing, catalogFields } = params;
  await deleteDocumentChunks(documentId);
  return runIngestion(supabase, { documentId, chatbotId, organizationId, filename, catalogFields }, () =>
    aiIndexingFor(supabase, organizationId, useAiIndexing).then((ai) => resolveChunks(text, ai))
  );
}
