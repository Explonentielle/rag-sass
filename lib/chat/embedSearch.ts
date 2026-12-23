// Barre de recherche intégrée à la page du client (roadmap V2 G2) : règles pures, partagées par /embed, le composant et le dashboard.

export const DEFAULT_SEARCH_PLACEHOLDER = 'Rechercher un produit ou poser une question';
export const MAX_SEARCH_PLACEHOLDER_CHARS = 80;

/** Source du message de hauteur envoyé à public/widget.js (qui ne peut pas importer ce module : même valeur en dur là-bas). */
export const SEARCH_HEIGHT_MESSAGE_SOURCE = 'corpus-search';

/** bubble : widget.js en bulle ; search : widget.js avec data-mode="search" ; frame : iframe brute posée par le client. */
export type EmbedMode = 'bubble' | 'search' | 'frame';

/** Mode de la page /embed d'après son adresse ; ?widget=1 passe en premier pour ne rien changer à la bulle existante. */
export function resolveEmbedMode(params: { widget?: unknown; mode?: unknown }): EmbedMode {
  if (params.widget === '1') return 'bubble';
  if (params.mode === 'search') return 'search';
  return 'frame';
}

/** Texte indicatif du champ, venu de l'attribut data-placeholder du site : une ligne, 80 caractères au plus, sinon le texte par défaut. */
export function readSearchPlaceholder(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!text) return DEFAULT_SEARCH_PLACEHOLDER;
  return text.length > MAX_SEARCH_PLACEHOLDER_CHARS ? text.slice(0, MAX_SEARCH_PLACEHOLDER_CHARS).trimEnd() : text;
}

/** Message de l'iframe vers la page du client : seulement une hauteur en pixels, aucune donnée du visiteur. */
export function searchHeightMessage(height: number): { source: string; height: number } {
  return { source: SEARCH_HEIGHT_MESSAGE_SOURCE, height: Math.max(0, Math.ceil(height)) };
}

/** Code de la bulle flottante, tel qu'affiché dans l'onglet Installer. */
export function bubbleEmbedSnippet(origin: string, chatbotId: string): string {
  return `<script\n  src="${origin}/widget.js"\n  data-chatbot-id="${chatbotId}"\n></script>`;
}

/** Code de la barre de recherche : le conteneur à placer dans la page, puis le script en mode recherche. */
export function searchEmbedSnippet(origin: string, chatbotId: string): string {
  return `<div data-corpus-search></div>\n<script\n  src="${origin}/widget.js"\n  data-chatbot-id="${chatbotId}"\n  data-mode="search"\n></script>`;
}

/** Source des messages de la bulle (components/EmbedBubbleWidget.tsx), en dur aussi dans public/widget.js. */
export const BUBBLE_MESSAGE_SOURCE = 'corpus-widget';

/** Message de l'iframe quand l'assistant est indisponible (roadmap V2 P6.18) : widget.js retire la bulle ou la barre, sans motif. */
export function unavailableMessage(mode: 'bubble' | 'search'): { source: string; unavailable: true } {
  return { source: mode === 'search' ? SEARCH_HEIGHT_MESSAGE_SOURCE : BUBBLE_MESSAGE_SOURCE, unavailable: true };
}
