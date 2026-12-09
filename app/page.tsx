import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import styles from './landing.module.css';
import {
  PLAN_FEATURES,
  PLAN_LABELS,
  PLAN_LIMITS,
  PLAN_ORDER,
  PLAN_PRICES,
  PLAN_TAGLINES,
} from '@/lib/billing/plans';

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" width="1em" height="1em">
      <path
        fillRule="evenodd"
        d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
        clipRule="evenodd"
      />
    </svg>
  );
}

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

function DocIcon() {
  return (
    <svg {...iconProps}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  );
}

function LeadIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M16 11l2 2 4-4" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg {...iconProps} strokeWidth={2}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function PlugIcon() {
  return (
    <svg {...iconProps}>
      <path d="M9 2v6M15 2v6" />
      <path d="M6 8h12v3a6 6 0 0 1-12 0z" />
      <path d="M12 17v5" />
    </svg>
  );
}

interface Demo {
  sector: string;
  question: string;
  body: string;
  href: string | null;
}

// Démos publiques (corpus Site web, /embed/<id>) : section et liens masqués tant qu'aucune adresse n'est renseignée.
const DEMOS: Demo[] = [
  {
    sector: 'Voyage',
    question: 'Un séjour pour deux en Asie mi-février, autour de 3 000 € ?',
    body: 'Un catalogue de séjours et de circuits : destinations, durées, prix d’appel, ce qui est compris ou non.',
    href: null,
  },
  {
    sector: 'Matériaux du bâtiment',
    question: 'Ce rail est-il compatible avec mes montants de 48 ?',
    body: 'Un catalogue de négoce et ses fiches techniques : compatibilités, usages, conditionnements, délais.',
    href: null,
  },
];
const DEMOS_READY = DEMOS.some((d) => d.href);

function LogoMark() {
  return (
    <span className={styles.mark}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M7 2 H15 L20 7 V19 Q20 22 17 22 H7 Q4 22 4 19 V5 Q4 2 7 2 Z" fill="currentColor" />
        <path d="M15 2 L20 7 H15 Z" fill="var(--accent)" />
      </svg>
    </span>
  );
}

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className={styles.page}>
      <Nav isLoggedIn={!!user} />
      <main>
        <Hero isLoggedIn={!!user} />
        <TrustBar />
        {DEMOS_READY && <Demos />}
        <HowItWorks />
        <Features />
        <WhyUs />
        <Catalogue />
        <Pricing isLoggedIn={!!user} />
        <Testimonials />
        <Faq />
        <FinalCta isLoggedIn={!!user} />
      </main>
      <Footer />
    </div>
  );
}

function Nav({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <header className={styles.nav}>
      <div className={`${styles.wrap} ${styles.navBar}`}>
        <Link href="/" className={styles.logo}>
          <LogoMark />
          Corpus.ai
        </Link>
        <div className={styles.navRight}>
          <nav className={styles.navLinks}>
            {DEMOS_READY && <a href="#demos">Démos</a>}
            <a href="#comment-ca-marche">Comment ça marche</a>
            <a href="#fonctionnalites">Usages</a>
            <a href="#catalogue">Fonctionnalités</a>
            <a href="#tarifs">Tarifs</a>
          </nav>
          <div className={styles.navActions}>
            {isLoggedIn ? (
              <Link href="/dashboard" className={`${styles.btn} ${styles.btnSm} ${styles.btnPrimary}`}>
                Aller au dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className={styles.navLogin}>
                  Connexion
                </Link>
                <Link href="/signup" className={`${styles.btn} ${styles.btnSm} ${styles.btnPrimary}`}>
                  Essayer gratuitement
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function Hero({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <section className={styles.hero}>
      <div className={`${styles.wrap} ${styles.heroGrid}`}>
        <div className={styles.heroCopy}>
          <span className={styles.badge}>
            <CheckIcon />
            Pilote gratuit, sans engagement
          </span>
          <h1 className={styles.heroTitle}>
            Vos clients posent la question,
            <br />
            <span className={styles.accent}>votre catalogue répond</span>
          </h1>
          <p className={styles.heroLede}>
            Corpus.ai transforme votre catalogue produits, vos fiches techniques et les pages de votre site en un
            assistant qui conseille vos visiteurs à toute heure, cite ses sources et vous transmet les demandes
            sérieuses. Le même savoir sert aussi à votre équipe, en privé.
          </p>
          <div className={styles.heroCtas}>
            <Link
              href={isLoggedIn ? '/dashboard' : '/signup'}
              className={`${styles.btn} ${styles.btnPrimary}`}
            >
              {isLoggedIn ? 'Aller au dashboard' : 'Essayer sur mon catalogue'}
              <ArrowIcon />
            </Link>
            <a href={DEMOS_READY ? '#demos' : '#comment-ca-marche'} className={`${styles.btn} ${styles.btnGhost}`}>
              {DEMOS_READY ? 'Voir les démos' : 'Voir comment ça marche'}
            </a>
          </div>
        </div>

        <div className={styles.heroVisual}>
          <div className={styles.chatCard}>
            <div className={styles.chatHead}>
              <span className={styles.chatFile}>
                <DocIcon />
                Catalogue · fiche PLA-H1
              </span>
              <span className={styles.chatBadge}>
                <CheckIcon />
                Sourcé
              </span>
            </div>
            <div className={styles.heroChatBubbleUser}>
              Quelle plaque de plâtre pour une salle de bain ?
            </div>
            <div className={styles.heroChatBubbleBot}>
              <span>
                La BA13 hydrofuge H1, à 12,40 € HT la plaque. Elle ne remplace pas l&apos;étanchéité en zone de
                douche : prévoyez un système d&apos;étanchéité liquide sous le carrelage.
              </span>
              <span className={styles.heroChatCite}>Plaque de plâtre hydrofuge BA13 H1 · fiche PLA-H1</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustBar() {
  const items = [
    { stat: 'Chaque réponse', title: 'Sourcée', body: 'Un renvoi vers la fiche ou le passage exact utilisé.' },
    { stat: 'Sans doublon', title: 'Catalogue à jour', body: 'Réimportez votre fichier : seuls les produits modifiés sont mis à jour.' },
    { stat: 'Prix affichés', title: 'Ni devis ni engagement', body: 'Essai gratuit, puis un abonnement mensuel résiliable à tout moment.' },
  ];
  return (
    <section className={styles.trust}>
      <div className={styles.wrap}>
        <div className={styles.trustGrid}>
          {items.map((item) => (
            <div key={item.title} className={styles.trustItem}>
              <span className={styles.trustStat}>{item.stat}</span>
              <strong>{item.title}</strong>
              <span className={styles.trustBody}>{item.body}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Demos() {
  return (
    <section id="demos" className={styles.features}>
      <div className={styles.wrap}>
        <div className={styles.featuresHead}>
          <span className={styles.sectionLabel}>Démos</span>
          <h2>Le même produit, deux métiers</h2>
          <p>Posez vos propres questions à deux assistants en ligne. Le vôtre est le prochain.</p>
        </div>
        <div className={`${styles.featureGrid} ${styles.demoGrid}`}>
          {DEMOS.filter((d) => d.href).map((d) => (
            <div key={d.sector} className={styles.featureCard}>
              <span className={styles.featureIcon}>
                <LeadIcon />
              </span>
              <h3>{d.sector}</h3>
              <p className={styles.featureQuote}>« {d.question} »</p>
              <p className={styles.featureText}>{d.body}</p>
              <a
                href={d.href ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
              >
                Essayer la démo
                <ArrowIcon />
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      k: '01',
      title: 'Importez vos contenus',
      body: 'Votre catalogue en CSV ou Excel, les pages de votre site, vos PDF techniques et vos documents. Rien à préparer : une fiche par produit, indexée automatiquement.',
    },
    {
      k: '02',
      title: 'Réglez son comportement',
      body: 'Ton, consignes, questions à poser à un prospect, demandes de rendez-vous : vous décidez de ce qu’il dit et de ce qu’il peut faire.',
    },
    {
      k: '03',
      title: 'Publiez-le',
      body: 'Un extrait de code à coller sur votre site. Il répond à vos visiteurs, vous transmet les demandes sérieuses et vous montre ce qu’ils cherchent.',
    },
  ];
  return (
    <section id="comment-ca-marche" className={styles.how}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Comment ça marche</span>
          <h2>En ligne en trois étapes</h2>
        </div>
        <div className={styles.steps}>
          {steps.map((s) => (
            <div key={s.k} className={styles.step}>
              <div className={styles.stepK}>{s.k}</div>
              <div className={styles.stepBody}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const groups = [
    {
      title: 'Sur votre site',
      Icon: LeadIcon,
      points: [
        'Conseille vos visiteurs à toute heure, à partir de votre catalogue, de vos fiches techniques et de vos pages.',
        'Repère les prospects sérieux, leur pose les bonnes questions et vous les transmet par email ou vers votre CRM.',
        'Les questions posées et celles restées sans réponse : ce que cherchent vos clients, et ce qui manque à votre catalogue.',
      ],
    },
    {
      title: 'Pour votre équipe',
      Icon: ShieldIcon,
      points: [
        'Le même savoir en privé, pour le comptoir, les commerciaux ou le support.',
        'Procédures, notes et enregistrements vocaux interrogeables en langage naturel, avec actions à mener et rappels.',
        "Réservé à votre organisation : rien n'est accessible depuis l'extérieur.",
      ],
    },
    {
      title: 'Dans vos outils IA',
      Icon: PlugIcon,
      points: [
        'Vos corpus branchés sur Claude, Cursor ou n8n par le protocole MCP, à partir du palier Solo.',
        'Ils cherchent dans vos contenus et citent leurs sources ; avec une clé qui le permet, ils ajoutent ou mettent à jour vos documents.',
        'Une clé par outil, limitée aux corpus choisis, révocable en un clic.',
      ],
    },
  ];
  return (
    <section id="fonctionnalites" className={styles.features}>
      <div className={styles.wrap}>
        <div className={styles.featuresHead}>
          <span className={styles.sectionLabel}>Usages</span>
          <h2>Un savoir, trois façons de s&apos;en servir</h2>
          <p>
            Créez autant d&apos;assistants que d&apos;usages, chacun avec ses contenus et ses réglages.
          </p>
        </div>
        <div className={styles.featureGrid}>
          {groups.map((g) => (
            <div key={g.title} className={styles.featureCard}>
              <span className={styles.featureIcon}>
                <g.Icon />
              </span>
              <h3>{g.title}</h3>
              <ul className={styles.checkList}>
                {g.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className={styles.featureCta}>
          <p>
            <strong>Pas sûr que ce soit adapté à votre activité ?</strong>
            <span>On en discute ensemble avant toute mise en route.</span>
          </p>
          <a
            href="https://wa.me/33744847992"
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
          >
            En parler avec nous
          </a>
        </div>
      </div>
    </section>
  );
}

function WhyUs() {
  const options = [
    {
      title: 'Un assistant généraliste',
      body: 'Excellent pour rédiger, mais il ne connaît ni votre catalogue ni vos fiches techniques, et ne répond pas aux visiteurs de votre site.',
      featured: false,
    },
    {
      title: 'Une solution grands comptes',
      body: 'Puissante, mais sur devis, après une démo et un projet de plusieurs semaines.',
      featured: false,
    },
    {
      title: 'Corpus.ai',
      body: 'Votre catalogue, vos documents et votre site, avec des prix affichés : vous essayez aujourd’hui, sur vos propres données.',
      featured: true,
    },
  ];
  return (
    <section id="pourquoi" className={styles.features}>
      <div className={styles.wrap}>
        <div className={styles.featuresHead}>
          <span className={styles.sectionLabel}>Pourquoi Corpus.ai</span>
          <h2>Entre l&apos;assistant généraliste et le projet sur devis</h2>
        </div>
        <div className={styles.featureGrid}>
          {options.map((o) => (
            <div key={o.title} className={`${styles.featureCard} ${o.featured ? styles.featureCardFeatured : ''}`}>
              <h3>{o.title}</h3>
              <p className={styles.featureText}>{o.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface CatalogueEntry {
  title: string;
  body: string;
  who: string;
}

function Catalogue() {
  // Cas d'usage par métier volontairement retirés d'ici (2026-10-30) : liste
  // à part, générale par capacité plutôt que par secteur : le détail par
  // industrie (santé, immobilier, vente, conformité...) ira sur une page
  // dédiée plus tard, pas ici.
  const available: CatalogueEntry[] = [
    { title: 'Import de catalogue produits', body: 'Un tableau CSV, Excel ou JSON avec un produit par ligne : chaque produit devient une fiche. Réimportez le fichier à jour, seuls les produits modifiés sont réindexés.', who: 'Commerce, négoce, voyage' },
    { title: 'Serveur MCP', body: 'Vos corpus accessibles depuis Claude, Cursor ou n8n : recherche, lecture et, avec le droit voulu, ajout ou mise à jour de documents.', who: 'Équipes équipées en IA' },
    { title: 'Tous vos formats', body: 'PDF, y compris scannés, images, Word, Excel, CSV, pages web et enregistrements audio : tout devient consultable.', who: 'Tous les assistants' },
    { title: 'Notes vocales transcrites', body: 'Enregistrez une idée, un appel ou une réunion depuis le navigateur : c’est transcrit, interrogeable, et les actions décidées rejoignent votre suivi.', who: 'Indépendants, équipes' },
    { title: 'Actions et rappels', body: 'Rendez-vous à planifier, relances, livrables : écrivez ou dictez ce que vous avez à faire ; échéance, heure et rappel par email sont repérés pour vous.', who: 'Indépendants, équipes' },
    { title: 'Extraction et export CSV', body: 'Les informations clés de chaque facture, devis ou contrat sont relevées et exportables vers votre tableur.', who: 'Administratif, comptabilité' },
    { title: 'Qualification des prospects', body: 'Le chatbot de votre site repère les demandes sérieuses et vous les transmet, avec un lien de rendez-vous si besoin.', who: 'Commerce, services' },
    { title: 'Widget à votre image', body: 'Nom, logo, message d’accueil et questions proposées : votre assistant parle avec votre identité.', who: 'Sites publics' },
    { title: 'Pages web toujours à jour', body: 'Les pages de votre site ajoutées à un assistant sont relues régulièrement, sans rien refaire.', who: 'Sites publics' },
    { title: 'Envoi vers votre CRM', body: 'Chaque nouveau prospect part vers votre CRM, Zapier ou Make, avec ses réponses.', who: 'Équipes commerciales' },
    { title: 'Documents générés', body: "Demandez un compte rendu, un courrier ou une synthèse : l'assistant le rédige, vous l'exportez en PDF ou Word, l'envoyez ou le planifiez par email.", who: 'Indépendants, équipes' },
    { title: 'Vos outils connectés', body: 'Fichiers Google Drive, OneDrive, Dropbox et pages Notion importés et tenus à jour chaque jour.', who: 'Tous les assistants' },
    { title: 'Demandes de rendez-vous', body: 'Le chatbot de votre site vérifie vos disponibilités Google ou Outlook et vous transmet les demandes, sans rien réserver à votre place.', who: 'Commerce, services' },
  ];

  const roadmap: CatalogueEntry[] = [
    { title: 'Prix et stock en temps réel', body: 'L’assistant interroge votre système au moment de la question, pour un prix ou une disponibilité toujours exacts.', who: 'Commerce, négoce, voyage' },
    { title: 'WhatsApp et Telegram', body: 'Le même assistant, joignable sur la messagerie de vos clients.', who: 'Commerces de proximité' },
    { title: 'HubSpot', body: 'Les prospects qualifiés créés directement comme contacts dans votre CRM.', who: 'Équipes commerciales' },
    { title: 'Envoi depuis votre adresse', body: 'Rappels et documents envoyés depuis votre propre Gmail ou Outlook.', who: 'Tous les assistants' },
  ];

  return (
    <section id="catalogue" className={styles.catalogue}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Fonctionnalités</span>
          <h2>Tout ce que votre assistant sait faire</h2>
          <p className={styles.dek}>
            Disponible dès aujourd&apos;hui, et ce qui arrive ensuite.
          </p>
        </div>

        <div className={styles.catGroup}>
          <div className={styles.catGroupHead}>Disponible aujourd&apos;hui</div>
          <div className={styles.catGrid}>
            {available.map((c) => (
              <div key={c.title} className={styles.catCard}>
                <span className={styles.catPill}>Dispo</span>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
                <span className={styles.catFor}>Pour → {c.who}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.catGroup}>
          <div className={styles.catGroupHead}>En préparation</div>
          <div className={`${styles.catGrid} ${styles.catGridRoadmap}`}>
            {roadmap.map((c) => (
              <div key={c.title} className={`${styles.catCard} ${styles.catCardRoadmap}`}>
                <span className={styles.catPill}>Bientôt</span>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
                <span className={styles.catFor}>Pour → {c.who}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing({ isLoggedIn }: { isLoggedIn: boolean }) {
  // Paliers lus dans lib/billing/plans.ts : le dashboard et la landing décrivent
  // toujours les mêmes offres.
  return (
    <section id="tarifs" className={styles.pricing}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Tarifs</span>
          <h2>Des crédits inclus chaque mois, sans surprise</h2>
          <p className={styles.dek}>
            1 crédit couvre environ 2,5 questions courantes. Les questions sur de longs documents et
            l&apos;analyse de documents en consomment davantage. Prix HT, sans engagement.
          </p>
        </div>
        <div className={styles.priceGrid}>
          {PLAN_ORDER.map((plan) => {
            const featured = plan === 'pro';
            const limit = PLAN_LIMITS[plan];
            const paid = plan !== 'free' && plan !== 'metier';
            const ctaClass = `${styles.btn} ${styles.priceCta} ${featured ? styles.btnLight : styles.btnGhost}`;
            return (
              <div key={plan} className={`${styles.priceCard} ${featured ? styles.priceCardFeatured : ''}`}>
                {featured && <span className={styles.priceBadge}>Le plus équilibré</span>}
                <h3>{PLAN_LABELS[plan]}</h3>
                <p className={styles.priceWho}>{PLAN_TAGLINES[plan]}</p>
                <div className={styles.amount}>
                  {PLAN_PRICES[plan]}
                  {paid && <span className={styles.per}> HT / mois</span>}
                </div>
                <p className={styles.included}>
                  {limit === null
                    ? 'Crédits et intégrations sur devis'
                    : `${limit.toLocaleString('fr-FR')} crédits par mois${plan === 'free' ? ', 5 par jour sur le widget' : ''}`}
                </p>
                <ul className={styles.checkList}>
                  {PLAN_FEATURES[plan].map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {plan === 'metier' ? (
                  <a href="https://wa.me/33744847992" target="_blank" rel="noopener noreferrer" className={ctaClass}>
                    Nous contacter
                  </a>
                ) : (
                  <Link href={isLoggedIn ? '/dashboard/plan' : '/signup'} className={ctaClass}>
                    {plan === 'free' ? 'Commencer gratuitement' : `Choisir ${PLAN_LABELS[plan]}`}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
        <p className={styles.priceNote}>
          Au-delà de votre quota, choisissez : vos assistants s&apos;arrêtent jusqu&apos;au mois suivant, ou
          continuent et les crédits supplémentaires sont facturés 2 € HT les 100. Une jauge et des alertes à 80 %
          et 100 % vous préviennent avant.
        </p>
      </div>
    </section>
  );
}

function Testimonials() {
  // Les trois personnes sont réelles (Willy Duong, Laurent Martin, Véronique),
  // ont réellement utilisé le produit, et les citations sont des retours
  // oraux reformulés par le fondateur, pas des placeholders inventés de
  // toutes pièces. Willy est le seul dont la citation reste encore à
  // valider avec lui avant publication ; Laurent et Véronique ont déjà
  // donné leur retour sous cette forme.
  const quotes = [
    {
      quote:
        "Mes notes clients et mes process sont accessibles en quelques secondes, sans avoir à fouiller dans mes dossiers : c’est devenu mon second cerveau pour mon activité d’accompagnement. J’ai même pu ajouter un chatbot commercial à mon site web en quelques clics.",
      name: 'Willy Duong',
      role: 'Accompagnateur business, indépendant',
    },
    {
      quote:
        "Nos patients obtiennent des réponses précises à toute heure, tirées directement de notre documentation. Nous avons nettement réduit le temps passé sur les questions répétitives.",
      name: 'Véronique Gros',
      role: 'Fondatrice du pôle podologie, Maison de santé Carnot',
    },
    {
      quote:
        "Installé en deux heures, le chatbot cite les passages de nos contrats et rassure nos prospects avant même le premier appel.",
      name: 'Laurent Martin',
      role: 'Responsable commercial chez Speedmedia Services',
    },
  ];
  return (
    <section className={styles.testimonials}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Avis</span>
          <h2>Ce qu&apos;en disent nos utilisateurs</h2>
        </div>
        <div className={`${styles.testiGrid} ${quotes.length === 1 ? styles.testiGridSolo : ''}`}>
          {quotes.map((t) => (
            <div key={t.name} className={styles.testiCard}>
              <p className={styles.testiQuote}>{t.quote}</p>
              <div className={styles.testiMeta}>
                <span className={styles.testiAvatar}>{t.name.charAt(0)}</span>
                <div>
                  <strong>{t.name}</strong>
                  <span>{t.role}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const items = [
    {
      q: 'Mon catalogue change souvent : faut-il tout refaire ?',
      a: 'Non. Réimportez votre fichier à jour : les nouveaux produits sont ajoutés, les produits modifiés mis à jour, les autres laissés tels quels. Les pages de votre site peuvent aussi être relues automatiquement.',
    },
    {
      q: 'Que se passe-t-il quand il ne trouve pas la réponse ?',
      a: 'Il répond à partir de vos contenus seulement. Les questions restées sans réponse apparaissent dans vos statistiques : vous savez quoi ajouter à votre catalogue ou à vos documents.',
    },
    {
      q: 'Mes documents servent-ils à entraîner un modèle ?',
      a: "Non. Vos documents servent uniquement à répondre à vos propres questions et à celles de vos clients. Ils ne servent jamais à entraîner un modèle et ne sont jamais partagés.",
    },
    {
      q: 'Mes données sont-elles isolées des autres clients ?',
      a: "Oui. Chaque entreprise dispose d'un espace cloisonné : aucune autre ne peut voir vos documents, vos actions ni vos conversations.",
    },
    {
      q: 'Quels formats de documents sont supportés ?',
      a: 'PDF (y compris scannés), images (PNG, JPG, WebP), Word, texte, CSV, Excel, pages web et enregistrements audio.',
    },
    {
      q: 'Un assistant peut-il servir à la fois à mon équipe et à mon site ?',
      a: "Chaque assistant est soit privé, réservé à votre équipe, soit public, intégrable à votre site. Vous pouvez en créer plusieurs et passer de l'un à l'autre. Les assistants qui contiennent des réunions ou des pièces administratives restent privés, pour protéger vos données internes.",
    },
    { q: 'Puis-je annuler à tout moment ?', a: 'Oui, sans engagement ni préavis.' },
    {
      q: 'Comment fonctionnent les crédits ?',
      a: "Chaque palier inclut des crédits par mois : 30 en Gratuit, 400 en Solo, 1 000 en Pro, 3 000 en PME. 1 crédit couvre environ 2,5 questions courantes ; une question sur de longs documents, l'analyse ou l'indexation d'un document en coûtent davantage. Une jauge et des alertes à 80 % et 100 % vous préviennent. Au-delà, vous choisissez entre l'arrêt jusqu'au mois suivant et 2 € HT les 100 crédits supplémentaires.",
    },
    {
      q: 'Puis-je modifier un assistant après sa création ?',
      a: 'Oui. Documents, consignes, fonctionnalités activées, apparence du widget : tout se règle à tout moment depuis sa page, sans repartir de zéro.',
    },
  ];
  return (
    <section className={styles.faq}>
      <div className={styles.wrap}>
        <div className={styles.faqGrid}>
          <div className={styles.faqHead}>
            <div className={`${styles.sectionHead}`}>
              <span className={styles.sectionLabel}>Questions fréquentes</span>
              <h2>Tout ce qu&apos;on nous demande</h2>
            </div>
            <div className={styles.faqContact}>
              <strong>Une autre question ?</strong>
              <span>Écrivez-nous, on vous répond rapidement.</span>
              <a href="tel:+33744847992" className={styles.faqContactLink}>
                07 44 84 79 92
              </a>
              <a
                href="https://wa.me/33744847992"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.faqContactLink}
              >
                WhatsApp
              </a>
            </div>
          </div>
          <div className={styles.faqList}>
            {items.map((item) => (
              <details key={item.q} className={styles.faqItem}>
                <summary>
                  {item.q}
                  <span className={styles.faqPlus}>+</span>
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCta({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <section className={styles.closing}>
      <div className={styles.wrap}>
        <div className={styles.closingInner}>
          <div className={styles.closingContent}>
            <h3>
              Testez-le sur <span className={styles.accent}>votre propre catalogue</span>
            </h3>
            <p>Pilote gratuit et sans engagement pour les premières entreprises. Importez votre fichier, posez vos questions, jugez sur pièce.</p>
            <div className={styles.closingCtas}>
              <Link
                href={isLoggedIn ? '/dashboard' : '/signup'}
                className={`${styles.btn} ${styles.btnLight}`}
              >
                {isLoggedIn ? 'Aller au dashboard' : 'Commencer gratuitement'}
                <ArrowIcon />
              </Link>
              <a href="#tarifs" className={`${styles.btn} ${styles.btnOutlineLight}`}>
                Voir les tarifs
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <div className={styles.footerGrid}>
          <div className={styles.footerBrand}>
            <span className={styles.logo}>
              <LogoMark />
              Corpus.ai
            </span>
            <p>L&apos;assistant qui connaît votre catalogue et vos documents : il répond à vos clients sur votre site et à votre équipe en privé.</p>
          </div>
          <div className={styles.footerCol}>
            <span className={styles.footerColTitle}>Navigation</span>
            <a href="#comment-ca-marche">Comment ça marche</a>
            <a href="#fonctionnalites">Usages</a>
            <a href="#catalogue">Fonctionnalités</a>
            <a href="#tarifs">Tarifs</a>
          </div>
          <div className={styles.footerCol}>
            <span className={styles.footerColTitle}>Compte</span>
            <Link href="/login">Connexion</Link>
            <Link href="/signup">Essayer gratuitement</Link>
          </div>
        </div>
      </div>
      <div className={styles.footerBottomBar}>
        <div className={styles.wrap}>
          <div className={styles.footerBottom}>
            <p>© {new Date().getFullYear()} Corpus.ai. Tous droits réservés.</p>
            <nav className={styles.footerLinks}>
              <Link href="/legal/mentions-legales">Mentions légales</Link>
              <Link href="/legal/confidentialite">Confidentialité</Link>
              <Link href="/legal/cgu">CGU</Link>
            </nav>
          </div>
        </div>
      </div>
    </footer>
  );
}
