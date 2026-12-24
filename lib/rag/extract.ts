import mammoth from 'mammoth';
import { parse as parseCsv } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import { assertPublicHostname as assertPublicHost, BlockedAddressError } from '@/lib/ssrfGuard';
import { logWarn } from '@/lib/logger';
import { UserFacingError } from '@/lib/userErrors';
import { runOcr } from '@/lib/rag/ocrService';
import { transcribeAudio } from '@/lib/ai/openai';
import { productLinesFromHtml } from '@/lib/rag/jsonLd';
import {
  extractHrefs,
  extractSitemapLocs,
  normalizePageUrl,
  toSameSitePageUrl,
  isAllowedByRobots,
  parseRobots,
  MAX_SITE_PAGES,
  MAX_CRAWLED_PAGES,
  isUnderPath,
  isSameSite,
  type RobotsRules,
} from '@/lib/connectors/siteLinks';

// Below this average of extracted characters per PDF page, we assume the
// PDF is a scanned image with no text layer, and fall back to the OCR
// service (see runOcr below).
const MIN_CHARS_PER_PAGE = 20;

// Flat minimum (not per-page, unlike MIN_CHARS_PER_PAGE above) below which
// the OCR service's own output is considered a failure too (e.g. a blank
// or unreadable scan) rather than a usable result.
const MIN_OCR_CHARS = 50;

// Images have no "native text" to fall back from — they always go
// straight through OCR (runOcr detects the actual format itself from the
// file's bytes, see lib/rag/ocrService.ts).
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

// Formats acceptés par l'API de transcription (docs/roadmap.md item 46) —
// webm/mp4 couvrent ce que produit l'enregistreur du dashboard
// (components/AudioRecorder.tsx) selon le navigateur, les autres pour un
// fichier audio uploadé directement (ex. export Zoom/Teams).
const AUDIO_EXTENSIONS = new Set(['webm', 'mp4', 'm4a', 'mp3', 'wav', 'mpga', 'mpeg']);

// Marge sous la limite de 25 Mo de l'API de transcription (~90 minutes à 32 kbit/s,
// le débit fixé par l'enregistreur du dashboard) : rejeté proprement plutôt
// que de laisser échouer l'appel à l'API avec une erreur moins claire.
const MAX_AUDIO_BYTES = 24 * 1024 * 1024;

// Row count above which we warn in logs (not block) — CSV/XLSX ingestion
// packs rows into Markdown-like text and runs them through the normal
// chunk/embed/index pipeline. Fine for typical product sheets or price
// lists (hundreds to a few thousand rows); a real bulk catalog sync (tens
// of thousands of rows) belongs to a batch pipeline instead (see
// docs/roadmap.md item 6 note on the OpenAI Batch API), not this endpoint.
const LARGE_SHEET_ROW_WARNING = 5000;

// Written for the end user (every throw site uses a French sentence), so it
// is safe to show as is — see lib/userErrors.ts.
export class UnsupportedDocumentError extends UserFacingError {}

/**
 * Shared tail for the two cases that need OCR: a scanned PDF (no native
 * text) and a plain image (never has native text). `context` is a French
 * sentence describing what's being OCR'd, used to build a clear error if
 * OCR fails or comes back empty.
 */
async function ocrOrThrow(buffer: Buffer, context: string): Promise<string> {
  const ocrText = await runOcr(buffer).catch((err) => {
    // The service's own error text (network, auth, HTTP status) is for the
    // logs, not for the person who uploaded the file.
    logWarn('ocr.failed', { error: err instanceof Error ? err.message : String(err) });
    throw new UnsupportedDocumentError(
      `${context} Le service de lecture des scans est momentanément indisponible, réessayez dans quelques minutes.`
    );
  });

  if (!ocrText || ocrText.trim().length < MIN_OCR_CHARS) {
    throw new UnsupportedDocumentError(`${context} L'OCR n'y a trouvé aucun texte lisible.`);
  }

  return ocrText;
}

export type SupportedFileType = 'pdf' | 'docx' | 'txt' | 'md' | 'csv' | 'xlsx' | 'image' | 'audio';

export function detectFileType(filename: string): SupportedFileType | null {
  const ext = filename.toLowerCase().split('.').pop();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'txt') return 'txt';
  if (ext === 'md') return 'md';
  if (ext === 'csv') return 'csv';
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
  if (ext && IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (ext && AUDIO_EXTENSIONS.has(ext)) return 'audio';
  return null;
}

type TabularRow = Record<string, unknown>;

function isBlankRow(row: TabularRow): boolean {
  return Object.values(row).every((v) => v === null || v === undefined || String(v).trim() === '');
}

/**
 * Converts parsed rows into synthetic Markdown: one heading per row (so
 * lib/rag/chunking.ts's structural strategy packs several rows per chunk, with
 * headers as context, instead of blindly slicing on character count).
 */
function rowsToMarkdown(rows: TabularRow[], sheetLabel?: string): string {
  return rows
    .filter((row) => !isBlankRow(row))
    .map((row, i) => {
      const heading = sheetLabel ? `### ${sheetLabel} — Ligne ${i + 1}` : `### Ligne ${i + 1}`;
      const fields = Object.entries(row)
        .filter(([key]) => key.trim().length > 0)
        .map(([key, value]) => `- ${key}: ${value}`)
        .join('\n');
      return `${heading}\n${fields}`;
    })
    .join('\n\n');
}

export async function extractText(
  buffer: Buffer,
  fileType: SupportedFileType,
  // Nom d'origine, utilisé seulement par la branche 'audio' (extension
  // réelle transmise à l'API de transcription) — les autres branches n'en
  // ont pas besoin, le type suffit.
  filename?: string
): Promise<string> {
  // Markdown is plain text for chunking/embedding purposes — the raw syntax
  // (#, **, ```) adds a little noise but doesn't hurt retrieval quality.
  if (fileType === 'txt' || fileType === 'md') {
    return buffer.toString('utf-8');
  }

  if (fileType === 'docx') {
    // Markdown instead of raw text: Word "Heading" styles come through as
    // #/##/### lines, which lib/rag/chunking.ts uses to chunk by section
    // instead of blind sentence-packing. convertToMarkdown exists at
    // runtime but isn't in mammoth's shipped .d.ts, hence the cast.
    const convertToMarkdown = (
      mammoth as unknown as {
        convertToMarkdown: (input: { buffer: Buffer }, options: { includeEmbeddedStyleMap: boolean }) => Promise<{ value: string }>;
      }
    ).convertToMarkdown;
    const { value } = await convertToMarkdown(
      { buffer },
      // Table de styles fournie par le fichier : inutile ici, et capable de bloquer l'analyse (GHSA-fp33-4hh4-xjj5).
      { includeEmbeddedStyleMap: false }
    );
    if (!value.trim()) {
      throw new UnsupportedDocumentError('Ce fichier .docx ne contient aucun texte extractible.');
    }
    return value;
  }

  if (fileType === 'pdf') {
    // pdf-parse has no ESM types export compatible with `import`; require() at
    // call time avoids pulling its debug entrypoint into the route bundle.
    const pdfParse = (await import('pdf-parse')).default;
    const data = await pdfParse(buffer);
    const text = data.text || '';
    const avgCharsPerPage = data.numpages > 0 ? text.trim().length / data.numpages : 0;

    if (avgCharsPerPage < MIN_CHARS_PER_PAGE) {
      return ocrOrThrow(buffer, 'Ce PDF semble être un scan/image sans texte extractible.');
    }

    return text;
  }

  if (fileType === 'image') {
    return ocrOrThrow(buffer, 'Cette image ne contient aucun texte extractible nativement.');
  }

  if (fileType === 'audio') {
    if (buffer.length > MAX_AUDIO_BYTES) {
      throw new UnsupportedDocumentError(
        `Cet enregistrement est trop volumineux pour être transcrit (limite ${Math.floor(MAX_AUDIO_BYTES / (1024 * 1024))} Mo, environ 90 minutes).`
      );
    }
    const text = await transcribeAudio(buffer, filename || 'audio.webm').catch((err) => {
      throw new UnsupportedDocumentError(
        `La transcription a échoué : ${err instanceof Error ? err.message : 'erreur inconnue'}.`
      );
    });
    if (!text.trim()) {
      throw new UnsupportedDocumentError("La transcription n'a produit aucun texte exploitable.");
    }
    return text;
  }

  if (fileType === 'csv') {
    let rows: TabularRow[];
    try {
      rows = parseCsv(buffer, { columns: true, skip_empty_lines: true, trim: true }) as TabularRow[];
    } catch (err) {
      throw new UnsupportedDocumentError(
        `Ce fichier .csv n'a pas pu être analysé (format invalide) : ${err instanceof Error ? err.message : 'erreur inconnue'}.`
      );
    }
    if (rows.length === 0) {
      throw new UnsupportedDocumentError('Ce fichier .csv ne contient aucune ligne de données.');
    }
    if (rows.length > LARGE_SHEET_ROW_WARNING) {
      logWarn('extract.large_csv', { rowCount: rows.length });
    }
    return rowsToMarkdown(rows);
  }

  if (fileType === 'xlsx') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const multiSheet = workbook.SheetNames.length > 1;
    let totalRows = 0;

    const sections = workbook.SheetNames.map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<TabularRow>(sheet, { defval: '' });
      totalRows += rows.length;
      return rowsToMarkdown(rows, multiSheet ? sheetName : undefined);
    }).filter((section) => section.length > 0);

    if (sections.length === 0) {
      throw new UnsupportedDocumentError('Ce fichier Excel ne contient aucune ligne de données.');
    }
    if (totalRows > LARGE_SHEET_ROW_WARNING) {
      logWarn('extract.large_xlsx', { rowCount: totalRows, sheetCount: workbook.SheetNames.length });
    }
    return sections.join('\n\n');
  }

  throw new UnsupportedDocumentError(`Type de fichier non supporté: ${fileType}`);
}

// ---------------------------------------------------------------------------
// URL ingestion (docs/roadmap.md item 18, point 5). Scrapes a URL and
// extracts its main content ("reader mode" — same technique as Firefox's
// Reader View, via the same library) before feeding it into the normal
// chunk/embed/index pipeline, same as an uploaded file.
// ---------------------------------------------------------------------------

const URL_FETCH_TIMEOUT_MS = 15_000;
const URL_MAX_RESPONSE_BYTES = 10 * 1024 * 1024; // 10MB of raw HTML

/**
 * SSRF guard (the logic lives in lib/ssrfGuard.ts, shared with outgoing
 * webhooks): refuses to let the server fetch a private/internal/reserved
 * address on a user's behalf. Here it only maps the guard's error onto
 * UnsupportedDocumentError, which is what callers of this file expect.
 */
async function assertPublicHostname(hostname: string): Promise<void> {
  try {
    await assertPublicHost(hostname);
  } catch (err) {
    if (err instanceof BlockedAddressError) throw new UnsupportedDocumentError(err.message);
    throw err;
  }
}

// How many redirect hops to follow before giving up (docs/roadmap.md item
// 44, point 2) — each hop is re-validated against assertPublicHostname
// before being followed, rather than letting fetch's own redirect:
// 'follow' chase a redirect to a private address without rechecking it.
const MAX_REDIRECTS = 5;

function assertAllowedUrl(target: URL): void {
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new UnsupportedDocumentError('Seules les URL http/https sont autorisées.');
  }
}

/** Pourquoi une page produit n'a pas été lue (roadmap V2 P3.23). */
export type PageFailureReason = 'rate_limited' | 'missing' | 'unavailable' | 'other_site' | 'not_html';

/** Échec de lecture d'une adresse, avec sa cause : le message reste celui montré jusqu'ici. */
export class PageFetchError extends UnsupportedDocumentError {
  constructor(
    message: string,
    readonly reason: PageFailureReason,
    readonly retryAfterSeconds: number | null = null
  ) {
    super(message);
  }
}

function retryAfterSeconds(response: Response): number | null {
  const value = Number(response.headers.get('retry-after'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

async function fetchOneHop(target: URL): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), URL_FETCH_TIMEOUT_MS);
  try {
    return await fetch(target.toString(), {
      signal: controller.signal,
      // Manual, not 'follow': a redirect target gets its own
      // assertPublicHostname check in the caller's loop before being
      // fetched — 'follow' would chase it straight to a private address
      // without ever re-validating, defeating the SSRF guard entirely.
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CorpusAiBot/1.0; +ingestion)' },
    });
  } catch (err) {
    throw new UnsupportedDocumentError(
      `Impossible de récupérer cette URL : ${err instanceof Error ? err.message : 'erreur réseau'}.`
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetches a public URL with the SSRF guard applied to the URL and to every
 * redirect hop. Returns the final response (2xx) and the URL it came from
 * after redirects. Shared by page extraction and site discovery so both get
 * exactly the same protections. With `sameSiteOnly`, a redirect to another
 * site is not followed (product pages of a catalog, roadmap V2 P3.23).
 */
async function fetchPublicUrl(rawUrl: string, { sameSiteOnly = false }: { sameSiteOnly?: boolean } = {}): Promise<{ response: Response; url: URL }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsupportedDocumentError('URL invalide.');
  }
  assertAllowedUrl(url);
  const startHost = url.hostname;

  let response: Response;
  let redirectCount = 0;

  // Each iteration re-validates the hostname before fetching, including
  // every redirect target, not just the URL the user originally submitted.
  while (true) {
    await assertPublicHostname(url.hostname);
    response = await fetchOneHop(url);

    if (response.status >= 300 && response.status < 400) {
      redirectCount += 1;
      if (redirectCount > MAX_REDIRECTS) {
        throw new UnsupportedDocumentError('Trop de redirections.');
      }
      const location = response.headers.get('location');
      if (!location) {
        throw new UnsupportedDocumentError('Cette URL redirige sans indiquer de destination.');
      }
      // Resolved against the current URL: a relative Location header
      // (common, e.g. "/login") is otherwise not a valid URL on its own.
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, url);
      } catch {
        throw new UnsupportedDocumentError('Cette URL redirige vers une destination invalide.');
      }
      assertAllowedUrl(nextUrl);
      if (sameSiteOnly && !isSameSite(nextUrl.hostname, startHost)) {
        throw new PageFetchError('Cette page redirige vers un autre site.', 'other_site');
      }
      url = nextUrl;
      continue;
    }

    break;
  }

  if (!response.ok) {
    const reason: PageFailureReason = response.status === 429 ? 'rate_limited' : response.status >= 500 ? 'unavailable' : 'missing';
    throw new PageFetchError(`Cette URL a répondu avec une erreur (${response.status}).`, reason, retryAfterSeconds(response));
  }
  return { response, url };
}

async function readBoundedText(response: Response): Promise<string> {
  const text = await response.text();
  if (Buffer.byteLength(text, 'utf-8') > URL_MAX_RESPONSE_BYTES) {
    throw new UnsupportedDocumentError('Cette page est trop volumineuse.');
  }
  return text;
}

/** Fichier public (flux produits d'un catalogue, roadmap V2 P3.18), mêmes protections que les pages, taille bornée. */
export async function fetchPublicFile(rawUrl: string, maxBytes: number): Promise<{ buffer: Buffer; contentType: string; url: URL }> {
  const { response, url } = await fetchPublicUrl(rawUrl);
  const declared = Number(response.headers.get('content-length'));
  const tooBig = () => new UnsupportedDocumentError(`Ce fichier dépasse ${Math.round(maxBytes / 1024 / 1024)} Mo.`);
  if (declared > maxBytes) throw tooBig();
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > maxBytes) throw tooBig();
  return { buffer, contentType: response.headers.get('content-type') || '', url };
}

async function fetchPublicHtml(rawUrl: string, options: { sameSiteOnly?: boolean } = {}): Promise<{ html: string; url: URL }> {
  const { response, url } = await fetchPublicUrl(rawUrl, options);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    throw new PageFetchError(
      "Cette URL ne renvoie pas une page web (HTML), seules les pages web sont supportées pour l'instant.",
      'not_html'
    );
  }
  return { html: await readBoundedText(response), url };
}

// Au-delà, une page produit est abandonnée même si son contenu arrive encore (le délai de fetchOneHop ne couvre que les en-têtes).
const PRODUCT_PAGE_TIMEOUT_MS = 20_000;

/** Résultat de la lecture d'une page produit : jamais d'exception, une page en erreur est simplement écartée. */
export type ProductPageFetch = { ok: true; html: string; url: URL } | { ok: false; reason: PageFailureReason; retryAfterSeconds: number | null };

/** Page produit d'un catalogue (roadmap V2 P3.23) : mêmes protections que l'import de site, sans suivre une redirection vers un autre site. */
export async function fetchProductPage(rawUrl: string): Promise<ProductPageFetch> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PageFetchError('Délai dépassé.', 'unavailable')), PRODUCT_PAGE_TIMEOUT_MS);
  });
  try {
    const { html, url } = await Promise.race([fetchPublicHtml(rawUrl, { sameSiteOnly: true }), timeout]);
    return { ok: true, html, url };
  } catch (err) {
    if (err instanceof PageFetchError) return { ok: false, reason: err.reason, retryAfterSeconds: err.retryAfterSeconds };
    // Réseau, délai d'en-têtes, adresse non résolue ou interne, page trop lourde : réessayé au prochain import.
    return { ok: false, reason: 'unavailable', retryAfterSeconds: null };
  } finally {
    clearTimeout(timer);
  }
}

// Une page de 250 produits Shopify avec leurs descriptions HTML pèse rarement plus de quelques Mo.
const SHOP_PAGE_TIMEOUT_MS = 30_000;
const SHOP_PAGE_MAX_BYTES = 20 * 1024 * 1024;

/** Page JSON du catalogue d'une boutique : jamais d'exception, la cause d'un échec est rendue. */
export type ShopJsonFetch =
  | { ok: true; json: unknown; url: URL; totalPages: number | null }
  | { ok: false; reason: PageFailureReason | 'not_json' | 'blocked'; retryAfterSeconds: number | null };

/** Page du catalogue public d'une boutique (roadmap V2 P3.22) : garde SSRF à chaque saut, même site seulement, taille et délai bornés. */
export async function fetchShopJson(rawUrl: string, { timeoutMs = SHOP_PAGE_TIMEOUT_MS }: { timeoutMs?: number } = {}): Promise<ShopJsonFetch> {
  // Adresse invalide ou interne : refusée pour de bon, jamais réessayée (un saut de redirection reste contrôlé ensuite).
  try {
    const target = new URL(rawUrl);
    assertAllowedUrl(target);
    await assertPublicHostname(target.hostname);
  } catch {
    return { ok: false, reason: 'blocked', retryAfterSeconds: null };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PageFetchError('Délai dépassé.', 'unavailable')), timeoutMs);
  });
  try {
    const read = async () => {
      const { response, url } = await fetchPublicUrl(rawUrl, { sameSiteOnly: true });
      if (Number(response.headers.get('content-length')) > SHOP_PAGE_MAX_BYTES) return null;
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf-8') > SHOP_PAGE_MAX_BYTES) return null;
      // En-tête de WooCommerce (Store API) ; absent chez Shopify, qui se lit jusqu'à une page vide.
      const header = response.headers.get('x-wp-totalpages');
      const totalPages = header === null ? NaN : Number(header);
      return { text, url, totalPages: Number.isInteger(totalPages) && totalPages >= 0 ? totalPages : null };
    };
    const page = await Promise.race([read(), timeout]);
    if (!page) return { ok: false, reason: 'not_json', retryAfterSeconds: null };
    const { text, url, totalPages } = page;
    try {
      return { ok: true, json: JSON.parse(text.replace(/^\uFEFF/, '')), url, totalPages };
    } catch {
      return { ok: false, reason: 'not_json', retryAfterSeconds: null };
    }
  } catch (err) {
    if (err instanceof PageFetchError) return { ok: false, reason: err.reason, retryAfterSeconds: err.retryAfterSeconds };
    // Réseau, délai, redirection refusée : échec passager, réessayé un nombre borné de fois par l'appelant.
    return { ok: false, reason: 'unavailable', retryAfterSeconds: null };
  } finally {
    clearTimeout(timer);
  }
}

/** robots.txt d'un site ; aucune règle s'il est absent ou illisible. */
export async function readRobotsRules(origin: string): Promise<RobotsRules> {
  return readRobots(origin).catch(() => parseRobots(''));
}

const PAGE_BLOCK_TAGS = 'p,li,h1,h2,h3,h4,h5,h6,dt,dd,blockquote,pre,figcaption,div,section,article,ul,ol,dl,table,header,footer,main,aside';
// Pas « form » : certains sites enveloppent toute la page dans un formulaire.
const PAGE_NOISE_TAGS = 'script,style,noscript,template,svg,iframe,button,select,nav,header,footer,aside';

/** Lignes de texte d'un fragment HTML : une par bloc, une ligne de tableau à deux cases devient « case : case ». */
function htmlLines(html: string): string[] {
  const document = new JSDOM(`<body>${html}</body>`).window.document;
  const body = document.body;
  for (const el of Array.from(body.querySelectorAll(PAGE_NOISE_TAGS))) el.remove();
  for (const row of Array.from(body.querySelectorAll('tr'))) {
    const cells = Array.from(row.children)
      .map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    row.replaceWith(document.createTextNode(`\n${cells.length === 2 ? `${cells[0]} : ${cells[1]}` : cells.join(' | ')}\n`));
  }
  for (const br of Array.from(body.querySelectorAll('br'))) br.replaceWith(document.createTextNode('\n'));
  for (const el of Array.from(body.querySelectorAll(PAGE_BLOCK_TAGS))) {
    el.before(document.createTextNode('\n'));
    el.after(document.createTextNode('\n'));
  }
  return (body.textContent ?? '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => (line.match(/\p{L}/gu)?.length ?? 0) >= 2);
}

/**
 * Texte principal d'une page produit, en lignes (roadmap V2 P3.23), et ses
 * lignes JSON-LD Product. Menus, en-tête, pied de page et boutons retirés,
 * puis Readability ; s'il ne trouve rien, le reste du corps. Aucun modèle.
 */
export function productPageContent(html: string, pageUrl: string): { lines: string[]; productLines: string[] } {
  const productLines = productLinesFromHtml(html);
  const document = new JSDOM(html, { url: pageUrl }).window.document;
  for (const el of Array.from(document.querySelectorAll(PAGE_NOISE_TAGS))) el.remove();
  const bodyHtml = document.body?.innerHTML ?? '';
  const article = new Readability(document).parse();
  const lines = article?.content ? htmlLines(article.content) : [];
  return { lines: lines.length > 0 ? lines : htmlLines(bodyHtml), productLines };
}

/**
 * Fetches a URL and extracts its main textual content, stripping
 * navigation/ads/footers via Readability — the same extraction engine
 * behind Firefox's Reader View. Returns plain text, ready for the same
 * chunk/embed/index pipeline as an uploaded file's extracted text, and the
 * HTML read, kept as the page's original (item 100).
 */
export async function extractPageFromUrl(rawUrl: string): Promise<{ text: string; html: string }> {
  const { html, url } = await fetchPublicHtml(rawUrl);

  const dom = new JSDOM(html, { url: url.toString() });
  const article = new Readability(dom.window.document).parse();

  if (!article?.textContent || article.textContent.trim().length < 50) {
    throw new UnsupportedDocumentError("Aucun contenu principal exploitable n'a été trouvé sur cette page.");
  }

  // Données produit JSON-LD en tête, lues comme critères (roadmap V2 P3.6).
  const productLines = productLinesFromHtml(html);
  const text = article.textContent.trim();
  return { text: productLines.length > 0 ? `# ${article.title?.trim() || url.hostname}\n${productLines.join('\n')}\n\n${text}` : text, html };
}

// ---------------------------------------------------------------------------
// Whole-site discovery (docs/roadmap.md item 50): lists the pages of the site
// a URL belongs to, so each can then be ingested as its own document through
// the normal single-URL pipeline above. Sources: the site's sitemap.xml when
// there is one, plus the links found on the start page and on the pages it
// links to (two levels: enough for a typical brochure site whose navigation
// is on every page). Every fetch goes through fetchPublicUrl, so the SSRF
// guard and redirect re-validation apply to each page and to the sitemap.
// ---------------------------------------------------------------------------

const MAX_CHILD_SITEMAPS = 3;
const DISCOVERY_BATCH_SIZE = 5;

async function readRobots(origin: string): Promise<RobotsRules> {
  const { response } = await fetchPublicUrl(`${origin}/robots.txt`);
  return response.ok ? parseRobots(await readBoundedText(response)) : parseRobots('');
}

async function readSitemapLocs(origin: string, declared: string[] = []): Promise<string[]> {
  const fetchLocs = async (sitemapUrl: string) => {
    const { response } = await fetchPublicUrl(sitemapUrl);
    return extractSitemapLocs(await readBoundedText(response));
  };

  // Sitemaps déclarés dans robots.txt (roadmap V2 P3.6), puis l'emplacement habituel.
  const roots = Array.from(new Set([...declared.filter((u) => u.startsWith(origin)), `${origin}/sitemap.xml`])).slice(0, MAX_CHILD_SITEMAPS);
  const locs = (await Promise.all(roots.map((u) => fetchLocs(u).catch(() => [] as string[])))).flat();
  // A sitemap index lists other sitemaps rather than pages.
  const childSitemaps = locs.filter((loc) => /\.xml(\.gz)?$/i.test(loc)).slice(0, MAX_CHILD_SITEMAPS);
  const pages = locs.filter((loc) => !/\.xml(\.gz)?$/i.test(loc));
  for (const child of childSitemaps) {
    const childLocs = await fetchLocs(child).catch(() => []);
    pages.push(...childLocs);
  }
  return pages;
}

/**
 * Returns up to `maxPages` normalized page URLs of the site `rawUrl` belongs
 * to, starting with `rawUrl` itself (as reached after redirects), limited to
 * the pages under `pathPrefix` when one is given. Throws
 * UnsupportedDocumentError only if the start page itself can't be fetched;
 * a missing sitemap or an unreachable linked page is simply skipped.
 */
export async function discoverSiteUrls(
  rawUrl: string,
  { pathPrefix = null, maxPages = MAX_SITE_PAGES }: { pathPrefix?: string | null; maxPages?: number } = {}
): Promise<string[]> {
  const { html: startHtml, url: start } = await fetchPublicHtml(rawUrl);
  // Hors du chemin demandé, la page de départ n'est pas proposée, mais ses liens sont suivis.
  const found = new Set<string>(isUnderPath(start.pathname, pathPrefix) ? [normalizePageUrl(start)] : []);
  const seen = new Set<string>([normalizePageUrl(start)]);
  // La page de départ est choisie par l'utilisateur ; les pages découvertes suivent robots.txt.
  const robots = await readRobots(start.origin).catch(() => parseRobots(''));

  const add = (href: string, base: URL): string | null => {
    if (found.size >= maxPages) return null;
    const page = toSameSitePageUrl(href, base);
    if (!page || seen.has(page)) return null;
    seen.add(page);
    const target = new URL(page);
    if (!isUnderPath(target.pathname, pathPrefix)) return null;
    if (!isAllowedByRobots(robots, target.pathname + target.search)) return null;
    found.add(page);
    return page;
  };

  const sitemapLocs = await readSitemapLocs(start.origin, robots.sitemaps).catch(() => []);
  for (const loc of sitemapLocs) add(loc, start);

  const linkedFromStart = extractHrefs(startHtml)
    .map((href) => add(href, start))
    .filter((page): page is string => page !== null)
    .slice(0, MAX_CRAWLED_PAGES);

  for (let i = 0; i < linkedFromStart.length && found.size < maxPages; i += DISCOVERY_BATCH_SIZE) {
    const batch = linkedFromStart.slice(i, i + DISCOVERY_BATCH_SIZE);
    const results = await Promise.allSettled(batch.map((page) => fetchPublicHtml(page)));
    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      for (const href of extractHrefs(result.value.html)) add(href, result.value.url);
    }
  }

  return Array.from(found);
}
