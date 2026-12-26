import { describe, expect, it } from 'vitest';
import { cartReminderSnippet, readCartReminder } from '@/lib/chat/cartReminder';
import { WIDGET_TEASER_MAX_CHARS } from '@/lib/chat/widgetTeaser';

const msg = (products: unknown, message?: unknown) => ({ source: 'corpus-cart', products, message });

describe('readCartReminder', () => {
  it('names the only product of the cart, in the bubble and in the suggested questions', () => {
    const reminder = readCartReminder(msg(['Plaque BA13']))!;
    expect(reminder.text).toBe('Une question sur « Plaque BA13 » avant de commander ?');
    expect(reminder.questions).toContain('Plaque BA13 : est-ce en stock ?');
    expect(reminder.questions).toContain('Que me faut-il d’autre avec Plaque BA13 ?');
  });

  it('speaks of the whole cart when there are several products or a very long name', () => {
    expect(readCartReminder(msg(['A', 'B', 'C']))!.text).toContain('votre panier');
    expect(readCartReminder(msg(['A', 'B', 'C']))!.questions).toHaveLength(3);
    expect(readCartReminder(msg(['x'.repeat(90)]))!.text).toContain('votre panier');
  });

  it('uses the text of the shop, with the product name, cut to the size of the bubble', () => {
    expect(readCartReminder(msg(['Plaque BA13'], 'Un doute sur {produit} ?'))!.text).toBe('Un doute sur Plaque BA13 ?');
    expect(readCartReminder(msg(['A', 'B'], 'Un doute sur {produit} ?'))!.text).toBe('Un doute sur votre panier ?');
    expect(readCartReminder(msg(['A'], 'z'.repeat(500)))!.text).toHaveLength(WIDGET_TEASER_MAX_CHARS);
  });

  it('ignores any other message and an empty cart', () => {
    for (const data of [null, 'corpus-cart', {}, { source: 'corpus-widget', products: ['A'] }, msg([]), msg(['  ', 3]), msg('A')]) {
      expect(readCartReminder(data)).toBeNull();
    }
  });
});

describe('cartReminderSnippet', () => {
  it('turns the reminder on explicitly', () => {
    expect(cartReminderSnippet('https://corpus.example', 'abc')).toContain('data-cart-reminder="on"');
  });
});
