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

// Place de chaque onglet, tous les 2,75 rem sur téléphone, 5,25 rem dès sm, 6,5 rem dès xl : la photo de la carte s'y prolonge.
const TABS = [
  { tab: 'left-4', photo: '-left-4' },
  { tab: 'left-[3.75rem] sm:left-[6.25rem] xl:left-[7.5rem]', photo: '-left-[3.75rem] sm:-left-[6.25rem] xl:-left-[7.5rem]' },
  { tab: 'left-[6.5rem] sm:left-[11.5rem] xl:left-56', photo: '-left-[6.5rem] sm:-left-[11.5rem] xl:-left-56' },
  { tab: 'left-[9.25rem] sm:left-[16.75rem] xl:left-[20.5rem]', photo: '-left-[9.25rem] sm:-left-[16.75rem] xl:-left-[20.5rem]' },
  { tab: 'left-48 sm:left-[22rem] xl:left-[27rem]', photo: '-left-48 sm:-left-[22rem] xl:-left-[27rem]' },
  { tab: 'left-[14.75rem] sm:left-[27.25rem] xl:left-[33.5rem]', photo: '-left-[14.75rem] sm:-left-[27.25rem] xl:-left-[33.5rem]' },
];
// Plus large que le pas : chaque onglet passe d'environ un rem sous son voisin de gauche, comme un intercalaire.
const TAB_WIDTH = 'w-14 sm:w-[6.25rem] xl:w-[7.75rem]';
// Zone cliquable limitée au pas : deux onglets ne se disputent jamais un clic.
const TAB_HIT = 'w-11 sm:w-[5.25rem] xl:w-[6.5rem]';
// Rang derrière la carte ouverte : chaque carte dépasse un peu plus en haut et à droite ; les bords gauches restent alignés, sous l'onglet.
// Téléphone : toutes les cartes gardent la même largeur et se décalent ; la changer remettait en page les six chats en plein mouvement.
const DEPTHS = [
  'z-20 right-4 [--deck-y:0px]',
  'z-[15] right-4 [--deck-y:-3px] max-sm:[--deck-x:2px] sm:right-3.5',
  'z-[14] right-4 [--deck-y:-6px] max-sm:[--deck-x:4px] sm:right-3',
  'z-[13] right-4 [--deck-y:-9px] max-sm:[--deck-x:6px] sm:right-2.5',
  'z-[12] right-4 [--deck-y:-12px] max-sm:[--deck-x:8px] sm:right-2',
  'z-[11] right-4 [--deck-y:-15px] max-sm:[--deck-x:10px] sm:right-1.5',
];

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

  const frontIndex = LANDING_SHOPS.findIndex((s) => s.id === front);

  return (
    // isolate : l'ordre des éléments reste interne, le menu collé en haut passe toujours devant.
    <div className="isolate">
      <h2 id="essai-titre" className="mb-7 text-lg font-semibold leading-7">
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
              className={`absolute bottom-0 h-full ${TAB_HIT} rounded-t-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${TABS[i].tab}`}
            />
          ))}
        </div>
        {LANDING_SHOPS.map((shop, i) => {
          const active = shop.id === front;
          const depth = (i - frontIndex + LANDING_SHOPS.length) % LANDING_SHOPS.length;
          const demo = live[shop.demoId];
          return (
            <div
              key={shop.id}
              onAnimationEnd={(e) => {
                if (e.animationName === 'deck-out' || e.animationName === 'deck-tuck') onMoveEnd();
              }}
              className={`absolute bottom-2.5 left-0 top-0 [container-type:size] [transform:translate(var(--deck-x,0px),var(--deck-y))] motion-safe:transition-transform motion-safe:duration-300 ${DEPTHS[depth]} ${
                previous === null ? '' : active ? 'animate-deck-in' : shop.id === previous ? 'animate-deck-tuck sm:animate-deck-out' : ''
              }`}
            >
              <div aria-hidden className={`absolute top-0 h-[3.25rem] ${TAB_WIDTH} overflow-hidden rounded-t-xl text-xs xl:text-sm font-semibold text-white shadow-divider ${TABS[i].tab}`}>
                <DeckPhoto shop={shop} className={`top-0 ${TABS[i].photo}`} eager={i === 0} />
                <div className={`absolute inset-0 rounded-t-xl border-x border-t border-white/25 ${active ? 'bg-slate-950/65' : 'bg-slate-950/55'}`} />
                {/* Le début de l'onglet est sous son voisin : le nom commence après. */}
                <div className="absolute inset-x-0 bottom-0 flex h-11 items-center pl-[1.125rem] sm:pl-[1.375rem] xl:pl-7">
                  <Image src={shop.photo} alt="" width={64} height={64} className="h-7 w-7 rounded-md object-cover sm:hidden" />
                  <span className="hidden truncate sm:inline">{shop.label}</span>
                </div>
              </div>
              <div
                role="tabpanel"
                id={`${baseId}-panel-${shop.id}`}
                aria-labelledby={`${baseId}-tab-${shop.id}`}
                inert={!active}
                className="absolute inset-x-0 bottom-0 top-[3.25rem] flex flex-col justify-end overflow-hidden rounded-2xl p-3 shadow-divider sm:flex-row sm:p-4"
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
                        className={`min-h-0 ${active && previous !== null ? 'max-sm:animate-deck-text' : ''}`}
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
