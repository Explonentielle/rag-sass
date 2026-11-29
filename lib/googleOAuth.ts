import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { decryptText } from '@/lib/crypto';
import { UserFacingError } from '@/lib/userErrors';

// Connexion à un compte Google (docs/roadmap.md item 80), par appels HTTP
// directs aux points d'accès OAuth de Google, sans dépendance.
//
// Droit demandé : `drive.file`, qui ne donne accès qu'aux fichiers que
// l'utilisateur choisit lui-même dans le sélecteur Google. C'est un droit
// « non sensible » : pas d'audit de sécurité Google, et l'application peut
// passer en production sans vérification longue (voir docs/deployment.md).

export const GOOGLE_SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.file'];

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
}

/** null tant que le projet Google Cloud n'est pas configuré (variables d'environnement absentes). */
export function getGoogleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function googleRedirectUri(origin: string): string {
  return `${origin}/api/connectors/google/callback`;
}

export function buildGoogleAuthUrl(config: GoogleConfig, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    // offline + consent : Google renvoie un jeton de renouvellement à chaque
    // connexion, nécessaire pour relire les fichiers sans l'utilisateur.
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

async function postToken(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
    cache: 'no-store',
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Google token endpoint ${res.status}: ${detail.slice(0, 300)}`);
  }
  return (await res.json()) as TokenResponse;
}

export async function exchangeGoogleCode(config: GoogleConfig, code: string, redirectUri: string): Promise<TokenResponse> {
  return postToken({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
}

export async function fetchGoogleEmail(accessToken: string): Promise<string | null> {
  const res = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
  if (!res.ok) return null;
  const body = (await res.json()) as { email?: unknown };
  return typeof body.email === 'string' ? body.email : null;
}

export async function revokeGoogleToken(token: string): Promise<void> {
  await fetch(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, { method: 'POST', cache: 'no-store' });
}

/** Message affiché quand le compte Google doit être reconnecté. */
export const GOOGLE_RECONNECT_MESSAGE =
  'La connexion à Google a expiré ou a été retirée. Reconnectez votre compte depuis la page Connecteurs.';

/**
 * Jeton d'accès frais pour l'organisation, à partir du jeton de
 * renouvellement chiffré. `admin` : client avec la clé de service, seul à
 * pouvoir lire la colonne du jeton.
 */
export async function getGoogleAccessToken(
  admin: SupabaseClient<Database>,
  organizationId: string
): Promise<string> {
  const config = getGoogleConfig();
  if (!config) throw new UserFacingError("La connexion à Google n'est pas encore disponible.");

  const { data: connection, error } = await admin
    .from('connections')
    .select('refresh_token')
    .eq('organization_id', organizationId)
    .eq('provider', 'google')
    .maybeSingle();
  if (error) throw new Error(`connections lookup failed: ${error.message}`);
  if (!connection) throw new UserFacingError('Aucun compte Google connecté. Connectez-en un depuis la page Connecteurs.');

  try {
    const token = await postToken({
      refresh_token: decryptText(connection.refresh_token),
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'refresh_token',
    });
    return token.access_token;
  } catch {
    throw new UserFacingError(GOOGLE_RECONNECT_MESSAGE);
  }
}
