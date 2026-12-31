import EmailToolToggle from '@/components/EmailToolToggle';
import LeadQualificationToggle from '@/components/LeadQualificationToggle';
import LeadWebhookForm from '@/components/LeadWebhookForm';
import { resolveWebhookTarget } from '@/lib/agent/leadWebhook';
import { LEAD_WEBHOOK_ALLOWED_PLANS } from '@/lib/billing/plans';
import { TabSection, type TabProps } from './shared';

export default function LeadsTab({ chatbot, plan }: TabProps) {
  return (
    <div className="space-y-10">
      <TabSection
        title="Notifications par email"
        description="Où vous recevez les demandes de rappel, les prospects repérés et les fichiers envoyés par vos visiteurs."
      >
        <EmailToolToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.allow_email_tool}
          initialEmail={chatbot.notification_email}
        />
      </TabSection>

      <TabSection
        title="Visiteurs intéressés"
        description="Pour savoir qui rappeler en premier."
      >
        <LeadQualificationToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.allow_lead_qualification}
          initialCriteria={chatbot.lead_qualification_criteria}
          initialMeetingLink={chatbot.meeting_link}
          notificationEmailSet={!!chatbot.notification_email}
        />
      </TabSection>

      <TabSection
        title="Envoi vers vos outils"
        description="Pour retrouver vos prospects dans vos outils habituels."
      >
        <LeadWebhookForm
          chatbotId={chatbot.id}
          initialUrl={chatbot.lead_webhook_url}
          initialSecret={resolveWebhookTarget(chatbot.lead_webhook_url, chatbot.lead_webhook_secret)?.secret ?? null}
          allowed={!!plan && LEAD_WEBHOOK_ALLOWED_PLANS.includes(plan)}
        />
      </TabSection>
    </div>
  );
}
