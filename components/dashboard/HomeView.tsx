import Image from 'next/image';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { CorpusTypeCover } from '@/components/icons';
import { CORPUS_TYPE_LABELS, type CorpusKind } from '@/lib/ai/corpusModels';
import type { CorpusTypeId } from '@/types/database';
import type { Lead } from '@/lib/agent/leadRecords';
import type { HomeQuestion } from '@/lib/dashboard/homeFeed';

// Accueil du tableau de bord, même langage que la page d'accueil publique (roadmap V2 P6.49) : affichage seul, données lues par la page.

export interface HomeTodo {
  key: string;
  href: string;
  title: string;
  detail: string;
  action: string;
  tone: 'brass' | 'danger';
}

export interface HomeTask {
  id: string;
  title: string;
  due: string | null;
  late: boolean;
  priority: boolean;
}

export interface HomeLead extends Lead {
  corpusId: string;
  corpusName: string;
}

export interface HomeCorpus {
  id: string;
  name: string;
  type: CorpusTypeId;
  kind: CorpusKind;
  isPublic: boolean;
  photo: string | null;
  /** null : chiffres non lus. */
  stats: { questions: number; unanswered: number; daily: number[] } | null;
}

export interface HomeWeek {
  questions: number;
  conversations: number;
  unanswered: number;
  thumbsUp: number;
  thumbsDown: number;
  /** null : prospects non lus. */
  leads: number | null;
  daily: { date: string; questions: number }[];
}

const sectionTitle = 'font-display text-[1.625rem] font-semibold leading-[1.15] tracking-[-0.02em] text-slate-900 sm:text-[2rem]';
const quietLink = 'flex-shrink-0 text-sm font-semibold text-brand-700 hover:text-brand-800';
const SCORE: Record<string, { label: string; className: string }> = {
  chaud: { label: 'Chaud', className: 'bg-brass-100 text-brass-700' },
  tiede: { label: 'Tiède', className: 'bg-brand-100 text-brand-700' },
  froid: { label: 'Froid', className: 'bg-slate-200 text-slate-600' },
};

// Hauteurs discrètes en classes littérales (Tailwind ne génère pas de classe calculée).
const HEIGHTS = ['h-[3px]', 'h-[12%]', 'h-1/4', 'h-[37%]', 'h-1/2', 'h-[62%]', 'h-3/4', 'h-[87%]', 'h-full'];
// Pas de 5 %.
const WIDTHS = [
  'w-[2%]', 'w-[5%]', 'w-[10%]', 'w-[15%]', 'w-[20%]', 'w-[25%]', 'w-[30%]',
  'w-[35%]', 'w-[40%]', 'w-[45%]', 'w-[50%]', 'w-[55%]', 'w-[60%]', 'w-[65%]',
  'w-[70%]', 'w-[75%]', 'w-[80%]', 'w-[85%]', 'w-[90%]', 'w-[95%]', 'w-full',
];

function fr(n: number) {
  return n.toLocaleString('fr-FR');
}

function height(value: number, max: number) {
  return HEIGHTS[value === 0 ? 0 : Math.max(1, Math.round((value / max) * (HEIGHTS.length - 1)))];
}

function shortDay(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
}

function Metric({ value, label, detail, warn = false, href }: { value: string; label: string; detail: string; warn?: boolean; href?: string }) {
  return (
    <div className={`relative bg-slate-900 p-5 sm:p-6 ${href ? 'transition-colors hover:bg-slate-800' : ''}`}>
      <dt className="text-sm text-slate-300">
        {href ? (
          <Link href={href} className="underline decoration-night-500 underline-offset-4 after:absolute after:inset-0">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="mt-1.5">
        <span className={`block font-display text-[2.5rem] font-semibold leading-none tracking-[-0.03em] sm:text-[3.25rem] ${warn ? 'text-brass-300' : 'text-white'}`}>{value}</span>
        <span className="mt-2 block text-xs text-night-300">{detail}</span>
      </dd>
    </div>
  );
}

function Week({ week, corpora }: { week: HomeWeek; corpora: HomeCorpus[] }) {
  const max = Math.max(1, ...week.daily.map((d) => d.questions));
  const busiest = corpora
    .map((c) => ({ id: c.id, name: c.name, questions: c.stats?.questions ?? 0 }))
    .filter((c) => c.questions > 0)
    .sort((a, b) => b.questions - a.questions)
    .slice(0, 5);
  const answered = week.questions > 0 ? Math.floor(((week.questions - week.unanswered) / week.questions) * 100) : null;
  const rated = week.thumbsUp + week.thumbsDown;
  return (
    <section aria-label="Vos 7 derniers jours" className="overflow-hidden rounded-2xl bg-slate-900 text-white">
      {/* Filets entre les chiffres : le fond de la grille apparaît dans l'espace d'un pixel. */}
      <dl className="grid grid-cols-2 gap-px bg-night-600 xl:grid-cols-4">
        <Metric value={fr(week.questions)} label="Questions de clients" detail={`dans ${fr(week.conversations)} conversation${week.conversations > 1 ? 's' : ''}`} />
        <Metric
          value={fr(week.unanswered)}
          label="Restées sans réponse"
          href={week.unanswered > 0 ? '#questions-title' : undefined}
          warn={week.unanswered > 0}
          detail={answered === null ? 'aucune question cette semaine' : `${answered} % ont eu une réponse`}
        />
        <Metric value={week.leads === null ? '…' : fr(week.leads)} label="Prospects" detail="coordonnées ou besoin notés" href="/dashboard/prospects" />
        <Metric
          value={fr(week.thumbsDown)}
          label="Avis négatifs"
          warn={week.thumbsDown > 0}
          detail={rated === 0 ? 'aucun avis laissé cette semaine' : `${fr(week.thumbsUp)} avis positif${week.thumbsUp > 1 ? 's' : ''}`}
        />
      </dl>
      <div className="grid gap-px border-t border-night-600 bg-night-600 xl:grid-cols-2">
        <div className="bg-slate-900 p-5 sm:p-6">
          <h2 className="text-sm font-normal tracking-normal text-slate-300">Questions par jour</h2>
          <ol className="mt-4 flex h-40 gap-2 sm:gap-3">
            {week.daily.map((d, i) => (
              <li key={d.date} className="flex flex-1 flex-col text-center text-xs text-night-300">
                <span className="flex flex-1 flex-col justify-end">
                  <span className={`rounded ${i === week.daily.length - 1 ? 'bg-white' : 'bg-brand-400'} ${height(d.questions, max)}`} aria-hidden />
                </span>
                <span className="mt-2 font-semibold text-white">{fr(d.questions)}</span>
                <span>{new Date(`${d.date}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' })}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="bg-slate-900 p-5 sm:p-6">
          <h2 className="text-sm font-normal tracking-normal text-slate-300">Corpus les plus sollicités</h2>
          {busiest.length === 0 ? (
            <p className="mt-4 text-sm text-night-300">Aucune question cette semaine.</p>
          ) : (
            <ol className="mt-4 space-y-1">
              {busiest.map((c) => (
                <li key={c.id}>
                  <Link href={`/dashboard/chatbots/${c.id}?tab=statistiques`} className="group grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2.5rem] items-center gap-3 py-1 text-sm">
                    <span className="truncate text-white group-hover:underline">{c.name}</span>
                    <span aria-hidden className="h-2.5 rounded-full bg-night-700">
                      <span className={`block h-full rounded-full bg-brand-400 ${WIDTHS[Math.round((c.questions / busiest[0].questions) * (WIDTHS.length - 1))]}`} />
                    </span>
                    <span className="text-right font-semibold text-white">{fr(c.questions)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

function CorpusCard({ corpus }: { corpus: HomeCorpus }) {
  const { kind, stats } = corpus;
  const base = `/dashboard/chatbots/${corpus.id}`;
  const max = Math.max(1, ...(stats?.daily ?? []));
  const toInstall = kind === 'site' && !corpus.isPublic;
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl bg-slate-50">
      <div className="relative h-40">
        {corpus.photo ? (
          <Image src={corpus.photo} alt="" fill sizes="(min-width: 1280px) 25rem, (min-width: 768px) 45vw, 100vw" className="object-cover" />
        ) : (
          <CorpusTypeCover type={corpus.type} />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="truncate text-xl font-semibold leading-7">
          <Link href={base} className="text-slate-900 hover:text-brand-700">
            {corpus.name}
          </Link>
        </h3>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
          {CORPUS_TYPE_LABELS[corpus.type]}
          {kind === 'site' && (
            <span className={`inline-flex items-center gap-1.5 font-semibold ${corpus.isPublic ? 'text-success-700' : 'text-slate-500'}`}>
              <span aria-hidden className={`h-2 w-2 rounded-full ${corpus.isPublic ? 'bg-success-500' : 'border-2 border-slate-400'}`} />
              {corpus.isPublic ? 'En ligne' : 'Pas encore sur votre site'}
            </span>
          )}
        </p>
        {stats && (
          <div className="mt-4 flex items-end justify-between gap-4">
            <p className="text-sm text-slate-600">
              <strong className="font-semibold text-slate-900">{fr(stats.questions)}</strong> question{stats.questions > 1 ? 's' : ''} en 7 jours
              <span className={`block ${stats.unanswered > 0 ? 'font-semibold text-brass-700' : ''}`}>{fr(stats.unanswered)} sans réponse</span>
            </p>
            <span aria-hidden className="flex h-9 w-24 flex-shrink-0 items-end gap-[3px]">
              {stats.daily.map((v, i) => (
                <span key={i} className={`flex-1 rounded-sm ${v > 0 ? 'bg-brand-500' : 'bg-slate-300'} ${height(v, max)}`} />
              ))}
            </span>
          </div>
        )}
        <div className="mt-auto flex gap-2 pt-5">
          <ButtonLink href={toInstall ? `${base}?tab=widget` : base} variant={toInstall ? 'primary' : 'secondary'} size="sm" className="flex-1">
            {toInstall ? 'Installer sur le site' : 'Ouvrir'}
          </ButtonLink>
          <ButtonLink href={toInstall ? base : `${base}?tab=utiliser`} variant="ghost" size="sm" className="flex-1">
            {toInstall ? 'Ouvrir' : kind === 'analyse' ? 'Analyser' : kind === 'equipe' ? 'Interroger' : 'Tester'}
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}

export default function HomeView({
  date,
  orgName,
  online,
  week,
  todo,
  tasks,
  questions,
  leads,
  corpora,
  corpusTotal,
  createAction,
  gauge,
}: {
  date: string;
  orgName: string;
  /** Corpus publics en ligne. */
  online: number;
  /** null : aucun chiffre lisible. */
  week: HomeWeek | null;
  todo: HomeTodo[];
  tasks: HomeTask[];
  questions: HomeQuestion[];
  /** null : prospects non lus. */
  leads: HomeLead[] | null;
  corpora: HomeCorpus[];
  corpusTotal: number;
  createAction: React.ReactNode;
  gauge: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[84rem] space-y-14 sm:space-y-[4.5rem]">
      <div className="space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0">
            <h1 className="font-display text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.025em] text-slate-900 sm:text-[2.75rem]">Bonjour, voici votre semaine</h1>
            <p className="mt-3 text-[1.0625rem] leading-7 text-slate-600">
              <span className="inline-block first-letter:uppercase">{date}</span>, {orgName}
              {online > 0 && (
                <span className="ml-3 inline-flex items-center gap-2 font-semibold text-success-700">
                  <span aria-hidden className="h-2 w-2 rounded-full bg-success-500" />
                  {fr(online)} corpus en ligne
                </span>
              )}
            </p>
          </div>
          {createAction}
        </header>
        {gauge}
        {week && <Week week={week} corpora={corpora} />}
      </div>

      {(corpora.length > 0 || todo.length > 0 || tasks.length > 0) && (
        <div className="grid gap-x-16 gap-y-14 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section aria-labelledby="todo-title">
            <h2 id="todo-title" className={sectionTitle}>
              À traiter
            </h2>
            {todo.length === 0 ? (
              <p className="mt-5 border-t border-slate-300 pt-5 text-slate-600">Rien à traiter : ni question sans réponse cette semaine, ni action en retard.</p>
            ) : (
              <ul className="mt-5">
                {todo.map((item) => (
                  <li key={item.key} className="flex items-center gap-4 border-t border-slate-300 py-4">
                    <span aria-hidden className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${item.tone === 'danger' ? 'bg-danger-500' : 'bg-brass-500'}`} />
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[1.0625rem] font-semibold leading-6 text-slate-900">{item.title}</strong>
                      <span className="block truncate text-sm text-slate-600">{item.detail}</span>
                    </span>
                    <ButtonLink href={item.href} variant="secondary" size="sm">
                      {item.action}
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="week-title">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="week-title" className={sectionTitle}>
                Vos actions
              </h2>
              <Link href="/dashboard/tasks" className={quietLink}>
                Toutes
              </Link>
            </div>
            {tasks.length === 0 ? (
              <p className="mt-5 border-t border-slate-300 pt-5 text-slate-600">
                Rien de prévu cette semaine.{' '}
                <Link href="/dashboard/tasks" className="font-semibold text-brand-700 hover:text-brand-800">
                  Ajouter une action
                </Link>
              </p>
            ) : (
              <ul className="mt-5">
                {tasks.slice(0, 4).map((t) => (
                  <li key={t.id} className="border-t border-slate-300 py-3.5">
                    <span className="block font-medium text-slate-900">{t.title}</span>
                    {t.due && (
                      <span className={`text-sm ${t.late ? 'font-semibold text-brass-700' : 'text-slate-600'}`}>
                        {t.late ? 'En retard, ' : ''}
                        {t.due}
                        {t.priority ? ', prioritaire' : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {tasks.length > 4 && <p className="text-sm text-slate-600">et {fr(tasks.length - 4)} de plus cette semaine</p>}
          </section>
        </div>
      )}

      {corpora.length > 0 && (
        <div className="grid gap-6 xl:grid-cols-2">
          <section aria-labelledby="questions-title" className="rounded-2xl bg-slate-50 p-6 sm:p-8">
            <h2 id="questions-title" className={`scroll-mt-8 ${sectionTitle}`}>
              Ce qu’il manque à vos corpus
            </h2>
            <p className="mt-2 text-slate-600">Les questions de vos clients restées sans réponse ces 7 derniers jours.</p>
            {questions.length === 0 ? (
              <p className="mt-6 border-t border-slate-300 pt-5 text-slate-600">Aucune : vos corpus ont trouvé une réponse à chaque question.</p>
            ) : (
              <ul className="mt-6">
                {questions.map((q) => (
                  <li key={`${q.corpusId}-${q.question}`} className="border-t border-slate-300">
                    <Link href={`/dashboard/chatbots/${q.corpusId}?tab=statistiques`} className="group flex items-start justify-between gap-4 py-3.5">
                      <span className="min-w-0">
                        <span className="line-clamp-2 break-words font-medium text-slate-900 group-hover:text-brand-700">« {q.question} »</span>
                        <span className="text-sm text-slate-600">{q.corpusName}</span>
                      </span>
                      <span className="flex-shrink-0 text-sm tabular-nums text-slate-600">{q.count > 1 ? `${fr(q.count)} fois` : shortDay(q.lastAskedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="leads-title" className="rounded-2xl bg-slate-50 p-6 sm:p-8">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="leads-title" className={sectionTitle}>
                Derniers prospects
              </h2>
              <Link href="/dashboard/prospects" className={quietLink}>
                Tous
              </Link>
            </div>
            <p className="mt-2 text-slate-600">Les visiteurs intéressés repérés par vos corpus.</p>
            {leads === null ? (
              <p className="mt-6 border-t border-slate-300 pt-5 text-slate-600">La liste n’a pas pu être lue. Rechargez la page.</p>
            ) : leads.length === 0 ? (
              <p className="mt-6 border-t border-slate-300 pt-5 text-slate-600">Aucun pour l’instant. Ils arrivent ici dès qu’un visiteur décrit un projet ou laisse ses coordonnées.</p>
            ) : (
              <ul className="mt-6">
                {leads.map((l) => (
                  <li key={l.id} className="border-t border-slate-300">
                    <Link href={`/dashboard/prospects?corpus=${l.corpusId}`} className="group flex items-start justify-between gap-4 py-3.5">
                      <span className="min-w-0">
                        <span className="line-clamp-2 break-words font-medium text-slate-900 group-hover:text-brand-700">{l.summary || 'Demande de rappel'}</span>
                        <span className="block break-words text-sm text-slate-600">{l.contact || 'Sans coordonnées'}</span>
                        <span className="text-sm text-slate-600">
                          {l.corpusName}, {shortDay(l.createdAt)}
                        </span>
                      </span>
                      {l.score && <span className={`flex-shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${SCORE[l.score].className}`}>{SCORE[l.score].label}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <section aria-labelledby="corpus-title">
        <div className="mb-6 flex items-baseline justify-between gap-4">
          <h2 id="corpus-title" className={sectionTitle}>
            Vos corpus
          </h2>
          <Link href="/dashboard/chatbots" className={quietLink}>
            {corpusTotal > corpora.length ? `Voir les ${fr(corpusTotal)} corpus` : 'Tous les corpus'}
          </Link>
        </div>
        {corpora.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 p-8">
            <h3 className="text-xl font-semibold text-slate-900">Votre premier corpus</h3>
            <p className="mt-2 max-w-xl text-slate-600">
              Il répond à partir de vos documents, de votre catalogue ou des pages de votre site. Créez-le avec « Nouveau corpus ».
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {corpora.map((c) => (
              <CorpusCard key={c.id} corpus={c} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
