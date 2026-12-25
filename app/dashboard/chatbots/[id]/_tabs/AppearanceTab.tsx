import { createClient } from '@/lib/supabase/server';
import WidgetAppearanceForm from '@/components/WidgetAppearanceForm';
import WidgetColorForm from '@/components/WidgetColorForm';
import WidgetTeaserForm from '@/components/WidgetTeaserForm';
import LoadingMessagesForm from '@/components/LoadingMessagesForm';
import { WidgetPreview, WidgetPreviewProvider } from '@/components/WidgetPreview';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { inheritedBrand, loadOrgBrand } from '@/lib/chat/orgBrand';
import { WIDGET_BRANDING_PLANS } from '@/lib/billing/plans';
import { TabSection, type TabProps } from './shared';

// Onglet Personnaliser (roadmap V2 P6.22) : tout ce que voit le visiteur, avec l'aperçu du widget à côté.
export default async function AppearanceTab({ chatbot, plan }: TabProps) {
  const supabase = await createClient();
  const logoUrl = getLogoPublicUrl(supabase, chatbot.logo_path);
  const brandingShown = !plan || WIDGET_BRANDING_PLANS.includes(plan);
  const color = 'widget_color' in chatbot ? chatbot.widget_color : null;
  const inherited = inheritedBrand(supabase, await loadOrgBrand(supabase, chatbot.organization_id));

  return (
    <WidgetPreviewProvider
      inherited={inherited}
      initial={{
        botName: chatbot.bot_name ?? '',
        welcomeMessage: chatbot.welcome_message ?? '',
        suggestedQuestions: chatbot.suggested_questions ?? [],
        logoUrl,
        color,
        teaserEnabled: chatbot.widget_teaser_enabled !== false,
        teaserText: chatbot.widget_teaser_text ?? '',
      }}
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-10">
          <TabSection title="Nom, logo et accueil" description="Ce que voit le visiteur en ouvrant le chat.">
            <WidgetAppearanceForm
              chatbotId={chatbot.id}
              initialBotName={chatbot.bot_name}
              initialWelcomeMessage={chatbot.welcome_message}
              initialSuggestedQuestions={chatbot.suggested_questions}
              initialLogoUrl={logoUrl}
              brandingShown={brandingShown}
              inherited={inherited}
            />
          </TabSection>

          <TabSection title="Couleur" description="La couleur de votre marque dans le widget.">
            <WidgetColorForm chatbotId={chatbot.id} initialColor={color} inheritedColor={inherited.color} />
          </TabSection>

          <TabSection title="Invitation à écrire" description="Une petite bulle à côté du bouton, pour inviter vos visiteurs à poser leur question.">
            <WidgetTeaserForm
              chatbotId={chatbot.id}
              initialEnabled={chatbot.widget_teaser_enabled !== false}
              initialText={chatbot.widget_teaser_text ?? null}
            />
          </TabSection>

          <TabSection title="Pendant la réponse" description="Ce que voit le visiteur le temps que la réponse arrive.">
            <LoadingMessagesForm
              chatbotId={chatbot.id}
              initialValue={chatbot.loading_messages}
              initialShowSteps={chatbot.show_loading_steps}
            />
          </TabSection>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <WidgetPreview
            chatbotId={chatbot.id}
            showBranding={brandingShown}
            loadingMessages={chatbot.loading_messages ?? undefined}
            showLoadingSteps={chatbot.show_loading_steps}
          />
        </div>
      </div>
    </WidgetPreviewProvider>
  );
}
