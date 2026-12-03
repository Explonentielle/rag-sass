import ChatWidget from '@/components/ChatWidget';
import EmbedBubbleWidget from '@/components/EmbedBubbleWidget';
import { getAdminClient } from '@/lib/supabase/admin';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { WIDGET_BRANDING_PLANS } from '@/lib/billing/plans';
import { toWidgetAppearance } from '@/lib/chat/widgetAppearance';

// Only #rgb / #rrggbb / #rrggbbaa — the value flows into inline styles, so
// this keeps it to a harmless CSS color instead of trusting an arbitrary
// query string (no auth on this route, see below).
const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function readAccentColor(color: string | undefined): string | undefined {
  return color && HEX_COLOR_RE.test(color) ? color : undefined;
}

// Loaded inside an <iframe> on a third-party site. No auth, no nav — see
// docs/integration.md. Two modes:
// - default: chrome-free, fills whatever the host page's iframe is sized
//   to — for a client building their own bubble/toggle wrapper.
// - ?widget=1: self-contained bubble+toggle chrome (EmbedBubbleWidget),
//   paired with public/widget.js on the host page, which resizes the
//   iframe itself in response — the "one script tag" integration path.
// ?color=#rrggbb (either mode): pseudo white-label — see public/widget.js's
// data-primary-color and readAccentColor() above.
export default async function EmbedPage({ params: paramsPromise, searchParams: searchParamsPromise }: {
  params: Promise<{ chatbotId: string }>;
  searchParams: Promise<{ widget?: string; color?: string }>;
}) {
  const params = await paramsPromise;
  const searchParams = await searchParamsPromise;
  const accentColor = readAccentColor(searchParams.color);

  // No session on this route (anonymous iframe) — admin client, same as
  // /api/public-chat. Not gated behind the full is_public/allowed_origins
  // check that route does: loading_messages and the appearance fields are
  // non-sensitive display text, and real chat access is still enforced there
  // regardless of what loads here. Falls back to defaults (ChatWidget's
  // resolveLoadingMessages) on any failure, including a chatbot that doesn't
  // exist.
  const admin = getAdminClient();
  const { data: chatbot } = await admin
    .from('chatbots')
    .select(
      'loading_messages, allow_visitor_uploads, show_loading_steps, bot_name, welcome_message, suggested_questions, logo_path, organizations(plan)'
    )
    .eq('id', params.chatbotId)
    .single();
  const loadingMessages = chatbot?.loading_messages ?? undefined;
  // Display only (shows the file button) — /api/public-chat/files enforces
  // the setting server-side regardless of what the page says.
  const allowUploads = chatbot?.allow_visitor_uploads ?? false;
  const showLoadingSteps = chatbot?.show_loading_steps ?? false;

  // "Propulsé par Corpus.ai" stays on unless the org's plan is known to be
  // one that includes the white-label widget (docs/roadmap.md item 60).
  const org = Array.isArray(chatbot?.organizations) ? chatbot?.organizations[0] : chatbot?.organizations;
  const appearance = chatbot
    ? toWidgetAppearance(chatbot, {
        logoUrl: getLogoPublicUrl(admin, chatbot.logo_path),
        showBranding: !org || WIDGET_BRANDING_PLANS.includes(org.plan),
      })
    : undefined;

  if (searchParams.widget === '1') {
    return (
      <EmbedBubbleWidget
        chatbotId={params.chatbotId}
        accentColor={accentColor}
        loadingMessages={loadingMessages}
        allowUploads={allowUploads}
        showLoadingSteps={showLoadingSteps}
        appearance={appearance}
      />
    );
  }

  return (
    <div className="flex h-screen flex-col bg-white">
      <ChatWidget
        chatbotId={params.chatbotId}
        apiEndpoint="/api/public-chat"
        className="h-full border-0 shadow-none"
        accentColor={accentColor}
        loadingMessages={loadingMessages}
        allowUploads={allowUploads}
        showLoadingSteps={showLoadingSteps}
        appearance={appearance}
      />
    </div>
  );
}
