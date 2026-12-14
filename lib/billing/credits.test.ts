import { describe, it, expect } from 'vitest';
import { creditsForDictation, creditsForTokens, crossedThresholds, usagePercent } from '@/lib/billing/credits';

describe('creditsForTokens', () => {
  it('charges a typical question about 0.4 credit', () => {
    expect(creditsForTokens(12_000, 700, 'question')).toBe(0.41);
  });

  it('charges a long question more than a credit', () => {
    expect(creditsForTokens(50_000, 1_000, 'question')).toBe(1.4);
  });

  it('never charges a question less than 0.1 credit, even without model call', () => {
    expect(creditsForTokens(0, 0, 'question')).toBe(0.1);
  });

  it('weights output tokens six times input tokens', () => {
    expect(creditsForTokens(0, 3_400, 'document')).toBe(creditsForTokens(20_400, 0, 'document'));
    expect(creditsForTokens(0, 3_400, 'document')).toBe(0.51);
  });

  it('charges nothing for a document processed without the model', () => {
    expect(creditsForTokens(0, 0, 'document')).toBe(0);
  });
});

describe('crossedThresholds', () => {
  it('reports the 80 % and 100 % marks crossed by an action', () => {
    expect(crossedThresholds(310, 330, 400)).toEqual([80]);
    expect(crossedThresholds(395, 401, 400)).toEqual([100]);
    expect(crossedThresholds(300, 420, 400)).toEqual([80, 100]);
  });

  it('reports nothing when no mark is crossed or without a quota', () => {
    expect(crossedThresholds(330, 340, 400)).toEqual([]);
    expect(crossedThresholds(0, 5_000, null)).toEqual([]);
  });
});

describe('usagePercent', () => {
  it('rounds and caps at 100', () => {
    expect(usagePercent(200, 400)).toBe(50);
    expect(usagePercent(600, 400)).toBe(100);
    expect(usagePercent(10, null)).toBeNull();
  });
});

describe('creditsForDictation (roadmap V2 P6.10)', () => {
  it('charges 0.75 credit per minute, rounded up to the hundredth', () => {
    expect(creditsForDictation(60)).toBe(0.75);
    expect(creditsForDictation(20)).toBe(0.25);
  });

  it('charges a minimum for a very short dictation, nothing without audio', () => {
    expect(creditsForDictation(1)).toBe(0.02);
    expect(creditsForDictation(0)).toBe(0);
  });
});
