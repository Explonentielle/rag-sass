// Tests pour lib/chat/publicWidgetConfig.ts : mêmes réglages d'affichage pour tout widget public.

import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

vi.mock('@/lib/chat/chatbotLogo', () => ({ getLogoPublicUrl: (_admin: unknown, path: string | null) => (path ? `https://cdn/${path}` : null) }));

const { loadPublicWidgetConfig } = await import('./publicWidgetConfig');

const row = {
  use_case: 'site_widget',
  loading_messages: null,
  allow_visitor_uploads: true,
  show_loading_steps: false,
  bot_name: 'Assistant Corpus.ai',
  welcome_message: 'Bonjour !',
  suggested_questions: ['Quelle offre choisir ?'],
  logo_path: 'org/logo.png',
  organizations: { plan: 'pro' },
};

const client = (data: unknown) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error: null }) }) }) }) }) as unknown as SupabaseClient<Database>;

describe('loadPublicWidgetConfig', () => {
  it('gives the name, logo, welcome message and suggestions of the corpus', async () => {
    const config = await loadPublicWidgetConfig(client(row), 'c1');
    expect(config.appearance).toEqual({
      botName: 'Assistant Corpus.ai',
      logoUrl: 'https://cdn/org/logo.png',
      welcomeMessage: 'Bonjour !',
      suggestedQuestions: ['Quelle offre choisir ?'],
      showBranding: false,
    });
    expect(config.allowUploads).toBe(true);
  });

  it('keeps dictation off while the column does not exist, on when it is turned on', async () => {
    expect((await loadPublicWidgetConfig(client(row), 'c1')).allowDictation).toBe(false);
    expect((await loadPublicWidgetConfig(client({ ...row, allow_visitor_dictation: true }), 'c1')).allowDictation).toBe(true);
  });

  // Migration 0064 : bulle d'invitation activée par défaut, texte du propriétaire sinon le texte par défaut.
  it('gives the invitation bubble text unless the owner turned it off', async () => {
    expect((await loadPublicWidgetConfig(client({ ...row, widget_teaser_enabled: true, widget_teaser_text: null }), 'c1')).teaser).toBe('Une question ? Je vous réponds tout de suite.');
    expect((await loadPublicWidgetConfig(client({ ...row, widget_teaser_enabled: true, widget_teaser_text: 'Un projet ?' }), 'c1')).teaser).toBe('Un projet ?');
    expect((await loadPublicWidgetConfig(client({ ...row, widget_teaser_enabled: false, widget_teaser_text: 'Un projet ?' }), 'c1')).teaser).toBeUndefined();
  });

  it('falls back to a plain widget for an unknown corpus', async () => {
    expect(await loadPublicWidgetConfig(client(null), 'cx')).toEqual({ allowUploads: false, allowDictation: false, showLoadingSteps: false });
  });

  it('shows nothing of a private corpus, not even its name or welcome message', async () => {
    expect(await loadPublicWidgetConfig(client({ ...row, use_case: 'second_cerveau' }), 'c1')).toEqual({
      allowUploads: false,
      allowDictation: false,
      showLoadingSteps: false,
    });
  });
});
