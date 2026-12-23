import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CATALOG_PLAN_ERROR, catalogAllowedFor } from '@/lib/catalog/catalogAccess';
import { logInfo } from '@/lib/logger';
import type { CatalogSyncFrequency } from '@/types/database';

// Réglage de la mise à jour automatique du catalogue importé par adresse
// (roadmap V2 P3.26). Le choisir, même identique, relance une mise à jour en
// pause après 3 échecs : compteur remis à zéro.
const FREQUENCIES: CatalogSyncFrequency[] = ['off', 'daily'];

export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const frequency = body?.frequency as CatalogSyncFrequency;
  if (!FREQUENCIES.includes(frequency)) return NextResponse.json({ error: 'Réglage invalide.' }, { status: 400 });

  // RLS : la source d'un corpus d'une autre organisation n'est jamais trouvée.
  const { data: source } = await supabase.from('catalog_sources').select('chatbot_id, organization_id').eq('chatbot_id', id).maybeSingle();
  if (!source) return NextResponse.json({ error: 'Ce catalogue n’a pas été importé par une adresse.' }, { status: 404 });
  if (frequency === 'daily' && !(await catalogAllowedFor(supabase, source.organization_id))) {
    return NextResponse.json({ error: CATALOG_PLAN_ERROR }, { status: 403 });
  }

  const { error } = await supabase
    .from('catalog_sources')
    .update({ sync_frequency: frequency, consecutive_failures: 0, paused_at: null, pause_notified_at: null, updated_at: new Date().toISOString() })
    .eq('chatbot_id', source.chatbot_id);
  if (error) return NextResponse.json({ error: 'Le réglage n’a pas pu être enregistré.' }, { status: 500 });

  logInfo('catalog_sync.setting_saved', { chatbotId: source.chatbot_id, frequency });
  return NextResponse.json({ frequency });
}
