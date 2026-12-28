'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import ChatWidget from '@/components/ChatWidget';
import type { PublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';
import { LANDING_ACCENT, METIERS, type Metier, type MetierProduct } from '@/lib/landing/metiers';

const COLUMNS = 3;
// Même hauteur pour l'exemple et le vrai chat : la page ne bouge pas en passant de l'un à l'autre.
const PANEL = 'mt-1 h-[594px] flex-col overflow-hidden rounded-[22px] bg-white shadow-float';
const FIELD = 'flex min-h-12 items-center justify-between gap-3 rounded-full border border-brand-300 py-1 pl-4 pr-1 text-base transition-colors';
const QUESTION = 'max-w-[85%] self-end rounded-[18px] rounded-br-[5px] px-4 py-2.5 text-base font-medium leading-6';
const ANSWER = 'rounded-[18px] rounded-bl-[5px] bg-brand-50 px-3.5 py-3 text-[15px] leading-[22px]';
const FIELD_BUTTON = 'flex h-10 flex-shrink-0 items-center whitespace-nowrap rounded-full bg-brand-500 px-4 text-[15px] font-semibold text-white';

/** Corpus de démonstration branché sur une case : identifiant et réglages d'affichage. */
export interface LiveDemo {
  corpusId: string;
  config: PublicWidgetConfig;
}

function Answer({ text }: { text: string }) {
  return <p>{text.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}</p>;
}

function ProductExample({ product }: { product: MetierProduct }) {
  const available = /^(en stock|disponible)$/i.test(product.availability);
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-brand-200 bg-white">
      {/* Dessin SVG du dépôt : rien à optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={product.image} alt="" width={240} height={126} className="aspect-[240/126] w-full object-cover" />
      <div className="flex flex-1 flex-col gap-1.5 px-3 pb-3 pt-2.5">
        <p className="font-display text-sm font-bold leading-5">{product.name}</p>
        <p className="mt-auto whitespace-nowrap font-display text-lg font-bold leading-6">{product.price}</p>
        <span
          className={`self-start whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
            available ? 'bg-success-50 text-success-800' : 'bg-brass-100 text-brass-800'
          }`}
        >
          {product.availability}
        </span>
        {product.url && (
          <Link href={product.url} target="_blank" className="-mb-1.5 inline-flex min-h-9 items-center text-[13px] font-semibold text-brand-700 hover:text-brand-800">
            Voir la fiche →
          </Link>
        )}
      </div>
    </li>
  );
}

function ExampleAnswer({ metier }: { metier: Metier }) {
  return (
    <div className={`flex flex-shrink-0 flex-col gap-3 ${ANSWER}`}>
      <Answer text={metier.answer} />
      <ul aria-label="Produits cités" className="grid grid-cols-2 gap-2.5">
        {metier.products.map((p) => (
          <ProductExample key={p.name} product={p} />
        ))}
      </ul>
      <p className="border-t border-brand-200 pt-2 text-[13px] leading-5 text-slate-600">Sources : {metier.sources}</p>
    </div>
  );
}

/**
 * Cube des métiers de la page d'accueil (roadmap V2 P6.39) : chaque case change l'exemple de conversation.
 * live : corpus réels par demoId (P6.40), dont le vrai chat s'affiche dans la case. La première case s'ouvre sur un exemple,
 * les autres à zéro ; sans corpus, cliquer la question révèle une réponse écrite d'avance.
 */
export default function CubeMetiers({ live, cardsNote }: { live: Record<string, LiveDemo>; cardsNote: string }) {
  const [active, setActive] = useState(0);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([METIERS[0].id]));
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set([METIERS[0].id]));
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const metier = METIERS[active];
  const demoOf = (m: Metier): LiveDemo | undefined => (m.demoId ? live[m.demoId] : undefined);
  const isLive = !!demoOf(metier);

  function select(index: number) {
    setActive(index);
    setOpened((prev) => new Set(prev).add(METIERS[index].id));
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (index + step + METIERS.length) % METIERS.length;
    select(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="flex flex-col gap-3.5">
      <h2 id="metiers-titre" className="font-display text-[22px] font-bold leading-7 tracking-[-0.01em]">
        Testez-le dans votre métier
      </h2>
      <div
        role="tablist"
        aria-labelledby="metiers-titre"
        className="grid grid-cols-3 gap-[7px] rounded-[22px] border-b-8 border-brand-200 bg-brand-950 p-[7px]"
      >
        {METIERS.map((m, i) => {
          const selected = i === active;
          return (
            <button
              key={m.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${m.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`relative flex min-w-0 flex-col overflow-hidden rounded-[15px] text-[15px] font-semibold leading-6 transition-colors sm:text-base ${
                selected ? 'bg-brand-500 text-white' : 'bg-white hover:bg-brand-100'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.image} alt="" width={240} height={118} className="aspect-[240/118] w-full object-cover" />
              <span className="w-full px-0.5 py-1 text-center">{m.label}</span>{' '}
              {demoOf(m) && (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-success-50 px-2 text-xs font-semibold leading-5 text-success-700">En direct</span>
              )}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${metier.id}`}>
        {/* Un vrai chat déjà vu reste monté quand on change de case : sa conversation est là au retour. */}
        {METIERS.map((m, i) => {
          const demo = demoOf(m);
          if (!demo || !opened.has(m.id)) return null;
          const example = i === 0;
          return (
            <div key={m.id} className={`${PANEL} ${m.id === metier.id ? 'flex' : 'hidden'}`}>
              <ChatWidget
                chatbotId={demo.corpusId}
                apiEndpoint="/api/public-chat"
                placeholder="Posez votre question…"
                className="min-h-0"
                accentColor={LANDING_ACCENT}
                loadingMessages={demo.config.loadingMessages}
                allowUploads={demo.config.allowUploads}
                allowDictation={demo.config.allowDictation}
                showLoadingSteps={demo.config.showLoadingSteps}
                appearance={example && demo.config.appearance ? { ...demo.config.appearance, welcomeMessage: null } : demo.config.appearance}
                allowNewConversation
                startFresh
                emptyState={
                  example && (
                    <div className="flex flex-col gap-3">
                      <p className={`bg-brand-500 text-white ${QUESTION}`}>{m.question}</p>
                      <ExampleAnswer metier={m} />
                      <p className="text-[15px] font-semibold leading-6">À vous : posez une question, ou choisissez-en une.</p>
                    </div>
                  )
                }
              />
            </div>
          );
        })}
        {!isLive && (
          <div className={`${PANEL} flex`}>
            <p className="border-b border-brand-100 px-[18px] py-3 text-base font-semibold leading-6">
              Votre assistant, {metier.label.toLowerCase()}
            </p>
            {/* key : la conversation repart du haut à chaque changement de métier. */}
            <div
              key={metier.id}
              tabIndex={0}
              role="group"
              aria-label="Exemple de conversation"
              className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overflow-x-hidden p-4 [scrollbar-width:thin] motion-safe:animate-fade"
            >
              {answered.has(metier.id) ? (
                <>
                  <p className={`bg-brass-200/70 ${QUESTION}`}>{metier.question}</p>
                  <div role="status" className="flex-shrink-0">
                    <ExampleAnswer metier={metier} />
                  </div>
                  <p className={`bg-brass-200/70 ${QUESTION}`}>Vous pouvez me recontacter demain ?</p>
                  <p className={`max-w-[85%] self-start ${ANSWER}`}>
                    Bien sûr. Indiquez-moi votre email ou votre téléphone, je transmets votre demande à l’équipe.
                  </p>
                </>
              ) : (
                <>
                  <p className={`max-w-[85%] self-start ${ANSWER}`}>
                    Bonjour ! Cliquez sur la question pour voir un exemple de réponse.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAnswered((prev) => new Set(prev).add(metier.id))}
                    className="min-h-11 self-start rounded-full border border-brand-500 bg-white px-4 py-2 text-left text-base font-medium leading-6 transition-colors hover:bg-brand-50"
                  >
                    {metier.question}
                  </button>
                </>
              )}
            </div>
            <div className="border-t border-brand-100 p-3">
              <Link href="/demos" className={`${FIELD} text-slate-600 hover:border-brand-500`}>
                Posez vos propres questions
                <span className={FIELD_BUTTON}>Essayer</span>
              </Link>
            </div>
          </div>
        )}
      </div>
      <p className="text-[15px] leading-6 text-slate-600">
        {isLive
          ? 'Assistant réel, sur le catalogue d’une entreprise inventée : posez-lui vos questions.'
          : 'Entreprises, produits et prix donnés en exemple.'}{' '}
        {cardsNote}
      </p>
    </div>
  );
}
