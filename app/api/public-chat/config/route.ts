import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { loadPublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Réglages d'affichage d'un widget public (nom, logo, accueil, suggestions),
// pour un widget rendu côté navigateur comme celui de support de Corpus.ai.
// Mêmes textes, sans authentification, que ceux de la page /embed.
export async function GET(request: Request) {
  const chatbotId = new URL(request.url).searchParams.get('chatbotId') ?? '';
  if (!UUID_RE.test(chatbotId)) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 400 });
  const config = await loadPublicWidgetConfig(getAdminClient(), chatbotId);
  return NextResponse.json(config, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
