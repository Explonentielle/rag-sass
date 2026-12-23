import { parse as parseCsv } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import type { CatalogFileFormat } from '@/types/database';
import { parseProductFeed } from '@/lib/catalog/parseFeed';
import { splitPackedColumns } from '@/lib/catalog/packedColumns';

// Import de catalogue (docs/roadmap.md item 105) : un fichier où chaque ligne
// est un produit devient une fiche Markdown par produit. Aucun appel à un
// modèle : titre, lien et clé sont repérés par le nom des colonnes, les autres
// colonnes deviennent des lignes « Clé : valeur » (reprises dans l'en-tête de
// chaque segment, lib/rag/chunkContext.ts).

/** Taille maximale d'un fichier catalogue lu en mémoire par le travailleur. */
export const CATALOG_MAX_BYTES = 200 * 1024 * 1024;
export const CATALOG_MAX_ROWS = 100_000;
/** Au-delà, une colonne devient une section du descriptif plutôt qu'une ligne « Clé : valeur ». */
const SHORT_VALUE_MAX = 300;

export type CatalogRow = Record<string, string>;

export interface CatalogProduct {
  key: string;
  title: string;
  filename: string;
  markdown: string;
  /** Lien de la fiche sur le site du client, lu pendant l'import si l'option est cochée (roadmap V2 P3.23). */
  url: string | null;
}

const TITLE_COLUMNS = ['nom', 'name', 'titre', 'title', 'produit', 'product', 'product_name', 'nom_produit', 'designation', 'libelle', 'intitule'];
const URL_COLUMNS = ['url', 'lien', 'link', 'permalink', 'product_url', 'url_produit', 'lien_produit', 'page'];
// Image du produit : une ou plusieurs adresses (séparées par des virgules ou des espaces), montrées sur les cartes du widget.
const IMAGE_COLUMNS = ['image', 'images', 'image_url', 'url_image', 'image_link', 'photo', 'photos', 'visuel', 'visuels', 'picture', 'img'];
const KEY_COLUMNS = ['id', 'sku', 'ref', 'reference', 'code', 'code_article', 'ean', 'gtin', 'product_id', 'pid', 'id_produit'];
const DESCRIPTION_COLUMNS = ['description', 'descriptif', 'desc', 'details', 'detail', 'resume', 'texte', 'body', 'contenu'];

/** Format d'un fichier catalogue d'après son extension. */
export function detectCatalogFormat(filename: string): CatalogFileFormat | null {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') return 'csv';
  if (ext === 'json' || ext === 'jsonl' || ext === 'ndjson') return 'json';
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
  if (ext === 'xml' || ext === 'rss' || ext === 'atom') return 'xml';
  return null;
}

/**
 * Nom de fichier d'un catalogue récupéré par adresse (roadmap V2 P3.18) : le
 * dernier segment s'il porte une extension connue, sinon d'après le type
 * annoncé ou le contenu. null si le format n'est pas reconnu.
 */
export function catalogFilenameFromUrl(url: URL, contentType: string, head: string): string | null {
  const raw = url.pathname.split('/').filter(Boolean).pop() ?? '';
  let segment: string;
  try {
    segment = decodeURIComponent(raw).slice(0, 150);
  } catch {
    segment = raw.slice(0, 150);
  }
  if (segment && detectCatalogFormat(segment)) return segment;
  const base = (segment.replace(/\.[^.]*$/, '') || url.hostname).replace(/[^\w.-]+/g, '-');
  const type = contentType.toLowerCase();
  const start = head.replace(/^﻿/, '').trimStart();
  if (/xml|rss|atom/.test(type) || start.startsWith('<')) return `${base}.xml`;
  if (/json/.test(type) || start.startsWith('[') || start.startsWith('{')) return `${base}.json`;
  if (/csv|tab-separated/.test(type)) return `${base}.csv`;
  return null;
}

function normalizeHeader(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
}

function toCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(toCell).filter(Boolean).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value).trim();
}

/** Aplati un objet JSON d'un niveau : `{ prix: { min: 5 } }` donne la colonne « prix min ». */
function flattenRecord(record: Record<string, unknown>): CatalogRow {
  const row: CatalogRow = {};
  for (const [key, value] of Object.entries(record)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [sub, subValue] of Object.entries(value as Record<string, unknown>)) row[`${key} ${sub}`] = toCell(subValue);
    } else {
      row[key] = toCell(value);
    }
  }
  return row;
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = [';', ',', '\t'].map((d) => ({ d, n: firstLine.split(d).length - 1 }));
  return counts.sort((a, b) => b.n - a.n)[0].n > 0 ? counts[0].d : ',';
}

function parseJsonRows(text: string): Record<string, unknown>[] {
  const trimmed = text.trim().replace(/^﻿/, '');
  if (trimmed.startsWith('[')) return JSON.parse(trimmed);
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      // Enveloppe courante : { "products": [ ... ] } ; sinon un seul produit.
      const list = Object.values(parsed).find(Array.isArray);
      return Array.isArray(list) ? list : [parsed];
    } catch {
      // JSON Lines : un objet par ligne.
      return trimmed
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l));
    }
  }
  throw new Error('Le fichier JSON doit contenir une liste de produits.');
}

/** Lit un fichier catalogue : une entrée par produit, valeurs en texte. */
export function parseCatalog(buffer: Buffer, format: CatalogFileFormat): CatalogRow[] {
  let rows: CatalogRow[];
  if (format === 'csv') {
    const text = buffer.toString('utf-8');
    rows = parseCsv(text, {
      columns: true,
      bom: true,
      delimiter: detectDelimiter(text),
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    }) as CatalogRow[];
  } else if (format === 'json') {
    rows = parseJsonRows(buffer.toString('utf-8'))
      .filter((r) => r && typeof r === 'object')
      .map(flattenRecord);
  } else if (format === 'xml') {
    rows = parseProductFeed(buffer.toString('utf-8'));
  } else {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = sheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false }).map(flattenRecord) : [];
  }
  if (rows.length > CATALOG_MAX_ROWS) {
    throw new Error(`Catalogue trop grand : ${rows.length} produits, ${CATALOG_MAX_ROWS} au plus par import.`);
  }
  return splitPackedColumns(rows, detectColumns(rows));
}

function findColumn(headers: string[], candidates: string[]): string | null {
  for (const candidate of candidates) {
    const found = headers.find((h) => normalizeHeader(h) === candidate);
    if (found) return found;
  }
  return null;
}

export interface CatalogColumns {
  title: string | null;
  url: string | null;
  image: string | null;
  key: string | null;
  description: string | null;
}

/** Colonnes repérées dans l'ensemble du fichier (titre, lien, clé, descriptif). */
export function detectColumns(rows: CatalogRow[]): CatalogColumns {
  const headers = [...new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r)))];
  return {
    title: findColumn(headers, TITLE_COLUMNS),
    url: findColumn(headers, URL_COLUMNS),
    image: findColumn(headers, IMAGE_COLUMNS),
    key: findColumn(headers, KEY_COLUMNS),
    description: findColumn(headers, DESCRIPTION_COLUMNS),
  };
}

/** Adresses d'images d'une case (http ou https seulement), quatre au plus. */
export function productImages(value: string): string[] {
  return value
    .split(/[\s,;|]+/)
    .filter((v) => /^https?:\/\/\S+$/i.test(v))
    .slice(0, 4);
}

/** Une ligne du catalogue en fiche produit ; null si aucun titre n'est trouvable. */
export function rowToProduct(row: CatalogRow, columns: CatalogColumns): CatalogProduct | null {
  const title = (columns.title ? row[columns.title] : '')?.replace(/\s+/g, ' ').trim();
  if (!title) return null;
  const url = columns.url ? row[columns.url]?.trim() : '';
  const key = (columns.key && row[columns.key]?.trim()) || url || title.toLowerCase();

  const lines: string[] = [];
  const sections: string[] = [];
  for (const [column, rawValue] of Object.entries(row)) {
    const value = rawValue?.trim();
    if (!value || column === columns.title || column === columns.url || column === columns.image || column === columns.description) continue;
    if (value.length > SHORT_VALUE_MAX || value.includes('\n')) sections.push(`## ${column}\n\n${value}`);
    else lines.push(`- ${column} : ${value}`);
  }
  if (url) lines.push(`- Lien : ${url}`);
  const images = columns.image ? productImages(row[columns.image] ?? '') : [];
  if (images.length > 0) lines.push(`- Image : ${images.join(', ')}`);
  const description = columns.description ? row[columns.description]?.trim() : '';
  if (description) sections.unshift(`## Description\n\n${description}`);

  const markdown = [`# ${title}`, lines.join('\n'), ...sections].filter(Boolean).join('\n\n') + '\n';
  return { key: key.slice(0, 500), title, filename: `${title.slice(0, 190)}.md`, markdown, url: url || null };
}

/**
 * Toutes les fiches d'un catalogue ; deux produits de même clé gardent chacun la leur (suffixe).
 * rowKeys : clé de la fiche tirée de chaque ligne, null pour une ligne ignorée (compte rendu de qualité, roadmap V2 P3.27).
 */
export function catalogProducts(rows: CatalogRow[]): { products: CatalogProduct[]; skipped: number; rowKeys: (string | null)[] } {
  const columns = detectColumns(rows);
  const seen = new Map<string, number>();
  const products: CatalogProduct[] = [];
  const rowKeys: (string | null)[] = [];
  let skipped = 0;
  for (const row of rows) {
    const product = rowToProduct(row, columns);
    if (!product) {
      skipped++;
      rowKeys.push(null);
      continue;
    }
    const n = (seen.get(product.key) ?? 0) + 1;
    seen.set(product.key, n);
    const kept = n === 1 ? product : { ...product, key: `${product.key}#${n}` };
    products.push(kept);
    rowKeys.push(kept.key);
  }
  return { products, skipped, rowKeys };
}
