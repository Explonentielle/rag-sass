// Widget public : au-delà de ce délai sans message, le visiteur repart sur une conversation neuve (l'ancienne reste dans le dashboard).
export const PUBLIC_RESUME_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Vrai si la dernière conversation d'un visiteur est assez récente pour être rouverte au chargement du widget. */
export function shouldResumeConversation(updatedAt: string, now: number = Date.now()): boolean {
  const last = Date.parse(updatedAt);
  if (Number.isNaN(last)) return false;
  return now - last < PUBLIC_RESUME_WINDOW_MS;
}
