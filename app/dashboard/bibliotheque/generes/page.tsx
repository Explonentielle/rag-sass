import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import GeneratedDocComposer from '@/components/GeneratedDocComposer';
import { listConnections } from '@/lib/connectors/connections';
import { CONNECTORS_ALLOWED_PLANS, GENERATED_DOCS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { logQueryError } from '@/lib/supabaseResult';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { DocumentCheckbox, DocumentSelectionProvider } from '@/components/DocumentSelection';
import PageSizeLinks from '@/components/PageSizeLinks';
import { DEFAULT_LIST_PAGE_SIZE } from '@/lib/documents/listView';
import { Badge, Input, Label, Select } from '@/components/ui/Card';
import {
  containsPattern,
  librarySize,
  LIBRARY_QUERY_MAX,
  libraryHref,
  parseLibraryFilters,
} from '@/lib/documents/libraryFilters';
import type { GeneratedDocumentOrigin } from '@/types/database';
import { Eyebrow } from '@/components/ui/Page';

const ORIGIN_LABELS: Record<GeneratedDocumentOrigin, string> = {
  manual: 'Rédigé sur demande',
  chat: 'Créé depuis le chat',
  tasks: 'Plan d’actions',
};

const BASE_PATH = '/dashboard/bibliotheque/generes';

export default async function GeneratedDocumentsPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const { data: allCorporaData } = await supabase
    .from('chatbots')
    .select('id, name, allow_document_generation')
    .eq('organization_id', org.id)
    .order('name');
  const allCorpora = allCorporaData ?? [];
  // Seuls la recherche, le corpus et la page servent ici (pas d'état de lecture).
  const filters = { ...parseLibraryFilters(await searchParamsPromise, allCorpora.map((c) => c.id)), state: null };
  const filtered = Boolean(filters.query || filters.corpusId);
  const from = (filters.page - 1) * librarySize(filters);

  let listQuery = supabase
    .from('generated_documents')
    .select('id, title, origin, created_at, memory_document_id, chatbots(name)', { count: 'exact' })
    .eq('organization_id', org.id);
  if (filters.query) listQuery = listQuery.ilike('title', containsPattern(filters.query));
  if (filters.corpusId) listQuery = listQuery.eq('chatbot_id', filters.corpusId);
  const docsResult = await listQuery.order('created_at', { ascending: false }).range(from, from + librarySize(filters) - 1);
  const docs = logQueryError('generated_docs_page.list_failed', { orgId: org.id }, docsResult.data, docsResult.error) ?? [];
  // Page au-delà de la dernière (documents supprimés entre-temps, lien ancien) : retour à la première.
  if (filters.page > 1 && docs.length === 0) redirect(libraryHref(BASE_PATH, filters, 1));
  const matching = docsResult.count ?? docs.length;
  const pages = Math.max(1, Math.ceil(matching / librarySize(filters)));
  const corpora = allCorpora.filter((c) => c.allow_document_generation).map(({ id, name }) => ({ id, name }));
  const notionModels =
    CONNECTORS_ALLOWED_PLANS.includes(org.plan) &&
    (await listConnections(supabase, org.id)).some((c) => c.provider === 'notion' && c.permissions.includes('files_read'));

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <Eyebrow>Bibliothèque</Eyebrow>
        <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Documents générés</h1>
        <p className="mt-1 text-sm text-slate-600">
          Comptes rendus, courriers, synthèses ou plans d’actions rédigés par vos corpus. Téléchargez-les en PDF
          ou en Word, envoyez-les par email, enregistrez-les dans Drive, OneDrive, Dropbox ou Notion, ou ajoutez-les à la
          mémoire d&apos;un corpus.
        </p>
      </div>

      {GENERATED_DOCS_ALLOWED_PLANS.includes(org.plan) ? (
        <GeneratedDocComposer corpora={corpora} notionModels={notionModels} />
      ) : (
        <p className="rounded-xl border border-brass-200 bg-brass-50 px-4 py-3 text-sm text-brass-800">
          La création de documents est incluse à partir du palier Solo.{' '}
          <Link href="/dashboard/plan" className="font-semibold underline">
            Voir les paliers
          </Link>
        </p>
      )}

      {(filtered || docs.length > 0) && (
        <form action={BASE_PATH} method="get" role="search" className="flex flex-wrap items-end gap-3">
          {librarySize(filters) !== DEFAULT_LIST_PAGE_SIZE && <input type="hidden" name="par" value={librarySize(filters)} />}
          <div className="min-w-[14rem] flex-[2] space-y-1.5">
            <Label htmlFor="generated-q">Rechercher</Label>
            <Input id="generated-q" type="search" name="q" defaultValue={filters.query} maxLength={LIBRARY_QUERY_MAX} placeholder="Titre du document" />
          </div>
          {allCorpora.length > 1 && (
            <div className="min-w-[12rem] flex-1 space-y-1.5">
              <Label htmlFor="generated-corpus">Corpus</Label>
              <Select id="generated-corpus" name="corpus" defaultValue={filters.corpusId ?? ''}>
                <option value="">Tous les corpus</option>
                {allCorpora.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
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

      {filtered && (
        <p className="text-sm text-slate-600" role="status">
          {matching === 0
            ? 'Aucun document ne correspond à ces critères.'
            : `${matching.toLocaleString('fr-FR')} document${matching > 1 ? 's trouvés' : ' trouvé'}.`}
        </p>
      )}

      {matching > 25 && (
        <PageSizeLinks current={librarySize(filters)} hrefFor={(size) => libraryHref(BASE_PATH, filters, 1, size)} noun="documents" />
      )}

      {docs.length === 0 && filtered ? null : docs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
          <p className="font-medium text-slate-900">Aucun document pour l&apos;instant</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            Décrivez un document ci-dessus, ou demandez-le directement à un corpus Documents internes dans le chat : « rédige
            le compte rendu de cette réunion ».
          </p>
        </div>
      ) : (
        <DocumentSelectionProvider kind="generated" documentIds={docs.map((d) => d.id)}>
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {docs.map((doc) => {
              const chatbot = Array.isArray(doc.chatbots) ? doc.chatbots[0] : doc.chatbots;
              return (
                <li key={doc.id} className="flex items-center gap-3 pl-5 hover:bg-slate-50">
                  <DocumentCheckbox documentId={doc.id} label={doc.title} />
                  <Link
                    href={`/dashboard/bibliotheque/generes/${doc.id}`}
                    className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 py-4 pr-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">{doc.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {ORIGIN_LABELS[doc.origin as GeneratedDocumentOrigin]}
                        {chatbot?.name ? ` · ${chatbot.name}` : ''} ·{' '}
                        {new Date(doc.created_at).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}
                      </p>
                    </div>
                    {doc.memory_document_id && (
                      <Badge tone="green" dot>
                        Dans la mémoire
                      </Badge>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </DocumentSelectionProvider>
      )}

      <Pagination
        label="Pages des documents générés"
        from={from}
        shown={docs.length}
        total={matching}
        page={filters.page}
        pages={pages}
        hrefFor={(p) => libraryHref(BASE_PATH, filters, p)}
      />
    </div>
  );
}
