import type { ProductCard } from '@/lib/chat/productCards';

const SAFE_URL = /^https?:\/\//i;

/** Texte partagé depuis les cartes produit (roadmap V2 G1) : une ligne par fiche, avec son prix et son lien. */
export function productsShareText(products: ProductCard[]): string {
  return products
    .map((p) => `${[p.title, p.price].filter(Boolean).join(', ')}${p.url && SAFE_URL.test(p.url) ? ` : ${p.url}` : ''}`)
    .join('\n');
}

type ShareNavigator = { share?: (data: { text: string }) => Promise<void>; clipboard?: { writeText: (text: string) => Promise<void> } };

/** Menu de partage du téléphone s'il existe et s'il est permis dans l'iframe, sinon copie. */
export async function shareProducts(products: ProductCard[], nav: ShareNavigator): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const text = productsShareText(products);
  if (nav.share) {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    if (!nav.clipboard) return 'failed';
    await nav.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
