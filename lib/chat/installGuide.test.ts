// Tests pour lib/chat/installGuide.ts : adresse du site, versions avec ou sans www, texte pour le webmaster.

import { describe, expect, it } from 'vitest';
import { isInstallMode, normalizeSiteAddress, webmasterInstructions, withWwwVariants } from './installGuide';

describe('normalizeSiteAddress', () => {
  it('accepts what a non-technical user types and keeps only the origin', () => {
    expect(normalizeSiteAddress('monsite.fr')).toBe('https://monsite.fr');
    expect(normalizeSiteAddress('  www.monsite.fr/contact?x=1 ')).toBe('https://www.monsite.fr');
    expect(normalizeSiteAddress('http://monsite.fr/')).toBe('http://monsite.fr');
    expect(normalizeSiteAddress('HTTPS://MonSite.FR')).toBe('https://monsite.fr');
    expect(normalizeSiteAddress('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('refuses empty input, words without a domain and other protocols', () => {
    expect(normalizeSiteAddress('')).toBeNull();
    expect(normalizeSiteAddress('mon site')).toBeNull();
    expect(normalizeSiteAddress('monsite')).toBeNull();
    expect(normalizeSiteAddress('ftp://monsite.fr')).toBeNull();
  });
});

describe('withWwwVariants', () => {
  it('adds the www and bare versions of a main domain', () => {
    expect(withWwwVariants(['https://monsite.fr'])).toEqual(['https://monsite.fr', 'https://www.monsite.fr']);
    expect(withWwwVariants(['https://www.monsite.fr'])).toEqual(['https://www.monsite.fr', 'https://monsite.fr']);
  });

  it('leaves other subdomains, IPs and localhost alone and removes duplicates', () => {
    expect(withWwwVariants(['https://boutique.monsite.fr'])).toEqual(['https://boutique.monsite.fr']);
    expect(withWwwVariants(['http://192.168.1.10', 'http://localhost:3000'])).toEqual(['http://192.168.1.10', 'http://localhost:3000']);
    expect(withWwwVariants(['https://monsite.fr', 'https://www.monsite.fr'])).toEqual(['https://monsite.fr', 'https://www.monsite.fr']);
  });
});

describe('webmasterInstructions', () => {
  it('includes the code and says where to paste it for each mode', () => {
    const bubble = webmasterInstructions('bubble', '<script src="x"></script>');
    expect(bubble).toContain('<script src="x"></script>');
    expect(bubble).toContain('</body>');
    const search = webmasterInstructions('search', '<div data-corpus-search></div>');
    expect(search).toContain('<div data-corpus-search></div>');
    expect(search).toContain('barre de recherche');
    expect(search).not.toContain('</body>');
  });

  it('recognises the two install modes', () => {
    expect(isInstallMode('bubble')).toBe(true);
    expect(isInstallMode('search')).toBe(true);
    expect(isInstallMode('frame')).toBe(false);
  });
});
