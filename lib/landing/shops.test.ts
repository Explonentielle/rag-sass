import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_SUGGESTED_QUESTIONS, MAX_SUGGESTED_QUESTION_CHARS } from '@/lib/chat/widgetAppearance';
import { demoProductCard } from './demoCatalogs';
import { PUBLIC_DEMOS } from './demos';
import { demoPhoto, LANDING_SHOPS } from './shops';

const catalogOf = (demoId: string) => PUBLIC_DEMOS.find((d) => d.id === demoId)!.shop;

describe('cartes de la page d’accueil', () => {
  it('donne une carte à chaque démo publique, sans doublon', () => {
    expect(LANDING_SHOPS.map((s) => s.demoId).sort()).toEqual(PUBLIC_DEMOS.map((d) => d.id).sort());
    expect(new Set(LANDING_SHOPS.map((s) => s.id)).size).toBe(LANDING_SHOPS.length);
  });

  it.each(LANDING_SHOPS.map((s) => [s.label, s] as const))('%s : photo présente, questions affichables, exemple complet', (_label, shop) => {
    expect(existsSync(join(process.cwd(), 'public', shop.photo)), shop.photo).toBe(true);
    expect(shop.questions.length).toBeGreaterThan(0);
    expect(shop.questions.length).toBeLessThanOrEqual(MAX_SUGGESTED_QUESTIONS);
    for (const q of shop.questions) expect(q.length).toBeLessThanOrEqual(MAX_SUGGESTED_QUESTION_CHARS);
    expect(shop.example.answer.split('**')).toHaveLength(3);
    for (const ref of shop.example.refs) {
      const card = demoProductCard(catalogOf(shop.demoId), ref);
      expect(card, ref).toMatchObject({ price: expect.stringContaining('€'), url: expect.stringContaining(ref) });
      expect(card!.images, ref).toHaveLength(1);
      expect(card!.availability, ref).toBeTruthy();
    }
  });

  it('donne la photo d’un corpus de démonstration, aucune pour un autre', () => {
    for (const d of PUBLIC_DEMOS) expect(demoPhoto(d.corpusId)).toMatch(/^\/landing\/photos\//);
    expect(demoPhoto('00000000-0000-0000-0000-000000000000')).toBeNull();
  });

  it('n’emploie ni référence ni terme de métier dans les textes', () => {
    const texts = LANDING_SHOPS.flatMap((s) => [s.label, s.welcome, ...s.questions, s.example.question, s.example.answer]).join(' ');
    expect(texts).not.toMatch(/BA13|hydrofuge|lambda|\b(CV|EL)-/i);
  });

  it('annonce un total juste pour les matériaux', () => {
    const [plaque, enduit] = LANDING_SHOPS.find((s) => s.id === 'materiaux')!.example.refs.map((ref) =>
      Number.parseFloat(demoProductCard('comptoir-verdel', ref)!.price!.replace(',', '.'))
    );
    expect(12 * plaque + 2 * enduit).toBeCloseTo(143, 2);
    expect((12 * plaque + 2 * enduit) * 1.2).toBeCloseTo(171.6, 2);
  });
});
