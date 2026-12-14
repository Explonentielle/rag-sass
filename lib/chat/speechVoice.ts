// Voix de la lecture à voix haute (docs/roadmap.md item 65, roadmap V2 P6.10) : la meilleure voix
// française de l'appareil, gratuite, plutôt que la voix par défaut du système, souvent robotique.

export interface VoiceLike {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
}

// Voix neuronales d'Edge (« Online (Natural) »), voix Google de Chrome, voix améliorées d'Apple.
const NATURAL = /natural|neural|online|premium|enhanced|amélior/i;
const GOOGLE = /google/i;
// Anciennes voix de bureau de Windows, les plus robotiques.
const DESKTOP = /microsoft (hortense|julie|paul)\b(?!.*online)/i;

function score(voice: VoiceLike): number {
  const lang = voice.lang.replace('_', '-').toLowerCase();
  let s = lang === 'fr-fr' ? 10 : 6;
  if (NATURAL.test(voice.name)) s += 5;
  if (GOOGLE.test(voice.name)) s += 3;
  if (DESKTOP.test(voice.name)) s -= 3;
  if (voice.default) s += 1;
  return s;
}

/** La voix française la plus naturelle de la liste, ou null s'il n'y en a aucune (voix par défaut du navigateur). */
export function pickSpeechVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    if (!voice.lang.toLowerCase().startsWith('fr')) continue;
    const s = score(voice);
    if (s > bestScore) {
      best = voice;
      bestScore = s;
    }
  }
  return best;
}
