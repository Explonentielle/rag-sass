// Default loading-indicator rotation (docs/roadmap.md item 47) — neutral
// and professional, since this is what every chatbot shows out of the box
// to real visitors of real businesses (a plumber's site, a medical
// secretary's FAQ...), not just Corpus.ai's own demo. An owner who wants
// something more playful for their brand can override it per chatbot
// (chatbots.loading_messages, migration 0015) — this is only the fallback.
export const DEFAULT_LOADING_MESSAGES = [
  'Je réfléchis...',
  "J'analyse votre question...",
  'Je cherche dans les documents...',
  'Un instant...',
];

/** Resolves a chatbot's effective loading messages: its own custom list if
 * non-empty, otherwise the app default. */
export function resolveLoadingMessages(custom: string[] | null | undefined): string[] {
  const trimmed = (custom ?? []).map((m) => m.trim()).filter(Boolean);
  return trimmed.length > 0 ? trimmed : DEFAULT_LOADING_MESSAGES;
}

// How long each message stays on screen before rotating to the next
// (docs/roadmap.md item 47): short enough that even a fast answer shows
// at least two, long enough to actually be readable.
export const LOADING_MESSAGE_INTERVAL_MS = 1600;

const MAX_STEP_TOPIC_CHARS = 50;

/** Text for a `status` event from the chat routes, or null for an unknown
 * step (keeps the current message rather than showing nothing). */
export function describeLoadingStep(data: { step?: unknown; topic?: unknown; count?: unknown }): string | null {
  if (data.step === 'searching') {
    const topic = typeof data.topic === 'string' ? data.topic.trim() : '';
    if (!topic) return 'Je cherche dans nos informations…';
    const short = topic.length > MAX_STEP_TOPIC_CHARS ? `${topic.slice(0, MAX_STEP_TOPIC_CHARS).trimEnd()}…` : topic;
    return `Je cherche "${short}" dans nos informations…`;
  }
  if (data.step === 'writing') return 'Je rédige la réponse…';
  // Agent de lecture des documents (docs/roadmap.md item 84).
  if (data.step === 'listing') return 'Je parcours la liste des documents…';
  if (data.step === 'reading') {
    const count = typeof data.count === 'number' ? data.count : 0;
    return count > 1 ? `Je lis ${count} documents…` : 'Je lis le document…';
  }
  if (data.step === 'calculating') return 'Je fais le calcul…';
  if (data.step === 'comparing') return 'Je compare les documents…';
  if (data.step === 'saving') return 'J’enregistre…';
  return null;
}
