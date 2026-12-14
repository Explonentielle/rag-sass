'use client';

import { useEffect, useState } from 'react';
import type { PublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';

const DEFAULT_CONFIG: PublicWidgetConfig = { allowUploads: false, allowDictation: false, showLoadingSteps: false };

/** Réglages d'affichage du widget d'un corpus (nom, logo, accueil, suggestions), chargés quand `enabled`. */
export function usePublicWidgetConfig(chatbotId: string | null | undefined, enabled = true): PublicWidgetConfig | null {
  const [config, setConfig] = useState<{ id: string; value: PublicWidgetConfig } | null>(null);

  useEffect(() => {
    if (!enabled || !chatbotId || config?.id === chatbotId) return;
    let cancelled = false;
    fetch(`/api/public-chat/config?chatbotId=${encodeURIComponent(chatbotId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((body: PublicWidgetConfig | null) => {
        if (!cancelled) setConfig({ id: chatbotId, value: body ?? DEFAULT_CONFIG });
      });
    return () => {
      cancelled = true;
    };
  }, [chatbotId, enabled, config?.id]);

  return config && config.id === chatbotId ? config.value : null;
}
