import { describe, it, expect } from 'vitest';
import { planVisibilityChange, visibilityOf } from '@/lib/chat/corpusVisibility';

describe('visibilityOf', () => {
  it('treats only a website chatbot as public', () => {
    expect(visibilityOf('site_widget')).toBe('public');
    expect(visibilityOf('second_cerveau')).toBe('private');
    expect(visibilityOf('paperwork_digitizer')).toBe('private');
  });
});

describe('planVisibilityChange', () => {
  it('does nothing when the visibility does not change', () => {
    expect(planVisibilityChange({ useCase: 'site_widget', audioDocuments: 0 }, 'public')).toEqual({
      ok: true,
      update: null,
    });
  });

  it('always allows going private, and unpublishes the widget', () => {
    expect(planVisibilityChange({ useCase: 'site_widget', audioDocuments: 0 }, 'private')).toEqual({
      ok: true,
      update: { use_case: 'second_cerveau', is_public: false },
    });
  });

  it('switches a team corpus to public mode without publishing the widget yet', () => {
    expect(planVisibilityChange({ useCase: 'second_cerveau', audioDocuments: 0 }, 'public')).toEqual({
      ok: true,
      update: { use_case: 'site_widget', is_public: false },
    });
  });

  it('keeps a document analyzer private', () => {
    expect(planVisibilityChange({ useCase: 'paperwork_digitizer', audioDocuments: 0 }, 'public').ok).toBe(false);
  });

  it('refuses to expose meeting recordings', () => {
    const result = planVisibilityChange({ useCase: 'second_cerveau', audioDocuments: 2 }, 'public');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('2 enregistrements');
  });
});
