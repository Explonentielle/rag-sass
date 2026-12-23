// Tests pour lib/catalog/productPages.ts : lecture des pages produits à l'import (roadmap V2 P3.23).

import { describe, expect, it } from 'vitest';
import {
  BoilerplateFilter,
  buildPageSection,
  EMPTY_PAGE_HASH,
  HostThrottle,
  MAX_CONSECUTIVE_RATE_LIMITS,
  MAX_SECTION_CHARS,
  PAGE_SECTION_HEADING,
  pageOutcome,
  ProductPageReader,
  productPageUrl,
  shouldReadPage,
  withPageSection,
  type Clock,
  type PageContent,
  type PageReaderDeps,
} from './productPages';
import { hashText } from '@/lib/connectors/sourceRefreshRules';
import { parseRobots } from '@/lib/connectors/siteLinks';
import { chunkText } from '@/lib/rag/chunking';
import { extractFacets } from '@/lib/rag/facets';
import type { ProductPageFetch } from '@/lib/rag/extract';
import type { CatalogField } from '@/types/database';

const FIELDS: CatalogField[] = [
  { key: 'prix', label: 'Prix', type: 'prix', unit: '€', columns: ['prix'], examples: [] },
  { key: 'marque', label: 'Marque', type: 'texte', unit: null, columns: ['marque'], examples: [] },
  { key: 'couleur', label: 'Couleur', type: 'liste', unit: null, columns: ['couleur'], examples: [] },
];

const CATALOG = '# Parpaing creux 20\n- Prix : 1,20 €\n- Couleur : Gris\n- Lien : https://boutique.fr/p/parpaing-20\n## Description\nBloc béton pour murs porteurs.';

type VirtualClock = Clock & { sleeps: number[]; run<T>(task: () => Promise<T>): Promise<T> };

/** Horloge simulée : le temps n'avance que lorsque toutes les tâches attendent, jusqu'au prochain réveil. */
function fakeClock(start = 0): VirtualClock {
  let now = start;
  const sleeps: number[] = [];
  const timers: { at: number; resolve: () => void }[] = [];
  return {
    sleeps,
    now: () => now,
    sleep: (ms: number) => {
      sleeps.push(ms);
      return new Promise<void>((resolve) => timers.push({ at: now + ms, resolve }));
    },
    async run<T>(task: () => Promise<T>): Promise<T> {
      let done = false;
      const promise = task().finally(() => {
        done = true;
      });
      for (let guard = 0; !done && guard < 100_000; guard++) {
        await new Promise((resolve) => setImmediate(resolve));
        if (done || timers.length === 0) continue;
        timers.sort((a, b) => a.at - b.at);
        const next = timers.shift()!;
        now = Math.max(now, next.at);
        next.resolve();
      }
      return promise;
    },
  };
}

describe('BoilerplateFilter', () => {
  it('flags a line present on more than 30 % of the pages read, never a line of a single page', () => {
    const filter = new BoilerplateFilter();
    for (let i = 0; i < 10; i++) {
      filter.addPage([`Description propre au produit ${i}`, 'Livraison offerte dès 50 €', ...(i < 3 ? ['Promo de Noël'] : []), ...(i < 4 ? ['Nouveauté'] : [])]);
    }
    expect(filter.isRepeated('Livraison offerte dès 50 €')).toBe(true);
    // Même ligne, autre casse et ponctuation.
    expect(filter.isRepeated('livraison OFFERTE dès 50€ !')).toBe(true);
    // 3 pages sur 10 : pas plus de 30 %.
    expect(filter.isRepeated('Promo de Noël')).toBe(false);
    expect(filter.isRepeated('Nouveauté')).toBe(true);
    expect(filter.isRepeated('Description propre au produit 4')).toBe(false);
  });

  it('does not judge before a few pages, and counts a line once per page', () => {
    const filter = new BoilerplateFilter();
    filter.addPage(['Mentions légales', 'Mentions légales']);
    filter.addPage(['Mentions légales']);
    expect(filter.isRepeated('Mentions légales')).toBe(false);
    filter.addPage(['Autre texte']);
    expect(filter.isRepeated('Mentions légales')).toBe(true);
  });

  it('starts from the repeated blocks remembered by the previous import, as hashes only', () => {
    const first = new BoilerplateFilter();
    for (let i = 0; i < 25; i++) first.addPage(['Paiement sécurisé', `Texte ${i}`]);
    const remembered = first.remembered();
    expect(remembered).toHaveLength(1);
    expect(remembered[0]).toMatch(/^[0-9a-f]{16}$/);

    const next = new BoilerplateFilter(remembered);
    expect(next.isRepeated('Paiement sécurisé')).toBe(true);
    expect(next.isRepeated('Texte 3')).toBe(false);
  });

  it('keeps the previous blocks when this import read too few pages to replace them', () => {
    const small = new BoilerplateFilter(['aaaaaaaaaaaaaaaa']);
    small.addPage(['Un']);
    expect(small.remembered()).toEqual(['aaaaaaaaaaaaaaaa']);
  });
});

describe('buildPageSection and withPageSection', () => {
  const noFilter = () => new BoilerplateFilter();

  it('puts the catalogue first, then a marked page part', () => {
    const content: PageContent = { lines: ['Idéal pour les murs de soutènement.', 'Résistance 4 MPa.'], productLines: [] };
    const section = buildPageSection(content, CATALOG, FIELDS, noFilter());
    expect(section).toBe(`${PAGE_SECTION_HEADING}\nIdéal pour les murs de soutènement.\nRésistance 4 MPa.`);
    const text = withPageSection(CATALOG, section);
    expect(text.startsWith(CATALOG)).toBe(true);
    expect(text.indexOf(PAGE_SECTION_HEADING)).toBeGreaterThan(text.indexOf('Bloc béton'));
    expect(withPageSection(CATALOG, '')).toBe(CATALOG);
    expect(withPageSection(CATALOG, null)).toBe(CATALOG);
  });

  it('never repeats nor contradicts what the catalogue already says', () => {
    const content: PageContent = {
      lines: ['Parpaing creux 20', 'Bloc béton pour murs porteurs.', 'Gris', 'Or', 'Fabriqué en France.'],
      productLines: ['- Nom : Parpaing creux 20', '- Prix : 1,35 €', '- Marque : Béton Ouest', '- Disponibilité : En stock'],
    };
    const section = buildPageSection(content, CATALOG, FIELDS, noFilter());
    // Prix déjà donné par le catalogue : celui de la page n'est pas repris.
    expect(section).not.toContain('1,35');
    expect(section).not.toContain('Parpaing creux 20');
    expect(section).not.toContain('Bloc béton pour murs porteurs.');
    expect(section).toContain('- Marque : Béton Ouest');
    expect(section).toContain('- Disponibilité : En stock');
    // « Or » n'est pas un morceau de « Couleur » : comparaison par mots entiers.
    expect(section).toContain('\nOr\n');
    expect(section).toContain('Fabriqué en France.');
  });

  it('drops the repeated blocks of the site, heading marks, duplicates, and caps the length', () => {
    const filter = new BoilerplateFilter();
    for (let i = 0; i < 5; i++) filter.addPage(['Livraison offerte dès 50 €', `Texte ${i}`]);
    const long = Array.from({ length: 400 }, (_, i) => `Caractéristique numéro ${i} du produit, détaillée.`);
    const section = buildPageSection({ lines: ['## Conseils de pose', 'Conseils de pose', 'Livraison offerte dès 50 €', ...long], productLines: [] }, CATALOG, FIELDS, filter);
    expect(section).not.toContain('Livraison offerte');
    expect(section).not.toContain('##  ');
    expect(section.split('\n').filter((l) => l === 'Conseils de pose')).toHaveLength(1);
    expect(section.length).toBeLessThanOrEqual(MAX_SECTION_CHARS + PAGE_SECTION_HEADING.length + 1);
  });

  it('returns nothing when the page adds nothing', () => {
    expect(buildPageSection({ lines: ['Gris'], productLines: ['- Prix : 2 €'] }, CATALOG, FIELDS, noFilter())).toBe('');
  });

  it('creates no criterion: the facets of the sheet stay those of the catalogue', () => {
    const section = buildPageSection(
      { lines: ['Marque : Béton Ouest', 'Couleur : Rouge'], productLines: ['- Marque : Béton Ouest', '- Prix : 9 €'] },
      CATALOG,
      FIELDS,
      noFilter()
    );
    expect(section).toContain('Marque');
    const before = extractFacets('Parpaing creux 20.md', chunkText(CATALOG)[0], FIELDS);
    const after = extractFacets('Parpaing creux 20.md', chunkText(withPageSection(CATALOG, section))[0], FIELDS);
    expect(after).toEqual(before);
    expect(JSON.stringify(after)).not.toContain('marque');

    // Même pour une fiche sans autre ligne que son titre.
    const bare = '# Parpaing creux 20';
    expect(extractFacets('Parpaing creux 20.md', chunkText(withPageSection(bare, section))[0], FIELDS)).toEqual({});
  });
});

describe('reimport rules', () => {
  it('reads the page of a new or modified product, or of a page never read', () => {
    expect(shouldReadPage({ url: 'https://b.fr/p', catalogChanged: true, storedPageHash: 'x' })).toBe(true);
    expect(shouldReadPage({ url: 'https://b.fr/p', catalogChanged: false, storedPageHash: null })).toBe(true);
    expect(shouldReadPage({ url: 'https://b.fr/p', catalogChanged: false, storedPageHash: undefined })).toBe(true);
    expect(shouldReadPage({ url: 'https://b.fr/p', catalogChanged: false, storedPageHash: 'x' })).toBe(false);
    expect(shouldReadPage({ url: null, catalogChanged: true, storedPageHash: null })).toBe(false);
  });

  it('reindexes only when the catalogue or the page text changed', () => {
    const section = `${PAGE_SECTION_HEADING}\nTexte`;
    const hash = hashText(section);
    // Catalogue modifié : toujours réindexé, empreinte de la nouvelle lecture.
    expect(pageOutcome({ catalogChanged: true, storedPageHash: hash, section })).toEqual({ reindex: true, pageHash: hash });
    // Catalogue modifié, échec passager : fiche du catalogue seule, page à relire.
    expect(pageOutcome({ catalogChanged: true, storedPageHash: hash, section: null })).toEqual({ reindex: true, pageHash: null });
    // Catalogue modifié sans lecture (pas de lien, ou option décochée) : la partie page disparaît.
    expect(pageOutcome({ catalogChanged: true, storedPageHash: hash, section: undefined })).toEqual({ reindex: true, pageHash: null });
    // Catalogue inchangé, page jamais lue qui apporte du texte : réindexé.
    expect(pageOutcome({ catalogChanged: false, storedPageHash: null, section })).toEqual({ reindex: true, pageHash: hash });
    // Catalogue inchangé, page sans rien d'utile : rien à réindexer, mais elle ne sera plus relue.
    expect(pageOutcome({ catalogChanged: false, storedPageHash: null, section: '' })).toEqual({ reindex: false, pageHash: EMPTY_PAGE_HASH });
    // Même texte que la dernière fois : rien à faire.
    expect(pageOutcome({ catalogChanged: false, storedPageHash: hash, section })).toEqual({ reindex: false, pageHash: hash });
    // Échec passager sur un produit inchangé : rien ne bouge.
    expect(pageOutcome({ catalogChanged: false, storedPageHash: null, section: null })).toEqual({ reindex: false, pageHash: null });
    // Sans l'option : comportement d'avant.
    expect(pageOutcome({ catalogChanged: false, storedPageHash: undefined, section: undefined })).toEqual({ reindex: false, pageHash: null });
  });

  it('accepts only http and https product links', () => {
    expect(productPageUrl('https://b.fr/p/1')?.hostname).toBe('b.fr');
    expect(productPageUrl('/p/1')).toBeNull();
    expect(productPageUrl('ftp://b.fr/p')).toBeNull();
    expect(productPageUrl('')).toBeNull();
  });
});

describe('HostThrottle', () => {
  it('spaces the requests to one site by 500 ms, even in parallel, without slowing other sites', async () => {
    const clock = fakeClock(1000);
    const throttle = new HostThrottle(clock);
    const starts: [string, number][] = [];
    const go = async (host: string) => {
      await throttle.wait(host);
      starts.push([host, clock.now()]);
    };
    await clock.run(() => Promise.all([go('a.fr'), go('a.fr'), go('b.fr')]));
    await clock.run(() => go('a.fr'));
    const a = starts.filter(([h]) => h === 'a.fr').map(([, t]) => t);
    for (let i = 1; i < a.length; i++) expect(a[i] - a[i - 1]).toBeGreaterThanOrEqual(500);
    expect(starts.find(([h]) => h === 'b.fr')?.[1]).toBeLessThan(1500);
  });

  it('pauses a site that answers 429 and slows it down', async () => {
    const clock = fakeClock(0);
    const throttle = new HostThrottle(clock);
    await clock.run(() => throttle.wait('a.fr'));
    throttle.slowDown('a.fr', 3);
    await clock.run(() => throttle.wait('a.fr'));
    expect(clock.now()).toBe(3000);
    await clock.run(() => throttle.wait('a.fr'));
    expect(clock.now()).toBe(4000);
    // Retry-After absurde : la pause est bornée à 30 secondes.
    throttle.slowDown('a.fr', 86400);
    const before = clock.now();
    await clock.run(() => throttle.wait('a.fr'));
    expect(clock.now() - before).toBeLessThanOrEqual(30_000);
  });
});

function deps(
  pages: Record<string, ProductPageFetch>,
  robots = '',
  clock = fakeClock()
): PageReaderDeps & { clock: VirtualClock; fetched: string[]; robotsRead: string[]; at: number[] } {
  const fetched: string[] = [];
  const robotsRead: string[] = [];
  const at: number[] = [];
  return {
    fetched,
    robotsRead,
    at,
    clock,
    fetchPage: async (url) => {
      fetched.push(url);
      at.push(clock.now());
      return pages[url] ?? { ok: false, reason: 'missing', retryAfterSeconds: null };
    },
    readRobots: async (origin) => (robotsRead.push(origin), parseRobots(robots)),
    parse: (html) => ({ lines: html.split('|'), productLines: [] }),
  };
}

const ok = (html: string, url: string): ProductPageFetch => ({ ok: true, html, url: new URL(url) });

describe('ProductPageReader', () => {
  it('reads each page, keeps a failed page out without failing the batch, and counts', async () => {
    const d = deps({
      'https://b.fr/p/1': ok('Bandeau soldes|Texte du produit 1', 'https://b.fr/p/1'),
      'https://b.fr/p/2': ok('Bandeau soldes|Texte du produit 2', 'https://b.fr/p/2'),
      'https://b.fr/p/3': ok('Bandeau soldes|Texte du produit 3', 'https://b.fr/p/3'),
      'https://b.fr/p/4': { ok: false, reason: 'unavailable', retryAfterSeconds: null },
    });
    const reader = new ProductPageReader(d, { toRead: 6, catalogFields: FIELDS });
    const sections = await d.clock.run(() =>
      reader.readBatch([
        { key: '1', url: 'https://b.fr/p/1', catalogText: '# Produit 1' },
        { key: '2', url: 'https://b.fr/p/2', catalogText: '# Produit 2' },
        { key: '3', url: 'https://b.fr/p/3', catalogText: '# Produit 3' },
        { key: '4', url: 'https://b.fr/p/4', catalogText: '# Produit 4' },
        { key: '5', url: 'https://b.fr/p/absente', catalogText: '# Produit 5' },
        { key: '6', url: '/p/relative', catalogText: '# Produit 6' },
      ])
    );
    // Bloc répété sur les 3 pages lues : écarté.
    expect(sections.get('1')).toBe(`${PAGE_SECTION_HEADING}\nTexte du produit 1`);
    // Échec passager : null (réessayé au prochain import) ; 404 ou lien inutilisable : '' (fiche du catalogue seule).
    expect(sections.get('4')).toBeNull();
    expect(sections.get('5')).toBe('');
    expect(sections.get('6')).toBe('');
    expect(reader.stats).toEqual({ toRead: 6, done: 6, enriched: 3, failed: 3 });
    expect(d.robotsRead).toEqual(['https://b.fr']);
  });

  it('respects robots.txt', async () => {
    const d = deps({ 'https://b.fr/prive/1': ok('Texte', 'https://b.fr/prive/1') }, 'User-agent: *\nDisallow: /prive/');
    const reader = new ProductPageReader(d, { toRead: 1, catalogFields: null });
    const sections = await d.clock.run(() => reader.readBatch([{ key: '1', url: 'https://b.fr/prive/1', catalogText: '# P' }]));
    expect(sections.get('1')).toBe('');
    expect(d.fetched).toEqual([]);
  });

  it('sends at most 2 requests per second to one site', async () => {
    const clock = fakeClock(0);
    const pages: Record<string, ProductPageFetch> = {};
    const items = Array.from({ length: 10 }, (_, i) => {
      const url = `https://b.fr/p/${i}`;
      pages[url] = ok(`Texte ${i}`, url);
      return { key: String(i), url, catalogText: `# P${i}` };
    });
    const d = deps(pages, '', clock);
    await clock.run(() => new ProductPageReader(d, { toRead: 10, catalogFields: null }).readBatch(items));
    expect(d.fetched).toHaveLength(10);
    const sorted = [...d.at].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(500);
    // robots.txt compte comme une requête : 11 requêtes, la dernière page part à 5 s.
    expect(sorted[sorted.length - 1]).toBe(5000);
  });

  it('slows down on 429, then stops asking a site that keeps refusing, without failing', async () => {
    const clock = fakeClock(0);
    const items = Array.from({ length: MAX_CONSECUTIVE_RATE_LIMITS + 3 }, (_, i) => ({ key: String(i), url: `https://b.fr/p/${i}`, catalogText: '# P' }));
    const d = deps({}, '', clock);
    d.fetchPage = async (url) => (d.fetched.push(url), { ok: false, reason: 'rate_limited', retryAfterSeconds: 2 });
    const reader = new ProductPageReader(d, { toRead: items.length, catalogFields: null });
    const sections = await clock.run(() => reader.readBatch(items));
    expect(d.fetched.length).toBeLessThanOrEqual(MAX_CONSECUTIVE_RATE_LIMITS + 1);
    expect([...sections.values()].every((s) => s === null)).toBe(true);
    expect(clock.sleeps.some((ms) => ms >= 2000)).toBe(true);
    expect(reader.stats.failed).toBe(items.length);
  });
});
