import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { describeDbError } from '@/lib/userErrors';
import { logWarn } from '@/lib/logger';
import { PENDING_ORG_NAME_KEY, pendingOrgName } from '@/lib/auth/signupForm';

export type PendingOrgResult =
  | { status: 'none' }
  | { status: 'created' }
  | { status: 'failed'; name: string; error: string };

/**
 * Crée l'organisation dont le nom a été saisi à l'inscription par email (roadmap V2 P6.20) : avec la confirmation
 * d'email, signUp ne renvoie pas de session et la création attend le premier accès au tableau de bord. Même chemin
 * que CreateOrgForm (fonction create_organization, avec sa limite de 5 organisations), appelé avec la session de
 * l'utilisateur. Sans nom enregistré (inscription Google, ancien compte), rien n'est fait.
 */
export async function createPendingOrg(
  supabase: SupabaseClient<Database>,
  user: Pick<User, 'id' | 'user_metadata'> | null
): Promise<PendingOrgResult> {
  const name = pendingOrgName(user?.user_metadata);
  if (!user || !name) return { status: 'none' };

  const { error } = await supabase.rpc('create_organization', { org_name: name });
  if (error) {
    logWarn('org.pending_create_failed', { userId: user.id, code: error.code });
    return { status: 'failed', name, error: describeDbError(error) };
  }

  // Sinon, quitter plus tard sa dernière organisation en recréerait une à ce nom sans rien demander.
  const { error: clearError } = await supabase.auth.updateUser({ data: { [PENDING_ORG_NAME_KEY]: null } });
  if (clearError) logWarn('org.pending_clear_failed', { userId: user.id, error: clearError.message });
  return { status: 'created' };
}
