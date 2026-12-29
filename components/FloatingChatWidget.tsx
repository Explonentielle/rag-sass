'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import ChatWidget from '@/components/ChatWidget';
import { Icon, ICONS } from '@/components/icons';
import { LogoMark } from '@/components/ui/Logo';
import { usePublicWidgetConfig } from '@/components/usePublicWidgetConfig';

/**
 * Floating support widget, shown site-wide (landing + app) when
 * NEXT_PUBLIC_SUPPORT_CHATBOT_ID is configured. Points at the public,
 * unauthenticated /api/public-chat endpoint — see docs/integration.md.
 * Mêmes réglages d'affichage que le widget installé chez un client, chargés à la première ouverture.
 */
export default function FloatingChatWidget() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const chatbotId = process.env.NEXT_PUBLIC_SUPPORT_CHATBOT_ID;
  // /embed est déjà un widget, /demos et ses pages montrent le leur : pas de bulle de support en plus.
  const hidden = !chatbotId || !!pathname?.startsWith('/embed') || !!pathname?.startsWith('/demos');
  const config = usePublicWidgetConfig(chatbotId, open && !hidden);

  if (hidden) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <div className="mb-3 h-[32rem] w-80 sm:w-96">
          {config ? (
            <ChatWidget
              chatbotId={chatbotId as string}
              apiEndpoint="/api/public-chat"
              placeholder="Une question sur Corpus.ai ?"
              className="h-full rounded-xl border border-slate-200 shadow-float"
              loadingMessages={config.loadingMessages}
              allowUploads={config.allowUploads}
              allowDictation={config.allowDictation}
              showLoadingSteps={config.showLoadingSteps}
              appearance={config.appearance}
            />
          ) : (
            <div className="h-full animate-pulse rounded-xl border border-slate-200 bg-white shadow-float" aria-label="Chargement du chat" />
          )}
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Fermer le chat' : 'Ouvrir le chat'}
        className="ml-auto flex h-12 w-12 items-center justify-center rounded-full bg-night-950 text-white shadow-float ring-1 ring-night-700 transition-transform hover:scale-105"
      >
        {open ? <Icon className="h-5 w-5">{ICONS.close}</Icon> : <LogoMark className="h-9 w-9" />}
      </button>
    </div>
  );
}
