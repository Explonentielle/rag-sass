import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import type { ChatTool } from '@/lib/openai';
import { readDocumentForQuestion, type DocumentReading } from '@/lib/openai';
import { getDocumentChunks } from '@/lib/elasticsearch';
import { logInfo, logWarn } from '@/lib/logger';

// Agent de lecture des documents (docs/roadmap.md item 84) : pour une question
// sur toute une série de documents (« combien de jours de maladie depuis mon
// embauche »), la recherche classique ne voit que 5 extraits. Le modèle
// principal dispose alors de trois outils :
// - lister_documents : les documents du corpus (numéro, nom, date d'ajout) ;
// - lire_dans_documents : un petit modèle lit le texte complet de chaque
//   document choisi et ne renvoie qu'une ligne (valeur + extrait justificatif) ;
// - calculer : somme, moyenne, minimum, maximum, nombre, faits par le code.
// Le modèle principal ne reçoit jamais les documents entiers.
// Corpus privés seulement (jamais un widget public : coût par question).

export const AGENT_MAX_DOCUMENTS_PER_READ = 50;
export const AGENT_READ_CONCURRENCY = 5;
export const AGENT_TOOL_ROUNDS = 4;
const LIST_MAX_ROWS = 300;

export interface AgentDocument {
  ref: number;
  id: string;
  filename: string;
  addedOn: string;
}

export type AgentStatus = { step: 'listing' } | { step: 'reading'; count: number } | { step: 'calculating' };

export const DOCUMENT_AGENT_PROMPT_NOTE = `Tu disposes aussi de trois outils pour les questions qui portent sur une série de documents (un total, un nombre, une moyenne, une évolution, « depuis », « chaque mois », « tous les », « combien de fois ») que les extraits ci-dessus ne suffisent pas à couvrir entièrement :
1. lister_documents : la liste numérotée des documents du corpus, filtrable par une partie du nom.
2. lire_dans_documents : fait lire en entier les documents choisis (par numéro ou par une partie du nom) avec une question précise, et renvoie pour chacun la valeur trouvée et l'extrait qui la justifie.
3. calculer : somme, moyenne, minimum, maximum ou nombre d'une liste de valeurs. Ne calcule jamais de tête.
Démarche : liste les documents, choisis ceux qui sont concernés d'après leur nom (par exemple tous les bulletins de paie de la période demandée), fais-les lire avec une question précise sur un seul document (« Combien de jours d'absence pour maladie ce mois-ci ? »), puis utilise calculer.
Dans ta réponse : le résultat, le détail des documents qui comptent (nom et valeur), et combien de documents ont été lus sur combien. Si des documents manquent pour une partie de la période, dis-le.
Pour une question simple à laquelle les extraits répondent déjà, n'utilise pas ces outils.`;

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
 * Documents à lire : les numéros donnés (inconnus ignorés), sinon le filtre
 * sur le nom, sinon tous. Plafonné à AGENT_MAX_DOCUMENTS_PER_READ.
 */
export function selectForReading(
  docs: AgentDocument[],
  refs: unknown,
  nameContains: unknown
): { selected: AgentDocument[]; requested: number } {
  let chosen: AgentDocument[];
  if (Array.isArray(refs) && refs.length > 0) {
    const wanted = new Set(refs.filter((r): r is number => typeof r === 'number' && Number.isInteger(r)));
    chosen = docs.filter((d) => wanted.has(d.ref));
  } else {
    chosen = filterByName(docs, nameContains);
  }
  return { selected: chosen.slice(0, AGENT_MAX_DOCUMENTS_PER_READ), requested: chosen.length };
}

export type CalculOperation = 'somme' | 'moyenne' | 'minimum' | 'maximum' | 'nombre';

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

export function calculate(operation: unknown, rawValues: unknown): string {
  const values = Array.isArray(rawValues)
    ? rawValues.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    : [];
  if (values.length === 0) return 'Aucune valeur numérique à calculer.';
  const sum = values.reduce((a, b) => a + b, 0);
  const n = values.length;
  switch (operation) {
    case 'somme':
      return `Somme de ${n} valeur${n > 1 ? 's' : ''} : ${formatNumber(sum)}`;
    case 'moyenne':
      return `Moyenne de ${n} valeur${n > 1 ? 's' : ''} : ${formatNumber(sum / n)}`;
    case 'minimum':
      return `Minimum sur ${n} valeur${n > 1 ? 's' : ''} : ${formatNumber(Math.min(...values))}`;
    case 'maximum':
      return `Maximum sur ${n} valeur${n > 1 ? 's' : ''} : ${formatNumber(Math.max(...values))}`;
    case 'nombre':
      return `Nombre de valeurs : ${n}`;
    default:
      return 'Opération inconnue : utilisez somme, moyenne, minimum, maximum ou nombre.';
  }
}

export function formatReadingLine(doc: AgentDocument, reading: DocumentReading | null): string {
  const head = `[${doc.ref}] ${doc.filename}`;
  if (!reading) return `${head} : lecture impossible`;
  if (!reading.found) return `${head} : information absente`;
  const value = reading.number !== null ? ` (valeur : ${formatNumber(reading.number)})` : '';
  const excerpt = reading.excerpt ? ` — « ${reading.excerpt} »` : '';
  return `${head} : ${reading.answer}${value}${excerpt}`;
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

export function createDocumentAgentTools(params: {
  supabase: SupabaseClient<Database>;
  chatbotId: string;
  onStatus: (status: AgentStatus) => void;
  /** Noms des documents où l'information a été trouvée : ajoutés aux sources de la réponse. */
  onDocumentsUsed?: (filenames: string[]) => void;
  logCtx: Record<string, unknown>;
}): ChatTool[] {
  const { supabase, chatbotId, onStatus, onDocumentsUsed, logCtx } = params;

  // Chargée une fois par question : les numéros restent stables d'un outil à l'autre.
  let cache: Promise<AgentDocument[]> | null = null;
  function loadDocuments(): Promise<AgentDocument[]> {
    cache ??= (async () => {
      const { data, error } = await supabase
        .from('documents')
        .select('id, filename, uploaded_at')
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
      }));
    })();
    return cache;
  }

  return [
    {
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
    },
    {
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
            const chunks = await getDocumentChunks(doc.id);
            const text = chunks.map((c) => c.content).join('\n\n');
            return text ? await readDocumentForQuestion(doc.filename, text, question) : null;
          } catch (err) {
            logWarn('document_agent.read_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
            return null;
          }
        });

        const found = readings.filter((r) => r?.found).length;
        onDocumentsUsed?.(selected.filter((_, i) => readings[i]?.found).map((d) => d.filename));
        logInfo('document_agent.read', { ...logCtx, read: selected.length, requested, found });
        const lines = selected.map((doc, i) => formatReadingLine(doc, readings[i]));
        const capped =
          requested > selected.length
            ? `\nAttention : ${requested} documents demandés, seuls les ${selected.length} premiers ont été lus. Relancez avec les numéros restants.`
            : '';
        return `${selected.length} document${selected.length > 1 ? 's' : ''} lu${selected.length > 1 ? 's' : ''} sur ${all.length} dans le corpus, information trouvée dans ${found} :\n${lines.join('\n')}${capped}`;
      },
    },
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
  ];
}
