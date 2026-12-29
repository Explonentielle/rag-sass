import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { DocumentStatusBadge } from '@/components/DocumentStatusBadge';
import DeleteDocumentButton from '@/components/DeleteDocumentButton';
import { DocumentCheckbox, DocumentSelectionProvider } from '@/components/DocumentSelection';
import OpenOriginalButton from '@/components/OpenOriginalButton';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import PageSizeLinks from '@/components/PageSizeLinks';
import { DEFAULT_LIST_PAGE_SIZE } from '@/lib/documents/listView';
import { Card, Input, Label, Select } from '@/components/ui/Card';
import { logQueryError } from '@/lib/supabaseResult';
import type { DocumentStatus } from '@/types/database';
import { getOriginalSizes, getStorageUsedBytes } from '@/lib/billing/storage';
import { formatBytes } from '@/lib/billing/credits';
import { PLAN_STORAGE_LIMITS } from '@/lib/billing/plans';
import { Eyebrow } from '@/components/ui/Page';
import { CorpusTypeBadge } from '@/components/icons';
import {
  containsPattern,
  hasActiveFilters,
  librarySize,
  LIBRARY_QUERY_MAX,
  LIBRARY_STATES,
  libraryHref,
  parseLibraryFilters,
  type LibraryState,
} from '@/lib/documents/libraryFilters';

const BASE_PATH = '/dashboard/documents';

function plural(n: number, word: string) {
  return `${n.toLocaleString('fr-FR')} ${word}${n > 1 ? 's' : ''}`;
}

export default async function DocumentsPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const { data: corporaData, error: corporaError } = await supabase
    .from('chatbots')
    .select('id, name')
    .eq('organization_id', org.id)
    .order('name', { ascending: true });
  const corpora = logQueryError('documents_page.corpora_failed', { orgId: org.id }, corporaData, corporaError) ?? [];
  const filters = parseLibraryFilters(await searchParamsPromise, corpora.map((c) => c.id));

  // Les produits de catalogue (des milliers de fiches) restent dans l'onglet
  // Connaissances de leur corpus : ici, un encadré par catalogue avec le nombre
  // de produits qui répondent aux mêmes filtres, et un lien vers eux.
  let listQuery = supabase
    .from('documents')
    .select(
      'id, filename, status, error_message, chunk_count, uploaded_at, chatbot_id, file_type, storage_path, source_url, source_provider, chatbots!inner(id, name, organization_id, use_case)',
      { count: 'exact' }
    )
    .eq('chatbots.organization_id', org.id)
    .or('source_provider.is.null,source_provider.neq.catalog');
  if (filters.query) listQuery = listQuery.ilike('filename', containsPattern(filters.query));
  if (filters.corpusId) listQuery = listQuery.eq('chatbot_id', filters.corpusId);
  if (filters.state) listQuery = listQuery.in('status', [...LIBRARY_STATES[filters.state].statuses]);
  const from = (filters.page - 1) * librarySize(filters);

  const catalogScope = filters.corpusId ? corpora.filter((c) => c.id === filters.corpusId) : corpora;
  const catalogCount = (chatbotId: string) => {
    let q = supabase.from('documents').select('id', { count: 'exact', head: true }).eq('chatbot_id', chatbotId).eq('source_provider', 'catalog');
    if (filters.query) q = q.ilike('filename', containsPattern(filters.query));
    if (filters.state) q = q.in('status', [...LIBRARY_STATES[filters.state].statuses]);
    return q;
  };

  const [listResult, totalResult, productsResult, storageUsed, catalogCounts] = await Promise.all([
    listQuery.order('uploaded_at', { ascending: false }).range(from, from + librarySize(filters) - 1),
    supabase
      .from('documents')
      .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
      .eq('chatbots.organization_id', org.id)
      .or('source_provider.is.null,source_provider.neq.catalog'),
    supabase
      .from('documents')
      .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
      .eq('chatbots.organization_id', org.id)
      .eq('source_provider', 'catalog'),
    // Espace occupé par les originaux (item 100), calculé en base.
    getStorageUsedBytes(supabase, org.id),
    Promise.all(catalogScope.map(async (c) => ({ corpus: c, count: (await catalogCount(c.id)).count ?? 0 }))),
  ]);
  const catalogs = catalogCounts.filter((c) => c.count > 0);
  const storageLimit = PLAN_STORAGE_LIMITS[org.plan];
  const documents =
    logQueryError('documents_page.documents_failed', { orgId: org.id }, listResult.data, listResult.error) ?? [];
  const originalSizes = await getOriginalSizes(
    supabase,
    documents.map((d) => d.storage_path).filter((p): p is string => !!p)
  );

  // Page au-delà de la dernière (documents supprimés entre-temps, lien ancien) : retour à la première.
  if (filters.page > 1 && documents.length === 0) redirect(libraryHref(BASE_PATH, filters, 1));

  const matching = listResult.count ?? documents.length;
  const total = totalResult.count ?? matching;
  const productCount = productsResult.count ?? 0;
  const pages = Math.max(1, Math.ceil(matching / librarySize(filters)));
  const filtered = hasActiveFilters(filters);

  return (
    <div className="space-y-6">
      <div>
        <Eyebrow>Bibliothèque</Eyebrow>
        <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Documents importés</h1>
        <p className="mt-1 text-sm text-slate-600">
          {plural(total, 'document')} sur tous vos corpus · originaux : {formatBytes(storageUsed)}
          {storageLimit !== null ? ` sur ${formatBytes(storageLimit)}` : ''}
        </p>
        {productCount > 0 && (
          <p className="mt-1 text-sm text-slate-600">Plus {plural(productCount, 'produit')} de catalogue, ci-dessous.</p>
        )}
      </div>

      {total + productCount > 0 && (
        <form action={BASE_PATH} method="get" role="search" className="flex flex-wrap items-end gap-3">
          {librarySize(filters) !== DEFAULT_LIST_PAGE_SIZE && <input type="hidden" name="par" value={librarySize(filters)} />}
          <div className="min-w-[14rem] flex-[2] space-y-1.5">
            <Label htmlFor="library-q">Rechercher</Label>
            <Input
              id="library-q"
              type="search"
              name="q"
              defaultValue={filters.query}
              maxLength={LIBRARY_QUERY_MAX}
              placeholder="Nom du document"
            />
          </div>
          {corpora.length > 1 && (
            <div className="min-w-[12rem] flex-1 space-y-1.5">
              <Label htmlFor="library-corpus">Corpus</Label>
              <Select id="library-corpus" name="corpus" defaultValue={filters.corpusId ?? ''}>
                <option value="">Tous les corpus</option>
                {corpora.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="min-w-[11rem] flex-1 space-y-1.5">
            <Label htmlFor="library-state">État</Label>
            <Select id="library-state" name="etat" defaultValue={filters.state ?? ''}>
              <option value="">Tous les états</option>
              {(Object.keys(LIBRARY_STATES) as LibraryState[]).map((s) => (
                <option key={s} value={s}>
                  {LIBRARY_STATES[s].label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="secondary">
              Filtrer
            </Button>
            {filtered && (
              <ButtonLink href={BASE_PATH} variant="ghost">
                Effacer les filtres
              </ButtonLink>
            )}
          </div>
        </form>
      )}

      {catalogs.length > 0 && filters.page === 1 && (
        <section className="space-y-2" aria-labelledby="library-catalogs">
          <h2 id="library-catalogs" className="text-sm font-semibold text-slate-900">
            Catalogues
          </h2>
          <Card className="divide-y divide-slate-200">
            {catalogs.map(({ corpus, count }) => {
              const params = new URLSearchParams({ tab: 'connaissances', ...(filters.query && { produits: filters.query }) });
              return (
                <Link
                  key={corpus.id}
                  href={`/dashboard/chatbots/${corpus.id}?${params}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-sm hover:bg-slate-50"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <CorpusTypeBadge type="catalogue" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">{corpus.name}</span>
                      <span className="mt-0.5 block text-xs text-slate-600">
                        {filters.query
                          ? `${plural(count, 'produit')} contenant « ${filters.query} »`
                          : `Catalogue de ${plural(count, 'produit')}`}
                      </span>
                    </span>
                  </span>
                  <span className="flex-shrink-0 font-medium text-brand-700">Voir les produits →</span>
                </Link>
              );
            })}
          </Card>
        </section>
      )}

      {filtered && (
        <p className="text-sm text-slate-600" role="status">
          {matching === 0
            ? catalogs.length > 0
              ? 'Aucun autre document ne correspond à ces critères.'
              : 'Aucun document ne correspond à ces critères.'
            : `${plural(matching, 'document')} trouvé${matching > 1 ? 's' : ''}.`}
        </p>
      )}

      {matching > 25 && (
        <PageSizeLinks current={librarySize(filters)} hrefFor={(size) => libraryHref(BASE_PATH, filters, 1, size)} noun="documents" />
      )}

      {documents.length > 0 && (
        <DocumentSelectionProvider documentIds={documents.map((d) => d.id)}>
          <Card className="divide-y divide-slate-200">
            {documents.map((doc) => {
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
                      <p className="mt-0.5 text-xs text-slate-600">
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
          </Card>
        </DocumentSelectionProvider>
      )}

      <Pagination
        label="Pages des documents"
        from={from}
        shown={documents.length}
        total={matching}
        page={filters.page}
        pages={pages}
        hrefFor={(p) => libraryHref(BASE_PATH, filters, p)}
      />

      {total + productCount === 0 && (
        <Card className="flex flex-col items-start gap-2 border-dashed border-slate-300 p-6">
          <p className="text-lg font-semibold text-slate-900">Aucun document pour l’instant</p>
          <p className="text-sm text-slate-600">
            Ajoutez des fichiers, des pages web ou un catalogue depuis l’onglet Connaissances d’un corpus.
          </p>
          <ButtonLink href="/dashboard/chatbots" variant="secondary" className="mt-2">
            Voir mes corpus
          </ButtonLink>
        </Card>
      )}

      {filtered && matching === 0 && catalogs.length === 0 && total + productCount > 0 && (
        <Card className="px-5 py-8 text-center text-sm text-slate-600">
          Essayez une autre recherche, ou{' '}
          <Link href={BASE_PATH} className="font-medium text-brand-700 hover:text-brand-800">
            affichez tous les documents
          </Link>
          .
        </Card>
      )}

    </div>
  );
}
