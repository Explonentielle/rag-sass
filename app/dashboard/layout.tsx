import Link from 'next/link';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser, getUserOrgs } from '@/lib/org';
import DashboardShell from '@/components/DashboardShell';
import { SIDEBAR_COLLAPSED_COOKIE } from '@/lib/sidebarPrefs';
import { isTaskOverdue, todayInParis } from '@/lib/tasks/taskDates';
import { logWarn } from '@/lib/logger';

const RECENT_CORPUS_COUNT = 5;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const user = await getSessionUser();
  const org = await getCurrentOrg();

  if (!org) {
    // No organization yet: full-bleed centered onboarding, no sidebar/nav to
    // pages that assume an org exists.
    return <div className="min-h-screen bg-slate-50">{children}</div>;
  }

  // Pastille « en retard » et corpus récents de la barre latérale : un échec
  // ne doit jamais empêcher l'affichage du dashboard, il retombe sur du vide.
  const [orgs, dueResult, corpusResult, billingResult] = await Promise.all([
    getUserOrgs(),
    supabase
      .from('tasks')
      .select('due_date, due_time')
      .eq('organization_id', org.id)
      .eq('status', 'pending')
      .lte('due_date', todayInParis()),
    supabase
      .from('chatbots')
      .select('id, name')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false })
      .limit(RECENT_CORPUS_COUNT),
    supabase.from('organizations').select('stripe_subscription_status').eq('id', org.id).maybeSingle(),
  ]);
  if (dueResult.error) logWarn('dashboard_layout.overdue_failed', { orgId: org.id, error: dueResult.error.message });
  if (corpusResult.error) logWarn('dashboard_layout.corpus_failed', { orgId: org.id, error: corpusResult.error.message });

  // Paiement refusé : Stripe relance, le palier reste actif jusqu'à l'abandon (webhook Stripe).
  const paymentFailed = ['past_due', 'unpaid'].includes(billingResult.data?.stripe_subscription_status ?? '');
  const overdueTasks = (dueResult.data ?? []).filter((t) => isTaskOverdue(t.due_date, t.due_time)).length;

  return (
    <DashboardShell
      orgs={orgs}
      currentOrgId={org.id}
      userEmail={user?.email}
      initialCollapsed={(await cookies()).get(SIDEBAR_COLLAPSED_COOKIE)?.value === '1'}
      overdueTasks={overdueTasks}
      recentCorpus={corpusResult.data ?? []}
    >
      {paymentFailed && (
        <p role="alert" className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          Le dernier paiement de votre abonnement a échoué. Mettez à jour votre moyen de paiement depuis{' '}
          <Link href="/dashboard/plan" className="font-semibold underline">
            Abonnement
          </Link>
          , « Gérer mon abonnement » : sans paiement, l’organisation repassera au palier Gratuit.
        </p>
      )}
      {children}
    </DashboardShell>
  );
}
