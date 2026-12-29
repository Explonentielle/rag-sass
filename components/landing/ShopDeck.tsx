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

// Place de chaque carte dans la pile, de la première à la dernière visible ; au-delà, elle est cachée.
const POSES = [
  'z-30',
  'z-10 translate-x-[var(--deck-x)] rotate-[1.8deg] scale-[0.985]',
  'z-[5] -translate-x-2 -rotate-[1.4deg] scale-[0.975]',
];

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
 * Pile de cartes de la page d'accueil (roadmap V2 P6.43) : un onglet par commerce, sa photo et son vrai chat.
 * L'onglet fait passer sa carte devant ; les conversations déjà commencées restent en place.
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
  const [order, setOrder] = useState<string[]>(() => LANDING_SHOPS.map((s) => s.id));
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([LANDING_SHOPS[0].id]));
  const [leaving, setLeaving] = useState<string | null>(null);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const front = order[0];

  // Les autres chats se préparent une fois la page posée : construits au clic, ils retardaient l'animation.
  useEffect(() => {
    const timer = setTimeout(() => setOpened(new Set(LANDING_SHOPS.map((s) => s.id))), 1500);
    return () => clearTimeout(timer);
  }, []);

  function select(id: string) {
    if (id === front) return;
    setLeaving(front);
    setOrder((prev) => [id, ...prev.filter((other) => other !== id)]);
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
    // isolate : l'ordre des cartes reste entre elles, le menu collé en haut passe toujours devant.
    <div className="isolate">
      <h2 id="essai-titre" className="mb-3 text-lg font-semibold leading-7">
        Essayez-le, posez une question
      </h2>
      <div role="tablist" aria-labelledby="essai-titre" className="relative z-40 flex items-end pl-4 [clip-path:inset(-1rem_-1rem_0)]">
        {LANDING_SHOPS.map((shop, i) => {
          const selected = shop.id === front;
          return (
            <button
              key={shop.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${shop.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${shop.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(shop.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`relative flex h-[3.25rem] items-center gap-2.5 rounded-t-xl pr-5 text-base font-semibold transition-[transform,background-color,color] duration-300 ease-out motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                i > 0 ? '-ml-2.5 pl-5' : 'pl-2.5'
              } ${selected ? 'z-10 bg-slate-900 text-white' : 'translate-y-2 bg-slate-200 text-slate-700 hover:translate-y-1 hover:bg-slate-300'}`}
            >
              <Image src={shop.photo} alt="" width={64} height={64} className="h-8 w-8 rounded-lg object-cover" />
              {shop.label}
            </button>
          );
        })}
      </div>

      <div className="relative h-[43rem] [--deck-x:12px] sm:h-[35.5rem] sm:[--deck-x:26px]">
        {LANDING_SHOPS.map((shop) => {
          const rank = order.indexOf(shop.id);
          const active = rank === 0;
          const demo = live[shop.demoId];
          const motion = !active && shop.id === leaving ? 'motion-safe:animate-deck-out' : '';
          return (
            <div
              key={shop.id}
              role="tabpanel"
              id={`${baseId}-panel-${shop.id}`}
              aria-labelledby={`${baseId}-tab-${shop.id}`}
              inert={!active}
              className={`absolute inset-0 flex flex-col justify-end overflow-hidden rounded-2xl border-[6px] border-slate-900 bg-slate-900 p-3 shadow-float transition-transform duration-[560ms] ease-[cubic-bezier(0.3,0,0.1,1)] motion-reduce:transition-none sm:flex-row sm:p-4 ${
                POSES[rank] ?? 'hidden'
              } ${motion}`}
            >
              <Image
                src={shop.photo}
                alt={shop.photoAlt}
                fill
                priority={shop.id === LANDING_SHOPS[0].id}
                sizes="(min-width: 1024px) 760px, 100vw"
                className="object-cover"
              />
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
          );
        })}
      </div>
      <p className="mt-6 text-sm text-slate-500">
        {live[LANDING_SHOPS.find((s) => s.id === front)?.demoId ?? '']
          ? 'Assistant réel, sur le catalogue d’une entreprise inventée.'
          : 'Entreprise, produits et prix donnés en exemple.'}{' '}
        {cardsNote}
      </p>
    </div>
  );
}
