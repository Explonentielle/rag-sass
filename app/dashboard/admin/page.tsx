import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/org';
import { hasSecondFactor } from '@/lib/auth/secondFactor';
import { getAdminClient } from '@/lib/supabase/admin';
import { isPlatformAdmin } from '@/lib/admin/platformAdmin';
import { loadAdminOverview } from '@/lib/admin/adminOverview';
import { loadOpenAiMonthCosts } from '@/lib/admin/openaiCosts';
import { getHealthReport } from '@/lib/monitoring/health';
import { PLAN_LABELS } from '@/lib/billing/plans';
import { Badge, Card } from '@/components/ui/Card';
import { PageHeader, SectionHeading, Stat } from '@/components/ui/Page';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { loadPlatformCapacity, type Gauge } from '@/lib/admin/platformCapacity';
import { formatBytes } from '@/lib/billing/credits';

// Administration de la plateforme (roadmap V2 P6.25) : réservée aux comptes listés dans ADMIN_USER_IDS. Tout autre
// compte reçoit une page introuvable, sans indice qu'elle existe.
export const metadata: Metadata = { title: 'Administration', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const CHECK_LABELS = { supabase: 'Base Supabase', elasticsearch: 'Index Elasticsearch', ocr: 'Lecture OCR', worker: 'Travailleur du VPS', backup: 'Sauvegardes' } as const;

function CapacityRow({ label, gauge, detail, note }: { label: string; gauge: Gauge | null; detail?: string; note: string }) {
  const percent = gauge ? (gauge.used / gauge.limit) * 100 : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium text-slate-900">{label}</span>
        <span className="tabular-nums text-slate-600">
          {gauge ? `${formatBytes(gauge.used)} sur ${formatBytes(gauge.limit)} (${Math.round(percent)} %)` : 'indisponible'}
        </span>
      </div>
      {gauge && <ProgressBar percent={percent} label={label} />}
      <p className="text-xs text-slate-500">
        {detail ? `${detail} ` : ''}
        {note}
      </p>
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' });
}

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user || !isPlatformAdmin(user.id)) notFound();

  const admin = getAdminClient();
  const [overview, costs, health, capacity] = await Promise.all([
    loadAdminOverview(admin, user.id),
    loadOpenAiMonthCosts(),
    getHealthReport(),
    loadPlatformCapacity(admin),
  ]);
  const { totals } = overview;
  const unansweredRate = totals.questions > 0 ? Math.round((totals.unanswered / totals.questions) * 100) : 0;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Plateforme"
        title="Administration"
        description="Toutes les organisations, sur les 30 derniers jours. Le texte des questions sans réponse n’apparaît que pour les organisations qui ont autorisé le support ; chaque consultation est enregistrée."
      />

      {!hasSecondFactor(user) && (
        <p className="rounded-lg border border-brass-200 bg-brass-50 px-4 py-3 text-sm text-brass-800">
          Ce compte voit toutes les organisations : protégez-le par la double authentification.{' '}
          <Link href="/dashboard/settings#compte" className="font-medium underline">
            L’activer dans Paramètres
          </Link>
        </p>
      )}

      <section className="space-y-4">
        <SectionHeading title="État des services" />
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CHECK_LABELS) as (keyof typeof CHECK_LABELS)[]).map((name) => (
            <Badge key={name} tone={health.checks[name] === 'ok' ? 'green' : 'red'} dot>
              {CHECK_LABELS[name]} : {health.checks[name] === 'ok' ? 'OK' : 'en panne'}
            </Badge>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeading title="Capacités" description="Ce qui a un plafond. Une jauge passe à l’ambre à 75 %, au rouge à 90 %." />
        <Card className="space-y-5 p-5">
          <CapacityRow
            label="Base de données Supabase"
            gauge={capacity.database}
            note="Plafond du palier gratuit de Supabase (500 Mo) ; 8 Go au palier Pro."
          />
          <CapacityRow
            label="Fichiers Supabase"
            gauge={capacity.storage}
            detail={capacity.storage ? `${capacity.storage.files.toLocaleString('fr-FR')} fichiers.` : undefined}
            note="Originaux des documents, logos, fichiers des visiteurs ; 1 Go au palier gratuit, 100 Go au palier Pro."
          />
          <CapacityRow
            label="Disque du VPS"
            gauge={capacity.vpsDisk}
            detail={capacity.index ? `Index de recherche : ${formatBytes(capacity.index.bytes)}, ${capacity.index.passages.toLocaleString('fr-FR')} passages.` : undefined}
            note="Vu par Elasticsearch : l’index, les sauvegardes locales et le reste du VPS partagent ce disque."
          />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-slate-900">Vercel (CPU des fonctions, plafond de 4 h par mois au palier gratuit)</p>
            <p className="text-xs text-slate-500">
              Vercel ne publie pas sa consommation par API : elle se lit dans son tableau de bord, rubrique Usage.{' '}
              <a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:text-brand-800">
                Ouvrir Vercel →
              </a>
            </p>
          </div>
        </Card>
      </section>

      <section className="space-y-4">
        <SectionHeading title="Chiffres clés" />
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Questions (30 jours)" value={totals.questions.toLocaleString('fr-FR')} trend={overview.daily.map((d) => d.questions)} />
          <Stat label="Sans réponse" value={`${unansweredRate} %`} unit={`(${totals.unanswered})`} tone={unansweredRate >= 20 ? 'brass' : 'ink'} />
          <Stat label="Organisations actives" value={totals.activeOrganizations} unit={`sur ${totals.organizations}`} />
          <Stat label="Nouvelles organisations" value={totals.newOrganizations} />
          <Stat label="Crédits consommés" value={totals.credits.toLocaleString('fr-FR')} />
          <Stat
            label="Dépense OpenAI du mois"
            value={costs.ok ? costs.total.toLocaleString('fr-FR', { style: 'currency', currency: costs.currency.toUpperCase() }) : '–'}
          />
        </dl>
        {!costs.ok && (
          <p className="text-xs text-slate-500">
            {costs.reason === 'no_key'
              ? 'Dépense OpenAI : ajoutez une clé Admin d’OpenAI dans la variable OPENAI_ADMIN_KEY sur Vercel. OpenAI ne donne pas le solde de crédits restant par API : il reste visible sur sa page Billing.'
              : `Dépense OpenAI indisponible : ${costs.message ?? 'erreur'}.`}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <SectionHeading title="Organisations" />
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-semibold">Organisation</th>
                <th className="px-4 py-2 font-semibold">Palier</th>
                <th className="px-4 py-2 font-semibold">Créée le</th>
                <th className="px-4 py-2 text-right font-semibold">Questions</th>
                <th className="px-4 py-2 text-right font-semibold">Sans réponse</th>
                <th className="px-4 py-2 text-right font-semibold">Crédits</th>
                <th className="px-4 py-2 font-semibold">Support autorisé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.organizations.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{o.name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{PLAN_LABELS[o.plan]}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{formatDate(o.createdAt)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{o.questions}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{o.corpora.reduce((n, c) => n + c.unanswered, 0)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{o.credits.toLocaleString('fr-FR')}</td>
                  <td className="px-4 py-2.5">{o.supportAccess ? <Badge tone="green">Oui</Badge> : <span className="text-slate-500">Non</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section className="space-y-4">
        <SectionHeading
          title="Questions sans réponse"
          description="Par corpus. Le texte n’est affiché que si l’organisation a coché « Autoriser le support Corpus.ai » dans ses Paramètres ; sinon, seulement le nombre."
        />
        {overview.organizations
          .filter((o) => o.corpora.some((c) => c.unanswered > 0))
          .map((o) => (
            <Card key={o.id} className="space-y-3 p-5">
              <p className="font-medium text-slate-900">{o.name}</p>
              {o.corpora
                .filter((c) => c.unanswered > 0)
                .map((c) => (
                  <div key={c.id} className="space-y-1.5">
                    <p className="text-sm text-slate-700">
                      {c.name} : {c.unanswered} sur {c.questions} question{c.questions > 1 ? 's' : ''}
                    </p>
                    {c.unansweredQuestions ? (
                      <ul className="space-y-1 border-l-2 border-slate-200 pl-3 text-sm text-slate-600">
                        {c.unansweredQuestions.map((q) => (
                          <li key={q.question}>
                            « {q.question} »{q.count > 1 ? ` (${q.count} fois)` : ''}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">Texte non autorisé par l’organisation.</p>
                    )}
                  </div>
                ))}
            </Card>
          ))}
        {totals.unanswered === 0 && <p className="text-sm text-slate-500">Aucune question sans réponse sur la période.</p>}
      </section>

      <section className="space-y-4">
        <SectionHeading title="Imports en échec (7 jours)" />
        {overview.failedImports.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun.</p>
        ) : (
          <Card className="divide-y divide-slate-100 text-sm">
            {overview.failedImports.map((f, i) => (
              <div key={i} className="px-4 py-2.5">
                <p className="font-medium text-slate-900">
                  {f.organization} · {f.corpus} · {formatDate(f.at)}
                </p>
                <p className="text-slate-600">{f.message}</p>
              </div>
            ))}
          </Card>
        )}
      </section>

      <section className="space-y-4">
        <SectionHeading title="Documents en erreur" />
        {overview.organizations.every((o) => o.corpora.every((c) => c.documentErrors === 0)) ? (
          <p className="text-sm text-slate-500">Aucun.</p>
        ) : (
          <ul className="space-y-1 text-sm text-slate-700">
            {overview.organizations.flatMap((o) =>
              o.corpora
                .filter((c) => c.documentErrors > 0)
                .map((c) => (
                  <li key={c.id}>
                    {o.name} · {c.name} : {c.documentErrors} document{c.documentErrors > 1 ? 's' : ''} en erreur
                  </li>
                ))
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
