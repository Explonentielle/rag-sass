import type { CatalogRow } from '@/lib/catalog/parseCatalog';

// Flux produits XML (roadmap V2 P3.18) : Google Merchant en RSS 2.0 (<item>) ou
// Atom (<entry>), celui de WooCommerce et PrestaShop ; Shopify ne l'expose qu'avec une appli de flux (natif : /products.json, roadmap V2 P3.22).
// Lecture sans dépendance : un produit = un élément <item>/<entry>/<product>,
// ses éléments enfants deviennent des colonnes, sous un libellé français quand
// l'attribut Google est connu (la détection des champs et le modèle le lisent).

const ITEM_TAGS = ['item', 'entry', 'product'];

/** Attribut Google Merchant → libellé de colonne ; null = colonne ignorée. */
const MERCHANT_LABELS: Record<string, string | null> = {
  id: 'id',
  title: 'Titre',
  description: 'Description',
  summary: 'Description',
  content: 'Description',
  updated: null,
  published: null,
  link: 'Lien',
  mobile_link: null,
  image_link: 'Image',
  additional_image_link: 'Image',
  price: 'Prix',
  sale_price: 'Prix soldé',
  sale_price_effective_date: 'Période de solde',
  availability: 'Disponibilité',
  availability_date: 'Date de disponibilité',
  condition: 'État',
  brand: 'Marque',
  gtin: 'EAN',
  mpn: 'Référence fabricant',
  product_type: 'Catégorie',
  google_product_category: null,
  identifier_exists: null,
  adult: null,
  item_group_id: 'Groupe de variantes',
  color: 'Couleur',
  size: 'Taille',
  material: 'Matière',
  pattern: 'Motif',
  gender: 'Genre',
  age_group: "Tranche d'âge",
  product_length: 'Longueur',
  product_width: 'Largeur',
  product_height: 'Hauteur',
  product_weight: 'Poids',
  shipping_weight: null,
  unit_pricing_measure: null,
  unit_pricing_base_measure: null,
  shipping: 'Livraison',
};

const VALUE_LABELS: Record<string, Record<string, string>> = {
  Disponibilité: {
    in_stock: 'En stock',
    'in stock': 'En stock',
    out_of_stock: 'Épuisé',
    'out of stock': 'Épuisé',
    preorder: 'En précommande',
    backorder: 'En réapprovisionnement',
  },
  État: { new: 'Neuf', used: 'Occasion', refurbished: 'Reconditionné' },
};

// Colonnes dont plusieurs occurrences s'ajoutent (images supplémentaires) plutôt que de garder la première.
const REPEATABLE = new Set(['Image', 'Catégorie', 'Livraison']);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  acirc: 'â',
  ccedil: 'ç',
  ocirc: 'ô',
  ucirc: 'û',
  ugrave: 'ù',
  icirc: 'î',
  iuml: 'ï',
  euro: '€',
  rsquo: '’',
  lsquo: '‘',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  ndash: '–',
  mdash: '—',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Texte d'un élément : CDATA tel quel, entités décodées, balises HTML d'un descriptif ramenées à du texte. */
function elementText(inner: string): string {
  // Les sections CDATA restent telles quelles ; le reste est décodé.
  const text = inner
    .split(/(<!\[CDATA\[[\s\S]*?\]\]>)/)
    .map((part) => (part.startsWith('<![CDATA[') ? part.slice(9, -3) : decodeEntities(part)))
    .join('');
  return htmlToText(text);
}

/** Texte d'un descriptif HTML : balises retirées, paragraphes et listes gardés en lignes, entités décodées. */
export function htmlToText(value: string): string {
  if (!/<[a-z!/]/i.test(value)) return value.trim();
  return decodeEntities(
    value
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function localName(tag: string): string {
  return tag.includes(':') ? tag.slice(tag.indexOf(':') + 1) : tag;
}

function attribute(attrs: string, name: string): string | null {
  const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? decodeEntities(m[2] ?? m[3] ?? '') : null;
}

const CHILD = /<([A-Za-z_][\w:.-]*)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1\s*>)/g;

/** Éléments enfants directs d'un produit, en paires (nom local, texte) ; un enfant composé (g:shipping) est aplati. */
function children(content: string): { name: string; tag: string; value: string }[] {
  const out: { name: string; tag: string; value: string }[] = [];
  for (const m of content.matchAll(CHILD)) {
    const [, tag, attrs, , inner] = m;
    const name = localName(tag).toLowerCase();
    if (inner === undefined) {
      // Élément vide : seul le lien Atom (<link href="..."/>) porte une valeur.
      const href = name === 'link' ? attribute(attrs, 'href') : null;
      if (href && (attribute(attrs, 'rel') ?? 'alternate') === 'alternate') out.push({ name, tag, value: href });
      continue;
    }
    const nested = !/^\s*<!\[CDATA\[/.test(inner) && /^\s*<[A-Za-z_]/.test(inner) && !/^\s*<(p|div|br|span|ul|b|strong|em|i)\b/i.test(inner);
    if (nested) {
      const parts = children(inner)
        .map((c) => c.value)
        .filter(Boolean);
      if (parts.length > 0) out.push({ name, tag, value: parts.join(' ') });
      continue;
    }
    out.push({ name, tag, value: elementText(inner) });
  }
  return out;
}

function itemToRow(content: string): CatalogRow {
  const row: CatalogRow = {};
  const sourceTag: Record<string, string> = {};
  for (const { name, tag, value } of children(content)) {
    if (!value) continue;
    const label = name in MERCHANT_LABELS ? MERCHANT_LABELS[name] : name;
    if (label === null) continue;
    const shown = VALUE_LABELS[label]?.[value.toLowerCase()] ?? value;
    if (!(label in row)) {
      row[label] = shown;
      sourceTag[label] = tag;
    } else if (REPEATABLE.has(label) && !row[label].split(', ').includes(shown)) {
      row[label] = `${row[label]}, ${shown}`;
    } else if (sourceTag[label] === tag && row[label] !== shown) {
      // Même élément répété (deux <g:color>) : les valeurs s'ajoutent ; un doublon d'espace de noms (title et g:title) garde la première.
      row[label] = `${row[label]}, ${shown}`;
    }
  }
  return row;
}

/** Lit un flux XML de produits : une ligne par <item>, <entry> ou <product>. */
export function parseProductFeed(text: string): CatalogRow[] {
  const xml = text.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of ITEM_TAGS) {
    const items = [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}\\s*>`, 'gi'))];
    if (items.length > 0) return items.map((m) => itemToRow(m[1])).filter((r) => Object.keys(r).length > 0);
  }
  throw new Error('Aucun produit trouvé dans ce flux XML : il faut des éléments <item>, <entry> ou <product>.');
}
