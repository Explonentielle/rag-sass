// Pose les questions des démos publiques au vrai site, comme un visiteur
// (roadmap V2 P3.33) : moteur, réglages et catalogue de production. Décompte des
// crédits sur l'organisation des démos et y laisse les conversations.
// Rythme : une question toutes les 4 s par corpus, sous la limite de 20 par
// minute (la dépasser deux fois bloque l'adresse 24 h) ; arrêt au premier refus.
//
// Usage : npx tsx eval/catalog/eval-prod.mts [démo ou « tout »] [nom de la mesure, par exemple rapide]
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { failuresOf, printScores, type Expected } from './score';

const SITE = 'https://rag-sass-seven.vercel.app';
const PACE_MS = 4000;
const CORPORA: Record<string, string> = {
  'demo-voyage': '439ad56f-0697-48dc-b764-6a2c128a61b3',
  'demo-materiaux': '61c91475-e40f-407a-bf0e-4cb755c1da1f',
  'demo-mode': '2103530a-c17c-4085-a3c8-ca03dace5dc5',
  'demo-cycles': 'cee013fa-025a-40d9-b60e-ea8ffeb8b993',
  'demo-jardinerie': 'c431e139-b47a-45a6-86b1-cc23e150221d',
  'demo-sport': 'f2e1ac73-3ded-4ab2-a613-6d4ca04f1511',
};

interface Question extends Expected {
  id: string;
  dataset: string;
  category: string;
  question: string;
  history?: { role: string; content: string }[];
  /** Titre attendu du premier produit affiché. */
  first_card?: string;
  known_issue?: string;
}

const only = process.argv[2] === 'tout' ? undefined : process.argv[2];
const label = (process.argv[3] ?? 'prod').replace(/[^a-z0-9-]/gi, '');
if (only && !CORPORA[only]) {
  console.error(`Jeu inconnu. Jeux : ${Object.keys(CORPORA).join(', ')}.`);
  process.exit(1);
}
const { questions } = JSON.parse(readFileSync('eval/catalog/questions-demos.json', 'utf-8')) as { questions: Question[] };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let refused = false;

interface Reply {
  text: string;
  products: string[];
  conversationId?: string;
  firstTokenMs: number | null;
  ms: number;
}

async function ask(chatbotId: string, visitorId: string, question: string, conversationId?: string): Promise<Reply> {
  const started = Date.now();
  const response = await fetch(`${SITE}/api/public-chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: SITE },
    body: JSON.stringify({ chatbotId, question, visitorId, conversationId }),
  });
  if (!response.ok || !response.body) {
    refused ||= response.status === 429 || response.status === 403;
    throw new Error(`HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
  }
  const reply: Reply = { text: '', products: [], firstTokenMs: null, ms: 0 };
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk as Uint8Array, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const event of events) {
      const name = /^event: (.+)$/m.exec(event)?.[1];
      const data = /^data: (.+)$/m.exec(event)?.[1];
      if (!data) continue;
      const payload = JSON.parse(data);
      if (name === 'conversation') reply.conversationId = payload.conversationId ?? payload.id;
      if (name === 'products') reply.products = payload.products.map((p: { title: string; price?: string }) => `${p.title} (${p.price ?? '?'})`);
      if (name === 'error') throw new Error(payload.message);
      if (name === 'token') {
        reply.firstTokenMs ??= Date.now() - started;
        reply.text += payload.text;
      }
    }
  }
  reply.ms = Date.now() - started;
  return reply;
}

async function run(q: Question) {
  const visitorId = randomUUID();
  const base = { id: q.id, dataset: q.dataset, category: q.category, question: q.question, knownIssue: q.known_issue };
  try {
    const before = q.history?.find((t) => t.role === 'user');
    const first = before ? await ask(CORPORA[q.dataset], visitorId, before.content) : null;
    if (first && !first.conversationId) throw new Error('Conversation non renvoyée : la suite ne peut pas être posée');
    const reply = await ask(CORPORA[q.dataset], visitorId, q.question, first?.conversationId);
    const failures = failuresOf(reply.text, q);
    if (q.first_card && !reply.products[0]?.startsWith(q.first_card)) failures.push(`premier produit « ${reply.products[0] ?? 'aucun'} » au lieu de « ${q.first_card} »`);
    return { ...base, ok: failures.length === 0, failures, answer: reply.text, products: reply.products, firstTokenMs: reply.firstTokenMs, ms: reply.ms };
  } catch (err) {
    return { ...base, ok: false, failures: [`erreur : ${err instanceof Error ? err.message : String(err)}`], answer: '', products: [], firstTokenMs: null, ms: 0 };
  }
}

const results = (
  await Promise.all(
    Object.keys(CORPORA)
      .filter((dataset) => !only || dataset === only)
      .map(async (dataset) => {
        const pending: ReturnType<typeof run>[] = [];
        for (const q of questions.filter((x) => x.dataset === dataset)) {
          if (refused) break;
          pending.push(run(q));
          await pause(PACE_MS);
        }
        return Promise.all(pending);
      })
  )
).flat();

for (const r of results.filter((x) => !x.ok)) {
  console.log(`KO ${r.id}${r.knownIssue ? ` (${r.knownIssue})` : ''} : ${r.failures.join(' ; ')}`);
  console.log(`   ${r.question}\n   ${r.answer.replace(/\s+/g, ' ').slice(0, 500)}`);
}
printScores(results);
mkdirSync('backups/eval', { recursive: true });
const target = `backups/eval/${label}-${new Date().toISOString().slice(0, 16).replace(':', 'h')}.json`;
writeFileSync(target, JSON.stringify(results, null, 2));
for (const dataset of new Set(results.map((r) => r.dataset))) {
  const own = results.filter((r) => r.dataset === dataset);
  const median = (values: number[]) => ((values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0) / 1000).toFixed(1);
  const answered = own.filter((r) => r.firstTokenMs !== null);
  console.log(`${dataset} : ${own.filter((r) => r.ok).length}/${own.length}, premier mot ${median(answered.map((r) => r.firstTokenMs!))} s, réponse complète ${median(answered.map((r) => r.ms))} s`);
}
const times = results.flatMap((r) => (r.firstTokenMs === null ? [] : [r.firstTokenMs])).sort((a, b) => a - b);
const at = (share: number) => ((times[Math.floor(times.length * share)] ?? 0) / 1000).toFixed(1);
console.log(`\nScore : ${results.filter((r) => r.ok).length}/${results.length} ; premier mot en ${at(0.5)} s (médiane), ${at(0.9)} s (9 fois sur 10).`);
if (refused) console.log('Arrêt anticipé : le site a refusé une question (limite atteinte).');
console.log(`Réponses complètes : ${target}`);
