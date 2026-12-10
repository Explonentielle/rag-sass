import { describe, expect, it } from 'vitest';
import { isAllowedByRobots, parseRobots } from '@/lib/connectors/siteLinks';

describe('robots.txt (roadmap V2 P3.6)', () => {
  const robots = `
User-agent: *
Disallow: /panier
Disallow: /compte/
Allow: /compte/aide
Disallow: /*.pdf$

User-agent: GPTBot
Disallow: /

Sitemap: https://exemple.fr/sitemap-produits.xml
`;

  it('applies the * group, the longest rule winning', () => {
    const rules = parseRobots(robots);
    expect(isAllowedByRobots(rules, '/produits/vis')).toBe(true);
    expect(isAllowedByRobots(rules, '/panier')).toBe(false);
    expect(isAllowedByRobots(rules, '/compte/commandes')).toBe(false);
    expect(isAllowedByRobots(rules, '/compte/aide')).toBe(true);
    expect(isAllowedByRobots(rules, '/notice.pdf')).toBe(false);
    expect(rules.sitemaps).toEqual(['https://exemple.fr/sitemap-produits.xml']);
  });

  it('prefers a group naming our bot, and treats an empty Disallow as allowing all', () => {
    const rules = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: CorpusAiBot\nDisallow:\n');
    expect(isAllowedByRobots(rules, '/tout')).toBe(true);
    expect(isAllowedByRobots(parseRobots('User-agent: *\nDisallow: /\n'), '/tout')).toBe(false);
  });

  it('allows everything without rules', () => {
    expect(isAllowedByRobots(parseRobots(''), '/x')).toBe(true);
  });
});
