// Copie locale d'un corpus catalogue réel, pour calculer les bonnes réponses
// d'une évaluation (roadmap V2 P3.5). Lecture seule : aucune écriture dans
// Elasticsearch, aucun appel à OpenAI, aucun crédit décompté.
// Le fichier contient les données d'un client : dans /backups, jamais dans Git.
//
// Usage : npx tsx eval/catalog/export-corpus.mts <organisation> <corpus> <nom>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const envFile = existsSync('.env') ? '.env' : '.env.local';
// Sur le VPS, le conteneur reçoit déjà ses variables : pas de fichier à lire.
for (const line of existsSync(envFile) ? readFileSync(envFile, 'utf-8').split(/\r?\n/) : []) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match) process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
}

const [organizationId, chatbotId, name] = process.argv.slice(2);
if (!organizationId || !chatbotId || !/^[a-z0-9-]+$/.test(name ?? '')) {
  console.error('Usage : npx tsx eval/catalog/export-corpus.mts <organisation> <corpus> <nom>');
  process.exit(1);
}

const { getEsClient, CHUNKS_INDEX } = await import('../../lib/rag/elasticsearch');

interface Chunk {
  document_id: string;
  document_filename: string;
  chunk_index: number;
  content: string;
}

const chunks: Chunk[] = [];
const pages = getEsClient().helpers.scrollDocuments<Chunk>({
  index: CHUNKS_INDEX,
  size: 1000,
  _source: ['document_id', 'document_filename', 'chunk_index', 'content'],
  query: { bool: { filter: [{ term: { organization_id: organizationId } }, { term: { chatbot_id: chatbotId } }] } },
});
for await (const chunk of pages) chunks.push(chunk);

chunks.sort((a, b) => a.document_id.localeCompare(b.document_id) || a.chunk_index - b.chunk_index);
mkdirSync('backups/eval', { recursive: true });
const target = `backups/eval/${name}.json`;
writeFileSync(target, JSON.stringify(chunks));
console.log(`${chunks.length} segments de ${new Set(chunks.map((c) => c.document_id)).size} documents, écrits dans ${target}.`);
