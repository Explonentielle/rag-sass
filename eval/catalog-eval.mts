// Évaluation du moteur de catalogue (roadmap V2 P3.5) : rejoue d'une commande
// les questions de eval/catalog/questions.json, dont les bonnes réponses ont
// été vérifiées dans les catalogues fictifs de test-data/, à travers le vrai
// pipeline (critères de la question, recherche structurée, recherche hybride,
// tri, réponse). Sert à vérifier qu'un changement de la recherche n'en casse
// pas une autre.
//
// Comme eval/rag-eval.mts : utilise l'Elasticsearch et l'OpenAI de .env, sous
// une organisation et des corpus fictifs dédiés (jamais un vrai corpus), et
// efface ses segments à la fin. Les champs du catalogue sont ceux que
// l'import proposerait (lib/catalog/detectFields.ts).
//
// Usage : npx tsx eval/catalog-eval.mts [voyage|materiaux] [--question <id>]
// Coût : une vingtaine de questions, de l'ordre de quelques crédits.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const envFile = existsSync('.env') ? '.env' : '.env.local';
for (const line of readFileSync(envFile, 'utf-8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match) process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
}

const { parseCatalog, catalogProducts, detectColumns, detectCatalogFormat } = await import('../lib/catalog/parseCatalog');
const { detectCatalogFields } = await import('../lib/catalog/detectFields');
const { markdownToPlainText } = await import('../lib/documents/markdownBlocks');
const { chunkText } = await import('../lib/rag/chunking');
const { contextHeader, withContext } = await import('../lib/rag/chunkContext');
const { extractFacets } = await import('../lib/rag/facets');
const { embedTexts, streamAnswer } = await import('../lib/ai/openai');
const { ensureChunksIndex, getEsClient, CHUNKS_INDEX } = await import('../lib/rag/elasticsearch');
const { retrieveForQuestion, catalogNote } = await import('../lib/rag/retrieve');
const { buildSystemPrompt, buildUserMessage, getPromptTemplate } = await import('../lib/ai/prompts');
const { withUsageMeter, currentUsage } = await import('../lib/ai/usageMeter');
const { creditsForTokens } = await import('../lib/billing/credits');
type CatalogField = import('../types/database').CatalogField;
type ChatTurn = import('../lib/ai/openai').ChatTurn;

interface Dataset {
  files: string[];
  guides: string[];
  template: string;
}

interface Question {
  id: string;
  dataset: string;
  question: string;
  history?: ChatTurn[];
  /** Tous ces textes doivent figurer dans la réponse. */
  all?: string[];
  /** Pour chaque groupe, au moins un de ses textes. */
  any?: string[][];
  /** Aucun de ces textes. */
  none?: string[];
  /** Titre attendu en tête des fiches résumées (tri sur tout le catalogue). */
  first_card?: string;
  /** Défaut connu de la roadmap V2 que la question surveille. */
  known_issue?: string;
  notes?: string;
}

const ORG_ID = 'eval-org';
const corpusId = (dataset: string) => `eval-catalog-${dataset}`;

const spec = JSON.parse(readFileSync('eval/catalog/questions.json', 'utf-8')) as {
  datasets: Record<string, Dataset>;
  questions: Question[];
};
const args = process.argv.slice(2);
const onlyQuestion = args.includes('--question') ? args[args.indexOf('--question') + 1] : null;
const onlyDataset = args.find((a) => !a.startsWith('--') && a !== onlyQuestion && spec.datasets[a]) ?? null;
const questions = spec.questions.filter(
  (q) => (!onlyDataset || q.dataset === onlyDataset) && (!onlyQuestion || q.id === onlyQuestion)
);
const datasets = [...new Set(questions.map((q) => q.dataset))];
if (questions.length === 0) {
  console.error('Aucune question à poser (jeu ou identifiant inconnu).');
  process.exit(1);
}

/** Forme comparable : minuscules, sans accents, espaces insécables et répétés réduits. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[  ]/g, ' ')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ');
}

interface IndexedDataset {
  fields: CatalogField[];
  documents: number;
}

async function indexDataset(name: string, dataset: Dataset): Promise<IndexedDataset> {
  const rows = dataset.files.flatMap((f) => parseCatalog(readFileSync(f), detectCatalogFormat(f)!));
  const fields = detectCatalogFields(rows, detectColumns(rows));
  const docs = [
    ...dataset.files.flatMap((f) => catalogProducts(parseCatalog(readFileSync(f), detectCatalogFormat(f)!)).products),
    ...dataset.guides.map((g) => ({ filename: path.basename(g), markdown: readFileSync(g, 'utf-8') })),
  ];

  const es = getEsClient();
  for (const [d, doc] of docs.entries()) {
    const chunks = chunkText(markdownToPlainText(doc.markdown, { keepHeadings: true }));
    const header = contextHeader(doc.filename, chunks[0]);
    const contents = chunks.map((c) => withContext(header, c));
    const facets = extractFacets(doc.filename, chunks[0], fields);
    const embeddings = await embedTexts(contents);
    const operations = contents.flatMap((content, i) => [
      { index: { _index: CHUNKS_INDEX } },
      {
        content,
        embedding: embeddings[i],
        organization_id: ORG_ID,
        chatbot_id: corpusId(name),
        document_id: `${name}-${d}`,
        document_filename: doc.filename,
        chunk_index: i,
        ...facets,
      },
    ]);
    await es.bulk({ operations, refresh: false });
  }
  await es.indices.refresh({ index: CHUNKS_INDEX });
  return { fields, documents: docs.length };
}

async function cleanUp() {
  await getEsClient().deleteByQuery({ index: CHUNKS_INDEX, query: { term: { organization_id: ORG_ID } }, refresh: true });
}

interface Result {
  id: string;
  ok: boolean;
  failures: string[];
  knownIssue?: string;
  credits: number;
  ms: number;
  catalog: string;
  answer: string;
}

async function ask(q: Question, dataset: Dataset, fields: CatalogField[]): Promise<Result> {
  const started = Date.now();
  return withUsageMeter(async () => {
    // Faux client : la recherche ne lit en base que les champs du catalogue du corpus.
    const client = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { catalog_fields: fields }, error: null }) }) }) }),
    } as never;
    const retrieval = await retrieveForQuestion({
      client,
      organizationId: ORG_ID,
      chatbotId: corpusId(q.dataset),
      question: q.question,
      history: q.history ?? [],
    });
    const systemPrompt = buildSystemPrompt({
      systemPromptTemplate: getPromptTemplate(dataset.template)!.template,
      useDocuments: true,
      publicScope: true,
    });
    const gen = streamAnswer({
      systemPrompt,
      history: q.history ?? [],
      question: buildUserMessage({
        question: q.question,
        contextChunks: retrieval.chunks,
        useDocuments: true,
        catalogNote: retrieval.catalog ? catalogNote(retrieval.catalog) : null,
      }),
      cacheKey: `chatbot:${corpusId(q.dataset)}`,
    });
    let answer = '';
    for (let step = await gen.next(); !step.done; step = await gen.next()) answer += step.value;

    const text = normalize(answer);
    const failures: string[] = [];
    for (const expected of q.all ?? []) if (!text.includes(normalize(expected))) failures.push(`manque « ${expected} »`);
    for (const group of q.any ?? []) {
      if (!group.some((e) => text.includes(normalize(e)))) failures.push(`aucun de « ${group.join(' | ')} »`);
    }
    for (const forbidden of q.none ?? []) if (text.includes(normalize(forbidden))) failures.push(`contient « ${forbidden} »`);
    const cards = retrieval.catalog?.cards.map((c) => c.document_filename.replace(/\.md$/, '')) ?? [];
    if (q.first_card && cards[0] !== q.first_card) failures.push(`première fiche « ${cards[0] ?? 'aucune'} » au lieu de « ${q.first_card} »`);

    const usage = currentUsage();
    const catalog = retrieval.catalog
      ? `${retrieval.catalog.total} fiche(s)${retrieval.catalog.relaxed.length ? `, sans ${retrieval.catalog.relaxed.join(', ')}` : ''}`
      : 'pas de recherche structurée';
    return {
      id: q.id,
      ok: failures.length === 0,
      failures,
      knownIssue: q.known_issue,
      credits: usage ? creditsForTokens(usage.inputTokens, usage.outputTokens, 'question') : 0,
      ms: Date.now() - started,
      catalog,
      answer,
    };
  });
}

const results: Result[] = [];
try {
  await ensureChunksIndex();
  await cleanUp();
  const indexed: Record<string, IndexedDataset> = {};
  for (const name of datasets) {
    indexed[name] = await indexDataset(name, spec.datasets[name]);
    console.log(`Jeu « ${name} » : ${indexed[name].documents} documents, champs ${indexed[name].fields.map((f) => f.label).join(', ')}.`);
  }
  for (const q of questions) {
    const result = await ask(q, spec.datasets[q.dataset], indexed[q.dataset].fields);
    results.push(result);
    const mark = result.ok ? 'OK  ' : result.knownIssue ? `KO (${result.knownIssue})` : 'KO  ';
    console.log(`${mark} ${q.id} [${result.catalog}, ${(result.ms / 1000).toFixed(1)} s, ${result.credits} cr.]`);
    if (!result.ok) {
      console.log(`     ${result.failures.join(' ; ')}`);
      console.log(`     réponse : ${result.answer.replace(/\s+/g, ' ').slice(0, 300)}`);
    }
  }
} finally {
  await cleanUp();
}

const passed = results.filter((r) => r.ok).length;
const known = results.filter((r) => !r.ok && r.knownIssue).length;
const credits = Math.round(results.reduce((n, r) => n + r.credits, 0) * 100) / 100;
console.log(
  `\nScore : ${passed}/${results.length} justes` +
    (known ? ` ; ${known} échec(s) sur des défauts connus de la roadmap` : '') +
    ` ; ${credits} crédits ; ${(results.reduce((n, r) => n + r.ms, 0) / 1000).toFixed(0)} s.`
);
