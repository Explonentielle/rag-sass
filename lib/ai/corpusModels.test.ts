import { describe, it, expect } from 'vitest';
import { corpusKind, corpusTabs, resolveCorpusTab } from '@/lib/ai/corpusModels';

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
    expect(resolveCorpusTab('equipe', 'widget', true)).toBe('utiliser');
    expect(resolveCorpusTab('site', 'inconnu', true)).toBe('utiliser');
  });

  it('sends a link to a merged or renamed tab to the one that replaced it', () => {
    expect(resolveCorpusTab('equipe', 'conversations', true)).toBe('historique');
    expect(resolveCorpusTab('equipe', 'statistiques', true)).toBe('historique');
    expect(resolveCorpusTab('analyse', 'comportement', true)).toBe('champs');
    expect(resolveCorpusTab('site', 'conversations', true)).toBe('conversations');
    expect(resolveCorpusTab('site', 'constructor', true)).toBe('utiliser');
  });

  it('opens on the knowledge tab while a corpus has no document', () => {
    expect(resolveCorpusTab('site', undefined, false)).toBe('connaissances');
    expect(resolveCorpusTab('analyse', undefined, false)).toBe('utiliser');
  });
});
