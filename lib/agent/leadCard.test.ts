import { describe, expect, it } from 'vitest';
import { cardFromContact, readCard, validateCard } from './leadCard';

const card = { name: 'Marie Martin', company: '', email: 'marie@exemple.fr', phone: '06 12 34 56 78', note: '' };

describe('cardFromContact', () => {
  it('takes the email and phone the visitor wrote', () => {
    expect(cardFromContact('Marie, marie@exemple.fr ou 06 12 34 56 78')).toMatchObject({ name: '', email: 'marie@exemple.fr', phone: '06 12 34 56 78' });
    expect(cardFromContact('')).toEqual({ name: '', company: '', email: '', phone: '', note: '' });
  });
});

describe('validateCard', () => {
  it('trims and keeps only the known fields', () => {
    expect(validateCard({ ...card, name: ' Marie Martin ', admin: 'x' })).toEqual({ ok: true, card });
  });

  it('refuses a wrong email, a short phone, a long field and a wrong type', () => {
    for (const bad of [{ email: 'marie' }, { phone: '12' }, { name: 'x'.repeat(121) }, { note: 3 }, null]) {
      expect(validateCard(bad && { ...card, ...bad }).ok).toBe(false);
    }
  });
});

describe('readCard', () => {
  it('reads a saved card, completes missing fields, gives null for unreadable text', () => {
    expect(readCard('{"name":"Marie"}')).toEqual({ name: 'Marie', company: '', email: '', phone: '', note: '' });
    for (const bad of [null, undefined, 'pas du json', 'null']) expect(readCard(bad)).toBeNull();
  });
});
