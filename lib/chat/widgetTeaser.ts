// Bulle d'invitation du widget (migration 0064) : texte, délai d'apparition et pause après fermeture.

export const DEFAULT_WIDGET_TEASER = 'Une question ? Je vous réponds tout de suite.';
export const WIDGET_TEASER_MAX_CHARS = 120;
export const WIDGET_TEASER_DELAY_MS = 4000;
export const WIDGET_TEASER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
/** Date de fermeture de la bulle, par corpus, dans le navigateur du visiteur. */
export const teaserDismissedKey = (chatbotId: string) => `corpus-teaser-dismissed:${chatbotId}`;

/** Texte de la bulle, ou undefined si le propriétaire l'a désactivée. Texte vide : texte par défaut. */
export function widgetTeaserText(enabled: boolean | null | undefined, text: string | null | undefined): string | undefined {
  if (enabled === false) return undefined;
  const custom = text?.trim();
  return custom ? custom.slice(0, WIDGET_TEASER_MAX_CHARS) : DEFAULT_WIDGET_TEASER;
}

/** La bulle ne revient pas chez un visiteur qui a déjà ouvert le chat, ni dans les 7 jours qui suivent sa fermeture. */
export function teaserAllowed(dismissedAt: string | null, hasOpenedChat: boolean, now: number = Date.now()): boolean {
  if (hasOpenedChat) return false;
  const at = dismissedAt ? Number(dismissedAt) : NaN;
  return Number.isNaN(at) || now - at >= WIDGET_TEASER_SNOOZE_MS;
}
