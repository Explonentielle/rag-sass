import { revalidateTag, unstable_cache } from 'next/cache';
import { getAdminClient } from '@/lib/supabase/admin';
import { loadPublicWidgetConfig, type PublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';
import { logWarn } from '@/lib/logger';

// Réglages du widget installé chez un client (/embed), gardés en cache : la page relisait la base à chaque
// visite (0,5 à 1 s avant l'affichage du bouton, mesuré le 2026-12-21). Vidé à chaque enregistrement.
// Une minute et non cinq : l'état du quota en fait partie (roadmap V2 P6.18) et sa bascule (nouveau mois) n'a aucun événement à écouter.
const WIDGET_CONFIG_TTL_SECONDS = 60;

export const widgetConfigTag = (chatbotId: string) => `widget-config:${chatbotId}`;

export function loadCachedPublicWidgetConfig(chatbotId: string): Promise<PublicWidgetConfig> {
  return unstable_cache(() => loadPublicWidgetConfig(getAdminClient(), chatbotId), ['public-widget-config', chatbotId], {
    revalidate: WIDGET_CONFIG_TTL_SECONDS,
    tags: [widgetConfigTag(chatbotId)],
  })();
}

/** À appeler après une modification d'un corpus : le widget installé l'affiche au chargement suivant. */
export function invalidateWidgetConfig(chatbotId: string): void {
  try {
    revalidateTag(widgetConfigTag(chatbotId), { expire: 0 });
  } catch (err) {
    logWarn('widget_config.invalidate_failed', { chatbotId, error: err instanceof Error ? err.message : String(err) });
  }
}
