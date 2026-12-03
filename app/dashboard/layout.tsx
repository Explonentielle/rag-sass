import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getUserOrgs } from '@/lib/org';
import DashboardShell from '@/components/DashboardShell';
import { SIDEBAR_COLLAPSED_COOKIE } from '@/lib/sidebarPrefs';
import { isTaskOverdue, todayInParis } from '@/lib/tasks/taskDates';
import { logWarn } from '@/lib/logger';

const RECENT_CORPUS_COUNT = 5;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const org = await getCurrentOrg();

  if (!org) {
    // No organization yet: full-bleed centered onboarding, no sidebar/nav to
    // pages that assume an org exists.
    return <div className="min-h-screen bg-slate-50">{children}</div>;
  }

  // Pastille « en retard » et corpus récents de la barre latérale : un échec
  // ne doit jamais empêcher l'affichage du dashboard, il retombe sur du vide.
  const [orgs, dueResult, corpusResult] = await Promise.all([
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
  ]);
  if (dueResult.error) logWarn('dashboard_layout.overdue_failed', { orgId: org.id, error: dueResult.error.message });
  if (corpusResult.error) logWarn('dashboard_layout.corpus_failed', { orgId: org.id, error: corpusResult.error.message });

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
      {children}
    </DashboardShell>
  );
}
