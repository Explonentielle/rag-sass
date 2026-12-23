'use client';

import { useEffect } from 'react';
import { unavailableMessage, type EmbedMode } from '@/lib/chat/embedSearch';

// Quota épuisé en mode block (roadmap V2 P6.18) : bulle et barre retirées par public/widget.js, cadre brut neutre, jamais la raison.
export default function EmbedUnavailable({ mode }: { mode: EmbedMode }) {
  useEffect(() => {
    if (mode !== 'frame') window.parent.postMessage(unavailableMessage(mode), '*');
  }, [mode]);

  // Marqueurs vides : fond transparent dès le premier affichage (app/globals.css), sinon un carré gris le temps du chargement.
  if (mode === 'bubble') return <div data-embed-bubble className="hidden" />;
  if (mode === 'search') return <div data-embed-search className="hidden" />;
  return (
    <div className="flex h-screen items-center justify-center bg-white p-6 text-center text-sm text-slate-500">
      Cet assistant n’est pas disponible pour le moment.
    </div>
  );
}
