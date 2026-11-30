import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/elasticsearch', () => ({ getDocumentChunks: vi.fn() }));
vi.mock('@/lib/openai', () => ({ readDocumentForQuestion: vi.fn() }));

import {
  AGENT_MAX_DOCUMENTS_PER_READ,
  calculate,
  filterByName,
  formatReadingLine,
  selectForReading,
  type AgentDocument,
} from '@/lib/documentAgent';

const docs: AgentDocument[] = [
  { ref: 1, id: 'a', filename: '2024_06_de_bonnieres_alexandre.pdf', addedOn: '2026-11-30' },
  { ref: 2, id: 'b', filename: '2025_03_de_bonnieres_alexandre.pdf', addedOn: '2026-11-30' },
  { ref: 3, id: 'c', filename: 'CV VF.pdf', addedOn: '2026-11-30' },
];

describe('filterByName', () => {
  it('matches every word, ignoring case, accents and underscores', () => {
    expect(filterByName(docs, 'Bonnières 2025').map((d) => d.ref)).toEqual([2]);
    expect(filterByName(docs, 'cv').map((d) => d.ref)).toEqual([3]);
  });

  it('keeps every document without a filter', () => {
    expect(filterByName(docs, undefined)).toHaveLength(3);
    expect(filterByName(docs, '  ')).toHaveLength(3);
  });
});

describe('selectForReading', () => {
  it('reads the given numbers and ignores unknown ones', () => {
    expect(selectForReading(docs, [2, 9], undefined).selected.map((d) => d.ref)).toEqual([2]);
  });

  it('falls back to the name filter when no number is given', () => {
    expect(selectForReading(docs, [], 'bonnieres').selected.map((d) => d.ref)).toEqual([1, 2]);
  });

  it('caps a single read and reports how many were asked for', () => {
    const many = Array.from({ length: 70 }, (_, i) => ({ ref: i + 1, id: String(i), filename: `f${i}.pdf`, addedOn: '' }));
    const { selected, requested } = selectForReading(many, undefined, undefined);
    expect(selected).toHaveLength(AGENT_MAX_DOCUMENTS_PER_READ);
    expect(requested).toBe(70);
  });
});

describe('calculate', () => {
  it('computes exactly, whatever the model would have guessed', () => {
    expect(calculate('somme', [1, 0, 2, 0.5])).toBe('Somme de 4 valeurs : 3.5');
    expect(calculate('moyenne', [1, 2])).toBe('Moyenne de 2 valeurs : 1.5');
    expect(calculate('maximum', [3, 7, 1])).toBe('Maximum sur 3 valeurs : 7');
    expect(calculate('nombre', [3, 7, 1])).toBe('Nombre de valeurs : 3');
  });

  it('ignores anything that is not a number', () => {
    expect(calculate('somme', [1, 'deux', null, 2])).toBe('Somme de 2 valeurs : 3');
    expect(calculate('somme', [])).toBe('Aucune valeur numérique à calculer.');
    expect(calculate('racine', [4])).toContain('Opération inconnue');
  });
});

describe('formatReadingLine', () => {
  it('gives the value and the supporting excerpt', () => {
    expect(
      formatReadingLine(docs[1], { found: true, answer: '2 jours', number: 2, excerpt: 'Absence maladie 2 j' })
    ).toBe('[2] 2025_03_de_bonnieres_alexandre.pdf : 2 jours (valeur : 2) — « Absence maladie 2 j »');
  });

  it('says when the information is absent or the reading failed', () => {
    expect(formatReadingLine(docs[0], { found: false, answer: '', number: null, excerpt: '' })).toContain(
      'information absente'
    );
    expect(formatReadingLine(docs[0], null)).toContain('lecture impossible');
  });
});
