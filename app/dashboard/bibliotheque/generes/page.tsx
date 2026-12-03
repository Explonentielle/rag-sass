import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import GeneratedDocComposer from '@/components/GeneratedDocComposer';
import { listConnections } from '@/lib/connectors/connections';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { logQueryError } from '@/lib/supabaseResult';
import type { GeneratedDocumentOrigin } from '@/types/database';

const ORIGIN_LABELS: Record<GeneratedDocumentOrigin, string> = {
  manual: 'Rédigé sur demande',
  chat: 'Créé depuis le chat',
  tasks: 'Plan d’actions',
};

export default async function GeneratedDocumentsPage() {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const [docsResult, corporaResult] = await Promise.all([
    supabase
      .from('generated_documents')
      .select('id, title, origin, created_at, memory_document_id, chatbots(name)')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('chatbots')
      .select('id, name')
      .eq('organization_id', org.id)
      .eq('allow_document_generation', true)
      .order('name'),
  ]);
  const docs = logQueryError('generated_docs_page.list_failed', { orgId: org.id }, docsResult.data, docsResult.error) ?? [];
  const corpora = corporaResult.data ?? [];
  const notionModels =
    CONNECTORS_ALLOWED_PLANS.includes(org.plan) &&
    (await listConnections(supabase, org.id)).some((c) => c.provider === 'notion' && c.permissions.includes('files_read'));

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Documents générés</h1>
        <p className="mt-1 text-sm text-slate-500">
          Comptes rendus, courriers, synthèses ou plans d’actions rédigés par vos assistants. Téléchargez-les en PDF
          ou en Word, envoyez-les par email, enregistrez-les dans Drive, OneDrive, Dropbox ou Notion, ou ajoutez-les à la
          mémoire d&apos;un corpus.
        </p>
      </div>

      <GeneratedDocComposer corpora={corpora} notionModels={notionModels} />

      {docs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
          <p className="font-medium text-slate-800">Aucun document pour l&apos;instant</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Décrivez un document ci-dessus, ou demandez-le directement à un assistant d&apos;équipe dans le chat : « rédige
            le compte rendu de cette réunion ».
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {docs.map((doc) => {
            const chatbot = Array.isArray(doc.chatbots) ? doc.chatbots[0] : doc.chatbots;
            return (
              <li key={doc.id}>
                <Link
                  href={`/dashboard/bibliotheque/generes/${doc.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{doc.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {ORIGIN_LABELS[doc.origin as GeneratedDocumentOrigin]}
                      {chatbot?.name ? ` · ${chatbot.name}` : ''} ·{' '}
                      {new Date(doc.created_at).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}
                    </p>
                  </div>
                  {doc.memory_document_id && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      Dans la mémoire
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
