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
import DocumentTrashList from '@/components/DocumentTrashList';
import { TRASH_DAYS } from '@/lib/retentionPurge';
import CatalogImport from '@/components/CatalogImport';
import CatalogFieldsSection from '@/components/CatalogFieldsSection';
import { acceptsCatalog, describeImportJob } from '@/lib/catalog/importJobs';
import { ALL_KNOWLEDGE_SECTIONS, corpusTypeOf, knowledgeSections, type KnowledgeSection } from '@/lib/ai/corpusModels';
import MoreSettings from '@/components/MoreSettings';
import ViewChunksButton from '@/components/ViewChunksButton';
import OpenOriginalButton from '@/components/OpenOriginalButton';
import RefreshDocumentButton from '@/components/RefreshDocumentButton';
import { logQueryError } from '@/lib/supabaseResult';
import { AI_INDEXING_ALLOWED_PLANS, AUDIO_TRANSCRIPTION_ALLOWED_PLANS, CATALOG_ALLOWED_PLANS, CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { loadCatalogTemplates } from '@/lib/catalog/loadCatalogTemplates';
import { loadLastSiteImport } from '@/lib/documents/siteImports';
import { loadCatalogSync } from '@/lib/catalog/loadCatalogSync';
import CatalogSyncSetting from '@/components/CatalogSyncSetting';
import { getUserOrgs } from '@/lib/org';
import Link from 'next/link';
import DriveImportButton from '@/components/DriveImportButton';
import RemoteImportButton from '@/components/RemoteImportButton';
import { listConnections } from '@/lib/connectors/connections';
import type { DocumentSourceProvider } from '@/types/database';
import { getOriginalSizes } from '@/lib/billing/storage';
import { formatBytes } from '@/lib/billing/credits';
import { TabSection, type TabProps } from './shared';
import DocumentListToolbar from '@/components/DocumentListToolbar';
import { DEFAULT_LIST_PAGE_SIZE, containsPattern, pageRange, parseListView, type ListView } from '@/lib/documents/listView';
import { InfoTip } from '@/components/ui/InfoTip';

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

export default async function KnowledgeTab({ chatbot, plan, lists }: TabProps) {
  const supabase = await createClient();
  const listTab = lists?.tab ?? '';
  const productView = lists?.products ?? parseListView({});
  const othersView = lists?.others ?? parseListView({});
  const trashView = lists?.trash ?? parseListView({});
  // Paramètres d'adresse des trois listes : chacune garde ceux des deux autres quand on y navigue.
  const PRODUCT_PARAMS = { query: 'produits', page: 'page', size: 'par' };
  const OTHER_PARAMS = { query: 'docs', page: 'dpage', size: 'dpar' };
  const TRASH_PARAMS = { query: 'corbeille', page: 'cpage', size: 'cpar' };
  // Caractères spéciaux de LIKE neutralisés : « 50% » cherche « 50% », pas tout.
  const connectorsAllowed = !!plan && CONNECTORS_ALLOWED_PLANS.includes(plan);
  // Modèles de catalogue (roadmap V2 P3.21) : lus seulement si l'organisation a droit au catalogue.
  const catalogTemplatesShown = !!plan && CATALOG_ALLOWED_PLANS.includes(plan) && acceptsCatalog(chatbot.use_case);
  // Produits du catalogue à part, et seulement les plus récents : un catalogue de
  // plusieurs milliers de fiches ne se charge ni ne s'affiche en entier.
  const [{ data, error, count: othersTotal }, productsResult, connections, importsResult, trashResult, catalogTemplates, orgs, catalogSync, siteImport] = await Promise.all([
    (() => {
      const query = supabase
        .from('documents')
        .select(DOCUMENT_COLUMNS, { count: 'exact' })
        .eq('chatbot_id', chatbot.id)
        .or('source_provider.is.null,source_provider.neq.catalog');
      return (othersView.query ? query.ilike('filename', containsPattern(othersView.query)) : query)
        .order('uploaded_at', { ascending: false })
        .range(...pageRange(othersView));
    })(),
    (() => {
      const query = supabase
        .from('documents')
        .select(DOCUMENT_COLUMNS, { count: 'exact' })
        .eq('chatbot_id', chatbot.id)
        .eq('source_provider', 'catalog');
      return (productView.query ? query.ilike('filename', containsPattern(productView.query)) : query)
        .order('uploaded_at', { ascending: false })
        .range(...pageRange(productView));
    })(),
    connectorsAllowed ? listConnections(supabase, chatbot.organization_id) : Promise.resolve([]),
    // Derniers imports de catalogue (item 105), pour suivre ceux en cours.
    supabase.from('import_jobs').select('*').eq('chatbot_id', chatbot.id).order('created_at', { ascending: false }).limit(3),
    // Corbeille (roadmap V2 P6.7, migration 0057).
    (() => {
      const query = supabase.from('document_trash').select('id, document, deleted_at', { count: 'exact' }).eq('chatbot_id', chatbot.id);
      return (trashView.query ? query.ilike('document->>filename', containsPattern(trashView.query)) : query)
        .order('deleted_at', { ascending: false })
        .range(...pageRange(trashView));
    })(),
    catalogTemplatesShown ? loadCatalogTemplates(supabase, chatbot.organization_id) : Promise.resolve(null),
    catalogTemplatesShown ? getUserOrgs() : Promise.resolve([]),
    // Mise à jour automatique du catalogue importé par adresse (roadmap V2 P3.26).
    catalogTemplatesShown ? loadCatalogSync(supabase, chatbot.id) : Promise.resolve(null),
    loadLastSiteImport(supabase, chatbot.id),
  ]);
  const role = orgs.find((o) => o.id === chatbot.organization_id)?.role;
  // Bouton « Enregistrer comme modèle » : administrateurs seulement (RLS de la migration 0069), table déjà créée.
  const templateOrganizationId =
    catalogTemplates?.available && (role === 'owner' || role === 'admin') ? chatbot.organization_id : undefined;
  const orgTemplates = catalogTemplates?.templates;
  const others = logQueryError('corpus_knowledge.documents_failed', { chatbotId: chatbot.id }, data, error) ?? [];
  const othersCount = othersTotal ?? others.length;
  const products =
    logQueryError('corpus_knowledge.products_failed', { chatbotId: chatbot.id }, productsResult.data, productsResult.error) ?? [];
  const productsTotal = productsResult.count ?? products.length;
  // Taille des originaux affichés (item 100), lue en base pour ces seuls fichiers.
  const originalSizes = await getOriginalSizes(
    supabase,
    [...others, ...products].map((d) => d.storage_path).filter((p): p is string => !!p)
  );
  const recentImports = (logQueryError('corpus_knowledge.imports_failed', { chatbotId: chatbot.id }, importsResult.data, importsResult.error) ?? []).map(
    (job) => ({
      id: job.id,
      status: job.status,
      summary: describeImportJob(job),
      detectedFields: job.detected_fields ?? null,
      newFields: job.new_fields ?? null,
      notes: job.analysis?.notes ?? null,
      quality: job.quality ?? null,
      processed: job.processed,
      total: job.total,
    })
  );
  const connected = new Set(connections.map((c) => c.provider));
  const trashTotal = trashResult.count ?? 0;
  const trashed = (logQueryError('corpus_knowledge.trash_failed', { chatbotId: chatbot.id }, trashResult.data, trashResult.error) ?? []).map((t) => ({
    id: t.id,
    filename: t.document.filename,
    deletedAt: t.deleted_at,
    purgeAt: new Date(new Date(t.deleted_at).getTime() + TRASH_DAYS * 24 * 60 * 60 * 1000).toISOString(),
  }));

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
        description="Vos produits, depuis un fichier (Excel, CSV), le flux de votre boutique ou simplement l’adresse de votre boutique Shopify ou WooCommerce. Réimporter un catalogue à jour ne change que les produits modifiés."
      >
        <Card className="space-y-6 p-5">
          <CatalogImport chatbotId={chatbot.id} initialJobs={recentImports} orgTemplates={orgTemplates} templateOrganizationId={templateOrganizationId} />
          {catalogSync && (catalogSync.source || productsTotal > 0) && (
            <div className="border-t border-slate-200 pt-4">
              <CatalogSyncSetting
                chatbotId={chatbot.id}
                source={catalogSync.source}
                lastSync={catalogSync.lastSync}
                lastImportFromFile={catalogSync.lastImportFromFile}
              />
            </div>
          )}
          <details className="group border-t border-slate-200 pt-4" open={!chatbot.catalog_fields?.length}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
              <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
                <path d="m9 6 6 6-6 6" />
              </svg>
              Critères de recherche du catalogue
              <InfoTip label="Critères de recherche du catalogue">
                Exemple pour une agence de voyage : destination, prix, durée, mois de départ. Un client qui écrit « un circuit en
                Asie à moins de 2 000 € » ne voit que les séjours qui correspondent, et « le moins cher » trie par prix.
              </InfoTip>
            </summary>
            <div className="space-y-2 pt-2">
              <p className="max-w-3xl text-sm text-slate-600">
                Les caractéristiques sur lesquelles vos clients peuvent chercher et trier (« moins de 800 € », « épaisseur
                100 mm », « le moins cher »). Le premier critère est le plus important : quand rien ne correspond, le dernier
                est retiré en premier.
              </p>
              <CatalogFieldsSection
                chatbotId={chatbot.id}
                initialFields={chatbot.catalog_fields ?? null}
                orgTemplates={orgTemplates}
                templateOrganizationId={templateOrganizationId}
              />
            </div>
          </details>
        </Card>
      </TabSection>
    ),
    pages: (
      <TabSection
        key="pages"
        title="Pages web"
        description="L’adresse d’une page ou de tout votre site : l’assistant s’en sert pour répondre."
      >
        <Card className="space-y-4 p-5">
          <UrlUploader chatbotId={chatbot.id} initialSiteImport={siteImport} />
          <div className="border-t border-slate-200 pt-4">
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
      <TabSection key="vocal" title="Enregistrements" description="Réunions et notes vocales, transcrites puis ajoutées aux connaissances.">
        <Card className="p-5">
          <AudioRecorder chatbotId={chatbot.id} allowed={!!plan && AUDIO_TRANSCRIPTION_ALLOWED_PLANS.includes(plan)} />
          {!!plan && AUDIO_TRANSCRIPTION_ALLOWED_PLANS.includes(plan) && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="mb-2 text-sm text-slate-600">Ou importez un enregistrement existant (export Zoom, Teams, dictaphone).</p>
              <DocumentUploader chatbotId={chatbot.id} align="start" kind="audio" />
            </div>
          )}
        </Card>
      </TabSection>
    ),
    indexation_ia: (
      <TabSection key="indexation_ia" title="Lecture des documents">
        <AiIndexingToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.use_ai_indexing}
          allowed={!!plan && AI_INDEXING_ALLOWED_PLANS.includes(plan)}
        />
      </TabSection>
    ),
  };

  const list = (anchor: string, title: string, docs: typeof others, empty: string, total = docs.length, toolbar?: React.ReactNode) => (
    <TabSection id={anchor} title={`${title} (${total.toLocaleString('fr-FR')})`}>
      {toolbar}
      <DocumentSelectionProvider documentIds={docs.map((d) => d.id)}>
        <Card className="divide-y divide-slate-100">
          {docs.map((doc) => (
            <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
              <DocumentCheckbox documentId={doc.id} label={doc.filename} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-900">{doc.filename}</p>
                {doc.status === 'error' && doc.error_message && (
                  <p className="mt-0.5 text-xs text-danger-600">{doc.error_message}</p>
                )}
                {doc.status === 'indexed' && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {doc.source_provider ? `${SOURCE_LABELS[doc.source_provider as DocumentSourceProvider]} · ` : ''}
                    {doc.storage_path && originalSizes.has(doc.storage_path)
                      ? `${formatBytes(originalSizes.get(doc.storage_path) ?? 0)} · `
                      : ''}
                    {doc.chunk_count.toLocaleString('fr-FR')} passages lus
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
        <p className="rounded-xl border border-brass-200 bg-brass-50 px-4 py-3 text-sm text-brass-800">
          Ce corpus répond uniquement à partir de son texte de comportement (Réglages, puis Comportement) : les documents ajoutés
          ici ne sont pas utilisés tant que ce mode est actif.
        </p>
      )}

      {primary.map((s) => blocks[s])}

      {splitProducts &&
        list(
          'liste-produits',
          'Produits du catalogue',
          products,
          productView.query ? `Aucun produit ne contient « ${productView.query} ».` : 'Aucun produit pour l’instant : importez votre catalogue ci-dessus.',
          productsTotal,
          <DocumentListToolbar
            baseHref={`/dashboard/chatbots/${chatbot.id}`}
            tab={listTab}
            anchor="liste-produits"
            names={{ query: 'produits', page: 'page', size: 'par' }}
            view={productView}
            total={productsTotal}
            shown={products.length}
            keep={{ ...listParams(othersView, OTHER_PARAMS), ...listParams(trashView, TRASH_PARAMS) }}
            placeholder="Nom du produit"
            noun="produits"
          />
        )}
      {list(
        'liste-documents',
        splitProducts ? 'Autres documents' : 'Documents',
        others,
        othersView.query
          ? `Aucun document ne contient « ${othersView.query} ».`
          : 'Aucun document pour l’instant. Commencez par ajouter un fichier ou l’adresse d’une page.',
        othersCount,
        <DocumentListToolbar
          baseHref={`/dashboard/chatbots/${chatbot.id}`}
          tab={listTab}
          anchor="liste-documents"
          names={{ query: 'docs', page: 'dpage', size: 'dpar' }}
          view={othersView}
          total={othersCount}
          shown={others.length}
          keep={{ ...(splitProducts ? listParams(productView, PRODUCT_PARAMS) : {}), ...listParams(trashView, TRASH_PARAMS) }}
          placeholder="Nom du document"
          noun="documents"
        />
      )}

      {(trashTotal > 0 || trashView.query) && (
        <TabSection
          id="liste-corbeille"
          title={`Corbeille (${trashTotal.toLocaleString('fr-FR')})`}
          description={`Documents mis à la corbeille : le corpus ne s’en sert plus. Restaurez-les dans les ${TRASH_DAYS} jours ; au-delà, ils sont supprimés définitivement avec leur original.`}
        >
          <DocumentListToolbar
            baseHref={`/dashboard/chatbots/${chatbot.id}`}
            tab={listTab}
            anchor="liste-corbeille"
            names={TRASH_PARAMS}
            view={trashView}
            total={trashTotal}
            shown={trashed.length}
            keep={{ ...(splitProducts ? listParams(productView, PRODUCT_PARAMS) : {}), ...listParams(othersView, OTHER_PARAMS) }}
            placeholder="Nom du document"
            noun="documents"
          />
          {trashed.length === 0 && <p className="text-sm text-slate-500">Aucun document de la corbeille ne contient « {trashView.query} ».</p>}
          <DocumentTrashList documents={trashed} />
        </TabSection>
      )}

      {hidden.length > 0 && <MoreSettings>{hidden.map((s) => blocks[s])}</MoreSettings>}
    </div>
  );
}

/** Paramètres d'adresse d'une liste, à garder quand on navigue dans l'autre. */
function listParams(view: ListView, names: { query: string; page: string; size: string }): Record<string, string> {
  return {
    ...(view.query && { [names.query]: view.query }),
    ...(view.page > 1 && { [names.page]: String(view.page) }),
    ...(view.size !== DEFAULT_LIST_PAGE_SIZE && { [names.size]: String(view.size) }),
  };
}
