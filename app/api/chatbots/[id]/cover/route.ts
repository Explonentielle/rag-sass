import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { CHATBOT_LOGOS_BUCKET, getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { LOGO_CONTENT_TYPES, MAX_LOGO_BYTES, detectLogoExtension } from '@/lib/chat/widgetAppearance';
import { coverUrl, galleryCover } from '@/lib/dashboard/corpusCover';
import { removeCoverFile } from '@/lib/dashboard/corpusCoverStore';
import { logError } from '@/lib/logger';
import { getAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

// Photo du corpus (roadmap V2 P6.49) : même modèle que le logo, corpus lu sous RLS puis fichier écrit en service-role.

type Params = { params: Promise<{ id: string }> };

async function loadOwnCorpus(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }) };
  const { data: corpus } = await supabase.from('chatbots').select('id, cover').eq('id', id).single();
  if (!corpus) return { error: NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 }) };
  return { supabase, corpus };
}

/** Corps JSON { gallery } pour une photo fournie, ou formulaire avec `file` pour une image envoyée. */
export async function POST(request: Request, { params }: Params) {
  const loaded = await loadOwnCorpus((await params).id);
  if ('error' in loaded) return loaded.error;
  const { supabase, corpus } = loaded;
  const admin = getAdminClient();

  let cover: string;
  if (request.headers.get('content-type')?.includes('application/json')) {
    const chosen = galleryCover((await request.json().catch(() => null))?.gallery);
    if (!chosen) return NextResponse.json({ error: 'Photo inconnue.' }, { status: 400 });
    cover = chosen;
  } else {
    const file = (await request.formData().catch(() => null))?.get('file');
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
    if (file.size > MAX_LOGO_BYTES) {
      return NextResponse.json({ error: `La photo dépasse ${MAX_LOGO_BYTES / 1024} Ko.` }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = detectLogoExtension(bytes);
    if (!ext) return NextResponse.json({ error: 'Format non supporté (PNG, JPEG ou WebP uniquement).' }, { status: 400 });
    cover = `${corpus.id}/${randomUUID()}.${ext}`;
    const { error } = await admin.storage.from(CHATBOT_LOGOS_BUCKET).upload(cover, bytes, { contentType: LOGO_CONTENT_TYPES[ext] });
    if (error) {
      logError('corpus_cover.upload_failed', { chatbotId: corpus.id, error: error.message });
      return NextResponse.json({ error: "Impossible d'enregistrer la photo." }, { status: 500 });
    }
  }

  const { error } = await supabase.from('chatbots').update({ cover }).eq('id', corpus.id);
  if (error) {
    await removeCoverFile(admin, corpus.id, cover);
    logError('corpus_cover.update_failed', { chatbotId: corpus.id, error: error.message });
    return NextResponse.json({ error: "Impossible d'enregistrer la photo." }, { status: 500 });
  }
  await removeCoverFile(admin, corpus.id, corpus.cover);
  return NextResponse.json({ photo: coverUrl(corpus.id, cover, (path) => getLogoPublicUrl(admin, path)) });
}

export async function DELETE(_request: Request, { params }: Params) {
  const loaded = await loadOwnCorpus((await params).id);
  if ('error' in loaded) return loaded.error;
  const { supabase, corpus } = loaded;

  const { error } = await supabase.from('chatbots').update({ cover: null }).eq('id', corpus.id);
  if (error) {
    logError('corpus_cover.clear_failed', { chatbotId: corpus.id, error: error.message });
    return NextResponse.json({ error: 'Impossible de retirer la photo.' }, { status: 500 });
  }
  await removeCoverFile(getAdminClient(), corpus.id, corpus.cover);
  return NextResponse.json({ ok: true });
}
