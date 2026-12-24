import { describe, expect, it } from 'vitest';
import { lightenPageHtml } from './pageSnapshot';

describe('lightenPageHtml', () => {
  it('drops what weighs and keeps the text, links and product data', () => {
    const html = `<!doctype html><html><head><title>Perceuse</title><style>p{color:red}</style><link rel="stylesheet" href="a.css">
      <script>var x = "<p>faux</p>";</script><script type="application/ld+json">{"@type":"Product","name":"Perceuse"}</script></head>
      <body onload="go()"><!-- menu --><svg viewBox="0 0 1 1"><path d="M0 0"/></svg><p class="a b" style="color:red">Prix : 89 €</p>
      <img src="data:image/png;base64,AAAA" alt="Photo"><a href="/fiche">Voir la fiche</a></body></html>`;
    const light = lightenPageHtml(html);
    expect(light).toContain('<p>Prix : 89 €</p>');
    expect(light).toContain('<a href="/fiche">Voir la fiche</a>');
    expect(light).toContain('{"@type":"Product","name":"Perceuse"}');
    expect(light).toContain('alt="Photo"');
    for (const gone of ['faux', 'color:red', 'a.css', 'menu', '<svg', 'base64', 'onload']) expect(light).not.toContain(gone);
  });

  it('leaves text that only looks like an attribute alone', () => {
    expect(lightenPageHtml('<p>La classe = « confort »</p>')).toBe('<p>La classe = « confort »</p>');
  });

  it('stays fast on a large unclosed page', () => {
    const started = Date.now();
    lightenPageHtml('<div class="x">texte</div>\n'.repeat(60_000) + '<script>');
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
