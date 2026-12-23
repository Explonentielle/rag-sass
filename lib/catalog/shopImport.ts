import { decodeEntities, htmlToText } from '@/lib/catalog/parseFeed';
import { CATALOG_MAX_ROWS, type CatalogRow } from '@/lib/catalog/parseCatalog';
import { HostThrottle, type Clock } from '@/lib/catalog/productPages';
import { isAllowedByRobots, type RobotsRules } from '@/lib/connectors/siteLinks';
import type { ShopJsonFetch } from '@/lib/rag/extract';

// Import direct du catalogue d'une boutique Shopify ou WooCommerce par son
// adresse (roadmap V2 P3.22), sans application ni clé : Shopify publie
// `/products.json`, WooCommerce sa Store API `/wp-json/wc/store/v1/products`.
// Chaque produit devient une ligne de catalogue aux colonnes que l'import
// reconnaît déjà (id, Titre, Lien, Image, Description, Prix, Disponibilité…),
// puis tout suit le chemin d'un fichier. La lecture paginée se fait sur le
// travailleur du VPS ; la route d'import ne fait que sonder la boutique.
// Réseau injecté (ShopDeps) : tout se teste sans boutique réelle.

export type ShopPlatform = 'shopify' | 'woocommerce';

/** Boutique à lire : plateforme et adresse du point d'entrée des produits, sans paramètres. */
export interface ShopSource {
  platform: ShopPlatform;
  url: string;
}

export interface ShopDeps {
  fetchJson(url: string): Promise<ShopJsonFetch>;
  readRobots(origin: string): Promise<RobotsRules>;
  clock: Clock;
}

export const SHOP_LABELS: Record<ShopPlatform, string> = { shopify: 'Shopify', woocommerce: 'WooCommerce' };
/** Taille de page maximale acceptée par chaque plateforme. */
export const SHOP_PAGE_SIZES: Record<ShopPlatform, number> = { shopify: 250, woocommerce: 100 };
/** Refus 429 de suite sur une même page avant d'abandonner la lecture. */
export const MAX_RATE_LIMIT_RETRIES = 5;
/** Échecs passagers (5xx, délai, réseau) de suite sur une même page avant d'abandonner. */
export const MAX_TRANSIENT_RETRIES = 3;
const MAX_VARIANTS_LISTED = 50;
const MAX_IMAGES = 4;
const POINTER_KEY = 'corpus_ai_shop';

export const SHOP_ERRORS = {
  robots:
    'Le fichier robots.txt de la boutique interdit la lecture de son catalogue, et Corpus.ai le respecte. Importez plutôt le flux produits XML de la boutique ou un export CSV du catalogue.',
  rateLimited:
    'La boutique a refusé trop de requêtes de suite (limite de débit) : réessayez dans quelques minutes, ou importez un export CSV du catalogue.',
  unavailable: 'La boutique ne répond pas (site indisponible ou trop lent) : réessayez plus tard.',
  otherSite: 'La boutique redirige vers une autre adresse : collez l’adresse principale de la boutique, celle qui s’affiche dans le navigateur.',
  blocked: 'Adresse refusée : seules les adresses publiques en http ou https sont acceptées.',
  wooApiOff:
    'Boutique WooCommerce détectée, mais son catalogue public (Store API) est désactivé ou bloqué. Importez plutôt le flux produits XML de la boutique (extension de flux Google Merchant) ou un export CSV (dans WordPress : Produits, puis Exporter).',
  shopifyClosed:
    'Boutique Shopify détectée, mais son catalogue public ne répond pas (boutique protégée par un mot de passe ou catalogue bloqué). Importez plutôt un export CSV des produits (dans Shopify : Produits, puis Exporter).',
  prestashop:
    'Boutique PrestaShop détectée : son webservice demande une clé, Corpus.ai ne le lit pas. Importez plutôt le flux produits XML de la boutique (module Google Merchant Center) ou un export CSV du catalogue (Catalogue, puis Produits, puis Exporter).',
  unexpected: 'La boutique a renvoyé une réponse inattendue en cours de lecture : réessayez plus tard, ou importez un export CSV du catalogue.',
};

const SHOPIFY_ENDPOINT = /\/products\.json$/i;
const WOO_ENDPOINT = /\/wp-json\/wc\/store(?:\/v1)?\/products\/?$/i;

/** Adresse qui désigne déjà le catalogue d'une boutique (`/products.json`, Store API) ; null sinon. */
export function shopSourceFromUrl(raw: string): ShopSource | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (SHOPIFY_ENDPOINT.test(url.pathname)) return { platform: 'shopify', url: `${url.origin}${url.pathname}` };
  if (WOO_ENDPOINT.test(url.pathname)) {
    return { platform: 'woocommerce', url: `${url.origin}${url.pathname.replace(WOO_ENDPOINT, '/wp-json/wc/store/v1/products')}` };
  }
  return null;
}

/** Points d'entrée à sonder pour une adresse de boutique : Shopify puis WooCommerce, à la racine du site. */
export function shopCandidates(raw: string, first: ShopPlatform | null = null): ShopSource[] {
  const explicit = shopSourceFromUrl(raw);
  if (explicit) return [explicit];
  const { origin } = new URL(raw.trim());
  const all: ShopSource[] = [
    { platform: 'shopify', url: `${origin}/products.json` },
    { platform: 'woocommerce', url: `${origin}/wp-json/wc/store/v1/products` },
  ];
  return first ? [...all.filter((c) => c.platform === first), ...all.filter((c) => c.platform !== first)] : all;
}

/** Adresse d'une page du catalogue ; `size` réduit la page pour une simple sonde. */
export function shopPageUrl(source: ShopSource, page: number, size = SHOP_PAGE_SIZES[source.platform]): string {
  return source.platform === 'shopify' ? `${source.url}?limit=${size}&page=${page}` : `${source.url}?per_page=${size}&page=${page}`;
}

/** Nom de l'import, affiché au client ; l'extension donne le format lu par le travailleur. */
export function shopFilename(source: ShopSource): string {
  return `Boutique ${SHOP_LABELS[source.platform]} ${new URL(source.url).hostname}.json`;
}

/** Fichier déposé dans Storage à la place du catalogue : le travailleur y lit quelle boutique parcourir. */
export function shopPointer(source: ShopSource): Buffer {
  return Buffer.from(JSON.stringify({ [POINTER_KEY]: source }));
}

/** Boutique désignée par un fichier d'import, null pour un vrai catalogue. */
export function readShopPointer(content: Buffer): ShopSource | null {
  if (content.byteLength > 4096) return null;
  try {
    const parsed = JSON.parse(content.toString('utf-8'));
    const pointer = parsed?.[POINTER_KEY];
    if (!pointer || typeof pointer.url !== 'string') return null;
    const source = shopSourceFromUrl(pointer.url);
    return source && source.platform === pointer.platform ? source : null;
  } catch {
    return null;
  }
}

/** Plateforme trahie par le code d'une page d'accueil, pour un message clair quand le catalogue public ne répond pas. */
export function shopMarker(html: string | null | undefined): ShopPlatform | 'prestashop' | null {
  if (!html) return null;
  if (/cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(html)) return 'shopify';
  if (/content=["']PrestaShop|var prestashop\b|\/modules\/ps_/i.test(html)) return 'prestashop';
  if (/woocommerce|\/wc\/store\//i.test(html)) return 'woocommerce';
  return null;
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Texte lisible d'un champ de boutique : HTML retiré, entités décodées. */
function plain(value: unknown): string {
  const text = str(value);
  return text ? decodeEntities(htmlToText(text)).trim() : '';
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function isShopifyPayload(json: unknown): json is { products: unknown[] } {
  if (!isObject(json) || !Array.isArray(json.products)) return false;
  const first = json.products[0];
  return first === undefined || (isObject(first) && 'handle' in first && Array.isArray(first.variants));
}

export function isWooPayload(json: unknown): json is unknown[] {
  if (!Array.isArray(json)) return false;
  const first = json[0];
  return first === undefined || (isObject(first) && isObject(first.prices) && 'permalink' in first);
}

function isPayload(platform: ShopPlatform, json: unknown): boolean {
  return platform === 'shopify' ? isShopifyPayload(json) : isWooPayload(json);
}

// Virgule décimale : le lecteur de prix du catalogue (parsePrice) lit « 19.90 » comme 19.
function frenchAmount(amount: number): string {
  return amount.toFixed(2).replace('.', ',');
}

/** Prix Shopify (« 19.90 », sans devise dans /products.json) en « 19,90 » ; '' si illisible. */
function shopifyPrice(value: unknown): string {
  const amount = Number(str(value));
  return str(value) && Number.isFinite(amount) ? frenchAmount(amount) : '';
}

function availability(inStock: boolean | null, backorder = false): string {
  if (inStock === null) return '';
  if (inStock) return 'En stock';
  return backorder ? 'En réapprovisionnement' : 'Épuisé';
}

/** Produits de `/products.json` en lignes de catalogue : un produit par ligne, variantes résumées en colonnes. */
export function shopifyRows(products: unknown[], origin: string): CatalogRow[] {
  const rows: CatalogRow[] = [];
  for (const product of products) {
    if (!isObject(product)) continue;
    const variants = list(product.variants).filter(isObject);
    const options = list(product.options).filter(isObject);
    const row: CatalogRow = { id: str(product.id), Titre: plain(product.title) };
    const handle = str(product.handle);
    if (handle) row.Lien = `${origin}/products/${encodeURIComponent(handle)}`;
    const images = list(product.images)
      .map((i) => (isObject(i) ? str(i.src) : ''))
      .filter((src) => /^https?:\/\//i.test(src) || src.startsWith('//'))
      .map((src) => (src.startsWith('//') ? `https:${src}` : src));
    if (images.length > 0) row.Image = unique(images).slice(0, MAX_IMAGES).join(', ');
    const description = plain(product.body_html);
    if (description) row.Description = description;
    if (str(product.vendor)) row.Marque = plain(product.vendor);
    if (str(product.product_type)) row.Catégorie = plain(product.product_type);
    const tags = Array.isArray(product.tags) ? product.tags.map(str) : str(product.tags).split(',').map((t) => t.trim());
    if (unique(tags).length > 0) row.Étiquettes = unique(tags).join(', ');

    const priced = variants
      .map((v) => ({ v, amount: Number(str(v.price)) }))
      .filter(({ v, amount }) => str(v.price) && Number.isFinite(amount));
    if (priced.length > 0) {
      const cheapest = priced.reduce((a, b) => (b.amount < a.amount ? b : a));
      const highest = Math.max(...priced.map((p) => p.amount));
      row.Prix = frenchAmount(cheapest.amount);
      if (highest > cheapest.amount) row['Prix maximum'] = frenchAmount(highest);
      const compare = Number(str(cheapest.v.compare_at_price));
      if (Number.isFinite(compare) && compare > cheapest.amount) row['Prix barré'] = frenchAmount(compare);
    }
    const known = variants.filter((v) => typeof v.available === 'boolean');
    if (known.length > 0) row.Disponibilité = availability(known.some((v) => v.available === true));
    // Option unique par défaut de Shopify (« Title » / « Default Title ») : pas une caractéristique.
    for (const option of options) {
      const name = plain(option.name);
      const values = unique(list(option.values).map(plain));
      if (!name || name.toLowerCase() === 'title' || values.length === 0 || values.every((v) => v === 'Default Title')) continue;
      row[name] = values.join(', ');
    }
    const skus = unique(variants.map((v) => str(v.sku)));
    if (skus.length > 0) row.Référence = skus.join(', ');
    if (variants.length > 1) {
      row.Variantes = variants
        .slice(0, MAX_VARIANTS_LISTED)
        .map((v) => {
          const parts = [shopifyPrice(v.price), typeof v.available === 'boolean' ? (v.available ? 'en stock' : 'épuisé') : ''].filter(Boolean);
          return `${plain(v.title) || 'Variante'}${parts.length > 0 ? ` : ${parts.join(', ')}` : ''}`;
        })
        .join(' ; ');
    }
    rows.push(row);
  }
  return rows;
}

/** Montant WooCommerce en unités mineures (« 1990 » avec 2 décimales) en « 19,90 € » ; '' si illisible. */
function wooPrice(value: unknown, prices: Json): string {
  const raw = str(value);
  const minor = Number(prices.currency_minor_unit ?? 2);
  const amount = Number(raw) / 10 ** (Number.isInteger(minor) && minor >= 0 && minor <= 4 ? minor : 2);
  if (!raw || !Number.isFinite(amount)) return '';
  const code = str(prices.currency_code);
  const currency = code === 'EUR' ? '€' : code || plain(prices.currency_symbol);
  return currency ? `${frenchAmount(amount)} ${currency}` : frenchAmount(amount);
}

/** Produits de la Store API WooCommerce en lignes de catalogue. */
export function wooRows(products: unknown[]): CatalogRow[] {
  const rows: CatalogRow[] = [];
  for (const product of products) {
    if (!isObject(product)) continue;
    const prices = isObject(product.prices) ? product.prices : {};
    const row: CatalogRow = { id: str(product.id), Titre: plain(product.name) };
    if (str(product.permalink)) row.Lien = str(product.permalink);
    const images = list(product.images).map((i) => (isObject(i) ? str(i.src) : '')).filter((src) => /^https?:\/\//i.test(src));
    if (images.length > 0) row.Image = unique(images).slice(0, MAX_IMAGES).join(', ');
    const short = plain(product.short_description);
    const long = plain(product.description);
    const description = !short || long.includes(short) ? long : [short, long].filter(Boolean).join('\n\n');
    if (description) row.Description = description;

    const range = isObject(prices.price_range) ? prices.price_range : null;
    const price = wooPrice(range ? range.min_amount : prices.price, prices);
    if (price) row.Prix = price;
    if (range && Number(str(range.max_amount)) > Number(str(range.min_amount))) row['Prix maximum'] = wooPrice(range.max_amount, prices);
    if (!range && product.on_sale === true && Number(str(prices.regular_price)) > Number(str(prices.price))) {
      row['Prix barré'] = wooPrice(prices.regular_price, prices);
    }
    if (typeof product.is_in_stock === 'boolean') row.Disponibilité = availability(product.is_in_stock, product.is_on_backorder === true);
    const categories = unique(list(product.categories).map((c) => (isObject(c) ? plain(c.name) : '')));
    if (categories.length > 0) row.Catégorie = categories.join(', ');
    const tags = unique(list(product.tags).map((t) => (isObject(t) ? plain(t.name) : '')));
    if (tags.length > 0) row.Étiquettes = tags.join(', ');
    const brands = unique(list(product.brands).map((b) => (isObject(b) ? plain(b.name) : '')));
    if (brands.length > 0) row.Marque = brands.join(', ');
    for (const attribute of list(product.attributes).filter(isObject)) {
      const name = plain(attribute.name);
      const values = unique(list(attribute.terms).map((t) => (isObject(t) ? plain(t.name) : '')));
      if (name && values.length > 0 && !(name in row)) row[name] = values.join(', ');
    }
    if (str(product.sku)) row.Référence = str(product.sku);
    rows.push(row);
  }
  return rows;
}

type PageResult = { ok: true; fetched: Extract<ShopJsonFetch, { ok: true }> } | { ok: false; error: string; reason: string };

function errorFor(platform: ShopPlatform, reason: string): string {
  if (reason === 'rate_limited') return SHOP_ERRORS.rateLimited;
  if (reason === 'unavailable') return SHOP_ERRORS.unavailable;
  if (reason === 'other_site') return SHOP_ERRORS.otherSite;
  if (reason === 'blocked') return SHOP_ERRORS.blocked;
  return platform === 'woocommerce' ? SHOP_ERRORS.wooApiOff : SHOP_ERRORS.shopifyClosed;
}

/** Une page, avec pause et nouvel essai bornés sur 429 (Retry-After) et sur échec passager. */
async function fetchPage(source: ShopSource, url: string, deps: ShopDeps, throttle: HostThrottle): Promise<PageResult> {
  const host = new URL(url).hostname;
  let rateLimited = 0;
  let transient = 0;
  for (;;) {
    await throttle.wait(host);
    const fetched = await deps.fetchJson(url);
    if (fetched.ok) return { ok: true, fetched };
    if (fetched.reason === 'rate_limited' && ++rateLimited <= MAX_RATE_LIMIT_RETRIES) {
      throttle.slowDown(host, fetched.retryAfterSeconds);
      continue;
    }
    if (fetched.reason === 'unavailable' && ++transient <= MAX_TRANSIENT_RETRIES) {
      throttle.slowDown(host, null);
      continue;
    }
    return { ok: false, error: errorFor(source.platform, fetched.reason), reason: fetched.reason };
  }
}

export type ShopReadResult =
  | { ok: true; rows: CatalogRow[]; pages: number }
  | { ok: false; error: string; cancelled?: boolean; notShop?: boolean };

/**
 * Lit tout le catalogue d'une boutique, page après page, au plus 2 requêtes par
 * seconde. Une page en échec arrête tout : un catalogue incomplet ferait retirer
 * des produits encore en vente (option « retirer les absents »). `onPage` reçoit
 * le nombre de produits lus et rend false pour arrêter (import annulé).
 */
export async function readShopCatalog(
  source: ShopSource,
  deps: ShopDeps,
  options: { maxProducts?: number; tooManyError?: string; onPage?: (read: number) => Promise<boolean> } = {}
): Promise<ShopReadResult> {
  const maxProducts = Math.min(options.maxProducts ?? CATALOG_MAX_ROWS, CATALOG_MAX_ROWS);
  const size = SHOP_PAGE_SIZES[source.platform];
  const maxPages = Math.ceil(maxProducts / size) + 1;
  const { origin } = new URL(source.url);
  const robots = await deps.readRobots(origin);
  const throttle = new HostThrottle(deps.clock);
  const rows: CatalogRow[] = [];
  const seen = new Set<string>();
  let totalPages: number | null = null;

  for (let page = 1; page <= maxPages; page++) {
    const url = shopPageUrl(source, page);
    const target = new URL(url);
    if (!isAllowedByRobots(robots, `${target.pathname}${target.search}`)) return { ok: false, error: SHOP_ERRORS.robots };
    const result = await fetchPage(source, url, deps, throttle);
    if (!result.ok) return { ok: false, error: result.error };
    const { json } = result.fetched;
    if (!isPayload(source.platform, json)) return page === 1 ? { ok: false, error: SHOP_ERRORS.unexpected, notShop: true } : { ok: false, error: SHOP_ERRORS.unexpected };
    if (page === 1) totalPages = result.fetched.totalPages;

    const items = (source.platform === 'shopify' ? (json as { products: unknown[] }).products : (json as unknown[])).filter(isObject);
    // Une boutique qui ignore le numéro de page renvoie sans fin les mêmes produits : arrêt dès qu'aucun n'est nouveau.
    const fresh = items.filter((p) => {
      const id = str(p.id) || JSON.stringify(p).slice(0, 200);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    if (fresh.length === 0) return { ok: true, rows, pages: page };
    rows.push(...(source.platform === 'shopify' ? shopifyRows(fresh, origin) : wooRows(fresh)));
    if (rows.length > maxProducts) {
      return { ok: false, error: options.tooManyError ?? `La boutique compte plus de ${maxProducts} produits : ${maxProducts} au plus par import.` };
    }
    if (options.onPage && !(await options.onPage(rows.length))) return { ok: false, error: 'Import annulé.', cancelled: true };
    if (totalPages !== null && page >= totalPages) return { ok: true, rows, pages: page };
  }
  return { ok: false, error: options.tooManyError ?? `La boutique compte plus de ${maxProducts} produits : ${maxProducts} au plus par import.` };
}

export type ShopDetection = { ok: true; source: ShopSource } | { ok: false; error: string | null };

/**
 * Sonde prudente d'une adresse avant l'import (route Vercel) : une requête d'un
 * produit par plateforme, robots.txt respecté, 2 requêtes par seconde. Sans
 * boutique reconnue, `error` explique la cause probable (Store API coupée,
 * PrestaShop, robots.txt), ou vaut null s'il n'y a rien de tel.
 */
export async function detectShop(raw: string, deps: ShopDeps, options: { html?: string | null } = {}): Promise<ShopDetection> {
  let origin: string;
  try {
    origin = new URL(raw.trim()).origin;
  } catch {
    return { ok: false, error: null };
  }
  const marker = shopMarker(options.html);
  if (marker === 'prestashop') return { ok: false, error: SHOP_ERRORS.prestashop };
  const candidates = shopCandidates(raw, marker);
  const robots = await deps.readRobots(origin);
  const throttle = new HostThrottle(deps.clock);
  const failures = new Map<ShopPlatform, string>();

  for (const candidate of candidates) {
    const target = new URL(shopPageUrl(candidate, 1, 1));
    if (!isAllowedByRobots(robots, `${target.pathname}${target.search}`)) {
      failures.set(candidate.platform, 'robots');
      continue;
    }
    await throttle.wait(target.hostname);
    const fetched = await deps.fetchJson(target.toString());
    if (fetched.ok && isPayload(candidate.platform, fetched.json)) return { ok: true, source: candidate };
    failures.set(candidate.platform, fetched.ok ? 'not_shop' : fetched.reason);
  }

  // Plateforme reconnue au code de la page ou à l'adresse : la cause de l'échec est donnée au client.
  const platform = marker ?? (candidates.length === 1 ? candidates[0].platform : null);
  const reasons = [...failures.values()];
  if (reasons.includes('blocked')) return { ok: false, error: SHOP_ERRORS.blocked };
  if (platform) {
    const reason = failures.get(platform);
    if (reason === 'robots') return { ok: false, error: SHOP_ERRORS.robots };
    if (reason === 'rate_limited' || reason === 'unavailable' || reason === 'other_site') return { ok: false, error: errorFor(platform, reason) };
    return { ok: false, error: platform === 'woocommerce' ? SHOP_ERRORS.wooApiOff : SHOP_ERRORS.shopifyClosed };
  }
  if (reasons.length > 0 && reasons.every((r) => r === 'other_site')) return { ok: false, error: SHOP_ERRORS.otherSite };
  return { ok: false, error: null };
}
