import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { logError } from '@/lib/logger';
import { reportDbError } from '@/lib/reportError';
import type { OrgRole } from '@/types/database';

async function getMembership(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  userId: string
) {
  const { data } = await supabase
    .from('users_organizations')
    .select('role')
    .eq('organization_id', orgId)
    .eq('user_id', userId)
    .maybeSingle();
  return data?.role as OrgRole | undefined;
}

async function countOwners(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string) {
  const { count } = await supabase
    .from('users_organizations')
    .select('user_id', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .eq('role', 'owner');
  return count ?? 0;
}

/** Change a member's role. Only an owner can grant/revoke the owner role
 * itself (an admin can only move someone between admin/member) — otherwise
 * an admin could self-escalate by promoting themselves to owner. Always
 * keeps at least one owner. */
export async function PATCH(
  request: Request,
  { params: paramsPromise }: { params: Promise<{ id: string; userId: string }> }
) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const callerRole = await getMembership(supabase, params.id, user.id);
  if (callerRole !== 'owner' && callerRole !== 'admin') {
    return NextResponse.json(
      { error: 'Seuls les propriétaires/administrateurs peuvent changer un rôle.' },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const role: OrgRole | undefined = body?.role;
  if (role !== 'owner' && role !== 'admin' && role !== 'member') {
    return NextResponse.json({ error: 'role doit être owner, admin ou member.' }, { status: 400 });
  }

  const targetRole = await getMembership(supabase, params.id, params.userId);
  if (!targetRole) {
    return NextResponse.json({ error: 'Membre introuvable.' }, { status: 404 });
  }

  const touchesOwnerRole = role === 'owner' || targetRole === 'owner';
  if (touchesOwnerRole && callerRole !== 'owner') {
    return NextResponse.json(
      { error: 'Seul un propriétaire peut attribuer ou retirer le rôle propriétaire.' },
      { status: 403 }
    );
  }

  if (targetRole === 'owner' && role !== 'owner') {
    const owners = await countOwners(supabase, params.id);
    if (owners <= 1) {
      return NextResponse.json(
        {
          error:
            "Impossible : c'est le dernier propriétaire de l'organisation. Attribuez le rôle à quelqu'un d'autre d'abord.",
        },
        { status: 409 }
      );
    }
  }

  const { error } = await supabase
    .from('users_organizations')
    .update({ role })
    .eq('organization_id', params.id)
    .eq('user_id', params.userId);

  if (error) {
    const { message } = reportDbError('organization_members.role_update_failed', error, {
      organizationId: params.id,
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

/** Remove a member from the organization — either an owner/admin removing
 * someone else, or a member removing themselves ("leave org"). Always keeps
 * at least one owner. */
export async function DELETE(
  _request: Request,
  { params: paramsPromise }: { params: Promise<{ id: string; userId: string }> }
) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const callerRole = await getMembership(supabase, params.id, user.id);
  if (!callerRole) {
    return NextResponse.json({ error: "Vous n'appartenez pas à cette organisation." }, { status: 403 });
  }

  const isSelf = user.id === params.userId;
  if (!isSelf && callerRole !== 'owner' && callerRole !== 'admin') {
    return NextResponse.json(
      { error: 'Seuls les propriétaires/administrateurs peuvent retirer un membre.' },
      { status: 403 }
    );
  }

  const targetRole = await getMembership(supabase, params.id, params.userId);
  if (!targetRole) {
    return NextResponse.json({ error: 'Membre introuvable.' }, { status: 404 });
  }

  if (targetRole === 'owner' && !isSelf && callerRole !== 'owner') {
    return NextResponse.json(
      { error: 'Seul un propriétaire peut retirer un autre propriétaire.' },
      { status: 403 }
    );
  }

  if (targetRole === 'owner') {
    const owners = await countOwners(supabase, params.id);
    if (owners <= 1) {
      return NextResponse.json(
        {
          error: isSelf
            ? "Vous êtes le dernier propriétaire, attribuez le rôle à quelqu'un d'autre avant de quitter, ou supprimez l'organisation."
            : "Impossible : c'est le dernier propriétaire de l'organisation.",
        },
        { status: 409 }
      );
    }
  }

  // `.select()` on the delete so we get back the row(s) actually removed —
  // without it, a DELETE that RLS silently filters down to zero matching
  // rows returns no error at all (not a violation, just "nothing matched"),
  // so this would otherwise report success while quietly deleting nothing.
  const { data: deleted, error } = await supabase
    .from('users_organizations')
    .delete()
    .eq('organization_id', params.id)
    .eq('user_id', params.userId)
    .select('user_id');

  if (error) {
    const { message } = reportDbError('organization_members.remove_failed', error, {
      organizationId: params.id,
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!deleted || deleted.length === 0) {
    // Technical detail (likely an overly strict RLS policy) stays in the
    // server logs — a visitor-facing error should never mention internal
    // implementation details like a database policy name.
    logError('organization_members.delete_no_row_matched', {
      organizationId: params.id,
      targetUserId: params.userId,
      callerRole,
    });
    return NextResponse.json(
      { error: 'Erreur lors du retrait du membre. Réessayez, ou contactez le support si ça persiste.' },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true });
}
