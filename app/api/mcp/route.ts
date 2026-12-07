import { createMcpHandler } from '@modelcontextprotocol/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { parseBearer, verifyApiKey } from '@/lib/mcp/apiKeys';
import { buildMcpServer } from '@/lib/mcp/server';
import { logWarn } from '@/lib/logger';
import { reportError } from '@/lib/reportError';

// Point d'entrée MCP (docs/roadmap.md item 97, guide : docs/mcp.md). Transport
// HTTP « streamable » sans état : une instance de serveur par requête, rien à
// garder entre deux appels (adapté au serverless). Le SDK sert les deux
// époques du protocole : 2026-07-28 et, en repli sans état, les clients de
// 2025 (GET et DELETE y répondent 405, normal sans session).
// Authentification : `Authorization: Bearer corpus_...`, clé créée dans
// Connecteurs > Vos corpus dans vos assistants IA. Pas d'OAuth pour l'instant (Claude Desktop, Claude
// Code, Cursor et n8n acceptent un en-tête ; ChatGPT et claude.ai web
// exigeraient OAuth, prévu plus tard).

// Une recherche prend quelques secondes ; l'indexation d'un ajout (item 99) se poursuit après la réponse, comme un envoi de fichier.
export const maxDuration = 300;

function unauthorized(message: string, status: 401 | 403) {
  return Response.json(
    { error: message },
    { status, headers: status === 401 ? { 'WWW-Authenticate': 'Bearer realm="corpus-ai-mcp"' } : undefined }
  );
}

async function handle(request: Request): Promise<Response> {
  const token = parseBearer(request.headers.get('authorization'));
  if (!token) return unauthorized('En-tête Authorization: Bearer <clé d’API> requis.', 401);

  const admin = getAdminClient();
  const check = await verifyApiKey(admin, token);
  if (!check.ok) {
    logWarn('mcp.auth_rejected', { status: check.status });
    return unauthorized(check.error, check.status);
  }

  const handler = createMcpHandler(() => buildMcpServer(admin, check.context), {
    onerror: (err) => reportError('mcp.handler_error', err, { organizationId: check.context.organizationId, keyId: check.context.keyId }),
  });
  return handler.fetch(request);
}

export { handle as GET, handle as POST, handle as DELETE };
