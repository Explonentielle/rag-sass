import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import type { RetrievedChunk } from '@/lib/rag/elasticsearch';
import { normalizeTerm } from '@/lib/rag/geo';

// Cartes produit du widget (migration 0062) : pour les fiches de catalogue
// citées par une réponse, ce qu'il faut pour une vignette (nom, image, prix,
// disponibilité, lien), lu dans les lignes « - Clé : valeur » de la fiche.

export interface ProductCard {
  title: string;
  url: string | null;
  images: string[];
  price: string | null;
  availability: string | null;
}

export const PRODUCT_CARDS_MAX = 6;

const WEB_ADDRESS = /^https?:\/\/[^\s<>"']+$/i;

function fieldsOf(content: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const line of content.split('\n')) {
    const match = line.match(/^\s*-\s*([^:\n]{1,60}?)\s+:\s+(.+?)\s*$/);
    if (match && !fields.has(normalizeTerm(match[1]))) fields.set(normalizeTerm(match[1]), match[2]);
  }
  return fields;
}

function firstField(fields: Map<string, string>, test: (key: string) => boolean): string | null {
  for (const [key, value] of fields) if (test(key)) return value;
  return null;
}

/**
 * Réglage du corpus, lu à part (toutes les colonnes) : avant la migration 0062 la
 * colonne n'existe pas et les cartes sont considérées comme activées.
 */
export async function productCardsEnabled(client: SupabaseClient<Database>, chatbotId: string): Promise<boolean> {
  const { data } = await client.from('chatbots').select('*').eq('id', chatbotId).maybeSingle();
  return !!data && data.show_product_cards !== false;
}

/** Produit indisponible d'après sa carte : affiché après les autres. */
const UNAVAILABLE = /rupture|epuise|indisponible|complet/;

/**
 * Cartes des fiches citées, seulement celles qui ont un lien ou une image.
 * Avec la réponse : dans l'ordre où elle cite les produits (la solution
 * conseillée d'abord), les produits indisponibles en dernier. Sans elle :
 * l'ordre des sources.
 */
export function productCards(chunks: RetrievedChunk[], citedFilenames: string[], answer?: string): ProductCard[] {
  const cards: ProductCard[] = [];
  for (const filename of citedFilenames) {
    const chunk = chunks.find((c) => c.card && c.document_filename === filename && /^\s*-\s*(lien|image)\s+:/im.test(c.content));
    if (!chunk) continue;
    const fields = fieldsOf(chunk.content);
    const link = fields.get('lien') ?? '';
    const url = WEB_ADDRESS.test(link) ? link : null;
    const images = (fields.get('image') ?? '').split(/[\s,]+/).filter((v) => WEB_ADDRESS.test(v)).slice(0, 4);
    if (!url && images.length === 0) continue;
    cards.push({
      title: filename.replace(/\.md$/i, ''),
      url,
      images,
      price: firstField(fields, (k) => /^prix\b/.test(k) && !/barre|ancien/.test(k)),
      availability: firstField(fields, (k) => /disponibilite|stock|availability/.test(k)),
    });
  }
  const text = answer ? normalizeTerm(answer) : '';
  const position = (card: ProductCard) => {
    const at = text ? text.indexOf(normalizeTerm(card.title)) : -1;
    return at < 0 ? Number.POSITIVE_INFINITY : at;
  };
  const unavailable = (card: ProductCard) => (card.availability && UNAVAILABLE.test(normalizeTerm(card.availability)) ? 1 : 0);
  return cards
    .map((card, index) => ({ card, index, position: position(card), unavailable: unavailable(card) }))
    .sort((a, b) => a.unavailable - b.unavailable || a.position - b.position || a.index - b.index)
    .slice(0, PRODUCT_CARDS_MAX)
    .map((x) => x.card);
}

/**
 * Envoi des cartes au fil de la réponse (roadmap V2 P3.31) : dès que les fiches sont trouvées,
 * puis à la fin seulement si l'ordre ou la liste change (liste vide comprise, pour les retirer). Renvoie les cartes affichées.
 */
export function createProductCardsSender(isEnabled: () => Promise<boolean>, send: (products: ProductCard[]) => void) {
  let shown: ProductCard[] = [];
  let enabled: boolean | null = null;
  return async (products: ProductCard[]): Promise<ProductCard[]> => {
    if (JSON.stringify(products) === JSON.stringify(shown)) return shown;
    enabled ??= await isEnabled();
    if (!enabled) return shown;
    shown = products;
    send(products);
    return shown;
  };
}
