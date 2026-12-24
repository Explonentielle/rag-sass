import { getSessionUser } from '@/lib/org';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { Card } from '@/components/ui/Card';
import TaskCaptureSettings from '@/components/TaskCaptureSettings';
import GeneratedDocSettings from '@/components/GeneratedDocSettings';
import CalendarSettings from '@/components/CalendarSettings';
import AgentToolsSettings from '@/components/AgentToolsSettings';
import VisitorUploadsToggle from '@/components/VisitorUploadsToggle';
import FileAnalysisToggle from '@/components/FileAnalysisToggle';
import VisitorDictationToggle from '@/components/VisitorDictationToggle';
import ProductCardsToggle from '@/components/ProductCardsToggle';
import { agentToolsForKind } from '@/lib/agent/agentTools';
import { listConnections } from '@/lib/connectors/connections';
import { PLAN_LABELS, PRODUCT_CARDS_ALLOWED_PLANS, SLOT_SUGGESTION_ALLOWED_PLANS, VISITOR_FILE_ANALYSIS_ALLOWED_PLANS } from '@/lib/billing/plans';
import type { CalendarProvider } from '@/types/database';
import { listCapabilities, type CapabilityStatus } from '@/lib/chat/corpusCapabilities';
import { corpusKind, corpusTabs } from '@/lib/ai/corpusModels';
import { InfoTip } from '@/components/ui/InfoTip';
import { TabSection, type TabProps } from './shared';

const STATUS: Record<CapabilityStatus, { label: string; className: string }> = {
  active: { label: 'Activée', className: 'border-success-200 bg-success-50 text-success-700' },
  inactive: { label: 'Désactivée', className: 'border-slate-200 bg-white text-slate-500' },
  locked: { label: 'Palier supérieur', className: 'border-brass-200 bg-brass-50 text-brass-700' },
};

// Bulles « i » des capacités dont le nom ne suffit pas (roadmap V2 P6.23).
const HELP: Record<string, React.ReactNode> = {
  agent_tools:
    'Ce que l’assistant sait faire en plus de chercher : relire tous vos documents pour un total, calculer, comparer, dresser un tableau. Exemple : « combien d’heures facturées à ce client cette année ? ». Coupez ce que vous ne voulez pas qu’il fasse.',
  generated_docs:
    'Demandez dans le chat « rédige un compte rendu de cette réunion » : le document est enregistré dans la Bibliothèque, en PDF ou en Word.',
  ai_indexing:
    'Pour des scans ou des PDF mal mis en page : vos documents sont remis au propre avant d’être lus. Plus précis, mais coûte des crédits ; inutile pour un catalogue.',
  calendar:
    'L’assistant regarde vos créneaux libres dans votre agenda Google ou Outlook. Il faut d’abord connecter le compte dans la page Connecteurs.',
  lead_qualification:
    'L’assistant pose 2 ou 3 questions à un visiteur intéressé (son projet, son budget, son délai) et vous signale les plus prometteurs.',
};

export default async function CapabilitiesTab({ chatbot, plan }: TabProps) {
  const supabase = await createClient();
  const user = await getSessionUser();

  const capabilities = listCapabilities(chatbot, plan);
  const connections = await listConnections(supabase, chatbot.organization_id);
  const calendarConnections = connections.filter(
    (c) => (c.provider === 'google' || c.provider === 'microsoft') && c.permissions.includes('calendar_read')
  );
  const calendars = calendarConnections.map((c) => c.provider as CalendarProvider);
  const writableCalendars = calendarConnections
    .filter((c) => c.permissions.includes('calendar_write'))
    .map((c) => c.provider as CalendarProvider);
  // Cartes simples d'abord (deux par ligne), puis les cartes à réglages en pleine largeur, dans cet ordre.
  const inlineOrder = ['generated_docs', 'agent_tools', 'tasks', 'calendar'];
  const inlineSettings = new Set(inlineOrder);
  const compact = capabilities.filter((c) => !inlineSettings.has(c.id));
  const wide = inlineOrder.flatMap((id) => capabilities.filter((c) => c.id === id));
  // Une carte simple seule sur sa ligne prend toute la largeur, pour ne pas laisser de trou.
  const lastCompactAlone = compact.length % 2 === 1 ? compact[compact.length - 1].id : null;
  const tabLabels = new Map(corpusTabs(corpusKind(chatbot.use_case)).map((t) => [t.id, t.label]));
  const activeCount = capabilities.filter((c) => c.status === 'active').length;
  // Réglages des visiteurs venus de l'onglet Installer (roadmap V2 P6.22) : l'interrupteur porte sa propre explication.
  const toggles = new Set(['visitor_uploads', 'visitor_file_reading', 'visitor_dictation', 'product_cards']);

  return (
    <TabSection
      title="Capacités"
      description={`${activeCount} sur ${capabilities.length} activées. Chaque capacité se règle dans l'onglet indiqué ; celles marquées d'un palier s'activent en passant à ce palier.`}
    >
      <div className="grid gap-4 md:grid-cols-2">
        {[...compact, ...wide].map((cap) => {
          const status = STATUS[cap.status];
          return (
            <Card
              key={cap.id}
              className={`flex flex-col p-5 ${inlineSettings.has(cap.id) || cap.id === lastCompactAlone ? 'md:col-span-2' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-slate-900">
                  {cap.label}
                  {HELP[cap.id] && <InfoTip label={cap.label}>{HELP[cap.id]}</InfoTip>}
                </p>
                <span
                  className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${status.className}`}
                >
                  {cap.requiredPlan ? `Dès ${PLAN_LABELS[cap.requiredPlan]}` : status.label}
                </span>
              </div>
              {!toggles.has(cap.id) && <p className="mt-1.5 text-sm text-slate-500">{cap.description}</p>}

              {cap.id === 'visitor_uploads' && (
                <div className="mt-3">
                  <VisitorUploadsToggle
                    chatbotId={chatbot.id}
                    initialValue={chatbot.allow_visitor_uploads}
                    emailNotificationsReady={chatbot.allow_email_tool && !!chatbot.notification_email}
                  />
                </div>
              )}
              {cap.id === 'visitor_file_reading' && (
                <div className="mt-3">
                  <FileAnalysisToggle
                    chatbotId={chatbot.id}
                    initialValue={chatbot.analyze_visitor_files}
                    uploadsEnabled={chatbot.allow_visitor_uploads}
                    allowed={!!plan && VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(plan)}
                  />
                </div>
              )}
              {cap.id === 'visitor_dictation' && (
                <div className="mt-3">
                  <VisitorDictationToggle chatbotId={chatbot.id} initialValue={chatbot.allow_visitor_dictation} />
                </div>
              )}
              {cap.id === 'product_cards' && (
                <div className="mt-3">
                  <ProductCardsToggle
                    chatbotId={chatbot.id}
                    initialValue={chatbot.show_product_cards !== false}
                    allowed={!!plan && PRODUCT_CARDS_ALLOWED_PLANS.includes(plan)}
                  />
                </div>
              )}

              {cap.id === 'tasks' && (
                <div className="mt-4">
                  <TaskCaptureSettings
                    chatbotId={chatbot.id}
                    initialEnabled={chatbot.allow_task_creation}
                    initialEmail={chatbot.task_reminder_email}
                    accountEmail={user?.email ?? null}
                  />
                </div>
              )}
              {cap.id === 'generated_docs' && cap.status !== 'locked' && (
                <div className="mt-4">
                  <GeneratedDocSettings
                    chatbotId={chatbot.id}
                    initialEnabled={chatbot.allow_document_generation}
                    initialAutoMemory={chatbot.generated_auto_memory}
                    initialAutoEmail={chatbot.generated_auto_email}
                  />
                </div>
              )}
              {cap.id === 'agent_tools' && cap.status !== 'locked' && (
                <div className="mt-4">
                  <AgentToolsSettings
                    chatbotId={chatbot.id}
                    tools={agentToolsForKind(corpusKind(chatbot.use_case))}
                    initialDisabled={chatbot.agent_tools_disabled ?? []}
                    useDocuments={corpusKind(chatbot.use_case) === 'analyse' || chatbot.use_documents}
                    documentGenerationOn={chatbot.allow_document_generation}
                  />
                </div>
              )}
              {cap.id === 'calendar' && cap.status !== 'locked' && (
                <div className="mt-4">
                  <CalendarSettings
                    chatbotId={chatbot.id}
                    mode={corpusKind(chatbot.use_case) === 'site' ? 'site' : 'private'}
                    available={calendars}
                    writable={writableCalendars}
                    initialProvider={chatbot.calendar_provider}
                    initialBooking={chatbot.calendar_booking}
                    initialDuration={chatbot.meeting_duration_minutes}
                    initialSuggest={chatbot.calendar_suggest_slots}
                    suggestAllowed={!!plan && SLOT_SUGGESTION_ALLOWED_PLANS.includes(plan)}
                    notificationEmailSet={!!chatbot.notification_email}
                  />
                </div>
              )}

              {cap.tab && (
                <div className="mt-auto pt-4 text-sm">
                  {cap.status === 'locked' ? (
                    <Link href="/dashboard/plan" className="font-medium text-brass-700 hover:text-brass-800">
                      Voir les paliers →
                    </Link>
                  ) : (
                    <Link
                      href={`/dashboard/chatbots/${chatbot.id}?tab=${cap.tab}`}
                      className="font-medium text-brand-700 hover:text-brand-800"
                    >
                      Régler dans {tabLabels.get(cap.tab) ?? 'l’onglet dédié'} →
                    </Link>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </TabSection>
  );
}
