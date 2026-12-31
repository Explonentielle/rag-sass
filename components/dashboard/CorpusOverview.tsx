import Link from 'next/link';
import AnswerQuestionForm from '@/components/AnswerQuestionForm';
import { barHeight } from '@/components/dashboard/barHeight';
import { ButtonLink } from '@/components/ui/Button';
import type { LeadItem } from '@/lib/agent/leadItems';
import type { ChatbotStats, QuestionCount } from '@/lib/chat/chatbotStats';
import { questionDetail, stepsTitle, type CorpusStep } from '@/lib/dashboard/corpusOverview';

// Onglet « Aperçu » d'un corpus (roadmap V2 P6.49) : affichage seul, données lues par ApercuTab.

const sectionTitle = 'font-display text-[1.625rem] font-semibold leading-[1.15] tracking-[-0.02em] text-slate-900';
const quietLink = 'flex-shrink-0 text-sm font-semibold text-brand-700 hover:text-brand-800';
const empty = 'mt-5 border-t border-slate-300 pt-5 text-slate-600';

const MISSING_SHOWN = 10;

function fr(n: number) {
  return n.toLocaleString('fr-FR');
}

function shortDay(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
}

/** Ce qui reste à faire avant la mise en ligne ; seule la première étape à faire a un bouton plein. */
export function CorpusSteps({ base, steps }: { base: string; steps: CorpusStep[] }) {
  const next = steps.findIndex((s) => !s.done);
  return (
    <section aria-labelledby="etapes-titre" className="max-w-4xl">
      <h2 id="etapes-titre" className={sectionTitle}>{stepsTitle(steps)}</h2>
      <ol className="mt-5">
        {steps.map((s, i) => (
          <li key={s.tab} className="flex items-center gap-4 border-t border-slate-300 py-5 sm:gap-5">
            <span
              className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[15px] font-semibold ${
                s.done ? 'bg-success-500 text-white' : i === next ? 'bg-slate-900 text-white' : 'border-2 border-slate-300 text-slate-600'
              }`}
            >
              <span aria-hidden>{s.done ? '✓' : i + 1}</span>
              <span className="sr-only">{s.done ? 'Fait' : 'À faire'}</span>
            </span>
            <span className="min-w-0 flex-1">
              <strong className={`block text-[1.0625rem] font-semibold leading-6 ${s.done ? 'text-slate-600' : 'text-slate-900'}`}>{s.title}</strong>
              <span className="text-sm text-slate-600">{s.detail}</span>
            </span>
            {!s.done && (
              <ButtonLink href={`${base}?tab=${s.tab}`} variant={i === next ? 'primary' : 'secondary'} size="sm">
                {s.action}
              </ButtonLink>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Metric({ value, label, detail, warn = false }: { value: string; label: string; detail: string; warn?: boolean }) {
  return (
    <div className="bg-slate-50 p-5 sm:p-6">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-1.5">
        <span className={`block font-display text-[2.5rem] font-semibold leading-none tracking-[-0.03em] sm:text-[3rem] ${warn ? 'text-brass-700' : 'text-slate-900'}`}>{value}</span>
        <span className="mt-2 block text-sm text-slate-600">{detail}</span>
      </dd>
    </div>
  );
}

export interface CorpusOverviewData {
  corpusId: string;
  isPublic: boolean;
  statsTab: 'statistiques' | 'historique';
  /** null : chiffres non lus. */
  stats: Pick<ChatbotStats, 'conversations' | 'questions' | 'unansweredQuestions' | 'daily'> | null;
  /** Questions sans réponse, sans celles déjà complétées ou ignorées ; null si le corpus ne lit pas de documents. */
  missing: QuestionCount[] | null;
  /** Absent pour un corpus d'équipe ; null : prospects non lus. */
  leads?: { toContactThisWeek: number; thisWeek: number; toContact: LeadItem[] } | null;
}

export default function CorpusOverview({ corpusId, isPublic, statsTab, stats, missing, leads }: CorpusOverviewData) {
  const base = `/dashboard/chatbots/${corpusId}`;
  const max = Math.max(1, ...(stats?.daily.map((d) => d.questions) ?? []));
  const answered = stats && stats.questions > 0 ? Math.floor(((stats.questions - stats.unansweredQuestions) / stats.questions) * 100) : null;
  return (
    <div className="space-y-12">
      <section aria-labelledby="semaine-titre">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="semaine-titre" className={sectionTitle}>Ces 7 derniers jours</h2>
          <Link href={`${base}?tab=${statsTab}`} prefetch={false} className={quietLink}>
            Toutes les statistiques
          </Link>
        </div>
        {stats === null ? (
          <p className={empty}>Les chiffres n’ont pas pu être lus. Rechargez la page.</p>
        ) : (
          <div className="mt-5 grid gap-px overflow-hidden rounded-2xl bg-slate-200 lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)]">
            <dl className={`grid gap-px ${leads === undefined ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
              <Metric value={fr(stats.questions)} label="Questions" detail={`dans ${fr(stats.conversations)} conversation${stats.conversations > 1 ? 's' : ''}`} />
              <Metric
                value={fr(stats.unansweredQuestions)}
                label="Restées sans réponse"
                warn={stats.unansweredQuestions > 0}
                detail={answered === null ? 'aucune question cette semaine' : `${answered} % ont eu une réponse`}
              />
              {leads !== undefined && (
                <Metric
                  value={leads === null ? '…' : fr(leads.toContactThisWeek)}
                  label="Prospects à contacter"
                  detail={leads === null ? 'chiffre non lu' : `sur ${fr(leads.thisWeek)} visiteur${leads.thisWeek > 1 ? 's' : ''} intéressé${leads.thisWeek > 1 ? 's' : ''}`}
                />
              )}
            </dl>
            <div className="flex flex-col bg-slate-50 p-5 sm:p-6">
              <p className="text-sm text-slate-600">Questions par jour</p>
              <ol className="mt-3 flex min-h-[6rem] flex-1 gap-2">
                {stats.daily.map((d, i) => (
                  <li key={d.date} className="flex flex-1 flex-col text-center text-xs text-slate-600">
                    <span className="flex flex-1 flex-col justify-end">
                      <span aria-hidden className={`rounded ${d.questions === 0 ? 'bg-slate-300' : i === stats.daily.length - 1 ? 'bg-slate-900' : 'bg-brand-500'} ${barHeight(d.questions, max)}`} />
                    </span>
                    <span className="mt-1.5 font-semibold text-slate-900">{fr(d.questions)}</span>
                    <span>{new Date(`${d.date}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' })}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-2">
        {missing !== null && stats !== null && (
          <section aria-labelledby="manque-titre">
            <h2 id="manque-titre" className={`scroll-mt-8 ${sectionTitle}`}>Ce qu’il manque</h2>
            <p className="mt-2 text-slate-600">On le lui a demandé, vos contenus ne le disent pas.</p>
            {missing.length === 0 ? (
              <p className={empty}>{stats.unansweredQuestions > 0 ? 'Vous avez traité toutes les questions manquées de la semaine.' : 'Rien cette semaine.'}</p>
            ) : (
              <ul className="mt-5">
                {missing.slice(0, MISSING_SHOWN).map((q) => (
                  <AnswerQuestionForm key={q.question} chatbotId={corpusId} question={q.question} isPublic={isPublic} detail={questionDetail(q)} />
                ))}
              </ul>
            )}
          </section>
        )}
        {leads !== undefined && (
          <section aria-labelledby="prospects-titre">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="prospects-titre" className={sectionTitle}>Prospects à contacter</h2>
              <Link href={`${base}?tab=prospects`} prefetch={false} className={quietLink}>
                Tous
              </Link>
            </div>
            <p className="mt-2 text-slate-600">Ils ont laissé leurs coordonnées ou demandé un rappel.</p>
            {leads === null ? (
              <p className={empty}>La liste n’a pas pu être lue. Rechargez la page.</p>
            ) : leads.toContact.length === 0 ? (
              <p className={empty}>Personne à contacter pour l’instant.</p>
            ) : (
              <ul className="mt-5">
                {leads.toContact.map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-4 border-t border-slate-300 py-4">
                    <span className="min-w-0">
                      <span className="line-clamp-2 break-words font-medium text-slate-900">{l.summary || 'Demande de rappel'}</span>
                      <span className="block break-words text-sm text-slate-600">{[l.name, l.contact, shortDay(l.createdAt)].filter(Boolean).join(', ')}</span>
                    </span>
                    <ButtonLink href={`/dashboard/prospects/${l.id}?de=corpus`} variant="secondary" size="sm" className="flex-shrink-0">
                      Ouvrir la fiche
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
