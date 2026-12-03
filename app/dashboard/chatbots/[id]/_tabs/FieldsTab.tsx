import { createClient } from '@/lib/supabase/server';
import SystemPromptEditor from '@/components/SystemPromptEditor';
import { Card } from '@/components/ui/Card';
import { DOCUMENT_FORMAT_FIELDS } from '@/lib/documents/documentFormatFields';
import { DOCUMENT_FORMAT_LABELS } from '@/lib/ai/corpusModels';
import { logQueryError } from '@/lib/supabaseResult';
import { TabSection, type TabProps } from './shared';

// Analyseur de documents : ce qui est relevé dans chaque pièce (selon son type
// de documents, lib/documents/documentFormatFields.ts), puis les consignes du chat de
// questions sur l'ensemble des documents.
export default async function FieldsTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('custom_templates')
    .select('id, label, template')
    .eq('organization_id', chatbot.organization_id)
    .order('created_at', { ascending: false });
  const customTemplates =
    logQueryError('corpus_fields.templates_failed', { organizationId: chatbot.organization_id }, data, error) ?? [];

  const format = chatbot.document_format ?? 'libre';
  const fields = DOCUMENT_FORMAT_FIELDS[format];

  return (
    <div className="space-y-10">
      <TabSection
        title="Champs relevés"
        description={`Pour chaque document ajouté, l'analyseur relève ces informations (type de documents : ${DOCUMENT_FORMAT_LABELS[format]}). Une information absente du document est notée « Non précisé ». Le type de documents se choisit à la création du corpus.`}
      >
        <Card className="p-5">
          {fields ? (
            <ol className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {fields.map((field, i) => (
                <li key={field} className="flex items-baseline gap-3">
                  <span className="w-5 flex-shrink-0 text-right text-xs tabular-nums text-slate-400">{i + 1}</span>
                  <span className="text-slate-800">{field}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-600">
              Format libre : l&apos;analyseur choisit lui-même, pour chaque document, jusqu&apos;à 15 informations utiles
              (références, dates, montants, parties…).
            </p>
          )}
        </Card>
      </TabSection>

      <TabSection
        title="Consignes des réponses"
        description="Le ton et les règles du chat « Poser une question sur ces documents », dans l'onglet Analyse."
      >
        <SystemPromptEditor
          chatbotId={chatbot.id}
          organizationId={chatbot.organization_id}
          initialValue={chatbot.system_prompt_template}
          initialUseDocuments={chatbot.use_documents}
          customTemplates={customTemplates}
          documentsToggle={false}
        />
      </TabSection>
    </div>
  );
}
