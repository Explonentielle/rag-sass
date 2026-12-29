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

// Place de chaque onglet, de largeur fixe : la photo de la carte s'y prolonge et le cercle d'ouverture part de son centre.
const TABS = [
  { tab: 'left-4', photo: '-left-4', origin: '[--tab-x:5.625rem]' },
  { tab: 'left-[10.25rem]', photo: '-left-[10.25rem]', origin: '[--tab-x:14.875rem]' },
];

/** Photo aux dimensions de l'ensemble onglets + carte : l'onglet et la carte en montrent chacun leur morceau, sans raccord visible. */
function DeckPhoto({ shop, className, eager, zoom, alt = '' }: { shop: LandingShop; className: string; eager: boolean; zoom: boolean; alt?: string }) {
  return (
    <div className={`absolute h-[100cqh] w-[100cqw] ${className} ${zoom ? 'motion-safe:animate-deck-zoom' : ''}`}>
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
 * Onglets et carte forment une seule pièce, qui s'ouvre en cercle depuis l'onglet choisi ; les conversations déjà commencées restent en place.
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
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Les autres chats se préparent une fois la page posée : construits au clic, ils retardaient l'animation.
  useEffect(() => {
    const timer = setTimeout(() => setOpened(new Set(LANDING_SHOPS.map((s) => s.id))), 1500);
    return () => clearTimeout(timer);
  }, []);

  function select(id: string) {
    if (id === front) return;
    setPrevious(front);
    setFront(id);
    setOpened((prev) => new Set(prev).add(id));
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
      <div className="relative h-[46.25rem] sm:h-[38.75rem]">
        <div role="tablist" aria-labelledby="essai-titre" className="absolute inset-x-0 top-0 z-30 h-[3.25rem]">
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
              className={`absolute bottom-0 h-full w-[9.25rem] rounded-t-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${TABS[i].tab}`}
            />
          ))}
        </div>
        {previous !== null &&
          LANDING_SHOPS.map(
            (shop, i) =>
              shop.id === front && (
                // Liseré bleu qui devance le cercle, à la forme de l'onglet et de la carte.
                <div key={shop.id} aria-hidden className={`absolute inset-0 z-[15] motion-safe:animate-deck-ring motion-reduce:hidden ${TABS[i].origin}`}>
                  <div className={`absolute top-0 h-[3.25rem] w-[9.25rem] rounded-t-xl bg-brand-500 ${TABS[i].tab}`} />
                  <div className="absolute inset-x-0 bottom-0 top-[3.25rem] rounded-2xl bg-brand-500" />
                </div>
              ),
          )}
        {LANDING_SHOPS.map((shop, i) => {
          const active = shop.id === front;
          const opening = active && previous !== null;
          const demo = live[shop.demoId];
          return (
            <div
              key={shop.id}
              onAnimationEnd={(e) => {
                if (active && e.target === e.currentTarget) setPrevious(null);
              }}
              className={`absolute inset-0 [container-type:size] ${TABS[i].origin} ${
                active ? 'z-20' : shop.id === previous ? 'z-10 motion-reduce:invisible' : 'invisible'
              } ${opening ? 'motion-safe:animate-deck-open' : ''}`}
            >
              <div aria-hidden className="absolute inset-x-0 top-0 h-[3.25rem] bg-white text-base font-semibold">
                {LANDING_SHOPS.map((other, j) => (
                  <div
                    key={other.id}
                    className={`absolute bottom-0 w-[9.25rem] overflow-hidden rounded-t-xl ${TABS[j].tab} ${
                      j === i ? 'h-full text-white' : 'h-11 bg-slate-200 text-slate-700'
                    }`}
                  >
                    {j === i && (
                      <>
                        <DeckPhoto shop={shop} className={`top-0 ${TABS[i].photo}`} eager={i === 0} zoom={opening} />
                        <div className="absolute inset-0 bg-slate-950/65" />
                      </>
                    )}
                    <div className="absolute inset-x-0 bottom-0 flex h-11 items-center gap-2.5 pl-2.5">
                      <Image src={other.photo} alt="" width={64} height={64} className="h-8 w-8 rounded-lg object-cover" />
                      {other.label}
                    </div>
                  </div>
                ))}
              </div>
              <div
                role="tabpanel"
                id={`${baseId}-panel-${shop.id}`}
                aria-labelledby={`${baseId}-tab-${shop.id}`}
                inert={!active}
                className="absolute inset-x-0 bottom-0 top-[3.25rem] flex flex-col justify-end overflow-hidden rounded-2xl p-3 shadow-float sm:flex-row sm:p-4"
              >
                <DeckPhoto shop={shop} className="-top-[3.25rem] left-0" eager={i === 0} zoom={opening} alt={shop.photoAlt} />
                {/* Le voile de l'onglet se fond dans le haut de la photo : pas de coupure entre les deux. */}
                <div aria-hidden className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-950/65 to-transparent" />
                {opened.has(shop.id) && (
                  <div
                    className={`relative flex h-[34rem] w-full flex-col overflow-hidden rounded-xl bg-white shadow-lifted sm:h-full sm:max-w-[25rem] ${
                      opening ? 'motion-safe:animate-deck-pop' : ''
                    }`}
                  >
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
