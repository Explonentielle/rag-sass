import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getCurrentOrg } from '@/lib/org';
import { acceptsInterest, CONNECTORS } from '@/lib/connectors/connectors';
import { sendEmail } from '@/lib/email';
import { reportDbError } from '@/lib/reportError';
import { logWarn } from '@/lib/logger';

// « Je suis intéressé » sur un connecteur pas encore disponible : enregistré
// en base pour prioriser, avec un email récapitulatif à l'équipe produit
// (PRODUCT_OWNER_EMAIL) à chaque nouvelle demande.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const org = await getCurrentOrg();
  if (!org) return NextResponse.json({ error: 'Aucune organisation active.' }, { status: 400 });

  const body = await request.json().catch(() => null);
  const connector = typeof body?.connector === 'string' ? body.connector : '';
  const interested = body?.interested !== false;
  if (!acceptsInterest(connector)) {
    return NextResponse.json({ error: 'Connecteur inconnu.' }, { status: 400 });
  }

  if (!interested) {
    const { error } = await supabase
      .from('connector_interests')
      .delete()
      .eq('organization_id', org.id)
      .eq('connector', connector);
    if (error) {
      const { message } = reportDbError('connector_interest.delete_failed', error, { orgId: org.id });
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ interested: false });
  }

  const { error } = await supabase
    .from('connector_interests')
    .upsert({ organization_id: org.id, user_id: user.id, connector }, { onConflict: 'organization_id,connector', ignoreDuplicates: true });
  if (error) {
    const { message } = reportDbError('connector_interest.insert_failed', error, { orgId: org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  await sendInterestRecap(org.name, connector).catch((err) =>
    logWarn('connector_interest.recap_failed', { error: err instanceof Error ? err.message : String(err) })
  );

  return NextResponse.json({ interested: true });
}

async function sendInterestRecap(orgName: string, connector: string): Promise<void> {
  const to = process.env.PRODUCT_OWNER_EMAIL;
  if (!to) return;

  const { data, error } = await getAdminClient().from('connector_interests').select('connector');
  if (error) throw new Error(error.message);

  const counts = new Map<string, number>();
  for (const row of data ?? []) counts.set(row.connector, (counts.get(row.connector) ?? 0) + 1);
  const lines = CONNECTORS.filter((c) => counts.has(c.id))
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
    .map((c) => `- ${c.name} : ${counts.get(c.id)} organisation${(counts.get(c.id) ?? 0) > 1 ? 's' : ''}`);
  const name = CONNECTORS.find((c) => c.id === connector)?.name ?? connector;

  await sendEmail({
    to,
    subject: `Connecteur demandé : ${name}`,
    body: `${orgName} est intéressée par le connecteur ${name}.\n\nDemandes en cours, toutes organisations :\n${lines.join('\n')}`,
  });
}
