import type { SupabaseClient } from '@supabase/supabase-js';
import type * as z from 'zod/v4';
import type { Database, ChatbotUseCase } from '@/types/database';
import { getAdminClient } from '@/lib/supabase/admin';
import { parseBearer, verifyApiKey, type McpKeyContext } from '@/lib/mcp/apiKeys';
import { hitMcpRate } from '@/lib/mcp/writeJournal';
import { MCP_SEARCHES_PER_MINUTE, visibleCorpora } from '@/lib/mcp/server';
import { corpusTypeOf } from '@/lib/ai/corpusModels';
import { visibilityOf } from '@/lib/chat/corpusVisibility';
import { checkQuota } from '@/lib/billing/usage';
import { logWarn } from '@/lib/logger';
import { reportError } from '@/lib/reportError';

// API publique en lecture (roadmap V2 G12, guide : docs/api.md) : mêmes clés, mêmes corpus ouverts et même débit que le serveur MCP.

type Admin = SupabaseClient<Database>;
export type ApiErrorCode = 'unauthorized' | 'plan_required' | 'invalid_request' | 'corpus_not_found' | 'rate_limited' | 'quota_exceeded' | 'internal_error';

export interface ApiCorpus {
  id: string;
  name: string;
  useCase: ChatbotUseCase;
  type: ReturnType<typeof corpusTypeOf>;
  systemPromptTemplate: string;
  useDocuments: boolean;
}

/** Erreur prévue : son message est rendu tel quel au programme appelant. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly headers?: Record<string, string>
  ) {
    super(message);
  }
}

export function apiJson(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return Response.json(body, { status: init.status ?? 200, headers: { 'Cache-Control': 'no-store', ...init.headers } });
}

/** Vérifie la clé, lance le traitement et met toute erreur au même format. */
export async function withApiKey(
  request: Request,
  route: string,
  handler: (context: { admin: Admin; key: McpKeyContext }) => Promise<Response>
): Promise<Response> {
  try {
    const token = parseBearer(request.headers.get('authorization'));
    if (!token) throw new ApiError(401, 'unauthorized', 'En-tête « Authorization: Bearer <clé d’API> » requis.', { 'WWW-Authenticate': 'Bearer realm="corpus-ai-api"' });
    const admin = getAdminClient();
    const check = await verifyApiKey(admin, token);
    if (!check.ok) {
      logWarn('api.auth_rejected', { route, status: check.status });
      if (check.status === 403) throw new ApiError(403, 'plan_required', 'L’API est incluse à partir du palier Solo.');
      throw new ApiError(401, 'unauthorized', check.error, { 'WWW-Authenticate': 'Bearer realm="corpus-ai-api"' });
    }
    return await handler({ admin, key: check.context });
  } catch (err) {
    if (err instanceof ApiError) return apiJson({ error: { code: err.code, message: err.message } }, { status: err.status, headers: err.headers });
    reportError('api.request_failed', err, { route });
    return apiJson({ error: { code: 'internal_error', message: 'Erreur interne, réessayez dans un instant.' } }, { status: 500 });
  }
}

export async function readApiBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const raw = await request.json().catch(() => undefined);
  if (raw === undefined) throw new ApiError(400, 'invalid_request', 'Le corps de la requête doit être du JSON valide.');
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const field = issue.path.join('.');
  throw new ApiError(400, 'invalid_request', field ? `Champ « ${field} » absent ou invalide.` : 'Requête invalide.');
}

export async function listApiCorpora(admin: Admin, key: McpKeyContext): Promise<ApiCorpus[]> {
  const { data, error } = await admin
    .from('chatbots')
    .select('id, name, use_case, corpus_type, catalog_fields, system_prompt_template, use_documents')
    .eq('organization_id', key.organizationId)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    useCase: c.use_case,
    type: corpusTypeOf(c),
    systemPromptTemplate: c.system_prompt_template,
    useDocuments: c.use_documents,
  }));
  const open = new Set(visibleCorpora(rows, key.chatbotIds).map((c) => c.id));
  return rows.filter((c) => open.has(c.id));
}

export function describeCorpus(corpus: ApiCorpus): { id: string; name: string; type: string; visibility: string } {
  return { id: corpus.id, name: corpus.name, type: corpus.type, visibility: visibilityOf(corpus.useCase) };
}

/** Débit de la clé, corpus ouvert, puis crédits : tout ce qui précède une question payante. */
export async function prepareQuestion(admin: Admin, key: McpKeyContext, corpusId: string | undefined): Promise<ApiCorpus> {
  const limit = await hitMcpRate(admin, key.keyId, 'search', MCP_SEARCHES_PER_MINUTE);
  if (!limit.allowed) {
    const seconds = limit.retryAfterSeconds ?? 60;
    throw new ApiError(429, 'rate_limited', `Trop de requêtes, réessayez dans ${seconds} secondes.`, { 'Retry-After': String(seconds) });
  }
  const corpora = await listApiCorpora(admin, key);
  if (!corpusId && corpora.length > 1) throw new ApiError(400, 'invalid_request', 'Plusieurs corpus sont ouverts à cette clé : précisez « corpus_id » (GET /api/v1/corpora).');
  const corpus = corpusId ? corpora.find((c) => c.id === corpusId) : corpora[0];
  if (!corpus) throw new ApiError(404, 'corpus_not_found', 'Corpus inconnu, ou non ouvert à cette clé.');

  const { blocked } = await checkQuota(admin, { organizationId: key.organizationId, plan: key.plan, overageMode: key.overageMode });
  if (blocked) throw new ApiError(402, 'quota_exceeded', 'Quota de crédits du mois atteint pour cette organisation.');
  return corpus;
}
