import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SETUP_DESCRIPTION_MAX, suggestCorpusSetup } from '@/lib/ai/corpusSetup';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { checkQuota, recordUsageEvent } from '@/lib/billing/usage';
import { checkRateLimit } from '@/lib/chat/rateLimit';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Création assistée par l'IA (roadmap V2 P6.3) : propose une configuration de
// corpus à partir du besoin décrit. Rien n'est créé ici : la proposition
// pré-remplit l'écran de création, que l'utilisateur relit. Décomptée comme
// une question.
export const maxDuration = 60;

const SUGGESTIONS_PER_MINUTE = 6;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const organizationId = typeof body?.organizationId === 'string' ? body.organizationId : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (!organizationId || description.length < 10) {
    return NextResponse.json({ error: 'Décrivez votre besoin en une ou deux phrases.' }, { status: 400 });
  }
  if (description.length > SETUP_DESCRIPTION_MAX) {
    return NextResponse.json({ error: `${SETUP_DESCRIPTION_MAX} caractères au plus.` }, { status: 400 });
  }

  const limit = checkRateLimit(`corpus-setup:${user.id}`, SUGGESTIONS_PER_MINUTE);
  if (!limit.allowed) {
    return NextResponse.json({ error: `Trop de demandes, réessayez dans ${limit.retryAfterSeconds ?? 60} secondes.` }, { status: 429 });
  }

  // RLS : une organisation dont l'utilisateur n'est pas membre n'est jamais trouvée.
  const { data: org } = await supabase.from('organizations').select('id, plan, overage_mode').eq('id', organizationId).maybeSingle();
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 });
  const { blocked } = await checkQuota(supabase, { organizationId: org.id, plan: org.plan, overageMode: org.overage_mode });
  if (blocked) return NextResponse.json({ error: 'Quota de crédits du mois atteint (Paramètres > Organisation).' }, { status: 402 });

  try {
    return await withUsageMeter(async () => {
      const suggestion = await suggestCorpusSetup(description);
      await recordUsageEvent({ organizationId: org.id, chatbotId: null, kind: 'question', usage: currentUsage() });
      if (!suggestion) {
        return NextResponse.json({ error: 'Aucune proposition exploitable : précisez votre besoin et réessayez.' }, { status: 502 });
      }
      // Longueur, pas contenu (lib/logger.ts, RGPD).
      logInfo('corpus_setup.suggested', { organizationId: org.id, descriptionLength: description.length, type: suggestion.type });
      return NextResponse.json({ suggestion });
    });
  } catch (err) {
    const { message } = reportError('corpus_setup.failed', err, { organizationId: org.id });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
