import Link from 'next/link';
import CorpusNameForm from '@/components/CorpusNameForm';
import DeleteChatbotSection from '@/components/DeleteChatbotSection';
import { Card } from '@/components/ui/Card';
import { CORPUS_TYPE_LABELS, corpusKind, corpusTypeOf, DOCUMENT_FORMAT_LABELS, knowledgeSections } from '@/lib/ai/corpusModels';
import CorpusSectionsForm from '@/components/CorpusSectionsForm';
import CorpusTypeSelect from '@/components/CorpusTypeSelect';
import VisibilitySwitch from '@/components/VisibilitySwitch';
import { visibilityOf } from '@/lib/chat/corpusVisibility';
import { TabSection, type TabProps } from './shared';

export default function SettingsTab({ chatbot }: TabProps) {
  const kind = corpusKind(chatbot.use_case);
  const type = corpusTypeOf(chatbot);

  return (
    <div className="space-y-10">
      <TabSection title="Identité">
        <CorpusNameForm chatbotId={chatbot.id} initialName={chatbot.name} />
        <Card className="divide-y divide-slate-100 text-sm">
          <div className="flex flex-wrap justify-between gap-2 px-5 py-3">
            <span className="text-slate-500">
              Type de corpus
              <span className="block text-xs text-slate-500">Décide de ce que la page affiche ; ne touche ni aux documents ni à la visibilité.</span>
            </span>
            {type === 'analyse' ? (
              <span className="font-medium text-slate-900">{CORPUS_TYPE_LABELS[type]}</span>
            ) : (
              <CorpusTypeSelect chatbotId={chatbot.id} initialValue={type} />
            )}
          </div>
          {kind === 'analyse' && chatbot.document_format && (
            <div className="flex flex-wrap justify-between gap-2 px-5 py-3">
              <span className="text-slate-500">Type de documents</span>
              <span className="font-medium text-slate-900">{DOCUMENT_FORMAT_LABELS[chatbot.document_format]}</span>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-2 px-5 py-3">
            <span className="text-slate-500">Visibilité</span>
            <span className="font-medium text-slate-900">
              {kind !== 'site'
                ? 'Privé, équipe uniquement'
                : chatbot.is_public
                  ? 'Public, widget publié'
                  : 'Public, widget pas encore publié'}
            </span>
            {/* Le type ne règle que l'affichage, la visibilité l'accès des visiteurs : on signale quand ils se contredisent. */}
            {kind === 'site' && type === 'equipe' && (
              <p className="basis-full text-xs text-brass-700">
                Ce corpus est public, ses visiteurs peuvent l’interroger, alors que son type est « Documents internes ».
                Choisissez « Site et FAQ » ou « Catalogue produits » ci-dessus, ou rendez-le privé plus bas.
              </p>
            )}
            {kind === 'equipe' && (type === 'site' || type === 'catalogue') && (
              <p className="basis-full text-xs text-brass-700">
                Ce corpus est privé : son widget ne pourra être publié qu’une fois le corpus rendu public, plus bas.
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-5 py-3">
            <span className="text-slate-500">Créé le</span>
            <span className="font-medium text-slate-900">
              {new Date(chatbot.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>
        </Card>
      </TabSection>

      {type !== 'analyse' && (
        <TabSection
          title="Ce que la page affiche"
          description="Les sections de l’onglet Connaissances. Les autres restent accessibles par « Afficher tous les réglages » ; décocher ne supprime rien."
        >
          <Card className="p-5">
            <CorpusSectionsForm
              chatbotId={chatbot.id}
              initialSections={knowledgeSections(type, chatbot.sections ?? null)}
              typeSections={knowledgeSections(type)}
              isPublic={chatbot.use_case === 'site_widget'}
            />
          </Card>
        </TabSection>
      )}

      <TabSection
        title="Pour qui est ce corpus ?"
        description={
          kind === 'analyse'
            ? 'Un analyseur de documents contient des pièces internes : il reste toujours privé.'
            : 'Public : il répond aux visiteurs de votre site, une fois installé et mis en ligne dans l’onglet Installer. Privé : il ne sert que votre équipe. Changer change aussi les onglets du corpus.'
        }
      >
        {kind !== 'analyse' && <VisibilitySwitch chatbotId={chatbot.id} initialValue={visibilityOf(chatbot.use_case)} />}
      </TabSection>

      <TabSection
        title="Dans vos assistants IA"
        description="Claude, Cursor ou n8n peuvent chercher dans ce corpus et lire ses documents, avec une clé créée dans Connecteurs. Une clé en écriture peut aussi y ajouter des documents, si c'est un corpus Assistant."
      >
        <p className="text-sm">
          <Link href="/dashboard/connecteurs#assistants-ia" className="font-medium text-brand-700 hover:text-brand-800">
            Brancher un assistant IA →
          </Link>
        </p>
      </TabSection>

      <TabSection title="Zone de danger">
        <DeleteChatbotSection chatbotId={chatbot.id} chatbotName={chatbot.name} />
      </TabSection>
    </div>
  );
}
