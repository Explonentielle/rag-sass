import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, MessageFeedback, MessageRole } from '@/types/database';
import type { ChatTurn } from '@/lib/ai/openai';
import { encryptText, decryptText } from '@/lib/crypto';
import { logError, logWarn } from '@/lib/logger';
import {
  loadAttachmentsByMessage,
  listFilesByConversationForChatbot,
  removeConversationFiles,
  type ConversationAttachment,
} from '@/lib/chat/conversationFiles';

export interface StoredMessage {
  id: string;
  role: MessageRole;
  content: string;
  sources: string[] | null;
  /** 👍/👎 given to an assistant answer (roadmap item 59), null if none. */
  feedback: MessageFeedback | null;
  /** Set when this user message is a file the visitor sent (roadmap item 48). */
  attachment?: ConversationAttachment | null;
  /** Résultats des outils de ce tour, déchiffrés (roadmap item 86), sur une réponse. */
  workingNotes?: string | null;
}

export interface ConversationSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** First user message, for display in the switcher — null for a
   * conversation row that exists but never got a message appended (e.g.
   * generation failed right after creating it). */
  title: string | null;
}

export interface AdminConversationSummary extends ConversationSummary {
  /** Who this conversation belongs to — an org member (dashboard test chat)
   * or an anonymous widget visitor. Distinguishes the two in the admin list
   * since a chatbot mixes both. */
  identity: { type: 'user'; userId: string } | { type: 'visitor'; visitorId: string };
  /** Files the visitor sent in this conversation, for the dashboard list. */
  files: ConversationAttachment[];
  /** Mise à la corbeille (roadmap V2 P6.7), null hors corbeille. */
  deletedAt: string | null;
}

interface ConversationIdentity {
  chatbotId: string;
  userId?: string;
  visitorId?: string;
}

export async function createConversation(
  supabase: SupabaseClient<Database>,
  identity: ConversationIdentity
): Promise<string> {
  const { chatbotId, userId, visitorId } = identity;
  const { data, error } = await supabase
    .from('conversations')
    .insert({ chatbot_id: chatbotId, user_id: userId ?? null, visitor_id: visitorId ?? null })
    .select('id')
    .single();

  if (error || !data) {
    logError('conversations.create_failed', { chatbotId, userId, visitorId, error: error?.message });
    throw new Error(`Impossible de créer la conversation: ${error?.message}`);
  }
  return data.id;
}

/** Most recent conversations for this (chatbot, identity), for the switcher UI. */
export async function listConversations(
  supabase: SupabaseClient<Database>,
  identity: ConversationIdentity
): Promise<ConversationSummary[]> {
  const { chatbotId, userId, visitorId } = identity;
  let query = supabase
    .from('conversations')
    .select('id, created_at, updated_at')
    .eq('chatbot_id', chatbotId)
    .is('deleted_at', null);
  query = userId ? query.eq('user_id', userId) : query.eq('visitor_id', visitorId!);

  const { data, error } = await query.order('updated_at', { ascending: false });
  if (error) {
    logError('conversations.list_failed', { chatbotId, userId, visitorId, error: error.message });
    throw new Error(`Impossible de lister les conversations: ${error.message}`);
  }
  const conversations = data ?? [];
  if (conversations.length === 0) return [];

  // One query for every conversation's first user message, ordered so the
  // first occurrence per conversation_id (reduced below) is the earliest —
  // simpler than a per-conversation query, and Postgres has no easy
  // "first row per group" via the query builder without a raw SQL view.
  const { data: firstMessages, error: msgError } = await supabase
    .from('messages')
    .select('conversation_id, content, created_at')
    .in(
      'conversation_id',
      conversations.map((c) => c.id)
    )
    .eq('role', 'user')
    .order('created_at', { ascending: true });

  if (msgError) {
    logError('conversations.list_titles_failed', { chatbotId, error: msgError.message });
    throw new Error(`Impossible de charger les titres de conversation: ${msgError.message}`);
  }

  const titleByConversation = new Map<string, string>();
  for (const msg of firstMessages ?? []) {
    if (!titleByConversation.has(msg.conversation_id)) {
      titleByConversation.set(msg.conversation_id, decryptText(msg.content));
    }
  }

  return conversations.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    title: titleByConversation.get(row.id) ?? null,
  }));
}

/**
 * All conversations for a chatbot, across every identity — org test-chat
 * users and anonymous widget visitors alike. For the dashboard's GDPR
 * lookup tool: a member finds and deletes a specific visitor's conversation
 * on request, without needing that visitor's localStorage visitorId (see
 * roadmap.md item 20-B). Relies on RLS (conversations_select) to scope this
 * to the caller's org — no explicit organization filter needed here.
 */
export async function listAllConversationsForChatbot(
  supabase: SupabaseClient<Database>,
  chatbotId: string,
  options: { trashed?: boolean } = {}
): Promise<AdminConversationSummary[]> {
  const base = supabase
    .from('conversations')
    .select('id, created_at, updated_at, user_id, visitor_id, deleted_at')
    .eq('chatbot_id', chatbotId);
  const { data, error } = await (options.trashed ? base.not('deleted_at', 'is', null) : base.is('deleted_at', null)).order(
    options.trashed ? 'deleted_at' : 'updated_at',
    { ascending: false }
  );

  if (error) {
    logError('conversations.list_all_failed', { chatbotId, error: error.message });
    throw new Error(`Impossible de lister les conversations: ${error.message}`);
  }
  const conversations = data ?? [];
  if (conversations.length === 0) return [];

  const { data: firstMessages, error: msgError } = await supabase
    .from('messages')
    .select('conversation_id, content, created_at')
    .in(
      'conversation_id',
      conversations.map((c) => c.id)
    )
    .eq('role', 'user')
    .order('created_at', { ascending: true });

  if (msgError) {
    logError('conversations.list_all_titles_failed', { chatbotId, error: msgError.message });
    throw new Error(`Impossible de charger les titres de conversation: ${msgError.message}`);
  }

  const titleByConversation = new Map<string, string>();
  for (const msg of firstMessages ?? []) {
    if (!titleByConversation.has(msg.conversation_id)) {
      titleByConversation.set(msg.conversation_id, decryptText(msg.content));
    }
  }

  const filesByConversation = await listFilesByConversationForChatbot(supabase, chatbotId);

  return conversations.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    title: titleByConversation.get(row.id) ?? null,
    identity: row.user_id
      ? { type: 'user' as const, userId: row.user_id }
      : { type: 'visitor' as const, visitorId: row.visitor_id! },
    files: filesByConversation.get(row.id) ?? [],
    deletedAt: row.deleted_at,
  }));
}

/**
 * Deletes a conversation by id, scoped only to its chatbot — not to any
 * identity. Used by the dashboard admin tool (20-B), where a member deletes
 * a visitor's conversation on their behalf. RLS (conversations_delete)
 * still enforces that the caller belongs to the chatbot's org.
 */
export async function deleteConversationForChatbot(
  supabase: SupabaseClient<Database>,
  conversationId: string,
  chatbotId: string
): Promise<void> {
  // Before the delete: the conversation_files rows (and their storage paths)
  // cascade away with the conversation. RLS scopes the lookup to the org, so
  // a conversationId from another tenant finds nothing here.
  await removeConversationFiles(supabase, { conversationId });

  const { error } = await supabase
    .from('conversations')
    .delete()
    .eq('id', conversationId)
    .eq('chatbot_id', chatbotId);

  if (error) {
    logError('conversations.delete_failed', { conversationId, chatbotId, error: error.message });
    throw new Error(`Impossible de supprimer la conversation: ${error.message}`);
  }
}

/** Conversations au plus par action groupée du tableau de bord (roadmap V2 P6.8). */
export const CONVERSATIONS_BULK_MAX = 200;

/**
 * Met des conversations à la corbeille ou les en sort (roadmap V2 P6.7),
 * dans ce corpus seulement ; RLS limite à l'organisation. Renvoie le nombre
 * de conversations changées.
 */
export async function setConversationsTrashed(
  supabase: SupabaseClient<Database>,
  params: { chatbotId: string; conversationIds: string[]; trashed: boolean; userId: string }
): Promise<number> {
  const { chatbotId, conversationIds, trashed, userId } = params;
  const { data, error } = await supabase
    .from('conversations')
    .update(trashed ? { deleted_at: new Date().toISOString(), deleted_by: userId } : { deleted_at: null, deleted_by: null })
    .eq('chatbot_id', chatbotId)
    .in('id', conversationIds.slice(0, CONVERSATIONS_BULK_MAX))
    .select('id');
  if (error) {
    logError('conversations.trash_failed', { chatbotId, trashed, count: conversationIds.length, error: error.message });
    throw new Error(`Impossible de modifier les conversations: ${error.message}`);
  }
  return data?.length ?? 0;
}

/** Suppression définitive de plusieurs conversations d'un corpus, fichiers compris (demande RGPD, corbeille vidée). */
export async function deleteConversationsForChatbot(
  supabase: SupabaseClient<Database>,
  chatbotId: string,
  conversationIds: string[]
): Promise<number> {
  const ids = conversationIds.slice(0, CONVERSATIONS_BULK_MAX);
  // Les identifiants d'un autre corpus sont écartés avant de toucher aux fichiers.
  const { data: owned, error: ownedError } = await supabase.from('conversations').select('id').eq('chatbot_id', chatbotId).in('id', ids);
  if (ownedError) throw new Error(`Impossible de vérifier les conversations: ${ownedError.message}`);
  const ownedIds = (owned ?? []).map((c) => c.id);
  if (ownedIds.length === 0) return 0;
  await removeConversationFiles(supabase, { conversationIds: ownedIds });
  const { error } = await supabase.from('conversations').delete().eq('chatbot_id', chatbotId).in('id', ownedIds);
  if (error) {
    logError('conversations.bulk_delete_failed', { chatbotId, count: ownedIds.length, error: error.message });
    throw new Error(`Impossible de supprimer les conversations: ${error.message}`);
  }
  return ownedIds.length;
}

/**
 * Loads one conversation's full message thread for the dashboard admin
 * list (roadmap.md item 20-B/48's expandable row) — any identity, not just
 * the caller's own, same trust model as listAllConversationsForChatbot.
 * Scoped to chatbotId first so a conversationId from another chatbot in the
 * same org can't be pulled into this chatbot's admin view. Returns null if
 * no matching conversation exists (wrong id, or belongs to another org —
 * RLS makes it invisible rather than an error).
 */
export async function loadHistoryForChatbot(
  supabase: SupabaseClient<Database>,
  conversationId: string,
  chatbotId: string
): Promise<StoredMessage[] | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('chatbot_id', chatbotId)
    .maybeSingle();

  if (error) {
    logError('conversations.load_history_for_chatbot_verify_failed', {
      conversationId,
      chatbotId,
      error: error.message,
    });
    throw new Error(`Impossible de vérifier la conversation: ${error.message}`);
  }
  if (!data) return null;

  return loadHistory(supabase, conversationId);
}

/**
 * Fetches a conversation by id, scoped to this identity — used to verify
 * ownership before reading/appending to a client-supplied conversationId.
 * Returns null if it doesn't exist or belongs to someone else.
 */
export async function getConversationForIdentity(
  supabase: SupabaseClient<Database>,
  conversationId: string,
  identity: ConversationIdentity
): Promise<{ id: string } | null> {
  const { chatbotId, userId, visitorId } = identity;
  let query = supabase
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('chatbot_id', chatbotId)
    .is('deleted_at', null);
  query = userId ? query.eq('user_id', userId) : query.eq('visitor_id', visitorId!);

  const { data, error } = await query.maybeSingle();
  if (error) {
    logError('conversations.verify_ownership_failed', { conversationId, chatbotId, error: error.message });
    throw new Error(`Impossible de vérifier la conversation: ${error.message}`);
  }
  return data;
}

/** Decrypts one stored row. `sources` is a jsonb column: a plain string
 * means an encrypted blob (see lib/crypto.ts), an array means a legacy row
 * written before this feature existed — both are handled, no migration
 * needed for pre-existing data. */
function decryptStoredMessage(row: {
  id: string;
  role: MessageRole;
  content: string;
  sources: unknown;
  feedback: MessageFeedback | null;
}): StoredMessage {
  const rawSources = row.sources;
  let sources: string[] | null;
  if (typeof rawSources === 'string') {
    // decryptText never throws (see lib/crypto.ts) — but on a decrypt
    // failure it returns a placeholder string, which isn't valid JSON.
    // JSON.parse would throw on that, so this stays defensive too: no
    // sources rather than crashing the whole conversation over one row.
    try {
      sources = JSON.parse(decryptText(rawSources)) as string[];
    } catch {
      sources = null;
    }
  } else {
    sources = (rawSources as string[] | null) ?? null;
  }
  return { id: row.id, role: row.role, content: decryptText(row.content), sources, feedback: row.feedback };
}

export async function loadHistory(
  supabase: SupabaseClient<Database>,
  conversationId: string
): Promise<StoredMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, role, content, sources, feedback')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    logError('conversations.load_history_failed', { conversationId, error: error.message });
    throw new Error(`Impossible de charger l'historique: ${error.message}`);
  }
  const attachments = await loadAttachmentsByMessage(supabase, conversationId);
  const notes = await loadWorkingNotes(supabase, conversationId);
  return (data ?? []).map((row) => ({
    ...decryptStoredMessage(row),
    attachment: attachments.get(row.id) ?? null,
    workingNotes: notes.get(row.id) ?? null,
  }));
}

/**
 * Résultats des outils gardés avec chaque réponse (roadmap item 86). Lus à
 * part et sans jamais échouer : avant la migration 0045 la colonne n'existe
 * pas, et l'historique doit rester lisible.
 */
async function loadWorkingNotes(
  supabase: SupabaseClient<Database>,
  conversationId: string
): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, working_notes')
    .eq('conversation_id', conversationId)
    .eq('role', 'assistant')
    .not('working_notes', 'is', null);
  if (error) return new Map();
  return new Map(
    (data ?? []).filter((r) => r.working_notes).map((r) => [r.id, decryptText(r.working_notes as string)])
  );
}

/** Taille gardée par tour : assez pour 50 lignes lues et quelques calculs. */
export const WORKING_NOTES_MAX_CHARS = 8000;

/**
 * Garde les résultats des outils d'un tour avec sa réponse (client admin : la
 * table messages n'a pas de règle de mise à jour pour les utilisateurs). Ne
 * bloque jamais la réponse : un échec (migration 0045 absente) est journalisé.
 */
export async function saveWorkingNotes(
  admin: SupabaseClient<Database>,
  params: { conversationId: string; messageId: string; notes: string }
): Promise<void> {
  const notes = params.notes.slice(0, WORKING_NOTES_MAX_CHARS);
  const { error } = await admin
    .from('messages')
    .update({ working_notes: encryptText(notes) })
    .eq('id', params.messageId)
    .eq('conversation_id', params.conversationId)
    .eq('role', 'assistant');
  if (error) logWarn('conversations.working_notes_failed', { conversationId: params.conversationId, error: error.message });
}

/** Réponses dont les données lues sont rendues au modèle au tour suivant. */
export const WORKING_NOTES_TURNS = 2;

/**
 * Maps stored history to the shape lib/ai/openai.ts's streamAnswer expects. Les
 * données lues par les outils des WORKING_NOTES_TURNS dernières réponses qui
 * en ont sont jointes à ces réponses : une question de suivi (« liste les
 * mois illisibles », « fais le total ») s'appuie dessus sans tout relire.
 */
export function toChatTurns(history: StoredMessage[]): ChatTurn[] {
  const withNotes = new Set(
    history
      .filter((m) => m.role === 'assistant' && m.workingNotes)
      .slice(-WORKING_NOTES_TURNS)
      .map((m) => m.id)
  );
  return history.map((m) => ({
    role: m.role,
    content: withNotes.has(m.id)
      ? `${m.content}

[Données lues par tes outils pour cette réponse, non affichées à l'utilisateur]
${m.workingNotes}`
      : m.content,
  }));
}

/**
 * Stores one question/answer pair. `noContext` flags a documents-grounded
 * chatbot whose retrieval found nothing for this question — the statistics
 * (roadmap item 59) surface those as "questions sans réponse". Returns the
 * assistant message's id so the client can attach a 👍/👎 to it.
 */
export async function appendTurn(
  supabase: SupabaseClient<Database>,
  conversationId: string,
  turn: { question: string; answer: string; sources: string[]; noContext?: boolean }
): Promise<{ assistantMessageId: string }> {
  // sources is a jsonb column; storing the encrypted blob as its JSON string
  // value (rather than an array) is what decryptStoredMessage above expects
  // — the DB type says string[], but the cast is deliberate, see lib/crypto.ts.
  const encryptedSources = encryptText(JSON.stringify(turn.sources)) as unknown as string[];
  const { data, error } = await supabase
    .from('messages')
    .insert([
      // no_context spelled out on both rows: in a bulk insert PostgREST sends
      // an explicit null for a key missing from one row instead of using the
      // column default, which the NOT NULL column rejects.
      {
        conversation_id: conversationId,
        role: 'user',
        content: encryptText(turn.question),
        sources: null,
        no_context: false,
      },
      {
        conversation_id: conversationId,
        role: 'assistant',
        content: encryptText(turn.answer),
        sources: encryptedSources,
        no_context: turn.noContext ?? false,
      },
    ])
    .select('id, role');

  const assistantRow = data?.find((row) => row.role === 'assistant');
  if (error || !assistantRow) {
    logError('conversations.append_turn_failed', { conversationId, error: error?.message });
    throw new Error(`Impossible d'enregistrer les messages: ${error?.message ?? 'réponse vide'}`);
  }

  await supabase
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  return { assistantMessageId: assistantRow.id };
}
