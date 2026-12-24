import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';

export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const label: string | undefined = body?.label?.trim();
  const template: string | undefined = body?.template?.trim();

  if (!label && !template) {
    return NextResponse.json({ error: 'label ou template est requis.' }, { status: 400 });
  }

  // RLS (custom_templates_update: is_org_member) enforces tenant scoping.
  const { data, error } = await supabase
    .from('custom_templates')
    .update({ ...(label ? { label } : {}), ...(template ? { template } : {}) })
    .eq('id', params.id)
    .select()
    .single();

  if (error) {
    const { message } = reportDbError('template.update_failed', error, { templateId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ template: data });
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  // RLS (custom_templates_delete: is_org_admin) enforces tenant scoping and
  // role requirement.
  const { data: deleted, error } = await supabase.from('custom_templates').delete().eq('id', params.id).select('id');

  if (error) {
    const { message } = reportDbError('template.delete_failed', error, { templateId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  // Le RLS ne renvoie pas d'erreur : aucune ligne touchée veut dire inconnu, ou droits insuffisants.
  if (!deleted?.length) {
    return NextResponse.json({ error: 'Modèle introuvable, ou réservé aux propriétaires et administrateurs.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
