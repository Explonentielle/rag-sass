import { catalogFilenameFromUrl } from '@/lib/catalog/parseCatalog';
import { detectShop, shopSourceFromUrl, type ShopDeps, type ShopSource } from '@/lib/catalog/shopImport';

// Adresse collée dans l'import de catalogue (roadmap V2 P3.18, P3.22) : un
// fichier (flux XML, JSON, CSV) est téléchargé tel quel ; une page web, un
// format inconnu ou une erreur du site font sonder une boutique Shopify ou
// WooCommerce, dont le catalogue sera lu page par page par le travailleur.

export interface CatalogAddressDeps extends ShopDeps {
  fetchFile(url: string): Promise<{ buffer: Buffer; contentType: string; url: URL }>;
  /** Message à montrer tel quel pour une adresse refusée (interne, trop lourde…), null pour une erreur du site. */
  userMessage(err: unknown): string | null;
}

export type ResolvedCatalogAddress =
  | { kind: 'file'; buffer: Buffer; contentType: string; filename: string }
  | { kind: 'shop'; source: ShopSource }
  | { kind: 'error'; status: 400 | 502; error: string };

export const UNKNOWN_ADDRESS_ERROR =
  'Format non reconnu : il faut un flux XML (Google Merchant, RSS), un JSON, un CSV, ou l’adresse d’une boutique Shopify ou WooCommerce.';
// Les marqueurs d'une boutique (thème Shopify, classes WooCommerce) sont dans les premiers kilo-octets de la page.
const HTML_HEAD_BYTES = 200 * 1024;

/** Réponse qui est une page web et non un fichier de catalogue. */
export function looksLikeHtml(contentType: string, head: string): boolean {
  return /text\/html|application\/xhtml/i.test(contentType) || /^\s*<(?:!doctype html|html)\b/i.test(head.replace(/^﻿/, ''));
}

export async function resolveCatalogAddress(rawUrl: string, deps: CatalogAddressDeps): Promise<ResolvedCatalogAddress> {
  // Adresse qui désigne déjà le catalogue d'une boutique (`/products.json`) : vérifiée, sinon lue comme un simple fichier, comme avant.
  if (shopSourceFromUrl(rawUrl)) {
    const explicit = await detectShop(rawUrl, deps);
    if (explicit.ok) return { kind: 'shop', source: explicit.source };
  }

  let file: Awaited<ReturnType<CatalogAddressDeps['fetchFile']>> | null = null;
  let siteError = false;
  try {
    file = await deps.fetchFile(rawUrl);
  } catch (err) {
    const message = deps.userMessage(err);
    if (message) return { kind: 'error', status: 400, error: message };
    siteError = true;
  }

  const head = file ? file.buffer.subarray(0, HTML_HEAD_BYTES).toString('utf-8') : '';
  const html = file ? looksLikeHtml(file.contentType, head) : false;
  if (file && !html) {
    const filename = catalogFilenameFromUrl(file.url, file.contentType, head.slice(0, 512));
    if (filename) return { kind: 'file', buffer: file.buffer, contentType: file.contentType, filename };
  }

  // Sonde à l'adresse finale (une boutique .myshopify.com redirige vers son domaine principal).
  const detected = await detectShop(file ? file.url.toString() : rawUrl, deps, { html: html ? head : null });
  if (detected.ok) return { kind: 'shop', source: detected.source };
  if (detected.error) return { kind: 'error', status: 400, error: detected.error };
  if (siteError) return { kind: 'error', status: 502, error: 'Le flux n’a pas pu être récupéré.' };
  return { kind: 'error', status: 400, error: UNKNOWN_ADDRESS_ERROR };
}
