import { getCurrentOrg, type CurrentOrg } from '@/lib/org';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/plans';

// Contrôles communs aux routes des connecteurs : organisation active, palier,
// et rôle (brancher ou débrancher un compte est réservé aux owners/admins).

export type ConnectorAccess = { ok: true; org: CurrentOrg } | { ok: false; status: number; error: string };

export async function checkConnectorAccess(options: { manage: boolean }): Promise<ConnectorAccess> {
  const org = await getCurrentOrg();
  if (!org) return { ok: false, status: 400, error: 'Aucune organisation active.' };
  if (!CONNECTORS_ALLOWED_PLANS.includes(org.plan)) {
    return { ok: false, status: 403, error: 'Les connecteurs sont disponibles à partir du palier Solo.' };
  }
  if (options.manage && org.role === 'member') {
    return {
      ok: false,
      status: 403,
      error: "Seuls les administrateurs de l'organisation peuvent connecter ou déconnecter un compte.",
    };
  }
  return { ok: true, org };
}

/** Adresse publique de l'application, pour l'adresse de retour OAuth. */
export function appOrigin(request: Request): string {
  return process.env.APP_URL?.replace(/\/$/, '') || new URL(request.url).origin;
}

/** Cookie qui porte le jeton anti-falsification de la connexion Google. */
export const GOOGLE_STATE_COOKIE = 'google_oauth_state';
