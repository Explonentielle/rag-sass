// Données produit JSON-LD d'une page (roadmap V2 P3.6) : un site marchand
// déclare souvent nom, référence, prix et disponibilité dans un bloc
// schema.org `Product`. Ils sont mis en tête du texte de la page en lignes
// « Clé : valeur », lues ensuite comme critères (lib/rag/facets.ts).

type Json = Record<string, unknown>;

const AVAILABILITY: Record<string, string> = {
  instock: 'En stock',
  outofstock: 'Rupture de stock',
  preorder: 'Précommande',
  backorder: 'Sur commande',
  limitedavailability: 'Stock limité',
  instoreonly: 'En magasin uniquement',
  discontinued: 'Arrêté',
  soldout: 'Épuisé',
};

function text(value: unknown): string | null {
  if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim().slice(0, 200) || null;
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && 'name' in value) return text((value as Json).name);
  return null;
}

function isProduct(node: Json): boolean {
  const type = node['@type'];
  return type === 'Product' || (Array.isArray(type) && type.includes('Product'));
}

function collectProducts(node: unknown, out: Json[]): void {
  if (Array.isArray(node)) {
    for (const item of node) collectProducts(item, out);
  } else if (node && typeof node === 'object') {
    const obj = node as Json;
    if (isProduct(obj)) out.push(obj);
    if (obj['@graph']) collectProducts(obj['@graph'], out);
  }
}

function formatPrice(price: unknown, currency: unknown): string | null {
  const amount = typeof price === 'number' ? price : typeof price === 'string' ? Number(price.replace(',', '.')) : NaN;
  if (!Number.isFinite(amount)) return null;
  const formatted = amount.toLocaleString('fr-FR', { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return currency === 'EUR' || !currency ? `${formatted} €` : `${formatted} ${String(currency)}`;
}

/** Lignes « Clé : valeur » du premier produit JSON-LD de la page, vide sans produit. */
export function productLinesFromHtml(html: string): string[] {
  const products: Json[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null && products.length === 0) {
    try {
      collectProducts(JSON.parse(match[1].trim()), products);
    } catch {
      // Bloc JSON-LD mal formé : ignoré, la page reste lue normalement.
    }
  }
  const product = products[0];
  if (!product) return [];

  const offers = Array.isArray(product.offers) ? (product.offers[0] as Json | undefined) : (product.offers as Json | undefined);
  const price = offers ? formatPrice(offers.price ?? offers.lowPrice, offers.priceCurrency) : null;
  const availabilityKey = typeof offers?.availability === 'string' ? offers.availability.split('/').pop()?.toLowerCase() ?? '' : '';
  const lines: [string, string | null][] = [
    ['Nom', text(product.name)],
    ['Référence', text(product.sku) ?? text(product.mpn) ?? text(product.gtin13)],
    ['Marque', text(product.brand)],
    ['Catégorie', text(product.category)],
    ['Prix', price],
    ['Disponibilité', AVAILABILITY[availabilityKey] ?? null],
  ];
  return lines.filter((l): l is [string, string] => l[1] !== null).map(([key, value]) => `- ${key} : ${value}`);
}
