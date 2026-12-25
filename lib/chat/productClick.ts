import type { ProductCard } from '@/lib/chat/productCards';

// Clic vers une fiche produit, depuis une carte ou un lien du texte (roadmap V2 P6.34).

/** Produit dont ce lien ouvre la fiche, sinon null. */
export function clickedProduct(products: ProductCard[], href: string): ProductCard | null {
  return products.find((p) => p.url && URL.canParse(p.url) && new URL(p.url).href === href) ?? null;
}

const reported = new Set<string>();

/** Signale le clic une seule fois par produit et par page ouverte, sans retarder l'ouverture de la fiche. */
export function reportProductClick(chatbotId: string, products: ProductCard[] | undefined, target: EventTarget): void {
  const link = target instanceof Element ? target.closest('a') : null;
  const product = link && products?.length ? clickedProduct(products, link.href) : null;
  if (!product) return;
  const key = `${chatbotId}:${product.title}`;
  if (reported.has(key)) return;
  reported.add(key);
  void fetch('/api/product-click', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatbotId, product: product.title }),
  }).catch(() => {});
}
