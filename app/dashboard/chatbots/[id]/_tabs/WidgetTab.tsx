import { createClient } from '@/lib/supabase/server';
import EmbedSettingsForm from '@/components/EmbedSettingsForm';
import WidgetAppearanceForm from '@/components/WidgetAppearanceForm';
import VisitorUploadsToggle from '@/components/VisitorUploadsToggle';
import FileAnalysisToggle from '@/components/FileAnalysisToggle';
import VisitorDictationToggle from '@/components/VisitorDictationToggle';
import LoadingMessagesForm from '@/components/LoadingMessagesForm';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { VISITOR_FILE_ANALYSIS_ALLOWED_PLANS, WIDGET_BRANDING_PLANS } from '@/lib/billing/plans';
import { TabSection, type TabProps } from './shared';

export default async function WidgetTab({ chatbot, plan }: TabProps) {
  const supabase = await createClient();

  return (
    <div className="space-y-10">
      <TabSection
        title="Publication"
        description="Rendez le widget accessible et choisissez les sites autorisés à l'afficher. Le code d'intégration est à coller une fois dans votre site."
      >
        <EmbedSettingsForm
          chatbotId={chatbot.id}
          initialIsPublic={chatbot.is_public}
          initialAllowedOrigins={chatbot.allowed_origins}
        />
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
