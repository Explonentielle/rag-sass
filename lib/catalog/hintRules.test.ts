import { describe, expect, it } from 'vitest';
import { formatHintRules, parseHintRules } from './hintRules';

describe('hint rules', () => {
  it('reads and writes back the stored text unchanged', () => {
    const text = '« pas cher », « petit budget » : moins de 500 € ; en famille : 4 personnes ou plus';
    expect(parseHintRules(text)).toEqual([
      { said: '« pas cher », « petit budget »', meaning: 'moins de 500 €' },
      { said: 'en famille', meaning: '4 personnes ou plus' },
    ]);
    expect(formatHintRules(parseHintRules(text))).toBe(text);
  });

  it('keeps free text typed before the form existed', () => {
    expect(formatHintRules(parseHintRules('plutôt des produits neufs'))).toBe('plutôt des produits neufs');
  });

  it('keeps a colon inside the meaning', () => {
    expect(parseHintRules('le matin : avant 12:30')).toEqual([{ said: 'le matin', meaning: 'avant 12:30' }]);
  });

  it('drops empty lines and never lets a typed separator split a rule', () => {
    const text = formatHintRules([{ said: '', meaning: '' }, { said: 'grand ; large : XL', meaning: 'taille 44 ; 46' }]);
    expect(parseHintRules(text)).toEqual([{ said: 'grand , large , XL', meaning: 'taille 44 , 46' }]);
  });
});
