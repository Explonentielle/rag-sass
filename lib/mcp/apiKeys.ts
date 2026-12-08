import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, OrgOverageMode, OrgPlan } from '@/types/database';
import { MCP_ALLOWED_PLANS } from '@/lib/billing/plans';
import { logWarn } from '@/lib/logger';

// Clés d'API du serveur MCP (docs/roadmap.md item 97, migration 0046). Une clé
// est montrée une seule fois, à sa création ; la base ne garde que son
// hachage SHA-256 et un préfixe lisible pour la reconnaître dans la liste.
// SHA-256 sans sel suffit ici : la clé est un secret aléatoire de 256 bits,
// pas un mot de passe choisi par un humain.

export const API_KEY_PREFIX = 'corpus_';
const API_KEY_PATTERN = /^corpus_[A-Za-z0-9_-]{43}$/;
/** Partie affichée dans la liste des clés : le préfixe et 6 caractères. */
const VISIBLE_PREFIX_LENGTH = API_KEY_PREFIX.length + 6;
/** La date de dernière utilisation n'est réécrite qu'au plus une fois par période. */
const LAST_USED_REFRESH_MS = 10 * 60 * 1000;

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = `${API_KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
  return { key, prefix: key.slice(0, VISIBLE_PREFIX_LENGTH), hash: hashApiKey(key) };
}

export function looksLikeApiKey(value: string): boolean {
  return API_KEY_PATTERN.test(value);
}

/** Le jeton d'un en-tête `Authorization: Bearer <jeton>`, ou null. */
export function parseBearer(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

/**
 * Corpus ouverts par une nouvelle clé. `requested` null ou absent : tous les
 * corpus de l'organisation, y compris ceux créés plus tard. Sinon, une liste
 * non vide de corpus qui appartiennent tous à l'organisation.
 */
export function resolveKeyCorpora(
  requested: unknown,
  orgChatbotIds: string[]
): { ok: true; chatbotIds: string[] | null } | { ok: false; error: string } {
  if (requested === null || requested === undefined) return { ok: true, chatbotIds: null };
  if (!Array.isArray(requested) || requested.length === 0) {
    return { ok: false, error: 'Choisissez au moins un corpus, ou tous les corpus.' };
  }
  const owned = new Set(orgChatbotIds);
  const ids = Array.from(new Set(requested));
  if (!ids.every((id) => typeof id === 'string' && owned.has(id))) {
    return { ok: false, error: "Un des corpus choisis n'appartient pas à cette organisation." };
  }
  return { ok: true, chatbotIds: ids as string[] };
}

export interface McpKeyContext {
  keyId: string;
  organizationId: string;
  plan: OrgPlan;
  overageMode: OrgOverageMode;
  /** null = tous les corpus de l'organisation. */
  chatbotIds: string[] | null;
  /** Ajout de documents permis (item 99) ; sinon, lecture seule. */
  canWrite: boolean;
  /** Modification d'un document texte, réindexé ensuite (item 104). */
  canUpdate: boolean;
  /** Suppression d'un document (item 104). */
  canDelete: boolean;
  /** Lecture et modification du comportement (pré-prompt) des corpus (item 107). */
  canConfigure: boolean;
}

export type ApiKeyCheck =
  | { ok: true; context: McpKeyContext }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Vérifie une clé reçue par le serveur MCP : format, existence, non révoquée,
 * palier qui inclut le MCP. Client admin obligatoire (aucune session
 * utilisateur) : chaque requête suivante filtre elle-même sur l'organisation.
 */
export async function verifyApiKey(admin: SupabaseClient<Database>, token: string): Promise<ApiKeyCheck> {
  const invalid = { ok: false as const, status: 401 as const, error: 'Clé d’API invalide ou révoquée.' };
  if (!looksLikeApiKey(token)) return invalid;

  const hash = hashApiKey(token);
  const { data, error } = await admin
    .from('api_keys')
    .select('id, organization_id, key_hash, chatbot_ids, can_write, can_update, can_delete, can_configure, last_used_at, revoked_at, organizations!inner(plan, overage_mode)')
    .eq('key_hash', hash)
    .maybeSingle();
  if (error) {
    logWarn('mcp.key_lookup_failed', { error: error.message });
    return invalid;
  }
  // Comparaison à temps constant en plus de l'égalité SQL : rien à gagner à mesurer la réponse.
  if (!data || data.revoked_at || !timingSafeEqual(Buffer.from(data.key_hash), Buffer.from(hash))) return invalid;

  const org = Array.isArray(data.organizations) ? data.organizations[0] : data.organizations;
  if (!org || !MCP_ALLOWED_PLANS.includes(org.plan)) {
    return { ok: false, status: 403, error: 'Le serveur MCP est inclus à partir du palier Solo.' };
  }

  if (!data.last_used_at || Date.now() - new Date(data.last_used_at).getTime() > LAST_USED_REFRESH_MS) {
    // Attendue (une fonction serverless peut s'arrêter avant une promesse
    // laissée en suspens), mais un échec n'empêche pas la requête.
    const { error: updateError } = await admin
      .from('api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', data.id);
    if (updateError) logWarn('mcp.key_touch_failed', { keyId: data.id, error: updateError.message });
  }

  return {
    ok: true,
    context: {
      keyId: data.id,
      organizationId: data.organization_id,
      plan: org.plan,
      overageMode: org.overage_mode,
      chatbotIds: data.chatbot_ids,
      canWrite: data.can_write === true,
      canUpdate: data.can_update === true,
      canDelete: data.can_delete === true,
      canConfigure: data.can_configure === true,
    },
  };
}
