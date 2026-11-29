import { NextResponse } from 'next/server';
import { checkDocumentCap } from '@/lib/documentCaps';
import { waitUntil } from '@vercel/functions';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getGoogleAccessToken } from '@/lib/googleOAuth';
import { DriveFileGoneError, downloadDriveFile, getDriveFile, planDriveFetch } from '@/lib/googleDrive';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/plans';
import { processDocument } from '@/lib/ingest';
import { sanitizeFilenameForPath } from '@/lib/visitorFileRules';
import { reportError } from '@/lib/reportError';
import { logError, logInfo } from '@/lib/logger';
import type { OrgPlan } from '@/types/database';

export const maxDuration = 300;

const MAX_FILES_PER_IMPORT = 20;

interface ImportResult {
  fileId: string;
  name: string;
  ok: boolean;
  message?: string;
}

// Importe dans un corpus des fichiers choisis dans le sélecteur Google Drive.
// Chaque fichier est copié puis indexé comme un document ajouté à la main, en
// gardant son identifiant Drive pour être mis à jour quand il change.
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const fileIds: string[] = Array.isArray(body?.fileIds)
    ? Array.from(new Set(body.fileIds.filter((v: unknown): v is string => typeof v === 'string' && /^[\w-]{10,200}$/.test(v))))
    : [];
  if (fileIds.length === 0) return NextResponse.json({ error: 'Aucun fichier sélectionné.' }, { status: 400 });
  if (fileIds.length > MAX_FILES_PER_IMPORT) {
    return NextResponse.json({ error: `${MAX_FILES_PER_IMPORT} fichiers au maximum par import.` }, { status: 400 });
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

  const cap = await checkDocumentCap(supabase, chatbot.organization_id, fileIds.length);
  if (!cap.ok) return NextResponse.json({ error: cap.error }, { status: 403 });

  let accessToken: string;
  try {
    accessToken = await getGoogleAccessToken(getAdminClient(), chatbot.organization_id);
  } catch (err) {
    const { message } = reportError('drive_import.token_failed', err, { chatbotId: chatbot.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const results: ImportResult[] = [];
  for (const fileId of fileIds) {
    let name = fileId;
    try {
      const file = await getDriveFile(accessToken, fileId);
      name = file.name;
      if (file.trashed) {
        results.push({ fileId, name, ok: false, message: 'Fichier dans la corbeille Drive.' });
        continue;
      }
      const fetchPlan = planDriveFetch(file);
      if (fetchPlan.kind === 'unsupported') {
        results.push({ fileId, name, ok: false, message: fetchPlan.reason });
        continue;
      }

      const { data: existing } = await supabase
        .from('documents')
        .select('id')
        .eq('chatbot_id', chatbot.id)
        .eq('source_provider', 'google_drive')
        .eq('external_id', file.id)
        .maybeSingle();
      if (existing) {
        results.push({ fileId, name, ok: false, message: 'Déjà importé dans ce corpus.' });
        continue;
      }

      const buffer = await downloadDriveFile(accessToken, file, fetchPlan);
      const storagePath = `${chatbot.organization_id}/${chatbot.id}/${uuidv4()}-${sanitizeFilenameForPath(fetchPlan.filename)}`;
      const { error: uploadError } = await supabase.storage.from('documents').upload(storagePath, buffer);
      if (uploadError) throw new Error(`storage: ${uploadError.message}`);

      const { data: document, error: insertError } = await supabase
        .from('documents')
        .insert({
          chatbot_id: chatbot.id,
          filename: fetchPlan.filename,
          file_type: fetchPlan.fileType,
          storage_path: storagePath,
          status: 'pending',
          source_provider: 'google_drive',
          external_id: file.id,
          external_modified_at: file.modifiedTime,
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
          fileType: fetchPlan.fileType,
          filename: fetchPlan.filename,
          useAiIndexing: chatbot.use_ai_indexing,
          documentFormat: chatbot.use_case === 'paperwork_digitizer' ? chatbot.document_format : null,
          createdBy: user.id,
        }).catch((err) => {
          logError('drive_import.background_processing_uncaught', {
            documentId: document.id,
            error: err instanceof Error ? err.message : String(err),
          });
        })
      );
      results.push({ fileId, name, ok: true });
    } catch (err) {
      const message =
        err instanceof DriveFileGoneError
          ? "Fichier inaccessible : il a peut-être été supprimé, ou n'a pas été partagé avec l'application."
          : err instanceof Error && err.message === 'too_large'
            ? 'Fichier trop volumineux (25 Mo au maximum).'
            : reportError('drive_import.file_failed', err, { chatbotId: chatbot.id, fileId }).message;
      results.push({ fileId, name, ok: false, message });
    }
  }

  logInfo('drive_import.done', {
    chatbotId: chatbot.id,
    imported: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
  });
  return NextResponse.json({ results });
}
