import { describe, expect, it, vi } from 'vitest';
import { productsShareText, shareProducts } from './shareProducts';

const products = [
  { title: 'Tuile rouge', url: 'https://site.fr/tuile', images: [], price: '24 €', availability: 'En stock' },
  { title: 'Ardoise', url: 'javascript:alert(1)', images: [], price: null, availability: null },
];
const TEXT = 'Tuile rouge, 24 € : https://site.fr/tuile\nArdoise';

describe('partage des produits', () => {
  it('writes one line per product and drops an unsafe link', () => expect(productsShareText(products)).toBe(TEXT));

  it('opens the share menu when there is one, and stays silent when the visitor closes it', async () => {
    const share = vi.fn(async () => {});
    expect(await shareProducts(products, { share })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: TEXT });
    const writeText = vi.fn(async () => {});
    const closed = vi.fn(async () => Promise.reject(Object.assign(new Error(), { name: 'AbortError' })));
    expect(await shareProducts(products, { share: closed, clipboard: { writeText } })).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies when sharing is missing or refused in the iframe, and says so when nothing works', async () => {
    const writeText = vi.fn(async () => {});
    const refused = vi.fn(async () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })));
    expect(await shareProducts(products, { share: refused, clipboard: { writeText } })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(await shareProducts(products, {})).toBe('failed');
  });
});
