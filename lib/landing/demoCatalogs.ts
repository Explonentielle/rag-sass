import type { ProductCard } from '@/lib/chat/productCards';
import voyage from '@/demo/voyage/catalogue.json';
import materiaux from '@/demo/materiaux/catalogue.json';

// Catalogues inventés des démos (demo/), servis par les pages produit et la modale des réglages de /demos.

export type DemoRow = Record<string, string>;

export interface DemoShop {
  name: string;
  rows: DemoRow[];
  /** Colonnes non affichées dans le tableau d'une page produit. */
  hidden: string[];
  /** Colonne qui regroupe les produits dans la modale (type de voyage, famille de produit). */
  group: string;
  /** Colonne du prix affiché dans la modale. */
  price: string;
}

export const DEMO_SHOPS: Record<string, DemoShop> = {
  'escales-lumiere': { name: 'Escales Lumière', rows: voyage as DemoRow[], hidden: ['Nom', 'Lien', 'Image', 'Description'], group: 'Type', price: 'Prix' },
  'comptoir-verdel': { name: 'Comptoir Verdel', rows: materiaux as DemoRow[], hidden: ['Nom', 'Lien', 'Image', 'Description'], group: 'Famille', price: 'Prix HT' },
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

export interface DemoProductGroup {
  label: string;
  products: { name: string; price: string; href: string }[];
}

/** Produits d'une démo regroupés par type ou famille, dans l'ordre du catalogue. */
export function demoProductGroups(shopSlug: string): DemoProductGroup[] {
  const shop = DEMO_SHOPS[shopSlug];
  if (!shop) return [];
  const groups = new Map<string, DemoProductGroup>();
  for (const row of shop.rows) {
    const label = row[shop.group] || 'Autres';
    const group = groups.get(label) ?? { label, products: [] };
    group.products.push({ name: row['Nom'], price: row[shop.price] ?? '', href: `/demos/${shopSlug}/${row['Référence']}` });
    groups.set(label, group);
  }
  return [...groups.values()];
}
