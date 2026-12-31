import Link from 'next/link';
import CorpusCoverForm from '@/components/CorpusCoverForm';
import CorpusNameForm from '@/components/CorpusNameForm';
import DeleteChatbotSection from '@/components/DeleteChatbotSection';
import { Card } from '@/components/ui/Card';
import { CORPUS_TYPE_LABELS, corpusKind, corpusTypeOf, DOCUMENT_FORMAT_LABELS, knowledgeSections } from '@/lib/ai/corpusModels';
import CorpusSectionsForm from '@/components/CorpusSectionsForm';
import CorpusTypeSelect from '@/components/CorpusTypeSelect';
import VisibilitySwitch from '@/components/VisibilitySwitch';
import { visibilityOf } from '@/lib/chat/corpusVisibility';
import { InfoTip } from '@/components/ui/InfoTip';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { coverUrl } from '@/lib/dashboard/corpusCover';
import { demoPhoto } from '@/lib/landing/shops';
import { createClient } from '@/lib/supabase/server';
import { TabSection, type TabProps } from './shared';

export default async function SettingsTab({ chatbot }: TabProps) {
  const kind = corpusKind(chatbot.use_case);
  const type = corpusTypeOf(chatbot);
  const supabase = await createClient();

  return (
    <div className="space-y-10">
      <TabSection title="Identité">
        <CorpusNameForm chatbotId={chatbot.id} initialName={chatbot.name} />
        {/* Colonne absente avant la migration 0084 : le réglage n'est pas montré. */}
        {chatbot.cover !== undefined && (
          <CorpusCoverForm
            chatbotId={chatbot.id}
            type={type}
            initialPhoto={coverUrl(chatbot.id, chatbot.cover, (path) => getLogoPublicUrl(supabase, path)) ?? demoPhoto(chatbot.id)}
          />
        )}
        <Card className="divide-y divide-slate-100 text-sm">
          <div className="flex flex-wrap justify-between gap-2 px-5 py-3">
            <span className="text-slate-500">
              <span className="flex items-center">
                Type de corpus
                <InfoTip label="Type de corpus">
                  À quoi il sert : catalogue produits, site et FAQ, documents internes… Le type choisit les rubriques montrées dans
                  l’onglet Connaissances. En changer ne supprime aucun document et ne change pas qui peut l’interroger.
                </InfoTip>
              </span>
              <span className="block text-xs text-slate-500">Choisit les rubriques affichées, rien d’autre.</span>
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
                Choisissez « Site et FAQ » ou « Catalogue produits » dans « Type de corpus », ou rendez-le privé dans « Pour qui est ce corpus ? ».
              </p>
            )}
            {kind === 'equipe' && (type === 'site' || type === 'catalogue') && (
              <p className="basis-full text-xs text-brass-700">
                Ce corpus est privé : son widget ne pourra être publié qu’une fois le corpus rendu public, dans « Pour qui est ce corpus ? ».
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
          description="Les rubriques visibles dans l’onglet Connaissances."
          help="Masquez ce qui ne vous sert pas, par exemple les enregistrements vocaux. Décocher ne supprime rien : les rubriques masquées restent accessibles par « Afficher tous les réglages » dans l’onglet Connaissances."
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
            : 'Les visiteurs de votre site, ou seulement votre équipe.'
        }
        help={
          kind === 'analyse'
            ? undefined
            : 'Public : il répond aux visiteurs, une fois installé et mis en ligne dans l’onglet Installer ; n’y mettez que des documents que tout le monde peut lire. Privé : seuls les membres de votre organisation l’interrogent. Le choix change aussi les onglets du corpus.'
        }
      >
        {kind !== 'analyse' && <VisibilitySwitch chatbotId={chatbot.id} initialValue={visibilityOf(chatbot.use_case)} />}
      </TabSection>

      <TabSection
        title="Dans vos assistants IA"
        description="Avancé, facultatif : interroger ce corpus depuis Claude, Cursor ou n8n."
        help="Si vous utilisez déjà un assistant comme Claude, il peut chercher dans ce corpus et lire ses documents. Une clé créée dans la page Connecteurs lui donne accès, avec les droits que vous choisissez. Votre widget n’en a pas besoin."
      >
        <p className="text-sm">
          <Link href="/dashboard/connecteurs#assistants-ia" className="font-medium text-brand-700 hover:text-brand-800">
            Brancher un assistant IA →
          </Link>
        </p>
      </TabSection>

      <TabSection title="Supprimer ce corpus">
        <DeleteChatbotSection chatbotId={chatbot.id} chatbotName={chatbot.name} />
      </TabSection>
    </div>
  );
}
