import { OVERAGE_PRICE, PLAN_PRICES, PLAN_PRICE_LABELS, SETUP_FEE } from '@/lib/billing/plans';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, Card } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';

const LAST_UPDATED = '29 décembre 2026';
const CONTACT_EMAIL = 'adv.dev.france@gmail.com';
const CONTACT_PHONE = '07 44 84 79 92';
const APP_URL = 'https://rag-sass-seven.vercel.app';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-slate-600">{children}</div>
    </section>
  );
}

function DraftNotice() {
  return (
    <div className="mb-8 rounded-md border border-brass-200 bg-brass-50 px-4 py-3 text-sm text-brass-800">
      Document rédigé pour le pilote, pas un avis juridique. À faire relire par un professionnel
      du droit avant toute ouverture commerciale à grande échelle.
    </div>
  );
}

function MentionsLegales() {
  return (
    <>
      <Section title="Éditeur">
        <p>Le site et l'application Corpus.ai sont édités par :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Alexandre DE BONNIÈRES, entrepreneur individuel (micro-entreprise)</li>
          <li>SIREN : 820 451 656</li>
          <li>SIRET : 820 451 656 00012</li>
          <li>Adresse : 53 cours du Docteur Long, 69003 Lyon, France</li>
          <li>
            Numéro de TVA intracommunautaire : non applicable, franchise en base de TVA (art. 293
            B du Code général des impôts)
          </li>
          <li>
            Email de contact : <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </li>
          <li>Téléphone : {CONTACT_PHONE}</li>
        </ul>
        <p>Directeur de la publication : Alexandre DE BONNIÈRES.</p>
      </Section>

      <Section title="Hébergement">
        <p>L'application est hébergée par :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Vercel Inc.</li>
          <li>440 N Barranca Ave #4133, Covina, CA 91723, États-Unis</li>
          <li>
            <a href="https://vercel.com" target="_blank" rel="noopener noreferrer">
              vercel.com
            </a>
          </li>
        </ul>
      </Section>

      <Section title="Propriété intellectuelle">
        <p>
          L'ensemble des éléments techniques, graphiques et textuels du site et de l'application
          Corpus.ai (hors contenus et documents déposés par les clients) est la propriété de
          l'éditeur, sauf mention contraire. Toute reproduction ou représentation totale ou
          partielle sans autorisation préalable est interdite.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Pour toute question relative au site ou à l'application, écrire à{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
    </>
  );
}

function CGU() {
  return (
    <>
      <Section title="1. Objet">
        <p>
          Corpus.ai (« le Service ») est une application permettant de créer des corpus : des assistants fondés
          sur l'intelligence artificielle, capables de répondre à partir de documents fournis par
          le client. Les présentes conditions générales d'utilisation et de vente (« CGU »)
          régissent l'accès et l'usage du Service par tout utilisateur créant un compte (« le
          Client »), ainsi que les conditions de souscription aux offres payantes.
        </p>
        <p>
          L'éditeur du Service est identifié dans les{' '}
          <Link href="/legal/mentions-legales">mentions légales</Link>.
        </p>
      </Section>

      <Section title="2. Acceptation">
        <p>
          La création d'un compte sur {APP_URL} vaut acceptation pleine et entière des présentes
          CGU. Le Client s'engage à fournir des informations exactes et à utiliser le Service
          conformément à sa destination et à la réglementation en vigueur.
        </p>
      </Section>

      <Section title="3. Offres et tarifs">
        <p>Le Service propose les paliers suivants. TVA non applicable (art. 293 B du CGI) : le prix indiqué est le prix payé.</p>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="py-1.5 pr-3 font-medium text-slate-700">Palier</th>
              <th className="py-1.5 pr-3 font-medium text-slate-700">Prix</th>
              <th className="py-1.5 font-medium text-slate-700">Inclus</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">Gratuit</td>
              <td className="py-1.5 pr-3">0 €</td>
              <td className="py-1.5">30 crédits / mois, dont 5 par jour au plus via le widget public (environ 12 questions)</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">Solo</td>
              <td className="py-1.5 pr-3">{PLAN_PRICE_LABELS.solo}</td>
              <td className="py-1.5">400 crédits / mois</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">Pro</td>
              <td className="py-1.5 pr-3">{PLAN_PRICE_LABELS.pro}</td>
              <td className="py-1.5">1 000 crédits / mois</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">PME</td>
              <td className="py-1.5 pr-3">{PLAN_PRICE_LABELS.pme}</td>
              <td className="py-1.5">3 000 crédits / mois, 300 minutes de transcription</td>
            </tr>
            <tr>
              <td className="py-1.5 pr-3">Métier</td>
              <td className="py-1.5 pr-3">À partir de {PLAN_PRICES.metier} / mois ; sur devis pour une demande sur mesure</td>
              <td className="py-1.5">Volume et intégrations à définir</td>
            </tr>
          </tbody>
        </table>
        <p>
          Une prestation facultative de mise en route est proposée au prix de {SETUP_FEE}, payable une seule
          fois : import du catalogue du Client, réglage de l'assistant et installation sur son site. Elle est
          commandée et facturée séparément de l'abonnement.
        </p>
        <p>
          Un crédit couvre environ 2,5 questions courantes posées à un assistant. Une question
          s'appuyant sur de longs documents, l'analyse ou l'indexation assistée d'un document
          consomment un nombre de crédits proportionnel au volume de texte traité. La
          consommation est visible à tout moment dans l'espace du Client. Au-delà du quota
          mensuel, le Client choisit entre la suspension des réponses jusqu'au mois suivant et
          la facturation des crédits supplémentaires, {OVERAGE_PRICE} par tranche de 100.
        </p>
        <p>
          Ces tarifs sont indicatifs pour la phase pilote et susceptibles d'évoluer. Toute
          modification de tarif applicable à un abonnement en cours sera communiquée au Client
          avec un préavis raisonnable avant son entrée en vigueur.
        </p>
      </Section>

      <Section title="4. Paiement">
        <p>
          Le paiement des offres Solo, Pro et PME s'effectue par carte bancaire via Stripe, prestataire
          de paiement tiers. L'abonnement donne lieu à un prélèvement mensuel automatique et
          récurrent tant qu'il n'a pas été résilié. Le Client peut activer, dans ses paramètres, le
          débit automatique des crédits consommés au-delà de son quota inclus, sur le moyen de
          paiement déjà enregistré.
        </p>
      </Section>

      <Section title="5. Durée et résiliation">
        <p>
          L'abonnement est sans engagement de durée. Le Client peut le résilier à tout moment
          depuis le portail de gestion d'abonnement accessible dans son espace Corpus.ai. La
          résiliation prend effet à la fin de la période déjà payée : le mois en cours reste dû
          dans son intégralité et aucun remboursement au prorata n'est effectué pour la période
          déjà entamée.
        </p>
      </Section>

      <Section title="6. Droit de rétractation">
        <p>
          Le Service s'adresse à des professionnels agissant dans le cadre de leur activité, pour
          lesquels le droit de rétractation du Code de la consommation ne s'applique pas. Si un
          Client non professionnel venait à souscrire, il reconnaît, en accédant au Service
          immédiatement après paiement, renoncer expressément à son droit de rétractation pour un
          service numérique pleinement exécuté avant la fin du délai légal de 14 jours
          (art. L221-28 du Code de la consommation).
        </p>
      </Section>

      <Section title="7. Disponibilité et responsabilité">
        <p>
          L'éditeur met en œuvre des moyens raisonnables pour assurer la disponibilité et le bon
          fonctionnement du Service, sans garantie de disponibilité continue (maintenance,
          incidents techniques, dépendance à des services tiers).
        </p>
        <p>
          Les réponses générées par l'intelligence artificielle du Service sont produites
          automatiquement à partir des documents fournis par le Client et peuvent, comme tout
          système d'IA générative, contenir des erreurs, approximations ou omissions. Le Client
          reste responsable de la vérification des réponses avant toute utilisation dans un
          contexte sensible (juridique, médical, financier).
        </p>
        <p>
          La responsabilité de l'éditeur, en cas de faute prouvée, est limitée aux sommes versées
          par le Client au titre de son abonnement au cours des douze derniers mois. Les dommages
          indirects (perte d'exploitation, perte de données, préjudice commercial) sont exclus.
        </p>
      </Section>

      <Section title="8. Propriété des contenus">
        <p>
          Le Client reste pleinement propriétaire des documents et données qu'il dépose sur le
          Service. L'éditeur ne les utilise que pour fournir le Service au Client et ne les
          réutilise à aucune autre fin (notamment pas pour entraîner un modèle d'intelligence
          artificielle). L'éditeur reste propriétaire du code, de la plateforme et de la marque
          Corpus.ai.
        </p>
        <p>
          L'éditeur suit des statistiques de fonctionnement sans contenu (nombre de questions, part
          des questions restées sans réponse, consommation, erreurs). Il ne lit le texte des
          questions restées sans réponse d'un corpus que si le Client l'y autorise, dans les
          paramètres de son organisation, pour l'aider à compléter ses contenus ; chaque
          consultation est enregistrée et l'autorisation peut être retirée à tout moment.
        </p>
      </Section>

      <Section title="9. Données personnelles">
        <p>
          Le traitement des données personnelles est décrit dans la{' '}
          <Link href="/legal/confidentialite">politique de confidentialité</Link>.
        </p>
      </Section>

      <Section title="10. Droit applicable et litiges">
        <p>
          Les présentes CGU sont soumises au droit français. En cas de litige, les parties
          rechercheront une solution amiable avant toute action judiciaire ; à défaut, les
          tribunaux français compétents seront saisis.
        </p>
      </Section>
    </>
  );
}

function Confidentialite() {
  return (
    <>
      <Section title="1. Responsable de traitement">
        <p>
          Le responsable du traitement des données personnelles collectées via Corpus.ai est
          identifié dans les <Link href="/legal/mentions-legales">mentions légales</Link>. Pour
          toute question, contact : <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>

      <Section title="2. Données collectées">
        <ul className="list-disc space-y-1 pl-5">
          <li>Données de compte : email, mot de passe (géré par le prestataire d'authentification), nom de l'organisation.</li>
          <li>Documents déposés par le Client pour alimenter ses corpus.</li>
          <li>Conversations échangées entre les corpus et leurs utilisateurs ou visiteurs (contenu des messages, horodatage).</li>
          <li>Démo sur mesure : adresse email vérifiée par un code, description du métier et accord éventuel pour être recontacté.</li>
          <li>Identifiant anonyme de visiteur pour les corpus publics (sans compte), stocké côté navigateur.</li>
          <li>
            Voix dictée au micro, quand l&apos;utilisateur ou le visiteur choisit de dicter un message (option activée par le
            Client pour son widget) : l&apos;enregistrement est transmis pour transcription puis supprimé, seul le texte obtenu
            est conservé comme un message écrit.
          </li>
        </ul>
      </Section>

      <Section title="3. Finalités et bases légales">
        <ul className="list-disc space-y-1 pl-5">
          <li>Fourniture du Service et gestion du compte : exécution du contrat.</li>
          <li>
            Démo sur mesure : l&apos;adresse email sert à ouvrir la démo et à limiter les abus (mesures prises à la demande de la
            personne et intérêt légitime de l&apos;éditeur). Elle ne sert à recontacter la personne que si elle l&apos;a accepté
            (consentement, retirable à tout moment en écrivant à l&apos;éditeur).
          </li>
          <li>Facturation des offres payantes : exécution du contrat et obligations légales comptables.</li>
          <li>Support et amélioration du Service : intérêt légitime de l'éditeur. Ce suivi porte sur des chiffres sans contenu (nombre de questions, part restée sans réponse, consommation, erreurs).</li>
          <li>
            Aide à la complétion des corpus : le support de l&apos;éditeur lit le texte des questions restées sans réponse
            d&apos;un corpus seulement si le Client l&apos;y a autorisé dans les paramètres de son organisation (instruction du
            Client, responsable de ce traitement pour ses visiteurs). Ni les réponses, ni les conversations entières, ni les
            fichiers ne sont consultés ; chaque consultation est enregistrée, et l&apos;autorisation peut être retirée à tout
            moment.
          </li>
        </ul>
      </Section>

      <Section title="4. Destinataires et sous-traitants">
        <p>Les données sont traitées par les prestataires techniques suivants :</p>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="py-1.5 pr-3 font-medium text-slate-700">Prestataire</th>
              <th className="py-1.5 pr-3 font-medium text-slate-700">Rôle</th>
              <th className="py-1.5 font-medium text-slate-700">Localisation</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">Supabase</td>
              <td className="py-1.5 pr-3">Base de données, authentification, stockage de fichiers</td>
              <td className="py-1.5">Union européenne (Paris)</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">OpenAI</td>
              <td className="py-1.5 pr-3">Génération des réponses et des embeddings, transcription des dictées</td>
              <td className="py-1.5">États-Unis (clauses contractuelles types)</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">Stripe</td>
              <td className="py-1.5 pr-3">Traitement des paiements et abonnements</td>
              <td className="py-1.5">Union européenne / États-Unis (clauses contractuelles types)</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">OVH</td>
              <td className="py-1.5 pr-3">Hébergement du moteur de recherche documentaire, de l'OCR et de l'import des catalogues</td>
              <td className="py-1.5">Canada (décision d&apos;adéquation de la Commission européenne)</td>
            </tr>
            <tr className="border-b border-slate-100">
              <td className="py-1.5 pr-3">Vercel</td>
              <td className="py-1.5 pr-3">Hébergement de l&apos;application (aucune donnée conservée, journaux techniques)</td>
              <td className="py-1.5">Traitements exécutés dans l&apos;Union européenne (Paris) ; société établie aux États-Unis (clauses contractuelles types)</td>
            </tr>
            <tr>
              <td className="py-1.5 pr-3">Resend</td>
              <td className="py-1.5 pr-3">Envoi des emails : code et avis de création d&apos;une démo sur mesure, invitations, notifications de prospects et demandes de rappel (avec les coordonnées et fichiers transmis par le visiteur), rappels, alertes de consommation</td>
              <td className="py-1.5">États-Unis (clauses contractuelles types)</td>
            </tr>
          </tbody>
        </table>
        <p>
          Si le Client connecte un compte Google, Microsoft, Dropbox ou Notion, Corpus.ai accède uniquement aux fichiers,
          pages et agendas qu&apos;il choisit, auprès de ces fournisseurs (établis aux États-Unis), pour les importer ou
          y enregistrer ce qu&apos;il demande. Les outils d&apos;intelligence artificielle que le Client branche lui-même par
          clé d&apos;accès sont choisis et contrôlés par lui.
        </p>
      </Section>

      <Section title="5. Durées de conservation">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Démo sur mesure : la démo et ses conversations sont effacées sous 48 heures ; l&apos;adresse email et la description reçues
            par l&apos;éditeur sont supprimées sous 3 mois, ou 3 ans après le dernier contact si la personne a accepté d&apos;être
            recontactée.
          </li>
          <li>Compte utilisateur : pendant toute la durée de vie du compte.</li>
          <li>Conversations : 90 jours après la dernière activité, purgées automatiquement ; une conversation supprimée reste 30 jours dans la corbeille, sauf suppression définitive immédiate.</li>
          <li>Fichiers envoyés par les visiteurs : supprimés avec leur conversation.</li>
          <li>
            Prospects (coordonnées et besoin d&apos;un visiteur) : supprimés avec leur conversation. Ceux que le Client a marqués
            « Contacté » ou « Client » sont conservés au-delà des 90 jours, et supprimés 3 ans après la dernière modification de leur
            fiche. Le Client peut les supprimer à tout moment.
          </li>
          <li>Documents déposés : pendant toute la durée de vie du corpus auquel ils sont rattachés ; un document supprimé reste 30 jours dans la corbeille, sauf suppression définitive immédiate.</li>
          <li>Fichiers de catalogue importés : supprimés à la fin de l&apos;import (au plus tard 7 jours après un import abandonné).</li>
          <li>Journal des modifications faites par les outils d&apos;intelligence artificielle branchés par clé d&apos;accès : 90 jours.</li>
          <li>Journal des consultations des questions sans réponse par le support : pendant toute la durée de vie de l&apos;organisation.</li>
        </ul>
      </Section>

      <Section title="6. Transferts hors Union européenne">
        <p>
          Certains prestataires (OpenAI, Stripe pour une partie de ses traitements, Vercel, Resend, et
          les fournisseurs des comptes que le Client connecte) sont établis aux États-Unis. Ces transferts
          sont encadrés par les clauses contractuelles types de la Commission européenne. Le moteur de
          recherche documentaire, l&apos;OCR et l&apos;import des catalogues sont hébergés par OVH au Canada,
          pays qui bénéficie d&apos;une décision d&apos;adéquation de la Commission européenne ; leur
          déplacement vers un hébergement en France est prévu.
        </p>
      </Section>

      <Section title="7. Sécurité">
        <p>
          Le contenu des messages est chiffré (AES-256-GCM) avant stockage. L'isolation entre
          organisations clientes repose sur des règles d'accès au niveau de la base de données et
          du moteur de recherche documentaire.
        </p>
      </Section>

      <Section title="8. Cookies">
        <p>
          Le Service utilise uniquement des cookies strictement nécessaires à l'authentification
          et au fonctionnement du compte, exemptés de consentement préalable au titre de la
          réglementation applicable. Aucun cookie publicitaire ou de mesure d'audience tiers n'est
          déposé.
        </p>
      </Section>

      <Section title="9. Droits des personnes concernées">
        <p>
          Toute personne dispose d'un droit d'accès, de rectification, d'effacement, de
          portabilité, d'opposition et de limitation sur ses données personnelles. Ces droits
          s'exercent en écrivant à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, avec
          une réponse apportée dans un délai d'un mois.
        </p>
        <p>
          Toute personne peut également introduire une réclamation auprès de la Commission
          nationale de l'informatique et des libertés (CNIL, www.cnil.fr).
        </p>
      </Section>

      <Section title="10. Mise à jour">
        <p>
          Cette politique de confidentialité peut être mise à jour pour refléter une évolution du
          Service ou de la réglementation. Dernière mise à jour : {LAST_UPDATED}.
        </p>
      </Section>
    </>
  );
}

const PAGES: Record<string, { title: string; Content: () => React.ReactNode }> = {
  'mentions-legales': { title: 'Mentions légales', Content: MentionsLegales },
  confidentialite: { title: 'Politique de confidentialité', Content: Confidentialite },
  cgu: { title: "Conditions générales d'utilisation et de vente", Content: CGU },
};

export default async function LegalPage({ params: paramsPromise }: { params: Promise<{ slug: string }> }) {
  const params = await paramsPromise;
  const page = PAGES[params.slug];
  if (!page) notFound();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <Container className="flex h-16 items-center">
          <Link href="/">
            <Logo />
          </Link>
        </Container>
      </header>
      <Container className="max-w-2xl py-16">
        <h1 className="text-2xl font-semibold text-slate-900">{page.title}</h1>
        <p className="mt-1 text-xs text-slate-500">Dernière mise à jour : {LAST_UPDATED}</p>
        <Card className="mt-6 p-6">
          <DraftNotice />
          <page.Content />
        </Card>
      </Container>
    </div>
  );
}
