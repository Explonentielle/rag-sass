import { createClient } from '@/lib/supabase/server';
import SystemPromptEditor from '@/components/SystemPromptEditor';
import EmailToolToggle from '@/components/EmailToolToggle';
import LoadingMessagesForm from '@/components/LoadingMessagesForm';
import { logQueryError } from '@/lib/supabaseResult';
import { corpusKind } from '@/lib/corpusModels';
import { TabSection, type TabProps } from './shared';

export default async function BehaviorTab({ chatbot }: TabProps) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('custom_templates')
    .select('id, label, template')
    .eq('organization_id', chatbot.organization_id)
    .order('created_at', { ascending: false });
  const customTemplates =
    logQueryError('corpus_behavior.templates_failed', { organizationId: chatbot.organization_id }, data, error) ?? [];
  const isAnalyzer = corpusKind(chatbot.use_case) === 'analyse';

  return (
    <div className="space-y-10">
      <TabSection
        title="Consignes"
        description="Le ton, le rôle et les règles que suivent toutes les réponses. Partez d'un template puis adaptez le texte à votre activité."
      >
        <SystemPromptEditor
          chatbotId={chatbot.id}
          organizationId={chatbot.organization_id}
          initialValue={chatbot.system_prompt_template}
          initialUseDocuments={chatbot.use_documents}
          customTemplates={customTemplates}
        />
      </TabSection>

      {!isAnalyzer && (
        <>
          <TabSection
            title="Envoi d'emails"
            description="Autorise le corpus à vous transmettre une demande par email quand un interlocuteur souhaite être recontacté. L'adresse sert aussi aux notifications de leads et de fichiers reçus."
          >
            <EmailToolToggle
              chatbotId={chatbot.id}
              initialValue={chatbot.allow_email_tool}
              initialEmail={chatbot.notification_email}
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
