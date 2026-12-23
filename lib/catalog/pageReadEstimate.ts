// Durée annoncée avant un import qui lit aussi les pages produits (roadmap V2
// P3.23) : au plus 2 pages par seconde vers un même site, environ 90 par
// minute en comptant le temps de réponse. Sans dépendance serveur : l'écran
// d'import l'utilise aussi.

export const PAGES_PER_MINUTE = 90;

/** Minutes de lecture des pages pour ce nombre de produits, au moins une. */
export function pageReadMinutes(products: number): number {
  return Math.max(1, Math.ceil(products / PAGES_PER_MINUTE));
}

/** « 12 minutes », « 1 h », « 1 h 30 ». */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
}

/** « environ 1 h 30 de plus pour 8 000 produits ». */
export function pageReadEstimate(products: number): string {
  return `environ ${formatMinutes(pageReadMinutes(products))} de plus pour ${products.toLocaleString('fr-FR')} produit${products > 1 ? 's' : ''}`;
}
