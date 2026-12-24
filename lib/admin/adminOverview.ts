import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatbotUseCase, Database, OrgPlan } from '@/types/database';
import { allRows } from '@/lib/supabase/allRows';
import { loadChatbotStats, type QuestionCount } from '@/lib/chat/chatbotStats';
import { logWarn } from '@/lib/logger';

// Vue d'ensemble de la plateforme pour l'administration (roadmap V2 P6.25). Lue avec le client admin : toutes les
// organisations. Des chiffres seulement ; le texte des questions sans réponse n'est chargé que pour les
// organisations qui l'ont autorisé (organizations.support_access, migration 0074), et chaque lecture est journalisée.

type Admin = SupabaseClient<Database>;

export const OVERVIEW_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface CorpusOverview {
  id: string;
  name: string;
  questions: number;
  unanswered: number;
  /** Texte des questions sans réponse : seulement si l'organisation l'autorise. */
  unansweredQuestions: QuestionCount[] | null;
  documentErrors: number;
}

export interface OrgOverview {
  id: string;
  name: string;
  plan: OrgPlan;
  createdAt: string;
  supportAccess: boolean;
  credits: number;
  questions: number;
  corpora: CorpusOverview[];
}

export interface AdminOverview {
  since: string;
  organizations: OrgOverview[];
  totals: { organizations: number; activeOrganizations: number; newOrganizations: number; questions: number; unanswered: number; credits: number };
  /** Questions par jour sur la période, la plus ancienne en premier. */
  daily: { date: string; questions: number }[];
  failedImports: { organization: string; corpus: string; at: string; message: string }[];
}

interface UsageRow {
  organization_id: string;
  chatbot_id: string | null;
  kind: string;
  credits: number | string | null;
}

/** Agrégats des événements d'usage : questions par corpus et par jour, crédits par organisation. */
export function summarizeUsage(rows: (UsageRow & { created_at: string })[]) {
  const questionsByCorpus = new Map<string, number>();
  const questionsByOrg = new Map<string, number>();
  const creditsByOrg = new Map<string, number>();
  const questionsByDay = new Map<string, number>();
  for (const row of rows) {
    creditsByOrg.set(row.organization_id, (creditsByOrg.get(row.organization_id) ?? 0) + (Number(row.credits) || 0));
    if (row.kind !== 'question') continue;
    if (row.chatbot_id) questionsByCorpus.set(row.chatbot_id, (questionsByCorpus.get(row.chatbot_id) ?? 0) + 1);
    questionsByOrg.set(row.organization_id, (questionsByOrg.get(row.organization_id) ?? 0) + 1);
    const day = row.created_at.slice(0, 10);
    questionsByDay.set(day, (questionsByDay.get(day) ?? 0) + 1);
  }
  return { questionsByCorpus, questionsByOrg, creditsByOrg, questionsByDay };
}

export async function loadAdminOverview(admin: Admin, adminUserId: string, now: Date = new Date()): Promise<AdminOverview> {
  const since = new Date(now.getTime() - OVERVIEW_DAYS * MS_PER_DAY).toISOString();

  const [orgsResult, corporaResult, usage, errorDocs, importsResult] = await Promise.all([
    admin.from('organizations').select('*').order('created_at', { ascending: false }),
    admin.from('chatbots').select('id, name, organization_id, use_case').order('created_at', { ascending: false }),
    allRows<UsageRow & { created_at: string }>((from, to) =>
      admin
        .from('usage_events')
        .select('organization_id, chatbot_id, kind, credits, created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: true })
        .range(from, to)
    ),
    allRows<{ chatbot_id: string }>((from, to) =>
      admin.from('documents').select('chatbot_id').eq('status', 'error').order('id').range(from, to)
    ),
    admin
      .from('import_jobs')
      .select('chatbot_id, error_message, finished_at, created_at')
      .eq('status', 'error')
      .gte('created_at', new Date(now.getTime() - 7 * MS_PER_DAY).toISOString())
      .order('created_at', { ascending: false })
      .limit(20),
  ]);
  if (orgsResult.error) throw new Error(`Organisations : ${orgsResult.error.message}`);
  if (corporaResult.error) throw new Error(`Corpus : ${corporaResult.error.message}`);
  if (usage.error) logWarn('admin_overview.usage_partial', { error: usage.error });

  const orgs = orgsResult.data ?? [];
  const corpora = (corporaResult.data ?? []) as { id: string; name: string; organization_id: string; use_case: ChatbotUseCase }[];
  const { questionsByCorpus, questionsByOrg, creditsByOrg, questionsByDay } = summarizeUsage(usage.rows);
  const errorsByCorpus = new Map<string, number>();
  for (const d of errorDocs.rows) errorsByCorpus.set(d.chatbot_id, (errorsByCorpus.get(d.chatbot_id) ?? 0) + 1);
  const allowed = new Set(orgs.filter((o) => o.support_access).map((o) => o.id));

  // Questions sans réponse : calculées seulement pour les corpus qui ont eu des questions sur la période.
  const asked = corpora.filter((c) => (questionsByCorpus.get(c.id) ?? 0) > 0);
  const stats = await Promise.all(
    asked.map((c) =>
      loadChatbotStats(admin, c.id, { visitorsOnly: c.use_case === 'site_widget', days: OVERVIEW_DAYS }).catch((err) => {
        logWarn('admin_overview.stats_failed', { chatbotId: c.id, error: err instanceof Error ? err.message : String(err) });
        return null;
      })
    )
  );
  const statsByCorpus = new Map(asked.map((c, i) => [c.id, stats[i]]));

  const organizations: OrgOverview[] = orgs.map((o) => ({
    id: o.id,
    name: o.name,
    plan: o.plan,
    createdAt: o.created_at,
    supportAccess: o.support_access === true,
    credits: Math.round((creditsByOrg.get(o.id) ?? 0) * 10) / 10,
    questions: questionsByOrg.get(o.id) ?? 0,
    corpora: corpora
      .filter((c) => c.organization_id === o.id)
      .map((c) => {
        const s = statsByCorpus.get(c.id);
        return {
          id: c.id,
          name: c.name,
          questions: questionsByCorpus.get(c.id) ?? 0,
          unanswered: s?.unansweredQuestions ?? 0,
          unansweredQuestions: allowed.has(o.id) && s ? s.unanswered : null,
          documentErrors: errorsByCorpus.get(c.id) ?? 0,
        };
      }),
  }));

  // Trace de chaque lecture du texte, par organisation (preuve du respect de l'autorisation).
  const viewed = organizations.filter((o) => o.corpora.some((c) => (c.unansweredQuestions?.length ?? 0) > 0));
  if (viewed.length > 0) {
    const { error } = await admin
      .from('admin_access_log')
      .insert(viewed.map((o) => ({ admin_user_id: adminUserId, organization_id: o.id, action: 'view_unanswered_questions' })));
    if (error) logWarn('admin_overview.access_log_failed', { error: error.message });
  }

  const corpusById = new Map(corpora.map((c) => [c.id, c]));
  const orgById = new Map(orgs.map((o) => [o.id, o]));
  const failedImports = (importsResult.data ?? []).map((j) => {
    const corpus = corpusById.get(j.chatbot_id);
    return {
      organization: (corpus && orgById.get(corpus.organization_id)?.name) ?? '?',
      corpus: corpus?.name ?? '?',
      at: j.finished_at ?? j.created_at,
      message: (j.error_message ?? '').slice(0, 200),
    };
  });

  const daily: { date: string; questions: number }[] = [];
  for (let i = OVERVIEW_DAYS - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * MS_PER_DAY).toISOString().slice(0, 10);
    daily.push({ date, questions: questionsByDay.get(date) ?? 0 });
  }

  return {
    since,
    organizations,
    totals: {
      organizations: orgs.length,
      activeOrganizations: organizations.filter((o) => o.questions > 0).length,
      newOrganizations: orgs.filter((o) => o.created_at >= since).length,
      questions: organizations.reduce((n, o) => n + o.questions, 0),
      unanswered: organizations.reduce((n, o) => n + o.corpora.reduce((m, c) => m + c.unanswered, 0), 0),
      credits: Math.round(organizations.reduce((n, o) => n + o.credits, 0) * 10) / 10,
    },
    daily,
    failedImports,
  };
}
