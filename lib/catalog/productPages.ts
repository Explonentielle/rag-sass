import { hashText } from '@/lib/connectors/sourceRefreshRules';
import { fieldForColumn } from '@/lib/catalog/catalogFields';
import { isAllowedByRobots, type RobotsRules } from '@/lib/connectors/siteLinks';
import type { PageFailureReason, ProductPageFetch } from '@/lib/rag/extract';
import type { CatalogField, ImportPageStats } from '@/types/database';

// Lecture de la page de chaque produit pendant un import de catalogue (roadmap
// V2 P3.23, option de l'import). Sans modèle : le texte principal de la page et
// ses lignes JSON-LD Product sont rattachés à la fiche, après les données du
// catalogue, dans une partie marquée. Les critères restent ceux du catalogue :
// ils ne sont lus que dans les lignes qui ouvrent la fiche (lib/rag/facets.ts).
// Les blocs qui reviennent d'une page à l'autre (menu, bandeaux, mentions) sont
// écartés. Réseau injecté (PageReaderDeps) : tout se teste sans site réel.

export const PAGE_SECTION_HEADING = '## D’après la page du produit sur votre site';
/** Au plus 2 requêtes par seconde vers un même site. */
export const HOST_INTERVAL_MS = 500;
const MAX_HOST_INTERVAL_MS = 5_000;
export const PAGE_CONCURRENCY = 2;
/** Une ligne présente sur plus de 30 % des pages lues est un bloc répété du site. */
export const BOILERPLATE_SHARE = 0.3;
export const BOILERPLATE_MIN_PAGES = 3;
// Échantillon suffisant pour remplacer les blocs répétés retenus par l'import précédent.
const FRESH_BOILERPLATE_PAGES = 20;
const MAX_KEPT_BOILERPLATE = 300;
export const MAX_SECTION_CHARS = 6_000;
const DEFAULT_RATE_LIMIT_PAUSE_MS = 10_000;
// Pauses bornées : un lot de 25 pages doit finir bien avant les 10 minutes sans signe de vie qui libèrent la tâche.
const MAX_RATE_LIMIT_PAUSE_MS = 30_000;
/** Refus répétés (429) d'un même site : ses autres pages ne sont plus demandées pendant cet import. */
export const MAX_CONSECUTIVE_RATE_LIMITS = 5;
export const EMPTY_PAGE_HASH = hashText('');

export interface PageContent {
  lines: string[];
  productLines: string[];
}

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export interface PageReaderDeps {
  fetchPage(url: string): Promise<ProductPageFetch>;
  readRobots(origin: string): Promise<RobotsRules>;
  parse(html: string, url: string): PageContent;
  clock: Clock;
}

export type PageSkipReason = PageFailureReason | 'invalid_url' | 'robots' | 'gave_up';

export type PageRead = { ok: true; content: PageContent } | { ok: false; reason: PageSkipReason; transient: boolean };

const TRANSIENT: PageSkipReason[] = ['rate_limited', 'unavailable', 'gave_up'];

/** Forme comparable d'une ligne : sans accents, casse ni ponctuation. */
export function comparable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function lineHash(line: string): string {
  return hashText(comparable(line)).slice(0, 16);
}

/** Lignes répétées d'une page à l'autre au sein d'un import, plus celles retenues par l'import précédent. */
export class BoilerplateFilter {
  private readonly counts = new Map<string, number>();
  private readonly known: Set<string>;
  private pages = 0;

  constructor(known: Iterable<string> = []) {
    this.known = new Set(known);
  }

  addPage(lines: string[]): void {
    this.pages++;
    for (const hash of new Set(lines.map(lineHash))) this.counts.set(hash, (this.counts.get(hash) ?? 0) + 1);
  }

  private repeatedHash(hash: string): boolean {
    if (this.pages < BOILERPLATE_MIN_PAGES) return false;
    const count = this.counts.get(hash) ?? 0;
    return count >= 2 && count > BOILERPLATE_SHARE * this.pages;
  }

  isRepeated(line: string): boolean {
    const hash = lineHash(line);
    return this.known.has(hash) || this.repeatedHash(hash);
  }

  /** Empreintes à garder pour le prochain import (jamais le texte) : celles de cet import s'il a lu assez de pages. */
  remembered(): string[] {
    const found = [...this.counts.keys()].filter((h) => this.repeatedHash(h));
    const kept = this.pages >= FRESH_BOILERPLATE_PAGES ? found : [...new Set([...found, ...this.known])];
    return kept.slice(0, MAX_KEPT_BOILERPLATE);
  }
}

/** Le délai entre deux requêtes vers un même site, allongé quand le site répond 429. */
export class HostThrottle {
  private readonly nextAt = new Map<string, number>();
  private readonly interval = new Map<string, number>();

  constructor(
    private readonly clock: Clock,
    private readonly baseMs = HOST_INTERVAL_MS
  ) {}

  async wait(host: string): Promise<void> {
    const now = this.clock.now();
    const at = Math.max(now, this.nextAt.get(host) ?? 0);
    // Créneau réservé avant d'attendre : deux lectures en parallèle ne prennent jamais le même.
    this.nextAt.set(host, at + (this.interval.get(host) ?? this.baseMs));
    if (at > now) await this.clock.sleep(at - now);
  }

  slowDown(host: string, retryAfterSeconds: number | null): void {
    this.interval.set(host, Math.min(MAX_HOST_INTERVAL_MS, (this.interval.get(host) ?? this.baseMs) * 2));
    const pause = Math.min(MAX_RATE_LIMIT_PAUSE_MS, retryAfterSeconds ? retryAfterSeconds * 1000 : DEFAULT_RATE_LIMIT_PAUSE_MS);
    this.nextAt.set(host, Math.max(this.nextAt.get(host) ?? 0, this.clock.now() + pause));
  }
}

/** Faut-il lire la page de ce produit : produit nouveau ou modifié dans le fichier (lien compris), ou page jamais lue. */
export function shouldReadPage(input: { url: string | null; catalogChanged: boolean; storedPageHash: string | null | undefined }): boolean {
  return !!input.url && (input.catalogChanged || input.storedPageHash == null);
}

/**
 * Ce qu'il faut faire d'un produit selon la page lue. `section` : undefined si
 * la page n'a pas été lue, null si sa lecture a échoué pour une raison passagère
 * (réessayée au prochain import), sinon le texte retenu ('' si rien d'utile).
 */
export function pageOutcome(input: {
  catalogChanged: boolean;
  storedPageHash: string | null | undefined;
  section: string | null | undefined;
}): { reindex: boolean; pageHash: string | null } {
  const stored = input.storedPageHash ?? null;
  const read = input.section === undefined || input.section === null ? null : hashText(input.section);
  // Une empreinte absente vaut fiche sans partie page : c'est ce qui est indexé.
  const reindex = input.catalogChanged || (read !== null && read !== (stored ?? EMPTY_PAGE_HASH));
  const pageHash = read ?? (input.catalogChanged ? null : stored);
  return { reindex, pageHash };
}

/** Une ligne « - Clé : valeur » découpée, null sinon. */
function keyValue(line: string): { key: string; value: string } | null {
  const match = line.match(/^[-*•]\s*([^:]{1,60}?)\s*:\s*(.+)$/);
  return match ? { key: match[1], value: match[2] } : null;
}

/**
 * Partie « page » d'une fiche : lignes JSON-LD absentes du catalogue, puis texte
 * principal sans les blocs répétés ni ce que le catalogue dit déjà ; '' si rien
 * ne reste. Le catalogue l'emporte toujours : une information qu'il donne déjà
 * (même clé, même champ ou même texte) n'est pas reprise de la page.
 */
export function buildPageSection(
  content: PageContent,
  catalogText: string,
  catalogFields: CatalogField[] | null,
  filter: BoilerplateFilter
): string {
  const catalog = ` ${comparable(catalogText)} `;
  const inCatalog = (text: string) => {
    const c = comparable(text);
    return c.length > 0 && catalog.includes(` ${c} `);
  };
  const catalogKeys = new Set<string>();
  const catalogFieldKeys = new Set<string>();
  for (const line of catalogText.split('\n')) {
    const kv = keyValue(line.trim());
    if (!kv) continue;
    catalogKeys.add(comparable(kv.key));
    const field = catalogFields ? fieldForColumn(catalogFields, kv.key) : undefined;
    if (field) catalogFieldKeys.add(field.key);
  }

  const kept: string[] = [];
  const seen = new Set<string>();
  let length = 0;
  const push = (line: string) => {
    const c = comparable(line);
    if (!c || seen.has(c) || length + line.length + 1 > MAX_SECTION_CHARS) return;
    seen.add(c);
    kept.push(line);
    length += line.length + 1;
  };

  for (const line of content.productLines) {
    const kv = keyValue(line);
    if (!kv || inCatalog(kv.value) || catalogKeys.has(comparable(kv.key))) continue;
    const field = catalogFields ? fieldForColumn(catalogFields, kv.key) : undefined;
    if (field && catalogFieldKeys.has(field.key)) continue;
    push(line);
  }
  for (const raw of content.lines) {
    // Un « # » en tête deviendrait un intertitre au découpage.
    const line = raw.replace(/^#+\s*/, '').trim();
    if (!line || filter.isRepeated(line) || inCatalog(line)) continue;
    push(line);
  }
  return kept.length > 0 ? [PAGE_SECTION_HEADING, ...kept].join('\n') : '';
}

/** Texte indexé d'une fiche : le catalogue d'abord, la partie page ensuite. */
export function withPageSection(catalogText: string, section: string | null | undefined): string {
  return section ? `${catalogText.trimEnd()}\n\n${section}` : catalogText;
}

/** Une adresse de page produit lisible (http ou https), null sinon. */
export function productPageUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

export function emptyPageStats(toRead: number): ImportPageStats {
  return { toRead, done: 0, enriched: 0, failed: 0 };
}

/** Lit les pages d'un import, lot par lot, en respectant robots.txt et le débit par site. */
export class ProductPageReader {
  readonly stats: ImportPageStats;
  private readonly filter: BoilerplateFilter;
  private readonly throttle: HostThrottle;
  private readonly robots = new Map<string, Promise<RobotsRules>>();
  private readonly rateLimited = new Map<string, number>();
  private readonly catalogFields: CatalogField[] | null;

  constructor(
    private readonly deps: PageReaderDeps,
    options: { toRead: number; knownBoilerplate?: string[]; catalogFields: CatalogField[] | null }
  ) {
    this.stats = emptyPageStats(options.toRead);
    this.filter = new BoilerplateFilter(options.knownBoilerplate ?? []);
    this.throttle = new HostThrottle(deps.clock);
    this.catalogFields = options.catalogFields;
  }

  private rulesFor(url: URL): Promise<RobotsRules> {
    let rules = this.robots.get(url.origin);
    if (!rules) {
      rules = this.throttle.wait(url.hostname).then(() => this.deps.readRobots(url.origin));
      this.robots.set(url.origin, rules);
    }
    return rules;
  }

  async readOne(rawUrl: string): Promise<PageRead> {
    const url = productPageUrl(rawUrl);
    if (!url) return { ok: false, reason: 'invalid_url', transient: false };
    const host = url.hostname.toLowerCase();
    if ((this.rateLimited.get(host) ?? 0) >= MAX_CONSECUTIVE_RATE_LIMITS) return { ok: false, reason: 'gave_up', transient: true };
    const rules = await this.rulesFor(url);
    if (!isAllowedByRobots(rules, url.pathname + url.search)) return { ok: false, reason: 'robots', transient: false };

    await this.throttle.wait(host);
    const fetched = await this.deps.fetchPage(url.toString());
    if (!fetched.ok) {
      if (fetched.reason === 'rate_limited') {
        this.rateLimited.set(host, (this.rateLimited.get(host) ?? 0) + 1);
        this.throttle.slowDown(host, fetched.retryAfterSeconds);
      }
      return { ok: false, reason: fetched.reason, transient: TRANSIENT.includes(fetched.reason) };
    }
    this.rateLimited.set(host, 0);
    try {
      return { ok: true, content: this.deps.parse(fetched.html, fetched.url.toString()) };
    } catch {
      return { ok: false, reason: 'not_html', transient: false };
    }
  }

  /**
   * Pages d'un lot de produits : toutes lues avant d'en tirer le texte, pour
   * que les blocs répétés de ce lot comptent déjà. Résultat par clé produit :
   * le texte de la partie page ('' si rien d'utile ou page définitivement
   * illisible), null pour un échec passager.
   */
  async readBatch(items: { key: string; url: string; catalogText: string }[]): Promise<Map<string, string | null>> {
    const reads = new Map<string, PageRead>();
    let next = 0;
    const worker = async () => {
      while (next < items.length) {
        const item = items[next++];
        reads.set(item.key, await this.readOne(item.url));
      }
    };
    await Promise.all(Array.from({ length: Math.min(PAGE_CONCURRENCY, items.length) }, worker));

    for (const read of reads.values()) if (read.ok) this.filter.addPage(read.content.lines);
    const sections = new Map<string, string | null>();
    for (const item of items) {
      const read = reads.get(item.key);
      this.stats.done++;
      if (!read || !read.ok) {
        this.stats.failed++;
        sections.set(item.key, read && !read.transient ? '' : null);
        continue;
      }
      const section = buildPageSection(read.content, item.catalogText, this.catalogFields, this.filter);
      if (section) this.stats.enriched++;
      sections.set(item.key, section);
    }
    return sections;
  }

  /** Statistiques à enregistrer sur l'import, avec les empreintes des blocs répétés. */
  summary(): ImportPageStats {
    return { ...this.stats, boilerplate: this.filter.remembered() };
  }
}
