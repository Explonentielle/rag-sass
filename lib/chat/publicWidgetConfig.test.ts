// Tests pour lib/chat/publicWidgetConfig.ts : mêmes réglages d'affichage pour tout widget public.

import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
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

// rpc : crédits du mois lus par checkQuota (org_usage_totals), 0 par défaut.
const client = (data: unknown, credits = 0) =>
  ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error: null }) }) }) }),
    rpc: async () => ({ data: [{ credits, transcription_seconds: 0 }], error: null }),
  }) as unknown as SupabaseClient<Database>;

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

  it('gives the color chosen in the Personnaliser tab, nothing while the column is missing or empty', async () => {
    expect((await loadPublicWidgetConfig(client({ ...row, widget_color: '#0f766e' }), 'c1')).color).toBe('#0f766e');
    expect((await loadPublicWidgetConfig(client({ ...row, widget_color: null }), 'c1')).color).toBeUndefined();
    expect((await loadPublicWidgetConfig(client(row), 'c1')).color).toBeUndefined();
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

  // Roadmap V2 P6.18 : quota du mois épuisé en mode block, le widget n'est plus affiché ; jamais le détail du quota.
  it('says the widget is unavailable only in block mode once the monthly quota is used up', async () => {
    const solo = (overage_mode: string) => ({ ...row, organization_id: 'org-1', organizations: { plan: 'solo', overage_mode } });
    const blocked = await loadPublicWidgetConfig(client(solo('block'), 400), 'c1');
    expect(blocked.unavailable).toBe(true);
    expect(JSON.stringify(blocked)).not.toMatch(/400|credit|quota/i);
    expect((await loadPublicWidgetConfig(client(solo('block'), 399), 'c1')).unavailable).toBeUndefined();
    expect((await loadPublicWidgetConfig(client(solo('auto_bill'), 10_000), 'c1')).unavailable).toBeUndefined();
    expect((await loadPublicWidgetConfig(client({ ...solo('block'), organizations: { plan: 'metier', overage_mode: 'block' } }, 1_000_000), 'c1')).unavailable).toBeUndefined();
  });

  it('keeps the widget shown when the usage cannot be read', async () => {
    const failing = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ...row, organization_id: 'org-1', organizations: { plan: 'solo', overage_mode: 'block' } }, error: null }) }) }) }),
      rpc: async () => ({ data: null, error: { message: 'timeout' } }),
    } as unknown as SupabaseClient<Database>;
    expect((await loadPublicWidgetConfig(failing, 'c1')).unavailable).toBeUndefined();
  });
});

describe('organization brand (migration 0079)', () => {
  const brand = { brand_name: 'Léa', brand_color: '#0f766e', brand_logo_path: 'org-o1/l.png' };
  const bare = { ...row, bot_name: null, logo_path: null, widget_color: null, organizations: { plan: 'pro', ...brand } };

  it('is used for every setting the corpus leaves empty', async () => {
    const config = await loadPublicWidgetConfig(client(bare), 'c1');
    expect(config.appearance).toMatchObject({ botName: 'Léa', logoUrl: 'https://cdn/org-o1/l.png' });
    expect(config.color).toBe('#0f766e');
  });

  it('never replaces what the corpus sets, setting by setting', async () => {
    const config = await loadPublicWidgetConfig(client({ ...bare, bot_name: 'Max', widget_color: '#111111' }), 'c1');
    expect(config.appearance).toMatchObject({ botName: 'Max', logoUrl: 'https://cdn/org-o1/l.png' });
    expect(config.color).toBe('#111111');
  });

  it('changes nothing while the columns do not exist, and never leaks organization data', async () => {
    const config = await loadPublicWidgetConfig(client({ ...bare, organizations: { plan: 'pro', stripe_customer_id: 'cus_1' } }), 'c1');
    expect(config.appearance).toMatchObject({ botName: null, logoUrl: null });
    expect(config.color).toBeUndefined();
    expect(JSON.stringify(config)).not.toContain('cus_1');
  });
});
