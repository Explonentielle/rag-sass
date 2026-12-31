import { describe, it, expect } from 'vitest';
import { CORPUS_MODELS, corpusKind, corpusTabs, corpusTypeOf, knowledgeSections, parseCapabilities, parseSections, resolveCorpusTab } from '@/lib/ai/corpusModels';
import { getPromptTemplate } from '@/lib/ai/prompts';

describe('corpusKind', () => {
  it('maps each use case to its kind', () => {
    expect(corpusKind('site_widget')).toBe('site');
    expect(corpusKind('second_cerveau')).toBe('equipe');
    expect(corpusKind('paperwork_digitizer')).toBe('analyse');
  });
});

describe('corpusTabs', () => {
  it('shows the widget and leads tabs only for a website chatbot', () => {
    const ids = (kind: Parameters<typeof corpusTabs>[0]) => corpusTabs(kind).map((t) => t.id);
    expect(ids('site')).toContain('widget');
    expect(ids('site')).toContain('leads');
    expect(ids('equipe')).not.toContain('widget');
    expect(ids('analyse')).not.toContain('leads');
  });

  it('offers the capabilities tab to every kind', () => {
    for (const kind of ['site', 'equipe', 'analyse'] as const) {
      expect(corpusTabs(kind).map((t) => t.id)).toContain('capacites');
    }
  });

  it('always ends with the settings tab', () => {
    for (const kind of ['site', 'equipe', 'analyse'] as const) {
      expect(corpusTabs(kind).at(-1)?.id).toBe('reglages');
    }
  });
});

describe('resolveCorpusTab', () => {
  it('keeps a requested tab that exists for this kind', () => {
    expect(resolveCorpusTab('site', 'widget', true)).toBe('widget');
  });

  it('ignores a tab that does not exist for this kind', () => {
    expect(resolveCorpusTab('equipe', 'widget', true)).toBe('apercu');
    expect(resolveCorpusTab('site', 'inconnu', true)).toBe('apercu');
  });

  it('sends a link to a merged or renamed tab to the one that replaced it', () => {
    expect(resolveCorpusTab('equipe', 'conversations', true)).toBe('historique');
    expect(resolveCorpusTab('equipe', 'statistiques', true)).toBe('historique');
    expect(resolveCorpusTab('analyse', 'comportement', true)).toBe('champs');
    expect(resolveCorpusTab('site', 'conversations', true)).toBe('conversations');
    expect(resolveCorpusTab('site', 'constructor', true)).toBe('apercu');
  });

  it('opens on the overview, except for a document analysis', () => {
    expect(resolveCorpusTab('site', undefined, true)).toBe('apercu');
    expect(resolveCorpusTab('equipe', undefined, true)).toBe('apercu');
    expect(resolveCorpusTab('analyse', undefined, true)).toBe('utiliser');
  });

  it('opens on the knowledge tab while a corpus has no document', () => {
    expect(resolveCorpusTab('site', undefined, false)).toBe('connaissances');
    expect(resolveCorpusTab('analyse', undefined, false)).toBe('utiliser');
  });
});

describe('corpus types (roadmap V2 P6.1)', () => {
  it('offers four types at creation, with a public widget for the catalogue and the site', () => {
    expect(CORPUS_MODELS.map((m) => m.id)).toEqual(['catalogue', 'site', 'equipe', 'analyse']);
    expect(CORPUS_MODELS.find((m) => m.id === 'catalogue')?.useCase).toBe('site_widget');
  });

  it('reads the stored type, or deduces it before the migration', () => {
    expect(corpusTypeOf({ use_case: 'second_cerveau', corpus_type: 'catalogue' })).toBe('catalogue');
    expect(corpusTypeOf({ use_case: 'site_widget' })).toBe('site');
    expect(corpusTypeOf({ use_case: 'second_cerveau', corpus_type: null })).toBe('equipe');
    expect(corpusTypeOf({ use_case: 'site_widget', catalog_fields: [] })).toBe('catalogue');
    expect(corpusTypeOf({ use_case: 'paperwork_digitizer', catalog_fields: [] })).toBe('analyse');
  });

  it('shows only what serves the type, voice recordings for internal documents only', () => {
    expect(knowledgeSections('catalogue')).toEqual(['catalogue', 'pages', 'documents']);
    expect(knowledgeSections('site')).not.toContain('vocal');
    expect(knowledgeSections('equipe')).toContain('vocal');
    expect(knowledgeSections('catalogue', ['vocal'])).toContain('vocal');
  });

  it('starts each catalogue variant from a behavior template that exists', () => {
    for (const v of CORPUS_MODELS.find((m) => m.id === 'catalogue')!.variants!) {
      expect(getPromptTemplate(v.templateId)?.models).toContain('catalogue');
    }
  });
});

describe('sections and capabilities chosen at creation (roadmap V2 P6.3)', () => {
  it('replaces the sections of the type by the chosen ones, keeping only known sections', () => {
    expect(knowledgeSections('equipe', ['documents', 'catalogue'])).toEqual(['catalogue', 'documents']);
    expect(knowledgeSections('equipe', null)).toEqual(knowledgeSections('equipe'));
    expect(parseSections(['vocal', 'inconnue', 'vocal', 'pages'])).toEqual(['pages', 'vocal']);
    expect(parseSections('pages')).toBeNull();
  });

  it('keeps only known capabilities', () => {
    expect(parseCapabilities(['prospects', 'pirater', 'taches'])).toEqual(['taches', 'prospects']);
    expect(parseCapabilities(undefined)).toEqual([]);
  });
});
