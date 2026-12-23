import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';
import { CATALOG_PLAN_ERROR, catalogAllowedFor } from '@/lib/catalog/catalogAccess';
import {
  CATALOG_TEMPLATE_FIELDS_ERROR,
  CATALOG_TEMPLATE_LABEL_ERROR,
  CATALOG_TEMPLATES_MAX,
  CATALOG_TEMPLATES_UNAVAILABLE,
  parseTemplateFields,
  parseTemplateLabel,
} from '@/lib/catalog/catalogTemplates';
import { isMissingTableError } from '@/lib/catalog/loadCatalogTemplates';

// Modèles de catalogue de l'organisation (roadmap V2 P3.21) : enregistrer les champs actuels sous un nom.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const organizationId: unknown = body?.organizationId;
  if (typeof organizationId !== 'string' || !organizationId) {
    return NextResponse.json({ error: 'organizationId est requis.' }, { status: 400 });
  }
  const label = parseTemplateLabel(body?.label);
  if (!label) return NextResponse.json({ error: CATALOG_TEMPLATE_LABEL_ERROR }, { status: 400 });
  const fields = parseTemplateFields(body?.fields);
  if (!fields) return NextResponse.json({ error: CATALOG_TEMPLATE_FIELDS_ERROR }, { status: 400 });

  if (!(await catalogAllowedFor(supabase, organizationId))) {
    return NextResponse.json({ error: CATALOG_PLAN_ERROR }, { status: 403 });
  }

  const { count, error: countError } = await supabase
    .from('catalog_templates')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId);
  if (countError && isMissingTableError(countError)) {
    return NextResponse.json({ error: CATALOG_TEMPLATES_UNAVAILABLE }, { status: 503 });
  }
  if ((count ?? 0) >= CATALOG_TEMPLATES_MAX) {
    return NextResponse.json(
      { error: `Votre organisation a déjà ${CATALOG_TEMPLATES_MAX} modèles de catalogue : supprimez-en un dans la page Modèles.` },
      { status: 400 }
    );
  }

  // RLS (catalog_templates_insert : is_org_admin) : un membre simple est refusé par la base.
  const { data, error } = await supabase
    .from('catalog_templates')
    .insert({ organization_id: organizationId, label, fields })
    .select('id, label, fields')
    .single();
  if (error) {
    if (isMissingTableError(error)) return NextResponse.json({ error: CATALOG_TEMPLATES_UNAVAILABLE }, { status: 503 });
    const { message } = reportDbError('catalog_template.create_failed', error, { organizationId });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('catalog_template.created', { organizationId, templateId: data.id, fields: fields.length });
  return NextResponse.json({ template: data }, { status: 201 });
}
