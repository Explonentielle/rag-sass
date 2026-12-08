import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { describeImportJob } from '@/lib/catalog/importJobs';

// Avancement d'un import (lu toutes les quelques secondes par l'interface) et annulation.
export async function GET(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const { data: job } = await supabase.from('import_jobs').select('*').eq('id', id).maybeSingle();
  if (!job) return NextResponse.json({ error: 'Import introuvable.' }, { status: 404 });
  return NextResponse.json({ job, summary: describeImportJob(job) });
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const { data: job } = await supabase.from('import_jobs').select('id, status').eq('id', id).maybeSingle();
  if (!job) return NextResponse.json({ error: 'Import introuvable.' }, { status: 404 });
  if (job.status === 'done' || job.status === 'error' || job.status === 'cancelled') {
    return NextResponse.json({ error: 'Cet import est déjà terminé.' }, { status: 400 });
  }
  // Le travailleur vérifie le statut à chaque lot : les produits déjà traités restent dans le corpus.
  await supabase.from('import_jobs').update({ status: 'cancelled', finished_at: new Date().toISOString() }).eq('id', id);
  return NextResponse.json({ ok: true });
}
