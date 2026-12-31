import Image from 'next/image';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import ShopDeck, { type LiveDemo } from '@/components/landing/ShopDeck';
import type { ProductCard } from '@/lib/chat/productCards';
import { loadCachedPublicWidgetConfig } from '@/lib/chat/cachedWidgetConfig';
import { demoProductCard } from '@/lib/landing/demoCatalogs';
import { PUBLIC_DEMOS } from '@/lib/landing/demos';
import { LANDING_SHOPS } from '@/lib/landing/shops';
import { CONTACT_PHONE, CONTACT_PHONE_HREF, CONTACT_WHATSAPP } from '@/lib/siteIdentity';
import { logWarn } from '@/lib/logger';
import SetupOffer from '@/components/SetupOffer';
import { landingFont } from '@/components/landing/font';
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

// Page d'accueil publique, direction « en vrai » (roadmap V2 P6.43) : vraies photos, mots simples, noir sur blanc.
// Versions d'avant : étiquettes git accueil-avant-photos-2026-12-29 (cube) et accueil-avant-cube-2026-12-28.

const SHOW_PLACEHOLDERS = process.env.NODE_ENV !== 'production';
const WHATSAPP = CONTACT_WHATSAPP;

const wrap = 'mx-auto w-full max-w-[75rem] px-5 sm:px-8';
const btn =
  'inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const btnPrimary = `${btn} bg-slate-900 text-white hover:bg-slate-700 focus-visible:outline-brand-500`;
const btnQuiet = `${btn} bg-slate-100 text-slate-900 hover:bg-slate-200 focus-visible:outline-brand-500`;
const h2 = 'text-balance text-[2rem] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[2.75rem]';

// Corpus réels des cartes. Quota épuisé ou lecture impossible : la carte montre un exemple écrit d'avance.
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

// Fiches de l'exemple de secours, lues dans le catalogue de chaque démo.
function exampleCards(): Record<string, ProductCard[]> {
  return Object.fromEntries(
    LANDING_SHOPS.map((shop) => {
      const catalog = PUBLIC_DEMOS.find((d) => d.id === shop.demoId)?.shop ?? '';
      return [shop.id, shop.example.refs.map((ref) => demoProductCard(catalog, ref)).filter((c) => c !== null)];
    })
  );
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
    <div className={`${landingFont} bg-white text-[17px] leading-7 text-slate-900`}>
      <TopNav isLoggedIn={isLoggedIn} onLanding />
      <main>
        <Hero live={live} start={start} isLoggedIn={isLoggedIn} />
        <Lecture />
        <Vendeur />
        <Demandes start={start} isLoggedIn={isLoggedIn} />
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

function Hero({ live, start, isLoggedIn }: { live: Record<string, LiveDemo>; start: string; isLoggedIn: boolean }) {
  const points = [
    { title: 'Il répond même quand vous êtes fermé', body: 'Le soir, le week-end, ou en plein rush.' },
    { title: 'Il conseille le bon produit', body: 'Selon le besoin et le budget, avec vos vrais prix.' },
    { title: 'Il vous amène des clients', body: 'Demandes de devis et de rappel arrivent par email.' },
  ];
  return (
    // overflow-x-clip : une carte qui change de place dépasse un instant sur le côté. Téléphone : le chat passe avant les trois points.
    <div className="overflow-x-clip">
      <div className={`${wrap} grid gap-x-12 gap-y-9 pb-16 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.85fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-y-7 lg:pb-20`}>
        <div className="flex flex-col gap-5 lg:row-start-2">
          <h1 className="text-balance text-[2.375rem] font-semibold leading-[1.08] tracking-[-0.025em] sm:text-[3rem]">
            Vos clients ont des questions. Votre site y répond.
          </h1>
          <p className="max-w-[31rem] text-pretty text-xl leading-[1.45] text-slate-500">
            Corpus.ai ajoute à votre site un vendeur qui répond, conseille le bon produit et calcule le total, jour et nuit.
          </p>
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-3">
            <Link href={start} className={`${btnPrimary} h-[3.125rem] px-[22px] text-[17px]`}>
              {isLoggedIn ? 'Ouvrir mon espace' : 'Créer mon compte'}
            </Link>
            <a href="#tarifs" className="py-2.5 text-base text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">
              Gratuit pour essayer, dès {PLAN_PRICES.pro} par mois avec votre catalogue
            </a>
          </div>
        </div>
        <section id="essai" aria-labelledby="essai-titre" className="min-w-0 scroll-mt-24 lg:col-start-2 lg:row-span-4 lg:row-start-1">
          <ShopDeck
            live={live}
            examples={exampleCards()}
            cardsNote={`Fiches illustrées à partir de l’offre ${PLAN_LABELS.pme}, ${PLAN_PRICES.pme} par mois.`}
          />
        </section>
        <ul className="flex flex-col gap-4 border-t border-slate-200 pt-6 lg:row-start-3">
          {points.map((p) => (
            <li key={p.title}>
              <p className="font-semibold leading-6">{p.title}</p>
              <p className="text-base leading-6 text-slate-500">{p.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Lecture() {
  // Échanges inventés, compris de tous : ni référence ni terme de métier dans les textes de cette page (P6.43).
  const examples = [
    { photo: 'canape', alt: 'Canapé en cuir rouge dans un salon clair', question: 'Vous l’avez en bleu ?', answer: 'Oui, il en reste deux en stock.', source: 'Trouvé dans la liste de vos produits' },
    { photo: 'velo', alt: 'Vélo ancien contre un mur de brique', question: 'Quelle taille si je mesure 1,65 m ?', answer: 'La taille M. La S serait un peu juste.', source: 'Trouvé dans une brochure en PDF' },
    { photo: 'plante', alt: 'Plante en pot posée sur une table, près de livres', question: 'Elle demande beaucoup d’eau ?', answer: 'Non, un arrosage par semaine suffit.', source: 'Trouvé sur une page de votre site' },
  ];
  return (
    <section id="fonctionnement" aria-labelledby="fonctionnement-titre" className="scroll-mt-20 pb-20">
      <div className={wrap}>
        <h2 id="fonctionnement-titre" className={h2}>
          Il connaît vos produits par cœur.
        </h2>
        <p className="mb-8 mt-3.5 max-w-[42rem] text-pretty text-xl leading-[1.45] text-slate-500">
          Donnez-lui votre liste de produits, vos brochures ou l’adresse de votre site. Il répond à vos clients avec vos prix et vos informations, et le dit quand il ne sait pas.
        </p>
        <ul className="grid gap-x-[22px] gap-y-8 md:grid-cols-3">
          {examples.map((e) => (
            <li key={e.photo}>
              <Image
                src={`/landing/photos/${e.photo}.jpg`}
                alt={e.alt}
                width={900}
                height={1000}
                sizes="(min-width: 768px) 380px, 100vw"
                className={`aspect-[9/10] w-full rounded-2xl object-cover ${e.photo === 'plante' ? 'brightness-90' : ''}`}
              />
              <p className="mt-4 text-[22px] font-semibold leading-[1.3]">« {e.question} »</p>
              <p className="mt-1.5 text-lg leading-7">{e.answer}</p>
              <p className="mt-2 text-sm text-slate-500">{e.source}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Vendeur() {
  // Seulement ce qui existe : le widget relance un panier, il n'y ajoute pas de produit (roadmap V2 P6.36, P6.46).
  const skills = [
    { title: 'Il conseille le bon produit', body: 'Le client décrit son besoin et son budget. Il cherche dans votre catalogue et propose ce qui convient.', note: `Dès l’offre ${PLAN_LABELS.pro}` },
    { title: 'Il montre vos produits', body: 'Photo, prix, disponibilité et bouton vers la fiche, directement dans la conversation.', note: `Dès l’offre ${PLAN_LABELS.pme}` },
    { title: 'Il calcule le total', body: 'Douze plaques et deux sacs d’enduit ? Il fait le compte avec vos prix, avant même la commande.' },
    { title: 'Il rattrape les paniers oubliés', body: 'Un panier rempli, puis plus rien ? Il propose son aide avant que le client s’en aille.', note: 'Sur demande, selon votre boutique' },
    { title: 'Il prend les demandes de rendez-vous', body: 'Le client indique quand le rappeler : vous recevez la demande par email.' },
    { title: 'Il parle la langue du client', body: 'On lui écrit en anglais ou en espagnol ? Il répond dans la même langue, sans que vous ayez rien à traduire.' },
  ];
  return (
    <section aria-labelledby="vendeur-titre" className="bg-slate-50 py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="vendeur-titre" className={h2}>
          Un vendeur de plus sur votre site.
        </h2>
        <p className="mb-9 mt-3.5 max-w-[42rem] text-pretty text-xl leading-[1.45] text-slate-500">
          Il ne se contente pas de répondre : il accompagne vos clients jusqu’à la commande.
        </p>
        <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((s) => (
            <li key={s.title} className="border-t border-slate-300 pt-5">
              <h3 className="text-[21px] font-semibold leading-7">{s.title}</h3>
              <p className="mt-2 text-slate-600">{s.body}</p>
              {s.note && <p className="mt-2 text-sm text-slate-500">{s.note}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Demandes({ start, isLoggedIn }: { start: string; isLoggedIn: boolean }) {
  return (
    <section aria-labelledby="demandes-titre" className="bg-slate-900 py-16 text-white">
      <div className={`${wrap} flex flex-wrap items-end justify-between gap-x-12 gap-y-7`}>
        <div className="max-w-[45rem]">
          <h2 id="demandes-titre" className={h2}>
            Un client intéressé ? Vous recevez sa demande par email.
          </h2>
          <p className="mt-4 max-w-[39rem] text-[19px] leading-[1.5] text-slate-300">
            Son besoin, ses coordonnées, et vous n’avez plus qu’à le rappeler. Vous choisissez le ton du vendeur et ce qu’il a le droit de dire.
          </p>
        </div>
        <Link href={start} className={`${btn} h-[3.125rem] bg-white px-[22px] text-[17px] text-slate-900 hover:bg-slate-200 focus-visible:outline-white`}>
          {isLoggedIn ? 'Ouvrir mon espace' : 'Créer mon compte'}
        </Link>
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
            <figure key={t.name + t.role} className="flex flex-col gap-6 rounded-2xl bg-slate-50 p-7">
              <blockquote className="text-[17px] leading-7">« {t.quote} »</blockquote>
              <figcaption className="mt-auto flex items-center gap-3">
                <span aria-hidden className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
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
    { title: 'Jamais d’entraînement', body: 'Vos documents servent uniquement à vos réponses. Ils ne servent jamais à entraîner un modèle et ne sont jamais partagés avec d’autres clients.' },
    { title: 'Protégé du détournement', body: 'Une consigne cachée dans un document ou un message reste une donnée, pas un ordre : défenses éprouvées par des attaques automatisées.' },
    { title: 'Accès maîtrisés', body: 'Corpus public ou privé, droits par connecteur, clés d’accès révocables, suppression de vos données sur demande.' },
  ];
  return (
    <section id="securite" aria-labelledby="securite-titre" className="scroll-mt-20 border-t border-slate-200 py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="securite-titre" className={`${h2} mb-8 max-w-[42.5rem]`}>
          Vos données restent les vôtres.
        </h2>
        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {items.map((it) => (
            <div key={it.title} className="border-t border-slate-300 pt-5">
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
    <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-20 bg-slate-50 py-16 lg:py-20">
      <div className={wrap}>
        <h2 id="tarifs-titre" className={h2}>
          Des crédits inclus chaque mois, sans surprise.
        </h2>
        <p className="mb-8 mt-4 max-w-2xl text-slate-600">
          1 crédit couvre environ 2,5 questions courantes. Les questions sur de longs documents et l’analyse de documents en
          consomment davantage. Sans engagement, {PRICE_TAX_NOTE}.
        </p>
        <div className="mb-6 flex flex-col gap-4 rounded-2xl bg-white px-5 py-5 sm:flex-row sm:items-center sm:gap-8">
          <div className="sm:w-44">
            <h3 className="font-display text-lg font-semibold">{PLAN_LABELS.free}</h3>
            <p className="text-sm leading-5 text-slate-500">{PLAN_TAGLINES.free}</p>
          </div>
          <p className="font-display text-[34px] font-semibold leading-[38px] tracking-[-0.03em]">{PLAN_PRICES.free}</p>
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
            const cta = `${featured ? `${btn} bg-white text-slate-900 hover:bg-slate-200 focus-visible:outline-white` : btnQuiet} mt-auto h-11 text-[15px]`;
            return (
              <div
                key={plan}
                className={`relative flex flex-col gap-1.5 rounded-2xl px-5 py-6 ${featured ? 'bg-slate-900 text-white' : 'bg-white'}`}
              >
                {featured && (
                  <span className="absolute -top-3 left-5 rounded-full bg-brass-200 px-3 py-0.5 text-xs font-semibold text-slate-900">
                    Avec votre catalogue
                  </span>
                )}
                <h3 className="font-display text-lg font-semibold">{PLAN_LABELS[plan]}</h3>
                <p className={`min-h-10 text-sm leading-5 ${featured ? 'text-slate-300' : 'text-slate-500'}`}>{PLAN_TAGLINES[plan]}</p>
                <p className="mt-2.5 font-display text-[34px] font-semibold leading-[38px] tracking-[-0.03em]">
                  {PLAN_PRICE_FROM.includes(plan) && <span className={`text-[13px] font-semibold tracking-normal ${featured ? 'text-slate-300' : 'text-slate-500'}`}>Dès </span>}
                  {PLAN_PRICES[plan]}
                  <span className={`text-[13px] font-semibold tracking-normal ${featured ? 'text-slate-300' : 'text-slate-500'}`}> / mois</span>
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
    <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-20 border-t border-slate-200 py-16 lg:py-20">
      <div className={`${wrap} grid gap-12 lg:grid-cols-[0.8fr_1.2fr]`}>
        <div>
          <h2 id="faq-titre" className={h2}>
            Les questions qu’on nous pose
          </h2>
          <div className="mt-8 rounded-2xl bg-slate-50 p-6">
            <p className="font-display font-bold">Une autre question ?</p>
            <p className="mt-1 text-[15px] text-slate-600">Écrivez-nous, on vous répond rapidement.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={CONTACT_PHONE_HREF} className={`${btnPrimary} h-11 px-4 text-[15px]`}>
                {CONTACT_PHONE}
              </a>
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={`${btn} h-11 bg-white px-4 text-[15px] text-slate-900 hover:bg-slate-200 focus-visible:outline-brand-500`}>
                WhatsApp
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-200">
          {items.map((item, i) => (
            <details key={item.q} open={i === 0} className="group border-b border-slate-200 py-5">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-display text-[19px] font-bold leading-7 [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="text-2xl leading-7 text-slate-500 transition-transform group-open:rotate-45">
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
    <section aria-labelledby="cta-titre" className="bg-slate-50 py-16 lg:py-20">
      <div className={`${wrap} flex flex-wrap items-end justify-between gap-x-12 gap-y-7`}>
        <div className="max-w-[43rem]">
          <h2 id="cta-titre" className={h2}>
            Essayez-le sur votre site.
          </h2>
          <p className="mt-4 text-[19px] leading-[1.5] text-slate-500">
            Donnez-lui vos pages ou vos documents, posez vos questions, jugez sur pièce. Votre catalogue produits dès l’offre {PLAN_LABELS.pro}.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2.5">
          <Link href={start} className={`${btnPrimary} h-[3.125rem] px-[22px] text-[17px]`}>
            {isLoggedIn ? 'Ouvrir mon espace' : 'Créer mon compte gratuitement'}
          </Link>
          <span className="text-[15px] text-slate-500">Sans carte bancaire, {PLAN_LIMITS.free} crédits offerts chaque mois.</span>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 py-7">
      <div className={`${wrap} flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600`}>
        <span className="flex items-center gap-2.5 font-display font-semibold tracking-[-0.03em]">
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
