import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import CubeMetiers, { type LiveDemo } from '@/components/landing/CubeMetiers';
import { loadCachedPublicWidgetConfig } from '@/lib/chat/cachedWidgetConfig';
import { PUBLIC_DEMOS } from '@/lib/landing/demos';
import { logWarn } from '@/lib/logger';
import SetupOffer from '@/components/SetupOffer';
import TopNav from '@/components/landing/TopNav';
import { LogoMark, Wordmark } from '@/components/ui/Logo';
import {
  PLAN_FEATURES,
  PLAN_LABELS,
  PLAN_LIMITS,
  PLAN_ORDER,
  PLAN_PRICES,
  PLAN_PRICE_FROM,
  OVERAGE_PRICE,
  INDEXING_NOTE,
  PRICE_TAX_NOTE,
  CUSTOM_QUOTE_LABEL,
  PLAN_TAGLINES,
} from '@/lib/billing/plans';

// Page d'accueil publique, direction « cube des métiers » (roadmap V2 P6.39) : bleu clair, tous commerces.
// Version d'avant : étiquette git accueil-avant-cube-2026-12-28.

const SHOW_PLACEHOLDERS = process.env.NODE_ENV !== 'production';
const WHATSAPP = 'https://wa.me/33744847992';

const wrap = 'mx-auto w-full max-w-[75rem] px-5 sm:px-8';
const btn =
  'inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-full font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const btnPrimary = `${btn} bg-brand-500 text-white hover:bg-brand-600 focus-visible:outline-brand-500`;
const btnQuiet = `${btn} bg-brand-50 text-brand-800 hover:bg-brand-100 focus-visible:outline-brand-500`;
const h2 = 'font-display text-[2.125rem] font-extrabold leading-[1.14] tracking-[-0.015em] sm:text-[2.625rem]';

const ICONS = {
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.5 2',
  tag: 'M3 11V4a1 1 0 0 1 1-1h7l10 10-8 8L3 11ZM7.5 7.5h.01',
  mail: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM4 7l8 6 8-6',
  table: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 10h18M3 15h18M10 4v16',
  file: 'M6 3h8l5 5v13H6V3ZM14 3v5h5M9 13h7M9 17h5',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
} as const;

function Icon({ name, className }: { name: keyof typeof ICONS; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-7 w-7 flex-shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

// Corpus réels du cube. Quota épuisé ou lecture impossible : la case garde son exemple, avec un lien vers les démos.
async function loadLiveDemos(): Promise<Record<string, LiveDemo>> {
  const entries = await Promise.all(
    PUBLIC_DEMOS.map(async (demo) => {
      try {
        const config = await loadCachedPublicWidgetConfig(demo.corpusId);
        return config.appearance && !config.unavailable ? ([demo.id, { corpusId: demo.corpusId, config }] as const) : null;
      } catch (err) {
        logWarn('landing.live_demo_failed', { demo: demo.id, error: err instanceof Error ? err.message : String(err) });
        return null;
      }
    })
  );
  return Object.fromEntries(entries.filter((e) => e !== null));
}

export default async function LandingPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    live,
  ] = await Promise.all([supabase.auth.getUser(), loadLiveDemos()]);
  const isLoggedIn = !!user;
  const start = isLoggedIn ? '/dashboard' : '/signup';

  return (
    <div className="bg-brand-50 text-[17px] leading-7 text-brand-950">
      <TopNav isLoggedIn={isLoggedIn} onLanding />
      <main>
        <Hero live={live} />
        <Sources />
        <Capacites />
        <Testimonials />
        <Security />
        <Pricing isLoggedIn={isLoggedIn} />
        <Faq />
        <FinalCta start={start} isLoggedIn={isLoggedIn} />
      </main>
      <Footer />
    </div>
  );
}

function Hero({ live }: { live: Record<string, LiveDemo> }) {
  const points = [
    { icon: 'clock', title: 'Il répond à toute heure', body: 'Le soir, le week-end, ou quand votre équipe est déjà en ligne avec un client.' },
    { icon: 'tag', title: 'Il chiffre selon vos tarifs', body: 'Il consulte vos fiches, calcule le total et indique la disponibilité.' },
    { icon: 'mail', title: 'Il vous transmet les demandes', body: 'Demandes de devis et de rappel arrivent directement par email.' },
  ] as const;
  return (
    // Téléphone : le cube vient juste après les boutons, avant les trois arguments.
    <div className={`${wrap} grid gap-x-14 gap-y-10 pb-16 pt-6 lg:grid-cols-[1.1fr_1fr] lg:grid-rows-[auto_1fr]`}>
      <div className="flex flex-col gap-6 lg:pt-4">
        <h1 className="font-display text-[2.5rem] font-extrabold leading-[1.08] tracking-[-0.015em] sm:text-[3.25rem] xl:text-[3.75rem]">
          Vos clients posent la question. <span className="text-brand-500">Votre catalogue répond.</span>
        </h1>
        <p className="max-w-[31rem] text-xl leading-[30px]">
          Un assistant qui connaît vos produits, vos prix et votre stock. Il conseille vos clients sur votre site, quel que
          soit votre métier.
        </p>
        <div className="flex flex-wrap gap-3.5">
          <Link href="/demos" className={`${btnPrimary} h-14 px-7 text-lg`}>
            Essayer une démo
          </Link>
          <a href="#tarifs" className={`${btn} h-14 px-6 text-lg ring-2 ring-inset ring-brand-950 hover:bg-white focus-visible:outline-brand-500`}>
            Voir les tarifs
          </a>
        </div>
        <p className="text-base leading-6 text-slate-600">Sur votre site, avec votre catalogue. Dès <span className="whitespace-nowrap">{PLAN_PRICES.pro}</span> par mois.</p>
      </div>

      <section id="metiers" aria-labelledby="metiers-titre" className="w-full max-w-[31.25rem] scroll-mt-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:justify-self-end">
        <CubeMetiers
          live={live}
          cardsNote={`Fiches illustrées à partir de l’offre ${PLAN_LABELS.pme}, ${PLAN_PRICES.pme} par mois.`}
        />
      </section>

      <div className="flex max-w-[34rem] flex-col gap-5 border-t border-brand-200 pt-7">
        <h2 className="font-display text-[1.625rem] font-extrabold leading-8 tracking-[-0.01em]">Votre meilleur commercial, pour chaque visiteur.</h2>
        <ul className="flex flex-col gap-5">
          {points.map((p) => (
            <li key={p.title} className="flex gap-4">
              <Icon name={p.icon} className="text-brand-500" />
              <div>
                <h3 className="font-display text-[19px] font-bold leading-[26px]">{p.title}</h3>
                <p className="leading-[25px]">{p.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Sources() {
  const sources = [
    { icon: 'table', title: 'Un tableau de produits', body: 'Le fichier Excel ou l’export de votre boutique, avec les prix, le stock et les photos.' },
    { icon: 'file', title: 'Des fiches en PDF', body: 'Notices, tarifs, brochures, même scannés.' },
    { icon: 'web', title: 'Votre site internet', body: 'Il lit vos pages et les relit régulièrement si vous le souhaitez.' },
  ] as const;
  return (
    <section id="fonctionnement" aria-labelledby="fonctionnement-titre" className="scroll-mt-[72px] bg-brand-500 py-16 text-white lg:py-[72px]">
      <div className={wrap}>
        <h2 id="fonctionnement-titre" className={`${h2} max-w-[40rem]`}>
          Il s’appuie sur vos documents existants.
        </h2>
        <ul className="mt-9 grid gap-9 md:grid-cols-3">
          {sources.map((s) => (
            <li key={s.title} className="flex flex-col gap-2.5">
              <Icon name={s.icon} className="text-brass-200" />
              <h3 className="font-display text-[22px] font-bold leading-7">{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-9 border-t border-brand-400 pt-6 text-lg">
          Une ligne à coller sur votre site, et il répond. Vous gardez la main sur son ton et sur ce qu’il a le droit de dire.
        </p>
      </div>
    </section>
  );
}

function Capacites() {
  return (
    <section aria-labelledby="capacites-titre" className="bg-white py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="capacites-titre" className={`${h2} mb-8 max-w-[42rem]`}>
          Des réponses vérifiables, des demandes suivies.
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <article className="flex flex-col gap-3.5 rounded-3xl bg-brand-50 p-[26px]">
            <h3 className="font-display text-[21px] font-extrabold tracking-tight">Il cite ses sources</h3>
            <p className="mt-auto rounded-xl bg-white p-3.5 text-sm leading-[22px] text-slate-600">
              « Annulation plus de 60 jours avant le départ : <mark className="rounded bg-brass-200 px-1 text-brand-950">50 € par personne</mark>. »
              <br />
              <span className="text-xs text-slate-600">Conditions générales de vente : voyages</span>
            </p>
          </article>
          <article className="flex flex-col gap-3.5 rounded-3xl bg-brand-50 p-[26px]">
            <h3 className="font-display text-[21px] font-extrabold tracking-tight">Chaque demande vous parvient</h3>
            <p className="mt-auto rounded-xl bg-white p-3.5 text-sm leading-[22px]">
              <span className="inline-flex items-center gap-1.5 font-bold text-brand-700">
                <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-brand-500" />
                Nouveau contact
              </span>
              <br />
              Souhaite un devis pour un séminaire de 30 personnes
              <br />
              <span className="text-xs text-slate-600">Envoyé par email et vers votre CRM</span>
            </p>
          </article>
          <article className="flex flex-col gap-3.5 rounded-3xl bg-brand-50 p-[26px]">
            <h3 className="font-display text-[21px] font-extrabold tracking-tight">Il dit ce qui manque</h3>
            <div className="mt-auto flex flex-col gap-2 text-sm">
              {['« Livrez-vous en Belgique ? »', '« Prenez-vous de nouveaux patients ? »'].map((q) => (
                <span key={q} className="flex justify-between gap-2 rounded-[10px] bg-white px-3 py-2.5">
                  <span>{q}</span>
                  <strong className="whitespace-nowrap text-brass-700">sans réponse</strong>
                </span>
              ))}
            </div>
          </article>
        </div>
        <p className="mt-6 text-[15px] text-slate-600">
          <span className="mr-2 rounded-full bg-brass-100 px-2.5 py-1 text-xs font-semibold text-brass-800">Bientôt</span>
          Boutiques en ligne : quand un visiteur hésite devant son panier, l’assistant lui propose son aide avant qu’il ne parte.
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
  // Personnes réelles, avis validés par le fondateur (2026-12-25). Les avis à recueillir ne s'affichent pas en production.
  const quotes: Quote[] = [
    {
      quote:
        'Mes notes clients et mes process sont accessibles en quelques secondes, sans avoir à fouiller dans mes dossiers : c’est devenu mon second cerveau pour mon activité d’accompagnement. J’ai même pu ajouter un chatbot commercial à mon site web en quelques clics.',
      name: 'Willy Duong',
      role: 'Accompagnateur business, indépendant',
    },
    {
      quote:
        'Nos patients obtiennent des réponses précises à toute heure, tirées directement de notre documentation. Nous avons nettement réduit le temps passé sur les questions répétitives.',
      name: 'Véronique Gros',
      role: 'Fondatrice du pôle podologie, Maison de santé Carnot',
    },
    {
      quote:
        'Installé en deux heures, le chatbot cite les passages de nos contrats et rassure nos prospects avant même le premier appel.',
      name: 'Laurent Martin',
      role: 'Responsable commercial chez Speedmedia Services',
    },
    {
      quote: '[Avis à recueillir : questions de comptoir traitées, temps gagné, demandes reçues hors horaires.]',
      name: '[Client pilote]',
      role: '[Négoce de matériaux]',
      placeholder: true,
    },
  ];
  const visible = quotes.filter((q) => SHOW_PLACEHOLDERS || !q.placeholder);
  return (
    <section aria-labelledby="avis-titre" className="py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="avis-titre" className={`${h2} mb-8`}>
          Ce qu’en disent nos utilisateurs.
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {visible.map((t) => (
            <figure key={t.name + t.role} className="flex flex-col gap-6 rounded-3xl bg-white p-7">
              <blockquote className="text-[17px] leading-7">« {t.quote} »</blockquote>
              <figcaption className="mt-auto flex items-center gap-3">
                <span aria-hidden className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-brand-500 font-display font-extrabold text-white">
                  {t.name.replace(/[^A-ZÀ-Ý]/g, '').slice(0, 2) || '?'}
                </span>
                <span className="text-sm leading-5">
                  <strong className="block font-display font-bold">{t.name}</strong>
                  <span className="text-slate-600">{t.role}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Security() {
  const items = [
    { title: 'Données cloisonnées', body: 'Chaque entreprise a un espace isolé au niveau de la base de données : aucune autre ne voit vos documents ni vos conversations.' },
    { title: 'Jamais d’entraînement', body: 'Vos documents servent uniquement à vos réponses. Ils ne servent jamais à entraîner un modèle et ne sont jamais partagés.' },
    { title: 'Protégé du détournement', body: 'Une consigne cachée dans un document ou un message reste une donnée, pas un ordre : défenses éprouvées par des attaques automatisées.' },
    { title: 'Accès maîtrisés', body: 'Corpus public ou privé, droits par connecteur, clés d’accès révocables, suppression de vos données sur demande.' },
  ];
  return (
    <section id="securite" aria-labelledby="securite-titre" className="scroll-mt-20 bg-white py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="securite-titre" className={`${h2} mb-8 max-w-[42.5rem]`}>
          Vos données restent les vôtres.
        </h2>
        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {items.map((it) => (
            <div key={it.title} className="border-t-2 border-brand-200 pt-5">
              <h3 className="mb-2 font-display text-[21px] font-bold leading-7">{it.title}</h3>
              <p className="text-slate-600">{it.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// 1 crédit ≈ 2,5 questions courantes (lib/billing/credits.ts).
function creditsLine(credits: number | null) {
  const n = credits ?? 0;
  return `${n.toLocaleString('fr-FR')} crédits par mois, environ ${(n * 2.5).toLocaleString('fr-FR')} questions courantes`;
}

function Pricing({ isLoggedIn }: { isLoggedIn: boolean }) {
  // Paliers lus dans lib/billing/plans.ts : le tableau de bord et la page d'accueil décrivent les mêmes offres.
  return (
    <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-20 py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="tarifs-titre" className={h2}>
          Des crédits inclus chaque mois, sans surprise.
        </h2>
        <p className="mb-8 mt-4 max-w-2xl text-slate-600">
          1 crédit couvre environ 2,5 questions courantes. Les questions sur de longs documents et l’analyse de documents en
          consomment davantage. Sans engagement, {PRICE_TAX_NOTE}.
        </p>
        <div className="mb-6 flex flex-col gap-4 rounded-[18px] bg-white px-5 py-5 sm:flex-row sm:items-center sm:gap-8">
          <div className="sm:w-44">
            <h3 className="font-display text-lg font-extrabold">{PLAN_LABELS.free}</h3>
            <p className="text-sm leading-5 text-slate-500">{PLAN_TAGLINES.free}</p>
          </div>
          <p className="font-display text-[34px] font-extrabold leading-[38px] tracking-[-0.03em]">{PLAN_PRICES.free}</p>
          <ul className="flex-1 space-y-1 text-sm leading-5 text-slate-600">
            <li>{creditsLine(PLAN_LIMITS.free)}</li>
            {PLAN_FEATURES.free.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <Link href={isLoggedIn ? '/dashboard/plan' : '/signup'} className={`${btnQuiet} h-11 px-6 text-[15px]`}>
            Commencer
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PLAN_ORDER.filter((plan) => plan !== 'free').map((plan) => {
            const featured = plan === 'pro';
            const limit = PLAN_LIMITS[plan];
            const cta = `${featured ? `${btn} bg-white text-brand-800 hover:bg-brand-100 focus-visible:outline-white` : btnQuiet} mt-auto h-11 text-[15px]`;
            return (
              <div
                key={plan}
                className={`relative flex flex-col gap-1.5 rounded-[18px] px-5 py-6 ${featured ? 'bg-brand-500 text-white' : 'bg-white'}`}
              >
                {featured && (
                  <span className="absolute -top-3 left-5 rounded-full bg-brass-200 px-3 py-0.5 text-xs font-semibold text-brand-950">
                    Avec votre catalogue
                  </span>
                )}
                <h3 className="font-display text-lg font-extrabold">{PLAN_LABELS[plan]}</h3>
                <p className={`min-h-10 text-sm leading-5 ${featured ? 'text-brand-100' : 'text-slate-500'}`}>{PLAN_TAGLINES[plan]}</p>
                <p className="mt-2.5 font-display text-[34px] font-extrabold leading-[38px] tracking-[-0.03em]">
                  {PLAN_PRICE_FROM.includes(plan) && <span className={`text-[13px] font-semibold tracking-normal ${featured ? 'text-brand-100' : 'text-slate-500'}`}>Dès </span>}
                  {PLAN_PRICES[plan]}
                  <span className={`text-[13px] font-semibold tracking-normal ${featured ? 'text-brand-100' : 'text-slate-500'}`}> / mois</span>
                </p>
                <p className={`text-sm ${featured ? 'text-white' : 'text-slate-600'}`}>
                  {limit === null ? CUSTOM_QUOTE_LABEL : creditsLine(limit)}
                </p>
                <ul className={`mb-5 mt-3 space-y-1.5 text-sm leading-5 ${featured ? 'text-white' : 'text-slate-600'}`}>
                  {PLAN_FEATURES[plan].map((f) => (
                    <li key={f} className="flex gap-2">
                      <svg viewBox="0 0 24 24" className={`mt-0.5 h-4 w-4 flex-shrink-0 ${featured ? 'text-brass-200' : 'text-success-600'}`} fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                      {f}
                    </li>
                  ))}
                </ul>
                {plan === 'metier' ? (
                  <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={cta}>
                    Nous contacter
                  </a>
                ) : (
                  <Link href={isLoggedIn ? '/dashboard/plan' : '/signup'} className={cta}>
                    {`Choisir ${PLAN_LABELS[plan]}`}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-8">
          <SetupOffer contactUrl={WHATSAPP} heading="h3" buttonClassName={`${btnPrimary} h-11 px-6 text-[15px]`} />
        </div>
        <p className="mt-5 max-w-3xl text-[15px] text-slate-600">{INDEXING_NOTE}</p>
        <p className="mt-3 max-w-3xl text-[15px] text-slate-600">
          Au-delà de votre quota, choisissez : vos corpus s’arrêtent jusqu’au mois suivant, ou continuent et les crédits
          supplémentaires sont facturés {OVERAGE_PRICE} les 100. Une jauge et des alertes à 80 % et 100 % vous préviennent avant.
        </p>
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
      q: 'Quels formats de documents sont supportés ?',
      a: 'PDF (y compris scannés), images (PNG, JPG, WebP), Word, texte, CSV, Excel, pages web et enregistrements audio.',
    },
    {
      q: 'Un corpus peut-il servir à la fois à mon équipe et à mon site ?',
      a: 'Chaque corpus est soit privé, réservé à votre équipe, soit public, intégrable à votre site. Vous pouvez en créer plusieurs et passer de l’un à l’autre. Les corpus qui contiennent des réunions ou des pièces administratives restent privés, pour protéger vos données internes.',
    },
    {
      q: 'Puis-je modifier un corpus après sa création ?',
      a: 'Oui. Documents, consignes, fonctionnalités activées, apparence du widget : tout se règle à tout moment depuis sa page, sans repartir de zéro.',
    },
  ];
  return (
    <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-20 bg-white py-16 lg:py-20">
      <div className={`${wrap} grid gap-12 lg:grid-cols-[0.8fr_1.2fr]`}>
        <div>
          <h2 id="faq-titre" className={h2}>
            Les questions qu’on nous pose
          </h2>
          <div className="mt-8 rounded-3xl bg-brand-50 p-6">
            <p className="font-display font-bold">Une autre question ?</p>
            <p className="mt-1 text-[15px] text-slate-600">Écrivez-nous, on vous répond rapidement.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="tel:+33744847992" className={`${btnPrimary} h-11 px-4 text-[15px]`}>
                07 44 84 79 92
              </a>
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={`${btn} h-11 bg-white px-4 text-[15px] text-brand-800 hover:bg-brand-100 focus-visible:outline-brand-500`}>
                WhatsApp
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-brand-200">
          {items.map((item, i) => (
            <details key={item.q} open={i === 0} className="group border-b border-brand-200 py-5">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-display text-[19px] font-bold leading-7 [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="text-2xl leading-7 text-brand-500 transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-2.5 text-slate-600">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta({ start, isLoggedIn }: { start: string; isLoggedIn: boolean }) {
  return (
    <section aria-labelledby="cta-titre" className="py-16 lg:py-20">
      <div className={wrap}>
        <div className="grid items-center gap-10 rounded-[28px] bg-brand-500 px-8 py-14 text-white sm:px-16 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <h2 id="cta-titre" className="font-display text-[2.25rem] font-extrabold leading-[1.1] tracking-[-0.015em] sm:text-[2.875rem]">
              <span className="block">Confiez-lui votre catalogue.</span> <span className="block">Il répond dès ce soir.</span>
            </h2>
            <p className="mt-[18px] text-lg">
              Pilote gratuit et sans engagement pour les premières entreprises. Importez votre fichier, posez vos questions,
              jugez sur pièce.
            </p>
          </div>
          <div className="flex flex-col items-start gap-3">
            <Link href={start} className={`${btn} h-14 bg-white px-5 text-base text-brand-800 sm:px-7 sm:text-lg hover:bg-brand-100 focus-visible:outline-white`}>
              {isLoggedIn ? 'Ouvrir mon espace' : 'Créer mon compte gratuitement'}
            </Link>
            <span className="text-[15px]">Sans carte bancaire, {PLAN_LIMITS.free} crédits offerts chaque mois.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-brand-200 py-7">
      <div className={`${wrap} flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600`}>
        <span className="flex items-center gap-2.5 font-display font-extrabold tracking-[-0.03em]">
          <LogoMark className="h-[30px] w-[30px]" />
          <Wordmark />
        </span>
        <nav aria-label="Liens légaux" className="flex flex-wrap gap-5">
          <Link href="/legal/mentions-legales" className="hover:text-slate-900">Mentions légales</Link>
          <Link href="/legal/confidentialite" className="hover:text-slate-900">Confidentialité</Link>
          <Link href="/legal/cgu" className="hover:text-slate-900">CGU</Link>
        </nav>
      </div>
    </footer>
  );
}
