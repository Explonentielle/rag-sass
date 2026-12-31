import Image from 'next/image';
import Link from 'next/link';
import { barHeight } from '@/components/dashboard/barHeight';
import { CorpusTypeCover } from '@/components/icons';
import { ButtonLink } from '@/components/ui/Button';
import { CORPUS_TYPE_LABELS } from '@/lib/ai/corpusModels';
import type { CorpusCardData } from '@/lib/dashboard/corpusCards';

function fr(n: number) {
  return n.toLocaleString('fr-FR');
}

/** Carte d'un corpus : photo ou teinte de son type, état, activité des 7 derniers jours. */
export default function CorpusCard({ corpus }: { corpus: CorpusCardData }) {
  const { kind, stats } = corpus;
  const base = `/dashboard/chatbots/${corpus.id}`;
  const max = Math.max(1, ...(stats?.daily ?? []));
  const toInstall = kind === 'site' && !corpus.isPublic;
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl bg-slate-50">
      <div className="relative h-40">
        {corpus.photo ? (
          <Image src={corpus.photo} alt="" fill sizes="(min-width: 1280px) 25rem, (min-width: 768px) 45vw, 100vw" unoptimized={!corpus.photo.startsWith('/')} className="object-cover" />
        ) : (
          <CorpusTypeCover type={corpus.type} />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="truncate text-xl font-semibold leading-7">
          <Link href={base} prefetch={false} className="text-slate-900 hover:text-brand-700">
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
                <span key={i} className={`flex-1 rounded-sm ${v > 0 ? 'bg-brand-500' : 'bg-slate-300'} ${barHeight(v, max)}`} />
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
