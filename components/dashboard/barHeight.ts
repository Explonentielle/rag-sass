// Hauteurs discrètes en classes littérales (Tailwind ne génère pas de classe calculée).
const HEIGHTS = ['h-[3px]', 'h-[12%]', 'h-1/4', 'h-[37%]', 'h-1/2', 'h-[62%]', 'h-3/4', 'h-[87%]', 'h-full'];

/** Classe de hauteur d'une barre, en proportion du maximum. */
export function barHeight(value: number, max: number): string {
  return HEIGHTS[value === 0 ? 0 : Math.max(1, Math.round((value / max) * (HEIGHTS.length - 1)))];
}
