import { NextResponse } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessToken } from '@/lib/connectors/connections';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import { checkStorageCap } from '@/lib/billing/storage';
import { fetchContent, SOURCE_CONNECTION, SourceItemGoneError } from '@/lib/connectors/connectorSources';
import { DriveFileGoneError } from '@/lib/connectors/googleDrive';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { processDocument } from '@/lib/rag/ingest';
import { sanitizeFilenameForPath } from '@/lib/chat/visitorFileRules';
import { reportError } from '@/lib/reportError';
import { logError, logInfo } from '@/lib/logger';
import type { DocumentSourceProvider, OrgPlan } from '@/types/database';

export const maxDuration = 300;

const MAX_ITEMS_PER_IMPORT = 20;
const IMPORTABLE_SOURCES = Object.keys(SOURCE_CONNECTION) as Exclude<DocumentSourceProvider, 'generated' | 'mcp'>[];

interface ImportResult {
  id: string;
  name: string;
  ok: boolean;
  message?: string;
}

// Importe dans un corpus des fichiers ou des pages d'un compte connecté
// (Google Drive, OneDrive, Dropbox, Notion). Chaque élément est copié puis
// indexé comme un document ajouté à la main, en gardant son identifiant
// d'origine pour être mis à jour chaque jour quand il change.
export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const source = body?.source as Exclude<DocumentSourceProvider, 'generated' | 'mcp' | 'catalog'>;
  if (!IMPORTABLE_SOURCES.includes(source)) return NextResponse.json({ error: 'Source inconnue.' }, { status: 400 });
  const itemIds: string[] = Array.isArray(body?.itemIds)
    ? Array.from(
        new Set(body.itemIds.filter((v: unknown): v is string => typeof v === 'string' && /^[\w:.-]{3,200}$/.test(v)))
      )
    : [];
  if (itemIds.length === 0) return NextResponse.json({ error: 'Aucun élément sélectionné.' }, { status: 400 });
  if (itemIds.length > MAX_ITEMS_PER_IMPORT) {
    return NextResponse.json({ error: `${MAX_ITEMS_PER_IMPORT} éléments au maximum par import.` }, { status: 400 });
  }

  // RLS : un corpus d'une autre organisation n'est simplement pas trouvé.
  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, organization_id, use_ai_indexing, use_case, document_format, organizations!inner(plan)')
    .eq('id', params.id)
    .single();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });

  const org = Array.isArray(chatbot.organizations) ? chatbot.organizations[0] : chatbot.organizations;
  const plan: OrgPlan | undefined = org?.plan;
  if (!plan || !CONNECTORS_ALLOWED_PLANS.includes(plan)) {
    return NextResponse.json({ error: 'Les connecteurs sont disponibles à partir du palier Solo.' }, { status: 403 });
  }
  if (chatbot.document_format === 'contrat') {
    return NextResponse.json(
      { error: "Une analyse de contrat ne contient qu'un document : ajoutez-le depuis votre ordinateur." },
      { status: 400 }
    );
  }

  const cap = await checkDocumentCap(supabase, chatbot.organization_id, itemIds.length);
  if (!cap.ok) return NextResponse.json({ error: cap.error }, { status: 403 });

  let token: string;
  try {
    token = await getAccessToken(getAdminClient(), chatbot.organization_id, SOURCE_CONNECTION[source], 'files_read');
  } catch (err) {
    const { message } = reportError('connector_import.token_failed', err, { chatbotId: chatbot.id, source });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const results: ImportResult[] = [];
  for (const itemId of itemIds) {
    let name = itemId;
    try {
      const { data: existing } = await supabase
        .from('documents')
        .select('id')
        .eq('chatbot_id', chatbot.id)
        .eq('source_provider', source)
        .eq('external_id', itemId)
        .maybeSingle();
      if (existing) {
        results.push({ id: itemId, name, ok: false, message: 'Déjà importé dans ce corpus.' });
        continue;
      }

      const content = await fetchContent(source, token, itemId);
      name = content.filename;
      // Espace de stockage des originaux du palier (docs/roadmap.md item 100).
      const space = await checkStorageCap(supabase, chatbot.organization_id, content.buffer.length);
      if (!space.ok) {
        results.push({ id: itemId, name, ok: false, message: space.error });
        continue;
      }
      const storagePath = `${chatbot.organization_id}/${chatbot.id}/${uuidv4()}-${sanitizeFilenameForPath(content.filename)}`;
      // Dépôt par le client serveur seulement (migration 0061), après le plafond ci-dessus.
      const { error: uploadError } = await getAdminClient().storage.from('documents').upload(storagePath, content.buffer);
      if (uploadError) throw new Error(`storage: ${uploadError.message}`);

      const { data: document, error: insertError } = await supabase
        .from('documents')
        .insert({
          chatbot_id: chatbot.id,
          filename: content.filename,
          file_type: content.fileType,
          storage_path: storagePath,
          status: 'pending',
          source_provider: source,
          external_id: itemId,
          external_modified_at: content.modifiedTime,
        })
        .select('id')
        .single();
      if (insertError || !document) throw new Error(`insert: ${insertError?.message}`);

      waitUntil(
        processDocument(supabase, {
          documentId: document.id,
          chatbotId: chatbot.id,
          organizationId: chatbot.organization_id,
          storagePath,
          fileType: content.fileType,
          filename: content.filename,
          useAiIndexing: chatbot.use_ai_indexing,
          documentFormat: chatbot.use_case === 'paperwork_digitizer' ? chatbot.document_format : null,
          createdBy: user.id,
        }).catch((err) => {
          logError('connector_import.background_processing_uncaught', {
            documentId: document.id,
            error: err instanceof Error ? err.message : String(err),
          });
        })
      );
      results.push({ id: itemId, name, ok: true });
    } catch (err) {
      const message =
        err instanceof SourceItemGoneError || err instanceof DriveFileGoneError
          ? "Élément inaccessible : il a peut-être été supprimé, ou n'est plus partagé avec l'application."
          : err instanceof Error && err.message === 'too_large'
            ? 'Fichier trop volumineux (25 Mo au maximum).'
            : err instanceof Error && (err.message === 'unsupported' || err.message.startsWith('unsupported:'))
              ? "Format non pris en charge (les fichiers audio s'ajoutent depuis l'onglet Connaissances)."
              : err instanceof Error && err.message === 'empty'
                ? 'Cette page est vide.'
                : reportError('connector_import.item_failed', err, { chatbotId: chatbot.id, source, itemId }).message;
      results.push({ id: itemId, name, ok: false, message });
    }
  }

  logInfo('connector_import.done', {
    chatbotId: chatbot.id,
    source,
    imported: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
  });
  return NextResponse.json({ results });
}
