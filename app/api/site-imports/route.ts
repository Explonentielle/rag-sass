import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { parseSiteUrls, startSiteImport } from '@/lib/documents/siteImports';
import { reportError } from '@/lib/reportError';

const STATUS = { unavailable: 503, active: 409, cap: 403, failed: 500 } as const;

// Confie au travailleur l'ajout des pages choisies (roadmap V2 P5.8). « unavailable » : l'écran les ajoute lui-même.
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

    const body = await request.json().catch(() => null);
    const parsed = parseSiteUrls(body?.urls);
    if (typeof body?.chatbotId !== 'string' || !parsed.ok) {
      return NextResponse.json({ error: parsed.ok ? 'chatbotId est requis.' : parsed.error }, { status: 400 });
    }

    // RLS : un corpus d'une autre organisation est introuvable.
    const { data: chatbot } = await supabase.from('chatbots').select('id, organization_id').eq('id', body.chatbotId).maybeSingle();
    if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });

    const result = await startSiteImport(getAdminClient(), {
      organizationId: chatbot.organization_id,
      chatbotId: chatbot.id,
      siteUrl: new URL(parsed.urls[0]).origin,
      urls: parsed.urls,
      createdBy: user.id,
    });
    if (!result.ok) return NextResponse.json({ error: result.error, reason: result.reason }, { status: STATUS[result.reason] });
    return NextResponse.json({ siteImport: result.siteImport });
  } catch (err) {
    return NextResponse.json({ error: reportError('site_import.start_failed', err).message }, { status: 500 });
  }
}
