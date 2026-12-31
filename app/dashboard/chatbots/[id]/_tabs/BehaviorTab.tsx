import { createClient } from '@/lib/supabase/server';
import SystemPromptEditor from '@/components/SystemPromptEditor';
import AnswerStepsForm from '@/components/AnswerStepsForm';
import { DEFAULT_ANSWER_STEPS, parseAnswerSteps } from '@/lib/chat/answerSteps';
import EmailToolToggle from '@/components/EmailToolToggle';
import LoadingMessagesForm from '@/components/LoadingMessagesForm';
import WidgetAppearanceForm from '@/components/WidgetAppearanceForm';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { inheritedBrand, loadOrgBrand } from '@/lib/chat/orgBrand';
import { logQueryError } from '@/lib/supabaseResult';
import { corpusKind } from '@/lib/ai/corpusModels';
import { TabSection, type TabProps } from './shared';

// Consignes pour tous les types. Un assistant privé règle ici aussi ses
// emails, son apparence et l'attente de réponse ; un chatbot de site les a
// dans Leads (emails) et Widget (apparence, attente), là où ils servent.
export default async function BehaviorTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('custom_templates')
    .select('id, label, template')
    .eq('organization_id', chatbot.organization_id)
    .order('created_at', { ascending: false });
  const customTemplates =
    logQueryError('corpus_behavior.templates_failed', { organizationId: chatbot.organization_id }, data, error) ?? [];
  const isAssistant = corpusKind(chatbot.use_case) === 'equipe';
  const inherited = isAssistant ? inheritedBrand(supabase, await loadOrgBrand(supabase, chatbot.organization_id)) : undefined;

  return (
    <div className="space-y-10">
      <TabSection
        title="Consignes"
        description="Le ton, le rôle et les règles que suivent toutes les réponses."
        help="Écrivez comme pour un nouveau vendeur : qui il est, ce qu’il doit dire, ce qu’il doit éviter. Exemple : « Tu conseilles les clients de notre magasin de vélos. Tu vouvoies. Tu ne promets jamais un délai de livraison. »"
      >
        <SystemPromptEditor
          chatbotId={chatbot.id}
          organizationId={chatbot.organization_id}
          initialValue={chatbot.system_prompt_template}
          initialUseDocuments={chatbot.use_documents}
          customTemplates={customTemplates}
        />
      </TabSection>

      <TabSection
        title="Étapes de réponse"
        description="Ce que l’IA fait entre la question et la réponse. Moins d’étapes : une réponse plus rapide, mais moins vérifiée."
      >
        <AnswerStepsForm
          chatbotId={chatbot.id}
          initialSteps={parseAnswerSteps(chatbot.answer_steps) ?? DEFAULT_ANSWER_STEPS}
          testLabel={isAssistant ? 'Poser une question' : 'Voir la durée de chaque étape dans Tester'}
        />
      </TabSection>

      {isAssistant && (
        <>
          <TabSection
            title="Envoi d'emails"
            description="Autorise ce corpus à vous transmettre par email une demande de rappel ou un message important."
          >
            <EmailToolToggle
              chatbotId={chatbot.id}
              initialValue={chatbot.allow_email_tool}
              initialEmail={chatbot.notification_email}
            />
          </TabSection>

          <TabSection
            title="Apparence"
            description="Nom, logo, message d'accueil et questions proposées à l'ouverture du chat."
          >
            <WidgetAppearanceForm
              audience="team"
              chatbotId={chatbot.id}
              initialBotName={chatbot.bot_name}
              initialWelcomeMessage={chatbot.welcome_message}
              initialSuggestedQuestions={chatbot.suggested_questions}
              initialLogoUrl={getLogoPublicUrl(supabase, chatbot.logo_path)}
              brandingShown={false}
              inherited={inherited}
            />
          </TabSection>

          <TabSection title="Pendant la réponse" description="Ce qui s'affiche le temps que la réponse arrive.">
            <LoadingMessagesForm
              chatbotId={chatbot.id}
              initialValue={chatbot.loading_messages}
              initialShowSteps={chatbot.show_loading_steps}
            />
          </TabSection>
        </>
      )}
    </div>
  );
}
