import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/rag/elasticsearch', () => ({ getDocumentChunks: vi.fn() }));
vi.mock('@/lib/ai/openai', () => ({ readDocumentForQuestion: vi.fn(), compareDocuments: vi.fn() }));

import {
  AGENT_MAX_DOCUMENTS_PER_READ,
  buildAgentPromptNote,
  buildMarkdownTable,
  calculate,
  calculateByGroup,
  filterByName,
  formatFieldsLine,
  formatReadingLine,
  resolveDocument,
  readingTotals,
  unreadNote,
  yearFromFilename,
  selectForReading,
  toTaskInputs,
  type AgentDocument,
} from '@/lib/agent/documentAgent';
import { enabledAgentTools, intentNeedsTool } from '@/lib/agent/agentTools';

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

describe('calculateByGroup', () => {
  it('computes per group, sorted, plus the overall result', () => {
    expect(
      calculateByGroup('somme', [
        { groupe: '2025', valeur: 1 },
        { groupe: '2024', valeur: 2 },
        { groupe: '2025', valeur: 3 },
        { groupe: '', valeur: 9 },
      ])
    ).toBe('Somme par groupe :\n2024 : 2\n2025 : 4\nEnsemble (3 valeurs) : 6');
  });

  it('refuses an unknown operation or unusable items', () => {
    expect(calculateByGroup('racine', [{ groupe: 'a', valeur: 1 }])).toContain('Opération inconnue');
    expect(calculateByGroup('somme', [{ groupe: 'a' }])).toContain('Aucune valeur exploitable');
  });
});

describe('formatFieldsLine', () => {
  it('lists the fields already extracted by the analyzer', () => {
    expect(formatFieldsLine({ ...docs[0], fields: [{ label: 'Salaire net', value: '2 100 €' }] })).toBe(
      '[1] 2024_06_de_bonnieres_alexandre.pdf : Salaire net : 2 100 €'
    );
    expect(formatFieldsLine(docs[0])).toContain('aucun champ relevé');
  });
});

describe('buildMarkdownTable', () => {
  it('builds a table and strips characters that would break it', () => {
    expect(buildMarkdownTable('Absences', ['Mois', 'Jours'], [['2026-08', '1'], ['2026-11', '2|3']], 'Total : 3')).toBe(
      '# Absences\n\n| Mois | Jours |\n| --- | --- |\n| 2026-08 | 1 |\n| 2026-11 | 2 3 |\n\nTotal : 3'
    );
  });

  it('refuses an empty table', () => {
    expect(buildMarkdownTable('Vide', [], [['a']], null)).toBeNull();
    expect(buildMarkdownTable('Vide', ['A'], [], null)).toBeNull();
  });
});

describe('toTaskInputs', () => {
  it('validates the proposed actions like a manual entry, with a reminder when dated', () => {
    const tasks = toTaskInputs(
      [
        { titre: 'Renouveler le contrat Acme', echeance: '2027-01-15', priorite: 'haute' },
        { titre: 'Relire le devis', echeance: 'bientôt' },
        { details: 'sans titre' },
      ],
      '9cc74169-8dd7-4104-8b36-ed952ac44bd0'
    );
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({ title: 'Renouveler le contrat Acme', dueDate: '2027-01-15', priority: 'high', remindBeforeMinutes: 0 });
    expect(tasks[1]).toMatchObject({ dueDate: null, remindBeforeMinutes: null });
  });
});

describe('agent tools selection', () => {
  it('offers no tool to a website chatbot and the analyzer fields only to an analyzer', () => {
    expect(enabledAgentTools('site', [], true).size).toBe(0);
    expect(enabledAgentTools('analyse', [], true).has('champs')).toBe(true);
    expect(enabledAgentTools('equipe', [], true).has('champs')).toBe(false);
  });

  it('drops disabled tools and document tools for a corpus without documents', () => {
    const tools = enabledAgentTools('equipe', ['dates'], false);
    expect(tools.has('dates')).toBe(false);
    expect(tools.has('lecture')).toBe(false);
    expect(tools.has('calculs')).toBe(true);
  });

  it('only describes the enabled tools to the model', () => {
    const note = buildAgentPromptNote(new Set(['calculs']))!;
    expect(note).toContain('calculer_par_groupe');
    expect(note).not.toContain('lire_dans_documents');
    expect(buildAgentPromptNote(new Set())).toBeNull();
  });
});

describe('three-state reading', () => {
  it('separates a value, a document that does not mention it, and an unreadable one', () => {
    expect(
      formatReadingLine(docs[0], { found: false, status: 'non_mentionnee', answer: '', number: null, excerpt: '' })
    ).toBe('[1] 2024_06_de_bonnieres_alexandre.pdf : information absente du document (lisible ; pour un décompte, probablement zéro)');
    expect(
      formatReadingLine(docs[0], { found: false, status: 'illisible', answer: '', number: null, excerpt: '' })
    ).toBe('[1] 2024_06_de_bonnieres_alexandre.pdf : illisible ou sans rapport');
  });
});

describe('resolveDocument', () => {
  const payslips: AgentDocument[] = [
    { ref: 1, id: 'a', filename: '2024_06_de_bonnieres_alexandre_2024_06_26T08_20_46.pdf', addedOn: '' },
    { ref: 2, id: 'b', filename: '2024_08_de_bonnieres_alexandre_2024_08_28T12_29_13.pdf', addedOn: '' },
    { ref: 3, id: 'c', filename: '2026_11_de_bonnieres_alexandre_2026_11_24T09_15_02.pdf', addedOn: '' },
  ];

  it('finds the document whose name starts with the given part', () => {
    expect(resolveDocument(payslips, '2024_06')).toEqual({ doc: payslips[0] });
    expect(resolveDocument(payslips, '2026-11')).toEqual({ doc: payslips[2] });
  });

  it('accepts a number, as a number or as text', () => {
    expect(resolveDocument(payslips, 2)).toEqual({ doc: payslips[1] });
    expect(resolveDocument(payslips, '3')).toEqual({ doc: payslips[2] });
  });

  it('asks to be more precise when several documents match, and refuses an unknown one', () => {
    const many = resolveDocument(payslips, 'bonnieres');
    expect('error' in many && many.error).toContain('3 documents correspondent');
    expect('error' in resolveDocument(payslips, '2023_01')).toBe(true);
    expect('error' in resolveDocument(payslips, 9)).toBe(true);
  });
});

describe('totals computed by the code (item 87)', () => {
  const slips: AgentDocument[] = [
    { ref: 1, id: 'a', filename: '2024_11_de_bonnieres.pdf', addedOn: '' },
    { ref: 2, id: 'b', filename: '2026_04_de_bonnieres.pdf', addedOn: '' },
    { ref: 3, id: 'c', filename: '2026_07_de_bonnieres.pdf', addedOn: '' },
    { ref: 4, id: 'd', filename: '2026_08_de_bonnieres.pdf', addedOn: '' },
    { ref: 5, id: 'e', filename: 'CV VF.pdf', addedOn: '' },
  ];
  const found = (n: number) => ({ found: true, status: 'trouvee' as const, answer: `${n} jours`, number: n, excerpt: '' });
  const none = { found: false, status: 'non_mentionnee' as const, answer: '', number: null, excerpt: '' };

  it('reads the year at the start of a file name', () => {
    expect(yearFromFilename('2026_04_de_bonnieres_2026_04_27T07.pdf')).toBe('2026');
    expect(yearFromFilename('2025-11 facture.pdf')).toBe('2025');
    expect(yearFromFilename('CV VF.pdf')).toBeNull();
    expect(yearFromFilename('20261_x.pdf')).toBeNull();
  });

  it('gives the sum and the sum per year, so the model does not add up by itself', () => {
    const text = readingTotals(slips.slice(0, 4), [found(1), found(4), found(4), none]);
    expect(text).toContain('Somme des valeurs trouvées : 9 (3 documents).');
    expect(text).toContain('2024 : 1 ; 2026 : 8');
  });

  it('says nothing below two values', () => {
    expect(readingTotals(slips.slice(0, 2), [found(1), none])).toBeNull();
  });

  it('names the few documents left out of the reading', () => {
    expect(unreadNote(slips, slips.slice(0, 4), 4)).toBe(
      'Non concernés par cette lecture (autres documents du corpus) : CV VF.pdf.'
    );
    expect(unreadNote(slips, slips, 5)).toBeNull();
  });
});

describe('intentNeedsTool', () => {
  it('forces a tool only when the request needs an enabled one', () => {
    const all = enabledAgentTools('equipe', [], true);
    expect(intentNeedsTool('serie', all)).toBe(true);
    expect(intentNeedsTool('comparaison', all)).toBe(true);
    expect(intentNeedsTool('aucun', all)).toBe(false);
    expect(intentNeedsTool('comparaison', enabledAgentTools('equipe', ['comparaison'], true))).toBe(false);
  });
});
