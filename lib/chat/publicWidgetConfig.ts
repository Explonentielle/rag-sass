import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { WIDGET_BRANDING_PLANS } from '@/lib/billing/plans';
import { toWidgetAppearance, type WidgetAppearance } from '@/lib/chat/widgetAppearance';
import { widgetTeaserText } from '@/lib/chat/widgetTeaser';

export interface PublicWidgetConfig {
  loadingMessages?: string[];
  allowUploads: boolean;
  allowDictation: boolean;
  showLoadingSteps: boolean;
  appearance?: WidgetAppearance;
  /** Bulle d'invitation à côté du bouton du widget (migration 0064), absente si désactivée. */
  teaser?: string;
}

/**
 * Réglages d'affichage d'un widget public, identiques partout où il s'affiche
 * (page /embed, widget de support de Corpus.ai). Textes d'affichage seulement :
 * l'accès au chat reste vérifié par /api/public-chat. Valeurs par défaut si le
 * corpus n'existe pas ou s'il est privé : rien de lui n'est montré hors de l'équipe.
 */
export async function loadPublicWidgetConfig(admin: SupabaseClient<Database>, chatbotId: string): Promise<PublicWidgetConfig> {
  const { data: chatbot } = await admin
    .from('chatbots')
    // Toutes les colonnes : la colonne de dictée des visiteurs peut ne pas encore exister en base.
    .select('*, organizations(plan)')
    .eq('id', chatbotId)
    .maybeSingle();
  if (!chatbot || chatbot.use_case !== 'site_widget') return { allowUploads: false, allowDictation: false, showLoadingSteps: false };

  // « Propulsé par Corpus.ai » reste affiché sauf si le palier en dispense (docs/roadmap.md item 60).
  const org = Array.isArray(chatbot.organizations) ? chatbot.organizations[0] : chatbot.organizations;
  return {
    loadingMessages: chatbot.loading_messages ?? undefined,
    allowUploads: chatbot.allow_visitor_uploads ?? false,
    allowDictation: 'allow_visitor_dictation' in chatbot && chatbot.allow_visitor_dictation === true,
    showLoadingSteps: chatbot.show_loading_steps ?? false,
    teaser: widgetTeaserText(chatbot.widget_teaser_enabled, chatbot.widget_teaser_text),
    appearance: toWidgetAppearance(chatbot, {
      logoUrl: getLogoPublicUrl(admin, chatbot.logo_path),
      showBranding: !org || WIDGET_BRANDING_PLANS.includes(org.plan),
    }),
  };
}
