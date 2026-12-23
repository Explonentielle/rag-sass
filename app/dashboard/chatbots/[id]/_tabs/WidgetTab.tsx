import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import EmbedCode, { SearchBarEmbedCode } from '@/components/EmbedCode';
import EmbedSettingsForm from '@/components/EmbedSettingsForm';
import WidgetAppearanceForm from '@/components/WidgetAppearanceForm';
import VisitorUploadsToggle from '@/components/VisitorUploadsToggle';
import FileAnalysisToggle from '@/components/FileAnalysisToggle';
import VisitorDictationToggle from '@/components/VisitorDictationToggle';
import ProductCardsToggle from '@/components/ProductCardsToggle';
import WidgetTeaserForm from '@/components/WidgetTeaserForm';
import LoadingMessagesForm from '@/components/LoadingMessagesForm';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { PRODUCT_CARDS_ALLOWED_PLANS, VISITOR_FILE_ANALYSIS_ALLOWED_PLANS, WIDGET_BRANDING_PLANS } from '@/lib/billing/plans';
import { TabSection, type TabProps } from './shared';

export default async function WidgetTab({ chatbot, plan }: TabProps) {
  const supabase = await createClient();
  // Même adresse que les exemples de l'aide (app/dashboard/docs/page.tsx).
  const origin = process.env.APP_URL?.replace(/\/$/, '') ?? `https://${(await headers()).get('host') ?? 'votre-domaine.com'}`;

  return (
    <div className="space-y-10">
      <TabSection
        title="Publication"
        description="Rendez le widget accessible et choisissez les sites autorisés à l'afficher."
      >
        <EmbedSettingsForm
          chatbotId={chatbot.id}
          initialIsPublic={chatbot.is_public}
          initialAllowedOrigins={chatbot.allowed_origins}
        />
      </TabSection>

      <TabSection title="Code d'intégration" description="Le widget s'affiche sur votre site une fois publié, sur les sites autorisés ci-dessus.">
        <EmbedCode origin={origin} chatbotId={chatbot.id} />
      </TabSection>

      <TabSection
        title="Barre de recherche"
        description="À la place du moteur de recherche de votre site : le visiteur écrit sa demande dans un champ posé dans la page, et la réponse s'affiche juste en dessous avec les fiches produit. Il peut ensuite affiner sa recherche."
      >
        <SearchBarEmbedCode origin={origin} chatbotId={chatbot.id} />
      </TabSection>

      <TabSection title="Apparence" description="Nom, logo, message d'accueil et questions proposées aux visiteurs.">
        <WidgetAppearanceForm
          chatbotId={chatbot.id}
          initialBotName={chatbot.bot_name}
          initialWelcomeMessage={chatbot.welcome_message}
          initialSuggestedQuestions={chatbot.suggested_questions}
          initialLogoUrl={getLogoPublicUrl(supabase, chatbot.logo_path)}
          brandingShown={!plan || WIDGET_BRANDING_PLANS.includes(plan)}
        />
      </TabSection>

      <TabSection title="Invitation à écrire" description="Une petite bulle à côté du bouton du widget, pour inviter vos visiteurs à poser leur question.">
        <WidgetTeaserForm
          chatbotId={chatbot.id}
          initialEnabled={chatbot.widget_teaser_enabled !== false}
          initialText={chatbot.widget_teaser_text ?? null}
        />
      </TabSection>

      <TabSection title="Fiches produit" description="Les produits cités par une réponse, en cartes avec image et lien.">
        <ProductCardsToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.show_product_cards !== false}
          allowed={!!plan && PRODUCT_CARDS_ALLOWED_PLANS.includes(plan)}
        />
      </TabSection>

      <TabSection title="Pendant la réponse" description="Ce que voit le visiteur le temps que la réponse arrive.">
        <LoadingMessagesForm
          chatbotId={chatbot.id}
          initialValue={chatbot.loading_messages}
          initialShowSteps={chatbot.show_loading_steps}
        />
      </TabSection>

      <TabSection title="Fichiers des visiteurs" description="Permet aux visiteurs de joindre un document à leur message.">
        <div className="space-y-3">
          <VisitorUploadsToggle
            chatbotId={chatbot.id}
            initialValue={chatbot.allow_visitor_uploads}
            emailNotificationsReady={chatbot.allow_email_tool && !!chatbot.notification_email}
          />
          <FileAnalysisToggle
            chatbotId={chatbot.id}
            initialValue={chatbot.analyze_visitor_files}
            uploadsEnabled={chatbot.allow_visitor_uploads}
            allowed={!!plan && VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(plan)}
          />
        </div>
      </TabSection>

      <TabSection title="Dictée vocale" description="Permet aux visiteurs de dicter leur question au lieu de la taper.">
        <VisitorDictationToggle chatbotId={chatbot.id} initialValue={chatbot.allow_visitor_dictation} />
      </TabSection>
    </div>
  );
}
