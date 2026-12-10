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
import { ALL_KNOWLEDGE_SECTIONS, corpusTypeOf, knowledgeSections, type KnowledgeSection } from '@/lib/ai/corpusModels';
import MoreSettings from '@/components/MoreSettings';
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

const DOCUMENT_COLUMNS =
  'id, filename, file_type, status, error_message, chunk_count, last_checked_at, uploaded_at, source_provider, storage_path, source_url';
const PRODUCTS_SHOWN = 200;

export default async function KnowledgeTab({ chatbot, plan }: TabProps) {
  const supabase = await createClient();
  const connectorsAllowed = !!plan && CONNECTORS_ALLOWED_PLANS.includes(plan);
  // Produits du catalogue à part, et seulement les plus récents : un catalogue de
  // plusieurs milliers de fiches ne se charge ni ne s'affiche en entier.
  const [{ data, error }, productsResult, connections, originalSizes, importsResult] = await Promise.all([
    supabase
      .from('documents')
      .select(DOCUMENT_COLUMNS)
      .eq('chatbot_id', chatbot.id)
      .or('source_provider.is.null,source_provider.neq.catalog')
      .order('uploaded_at', { ascending: false }),
    supabase
      .from('documents')
      .select(DOCUMENT_COLUMNS, { count: 'exact' })
      .eq('chatbot_id', chatbot.id)
      .eq('source_provider', 'catalog')
      .order('uploaded_at', { ascending: false })
      .limit(PRODUCTS_SHOWN),
    connectorsAllowed ? listConnections(supabase, chatbot.organization_id) : Promise.resolve([]),
    // Taille des originaux (item 100), lue dans Storage.
    getOriginalSizes(supabase, chatbot.organization_id),
    // Derniers imports de catalogue (item 105), pour suivre ceux en cours.
    supabase.from('import_jobs').select('*').eq('chatbot_id', chatbot.id).order('created_at', { ascending: false }).limit(3),
  ]);
  const others = logQueryError('corpus_knowledge.documents_failed', { chatbotId: chatbot.id }, data, error) ?? [];
  const products =
    logQueryError('corpus_knowledge.products_failed', { chatbotId: chatbot.id }, productsResult.data, productsResult.error) ?? [];
  const productsTotal = productsResult.count ?? products.length;
  const recentImports = (logQueryError('corpus_knowledge.imports_failed', { chatbotId: chatbot.id }, importsResult.data, importsResult.error) ?? []).map(
    (job) => ({
      id: job.id,
      status: job.status,
      summary: describeImportJob(job),
      detectedFields: job.detected_fields ?? null,
      newFields: job.new_fields ?? null,
    })
  );
  const connected = new Set(connections.map((c) => c.provider));

  // Ce que l'onglet affiche dépend du type du corpus (roadmap V2 P6.1) ; le reste
  // est derrière « Afficher tous les réglages ».
  const type = corpusTypeOf(chatbot);
  const shown = new Set(knowledgeSections(type, chatbot.sections ?? null));
  const available: KnowledgeSection[] = ALL_KNOWLEDGE_SECTIONS.filter(
    (s) =>
      (s !== 'catalogue' || acceptsCatalog(chatbot.use_case)) &&
      // Réunions internes : jamais dans un corpus consultable par des visiteurs.
      (s !== 'vocal' || chatbot.use_case !== 'site_widget') &&
      (s !== 'connecteurs' || connectorsAllowed)
  );
  const primary = available.filter((s) => shown.has(s));
  const hidden = available.filter((s) => !shown.has(s));

  const splitProducts = type === 'catalogue' || products.length > 0;

  const blocks: Record<KnowledgeSection, React.ReactNode> = {
    catalogue: (
      <TabSection
        key="catalogue"
        title="Catalogue"
        description="Votre catalogue produits : un fichier .csv, .xlsx ou .json avec un produit par ligne. Chaque produit devient une fiche ; réimporter le fichier à jour ne met à jour que les produits modifiés."
      >
        <Card className="space-y-6 p-5">
          <CatalogImport chatbotId={chatbot.id} initialJobs={recentImports} />
          <div className="space-y-2 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-semibold text-slate-900">Critères de recherche</h3>
            <p className="max-w-3xl text-sm text-slate-500">
              Les caractéristiques sur lesquelles vos clients peuvent chercher et trier (« moins de 800 € », « épaisseur
              100 mm », « le moins cher »). Le premier critère est le plus important : quand rien ne correspond, le dernier
              est retiré en premier.
            </p>
            <CatalogFieldsSection chatbotId={chatbot.id} initialFields={chatbot.catalog_fields ?? null} />
          </div>
        </Card>
      </TabSection>
    ),
    pages: (
      <TabSection
        key="pages"
        title="Pages web"
        description="L’adresse d’une page, ou de tout le site : son contenu sert de base aux réponses."
      >
        <Card className="space-y-4 p-5">
          <UrlUploader chatbotId={chatbot.id} />
          <div className="border-t border-slate-100 pt-4">
            <SourceRefreshSelect chatbotId={chatbot.id} initialValue={chatbot.source_refresh} />
          </div>
        </Card>
      </TabSection>
    ),
    documents: (
      <TabSection key="documents" title="Documents" description="PDF, Word, tableurs, textes ou images.">
        <Card className="p-5">
          <DocumentUploader chatbotId={chatbot.id} align="start" />
        </Card>
      </TabSection>
    ),
    connecteurs: (
      <TabSection key="connecteurs" title="Connecteurs" description="Importer des fichiers depuis vos outils.">
        <Card className="flex flex-wrap items-start gap-x-4 gap-y-3 p-5">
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
        </Card>
      </TabSection>
    ),
    vocal: (
      <TabSection key="vocal" title="Enregistrements" description="Réunions et notes vocales, transcrites puis indexées.">
        <Card className="p-5">
          <AudioRecorder chatbotId={chatbot.id} allowed={!!plan && AUDIO_TRANSCRIPTION_ALLOWED_PLANS.includes(plan)} />
        </Card>
      </TabSection>
    ),
    indexation_ia: (
      <TabSection key="indexation_ia" title="Indexation">
        <AiIndexingToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.use_ai_indexing}
          allowed={!!plan && AI_INDEXING_ALLOWED_PLANS.includes(plan)}
        />
      </TabSection>
    ),
  };

  const list = (title: string, docs: typeof others, empty: string, total = docs.length) => (
    <TabSection
      title={`${title} (${total.toLocaleString('fr-FR')})`}
      description={
        total > docs.length
          ? `Les ${docs.length} plus récents sont affichés ; les ${total.toLocaleString('fr-FR')} restent tous utilisés par le corpus. Un réimport du catalogue met à jour les autres.`
          : undefined
      }
    >
      <DocumentSelectionProvider documentIds={docs.map((d) => d.id)}>
        <Card className="divide-y divide-slate-100">
          {docs.map((doc) => (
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
          {docs.length === 0 && <div className="px-5 py-10 text-center text-sm text-slate-500">{empty}</div>}
        </Card>
      </DocumentSelectionProvider>
    </TabSection>
  );

  return (
    <div className="space-y-10">
      {!chatbot.use_documents && (
        <p className="text-sm text-amber-700">
          Ce corpus répond uniquement à partir de son texte de comportement (onglet Comportement) : les documents ajoutés
          ici ne sont pas utilisés tant que ce mode est actif.
        </p>
      )}

      {primary.map((s) => blocks[s])}

      {splitProducts &&
        list('Produits du catalogue', products, 'Aucun produit pour l’instant : importez votre catalogue ci-dessus.', productsTotal)}
      {list(
        splitProducts ? 'Autres documents' : 'Documents',
        others,
        'Aucun document pour l’instant. Commencez par ajouter un fichier ou l’adresse d’une page.'
      )}

      {hidden.length > 0 && <MoreSettings>{hidden.map((s) => blocks[s])}</MoreSettings>}
    </div>
  );
}
