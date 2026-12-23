import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';
import { CATALOG_PLAN_ERROR, catalogAllowedFor } from '@/lib/catalog/catalogAccess';
import {
  CATALOG_TEMPLATE_FIELDS_ERROR,
  CATALOG_TEMPLATE_LABEL_ERROR,
  CATALOG_TEMPLATES_UNAVAILABLE,
  parseTemplateFields,
  parseTemplateLabel,
} from '@/lib/catalog/catalogTemplates';
import { isMissingTableError } from '@/lib/catalog/loadCatalogTemplates';
import type { CatalogField } from '@/types/database';

const ADMIN_ONLY = 'Seuls les propriétaires et administrateurs de l’organisation peuvent modifier les modèles de catalogue.';

// Modèle de catalogue de l'organisation (roadmap V2 P3.21) : renommer, changer ses champs.
export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const patch: { label?: string; fields?: CatalogField[]; updated_at?: string } = {};
  if (body?.label !== undefined) {
    const label = parseTemplateLabel(body.label);
    if (!label) return NextResponse.json({ error: CATALOG_TEMPLATE_LABEL_ERROR }, { status: 400 });
    patch.label = label;
  }
  if (body?.fields !== undefined) {
    const fields = parseTemplateFields(body.fields);
    if (!fields) return NextResponse.json({ error: CATALOG_TEMPLATE_FIELDS_ERROR }, { status: 400 });
    patch.fields = fields;
  }
  if (!patch.label && !patch.fields) return NextResponse.json({ error: 'Rien à mettre à jour.' }, { status: 400 });

  // RLS : un modèle d'une autre organisation n'est jamais trouvé.
  const { data: template, error: readError } = await supabase.from('catalog_templates').select('id, organization_id').eq('id', id).maybeSingle();
  if (readError && isMissingTableError(readError)) return NextResponse.json({ error: CATALOG_TEMPLATES_UNAVAILABLE }, { status: 503 });
  if (!template) return NextResponse.json({ error: 'Modèle introuvable.' }, { status: 404 });
  if (!(await catalogAllowedFor(supabase, template.organization_id))) {
    return NextResponse.json({ error: CATALOG_PLAN_ERROR }, { status: 403 });
  }

  // RLS (catalog_templates_update : is_org_admin) : pour un membre simple, aucune ligne n'est modifiée.
  const { data, error } = await supabase
    .from('catalog_templates')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', template.id)
    .select('id, label, fields')
    .maybeSingle();
  if (error) {
    const { message } = reportDbError('catalog_template.update_failed', error, { templateId: template.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!data) return NextResponse.json({ error: ADMIN_ONLY }, { status: 403 });

  logInfo('catalog_template.updated', { templateId: template.id, fields: patch.fields?.length });
  return NextResponse.json({ template: data });
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  // Supprimer reste possible sur tout palier, pour faire le ménage après un changement d'abonnement.
  // RLS (catalog_templates_delete : is_org_admin) : rien n'est supprimé pour un membre simple ou une autre organisation.
  const { data, error } = await supabase.from('catalog_templates').delete().eq('id', id).select('id');
  if (error) {
    if (isMissingTableError(error)) return NextResponse.json({ error: CATALOG_TEMPLATES_UNAVAILABLE }, { status: 503 });
    const { message } = reportDbError('catalog_template.delete_failed', error, { templateId: id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Modèle introuvable, ou réservé aux propriétaires et administrateurs.' }, { status: 404 });
  }

  logInfo('catalog_template.deleted', { templateId: id });
  return NextResponse.json({ ok: true });
}
