import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import styles from './landing.module.css';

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
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className={styles.page}>
      <Nav isLoggedIn={!!user} />
      <main>
        <Hero isLoggedIn={!!user} />
        <TrustBar />
        <HowItWorks />
        <Features />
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
            Votre assistant de travail,
            <br />
            <span className={styles.accent}>nourri de vos documents</span>
          </h1>
          <p className={styles.heroLede}>
            Corpus.ai réunit vos documents, vos réunions et vos tâches dans un assistant qui répond,
            analyse et vous rappelle l&apos;essentiel. Il renseigne vos clients sur votre site, retrouve
            une information interne en quelques secondes et relève les données de vos factures et
            contrats. Chaque réponse cite sa source.
          </p>
          <div className={styles.heroCtas}>
            <Link
              href={isLoggedIn ? '/dashboard' : '/signup'}
              className={`${styles.btn} ${styles.btnPrimary}`}
            >
              {isLoggedIn ? 'Aller au dashboard' : 'Créer mon assistant'}
              <ArrowIcon />
            </Link>
            <a href="#comment-ca-marche" className={`${styles.btn} ${styles.btnGhost}`}>
              Voir comment ça marche
            </a>
          </div>
        </div>

        <div className={styles.heroVisual}>
          <div className={styles.chatCard}>
            <div className={styles.chatHead}>
              <span className={styles.chatFile}>
                <DocIcon />
                Contrats · contrat-prestation-2026.pdf
              </span>
              <span className={styles.chatBadge}>
                <CheckIcon />
                Sourcé
              </span>
            </div>
            <div className={styles.heroChatBubbleUser}>
              Quel est le préavis pour résilier notre contrat de prestation ?
            </div>
            <div className={styles.heroChatBubbleBot}>
              <span>3 mois avant la date anniversaire, par lettre recommandée.</span>
              <span className={styles.heroChatCite}>contrat-prestation-2026.pdf · article 4.2</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrustBar() {
  const items = [
    { stat: 'Chaque réponse', title: 'Sourcée', body: 'Un renvoi vers le passage exact du document utilisé.' },
    { stat: '100 %', title: 'Données cloisonnées', body: "Vos documents ne servent qu'à vous, jamais à entraîner un modèle." },
    { stat: '< 5 min', title: 'Prêt à l’emploi', body: 'Déposez vos fichiers : la mise en route est automatique.' },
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

function HowItWorks() {
  const steps = [
    {
      k: '01',
      title: 'Choisissez un usage',
      body: 'Un chatbot pour votre site, un assistant pour votre équipe ou un analyseur de documents. Tout reste ajustable ensuite.',
    },
    {
      k: '02',
      title: 'Ajoutez vos contenus',
      body: "Fichiers, documents scannés, pages de votre site, réunions enregistrées. Rien à préparer : l'assistant s'en charge en quelques minutes.",
    },
    {
      k: '03',
      title: 'Laissez-le travailler',
      body: 'Il répond à vos clients, retrouve vos informations, relève les données de vos pièces et transforme vos réunions en tâches avec rappel.',
    },
  ];
  return (
    <section id="comment-ca-marche" className={styles.how}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Comment ça marche</span>
          <h2>Un assistant opérationnel en trois étapes</h2>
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
        'Répond à vos visiteurs à toute heure, à partir de vos documents et de vos pages.',
        'Repère les prospects sérieux, leur pose les bonnes questions et vous les transmet par email ou vers votre CRM.',
        'Statistiques et questions restées sans réponse, pour savoir quoi compléter.',
      ],
    },
    {
      title: 'Pour votre équipe',
      Icon: ShieldIcon,
      points: [
        'Procédures, notes et réunions enregistrées, interrogeables en langage naturel.',
        'Les décisions prises en réunion deviennent des tâches, avec un rappel par email à l’échéance.',
        "Réservé à votre organisation : rien n'est accessible depuis l'extérieur.",
      ],
    },
    {
      title: 'Pour vos documents administratifs',
      Icon: DocIcon,
      points: [
        'Factures, devis, bons de commande, notes de frais, contrats : les informations clés relevées à chaque ajout.',
        "Un export CSV prêt pour votre tableur ou votre comptabilité.",
        'Des questions sur l’ensemble des pièces : totaux, échéances, écarts.',
      ],
    },
  ];
  return (
    <section id="fonctionnalites" className={styles.features}>
      <div className={styles.wrap}>
        <div className={styles.featuresHead}>
          <span className={styles.sectionLabel}>Un seul outil</span>
          <h2>Trois usages, un même assistant</h2>
          <p>
            Créez autant d&apos;assistants que d&apos;usages, chacun avec ses documents et ses réglages.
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

interface CatalogueEntry {
  title: string;
  body: string;
  who: string;
}

function Catalogue() {
  // Cas d'usage par métier volontairement retirés d'ici (2026-10-30) — liste
  // à part, générale par capacité plutôt que par secteur : le détail par
  // industrie (santé, immobilier, vente, conformité...) ira sur une page
  // dédiée plus tard, pas ici.
  const available: CatalogueEntry[] = [
    { title: 'Tous vos formats', body: 'PDF, y compris scannés, images, Word, Excel, CSV, pages web et enregistrements audio : tout devient consultable.', who: 'Tous les assistants' },
    { title: 'Réunions transcrites', body: 'Enregistrez une réunion depuis le navigateur : elle est transcrite, interrogeable, et ses décisions rejoignent vos tâches.', who: 'Équipes, dirigeants' },
    { title: 'Tâches et rappels', body: 'Écrivez ou dictez ce que vous avez à faire : échéance, heure et rappel par email sont repérés pour vous.', who: 'Indépendants, équipes' },
    { title: 'Extraction et export CSV', body: 'Les informations clés de chaque facture, devis ou contrat sont relevées et exportables vers votre tableur.', who: 'Administratif, comptabilité' },
    { title: 'Qualification des prospects', body: 'Le chatbot de votre site repère les demandes sérieuses et vous les transmet, avec un lien de rendez-vous si besoin.', who: 'Commerce, services' },
    { title: 'Widget à votre image', body: 'Nom, logo, message d’accueil et questions proposées : votre assistant parle avec votre identité.', who: 'Sites publics' },
    { title: 'Pages web toujours à jour', body: 'Les pages de votre site ajoutées à un assistant sont relues régulièrement, sans rien refaire.', who: 'Sites publics' },
    { title: 'Envoi vers votre CRM', body: 'Chaque nouveau prospect part vers votre CRM, Zapier ou Make, avec ses réponses.', who: 'Équipes commerciales' },
  ];

  const roadmap: CatalogueEntry[] = [
    { title: 'Connecteurs Google', body: 'Un dossier Drive synchronisé avec votre assistant, puis vos disponibilités Google Agenda pour la prise de rendez-vous.', who: 'Tous les assistants' },
    { title: 'Documents générés', body: "Demandez un compte rendu, un courrier ou une synthèse : l'assistant le rédige, le range et l'envoie par email.", who: 'Indépendants, équipes' },
    { title: 'WhatsApp', body: 'Le même assistant, joignable sur la messagerie de vos clients.', who: 'Commerces de proximité' },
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
  const plans = [
    {
      name: 'Gratuit',
      who: 'Pour tester sans engagement',
      price: '0€',
      per: '',
      included: '30 messages inclus / mois',
      features: ['1 assistant, idéal pour tester', 'Widget intégrable sur votre site', 'Historique de conversation limité'],
      cta: 'Commencer gratuitement',
      featured: false,
    },
    {
      name: 'Solo',
      who: 'Indépendant, un seul assistant',
      price: '9€',
      per: '/ mois',
      included: '400 messages inclus',
      features: ['1 assistant, avec ou sans documents', 'Widget intégrable sur votre site', 'Historique de conversation conservé'],
      cta: 'Commencer gratuitement',
      featured: false,
    },
    {
      name: 'PME',
      who: 'Plusieurs assistants, équipe partagée',
      price: '49€',
      per: '/ mois',
      included: '3 000 messages inclus · +2€ / 100 au-delà',
      features: [
        'Assistants illimités',
        'Formats étendus : CSV, Excel, multi-documents',
        "Membres d'équipe multiples",
        'Analyseur de documents (IA)',
        'Transcription de réunions (IA)',
      ],
      cta: 'Commencer gratuitement',
      featured: true,
    },
    {
      name: 'Métier',
      who: 'Besoins spécifiques, volumes élevés',
      price: 'Sur devis',
      per: '',
      included: 'Volume et intégrations à définir',
      features: ['Fonctionnalités de la feuille de route en priorité', 'Accompagnement à la mise en place', 'Facturation adaptée au volume réel'],
      cta: 'Nous contacter',
      featured: false,
    },
  ];

  return (
    <section id="tarifs" className={styles.pricing}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Tarifs</span>
          <h2>Un forfait, un dépassement à la tranche</h2>
          <p className={styles.dek}>Tarifs indicatifs pour la phase pilote, susceptibles d&apos;évoluer.</p>
        </div>
        <div className={styles.priceGrid}>
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`${styles.priceCard} ${plan.featured ? styles.priceCardFeatured : ''}`}
            >
              {plan.featured && <span className={styles.priceBadge}>Le plus choisi</span>}
              <h3>{plan.name}</h3>
              <p className={styles.priceWho}>{plan.who}</p>
              <div className={styles.amount}>
                {plan.price}
                {plan.per && <span className={styles.per}> {plan.per}</span>}
              </div>
              <p className={styles.included}>{plan.included}</p>
              <ul className={styles.checkList}>
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {plan.name === 'Métier' ? (
                <a
                  href="https://wa.me/33744847992"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${styles.btn} ${styles.priceCta} ${styles.btnGhost}`}
                >
                  {plan.cta}
                </a>
              ) : (
                <Link
                  href={isLoggedIn ? '/dashboard' : '/signup'}
                  className={`${styles.btn} ${styles.priceCta} ${plan.featured ? styles.btnLight : styles.btnGhost}`}
                >
                  {plan.cta}
                </Link>
              )}
            </div>
          ))}
        </div>
        <p className={styles.priceNote}>
          Toute capacité issue de la feuille de route se facturera strictement à l&apos;usage
          une fois construite, jamais incluse par avance dans un forfait fixe.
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
      q: 'Mes documents servent-ils à entraîner un modèle ?',
      a: "Non. Vos documents servent uniquement à répondre à vos propres questions et à celles de vos clients. Ils ne servent jamais à entraîner un modèle et ne sont jamais partagés.",
    },
    {
      q: 'Mes données sont-elles isolées des autres clients ?',
      a: "Oui. Chaque entreprise dispose d'un espace cloisonné : aucune autre ne peut voir vos documents, vos tâches ni vos conversations.",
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
      q: 'Que se passe-t-il si je dépasse mon quota de messages ?',
      a: "Le forfait Gratuit inclut 30 messages/mois, Solo 400, PME 3 000. Au-delà, la tranche supplémentaire de 100 messages est facturée 2€ plutôt que de couper le service (sur Solo et PME).",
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
              Et si vos documents <span className={styles.accent}>travaillaient pour vous</span> ?
            </h3>
            <p>Pilote gratuit et sans engagement pour les premières entreprises. Votre premier assistant est prêt en quelques minutes.</p>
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
            <p>L&apos;assistant de travail des professionnels : vos documents, vos réunions et vos tâches, au même endroit.</p>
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
    </footer>
  );
}
