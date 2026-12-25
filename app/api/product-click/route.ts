import { getAdminClient } from '@/lib/supabase/admin';
import { getRequestOrigin } from '@/lib/chat/embedAccess';
import { isUuid } from '@/lib/chat/feedback';
import { getClientIp } from '@/lib/chat/rateLimit';
import { ipFingerprint, sharedRateHit } from '@/lib/chat/sharedRateLimit';
import { recordProductStats } from '@/lib/chat/productStats';

const CLICKS_PER_IP_PER_DAY = 200;
const MAX_TITLE = 200;

// Clic d'un visiteur vers une fiche produit (roadmap V2 P6.34). Le widget est servi par ce site : toute autre origine est refusée.
export async function POST(request: Request) {
  if (getRequestOrigin(request) !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const body = (await request.json().catch(() => null)) as { chatbotId?: unknown; product?: unknown } | null;
  const chatbotId = body?.chatbotId;
  const product = body?.product;
  if (typeof chatbotId !== 'string' || !isUuid(chatbotId) || typeof product !== 'string' || !product || product.length > MAX_TITLE) {
    return new Response(null, { status: 400 });
  }

  const admin = getAdminClient();
  const rate = await sharedRateHit(admin, `product-click:${chatbotId}:${ipFingerprint(getClientIp(request))}`, CLICKS_PER_IP_PER_DAY, 86_400);
  if (!rate?.allowed) return new Response(null, { status: 429 });

  // Seulement un produit réel d'un corpus public : personne ne peut écrire un texte libre dans les statistiques d'un client.
  const { data } = await admin
    .from('documents')
    .select('id, chatbots!inner(is_public)')
    .eq('chatbot_id', chatbotId)
    .eq('chatbots.is_public', true)
    .eq('filename', `${product}.md`)
    .limit(1);
  if (!data?.length) return new Response(null, { status: 404 });

  await recordProductStats(admin, chatbotId, [product], 'click');
  return new Response(null, { status: 204 });
}
