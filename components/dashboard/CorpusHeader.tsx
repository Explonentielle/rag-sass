import Image from 'next/image';
import Link from 'next/link';
import { CorpusTypeCover } from '@/components/icons';
import { ButtonLink, buttonClass } from '@/components/ui/Button';
import { CORPUS_TYPE_LABELS, type CorpusKind } from '@/lib/ai/corpusModels';
import { onlineLabel } from '@/lib/dashboard/corpusOverview';
import type { CorpusTypeId } from '@/types/database';

export interface CorpusHeaderData {
  id: string;
  name: string;
  type: CorpusTypeId;
  kind: CorpusKind;
  /** Type de documents d'un corpus d'analyse. */
  format: string | null;
  isPublic: boolean;
  origins: string[] | null;
  photo: string | null;
}

function Cover({ corpus, sizes }: { corpus: CorpusHeaderData; sizes: string }) {
  if (!corpus.photo) return <CorpusTypeCover type={corpus.type} />;
  return <Image src={corpus.photo} alt="" fill sizes={sizes} unoptimized={!corpus.photo.startsWith('/')} className="object-cover" />;
}

/** En-tête d'un corpus : grand avec sa photo dans l'onglet Aperçu, réduit dans les autres pour laisser la place au travail. */
export default function CorpusHeader({ corpus, large, testing = false }: { corpus: CorpusHeaderData; large: boolean; /** Onglet du chat déjà ouvert : pas de bouton pour y aller. */ testing?: boolean }) {
  const { kind, isPublic } = corpus;
  const base = `/dashboard/chatbots/${corpus.id}`;
  const type = [CORPUS_TYPE_LABELS[corpus.type], corpus.format].filter(Boolean).join(', ');
  const chat = { href: `${base}?tab=utiliser`, label: kind === 'site' ? 'Tester' : 'Interroger' };
  const back = (
    <Link href="/dashboard/chatbots" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
      ← Corpus
    </Link>
  );

  if (large) {
    const add = { href: `${base}?tab=connaissances`, label: 'Ajouter un contenu' };
    const [main, second] = kind === 'site' && !isPublic ? [{ href: `${base}?tab=widget`, label: 'Installer sur le site' }, chat] : [chat, add];
    return (
      <div className="space-y-4">
        {back}
        <header className="grid overflow-hidden rounded-2xl bg-slate-900 text-white md:grid-cols-2">
          <div className="flex min-w-0 flex-col justify-between gap-8 p-6 sm:p-8 md:min-h-[15rem]">
            <div>
              <h1 className="break-words font-display text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.03em] text-white lg:text-[2.75rem]">{corpus.name}</h1>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[1.0625rem] text-slate-300">
                {type}
                {kind === 'site' && (
                  <Link href={`${base}?tab=widget`} className={`inline-flex min-w-0 items-center gap-2 font-semibold hover:underline ${isPublic ? 'text-white' : 'text-brass-300'}`}>
                    <span aria-hidden className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${isPublic ? 'bg-signal-400' : 'border-2 border-brass-300'}`} />
                    <span className="min-w-0 break-words">{isPublic ? onlineLabel(corpus.origins) : 'Pas encore sur votre site'}</span>
                  </Link>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href={main.href} variant="onDark">{main.label}</ButtonLink>
              <ButtonLink href={second.href} variant="onDarkOutline">{second.label}</ButtonLink>
            </div>
          </div>
          <div className="relative h-44 md:h-auto">
            <Cover corpus={corpus} sizes="(min-width: 768px) 42rem, 100vw" />
          </div>
        </header>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {back}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <div className="relative hidden h-16 w-36 flex-shrink-0 overflow-hidden rounded-xl sm:block">
          <Cover corpus={corpus} sizes="9rem" />
        </div>
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="break-words font-display text-[1.75rem] font-semibold leading-[1.1] tracking-[-0.025em] text-slate-900 sm:text-[2rem]">{corpus.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
            {type}
            {kind === 'site' && (
              <Link href={`${base}?tab=widget`} className={`inline-flex items-center gap-1.5 font-semibold hover:underline ${isPublic ? 'text-success-700' : 'text-slate-600'}`}>
                <span aria-hidden className={`h-2 w-2 rounded-full ${isPublic ? 'bg-success-500' : 'border-2 border-slate-400'}`} />
                {isPublic ? 'En ligne' : 'Pas encore sur votre site'}
              </Link>
            )}
          </p>
        </div>
        {kind === 'analyse' ? (
          <a href={`/api/chatbots/${corpus.id}/export`} className={buttonClass('secondary')}>
            Exporter en CSV
          </a>
        ) : (
          !testing && <ButtonLink href={chat.href}>{chat.label}</ButtonLink>
        )}
      </header>
    </div>
  );
}
