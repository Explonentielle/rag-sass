import type { ProductCard } from '@/lib/chat/productCards';
import voyage from '@/demo/voyage/catalogue.json';
import materiaux from '@/demo/materiaux/catalogue.json';

// Catalogues inventés des démos (demo/), servis par les pages produit et les cartes de l'accueil.

export type DemoRow = Record<string, string>;

export interface DemoShop {
  name: string;
  rows: DemoRow[];
  /** Colonnes non affichées dans le tableau d'une page produit. */
  hidden: string[];
  /** Colonne du prix. */
  price: string;
}

export const DEMO_SHOPS: Record<string, DemoShop> = {
  'escales-lumiere': { name: 'Escales Lumière', rows: voyage as DemoRow[], hidden: ['Nom', 'Lien', 'Image', 'Description'], price: 'Prix' },
  'comptoir-verdel': { name: 'Comptoir Verdel', rows: materiaux as DemoRow[], hidden: ['Nom', 'Lien', 'Image', 'Description'], price: 'Prix HT' },
};

export function findDemoProduct(shop: string, ref: string): { shop: DemoShop; row: DemoRow } | null {
  const s = DEMO_SHOPS[shop];
  const row = s?.rows.find((r) => r['Référence'] === ref);
  return s && row ? { shop: s, row } : null;
}

/** Fiche d'un produit de démo, telle que le chat l'affiche (exemple de secours de l'accueil, roadmap V2 P6.43). */
export function demoProductCard(shopSlug: string, ref: string): ProductCard | null {
  const found = findDemoProduct(shopSlug, ref);
  if (!found) return null;
  const { shop, row } = found;
  return { title: row['Nom'], url: row['Lien'] || null, images: row['Image'] ? [row['Image']] : [], price: row[shop.price] || null, availability: row['Disponibilité'] || row['Stock'] || null };
}
