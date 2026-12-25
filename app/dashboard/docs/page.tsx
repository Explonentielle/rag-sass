import Link from 'next/link';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { logQueryError } from '@/lib/supabaseResult';
import { CopyableCode } from '@/components/ui/CopyableCode';
import { Card } from '@/components/ui/Card';
import PageSections from '@/components/PageSections';
import ReplayOnboardingButton from '@/components/ReplayOnboardingButton';
import { OVERAGE_PRICE, PLAN_DAILY_PUBLIC_LIMITS, PLAN_DOCUMENT_LIMITS, PLAN_LABELS, PLAN_LIMITS, PLAN_ORDER, VISITOR_DAILY_QUESTION_LIMIT } from '@/lib/billing/plans';
import { Eyebrow, SectionHeading } from '@/components/ui/Page';

// Guide d'utilisation du produit (Aide > Documentation). Les sections sont
// reprises dans le sous-menu de la barre latérale, qui tient lieu de sommaire.
const SECTIONS = [
  { id: 'demarrer', label: 'Démarrer' },
  { id: 'corpus', label: 'Corpus et modèles' },
  { id: 'connaissances', label: 'Connaissances' },
  { id: 'comportement', label: 'Comportement' },
  { id: 'widget', label: 'Intégrer le widget' },
  { id: 'prospects', label: 'Prospects et rendez-vous' },
  { id: 'taches', label: 'Actions et rappels' },
  { id: 'documents-generes', label: 'Documents générés' },
  { id: 'connecteurs', label: 'Connecteurs' },
  { id: 'credits', label: 'Crédits et paliers' },
  { id: 'donnees', label: 'Sécurité et données' },
  { id: 'depannage', label: 'Dépannage' },
];

function Code({ children }: { children: string }) {
  return <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.8em] text-slate-800">{children}</code>;
}

function CodeBlock({ children }: { children: string }) {
  return <CopyableCode code={children} />;
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 space-y-4">
      <SectionHeading title={title} description={intro} size="lg" />
      {children}
    </section>
  );
}

function Item({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h3 className="font-display font-bold text-slate-900">{title}</h3>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-600">{children}</div>
    </Card>
  );
}

export default async function DocsPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ visite?: string }> }) {
  const searchParams = await searchParamsPromise;
  const org = await getCurrentOrg();

  // Replay de la visite guidée : seuls les chatbots de site conviennent (la
  // dernière étape montre un code d'intégration public).
  let existingChatbots: { id: string; name: string }[] = [];
  if (org) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('chatbots')
      .select('id, name')
      .eq('organization_id', org.id)
      .eq('use_case', 'site_widget')
      .order('created_at', { ascending: false });
    existingChatbots = logQueryError('docs_page.chatbots_failed', { organizationId: org.id }, data, error) ?? [];
  }

  // Adresse réelle de l'application dans les exemples de code.
  const host = (await headers()).get('host') ?? 'votre-domaine.com';
  const origin = process.env.APP_URL?.replace(/\/$/, '') ?? `https://${host}`;
  const sampleId = existingChatbots[0]?.id ?? 'ID_DU_CORPUS';

  return (
    <div className="space-y-10">
      <PageSections sections={SECTIONS} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <Eyebrow>Aide</Eyebrow>
          <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Documentation</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            Tout ce qu&apos;il faut savoir pour créer vos corpus, les nourrir, les publier sur votre site et faire
            travailler vos documents, vos notes vocales et vos actions à mener.
          </p>
        </div>
        {org && (
          <ReplayOnboardingButton
            organizationId={org.id}
            existingChatbots={existingChatbots}
            autoOpen={searchParams.visite === '1'}
          />
        )}
      </div>

      {/* Pas de sommaire dans la page : il doublait le sous-menu de la barre latérale. */}
      <div>
        <div className="min-w-0 space-y-14">
          <Section id="demarrer" title="Démarrer en trois étapes">
            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  n: '1',
                  t: 'Créer un corpus',
                  b: (
                    <>
                      Dans <Link href="/dashboard/chatbots" className="font-medium text-brand-700">Corpus</Link>, « Nouveau
                      corpus », puis un modèle : catalogue produits, site et FAQ, documents internes ou analyse de documents.
                    </>
                  ),
                },
                {
                  n: '2',
                  t: 'Ajouter des connaissances',
                  b: 'Onglet Connaissances : fichiers, pages de votre site, enregistrements vocaux ou import depuis un connecteur. L’indexation prend quelques minutes.',
                },
                {
                  n: '3',
                  t: 'Tester puis publier',
                  b: 'Posez vos questions dans l’onglet Tester ou Interroger. Pour un corpus public, réglez son apparence dans l’onglet Personnaliser, puis installez-le et mettez-le en ligne depuis l’onglet Installer.',
                },
              ].map((s) => (
                <Card key={s.n} className="p-5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-slate-900 font-display text-sm font-extrabold text-signal-400">
                    {s.n}
                  </span>
                  <h3 className="mt-3 font-display font-bold text-slate-900">{s.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.b}</p>
                </Card>
              ))}
            </div>
          </Section>

          <Section
            id="corpus"
            title="Corpus et modèles"
            intro="Un corpus réunit des documents et la façon d’y répondre. Le modèle choisi à la création ne fait que pré-régler ses fonctionnalités : tout se règle ensuite depuis sa page, onglet par onglet."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Catalogue produits">
                <p>Répond à vos clients à partir de votre catalogue (CSV, Excel, JSON, ou flux produits XML au format Google Merchant, en fichier ou par son adresse) : prix, caractéristiques, disponibilité, recherche par critères. À partir du palier Pro. Public, avec son widget pour votre site.</p>
              </Item>
              <Item title="Site et FAQ">
                <p>Répond aux visiteurs de votre site à partir de ses pages et de vos documents, qualifie les prospects, peut consulter votre agenda pour les demandes de rendez-vous. Public : ses documents sont consultables par vos visiteurs.</p>
              </Item>
              <Item title="Documents internes">
                <p>Pour vous ou votre équipe : documents internes, notes vocales, procédures. Peut relever les actions à mener dans vos enregistrements et rédiger des documents. Privé.</p>
              </Item>
              <Item title="Analyse de documents">
                <p>
                  Relève les informations clés de chaque pièce ajoutée et les exporte en CSV. Formats : facture, devis, bon de
                  commande, bon de livraison, note de frais, fiche de paie, contrat, planning, ou libre. Toujours privé.
                </p>
              </Item>
            </div>
            <Item title="Public ou privé">
              <p>
                Onglet Réglages, puis Général. Un corpus privé n’est accessible qu’aux membres de votre organisation. Le passer en public
                permet de publier son widget ; c’est refusé s’il contient des enregistrements vocaux ou s’il s’agit d’un
                analyseur, pour protéger vos données internes.
              </p>
            </Item>
          </Section>

          <Section id="connaissances" title="Connaissances" intro="Tout ce que vous ajoutez sert de base aux réponses, qui citent leur source.">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Formats acceptés">
                <p>PDF (y compris scannés), images PNG, JPG et WebP, Word, Excel, CSV, texte et Markdown, pages web, et enregistrements audio (palier PME).</p>
              </Item>
              <Item title="Pages web">
                <p>Ajoutez une adresse, ou tout un site. Réglez l’actualisation automatique (quotidienne ou hebdomadaire) : une page n’est ré-indexée que si son contenu a changé. Bouton « Actualiser » pour forcer une relecture.</p>
              </Item>
              <Item title="Enregistrements vocaux">
                <p>Enregistrez une note vocale, un appel ou une réunion depuis le navigateur (corpus privés). L’audio est transcrit et devient interrogeable ; les actions mentionnées peuvent rejoindre votre suivi.</p>
              </Item>
              <Item title="Lecture approfondie par l’IA">
                <p>Pour les documents mal mis en forme (palier PME) : le contenu est nettoyé et structuré avant d’être indexé. Elle consomme des crédits selon la taille du document.</p>
              </Item>
              <Item title="Questions sur l’ensemble des documents">
                <p>Corpus Documents internes et Analyse de documents, à partir du palier Solo : pour un total ou un décompte sur toute une série (« combien de jours de maladie depuis mon embauche »), le chat lit chaque document concerné puis calcule. La réponse donne le détail par document. Une question de ce type consomme plusieurs crédits.</p>
              </Item>
              <Item title="Outils du corpus">
                <p>Onglet Réglages, puis Capacités, un interrupteur par outil : lecture de tous les documents, champs relevés (analyseur), calculs par période, dates et jours ouvrés, comparaison de deux documents, tableaux enregistrés dans la Bibliothèque, actions créées en lot après confirmation. Sous la réponse, « Détail des lectures et calculs » montre ce qui a été lu dans chaque document ; les questions suivantes s’en servent sans tout relire.</p>
              </Item>
            </div>
          </Section>

          <Section id="comportement" title="Comportement" intro="Onglet Réglages, puis Comportement (Champs à relever pour un analyseur) : le ton, le rôle et les règles que suivent toutes les réponses.">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Modèles de comportement">
                <p>
                  Chaque type de corpus propose des modèles adaptés (accueil, conseil et vente, support, assistant personnel,
                  analyse de pièces...). Complétez les passages entre crochets et ajustez le texte. Vos propres modèles
                  se gèrent dans Paramètres, Modèles.
                </p>
              </Item>
              <Item title="Sans documents">
                <p>Décochez « Répondre à partir de documents » et écrivez vos informations directement dans le texte (modèle « Fiche express »).</p>
              </Item>
              <Item title="Envoi d’emails">
                <p>Documents internes : dans Réglages, puis Comportement, le corpus peut vous transmettre une demande de rappel ou un message important. Corpus public : l’adresse de notification se règle dans Réglages, puis Prospects et intégrations, et sert aussi aux prospects qualifiés et aux fichiers reçus.</p>
              </Item>
              <Item title="Pendant la réponse">
                <p>Messages ou étapes affichés le temps que la réponse arrive. Documents internes : dans Réglages, puis Comportement, avec l’apparence du chat (nom, logo, accueil, questions proposées). Corpus public : dans l’onglet Personnaliser.</p>
              </Item>
            </div>
          </Section>

          <Section id="widget" title="Intégrer le widget sur votre site" intro="Pour un corpus public. L’onglet Installer de chaque corpus vous guide en trois étapes : bulle ou barre de recherche, adresse de votre site, puis le code prêt à copier, avec des pas à pas WordPress, Wix et Shopify et un message tout prêt pour votre webmaster. Ci-dessous, le code de votre premier corpus public.">
            <Item title="Bulle flottante (recommandé)">
              <p>
                Une ligne à coller avant <Code>{'</body>'}</Code>. Elle affiche une bulle en bas à droite qui s’ouvre sur le
                chat. Sa couleur se règle dans l’onglet Personnaliser ; <Code>data-primary-color</Code>, si vous l’ajoutez au code, passe avant.
              </p>
              <CodeBlock>{`<script
  src="${origin}/widget.js"
  data-chatbot-id="${sampleId}"
></script>`}</CodeBlock>
            </Item>
            <Item title="Barre de recherche dans une page">
              <p>
                Remplace le moteur de recherche de votre site : un champ posé dans la page (en-tête, page Recherche, catalogue), où le
                visiteur écrit sa demande en langage courant. La réponse et les fiches produit s’affichent juste en dessous, puis il peut
                affiner sa recherche. Collez le code à l’endroit voulu ; la barre prend toute la largeur de cet emplacement.
              </p>
              <CodeBlock>{`<div data-corpus-search></div>
<script
  src="${origin}/widget.js"
  data-chatbot-id="${sampleId}"
  data-mode="search"
  data-placeholder="Rechercher un produit ou poser une question"
></script>`}</CodeBlock>
              <p>
                <Code>data-placeholder</Code> (texte du champ) est facultatif. La bulle et la barre peuvent
                cohabiter sur une même page.
              </p>
            </Item>
            <Item title="Cadre intégré (iframe)">
              <p>Pour placer le chat où vous voulez, dans un panneau toujours visible par exemple.</p>
              <CodeBlock>{`<iframe
  src="${origin}/embed/${sampleId}"
  width="380"
  height="560"
  allow="microphone"
  style="border:none;"
></iframe>`}</CodeBlock>
              <p>L’attribut <code>allow=&quot;microphone&quot;</code> sert à la dictée vocale des visiteurs, si vous l’activez dans l’onglet Réglages, puis Capacités.</p>
            </Item>
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Sites autorisés">
                <p>Étape 2 de l’onglet Installer : tapez l’adresse de votre site, la version avec « www » est ajoutée d’elle-même. Ailleurs, le navigateur bloque le widget et l’API refuse les appels.</p>
              </Item>
              <Item title="Apparence">
                <p>Onglet Personnaliser, avec un aperçu qui change pendant que vous réglez : nom, logo, couleur, message d’accueil, questions proposées, bulle d’invitation, messages d’attente. La mention « Propulsé par Corpus.ai » disparaît à partir du palier Pro.</p>
              </Item>
              <Item title="Fichiers des visiteurs">
                <p>Onglet Réglages, puis Capacités, comme la dictée et les fiches produit : les visiteurs peuvent joindre un document ; à partir du palier PME, le corpus le lit pour leur répondre.</p>
              </Item>
              <Item title="Statistiques">
                <p>Questions par jour, questions restées sans réponse (à compléter dans vos documents), réponses jugées pas utiles. Pour un corpus Documents internes, statistiques et conversations sont réunies dans l’onglet Historique.</p>
              </Item>
            </div>
          </Section>

          <Section id="prospects" title="Prospects et rendez-vous">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Qualification">
                <p>Onglet Réglages, puis Prospects et intégrations, « Repérer les visiteurs intéressés » : le widget pose quelques questions aux visiteurs intéressés, note le prospect (chaud, tiède, froid) et vous prévient par email. Lien de prise de rendez-vous facultatif.</p>
              </Item>
              <Item title="Rendez-vous avec votre agenda">
                <p>Onglet Réglages, puis Capacités, une fois Google Agenda ou Outlook connecté : le widget vérifie qu’un créneau est libre, puis vous transmet la demande (par email et dans vos actions) ou, si vous l’avez choisi et que le compte l’autorise, réserve directement dans votre agenda et invite le visiteur. Il propose lui-même des créneaux seulement si l’option est activée (palier PME). En semaine, de 9h à 18h.</p>
              </Item>
            </div>
            <Item title="Webhook vers votre CRM (palier PME)">
              <p>
                Chaque prospect qualifié (<Code>lead.qualified</Code>) ou demande de rappel (<Code>contact.requested</Code>)
                est envoyé en <Code>POST</Code> JSON à votre adresse. Le bouton « Envoyer un test » émet <Code>test.ping</Code>.
                En-têtes : <Code>X-Corpus-Event</Code>, <Code>X-Corpus-Delivery</Code>, <Code>X-Corpus-Timestamp</Code>,{' '}
                <Code>X-Corpus-Signature</Code>.
              </p>
              <p>
                La signature vaut <Code>sha256=</Code> suivi du HMAC-SHA256 de <Code>timestamp.corps</Code>, calculé avec le
                secret affiché dans l’onglet. Vérifiez-la sur le corps brut, en temps constant, et rejetez les envois de plus
                de 5 minutes.
              </p>
              <CodeBlock>{`import { createHmac, timingSafeEqual } from 'crypto';

function isValid(secret, timestamp, rawBody, header) {
  const expected = 'sha256=' + createHmac('sha256', secret)
    .update(\`\${timestamp}.\${rawBody}\`).digest('hex');
  return header.length === expected.length
    && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}`}</CodeBlock>
            </Item>
          </Section>

          <Section id="taches" title="Actions et rappels">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Ajouter des actions">
                <p>Page Actions : rendez-vous à planifier, relances, livrables. Écrivez ou dictez en langage naturel, plusieurs actions à la fois. Date, heure, priorité et rappel sont repérés pour vous, à relire avant d’enregistrer.</p>
              </Item>
              <Item title="Rappels par email">
                <p>À l’échéance, une heure avant ou la veille, envoyés à la personne qui a créé l’action (ou à l’adresse réglée sur le corpus d’origine). Un résumé des retards part chaque matin.</p>
              </Item>
              <Item title="Depuis vos enregistrements">
                <p>Activez « Relever les actions des enregistrements vocaux » dans l’onglet Réglages, puis Capacités, d’un corpus Documents internes : les actions mentionnées rejoignent la page Actions.</p>
              </Item>
              <Item title="En document">
                <p>« Exporter la liste en document » crée un document à télécharger ou à envoyer.</p>
              </Item>
            </div>
          </Section>

          <Section id="documents-generes" title="Documents générés" intro="Depuis le chat d’un corpus Documents internes : le lien du document enregistré est donné dans la réponse.">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Créer un document">
                <p>Décrivez-le (avec un corpus comme source si besoin), partez de vos actions en cours, ou demandez-le dans le chat d’un corpus Documents internes : il rédige d’abord le texte, puis propose de l’enregistrer. Avec Notion connecté, choisissez une page comme modèle : le document en reprend les sections.</p>
              </Item>
              <Item title="Exporter et envoyer">
                <p>Téléchargement en PDF ou Word ; envoi par email maintenant ou à une date planifiée, à 5 destinataires au plus ; enregistrement dans Google Drive, OneDrive ou Dropbox (dossier « Corpus.ai »), ou en page Notion.</p>
              </Item>
              <Item title="Mémoire d’un corpus">
                <p>Ajouté à la mémoire, le document devient une source du corpus, mise à jour quand vous le modifiez.</p>
              </Item>
              <Item title="Automatismes">
                <p>Réglages, puis Capacités : activer ou couper la création de documents, ajout automatique à la mémoire, envoi automatique à une adresse.</p>
              </Item>
            </div>
          </Section>

          <Section id="connecteurs" title="Connecteurs" intro="Page Connecteurs, à partir du palier Solo. Un compte connecté sert à toute l’organisation ; pour chacun, un administrateur choisit ses droits.">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Fichiers">
                <p>Google Drive, OneDrive, Dropbox et pages Notion : importez depuis l’onglet Connaissances. Les originaux sont relus chaque jour et ré-indexés quand ils changent. Seuls les fichiers ou pages que vous choisissez sont accessibles.</p>
              </Item>
              <Item title="Enregistrer">
                <p>Avec le droit « Enregistrer », vos documents générés vont dans un dossier « Corpus.ai » de Drive, OneDrive ou Dropbox, ou deviennent des pages Notion dans la page ou la base de votre choix.</p>
              </Item>
              <Item title="Agendas">
                <p>Google Agenda et Outlook : « Consulter les disponibilités » lit seulement les horaires occupés, jamais le contenu de vos rendez-vous.</p>
              </Item>
              <Item title="Rendez-vous">
                <p>Avec « Créer des rendez-vous » : le widget peut réserver directement, une action datée s’ajoute à l’agenda d’un clic, et un corpus Documents internes crée un événement à votre demande, après confirmation.</p>
              </Item>
            </div>
            <Item title="API pour votre propre programme">
              <p>
                Avec une clé créée dans la page Connecteurs (lecture seule suffisante), envoyée dans l’en-tête <Code>Authorization: Bearer corpus_…</Code> :{' '}
                <Code>GET /api/v1/corpora</Code> liste vos corpus, <Code>POST /api/v1/search</Code> renvoie des extraits (<Code>query</Code>,{' '}
                <Code>corpus_id</Code>), <Code>POST /api/v1/answer</Code> une réponse rédigée (<Code>question</Code>, <Code>corpus_id</Code>).
              </p>
              <CodeBlock>{`curl ${origin}/api/v1/search \\\n  -H "Authorization: Bearer corpus_…" \\\n  -H "Content-Type: application/json" \\\n  -d '{"corpus_id":"…","query":"votre question"}'`}</CodeBlock>
              <p>Gardez la clé sur votre serveur, jamais dans une page web. Une recherche ou une réponse consomme des crédits comme une question.</p>
            </Item>
            <p className="text-sm text-slate-600">
              Retirer un droit s’applique tout de suite ; en ajouter un vous renvoie vers l’écran du fournisseur pour le confirmer.
            </p>
            <p className="text-sm text-slate-600">
              Déconnecter un compte révoque l’accès : les documents déjà importés restent, mais ne sont plus mis à jour.
            </p>
          </Section>

          <Section id="credits" title="Crédits et paliers" intro="Chaque palier inclut des crédits par mois. 1 crédit couvre environ 2,5 questions courantes ; les questions sur de longs documents, l’analyse, l’indexation assistée et la rédaction de documents en consomment davantage.">
            <Card className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Palier</th>
                    <th className="px-5 py-3 font-medium">Crédits / mois</th>
                    <th className="px-5 py-3 font-medium">Documents</th>
                    <th className="px-5 py-3 font-medium">Widget public</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {PLAN_ORDER.map((p) => (
                    <tr key={p}>
                      <td className="px-5 py-3 font-medium text-slate-900">{PLAN_LABELS[p]}</td>
                      <td className="px-5 py-3">{PLAN_LIMITS[p] === null ? 'Sur devis' : PLAN_LIMITS[p]!.toLocaleString('fr-FR')}</td>
                      <td className="px-5 py-3">{PLAN_DOCUMENT_LIMITS[p] === null ? 'Sans limite' : PLAN_DOCUMENT_LIMITS[p]!.toLocaleString('fr-FR')}</td>
                      <td className="px-5 py-3">
                        {PLAN_DAILY_PUBLIC_LIMITS[p] === null ? 'Selon le quota' : `${PLAN_DAILY_PUBLIC_LIMITS[p]} crédits par jour`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <p className="text-sm leading-relaxed text-slate-600">
              Une jauge (Accueil, Paramètres) et des emails à 80 % et 100 % vous préviennent. Au-delà, choisissez dans les
              Paramètres entre l’arrêt des réponses jusqu’au mois suivant et le débit automatique ({OVERAGE_PRICE} les 100 crédits).
              Chaque visiteur du widget est limité à {VISITOR_DAILY_QUESTION_LIMIT} questions par jour. La transcription
              audio a son propre quota en minutes (300 en PME).
            </p>
          </Section>

          <Section id="donnees" title="Sécurité et données">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Isolation">
                <p>Chaque organisation est cloisonnée : aucune autre ne peut voir vos documents, conversations ou actions. Vos documents ne servent jamais à entraîner un modèle.</p>
              </Item>
              <Item title="Chiffrement">
                <p>Les messages, les fichiers reçus et les jetons des comptes connectés sont chiffrés.</p>
              </Item>
              <Item title="Conversations">
                <p>Retrouvez et supprimez la conversation d’un visiteur à sa demande depuis l’onglet Suivi, puis Conversations (RGPD).</p>
              </Item>
              <Item title="Abus">
                <p>Limites par visiteur et par jour, blocage temporaire des adresses abusives, sites autorisés pour le widget.</p>
              </Item>
            </div>
          </Section>

          <Section id="depannage" title="Dépannage">
            <div className="grid gap-4 md:grid-cols-2">
              <Item title="Un document est en erreur">
                <p>Vérifiez qu’il contient du texte lisible (ou une image nette pour un scan). Supprimez-le et ajoutez-le à nouveau ; les PDF protégés par mot de passe ne sont pas lus.</p>
              </Item>
              <Item title="Le widget n’apparaît pas">
                <p>Le corpus doit être public (onglet Réglages, puis Général) et l’assistant en ligne (onglet Installer, « Mettre en ligne »), et votre site indiqué à l’étape 2 de ce même onglet.</p>
              </Item>
              <Item title="Le corpus ne répond plus">
                <p>Quota de crédits atteint : voyez la jauge dans les Paramètres, changez de palier ou activez le débit automatique.</p>
              </Item>
              <Item title="Une panne ?">
                <p>
                  La page{' '}
                  <Link href="/etat" className="font-medium text-brand-700 hover:text-brand-800">
                    État du service
                  </Link>{' '}
                  dit si l’application, les réponses et les imports fonctionnent.
                </p>
              </Item>
              <Item title="Les emails n’arrivent pas">
                <p>Regardez dans les indésirables, et vérifiez les adresses du corpus : notification dans l’onglet Réglages, puis Prospects et intégrations (corpus public) ou Comportement (Documents internes) ; rappel des actions dans Réglages, puis Capacités.</p>
              </Item>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
