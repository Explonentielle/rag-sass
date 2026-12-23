// Pure helpers for "scan the whole site" URL ingestion (docs/roadmap.md item
// 50): pull links out of a page or a sitemap and keep only the ones that are
// pages of the same site. No network and no DOM library here, so it can be
// unit-tested directly; fetching lives in lib/rag/extract.ts (discoverSiteUrls).

// Pages listées (surtout lues dans les sitemaps, peu coûteux) et pages réellement
// ouvertes pour y chercher des liens (roadmap V2 P3.6).
export const MAX_SITE_PAGES = 500;
export const MAX_CRAWLED_PAGES = 30;

const NON_PAGE_EXTENSION =
  /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|css|js|mjs|json|xml|txt|csv|zip|rar|gz|mp4|webm|mov|mp3|wav|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?)$/i;

const NON_PAGE_PATH_PREFIXES = ['/_next/', '/api/', '/cdn-cgi/', '/wp-admin/', '/wp-json/', '/wp-content/'];

const NAMED_ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Raw href values of every <a> tag in the HTML, entity-decoded. */
export function extractHrefs(html: string): string[] {
  const hrefs: string[] = [];
  const re = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const raw = match[1] ?? match[2] ?? match[3] ?? '';
    if (raw.trim()) hrefs.push(decodeEntities(raw.trim()));
  }
  return hrefs;
}

/** <loc> entries of a sitemap.xml (or of a sitemap index). */
export function extractSitemapLocs(xml: string): string[] {
  const locs: string[] = [];
  const re = /<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    locs.push(decodeEntities(match[1]));
  }
  return locs;
}

function siteKey(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '');
}

/** Deux noms d'hôte du même site (www. et le domaine nu comptent pour un seul). */
export function isSameSite(a: string, b: string): boolean {
  return siteKey(a) === siteKey(b);
}

/**
 * Canonical form used both to dedupe discovered pages and to recognise pages
 * already added as documents: no fragment, no query string (mostly tracking
 * parameters on a brochure site), no trailing slash except for the root.
 */
export function normalizePageUrl(url: URL): string {
  const copy = new URL(url.toString());
  copy.hash = '';
  copy.search = '';
  if (copy.pathname.length > 1) copy.pathname = copy.pathname.replace(/\/+$/, '');
  return copy.toString();
}

/**
 * Resolves `href` against the page it was found on and returns the
 * normalized URL if it's a page of the same site (www. and the bare domain
 * count as the same site), or null for anything else: other domains,
 * mailto:/tel:/javascript:, files (PDF, images...), framework assets.
 */
export function toSameSitePageUrl(href: string, base: URL): string | null {
  let target: URL;
  try {
    target = new URL(href, base);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
  if (siteKey(target.hostname) !== siteKey(base.hostname)) return null;
  if (NON_PAGE_EXTENSION.test(target.pathname)) return null;
  if (NON_PAGE_PATH_PREFIXES.some((prefix) => target.pathname.startsWith(prefix))) return null;
  return normalizePageUrl(target);
}

/**
 * Chemin saisi pour limiter l'exploration (« /produits », « produits/ » ou une
 * adresse complète) ramené à « /produits » ; null s'il ne limite rien.
 */
export function normalizePathPrefix(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value) return null;
  let path = value;
  try {
    if (/^https?:\/\//i.test(value)) path = new URL(value).pathname;
  } catch {
    return null;
  }
  path = `/${path.replace(/^\/+/, '')}`.replace(/\/+$/, '');
  return path.length > 1 ? path : null;
}

/** La page est-elle sous ce chemin (« /produits » couvre « /produits/x », pas « /produits-phares ») ? */
export function isUnderPath(pathname: string, prefix: string | null): boolean {
  if (!prefix) return true;
  const lower = pathname.toLowerCase();
  const p = prefix.toLowerCase();
  return lower === p || lower.startsWith(`${p}/`);
}

// robots.txt (roadmap V2 P3.6) : l'exploration d'un site respecte les règles
// du groupe « CorpusAiBot », sinon du groupe « * » ; la règle la plus longue
// l'emporte, Allow à égalité. Les sitemaps déclarés sont lus aussi.
export const ROBOTS_AGENT = 'corpusaibot';

export interface RobotsRules {
  allow: string[];
  disallow: string[];
  sitemaps: string[];
}

export function parseRobots(text: string, agent = ROBOTS_AGENT): RobotsRules {
  const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
  const sitemaps: string[] = [];
  let current: { agents: string[]; allow: string[]; disallow: string[] } | null = null;
  let readingAgents = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === 'sitemap') {
      if (value) sitemaps.push(value);
    } else if (key === 'user-agent') {
      if (!readingAgents || !current) {
        current = { agents: [], allow: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      readingAgents = true;
    } else if (current && (key === 'allow' || key === 'disallow')) {
      readingAgents = false;
      // « Disallow: » vide autorise tout.
      if (value) current[key].push(value);
    }
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.includes(a)));
  const chosen = named.length > 0 ? named : groups.filter((g) => g.agents.includes('*'));
  return {
    allow: chosen.flatMap((g) => g.allow),
    disallow: chosen.flatMap((g) => g.disallow),
    sitemaps,
  };
}

function ruleMatch(rule: string, path: string): number {
  const anchored = rule.endsWith('$');
  const pattern = rule
    .slice(0, anchored ? -1 : undefined)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${pattern}${anchored ? '$' : ''}`).test(path) ? rule.length : -1;
}

/** Vrai si robots.txt autorise ce chemin (avec sa chaîne de requête). */
export function isAllowedByRobots(rules: RobotsRules, pathWithQuery: string): boolean {
  const allow = Math.max(-1, ...rules.allow.map((r) => ruleMatch(r, pathWithQuery)));
  const disallow = Math.max(-1, ...rules.disallow.map((r) => ruleMatch(r, pathWithQuery)));
  return disallow < 0 || allow >= disallow;
}
