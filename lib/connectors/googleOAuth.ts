import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getAccessToken } from '@/lib/connectors/connections';
import { getProviderConfig } from '@/lib/connectors/oauthProviders';

// Raccourcis Google conservés pour le connecteur Drive (sélecteur Google,
// import, mise à jour quotidienne). La connexion elle-même passe par le cadre
// commun : lib/connectors/oauthProviders.ts et lib/connectors/connections.ts.

/** null tant que le projet Google Cloud n'est pas configuré. */
export function getGoogleConfig() {
  return getProviderConfig('google');
}

export function getGoogleAccessToken(admin: SupabaseClient<Database>, organizationId: string): Promise<string> {
  return getAccessToken(admin, organizationId, 'google', 'files_read');
}
