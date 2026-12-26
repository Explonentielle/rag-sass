'use client';

import { useEffect, useRef, useState } from 'react';
import ChatWidget from '@/components/ChatWidget';
import { Icon, ICONS } from '@/components/icons';
import type { WidgetAppearance } from '@/lib/chat/widgetAppearance';
import { readableTextOn } from '@/lib/chat/widgetAppearance';
import { readCartReminder, type CartReminder } from '@/lib/chat/cartReminder';
import { WIDGET_TEASER_DELAY_MS, teaserAllowed, teaserDismissedKey } from '@/lib/chat/widgetTeaser';

// Clé de ChatWidget : présente dès que le visiteur a ouvert le chat une fois.
const VISITOR_ID_KEY = 'corpus-visitor-id';
// Autour de la bulle d'invitation : bouton (56), espace (12) et marges du cadre (24), plus l'ombre.
const TEASER_SURROUNDINGS_PX = 100;

/**
 * Self-contained bubble+toggle chrome for the iframe embed (see
 * public/widget.js and docs/integration.md). Unlike FloatingChatWidget
 * (used on Corpus.ai's own pages, positioned by our own CSS), this one
 * lives *inside* the iframe and has no way to draw itself over the host
 * page — instead it tells the parent window whether it's open via
 * postMessage, and public/widget.js resizes/repositions the iframe
 * element itself in response. The two pieces only agree on message shape
 * ({ source: 'corpus-widget', open: boolean, teaser: boolean }) and on sizing staying in
 * sync with public/widget.js's CLOSED/TEASER/OPEN dimensions (72px / 300x170 et plus / 380x580).
 */
export default function EmbedBubbleWidget({
  chatbotId,
  accentColor,
  loadingMessages,
  allowUploads,
  allowDictation,
  showLoadingSteps,
  appearance,
  teaser,
  teaserPreview = false,
}: {
  chatbotId: string;
  accentColor?: string;
  loadingMessages?: string[];
  allowUploads?: boolean;
  allowDictation?: boolean;
  showLoadingSteps?: boolean;
  appearance?: WidgetAppearance;
  /** Bulle d'invitation (migration 0064), absente si désactivée. */
  teaser?: string;
  /** ?corpus_teaser=1 sur le site (public/widget.js) : bulle affichée sans tenir compte des visites précédentes. */
  teaserPreview?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [teaserVisible, setTeaserVisible] = useState(false);
  // Relance de panier (roadmap V2 P6.36) : même bulle, puis accueil et questions du chat sur le panier.
  const [cart, setCart] = useState<CartReminder | null>(null);
  const invitation = cart?.text ?? teaser;
  const teaserRef = useRef<HTMLDivElement>(null);

  // Avant l'annonce d'état ci-dessous : widget.js n'envoie la relance qu'à une iframe qui l'écoute.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== window.parent) return;
      const reminder = readCartReminder(event.data);
      if (!reminder) return;
      setCart(reminder);
      setTeaserVisible(true);
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const bubble = teaserRef.current?.offsetHeight;
    window.parent.postMessage(
      { source: 'corpus-widget', open, teaser: !open && teaserVisible, teaserHeight: bubble ? bubble + TEASER_SURROUNDINGS_PX : undefined },
      '*'
    );
  }, [open, teaserVisible, invitation]);

  // Bulle quelques secondes après l'arrivée, sauf si le visiteur a déjà ouvert le chat ou l'a fermée récemment.
  useEffect(() => {
    if (!teaser) return;
    let allowed = false;
    try {
      allowed =
        teaserPreview ||
        teaserAllowed(localStorage.getItem(teaserDismissedKey(chatbotId)), localStorage.getItem(VISITOR_ID_KEY) !== null);
    } catch {
      allowed = false;
    }
    if (!allowed) return;
    const timer = window.setTimeout(() => setTeaserVisible(true), WIDGET_TEASER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [teaser, teaserPreview, chatbotId]);

  function dismissTeaser() {
    setTeaserVisible(false);
    if (cart) return;
    try {
      localStorage.setItem(teaserDismissedKey(chatbotId), String(Date.now()));
    } catch {
      // Stockage bloqué (navigation privée stricte) : la bulle reviendra à la prochaine visite.
    }
  }

  function toggle() {
    if (teaserVisible) dismissTeaser();
    if (open) setCart(null);
    setOpen(!open);
  }

  // app/globals.css sets a global `body { @apply bg-slate-50 }` for every
  // page. Fine for a normal page, but this iframe gets clipped to a circle
  // (closed) or a rounded panel (open) by public/widget.js — anywhere
  // inside that shape not covered by the button/panel needs to be
  // see-through to the host page behind it, not a slate-colored box.
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
  }, []);

  return (
    <div data-embed-bubble className="flex h-screen flex-col justify-end bg-transparent p-3">
      {open && (
        <div className="mb-3 min-h-0 flex-1">
          <ChatWidget
            chatbotId={chatbotId}
            apiEndpoint="/api/public-chat"
            placeholder="Posez votre question..."
            className="h-full rounded-xl border border-slate-200 shadow-float"
            accentColor={accentColor}
            loadingMessages={loadingMessages}
            allowUploads={allowUploads}
            allowDictation={allowDictation}
            showLoadingSteps={showLoadingSteps}
            appearance={
              cart && appearance ? { ...appearance, welcomeMessage: cart.text, suggestedQuestions: cart.questions } : appearance
            }
            startFresh={!!cart}
          />
        </div>
      )}
      {!open && teaserVisible && invitation && (
        <div ref={teaserRef} className="mb-3 ml-auto flex max-w-[16.5rem] items-start gap-1 rounded-2xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-1.5 text-sm text-slate-800 shadow-float">
          <button type="button" onClick={toggle} className="min-w-0 flex-1 text-left leading-snug hover:text-slate-950">
            {invitation}
          </button>
          <button
            type="button"
            onClick={() => {
              dismissTeaser();
              setCart(null);
            }}
            aria-label="Fermer l’invitation"
            className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <Icon className="h-3.5 w-3.5">{ICONS.close}</Icon>
          </button>
        </div>
      )}
      <button
        onClick={toggle}
        aria-label={open ? 'Fermer le chat' : 'Ouvrir le chat'}
        style={accentColor ? { backgroundColor: accentColor, color: readableTextOn(accentColor) } : undefined}
        className={`ml-auto flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full shadow-float transition-transform hover:scale-105 ${
          accentColor ? '' : 'bg-slate-900 text-white'
        }`}
      >
        <Icon className="h-5 w-5">{open ? ICONS.close : ICONS.chat}</Icon>
      </button>
    </div>
  );
}
