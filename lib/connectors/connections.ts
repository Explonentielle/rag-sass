import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConnectionProvider, ConnectorPermission, Database } from '@/types/database';
import { decryptText, encryptText } from '@/lib/crypto';
import { getProviderConfig, isPermanentToken, providerLabel, refreshAccessToken, revokeToken } from '@/lib/connectors/oauthProviders';
import { UserFacingError } from '@/lib/userErrors';
import { permissionLabel } from '@/lib/connectors/connectorPermissions';
import { logWarn } from '@/lib/logger';

// Comptes connectés d'une organisation (docs/roadmap.md item 80). Le jeton
// stocké (renouvellement, ou accès permanent pour Notion) est chiffré et ne
// se lit qu'avec la clé de service. Serveur uniquement.

type Client = SupabaseClient<Database>;

export function reconnectMessage(provider: ConnectionProvider): string {
  return `La connexion à ${providerLabel(provider)} a expiré ou a été retirée. Reconnectez le compte depuis la page Connecteurs.`;
}

/**
 * Jeton d'accès frais pour un fournisseur connecté à l'organisation, refusé si
 * l'administrateur n'a pas autorisé `permission` pour ce compte (page
 * Connecteurs, docs/roadmap.md item 83).
 */
export async function getAccessToken(
  admin: Client,
  organizationId: string,
  provider: ConnectionProvider,
  permission: ConnectorPermission
): Promise<string> {
  const config = getProviderConfig(provider);
  if (!config) throw new UserFacingError(`La connexion à ${providerLabel(provider)} n'est pas encore disponible.`);

  const { data: connection, error } = await admin
    .from('connections')
    .select('id, refresh_token, permissions')
    .eq('organization_id', organizationId)
    .eq('provider', provider)
    .maybeSingle();
  if (error) throw new Error(`connections lookup failed: ${error.message}`);
  if (!connection) {
    throw new UserFacingError(`Aucun compte ${providerLabel(provider)} connecté. Connectez-en un depuis la page Connecteurs.`);
  }
  if (!connection.permissions.includes(permission)) {
    throw new UserFacingError(
      `Le droit « ${permissionLabel(provider, permission)} » n'est pas autorisé pour le compte ${providerLabel(provider)}. Un administrateur peut l'ajouter depuis la page Connecteurs.`
    );
  }

  const secret = decryptText(connection.refresh_token);
  if (isPermanentToken(provider)) return secret;

  try {
    const tokens = await refreshAccessToken(config, secret);
    // Microsoft renouvelle aussi le jeton de renouvellement à chaque usage.
    if (tokens.refreshToken && tokens.refreshToken !== secret) {
      await admin
        .from('connections')
        .update({ refresh_token: encryptText(tokens.refreshToken) })
        .eq('id', connection.id);
    }
    return tokens.accessToken;
  } catch (err) {
    logWarn('connections.refresh_failed', { provider, organizationId, error: err instanceof Error ? err.message : String(err) });
    throw new UserFacingError(reconnectMessage(provider));
  }
}

/** Révoque l'autorisation chez le fournisseur puis supprime le compte connecté. */
export async function disconnect(admin: Client, organizationId: string, provider: ConnectionProvider): Promise<void> {
  const { data: connection } = await admin
    .from('connections')
    .select('id, refresh_token')
    .eq('organization_id', organizationId)
    .eq('provider', provider)
    .maybeSingle();
  if (!connection) return;

  // Au mieux : même si le fournisseur ne répond pas, le jeton est supprimé chez nous.
  try {
    const secret = decryptText(connection.refresh_token);
    if (provider === 'dropbox') {
      const config = getProviderConfig(provider);
      const access = config ? (await refreshAccessToken(config, secret)).accessToken : '';
      await revokeToken(provider, access);
    } else {
      await revokeToken(provider, secret);
    }
  } catch {
    // ignoré
  }

  const { error } = await admin.from('connections').delete().eq('id', connection.id);
  if (error) throw new Error(`connections delete failed: ${error.message}`);
}

export interface ConnectionSummary {
  provider: ConnectionProvider;
  accountEmail: string | null;
  permissions: ConnectorPermission[];
}

/** Fournisseurs connectés, avec les droits autorisés, pour l'organisation. */
export async function listConnections(supabase: Client, organizationId: string): Promise<ConnectionSummary[]> {
  const { data } = await supabase
    .from('connections')
    .select('provider, account_email, permissions')
    .eq('organization_id', organizationId);
  return (data ?? []).map((c) => ({ provider: c.provider, accountEmail: c.account_email, permissions: c.permissions ?? [] }));
}

/** Retire des droits sans repasser par le fournisseur (en ajouter demande une nouvelle autorisation). */
export async function restrictPermissions(
  admin: Client,
  organizationId: string,
  provider: ConnectionProvider,
  permissions: ConnectorPermission[]
): Promise<ConnectorPermission[]> {
  const { data: connection } = await admin
    .from('connections')
    .select('id, permissions')
    .eq('organization_id', organizationId)
    .eq('provider', provider)
    .maybeSingle();
  if (!connection) throw new UserFacingError(`Aucun compte ${providerLabel(provider)} connecté.`);
  const next = connection.permissions.filter((p: ConnectorPermission) => permissions.includes(p));
  if (next.length === 0) throw new UserFacingError('Gardez au moins un droit, ou déconnectez le compte.');
  const { error } = await admin.from('connections').update({ permissions: next }).eq('id', connection.id);
  if (error) throw new Error(`connections update failed: ${error.message}`);
  return next;
}
