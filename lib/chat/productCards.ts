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

/** Cartes des fiches citées, dans l'ordre des sources ; seulement celles qui ont un lien ou une image. */
export function productCards(chunks: RetrievedChunk[], citedFilenames: string[]): ProductCard[] {
  const cards: ProductCard[] = [];
  for (const filename of citedFilenames) {
    if (cards.length >= PRODUCT_CARDS_MAX) break;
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
  return cards;
}
