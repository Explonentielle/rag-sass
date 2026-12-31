import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ChatWidget from '@/components/ChatWidget';
import { logQueryError } from '@/lib/supabaseResult';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { loadOrgBrand, withOrgBrand } from '@/lib/chat/orgBrand';
import { toWidgetAppearance } from '@/lib/chat/widgetAppearance';

export default async function ChatPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();

  const { data: chatbotData, error: chatbotError } = await supabase
    .from('chatbots')
    .select('id, organization_id, name, use_case, allow_visitor_uploads, loading_messages, show_loading_steps, bot_name, welcome_message, suggested_questions, logo_path')
    .eq('id', params.id)
    .single();
  const chatbot = logQueryError('chat_page.chatbot_failed', { chatbotId: params.id }, chatbotData, chatbotError);

  if (!chatbot) notFound();
  const shown = withOrgBrand(chatbot, await loadOrgBrand(supabase, chatbot.organization_id));

  return (
    <div className="flex h-[calc(100vh-9rem)] flex-col">
      <div className="mb-4">
        <Link
          href={`/dashboard/chatbots/${chatbot.id}?tab=utiliser`}
          className="text-sm text-slate-500 hover:text-slate-700"
        >
          ← {chatbot.name}
        </Link>
      </div>
      <ChatWidget
        chatbotId={chatbot.id}
        loadingMessages={chatbot.loading_messages ?? undefined}
        showLoadingSteps={chatbot.show_loading_steps}
        showTimings={chatbot.use_case === 'site_widget'}
        allowUploads={chatbot.use_case === 'site_widget' && chatbot.allow_visitor_uploads}
        appearance={toWidgetAppearance(shown, {
          logoUrl: getLogoPublicUrl(supabase, shown.logo_path),
          showBranding: false,
        })}
      />
    </div>
  );
}
