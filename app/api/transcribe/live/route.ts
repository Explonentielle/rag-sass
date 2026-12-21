import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { settleLiveDictation, startLiveDictation } from '@/lib/billing/usage';
import { createLiveTranscriptionSecret } from '@/lib/ai/openai';
import { MAX_MEMBER_DICTATION_SECONDS } from '@/lib/chat/dictationRules';
import { logWarn } from '@/lib/logger';

// Dictée en direct dans l'application (roadmap V2 P6.14) : même usage que ../route.ts, mais le texte arrive au fil de la parole.

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const org = await getCurrentOrg();
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 403 });

  try {
    const secret = await createLiveTranscriptionSecret(`user:${user.id}`);
    const sessionId = await startLiveDictation({
      organizationId: org.id,
      chatbotId: null,
      maxSeconds: MAX_MEMBER_DICTATION_SECONDS,
    });
    if (!sessionId) return NextResponse.json({ error: 'Dictée indisponible pour le moment.' }, { status: 503 });
    return NextResponse.json(
      { clientSecret: secret.value, sessionId, maxSeconds: MAX_MEMBER_DICTATION_SECONDS },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    logWarn('transcribe.live_failed', { userId: user.id, error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: 'Dictée indisponible pour le moment.' }, { status: 502 });
  }
}

// Fin de la dictée : durée réelle, pour ne décompter que ce qui a été dicté.
export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const org = await getCurrentOrg();
  if (!org) return new Response(null, { status: 403 });

  const body = await request.json().catch(() => null);
  const settled = await settleLiveDictation({
    eventId: body?.sessionId,
    organizationId: org.id,
    chatbotId: null,
    maxSeconds: MAX_MEMBER_DICTATION_SECONDS,
    seconds: body?.seconds,
  });
  return new Response(null, { status: settled ? 204 : 404 });
}
