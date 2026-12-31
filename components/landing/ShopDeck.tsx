'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import ChatWidget from '@/components/ChatWidget';
import ProductCards from '@/components/ProductCards';
import type { ProductCard } from '@/lib/chat/productCards';
import type { PublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';
import { LANDING_ACCENT, LANDING_SHOPS, type LandingShop } from '@/lib/landing/shops';

/** Corpus de démonstration d'une carte : identifiant et réglages d'affichage. */
export interface LiveDemo {
  corpusId: string;
  config: PublicWidgetConfig;
}

// Place de chaque onglet (3 rem sur téléphone, 5,5 rem dès sm, 6,875 rem dès xl) : la photo de la carte s'y prolonge.
const TABS = [
  { tab: 'left-4', photo: '-left-4' },
  { tab: 'left-16 sm:left-[6.5rem] xl:left-[7.875rem]', photo: '-left-16 sm:-left-[6.5rem] xl:-left-[7.875rem]' },
  { tab: 'left-28 sm:left-48 xl:left-[14.75rem]', photo: '-left-28 sm:-left-48 xl:-left-[14.75rem]' },
  { tab: 'left-40 sm:left-[17.5rem] xl:left-[21.625rem]', photo: '-left-40 sm:-left-[17.5rem] xl:-left-[21.625rem]' },
  { tab: 'left-52 sm:left-[23rem] xl:left-[28.5rem]', photo: '-left-52 sm:-left-[23rem] xl:-left-[28.5rem]' },
  { tab: 'left-64 sm:left-[28.5rem] xl:left-[35.375rem]', photo: '-left-64 sm:-left-[28.5rem] xl:-left-[35.375rem]' },
];
const TAB_WIDTH = 'w-12 sm:w-[5.5rem] xl:w-[6.875rem]';

/** Photo aux dimensions de l'ensemble onglets + carte : l'onglet et la carte en montrent chacun leur morceau, sans raccord visible. */
function DeckPhoto({ shop, className, eager, alt = '' }: { shop: LandingShop; className: string; eager: boolean; alt?: string }) {
  return (
    <div className={`absolute h-[100cqh] w-[100cqw] ${className}`}>
      <Image
        src={shop.photo}
        alt={alt}
        fill
        priority={eager}
        loading={eager ? undefined : 'eager'}
        fetchPriority={eager ? undefined : 'low'}
        sizes="(min-width: 1024px) 760px, 100vw"
        className="object-cover"
      />
    </div>
  );
}

function ExampleChat({ shop, products }: { shop: LandingShop; products: ProductCard[] }) {
  return (
    <div role="group" aria-label="Exemple de conversation" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <p className="max-w-[85%] self-end rounded-xl rounded-br-md bg-brand-500 px-4 py-2.5 text-base text-white">{shop.example.question}</p>
      <div className="rounded-xl rounded-bl-md border border-slate-200 px-4 py-2.5 text-base">
        <p>{shop.example.answer.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}</p>
        <ProductCards products={products} />
      </div>
      <p className="mt-auto pt-2 text-sm text-slate-500">Exemple : l’assistant de démonstration est indisponible pour le moment.</p>
    </div>
  );
}

/**
 * Cartes de la page d'accueil (roadmap V2 P6.43) : un onglet par commerce, sa photo et son vrai chat.
 * Chaque carte et son onglet forment une seule pièce ; celle du dessus sort et se glisse sous l'autre. Les conversations déjà commencées restent en place.
 */
export default function ShopDeck({
  live,
  examples,
  cardsNote,
}: {
  live: Record<string, LiveDemo>;
  examples: Record<string, ProductCard[]>;
  cardsNote: string;
}) {
  const [front, setFront] = useState(LANDING_SHOPS[0].id);
  const [previous, setPrevious] = useState<string | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([LANDING_SHOPS[0].id]));
  // Onglet cliqué pendant le mouvement : joué à la fin, au lieu d'interrompre la carte en plein vol.
  const nextRef = useRef<string | null>(null);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Les autres chats se préparent une fois la page posée : construits au clic, ils retardaient l'animation.
  useEffect(() => {
    const timer = setTimeout(() => setOpened(new Set(LANDING_SHOPS.map((s) => s.id))), 1500);
    return () => clearTimeout(timer);
  }, []);

  function select(id: string) {
    if (previous !== null) {
      nextRef.current = id;
      return;
    }
    show(id);
  }

  function show(id: string) {
    const next = id !== front;
    setPrevious(next && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? front : null);
    setFront(id);
    setOpened((prev) => new Set(prev).add(id));
  }

  function onMoveEnd() {
    const next = nextRef.current;
    nextRef.current = null;
    show(next ?? front);
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (index + step + LANDING_SHOPS.length) % LANDING_SHOPS.length;
    select(LANDING_SHOPS[next].id);
    tabRefs.current[next]?.focus();
  }

  return (
    // isolate : l'ordre des éléments reste interne, le menu collé en haut passe toujours devant.
    <div className="isolate">
      <h2 id="essai-titre" className="mb-3 text-lg font-semibold leading-7">
        Essayez-le, posez une question
      </h2>
      <div className="relative h-[46.875rem] sm:h-[39.375rem]">
        <div role="tablist" aria-labelledby="essai-titre" className="absolute inset-x-0 top-0 z-40 h-[3.25rem]">
          {LANDING_SHOPS.map((shop, i) => (
            <button
              key={shop.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${shop.id}`}
              aria-label={shop.label}
              aria-selected={shop.id === front}
              aria-controls={`${baseId}-panel-${shop.id}`}
              tabIndex={shop.id === front ? 0 : -1}
              onClick={() => select(shop.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`absolute bottom-0 h-full ${TAB_WIDTH} rounded-t-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${TABS[i].tab}`}
            />
          ))}
        </div>
        {LANDING_SHOPS.map((shop, i) => {
          const active = shop.id === front;
          const demo = live[shop.demoId];
          return (
            <div
              key={shop.id}
              onAnimationEnd={(e) => {
                if (e.animationName === 'deck-out') onMoveEnd();
              }}
              className={`absolute bottom-2.5 left-0 right-4 top-0 [container-type:size] ${active ? 'z-20' : 'z-10 translate-x-3.5 translate-y-2.5'} ${
                previous === null ? '' : active ? 'animate-deck-in' : shop.id === previous ? 'animate-deck-out' : ''
              }`}
            >
              <div aria-hidden className={`absolute top-0 h-[3.25rem] ${TAB_WIDTH} overflow-hidden rounded-t-xl text-sm font-semibold text-white ${TABS[i].tab}`}>
                <DeckPhoto shop={shop} className={`top-0 ${TABS[i].photo}`} eager={i === 0} />
                <div className="absolute inset-0 bg-slate-950/65" />
                <div className="absolute inset-x-0 bottom-0 flex h-11 items-center justify-center sm:justify-start sm:px-3">
                  <Image src={shop.photo} alt="" width={64} height={64} className="h-8 w-8 rounded-lg object-cover sm:hidden" />
                  <span className="hidden truncate sm:inline">{shop.label}</span>
                </div>
              </div>
              <div
                role="tabpanel"
                id={`${baseId}-panel-${shop.id}`}
                aria-labelledby={`${baseId}-tab-${shop.id}`}
                inert={!active}
                className="absolute inset-x-0 bottom-0 top-[3.25rem] flex flex-col justify-end overflow-hidden rounded-2xl p-3 shadow-float sm:flex-row sm:p-4"
              >
                <DeckPhoto shop={shop} className="-top-[3.25rem] left-0" eager={i === 0} alt={shop.photoAlt} />
                {/* Le voile de l'onglet se fond dans le haut de la photo : pas de coupure entre les deux. */}
                <div aria-hidden className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-950/65 to-transparent" />
                {opened.has(shop.id) && (
                  <div className="relative flex h-[34rem] w-full flex-col overflow-hidden rounded-xl bg-white shadow-lifted sm:h-full sm:max-w-[25rem]">
                    {demo?.config.appearance ? (
                      <ChatWidget
                        chatbotId={demo.corpusId}
                        apiEndpoint="/api/public-chat"
                        placeholder="Posez votre question…"
                        className="min-h-0"
                        accentColor={LANDING_ACCENT}
                        loadingMessages={demo.config.loadingMessages}
                        allowUploads={false}
                        allowDictation={demo.config.allowDictation}
                        showLoadingSteps={demo.config.showLoadingSteps}
                        appearance={{ ...demo.config.appearance, botName: 'Conseiller', logoUrl: null, welcomeMessage: null, suggestedQuestions: shop.questions }}
                        emptyState={<p className="text-xl font-semibold leading-7">{shop.welcome}</p>}
                        allowNewConversation
                        startFresh
                        compact
                      />
                    ) : (
                      <ExampleChat shop={shop} products={examples[shop.id] ?? []} />
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-slate-500">
        {live[LANDING_SHOPS.find((s) => s.id === front)?.demoId ?? '']
          ? 'Assistant réel, sur le catalogue d’une entreprise inventée.'
          : 'Entreprise, produits et prix donnés en exemple.'}{' '}
        {cardsNote}
      </p>
    </div>
  );
}
