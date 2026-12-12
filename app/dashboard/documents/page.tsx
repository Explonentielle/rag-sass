import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { DocumentStatusBadge } from '@/components/DocumentStatusBadge';
import DeleteDocumentButton from '@/components/DeleteDocumentButton';
import { DocumentCheckbox, DocumentSelectionProvider } from '@/components/DocumentSelection';
import OpenOriginalButton from '@/components/OpenOriginalButton';
import { Card } from '@/components/ui/Card';
import { logQueryError } from '@/lib/supabaseResult';
import type { DocumentStatus } from '@/types/database';
import { getOriginalSizes, totalBytes } from '@/lib/billing/storage';
import { formatBytes } from '@/lib/billing/credits';
import { PLAN_STORAGE_LIMITS } from '@/lib/billing/plans';

export default async function DocumentsPage() {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  // Les produits de catalogue (des milliers de fiches) restent dans l'onglet
  // Connaissances de leur corpus : ici, seulement leur nombre.
  const [{ data: documentsData, error: documentsError }, productsResult, originalSizes] = await Promise.all([
    supabase
      .from('documents')
      .select(
        'id, filename, status, error_message, chunk_count, uploaded_at, chatbot_id, file_type, storage_path, source_url, source_provider, chatbots!inner(id, name, organization_id, use_case)'
      )
      .eq('chatbots.organization_id', org.id)
      .or('source_provider.is.null,source_provider.neq.catalog')
      .order('uploaded_at', { ascending: false }),
    supabase
      .from('documents')
      .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
      .eq('chatbots.organization_id', org.id)
      .eq('source_provider', 'catalog'),
    // Taille des originaux (item 100), lue dans Storage.
    getOriginalSizes(supabase, org.id),
  ]);
  const storageLimit = PLAN_STORAGE_LIMITS[org.plan];
  const documents = logQueryError(
    'documents_page.documents_failed',
    { orgId: org.id },
    documentsData,
    documentsError
  );

  const allDocuments = documents ?? [];
  const productCount = productsResult.count ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Documents</h1>
        <p className="mt-1 text-sm text-slate-500">
          {allDocuments.length} document{allDocuments.length > 1 ? 's' : ''} sur tous vos chatbots · originaux :{' '}
          {formatBytes(totalBytes(originalSizes))}
          {storageLimit !== null ? ` sur ${formatBytes(storageLimit)}` : ''}
        </p>
        {productCount > 0 && (
          <p className="mt-1 text-sm text-slate-500">
            Plus {productCount.toLocaleString('fr-FR')} produit{productCount > 1 ? 's' : ''} de catalogue, listés dans l’onglet
            Connaissances de leur corpus.
          </p>
        )}
      </div>

      <DocumentSelectionProvider documentIds={allDocuments.map((d) => d.id)}>
        <Card className="divide-y divide-slate-100">
          {allDocuments.map((doc) => {
            const chatbot = Array.isArray(doc.chatbots) ? doc.chatbots[0] : doc.chatbots;
            // Un analyseur montre ses documents dans son onglet Analyse, les
            // autres corpus dans l'onglet Connaissances.
            const tab = chatbot?.use_case === 'paperwork_digitizer' ? 'utiliser' : 'connaissances';
            const href = `/dashboard/chatbots/${doc.chatbot_id}?tab=${tab}`;
            return (
              <div key={doc.id} className="flex items-center gap-3 pl-5 hover:bg-slate-50">
                {/* Case hors du lien : cocher ne doit pas ouvrir le corpus. */}
                <DocumentCheckbox documentId={doc.id} label={doc.filename} />
                <Link
                  href={href}
                  className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-4 py-4 pr-5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{doc.filename}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {chatbot?.name} · {new Date(doc.uploaded_at).toLocaleDateString('fr-FR')}
                      {doc.storage_path && originalSizes.has(doc.storage_path)
                        ? ` · ${formatBytes(originalSizes.get(doc.storage_path) ?? 0)}`
                        : ''}
                      {doc.status === 'indexed' && ` · ${doc.chunk_count.toLocaleString('fr-FR')} passages lus`}
                    </p>
                    {doc.status === 'error' && doc.error_message && (
                      <p className="mt-0.5 text-xs text-danger-600">{doc.error_message}</p>
                    )}
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-3">
                    <OpenOriginalButton documentId={doc.id} doc={doc} />
                    <DocumentStatusBadge status={doc.status as DocumentStatus} />
                    <DeleteDocumentButton documentId={doc.id} />
                  </div>
                </Link>
              </div>
            );
          })}
          {allDocuments.length === 0 && (
            <div className="px-5 py-16 text-center text-sm text-slate-500">
              Aucun document uploadé pour l'instant. Uploade des documents depuis la page d'un
              chatbot.
            </div>
          )}
        </Card>
      </DocumentSelectionProvider>
    </div>
  );
}
