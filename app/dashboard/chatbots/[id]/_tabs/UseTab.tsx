import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import ChatWidget from '@/components/ChatWidget';
import DocumentUploader from '@/components/DocumentUploader';
import ContractStatusPoller from '@/components/ContractStatusPoller';
import DocumentFieldsList from '@/components/DocumentFieldsList';
import { DocumentStatusBadge } from '@/components/DocumentStatusBadge';
import DeleteDocumentButton from '@/components/DeleteDocumentButton';
import { Card } from '@/components/ui/Card';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { loadOrgBrand, withOrgBrand } from '@/lib/chat/orgBrand';
import { toWidgetAppearance } from '@/lib/chat/widgetAppearance';
import { logQueryError } from '@/lib/supabaseResult';
import { corpusKind } from '@/lib/ai/corpusModels';
import { TabSection, type TabProps } from './shared';

/** Chat de test (site) ou de travail (équipe), dans la page. */
export async function ChatTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  const isSite = corpusKind(chatbot.use_case) === 'site';
  const shown = withOrgBrand(chatbot, await loadOrgBrand(supabase, chatbot.organization_id));

  return (
    <TabSection
      title={isSite ? 'Tester les réponses' : 'Interroger le corpus'}
      description={
        isSite
          ? 'Posez les questions de vos visiteurs pour vérifier les réponses avant de publier le widget. Ces échanges ne comptent pas dans les statistiques.'
          : 'Les réponses s’appuient uniquement sur les documents du corpus et en citent les sources.'
      }
    >
      <div className="flex h-[36rem] flex-col">
        <ChatWidget
          chatbotId={chatbot.id}
          loadingMessages={chatbot.loading_messages ?? undefined}
          showLoadingSteps={chatbot.show_loading_steps}
          allowUploads={isSite && chatbot.allow_visitor_uploads}
          appearance={toWidgetAppearance(shown, {
            logoUrl: getLogoPublicUrl(supabase, shown.logo_path),
            showBranding: false,
          })}
        />
      </div>
      <p className="text-right text-sm">
        <Link href={`/dashboard/chatbots/${chatbot.id}/chat`} className="font-medium text-brand-700 hover:text-brand-800">
          Ouvrir en plein écran →
        </Link>
      </p>
    </TabSection>
  );
}

/** Analyseur de documents : pièces, champs extraits et questions sur l'ensemble. */
export async function AnalysisTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('documents')
    .select('id, filename, status, error_message, chunk_count, extracted_fields, uploaded_at')
    .eq('chatbot_id', chatbot.id)
    .order('uploaded_at', { ascending: false });
  const documents = logQueryError('corpus_analysis.documents_failed', { chatbotId: chatbot.id }, data, error) ?? [];

  // Format contrat : un seul document par analyse. L'ajout disparaît une fois
  // celui-ci présent plutôt que de laisser l'utilisateur buter sur un refus.
  const atContractLimit = chatbot.document_format === 'contrat' && documents.length >= 1;
  const hasIndexedDocument = documents.some((doc) => doc.status === 'indexed');

  return (
    <div className="space-y-10">
      <TabSection
        title="Documents analysés"
        description="Chaque document ajouté est lu et ses informations clés sont extraites automatiquement."
      >
        {!atContractLimit && (
          <Card className="p-5">
            <DocumentUploader chatbotId={chatbot.id} align="start" />
          </Card>
        )}
        {documents.length === 0 ? (
          <Card className="p-10 text-center text-sm text-slate-500">
            Aucun document pour l&apos;instant. Ajoutez-en un pour voir ses informations extraites ici.
          </Card>
        ) : (
          <div className="space-y-4">
            {documents.map((doc) => {
              const isProcessing = doc.status === 'pending' || doc.status === 'processing';
              return (
                <Card key={doc.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <p className="min-w-0 flex-1 truncate font-medium text-slate-900">{doc.filename}</p>
                    <div className="flex flex-shrink-0 items-center gap-3">
                      <DocumentStatusBadge status={doc.status} />
                      <DeleteDocumentButton documentId={doc.id} />
                    </div>
                  </div>

                  {isProcessing && <ContractStatusPoller documentId={doc.id} />}

                  {doc.status === 'error' && (
                    <p className="px-5 pb-4 text-sm text-danger-600">
                      {doc.error_message || 'Le traitement de ce document a échoué.'}
                    </p>
                  )}

                  {doc.status === 'indexed' &&
                    (doc.extracted_fields ? (
                      <div className="border-t border-slate-100">
                        <DocumentFieldsList fields={doc.extracted_fields} />
                      </div>
                    ) : (
                      <p className="px-5 pb-4 text-sm text-slate-500">
                        Les informations n&apos;ont pas pu être extraites de ce document.
                      </p>
                    ))}
                </Card>
              );
            })}
          </div>
        )}
      </TabSection>

      {hasIndexedDocument && (
        <TabSection
          title="Poser une question sur ces documents"
          description="Comparez, totalisez ou retrouvez une information sur l'ensemble des documents analysés."
        >
          <div className="flex h-[32rem] flex-col">
            <ChatWidget
              chatbotId={chatbot.id}
              loadingMessages={chatbot.loading_messages ?? undefined}
              showLoadingSteps={chatbot.show_loading_steps}
            />
          </div>
        </TabSection>
      )}
    </div>
  );
}
