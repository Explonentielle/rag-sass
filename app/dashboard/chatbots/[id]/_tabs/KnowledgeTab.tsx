import { createClient } from '@/lib/supabase/server';
import DocumentUploader from '@/components/DocumentUploader';
import UrlUploader from '@/components/UrlUploader';
import AudioRecorder from '@/components/AudioRecorder';
import AiIndexingToggle from '@/components/AiIndexingToggle';
import SourceRefreshSelect from '@/components/SourceRefreshSelect';
import { Card } from '@/components/ui/Card';
import { DocumentStatusBadge } from '@/components/DocumentStatusBadge';
import DeleteDocumentButton from '@/components/DeleteDocumentButton';
import { DocumentCheckbox, DocumentSelectionProvider } from '@/components/DocumentSelection';
import CatalogImport from '@/components/CatalogImport';
import CatalogFieldsSection from '@/components/CatalogFieldsSection';
import { acceptsCatalog, describeImportJob } from '@/lib/catalog/importJobs';
import ViewChunksButton from '@/components/ViewChunksButton';
import OpenOriginalButton from '@/components/OpenOriginalButton';
import RefreshDocumentButton from '@/components/RefreshDocumentButton';
import { logQueryError } from '@/lib/supabaseResult';
import { AI_INDEXING_ALLOWED_PLANS, AUDIO_TRANSCRIPTION_ALLOWED_PLANS, CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';
import Link from 'next/link';
import DriveImportButton from '@/components/DriveImportButton';
import RemoteImportButton from '@/components/RemoteImportButton';
import { listConnections } from '@/lib/connectors/connections';
import type { DocumentSourceProvider } from '@/types/database';
import { getOriginalSizes } from '@/lib/billing/storage';
import { formatBytes } from '@/lib/billing/credits';
import { TabSection, type TabProps } from './shared';

const SOURCE_LABELS: Record<DocumentSourceProvider, string> = {
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  dropbox: 'Dropbox',
  notion: 'Notion',
  generated: 'Document généré',
  mcp: 'Ajouté via MCP',
  catalog: 'Import de catalogue',
};

function formatCheckedAt(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function KnowledgeTab({ chatbot, plan }: TabProps) {
  const supabase = await createClient();
  const connectorsAllowed = !!plan && CONNECTORS_ALLOWED_PLANS.includes(plan);
  const [{ data, error }, connections, originalSizes, importsResult] = await Promise.all([
    supabase
      .from('documents')
      .select('id, filename, file_type, status, error_message, chunk_count, last_checked_at, uploaded_at, source_provider, storage_path, source_url')
      .eq('chatbot_id', chatbot.id)
      .order('uploaded_at', { ascending: false }),
    connectorsAllowed ? listConnections(supabase, chatbot.organization_id) : Promise.resolve([]),
    // Taille des originaux (item 100), lue dans Storage.
    getOriginalSizes(supabase, chatbot.organization_id),
    // Derniers imports de catalogue (item 105), pour suivre ceux en cours.
    supabase.from('import_jobs').select('*').eq('chatbot_id', chatbot.id).order('created_at', { ascending: false }).limit(3),
  ]);
  const documents = logQueryError('corpus_knowledge.documents_failed', { chatbotId: chatbot.id }, data, error) ?? [];
  const recentImports = (logQueryError('corpus_knowledge.imports_failed', { chatbotId: chatbot.id }, importsResult.data, importsResult.error) ?? []).map(
    (job) => ({ id: job.id, status: job.status, summary: describeImportJob(job), detectedFields: job.detected_fields ?? null })
  );
  const connected = new Set(connections.map((c) => c.provider));

  return (
    <div className="space-y-10">
      <TabSection
        title="Ajouter des connaissances"
        description="Fichiers (PDF, Word, tableurs...), pages de votre site ou enregistrements vocaux : tout ce qui est ajouté ici sert de base aux réponses."
      >
        <Card className="space-y-4 p-5">
          <UrlUploader chatbotId={chatbot.id} />
          <div className="flex flex-wrap items-start gap-x-6 gap-y-3 border-t border-slate-100 pt-4">
            <DocumentUploader chatbotId={chatbot.id} align="start" />
            {/* Réunions internes : jamais dans un corpus consultable par des visiteurs. */}
            {chatbot.use_case !== 'site_widget' && (
              <AudioRecorder
                chatbotId={chatbot.id}
                allowed={!!plan && AUDIO_TRANSCRIPTION_ALLOWED_PLANS.includes(plan)}
              />
            )}
          </div>
          {acceptsCatalog(chatbot.use_case) && (
            <div className="border-t border-slate-100 pt-4">
              <CatalogImport chatbotId={chatbot.id} initialJobs={recentImports} />
            </div>
          )}
          {connectorsAllowed && (
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3 border-t border-slate-100 pt-4">
              <DriveImportButton chatbotId={chatbot.id} connected={connected.has('google')} />
              {connected.has('microsoft') && (
                <RemoteImportButton chatbotId={chatbot.id} provider="microsoft" source="onedrive" label="OneDrive" />
              )}
              {connected.has('dropbox') && (
                <RemoteImportButton chatbotId={chatbot.id} provider="dropbox" source="dropbox" label="Dropbox" />
              )}
              {connected.has('notion') && (
                <RemoteImportButton chatbotId={chatbot.id} provider="notion" source="notion" label="Notion" />
              )}
              {!connected.has('microsoft') && !connected.has('dropbox') && !connected.has('notion') && (
                <Link href="/dashboard/connecteurs" className="text-sm font-medium text-brand-700 hover:text-brand-800">
                  OneDrive, Dropbox, Notion : connecter un compte →
                </Link>
              )}
            </div>
          )}
        </Card>
        {!chatbot.use_documents && (
          <p className="text-sm text-amber-700">
            Ce corpus répond uniquement à partir de son texte de comportement (onglet Comportement) : les
            documents ajoutés ici ne sont pas utilisés tant que ce mode est actif.
          </p>
        )}
      </TabSection>

      {/* Avant la liste : ces réglages s'appliquent aux prochains ajouts, et la liste peut être longue. */}
      <TabSection title="Indexation">
        <div className="space-y-3">
          <AiIndexingToggle
            chatbotId={chatbot.id}
            initialValue={chatbot.use_ai_indexing}
            allowed={!!plan && AI_INDEXING_ALLOWED_PLANS.includes(plan)}
          />
          <SourceRefreshSelect chatbotId={chatbot.id} initialValue={chatbot.source_refresh} />
        </div>
      </TabSection>

      {acceptsCatalog(chatbot.use_case) && (
        <TabSection
          title="Champs du catalogue"
          description="Les caractéristiques de vos fiches produits sur lesquelles le corpus peut filtrer et trier (« moins de 800 € », « épaisseur 100 mm », « le moins cher »). Elles sont lues dans les lignes « Champ : valeur » en tête de chaque fiche. Le premier champ est le plus important : quand rien ne correspond, le critère du dernier champ est retiré en premier."
        >
          <Card className="p-5">
            <CatalogFieldsSection chatbotId={chatbot.id} initialFields={chatbot.catalog_fields ?? null} />
          </Card>
        </TabSection>
      )}

      <TabSection title={`Documents (${documents.length})`}>
        <DocumentSelectionProvider documentIds={documents.map((d) => d.id)}>
          <Card className="divide-y divide-slate-100">
            {documents.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
                <DocumentCheckbox documentId={doc.id} label={doc.filename} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{doc.filename}</p>
                  {doc.status === 'error' && doc.error_message && (
                    <p className="mt-0.5 text-xs text-red-600">{doc.error_message}</p>
                  )}
                  {doc.status === 'indexed' && (
                    <p className="mt-0.5 text-xs text-slate-400">
                      {doc.source_provider ? `${SOURCE_LABELS[doc.source_provider as DocumentSourceProvider]} · ` : ''}
                      {doc.storage_path && originalSizes.has(doc.storage_path)
                        ? `${formatBytes(originalSizes.get(doc.storage_path) ?? 0)} · `
                        : ''}
                      {doc.chunk_count} segments indexés
                      {doc.file_type === 'url' && doc.last_checked_at
                        ? ` · page vérifiée le ${formatCheckedAt(doc.last_checked_at)}`
                        : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {doc.file_type === 'url' && (doc.status === 'indexed' || doc.status === 'error') && (
                    <RefreshDocumentButton documentId={doc.id} />
                  )}
                  <DocumentStatusBadge status={doc.status} />
                  <OpenOriginalButton documentId={doc.id} doc={doc} />
                  {doc.status === 'indexed' && <ViewChunksButton documentId={doc.id} />}
                  <DeleteDocumentButton documentId={doc.id} />
                </div>
              </div>
            ))}
            {documents.length === 0 && (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Aucun document pour l&apos;instant. Commencez par ajouter un fichier ou l&apos;adresse d&apos;une page.
              </div>
            )}
          </Card>
        </DocumentSelectionProvider>
      </TabSection>
    </div>
  );
}
