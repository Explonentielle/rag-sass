import { describe, expect, it } from 'vitest';
import { parseProductFeed } from '@/lib/catalog/parseFeed';
import { catalogFilenameFromUrl, catalogProducts, detectCatalogFormat } from '@/lib/catalog/parseCatalog';

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>Boutique</title>
<link>https://boutique.fr</link>
 <item>
   <g:id>A1</g:id>
   <g:title>L&#39;homme qui murmurait</g:title>
   <g:link>https://boutique.fr/p/a1</g:link>
   <g:image_link>https://cdn.fr/a1-0.jpg</g:image_link>
   <g:additional_image_link>https://cdn.fr/a1-1.jpg</g:additional_image_link>
   <g:availability>in_stock</g:availability>
   <g:price>10.00 EUR</g:price>
   <g:condition>used</g:condition>
   <g:google_product_category>784</g:google_product_category>
   <g:shipping><g:country>FR</g:country><g:price>4.90 EUR</g:price></g:shipping>
   <g:description><![CDATA[<p>Un roman <b>culte</b> &amp; touchant.</p>]]></g:description>
 </item>
 <item>
   <title>Sans espace de noms</title>
   <g:title>Sans espace de noms</g:title>
   <link>https://boutique.fr/p/a2</link>
   <g:color>Rouge</g:color>
   <g:color>Bleu</g:color>
   <description>&lt;p&gt;Texte&lt;br/&gt;sur deux lignes&lt;/p&gt;</description>
   <g:availability>out of stock</g:availability>
 </item>
</channel>
</rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:g="http://base.google.com/ns/1.0">
  <title>Flux</title>
  <entry>
    <g:id>B1</g:id>
    <title>Lampe</title>
    <link rel="alternate" href="https://boutique.fr/lampe"/>
    <summary>Lampe de bureau</summary>
    <updated>2026-01-01</updated>
    <g:price>39.90 EUR</g:price>
  </entry>
</feed>`;

describe('parseProductFeed', () => {
  it('lit un flux Google Merchant RSS avec des libellés français', () => {
    const [first] = parseProductFeed(RSS);
    expect(first).toEqual({
      id: 'A1',
      Titre: "L'homme qui murmurait",
      Lien: 'https://boutique.fr/p/a1',
      Image: 'https://cdn.fr/a1-0.jpg, https://cdn.fr/a1-1.jpg',
      Disponibilité: 'En stock',
      Prix: '10.00 EUR',
      État: 'Occasion',
      Livraison: 'FR 4.90 EUR',
      Description: 'Un roman culte & touchant.',
    });
  });

  it('garde un seul titre quand il est en double, cumule les valeurs répétées et ramène le HTML échappé à du texte', () => {
    const [, second] = parseProductFeed(RSS);
    expect(second.Titre).toBe('Sans espace de noms');
    expect(second.Couleur).toBe('Rouge, Bleu');
    expect(second.Description).toBe('Texte\nsur deux lignes');
    expect(second.Disponibilité).toBe('Épuisé');
  });

  it('lit un flux Atom (lien en attribut, résumé comme descriptif)', () => {
    expect(parseProductFeed(ATOM)).toEqual([
      { id: 'B1', Titre: 'Lampe', Lien: 'https://boutique.fr/lampe', Description: 'Lampe de bureau', Prix: '39.90 EUR' },
    ]);
  });

  it('donne des fiches avec titre, lien, images et descriptif repérés', () => {
    const { products } = catalogProducts(parseProductFeed(RSS));
    expect(products).toHaveLength(2);
    expect(products[0].key).toBe('A1');
    expect(products[0].markdown).toContain('- Prix : 10.00 EUR');
    expect(products[0].markdown).toContain('- Image : https://cdn.fr/a1-0.jpg, https://cdn.fr/a1-1.jpg');
    expect(products[0].markdown).toContain('## Description\n\nUn roman culte & touchant.');
  });

  it('refuse un XML sans produit', () => {
    expect(() => parseProductFeed('<rss><channel><title>Vide</title></channel></rss>')).toThrow(/Aucun produit/);
  });
});

describe('format XML', () => {
  it('reconnaît les extensions de flux', () => {
    expect(detectCatalogFormat('products.xml')).toBe('xml');
    expect(detectCatalogFormat('flux.rss')).toBe('xml');
  });

  it('nomme un catalogue récupéré par adresse', () => {
    expect(catalogFilenameFromUrl(new URL('https://b.fr/products.xml'), 'application/xml', '<?xml')).toBe('products.xml');
    expect(catalogFilenameFromUrl(new URL('https://b.fr/feed?key=1'), 'text/xml', '<?xml')).toBe('feed.xml');
    expect(catalogFilenameFromUrl(new URL('https://b.fr/'), 'application/octet-stream', '  <rss>')).toBe('b.fr.xml');
    expect(catalogFilenameFromUrl(new URL('https://b.fr/export'), 'application/json', '[{"nom":"x"}]')).toBe('export.json');
    expect(catalogFilenameFromUrl(new URL('https://b.fr/page'), 'text/html', 'Bonjour')).toBeNull();
  });
});
