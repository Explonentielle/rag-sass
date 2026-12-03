import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ExtractedFieldsJson } from '@/types/database';
import type { ChatTool } from '@/lib/ai/openai';
import { compareDocuments, readDocumentForQuestion, type DocumentReading } from '@/lib/ai/openai';
import { getDocumentChunks } from '@/lib/rag/elasticsearch';
import { computeDates } from '@/lib/agent/agentDates';
import type { AgentToolId } from '@/lib/agent/agentTools';
import { DEFAULT_REMINDER_MINUTES, normalizeTaskInputs, TASK_BATCH_MAX, type TaskInput } from '@/lib/tasks/taskInput';
import { logInfo, logWarn } from '@/lib/logger';

// Agent d'un corpus privé (docs/roadmap.md items 84 et 85). La recherche
// classique ne donne que 5 extraits au modèle ; pour une question sur toute
// une série de documents, ou un calcul, il dispose d'outils, chacun activable
// dans l'onglet Capacités (lib/agent/agentTools.ts) :
// - lecture : lister_documents, lire_dans_documents (un petit modèle lit le
//   texte complet de chaque document et ne renvoie qu'une ligne) ;
// - champs : lire_champs_extraits (champs déjà relevés par l'analyseur) ;
// - calculs : calculer, calculer_par_groupe (par le code) ;
// - dates : calculer_dates (par le code, fériés français) ;
// - comparaison : comparer_documents ;
// - tableaux : enregistrer_tableau (document dans la Bibliothèque) ;
// - actions : creer_actions (après confirmation).
// Le modèle principal ne reçoit jamais les documents entiers.
// Corpus privés seulement (jamais un widget public : coût par question).

export const AGENT_MAX_DOCUMENTS_PER_READ = 50;
export const AGENT_READ_CONCURRENCY = 5;
export const AGENT_TOOL_ROUNDS = 5;
const LIST_MAX_ROWS = 300;
const FIELDS_MAX_DOCUMENTS = 100;
const TABLE_MAX_ROWS = 200;

export interface AgentDocument {
  ref: number;
  id: string;
  filename: string;
  addedOn: string;
  fields?: ExtractedFieldsJson | null;
}

export type AgentStatus =
  | { step: 'listing' }
  | { step: 'reading'; count: number }
  | { step: 'calculating' }
  | { step: 'comparing' }
  | { step: 'saving' };

// ---------------------------------------------------------------------------
// Consignes : une ligne par outil actif, puis la démarche.
// ---------------------------------------------------------------------------

const TOOL_NOTES: Record<AgentToolId, string> = {
  lecture:
    "- lister_documents : la liste numérotée des documents du corpus, filtrable par une partie du nom.\n- lire_dans_documents : fait lire en entier les documents choisis (par numéro ou par une partie du nom) avec une question précise, et renvoie pour chacun la valeur trouvée et l'extrait qui la justifie.",
  champs:
    "- lire_champs_extraits : les champs déjà relevés dans chaque pièce (montants, dates, parties...). À privilégier avant lire_dans_documents quand l'information demandée fait partie de ces champs : c'est immédiat.",
  calculs:
    '- calculer : somme, moyenne, minimum, maximum ou nombre d’une liste de valeurs.\n- calculer_par_groupe : la même chose par groupe (par mois, par année, par fournisseur...). Tout total, moyenne ou décompte passe par ces outils, jamais de tête. Les totaux « calculés par le code » des résultats de lecture, y compris aux tours précédents, sont exacts : reprends-les tels quels et ne les recalcule jamais toi-même.',
  dates:
    '- calculer_dates : écart entre deux dates (en jours et en années, mois, jours), date plus ou moins une durée, jours ouvrés entre deux dates. Ne calcule jamais une date de tête.',
  comparaison:
    "- comparer_documents : les différences entre deux documents. Désigne-les de préférence par la partie de leur nom qui les distingue (« 2024_06 », « devis Acme »), et vérifie dans le résultat que ce sont bien ceux demandés.",
  tableaux:
    "- enregistrer_tableau : enregistre un tableau comme document dans la Bibliothèque (PDF ou Word). Quand l'utilisateur demande un tableau, affiche-le toujours dans ta réponse en tableau Markdown (une ligne d'en-tête, une ligne de séparation, puis une ligne par entrée). S'il parle aussi de document, de fichier, de PDF, de Word, d'export ou de le garder, appelle enregistrer_tableau avec les mêmes données et dis où le retrouver ; sinon, termine en proposant de l'enregistrer dans la Bibliothèque, et appelle l'outil s'il répond oui.",
  actions:
    "- creer_actions : crée des actions à mener avec leur échéance. Propose d'abord la liste dans ta réponse et demande confirmation ; n'appelle l'outil qu'après un oui explicite.",
};

export function buildAgentPromptNote(enabled: Set<AgentToolId>): string | null {
  if (enabled.size === 0) return null;
  const lines = (Object.keys(TOOL_NOTES) as AgentToolId[]).filter((id) => enabled.has(id)).map((id) => TOOL_NOTES[id]);
  const reading = enabled.has('lecture') || enabled.has('champs');
  return [
    'Tu disposes aussi des outils suivants :',
    ...lines,
    reading
      ? "Pour une question sur une série de documents (un total, un nombre, une moyenne, une évolution, « depuis », « chaque mois », « tous les », « combien de fois ») que les extraits ci-dessus ne couvrent pas entièrement : liste les documents, choisis ceux qui sont concernés d'après leur nom (par exemple tous les bulletins de paie de la période), fais-les lire avec une question précise sur un seul document (« Combien de jours d'absence pour maladie ce mois-ci ? »), puis calcule avec les outils.\nDans ta réponse sur une série, toujours : le résultat ; la liste des valeurs utilisées, document par document (nom ou mois, valeur) ; puis, séparément, les documents lisibles qui ne mentionnent pas l'information (dis si tu les comptes comme zéro) et les documents illisibles ; enfin combien de documents ont été lus sur combien. Si des documents manquent pour une partie de la période, dis-le."
      : null,
    "Les données lues par tes outils aux tours précédents figurent dans l'historique, sous tes réponses : pour une question de suivi sur la même série (« liste les mois illisibles », « et le total ? », « par année »), sers-t'en directement. Si elles ne suffisent pas, relance les outils : ne réponds jamais que tu ne peux pas sans avoir essayé.",
    'Pour une question simple sans rapport avec une série, à laquelle les extraits répondent déjà, n’utilise pas ces outils.',
  ]
    .filter(Boolean)
    .join('\n');
}

// ---------------------------------------------------------------------------
// Fonctions pures (testées dans lib/agent/documentAgent.test.ts).
// ---------------------------------------------------------------------------

/** Minuscules, sans accents, ponctuation et « _ » remplacés par des espaces. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Documents dont le nom contient tous les mots du filtre (vide : tous). */
export function filterByName(docs: AgentDocument[], nameContains: unknown): AgentDocument[] {
  const words = typeof nameContains === 'string' ? normalizeForMatch(nameContains).split(' ').filter(Boolean) : [];
  if (words.length === 0) return docs;
  return docs.filter((d) => {
    const name = normalizeForMatch(d.filename);
    return words.every((w) => name.includes(w));
  });
}

/**
 * Documents à traiter : les numéros donnés (inconnus ignorés), sinon le
 * filtre sur le nom, sinon tous. Plafonné à `max`.
 */
export function selectForReading(
  docs: AgentDocument[],
  refs: unknown,
  nameContains: unknown,
  max = AGENT_MAX_DOCUMENTS_PER_READ
): { selected: AgentDocument[]; requested: number } {
  let chosen: AgentDocument[];
  if (Array.isArray(refs) && refs.length > 0) {
    const wanted = new Set(refs.filter((r): r is number => typeof r === 'number' && Number.isInteger(r)));
    chosen = docs.filter((d) => wanted.has(d.ref));
  } else {
    chosen = filterByName(docs, nameContains);
  }
  return { selected: chosen.slice(0, max), requested: chosen.length };
}

/**
 * Un seul document désigné par son numéro ou par une partie de son nom (item
 * 86 : avec un numéro, le modèle avait comparé août 2024 au lieu de juin).
 * Plusieurs correspondances : la liste, pour qu'il précise.
 */
export function resolveDocument(docs: AgentDocument[], ref: unknown): { doc: AgentDocument } | { error: string } {
  if (typeof ref === 'number') {
    const doc = docs.find((d) => d.ref === ref);
    return doc ? { doc } : { error: `numéro ${ref} inconnu, utilisez lister_documents.` };
  }
  if (typeof ref === 'string' && /^\d+$/.test(ref.trim())) return resolveDocument(docs, Number(ref.trim()));
  // D'abord l'expression d'un seul tenant (« 2024_06 » au début du nom), puis mot à mot.
  const phrase = typeof ref === 'string' ? normalizeForMatch(ref) : '';
  const exact = phrase ? docs.filter((d) => normalizeForMatch(d.filename).includes(phrase)) : [];
  const starting = exact.filter((d) => normalizeForMatch(d.filename).startsWith(phrase));
  if (starting.length === 1) return { doc: starting[0] };
  if (exact.length === 1) return { doc: exact[0] };
  const matches = exact.length > 1 ? exact : filterByName(docs, ref);
  if (typeof ref !== 'string' || !ref.trim() || matches.length === 0) return { error: 'aucun document ne correspond à ce nom.' };
  if (matches.length > 1) {
    const list = matches.slice(0, 10).map((d) => `[${d.ref}] ${d.filename}`).join(' ; ');
    return { error: `${matches.length} documents correspondent, précisez : ${list}${matches.length > 10 ? ' ; …' : ''}` };
  }
  return { doc: matches[0] };
}

export type CalculOperation = 'somme' | 'moyenne' | 'minimum' | 'maximum' | 'nombre';

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

function numbersOf(raw: unknown): number[] {
  return Array.isArray(raw) ? raw.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)) : [];
}

function applyOperation(operation: unknown, values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  switch (operation) {
    case 'somme':
      return sum;
    case 'moyenne':
      return sum / values.length;
    case 'minimum':
      return Math.min(...values);
    case 'maximum':
      return Math.max(...values);
    case 'nombre':
      return values.length;
    default:
      return null;
  }
}

const OPERATION_LABELS: Record<CalculOperation, string> = {
  somme: 'Somme',
  moyenne: 'Moyenne',
  minimum: 'Minimum',
  maximum: 'Maximum',
  nombre: 'Nombre de valeurs',
};

function isOperation(value: unknown): value is CalculOperation {
  return typeof value === 'string' && value in OPERATION_LABELS;
}

export function calculate(operation: unknown, rawValues: unknown): string {
  const values = numbersOf(rawValues);
  if (values.length === 0) return 'Aucune valeur numérique à calculer.';
  if (!isOperation(operation)) return 'Opération inconnue : utilisez somme, moyenne, minimum, maximum ou nombre.';
  const n = values.length;
  const result = applyOperation(operation, values)!;
  if (operation === 'nombre') return `Nombre de valeurs : ${n}`;
  const over = operation === 'somme' || operation === 'moyenne' ? 'de' : 'sur';
  return `${OPERATION_LABELS[operation]} ${over} ${n} valeur${n > 1 ? 's' : ''} : ${formatNumber(result)}`;
}

/** Même calcul par groupe (« 2025-03 », « 2025 », un fournisseur...), groupes triés. */
export function calculateByGroup(operation: unknown, rawItems: unknown): string {
  if (!isOperation(operation)) return 'Opération inconnue : utilisez somme, moyenne, minimum, maximum ou nombre.';
  const groups = new Map<string, number[]>();
  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    if (typeof item !== 'object' || item === null) continue;
    const { groupe, valeur } = item as { groupe?: unknown; valeur?: unknown };
    if (typeof groupe !== 'string' || !groupe.trim() || typeof valeur !== 'number' || !Number.isFinite(valeur)) continue;
    const key = groupe.trim();
    groups.set(key, [...(groups.get(key) ?? []), valeur]);
  }
  if (groups.size === 0) return 'Aucune valeur exploitable : chaque élément doit avoir un groupe et une valeur numérique.';
  const keys = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const lines = keys.map((k) => `${k} : ${formatNumber(applyOperation(operation, groups.get(k)!)!)}`);
  const all = keys.flatMap((k) => groups.get(k)!);
  return `${OPERATION_LABELS[operation]} par groupe :\n${lines.join('\n')}\nEnsemble (${all.length} valeurs) : ${formatNumber(applyOperation(operation, all)!)}`;
}

/** Trois états (item 86) ; une lecture sans état (ancienne forme) non trouvée compte comme « non mentionnée ». */
export function readingStatus(reading: DocumentReading | null): 'trouvee' | 'non_mentionnee' | 'illisible' | 'echec' {
  if (!reading) return 'echec';
  if (reading.found) return 'trouvee';
  return reading.status === 'illisible' ? 'illisible' : 'non_mentionnee';
}

export function formatReadingLine(doc: AgentDocument, reading: DocumentReading | null): string {
  const head = `[${doc.ref}] ${doc.filename}`;
  const status = readingStatus(reading);
  if (!reading || status === 'echec') return `${head} : lecture impossible`;
  if (status === 'illisible') return `${head} : illisible ou sans rapport`;
  if (status === 'non_mentionnee') {
    return `${head} : information absente du document (lisible ; pour un décompte, probablement zéro)`;
  }
  const value = reading.number !== null ? ` (valeur : ${formatNumber(reading.number)})` : '';
  const excerpt = reading.excerpt ? ` — « ${reading.excerpt} »` : '';
  return `${head} : ${reading.answer}${value}${excerpt}`;
}

/** Année au début du nom (« 2026_04_… », « 2025-11 facture… »), sinon null. */
export function yearFromFilename(filename: string): string | null {
  const match = /^((?:19|20)\d{2})(?:[-_ .]?(?:0[1-9]|1[0-2]))?(?:\D|$)/.exec(filename.trim());
  return match ? match[1] : null;
}

/**
 * Totaux calculés par le code dès la lecture (item 87) : le modèle de réponse
 * additionnait de tête et se trompait. Somme des valeurs trouvées, et par
 * année quand les noms de fichiers commencent par une date. Null s'il y a
 * moins de deux valeurs.
 */
export function readingTotals(selected: AgentDocument[], readings: (DocumentReading | null)[]): string | null {
  const values = selected
    .map((doc, i) => ({ doc, reading: readings[i] }))
    .filter(({ reading }) => reading?.found && reading.number !== null)
    .map(({ doc, reading }) => ({ year: yearFromFilename(doc.filename), value: reading!.number as number }));
  if (values.length < 2) return null;
  const total = values.reduce((sum, v) => sum + v.value, 0);
  const lines = [`Somme des valeurs trouvées : ${formatNumber(total)} (${values.length} documents).`];
  if (values.every((v) => v.year)) {
    const byYear = new Map<string, number>();
    for (const v of values) byYear.set(v.year!, (byYear.get(v.year!) ?? 0) + v.value);
    const years = Array.from(byYear.keys()).sort();
    if (years.length > 1) {
      lines.push(`Par année (d'après le nom des fichiers) : ${years.map((y) => `${y} : ${formatNumber(byYear.get(y)!)}`).join(' ; ')}.`);
    }
  }
  return `Calculé par le code, à reprendre tel quel (ne refais pas ces additions) :\n${lines.join('\n')}`;
}

/** Les documents du corpus hors de la lecture, nommés s'ils sont peu nombreux (item 87). */
export function unreadNote(all: AgentDocument[], selected: AgentDocument[], requested: number): string | null {
  if (requested > selected.length) return null; // lecture plafonnée : déjà signalé
  const read = new Set(selected.map((d) => d.id));
  const others = all.filter((d) => !read.has(d.id));
  if (others.length === 0) return null;
  if (others.length > 10) return `${others.length} autres documents du corpus n'étaient pas concernés par cette lecture.`;
  return `Non concernés par cette lecture (autres documents du corpus) : ${others.map((d) => d.filename).join(', ')}.`;
}

export function formatFieldsLine(doc: AgentDocument): string {
  const fields = doc.fields ?? [];
  if (fields.length === 0) return `[${doc.ref}] ${doc.filename} : aucun champ relevé`;
  return `[${doc.ref}] ${doc.filename} : ${fields.map((f) => `${f.label} : ${f.value}`).join(' ; ')}`;
}

/** Tableau Markdown d'un résultat, cellules nettoyées (pas de « | » ni de saut de ligne). */
export function buildMarkdownTable(title: string, columns: unknown, rows: unknown, note: unknown): string | null {
  const clean = (v: unknown) => String(v ?? '').replace(/[|\n\r]+/g, ' ').trim().slice(0, 200);
  const header = Array.isArray(columns) ? columns.map(clean).filter(Boolean) : [];
  if (header.length === 0) return null;
  const body = (Array.isArray(rows) ? rows : [])
    .filter(Array.isArray)
    .slice(0, TABLE_MAX_ROWS)
    .map((row) => header.map((_, i) => clean((row as unknown[])[i])));
  if (body.length === 0) return null;
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  const text = typeof note === 'string' && note.trim() ? `\n\n${note.trim().slice(0, 1000)}` : '';
  return `# ${clean(title) || 'Tableau'}\n\n${line(header)}\n${line(header.map(() => '---'))}\n${body.map(line).join('\n')}${text}`;
}

/** Actions proposées par le modèle, validées comme une saisie (lib/tasks/taskInput.ts). */
export function toTaskInputs(raw: unknown, chatbotId: string): TaskInput[] {
  const items = Array.isArray(raw) ? raw.slice(0, TASK_BATCH_MAX) : [];
  return normalizeTaskInputs(
    items.map((item) => {
      const r = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
      const dueDate = typeof r.echeance === 'string' ? r.echeance : null;
      return {
        title: r.titre,
        description: r.details,
        dueDate,
        dueTime: r.heure,
        priority: r.priorite === 'haute' ? 'high' : 'normal',
        remindBeforeMinutes: dueDate ? DEFAULT_REMINDER_MINUTES : null,
        chatbotId,
      };
    })
  );
}

/** Exécute `task` sur chaque élément, `limit` à la fois, en gardant l'ordre. */
async function mapWithLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function documentText(doc: AgentDocument): Promise<string> {
  const chunks = await getDocumentChunks(doc.id);
  return chunks.map((c) => c.content).join('\n\n');
}

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

export function createDocumentAgentTools(params: {
  supabase: SupabaseClient<Database>;
  chatbotId: string;
  enabled: Set<AgentToolId>;
  onStatus: (status: AgentStatus) => void;
  /** Noms des documents où l'information a été trouvée : ajoutés aux sources de la réponse. */
  onDocumentsUsed?: (filenames: string[]) => void;
  /** Enregistre un document dans la Bibliothèque (outil tableaux). */
  saveDocument?: (title: string, content: string) => Promise<{ id: string }>;
  /** Crée des actions (outil actions). */
  createTasks?: (tasks: TaskInput[]) => Promise<number>;
  logCtx: Record<string, unknown>;
}): ChatTool[] {
  const { supabase, chatbotId, enabled, onStatus, onDocumentsUsed, saveDocument, createTasks, logCtx } = params;

  // Chargée une fois par question : les numéros restent stables d'un outil à l'autre.
  let cache: Promise<AgentDocument[]> | null = null;
  function loadDocuments(): Promise<AgentDocument[]> {
    cache ??= (async () => {
      const { data, error } = await supabase
        .from('documents')
        .select('id, filename, uploaded_at, extracted_fields')
        .eq('chatbot_id', chatbotId)
        .eq('status', 'indexed')
        .order('filename', { ascending: true })
        .limit(1000);
      if (error) throw new Error('Liste des documents indisponible');
      return (data ?? []).map((d, i) => ({
        ref: i + 1,
        id: d.id,
        filename: d.filename,
        addedOn: d.uploaded_at.slice(0, 10),
        fields: d.extracted_fields,
      }));
    })();
    return cache;
  }

  const tools: ChatTool[] = [];
  // Tous les outils qui désignent des documents par leur numéro ont besoin de la liste.
  const canList = enabled.has('lecture') || enabled.has('champs') || enabled.has('comparaison');

  if (canList) {
    tools.push({
      name: 'lister_documents',
      description:
        'Liste numérotée des documents du corpus (numéro, nom, date d’ajout), triée par nom. Filtre facultatif sur une partie du nom.',
      parameters: {
        type: 'object',
        properties: {
          nom_contient: { type: 'string', description: 'Mots que le nom doit contenir, par exemple « 2025 » ou « facture ».' },
        },
        additionalProperties: false,
      },
      execute: async (args) => {
        onStatus({ step: 'listing' });
        const all = await loadDocuments();
        const docs = filterByName(all, args.nom_contient);
        logInfo('document_agent.list', { ...logCtx, total: all.length, matched: docs.length });
        if (docs.length === 0) return `Aucun document ne correspond (le corpus en contient ${all.length}).`;
        const rows = docs.slice(0, LIST_MAX_ROWS).map((d) => `[${d.ref}] ${d.filename} (ajouté le ${d.addedOn})`);
        const more = docs.length > LIST_MAX_ROWS ? `\n… et ${docs.length - LIST_MAX_ROWS} autres : affinez le filtre.` : '';
        return `${docs.length} document${docs.length > 1 ? 's' : ''} sur ${all.length} :\n${rows.join('\n')}${more}`;
      },
    });
  }

  if (enabled.has('lecture')) {
    tools.push({
      name: 'lire_dans_documents',
      description: `Lit en entier les documents choisis et répond pour chacun à une même question précise. Renvoie une ligne par document : valeur trouvée, nombre, extrait justificatif. ${AGENT_MAX_DOCUMENTS_PER_READ} documents au plus par appel.`,
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Question posée à chaque document, formulée pour un seul document (« Combien de jours d’absence pour maladie ce mois-ci ? »).',
          },
          documents: {
            type: 'array',
            items: { type: 'integer' },
            description: 'Numéros des documents (issus de lister_documents). Vide pour utiliser nom_contient.',
          },
          nom_contient: { type: 'string', description: 'À défaut de numéros : lire les documents dont le nom contient ces mots.' },
        },
        required: ['question'],
        additionalProperties: false,
      },
      execute: async (args) => {
        const question = typeof args.question === 'string' ? args.question.trim().slice(0, 500) : '';
        if (!question) return 'Précisez la question à poser à chaque document.';
        const all = await loadDocuments();
        const { selected, requested } = selectForReading(all, args.documents, args.nom_contient);
        if (selected.length === 0) return 'Aucun document sélectionné : vérifiez les numéros ou le filtre.';

        onStatus({ step: 'reading', count: selected.length });
        const readings = await mapWithLimit(selected, AGENT_READ_CONCURRENCY, async (doc) => {
          try {
            const text = await documentText(doc);
            return text ? await readDocumentForQuestion(doc.filename, text, question) : null;
          } catch (err) {
            logWarn('document_agent.read_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
            return null;
          }
        });

        const counts = { trouvee: 0, non_mentionnee: 0, illisible: 0, echec: 0 };
        readings.forEach((r) => counts[readingStatus(r)]++);
        const found = counts.trouvee;
        onDocumentsUsed?.(selected.filter((_, i) => readings[i]?.found).map((d) => d.filename));
        logInfo('document_agent.read', { ...logCtx, read: selected.length, requested, found });
        const lines = selected.map((doc, i) => formatReadingLine(doc, readings[i]));
        const capped =
          requested > selected.length
            ? `\nAttention : ${requested} documents demandés, seuls les ${selected.length} premiers ont été lus. Relancez avec les numéros restants.`
            : '';
        const summary = [
          `trouvée dans ${counts.trouvee}`,
          `non mentionnée dans ${counts.non_mentionnee}`,
          `illisible dans ${counts.illisible}`,
          ...(counts.echec ? [`lecture impossible pour ${counts.echec}`] : []),
        ].join(', ');
        const extras = [readingTotals(selected, readings), unreadNote(all, selected, requested)].filter(Boolean);
        return `Question posée à chaque document : « ${question} »\n${selected.length} document${selected.length > 1 ? 's' : ''} lu${selected.length > 1 ? 's' : ''} sur ${all.length} dans le corpus ; information ${summary} :\n${lines.join('\n')}${capped}${extras.length ? `\n\n${extras.join('\n')}` : ''}`;
      },
    });
  }

  if (enabled.has('champs')) {
    tools.push({
      name: 'lire_champs_extraits',
      description: `Champs déjà relevés dans chaque pièce (une ligne par document), sans relire les documents. ${FIELDS_MAX_DOCUMENTS} documents au plus par appel.`,
      parameters: {
        type: 'object',
        properties: {
          documents: { type: 'array', items: { type: 'integer' }, description: 'Numéros des documents. Vide pour utiliser nom_contient.' },
          nom_contient: { type: 'string', description: 'À défaut de numéros : les documents dont le nom contient ces mots (vide : tous).' },
        },
        additionalProperties: false,
      },
      execute: async (args) => {
        onStatus({ step: 'listing' });
        const all = await loadDocuments();
        const { selected, requested } = selectForReading(all, args.documents, args.nom_contient, FIELDS_MAX_DOCUMENTS);
        if (selected.length === 0) return 'Aucun document sélectionné : vérifiez les numéros ou le filtre.';
        onDocumentsUsed?.(selected.filter((d) => (d.fields ?? []).length > 0).map((d) => d.filename));
        logInfo('document_agent.fields', { ...logCtx, count: selected.length });
        const capped = requested > selected.length ? `\n… ${requested - selected.length} autres non affichés : relancez avec les numéros restants.` : '';
        return `${selected.length} document${selected.length > 1 ? 's' : ''} sur ${all.length} :\n${selected.map(formatFieldsLine).join('\n')}${capped}`;
      },
    });
  }

  if (enabled.has('calculs')) {
    tools.push(
      {
        name: 'calculer',
        description: 'Calcule exactement la somme, la moyenne, le minimum, le maximum ou le nombre d’une liste de valeurs.',
        parameters: {
          type: 'object',
          properties: {
            operation: { type: 'string', enum: ['somme', 'moyenne', 'minimum', 'maximum', 'nombre'] },
            valeurs: { type: 'array', items: { type: 'number' } },
          },
          required: ['operation', 'valeurs'],
          additionalProperties: false,
        },
        execute: async (args) => {
          onStatus({ step: 'calculating' });
          return calculate(args.operation, args.valeurs);
        },
      },
      {
        name: 'calculer_par_groupe',
        description:
          'Même calcul que calculer, mais par groupe (« 2025-03 », « 2025 », un fournisseur...), plus le total sur l’ensemble.',
        parameters: {
          type: 'object',
          properties: {
            operation: { type: 'string', enum: ['somme', 'moyenne', 'minimum', 'maximum', 'nombre'] },
            elements: {
              type: 'array',
              items: {
                type: 'object',
                properties: { groupe: { type: 'string' }, valeur: { type: 'number' } },
                required: ['groupe', 'valeur'],
                additionalProperties: false,
              },
            },
          },
          required: ['operation', 'elements'],
          additionalProperties: false,
        },
        execute: async (args) => {
          onStatus({ step: 'calculating' });
          return calculateByGroup(args.operation, args.elements);
        },
      }
    );
  }

  if (enabled.has('dates')) {
    tools.push({
      name: 'calculer_dates',
      description:
        'ecart : durée entre deux dates (jours, puis années, mois, jours). ajouter : date plus (ou moins) une durée. jours_ouvres : jours ouvrés entre deux dates incluses, fériés français déduits.',
      parameters: {
        type: 'object',
        properties: {
          operation: { type: 'string', enum: ['ecart', 'ajouter', 'jours_ouvres'] },
          debut: { type: 'string', description: 'AAAA-MM-JJ' },
          fin: { type: 'string', description: 'AAAA-MM-JJ, pour ecart et jours_ouvres' },
          quantite: { type: 'integer', description: 'Pour ajouter : négatif pour retirer' },
          unite: { type: 'string', enum: ['jours', 'semaines', 'mois', 'annees'] },
        },
        required: ['operation', 'debut'],
        additionalProperties: false,
      },
      execute: async (args) => {
        onStatus({ step: 'calculating' });
        return computeDates(args);
      },
    });
  }

  if (enabled.has('comparaison')) {
    tools.push({
      name: 'comparer_documents',
      description:
        'Différences entre deux documents, éventuellement sur un point précis. Chaque document se désigne par une partie de son nom qui le distingue (« 2024_06 ») ou par son numéro issu de lister_documents.',
      parameters: {
        type: 'object',
        properties: {
          document_a: { type: ['string', 'integer'], description: 'Partie du nom (de préférence) ou numéro.' },
          document_b: { type: ['string', 'integer'], description: 'Partie du nom (de préférence) ou numéro.' },
          point: { type: 'string', description: 'Facultatif : ce qu’il faut comparer (« le prix », « la durée d’engagement »).' },
        },
        required: ['document_a', 'document_b'],
        additionalProperties: false,
      },
      execute: async (args) => {
        const all = await loadDocuments();
        const ra = resolveDocument(all, args.document_a);
        const rb = resolveDocument(all, args.document_b);
        if ('error' in ra) return `Document A : ${ra.error}`;
        if ('error' in rb) return `Document B : ${rb.error}`;
        const a = ra.doc;
        const b = rb.doc;
        if (a.ref === b.ref) return 'Choisissez deux documents différents.';
        onStatus({ step: 'comparing' });
        const [textA, textB] = await Promise.all([documentText(a), documentText(b)]);
        const focus = typeof args.point === 'string' && args.point.trim() ? args.point.trim().slice(0, 300) : null;
        const result = await compareDocuments({ filename: a.filename, text: textA }, { filename: b.filename, text: textB }, focus);
        if (!result) return 'La comparaison a échoué.';
        onDocumentsUsed?.([a.filename, b.filename]);
        logInfo('document_agent.compare', logCtx);
        return `Comparaison de « ${a.filename} » (A) et « ${b.filename} » (B) :\n${result}`;
      },
    });
  }

  if (enabled.has('tableaux') && saveDocument) {
    tools.push({
      name: 'enregistrer_tableau',
      description: `Enregistre un tableau de résultats comme document dans la Bibliothèque (téléchargeable en PDF ou Word). ${TABLE_MAX_ROWS} lignes au plus.`,
      parameters: {
        type: 'object',
        properties: {
          titre: { type: 'string' },
          colonnes: { type: 'array', items: { type: 'string' } },
          lignes: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
          note: { type: 'string', description: 'Facultatif : total, source, remarque sous le tableau.' },
        },
        required: ['titre', 'colonnes', 'lignes'],
        additionalProperties: false,
      },
      execute: async (args) => {
        const content = buildMarkdownTable(String(args.titre ?? ''), args.colonnes, args.lignes, args.note);
        if (!content) return 'Tableau vide : donnez des colonnes et au moins une ligne.';
        onStatus({ step: 'saving' });
        const title = String(args.titre ?? '').trim().slice(0, 200) || 'Tableau';
        await saveDocument(title, content);
        logInfo('document_agent.table_saved', logCtx);
        return `Tableau enregistré : « ${title} », dans Bibliothèque > Documents générés.`;
      },
    });
  }

  if (enabled.has('actions') && createTasks) {
    tools.push({
      name: 'creer_actions',
      description: `Crée des actions à mener dans la page Actions, avec échéance facultative. Seulement après confirmation explicite de l'utilisateur. ${TASK_BATCH_MAX} au plus.`,
      parameters: {
        type: 'object',
        properties: {
          actions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                titre: { type: 'string' },
                echeance: { type: 'string', description: 'AAAA-MM-JJ, facultatif' },
                heure: { type: 'string', description: 'HH:MM, facultatif' },
                details: { type: 'string' },
                priorite: { type: 'string', enum: ['normale', 'haute'] },
              },
              required: ['titre'],
              additionalProperties: false,
            },
          },
        },
        required: ['actions'],
        additionalProperties: false,
      },
      execute: async (args) => {
        const tasks = toTaskInputs(args.actions, chatbotId);
        if (tasks.length === 0) return 'Aucune action valide : chaque action doit avoir un titre.';
        onStatus({ step: 'saving' });
        const count = await createTasks(tasks);
        logInfo('document_agent.tasks_created', { ...logCtx, count });
        return `${count} action${count > 1 ? 's' : ''} créée${count > 1 ? 's' : ''} dans la page Actions${tasks.some((t) => t.dueDate) ? ', avec un rappel par email à l’échéance' : ''}.`;
      },
    });
  }

  return tools;
}
