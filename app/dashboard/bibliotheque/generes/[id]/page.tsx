import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import GeneratedDocView from '@/components/GeneratedDocView';
import GeneratedDocActions from '@/components/GeneratedDocActions';
import DeleteGeneratedDocButton from '@/components/DeleteGeneratedDocButton';
import type { SaveDestination } from '@/components/GeneratedDocSaveCard';
import { listConnections } from '@/lib/connectors/connections';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';

export default async function GeneratedDocumentPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const { data: doc } = await supabase
    .from('generated_documents')
    .select('id, title, content, created_at, memory_document_id, chatbot_id, exports')
    .eq('id', params.id)
    .maybeSingle();
  if (!doc) notFound();

  const [corporaResult, emailsResult, memoryResult, userResult, connections] = await Promise.all([
    supabase.from('chatbots').select('id, name').eq('organization_id', org.id).order('name'),
    supabase
      .from('scheduled_emails')
      .select('id, recipients, send_at, status, error')
      .eq('generated_document_id', doc.id)
      .order('send_at', { ascending: false })
      .limit(20),
    doc.memory_document_id
      ? supabase.from('documents').select('chatbot_id').eq('id', doc.memory_document_id).maybeSingle()
      : Promise.resolve({ data: null }),
    getSessionUser().then((user) => ({ data: { user } })),
    CONNECTORS_ALLOWED_PLANS.includes(org.plan) ? listConnections(supabase, org.id) : Promise.resolve([]),
  ]);
  // Ordre d'affichage des destinations : fichiers d'abord, Notion ensuite.
  const saveDestinations = (['google', 'microsoft', 'dropbox', 'notion'] as SaveDestination[]).filter((p) =>
    connections.some((c) => c.provider === p && c.permissions.includes('files_write'))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/bibliotheque/generes" className="text-sm text-slate-500 hover:text-slate-700">
            ← Documents générés
          </Link>
          <p className="mt-1 text-sm text-slate-500">
            Créé le{' '}
            {new Date(doc.created_at).toLocaleDateString('fr-FR', {
              timeZone: 'Europe/Paris',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>
        <DeleteGeneratedDocButton id={doc.id} title={doc.title} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <GeneratedDocView
            id={doc.id}
            initialTitle={doc.title}
            initialContent={doc.content}
            inMemory={!!doc.memory_document_id}
          />
        </div>
        <GeneratedDocActions
          id={doc.id}
          title={doc.title}
          corpora={corporaResult.data ?? []}
          memoryCorpusId={memoryResult.data?.chatbot_id ?? null}
          defaultRecipient={userResult.data.user?.email ?? null}
          saveDestinations={saveDestinations}
          exports={doc.exports ?? []}
          canManageConnectors={org.role !== 'member'}
          emails={(emailsResult.data ?? []).map((e) => ({
            id: e.id,
            recipients: e.recipients,
            sendAt: e.send_at,
            status: e.status,
            error: e.error,
          }))}
        />
      </div>
    </div>
  );
}
