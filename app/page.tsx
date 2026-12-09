import Link from 'next/link';
import type { ReactNode } from 'react';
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

function ArrowIcon() {
  return (
    <svg {...iconProps} strokeWidth={2}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

// Repères de mise en page (logos, avis à recueillir) : jamais rendus en production, aucun faux avis publié.
const SHOW_PLACEHOLDERS = process.env.NODE_ENV !== 'production';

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

interface TrustLogo {
  name: string;
  placeholder?: boolean;
}

// Organisations réelles des avis ci-dessous ; les repères ne s'affichent qu'en développement.
const TRUST_LOGOS: TrustLogo[] = [
  { name: 'Maison de santé Carnot' },
  { name: 'Speedmedia Services' },
  { name: 'Logo client', placeholder: true },
  { name: 'Logo client', placeholder: true },
  { name: 'Logo client', placeholder: true },
];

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
        <LogoBar />
        <TrustBar />
        {DEMOS_READY && <Demos />}
        <Pillars isLoggedIn={!!user} />
        <WhyUs />
        <HowItWorks />
        <Security />
        <Testimonials />
        <Pricing isLoggedIn={!!user} />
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
            <a href="#produit">Produit</a>
            {DEMOS_READY && <a href="#demos">Démos</a>}
            <a href="#securite">Sécurité</a>
            <a href="#tarifs">Tarifs</a>
            <a href="#faq">FAQ</a>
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
            <a href={DEMOS_READY ? '#demos' : '#produit'} className={`${styles.btn} ${styles.btnGhost}`}>
              {DEMOS_READY ? 'Voir les démos' : 'Découvrir le produit'}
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

function LogoBar() {
  const logos = TRUST_LOGOS.filter((l) => SHOW_PLACEHOLDERS || !l.placeholder);
  return (
    <section className={styles.logoBar}>
      <div className={styles.wrap}>
        <p className={styles.logoBarLabel}>Ils nous font confiance</p>
        <div className={styles.logoRow}>
          {logos.map((l, i) => (
            <span key={`${l.name}-${i}`} className={l.placeholder ? styles.logoPlaceholder : styles.logoItem}>
              {l.name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function TrustBar() {
  const items = [
    { stat: '100 %', title: 'Des réponses sourcées', body: 'Chaque réponse renvoie à la fiche ou au passage exact utilisé.' },
    { stat: '100 000', title: 'Produits par import', body: 'CSV, Excel ou JSON, réimport sans doublon.' },
    { stat: '90 min', title: 'Par enregistrement', body: 'Transcrit, interrogeable, transformé en actions.' },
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

interface PillarDef {
  num: string;
  label: string;
  title: string;
  lede: string;
  points: string[];
  tags: string[];
  note?: string;
  visual: ReactNode;
}

function CatalogueMock() {
  return (
    <div className={styles.mock}>
      <div className={styles.chatHead}>
        <span className={styles.chatFile}>
          <DocIcon />
          Widget du site · négoce
        </span>
        <span className={styles.chatBadge}>
          <CheckIcon />
          Sourcé
        </span>
      </div>
      <div className={styles.heroChatBubbleUser}>Il me faut des rails pour des montants de 48, livrables cette semaine.</div>
      <div className={styles.mockStack}>
        <div className={styles.productCard}>
          <div>
            <strong>Rail métallique R48, 3 m</strong>
            <span className={styles.productMeta}>RAIL-48 · compatible montants M48</span>
          </div>
          <div className={styles.productSide}>
            <span className={styles.productPrice}>3,15 € HT</span>
            <span className={styles.stockSoon}>Délai 5 jours</span>
          </div>
        </div>
        <div className={styles.productCard}>
          <div>
            <strong>Vis TTPC 25 mm, boîte de 1000</strong>
            <span className={styles.productMeta}>VIS-TTPC25 · pour l’ossature métallique</span>
          </div>
          <div className={styles.productSide}>
            <span className={styles.productPrice}>14,20 € HT</span>
            <span className={styles.stockOk}>En stock</span>
          </div>
        </div>
      </div>
      <div className={styles.mockFoot}>
        <span>Prospect qualifié, transmis par email</span>
        <span className={styles.mockFootStrong}>Devis demandé</span>
      </div>
    </div>
  );
}

function TeamMock() {
  return (
    <div className={styles.mock}>
      <div className={styles.chatHead}>
        <span className={styles.chatFile}>
          <DocIcon />
          Assistant interne · équipe comptoir
        </span>
        <span className={styles.chatBadge}>
          <CheckIcon />
          Privé
        </span>
      </div>
      <div className={styles.heroChatBubbleUser}>Quel délai pour reprendre une palette consignée ?</div>
      <div className={styles.heroChatBubbleBot}>
        <span>30 jours après la livraison, palette en bon état, sur présentation du bon de livraison.</span>
        <span className={styles.heroChatCite}>conditions-generales-de-vente.pdf · article 9</span>
      </div>
    </div>
  );
}

function MeetingMock() {
  const actions = [
    { label: 'Relancer le devis isolation du chantier Martin', due: 'jeu. 12/12' },
    { label: 'Envoyer les fiches techniques BA13 au client', due: 'lun. 16/12' },
    { label: 'Planifier la livraison du chantier Dupont', due: 'mar. 17/12' },
  ];
  return (
    <div className={styles.mock}>
      <div className={styles.chatHead}>
        <span className={styles.recPill}>
          <span className={styles.recDot} />
          Réunion fournisseurs · 42 min transcrites
        </span>
      </div>
      <p className={styles.mockLabel}>Actions repérées</p>
      <ul className={styles.actionList}>
        {actions.map((a) => (
          <li key={a.label} className={styles.actionItem}>
            <span>{a.label}</span>
            <span className={styles.actionDue}>{a.due}</span>
          </li>
        ))}
      </ul>
      <div className={styles.mockFoot}>
        <span>Rappel par email à l’échéance</span>
        <span className={styles.mockFootStrong}>compte-rendu.docx</span>
      </div>
    </div>
  );
}

function ToolsAgentMock() {
  const rows = [
    { month: 'Janvier', total: '18 420 €' },
    { month: 'Février', total: '21 075 €' },
    { month: 'Mars', total: '19 860 €' },
  ];
  return (
    <div className={styles.mock}>
      <div className={styles.heroChatBubbleUser}>Total HT des factures fournisseurs par mois, premier trimestre ?</div>
      <table className={styles.mockTable}>
        <thead>
          <tr>
            <th>Mois</th>
            <th>Total HT</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month}>
              <td>{r.month}</td>
              <td>{r.total}</td>
            </tr>
          ))}
          <tr className={styles.mockTableTotal}>
            <td>Trimestre</td>
            <td>59 355 €</td>
          </tr>
        </tbody>
      </table>
      <div className={styles.mockFoot}>
        <span>36 factures lues · calcul exact</span>
        <span className={styles.mockFootStrong}>Enregistrer en tableau</span>
      </div>
    </div>
  );
}

function ToolsMock() {
  const tools = [
    { name: 'Google Drive et Agenda', use: 'Fichiers, disponibilités, rendez-vous' },
    { name: 'Microsoft 365', use: 'OneDrive et agenda Outlook' },
    { name: 'Notion', use: 'Pages en connaissances ou en modèles' },
    { name: 'Dropbox', use: 'Fichiers mis à jour chaque jour' },
    { name: 'CRM, Zapier, Make', use: 'Prospects qualifiés par webhook' },
    { name: 'Serveur MCP', use: 'Claude, Cursor, n8n' },
  ];
  const soon = ['HubSpot', 'WhatsApp', 'Envoi depuis Gmail ou Outlook'];
  return (
    <div className={styles.toolGrid}>
      {tools.map((t) => (
        <div key={t.name} className={styles.toolTile}>
          <strong>{t.name}</strong>
          <span>{t.use}</span>
        </div>
      ))}
      {soon.map((name) => (
        <div key={name} className={`${styles.toolTile} ${styles.toolTileSoon}`}>
          <strong>{name}</strong>
          <span>Bientôt</span>
        </div>
      ))}
    </div>
  );
}

function Pillars({ isLoggedIn }: { isLoggedIn: boolean }) {
  const pillars: PillarDef[] = [
    {
      num: '01',
      label: 'Catalogue et site web',
      title: 'Votre catalogue devient votre meilleur conseiller.',
      lede: 'Importez votre fichier produits et vos fiches techniques : l’assistant de votre site répond aux visiteurs à toute heure, recommande le bon produit et cite la fiche d’où vient sa réponse.',
      points: [
        'Import CSV, Excel ou JSON jusqu’à 100 000 produits. Réimportez le fichier à jour : seuls les produits modifiés sont réindexés.',
        'Prospects qualifiés transmis par email ou vers votre CRM, demandes de rendez-vous selon vos disponibilités Google ou Outlook.',
        'Widget à votre image, et la liste des questions restées sans réponse pour savoir quoi ajouter.',
      ],
      tags: ['Négoce', 'Voyage', 'E-commerce', 'Services'],
      visual: <CatalogueMock />,
    },
    {
      num: '02',
      label: 'Équipe',
      title: 'Le savoir de l’entreprise, à une question près.',
      lede: 'Procédures, conditions commerciales, fiches techniques, notes : votre équipe pose sa question en langage naturel et obtient la réponse avec sa source, au comptoir comme sur le terrain.',
      points: [
        'Un assistant privé, réservé à votre organisation, séparé de celui de votre site.',
        'PDF (même scannés), Word, Excel, images et pages web, ou vos fichiers Google Drive, OneDrive, Dropbox et Notion tenus à jour.',
        'Chaque réponse renvoie au passage exact : on vérifie en un clic.',
      ],
      tags: ['Comptoir', 'Commerciaux', 'Support', 'Direction'],
      visual: <TeamMock />,
    },
    {
      num: '03',
      label: 'Réunions et notes vocales',
      title: 'Vos réunions deviennent des actions.',
      lede: 'Enregistrez une réunion, un appel ou une idée depuis le navigateur. C’est transcrit, interrogeable, et ce qui a été décidé devient une liste d’actions avec échéance et rappel.',
      points: [
        'Jusqu’à 90 minutes par enregistrement, transcrites puis indexées automatiquement.',
        'Actions repérées avec leur échéance, rappel par email le moment venu.',
        'Compte rendu rédigé à la demande, exporté en PDF ou Word, envoyé ou planifié par email.',
      ],
      tags: ['Direction', 'Commerciaux', 'Chefs de projet'],
      note: 'Enregistrement vocal à partir du palier PME.',
      visual: <MeetingMock />,
    },
    {
      num: '04',
      label: 'Assistant à outils',
      title: 'Il ne se contente pas de répondre : il calcule, compare et prépare.',
      lede: 'Activez une à une les capacités utiles. L’assistant lit toutes vos pièces, relève les champs clés de vos factures, devis et contrats, calcule exactement et vous rend un résultat à valider.',
      points: [
        'Totaux, moyennes et écarts par période, calculés exactement ; échéances et jours ouvrés, fériés déduits.',
        'Ce qui change entre deux versions d’un contrat ou deux devis.',
        'Actions créées en lot et documents rédigés, toujours après votre confirmation.',
      ],
      tags: ['Administratif', 'Comptabilité', 'Achats', 'Commercial'],
      visual: <ToolsAgentMock />,
    },
    {
      num: '05',
      label: 'Vos outils',
      title: 'Branché sur les outils que vous utilisez déjà.',
      lede: 'Importez depuis vos espaces de stockage, laissez l’assistant consulter votre agenda, envoyez chaque prospect vers votre CRM et interrogez vos corpus depuis votre outil IA.',
      points: [
        'Fichiers importés et tenus à jour chaque jour ; documents générés enregistrés là où vous travaillez.',
        'Webhook signé vers votre CRM, Zapier ou Make pour chaque prospect qualifié.',
        'Serveur MCP : une clé par outil, limitée aux corpus choisis, révocable en un clic.',
      ],
      tags: ['Google', 'Microsoft 365', 'Notion', 'Dropbox', 'MCP'],
      visual: <ToolsMock />,
    },
  ];
  return (
    <section id="produit" className={styles.pillars}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Produit</span>
          <h2>Un assistant, cinq façons de vous faire gagner du temps</h2>
          <p className={styles.dek}>Captures reconstituées, données illustratives.</p>
        </div>
        {pillars.map((p, i) => (
          <div key={p.num} className={`${styles.pillar} ${i % 2 === 1 ? styles.pillarReverse : ''}`}>
            <div className={styles.pillarCopy}>
              <span className={styles.pillarNum}>
                {p.num} · {p.label}
              </span>
              <h2>{p.title}</h2>
              <p className={styles.pillarLede}>{p.lede}</p>
              <ul className={`${styles.checkList} ${styles.pillarList}`}>
                {p.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              {p.note && <p className={styles.pillarNote}>{p.note}</p>}
              <div className={styles.pillarTags}>
                {p.tags.map((t) => (
                  <span key={t} className={styles.tag}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className={styles.pillarVisual}>{p.visual}</div>
          </div>
        ))}
        <div className={styles.featureCta}>
          <p>
            <strong>Pas sûr que ce soit adapté à votre activité ?</strong>
            <span>On en discute ensemble avant toute mise en route.</span>
          </p>
          <div className={styles.featureCtaActions}>
            <a
              href="https://wa.me/33744847992"
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
            >
              En parler avec nous
            </a>
            <Link
              href={isLoggedIn ? '/dashboard' : '/signup'}
              className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
            >
              {isLoggedIn ? 'Aller au dashboard' : 'Essayer gratuitement'}
            </Link>
          </div>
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

function Security() {
  const items = [
    {
      title: 'Données cloisonnées',
      body: 'Chaque entreprise dispose d’un espace isolé au niveau de la base de données : aucune autre ne voit vos documents ni vos conversations.',
    },
    {
      title: 'Jamais d’entraînement',
      body: 'Vos documents servent uniquement à vos réponses. Ils ne servent jamais à entraîner un modèle et ne sont jamais partagés.',
    },
    {
      title: 'Protégé contre le détournement',
      body: 'Les consignes cachées dans un document ou un message sont traitées comme des données, pas comme des ordres : défenses éprouvées par des attaques automatisées.',
    },
    {
      title: 'Accès maîtrisés',
      body: 'Assistant public ou privé, droits par connecteur, clés d’accès limitées et révocables, suppression de vos données sur demande.',
    },
  ];
  return (
    <section id="securite" className={styles.security}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Sécurité</span>
          <h2>Vos données restent les vôtres</h2>
        </div>
        <div className={styles.securityGrid}>
          {items.map((item) => (
            <div key={item.title} className={styles.catCard}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </div>
          ))}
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

interface Quote {
  quote: string;
  name: string;
  role: string;
  placeholder?: boolean;
}

function Testimonials() {
  // Les trois personnes sont réelles (Willy Duong, Laurent Martin, Véronique),
  // ont réellement utilisé le produit, et les citations sont des retours
  // oraux reformulés par le fondateur, pas des placeholders inventés de
  // toutes pièces. Willy est le seul dont la citation reste encore à
  // valider avec lui avant publication ; Laurent et Véronique ont déjà
  // donné leur retour sous cette forme.
  const quotes: Quote[] = [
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
    {
      quote: '[Avis à recueillir : questions de comptoir traitées, temps gagné, demandes reçues hors horaires.]',
      name: '[Client pilote]',
      role: '[Négoce de matériaux]',
      placeholder: true,
    },
    {
      quote: '[Avis à recueillir : demandes de devis qualifiées, clients orientés vers le bon séjour.]',
      name: '[Client pilote]',
      role: '[Agence de voyage]',
      placeholder: true,
    },
    {
      quote: '[Avis à recueillir : fiches techniques retrouvées par l’équipe, nouveaux arrivants autonomes.]',
      name: '[Client pilote]',
      role: '[PME industrielle ou distributeur]',
      placeholder: true,
    },
  ];
  const visible = quotes.filter((q) => SHOW_PLACEHOLDERS || !q.placeholder);
  return (
    <section className={styles.testimonials}>
      <div className={styles.wrap}>
        <div className={`${styles.sectionHead} ${styles.sectionHeadCenter}`}>
          <span className={styles.sectionLabel}>Avis</span>
          <h2>Ce qu&apos;en disent nos utilisateurs</h2>
        </div>
        <div className={`${styles.testiGrid} ${visible.length === 1 ? styles.testiGridSolo : ''}`}>
          {visible.map((t, i) => (
            <div key={`${t.name}-${i}`} className={`${styles.testiCard} ${t.placeholder ? styles.testiCardPlaceholder : ''}`}>
              <p className={styles.testiQuote}>{t.quote}</p>
              <div className={styles.testiMeta}>
                <span className={styles.testiAvatar}>{t.name.replace(/^\[/, '').charAt(0)}</span>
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
      a: "Chaque palier inclut des crédits par mois : 30 en Gratuit, 400 en Solo, 1 000 en Pro, 3 000 en PME. 1 crédit couvre environ 2,5 questions courantes ; une question sur de longs documents, l'analyse ou l'indexation d'un document en coûtent davantage. Une jauge et des alertes à 80 % et 100 % vous préviennent. Au-delà, vous choisissez entre l'arrêt jusqu'au mois suivant et 2 € HT les 100 crédits supplémentaires.",
    },
    {
      q: 'Puis-je modifier un assistant après sa création ?',
      a: 'Oui. Documents, consignes, fonctionnalités activées, apparence du widget : tout se règle à tout moment depuis sa page, sans repartir de zéro.',
    },
  ];
  return (
    <section id="faq" className={styles.faq}>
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
            <a href="#produit">Produit</a>
            <a href="#securite">Sécurité</a>
            <a href="#tarifs">Tarifs</a>
            <a href="#faq">FAQ</a>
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
