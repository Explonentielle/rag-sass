import type { ConnectionProvider, ConnectorPermission } from '@/types/database';

// Fournisseurs de connexion OAuth (docs/roadmap.md item 80) : Google,
// Microsoft, Notion, Dropbox. Appels HTTP directs, sans SDK. Serveur
// uniquement.

export interface ProviderConfig {
  id: ConnectionProvider;
  label: string;
  clientId: string;
  clientSecret: string;
}

interface ProviderDef {
  label: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  authUrl: string;
  tokenUrl: string;
  /** Envoi des identifiants de l'application : dans le corps, ou en authentification Basic. */
  tokenAuth: 'body' | 'basic';
  /** Corps de la requête de jeton en JSON (Notion) plutôt qu'en formulaire. */
  tokenJson?: boolean;
  scopes: (permissions: ConnectorPermission[]) => string[];
  /** Droits réellement accordés, d'après les droits renvoyés avec le jeton. */
  granted: (scopes: string[], requested: ConnectorPermission[]) => ConnectorPermission[];
  extraAuthParams: Record<string, string>;
  /** Le jeton d'accès n'expire pas : il est stocké à la place d'un jeton de renouvellement (Notion). */
  permanentAccessToken?: boolean;
  revokeUrl?: (token: string) => string;
}

const PROVIDERS: Record<ConnectionProvider, ProviderDef> = {
  google: {
    label: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    tokenAuth: 'body',
    // drive.file : seulement les fichiers choisis par l'utilisateur ou créés
    // par l'application (droit non sensible), pour importer comme pour
    // enregistrer. calendar.freebusy : créneaux occupés, sans le détail des
    // événements. calendar.events : création de rendez-vous (droit sensible,
    // vérification de l'application par Google avant l'ouverture au public).
    scopes: (permissions) => [
      'openid',
      'email',
      ...(permissions.includes('files_read') || permissions.includes('files_write')
        ? ['https://www.googleapis.com/auth/drive.file']
        : []),
      ...(permissions.includes('calendar_read') ? ['https://www.googleapis.com/auth/calendar.freebusy'] : []),
      ...(permissions.includes('calendar_write') ? ['https://www.googleapis.com/auth/calendar.events'] : []),
    ],
    granted: (scopes, requested) => {
      const has = (suffix: string) => scopes.some((s) => s.endsWith(suffix));
      return requested.filter((p) =>
        p === 'files_read' || p === 'files_write'
          ? has('/auth/drive.file')
          : p === 'calendar_read'
            ? has('/auth/calendar.freebusy') || has('/auth/calendar.events')
            : has('/auth/calendar.events')
      );
    },
    extraAuthParams: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    revokeUrl: (token) => `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`,
  },
  microsoft: {
    label: 'Microsoft',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    tokenAuth: 'body',
    scopes: (permissions) => [
      'offline_access',
      'User.Read',
      ...(permissions.includes('files_write') ? ['Files.ReadWrite'] : permissions.includes('files_read') ? ['Files.Read'] : []),
      ...(permissions.includes('calendar_write')
        ? ['Calendars.ReadWrite']
        : permissions.includes('calendar_read')
          ? ['Calendars.Read']
          : []),
    ],
    granted: (scopes, requested) => {
      const lower = scopes.map((s) => s.toLowerCase());
      const has = (name: string) => lower.some((s) => s === name || s.endsWith(`/${name}`));
      return requested.filter((p) =>
        p === 'files_read'
          ? has('files.read') || has('files.readwrite')
          : p === 'files_write'
            ? has('files.readwrite')
            : p === 'calendar_read'
              ? has('calendars.read') || has('calendars.readwrite')
              : has('calendars.readwrite')
      );
    },
    extraAuthParams: { response_mode: 'query', prompt: 'select_account' },
  },
  notion: {
    label: 'Notion',
    clientIdEnv: 'NOTION_CLIENT_ID',
    clientSecretEnv: 'NOTION_CLIENT_SECRET',
    authUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    tokenAuth: 'basic',
    tokenJson: true,
    // Les pages accessibles sont choisies par l'utilisateur sur l'écran de
    // Notion ; lire et écrire sont des capacités fixées dans l'intégration,
    // les droits choisis ici restent donc appliqués par Corpus.ai.
    scopes: () => [],
    granted: (_scopes, requested) => requested,
    extraAuthParams: { owner: 'user' },
    permanentAccessToken: true,
  },
  dropbox: {
    label: 'Dropbox',
    clientIdEnv: 'DROPBOX_APP_KEY',
    clientSecretEnv: 'DROPBOX_APP_SECRET',
    authUrl: 'https://www.dropbox.com/oauth2/authorize',
    tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
    tokenAuth: 'body',
    scopes: (permissions) => [
      'account_info.read',
      'files.metadata.read',
      'files.content.read',
      ...(permissions.includes('files_write') ? ['files.content.write'] : []),
    ],
    granted: (scopes, requested) =>
      requested.filter((p) => (p === 'files_write' ? scopes.includes('files.content.write') : scopes.includes('files.content.read'))),
    extraAuthParams: { token_access_type: 'offline' },
    revokeUrl: () => 'https://api.dropboxapi.com/2/auth/token/revoke',
  },
};

export function isConnectionProvider(value: unknown): value is ConnectionProvider {
  return typeof value === 'string' && value in PROVIDERS;
}

export function providerLabel(provider: ConnectionProvider): string {
  return PROVIDERS[provider].label;
}

/** null tant que l'application n'est pas déclarée chez le fournisseur (variables absentes). */
export function getProviderConfig(provider: ConnectionProvider): ProviderConfig | null {
  const def = PROVIDERS[provider];
  const clientId = process.env[def.clientIdEnv];
  const clientSecret = process.env[def.clientSecretEnv];
  return clientId && clientSecret ? { id: provider, label: def.label, clientId, clientSecret } : null;
}

export function isPermanentToken(provider: ConnectionProvider): boolean {
  return !!PROVIDERS[provider].permanentAccessToken;
}

export function connectorRedirectUri(origin: string, provider: ConnectionProvider): string {
  return `${origin}/api/connectors/${provider}/callback`;
}

export function buildAuthUrl(
  config: ProviderConfig,
  redirectUri: string,
  state: string,
  permissions: ConnectorPermission[]
): string {
  const def = PROVIDERS[config.id];
  const scopes = def.scopes(permissions);
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
    ...(scopes.length ? { scope: scopes.join(' ') } : {}),
    ...def.extraAuthParams,
  });
  return `${def.authUrl}?${params.toString()}`;
}

export interface TokenSet {
  accessToken: string;
  refreshToken: string | null;
  scopes: string[];
  /** Informations renvoyées avec le jeton (Notion : nom de l'espace de travail). */
  raw: Record<string, unknown>;
}

async function postToken(config: ProviderConfig, body: Record<string, string>): Promise<TokenSet> {
  const def = PROVIDERS[config.id];
  const headers: Record<string, string> = {};
  const payload: Record<string, string> = { ...body };
  if (def.tokenAuth === 'basic') {
    headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`;
  } else {
    payload.client_id = config.clientId;
    payload.client_secret = config.clientSecret;
  }
  headers['Content-Type'] = def.tokenJson ? 'application/json' : 'application/x-www-form-urlencoded';

  const res = await fetch(def.tokenUrl, {
    method: 'POST',
    headers,
    body: def.tokenJson ? JSON.stringify(payload) : new URLSearchParams(payload).toString(),
    cache: 'no-store',
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`${config.id} token endpoint ${res.status}: ${detail.slice(0, 300)}`);
  }
  const json = (await res.json()) as Record<string, unknown>;
  const scope = typeof json.scope === 'string' ? json.scope : '';
  return {
    accessToken: String(json.access_token ?? ''),
    refreshToken: typeof json.refresh_token === 'string' ? json.refresh_token : null,
    scopes: scope ? scope.split(/[ ,]+/).filter(Boolean) : [],
    raw: json,
  };
}

/**
 * Droits accordés par le fournisseur parmi ceux demandés. Sans liste de
 * droits dans la réponse (rare), on s'en tient à ceux demandés : le
 * fournisseur refusera de toute façon un appel non autorisé.
 */
export function grantedPermissions(
  provider: ConnectionProvider,
  scopes: string[],
  requested: ConnectorPermission[]
): ConnectorPermission[] {
  return scopes.length ? PROVIDERS[provider].granted(scopes, requested) : requested;
}

export function exchangeCode(config: ProviderConfig, code: string, redirectUri: string): Promise<TokenSet> {
  return postToken(config, { grant_type: 'authorization_code', code, redirect_uri: redirectUri });
}

export function refreshAccessToken(config: ProviderConfig, refreshToken: string): Promise<TokenSet> {
  return postToken(config, { grant_type: 'refresh_token', refresh_token: refreshToken });
}

/** Libellé du compte connecté, affiché sur la page Connecteurs. */
export async function fetchAccountLabel(provider: ConnectionProvider, tokens: TokenSet): Promise<string | null> {
  try {
    if (provider === 'notion') {
      const workspace = tokens.raw.workspace_name;
      return typeof workspace === 'string' ? `Espace « ${workspace} »` : 'Notion';
    }
    if (provider === 'google') {
      const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
        cache: 'no-store',
      });
      const body = (await res.json()) as { email?: unknown };
      return typeof body.email === 'string' ? body.email : null;
    }
    if (provider === 'microsoft') {
      const res = await fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName', {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
        cache: 'no-store',
      });
      const body = (await res.json()) as { mail?: unknown; userPrincipalName?: unknown };
      return typeof body.mail === 'string' ? body.mail : typeof body.userPrincipalName === 'string' ? body.userPrincipalName : null;
    }
    const res = await fetch('https://api.dropboxapi.com/2/users/get_current_account', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
      cache: 'no-store',
    });
    const body = (await res.json()) as { email?: unknown };
    return typeof body.email === 'string' ? body.email : null;
  } catch {
    return null;
  }
}

/** Révoque l'autorisation chez le fournisseur, au mieux : sans effet si non pris en charge. */
export async function revokeToken(provider: ConnectionProvider, token: string): Promise<void> {
  const url = PROVIDERS[provider].revokeUrl?.(token);
  if (!url) return;
  await fetch(url, {
    method: 'POST',
    headers: provider === 'dropbox' ? { Authorization: `Bearer ${token}` } : undefined,
    cache: 'no-store',
  }).catch(() => undefined);
}
