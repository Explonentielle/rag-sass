import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { invalidateWidgetConfig } from '@/lib/chat/cachedWidgetConfig';
import { CHATBOT_LOGOS_BUCKET, getLogoPublicUrl, removeChatbotLogos } from '@/lib/chat/chatbotLogo';
import { brandLogoFolder, loadOrgBrand, ownBrandLogo } from '@/lib/chat/orgBrand';
import {
  LOGO_CONTENT_TYPES,
  MAX_BOT_NAME_CHARS,
  MAX_LOGO_BYTES,
  parseOptionalText,
  parseWidgetColor,
  validateLogoBytes,
} from '@/lib/chat/widgetAppearance';
import { logError, logInfo } from '@/lib/logger';
import type { Database } from '@/types/database';

// Identité de marque de l'organisation (roadmap V2 P6.22) : PATCH pour le nom et la couleur, POST et DELETE pour le logo.

type Params = { params: Promise<{ id: string }> };
type BrandUpdate = Pick<Database['public']['Tables']['organizations']['Update'], 'brand_name' | 'brand_color' | 'brand_logo_path'>;

type Session = Awaited<ReturnType<typeof createClient>>;

async function loadManager(organizationId: string): Promise<{ supabase: Session } | { error: NextResponse }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }) };
  // Rôle lu avant tout dépôt de fichier ; la RLS (organizations_update) refuse aussi l'écriture à un simple membre.
  const { data: membership } = await supabase
    .from('users_organizations')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (membership?.role !== 'owner' && membership?.role !== 'admin') {
    return { error: NextResponse.json({ error: 'Réservé aux propriétaires et administrateurs.' }, { status: 403 }) };
  }
  return { supabase };
}

async function saveBrand(supabase: Session, organizationId: string, update: BrandUpdate): Promise<boolean> {
  const { data, error } = await supabase.from('organizations').update(update).eq('id', organizationId).select('id');
  if (error || !data?.length) {
    logError('org_brand.save_failed', { organizationId, error: error?.message ?? 'aucune ligne modifiée' });
    return false;
  }
  // Les widgets installés relisent leurs réglages au prochain chargement.
  const { data: corpora } = await supabase.from('chatbots').select('id').eq('organization_id', organizationId);
  for (const corpus of corpora ?? []) invalidateWidgetConfig(corpus.id);
  logInfo('org_brand.saved', { organizationId, fields: Object.keys(update) });
  return true;
}

const saveFailed = () => NextResponse.json({ error: 'La marque n’a pas pu être enregistrée. Réessayez dans un instant.' }, { status: 500 });

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  const loaded = await loadManager(id);
  if ('error' in loaded) return loaded.error;

  const body = await request.json().catch(() => null);
  const name = parseOptionalText(body?.name ?? null, 'Le nom', MAX_BOT_NAME_CHARS);
  if (!name.ok) return NextResponse.json({ error: name.error }, { status: 400 });
  const color = parseWidgetColor(body?.color ?? null);
  if (!color.ok) return NextResponse.json({ error: color.error }, { status: 400 });

  if (!(await saveBrand(loaded.supabase, id, { brand_name: name.value, brand_color: color.value }))) return saveFailed();
  return NextResponse.json({ name: name.value, color: color.value });
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const loaded = await loadManager(id);
  if ('error' in loaded) return loaded.error;

  const file = (await request.formData().catch(() => null))?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
  // Rejeté avant lecture : évite de charger en mémoire un fichier énorme.
  if (file.size > MAX_LOGO_BYTES) return NextResponse.json({ error: `Le logo dépasse ${MAX_LOGO_BYTES / 1024} Ko.` }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateLogoBytes(bytes);
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

  const admin = getAdminClient();
  const previous = ownBrandLogo(id, (await loadOrgBrand(loaded.supabase, id)).logoPath);
  const path = `${brandLogoFolder(id)}${randomUUID()}.${validation.value}`;
  const { error } = await admin.storage.from(CHATBOT_LOGOS_BUCKET).upload(path, bytes, { contentType: LOGO_CONTENT_TYPES[validation.value] });
  if (error) {
    logError('org_brand.upload_failed', { organizationId: id, error: error.message });
    return saveFailed();
  }
  if (!(await saveBrand(loaded.supabase, id, { brand_logo_path: path }))) {
    await removeChatbotLogos(admin, [path]);
    return saveFailed();
  }
  await removeChatbotLogos(admin, [previous]);
  return NextResponse.json({ logoUrl: getLogoPublicUrl(admin, path) });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  const loaded = await loadManager(id);
  if ('error' in loaded) return loaded.error;
  const previous = ownBrandLogo(id, (await loadOrgBrand(loaded.supabase, id)).logoPath);
  if (!(await saveBrand(loaded.supabase, id, { brand_logo_path: null }))) return saveFailed();
  await removeChatbotLogos(getAdminClient(), [previous]);
  return NextResponse.json({ ok: true });
}
