import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import Pieuvre from '@/components/landing/Pieuvre';
import MetierDemo from '@/components/landing/MetierDemo';
import {
  PLAN_FEATURES,
  PLAN_LABELS,
  PLAN_LIMITS,
  PLAN_ORDER,
  PLAN_PRICES,
  PLAN_TAGLINES,
} from '@/lib/billing/plans';

// Page d'accueil publique, direction « V2 » (refonte P6.6, 2026-12-12) : nuit
// profonde, vert signal pour ce qui est vivant, la « pieuvre » comme fil rouge.

const SHOW_PLACEHOLDERS = process.env.NODE_ENV !== 'production';
const WHATSAPP = 'https://wa.me/33744847992';

const wrap = 'mx-auto w-full max-w-[75rem] px-5 sm:px-8';
const btn =
  'inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const btnSignal = `${btn} bg-signal-400 text-night-950 hover:bg-signal-500 focus-visible:outline-signal-400`;
const kicker = 'font-mono text-[13px] tracking-[0.1em]';
const h2 = 'font-display font-extrabold tracking-[-0.04em] text-slate-900';

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Mark({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`flex h-[30px] w-[30px] items-center justify-center rounded-lg ${dark ? 'bg-slate-900' : 'bg-signal-400'}`}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
        <path d="M7 2 H15 L20 7 V19 Q20 22 17 22 H7 Q4 22 4 19 V5 Q4 2 7 2 Z" className={dark ? 'fill-signal-400' : 'fill-night-950'} />
      </svg>
    </span>
  );
}

function DotGrid({ id }: { id: string }) {
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" className="fill-night-700" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isLoggedIn = !!user;
  const start = isLoggedIn ? '/dashboard' : '/signup';

  return (
    <div className="bg-slate-50 text-[17px] leading-7 text-slate-900">
      <Hero isLoggedIn={isLoggedIn} start={start} />
      <main>
        <Metiers />
        <HowItWorks />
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

function Hero({ isLoggedIn, start }: { isLoggedIn: boolean; start: string }) {
  return (
    <header className="relative overflow-hidden bg-night-950 text-night-100">
      <DotGrid id="hero-dots" />
      <nav aria-label="Navigation principale" className={`${wrap} relative flex h-[84px] items-center gap-8`}>
        <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold text-white">
          <Mark />
          Corpus.ai
        </Link>
        <div className="ml-6 hidden gap-7 text-[15px] text-night-300 md:flex">
          <a href="#metiers" className="hover:text-white">Métiers</a>
          <a href="#fonctionnement" className="hover:text-white">Fonctionnement</a>
          <a href="#securite" className="hover:text-white">Sécurité</a>
          <a href="#tarifs" className="hover:text-white">Tarifs</a>
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          {isLoggedIn ? (
            <Link href="/dashboard" className={`${btnSignal} h-11 px-[18px] text-[15px]`}>
              Ouvrir mon espace
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden px-3.5 text-[15px] font-semibold text-night-100 hover:text-white sm:inline">
                Se connecter
              </Link>
              <Link href="/signup" className={`${btnSignal} h-11 px-[18px] text-[15px]`}>
                Essayer gratuitement
              </Link>
            </>
          )}
        </div>
      </nav>

      <div className={`${wrap} relative grid items-center gap-8 pb-24 pt-10 lg:grid-cols-[1fr_1.08fr]`}>
        <div>
          <p className="inline-flex h-[34px] items-center gap-2.5 rounded-full border border-night-600 px-3.5 text-sm font-medium text-night-200">
            <span aria-hidden className="h-2 w-2 rounded-full bg-signal-400" />
            Pilote gratuit, sans engagement
          </p>
          <h1 className="mt-6 font-display text-[2.75rem] font-extrabold leading-[1.05] tracking-[-0.045em] text-white sm:text-6xl sm:leading-[1.06]">
            Vos clients posent la question. <span className="text-signal-400">Votre catalogue répond.</span>
          </h1>
          <p className="mt-6 max-w-[34rem] text-[19px] leading-[30px] text-night-300">
            Corpus.ai relie votre catalogue, vos fiches techniques et les pages de votre site à un assistant qui conseille vos
            visiteurs à toute heure, cite ses sources et vous transmet les demandes sérieuses.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href={start} className={`${btnSignal} h-[52px] px-6 text-base`}>
              {isLoggedIn ? 'Ouvrir mon espace' : 'Créer mon assistant'}
              <Arrow />
            </Link>
            <a href="#metiers" className={`${btn} h-[52px] px-6 text-base text-white ring-[1.5px] ring-inset ring-night-500 hover:ring-night-300 focus-visible:outline-signal-400`}>
              Voir une démonstration
            </a>
          </div>
          <ul className="mt-12 grid gap-5 border-t border-night-700 pt-6 text-sm leading-[21px] text-night-300 sm:grid-cols-3">
            <li>
              <strong className="block font-display text-[15px] text-white">Réponses sourcées</strong>
              Chaque réponse renvoie au passage exact.
            </li>
            <li>
              <strong className="block font-display text-[15px] text-white">Données cloisonnées</strong>
              Votre espace n’est visible que par vous.
            </li>
            <li>
              <strong className="block font-display text-[15px] text-white">Jamais d’entraînement</strong>
              Vos documents ne servent qu’à vous.
            </li>
          </ul>
        </div>

        <div className="relative">
          <Pieuvre />
          <div className="absolute -bottom-16 right-0 hidden w-[330px] rounded-2xl bg-white p-[18px] text-[15px] leading-[22px] text-slate-900 shadow-lifted [transform:perspective(1400px)_rotateY(-16deg)_rotateX(7deg)] motion-safe:animate-drift lg:block">
            <p className="mb-2.5 font-mono text-[11px] tracking-[0.08em] text-slate-500">NÉGOCE DU BOCAGE · WIDGET</p>
            <p className="mb-3 ml-10 rounded-xl rounded-br-[4px] bg-slate-900 px-3 py-2.5 text-white">
              12 plaques BA13 et 2 sacs d’enduit, ça fait combien ?
            </p>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2">
                <span>12 × Plaque BA13 2,70 m</span>
                <strong>103,20 €</strong>
              </div>
              <div className="flex justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2">
                <span>2 × Enduit prise 2 h</span>
                <strong>39,80 €</strong>
              </div>
              <div className="mt-0.5 flex justify-between gap-2 border-t-[1.5px] border-dashed border-slate-300 p-2.5">
                <span className="font-display font-bold">Total HT</span>
                <strong className="font-display text-xl font-extrabold">143,00 €</strong>
              </div>
            </div>
            <p className="mt-2 text-[13px] text-slate-500">
              Source : catalogue plaquiste · en stock
              <span aria-hidden className="text-slate-900 motion-safe:animate-caret"> ▍</span>
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

function Metiers() {
  return (
    <section id="metiers" aria-labelledby="metiers-titre" className="scroll-mt-6 pb-24 pt-28">
      <div className={wrap}>
        <p className={`${kicker} text-brand-700`}>DÉMONSTRATION</p>
        <h2 id="metiers-titre" className={`${h2} mt-3 max-w-[47.5rem] text-[2.5rem] leading-[1.1] sm:text-5xl sm:leading-[52px]`}>
          Il connaît vos produits mieux qu’une fiche. Il les compte, les compare, les chiffre.
        </h2>
        <MetierDemo />
      </div>
    </section>
  );
}

function Layer({ z, delay, className, children }: { z: string; delay: string; className: string; children?: React.ReactNode }) {
  return (
    <div className={`absolute inset-0 rounded-[18px] motion-safe:animate-breathe [transform:translateZ(var(--z))] ${z} ${delay} ${className}`}>
      {children}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    {
      n: '01',
      title: 'Vos sources',
      body: 'Déposez votre catalogue, vos PDF, l’adresse de votre site. Un import de 100 000 produits passe sans doublon.',
    },
    {
      n: '02',
      title: 'Sa mémoire',
      body: 'Chaque fiche, chaque page est lue et reliée aux autres. Votre catalogue devient interrogeable par prix, stock, dimension, date.',
    },
    {
      n: '03',
      title: 'L’assistant',
      body: 'Une ligne de code sur votre site, et il répond. Vous gardez la main sur son ton et ce qu’il a le droit de dire.',
    },
  ];
  return (
    <section id="fonctionnement" aria-labelledby="fonctionnement-titre" className="scroll-mt-6 border-y border-slate-200 bg-white py-24">
      <div className={`${wrap} grid items-center gap-12 lg:grid-cols-2`}>
        <div aria-hidden className="hidden h-[520px] items-center justify-center [perspective:1800px] lg:flex">
          <div className="relative h-[220px] w-[320px] [transform-style:preserve-3d] [transform:rotateX(58deg)_rotateZ(-38deg)]">
            <Layer z="[--z:0px]" delay="" className="flex flex-col gap-2 border-[1.5px] border-slate-300 bg-slate-50 p-[18px]">
              <div className="h-3.5 w-[46%] rounded bg-success-600" />
              <div className="h-2.5 rounded-sm bg-slate-300" />
              <div className="h-2.5 w-4/5 rounded-sm bg-slate-300" />
              <div className="h-2.5 w-[90%] rounded-sm bg-slate-300" />
              <div className="h-2.5 w-[70%] rounded-sm bg-slate-300" />
            </Layer>
            <Layer z="[--z:110px]" delay="[animation-delay:0.4s]" className="overflow-hidden bg-night-950">
              <svg className="h-full w-full">
                <defs>
                  <pattern id="memoire" width="22" height="22" patternUnits="userSpaceOnUse">
                    <circle cx="11" cy="11" r="2.2" className="fill-brand-500" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#memoire)" />
                <path d="M98 66 L160 110 L230 150" className="stroke-signal-400" strokeWidth={1.5} fill="none" />
                <circle cx="160" cy="110" r="9" className="fill-signal-400" />
                <circle cx="98" cy="66" r="6" opacity={0.7} className="fill-signal-400" />
                <circle cx="230" cy="150" r="6" opacity={0.7} className="fill-signal-400" />
              </svg>
            </Layer>
            <Layer
              z="[--z:220px]"
              delay="[animation-delay:0.8s]"
              className="flex flex-col gap-2.5 border-[1.5px] border-brand-500 bg-white p-5 shadow-[0_40px_60px_-30px_rgb(52_71_217/0.45)]"
            >
              <div className="h-[26px] w-[58%] self-end rounded-[10px] bg-slate-900" />
              <div className="h-3 w-[76%] rounded bg-slate-300" />
              <div className="h-3 w-[64%] rounded bg-slate-300" />
              <div className="h-[30px] w-[44%] rounded-lg bg-signal-400" />
            </Layer>
          </div>
        </div>
        <div>
          <p className={`${kicker} text-brand-700`}>FONCTIONNEMENT</p>
          <h2 id="fonctionnement-titre" className={`${h2} mb-8 mt-3 text-[2.5rem] leading-[1.1] sm:text-5xl`}>
            Trois couches. Rien à programmer.
          </h2>
          <ol className="border-b border-slate-200">
            {steps.map((s, i) => (
              <li key={s.n} className="grid grid-cols-[3.5rem_1fr] gap-4 border-t border-slate-200 py-[22px]">
                <span className={`font-display text-[32px] font-extrabold ${i === steps.length - 1 ? 'text-brand-500' : 'text-slate-300'}`}>{s.n}</span>
                <span>
                  <strong className="font-display text-xl font-bold">{s.title}</strong>
                  <br />
                  <span className="text-slate-600">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Capacites() {
  const chips = ['Destination : Asie', 'Départ : février', '2 personnes', '≈ 3 000 €'];
  return (
    <section aria-labelledby="capacites-titre" className="py-28">
      <div className={wrap}>
        <p className={`${kicker} text-brand-700`}>CE QU’IL SAIT FAIRE</p>
        <h2 id="capacites-titre" className={`${h2} mb-10 mt-3 max-w-[45rem] text-[2.5rem] leading-[1.1] sm:text-5xl`}>
          Pas un simple chatbot. Un vendeur qui ne dort jamais.
        </h2>
        <div className="grid gap-4 md:grid-cols-6">
          <article className="flex flex-col gap-[18px] rounded-3xl bg-night-950 p-7 text-night-100 md:col-span-3">
            <h3 className="font-display text-2xl font-extrabold tracking-tight text-white">Il calcule</h3>
            <p className="text-base leading-[25px] text-night-300">Quantités, totaux, prix par personne : il fait le compte à partir de vos tarifs.</p>
            <p className="mt-auto rounded-2xl bg-night-850 p-[18px] font-mono text-sm leading-[26px] text-night-200">
              12 × 8,60 € <span className="text-night-400">plaque BA13</span>
              <br />+ 2 × 19,90 € <span className="text-night-400">enduit prise 2 h</span>
              <br />
              <span className="text-lg text-signal-400">= 143,00 € HT</span>
            </p>
          </article>
          <article className="flex flex-col gap-[18px] rounded-3xl border border-slate-200 bg-white p-7 md:col-span-3">
            <h3 className="font-display text-2xl font-extrabold tracking-tight">Il filtre comme un expert</h3>
            <p className="text-base leading-[25px] text-slate-600">
              « Un séjour pour deux en Asie mi-février, autour de 3 000 € » devient une vraie recherche.
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              {chips.map((c) => (
                <span key={c} className="inline-flex h-9 items-center rounded-full bg-brand-50 px-3.5 text-sm font-semibold text-brand-700">
                  {c}
                </span>
              ))}
              <span className="inline-flex h-9 items-center rounded-full bg-night-950 px-3.5 text-sm font-semibold text-signal-400">
                → les offres qui correspondent
              </span>
            </div>
          </article>
          <article className="flex flex-col gap-3.5 rounded-3xl border border-slate-200 bg-white p-[26px] md:col-span-2">
            <h3 className="font-display text-[21px] font-extrabold tracking-tight">Il cite ses sources</h3>
            <p className="mt-auto rounded-xl bg-slate-50 p-3.5 text-sm leading-[22px] text-slate-600">
              « 3. Poser les montants dans les rails <mark className="bg-signal-200 px-0.5 text-slate-900">tous les 60 cm</mark> et les sertir. »
              <br />
              <span className="font-mono text-xs text-slate-500">Guide : cloison sur ossature métallique</span>
            </p>
          </article>
          <article className="flex flex-col gap-3.5 rounded-3xl border border-slate-200 bg-white p-[26px] md:col-span-2">
            <h3 className="font-display text-[21px] font-extrabold tracking-tight">Il vous passe les clients</h3>
            <p className="mt-auto rounded-xl border-[1.5px] border-brand-500 p-3.5 text-sm leading-[22px]">
              <span className="inline-flex items-center gap-1.5 font-bold text-brand-700">
                <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-brand-500" />
                Nouveau contact
              </span>
              <br />
              Souhaite un devis pour 40 plaques
              <br />
              <span className="font-mono text-xs text-slate-500">envoyé par email · vers votre CRM</span>
            </p>
          </article>
          <article className="flex flex-col gap-3.5 rounded-3xl border border-slate-200 bg-white p-[26px] md:col-span-2">
            <h3 className="font-display text-[21px] font-extrabold tracking-tight">Il dit ce qui manque</h3>
            <div className="mt-auto flex flex-col gap-2 text-sm">
              {['« Livrez-vous le samedi ? »', '« Le R90 existe en 4 m ? »'].map((q) => (
                <span key={q} className="flex justify-between gap-2 rounded-[10px] bg-brass-50 px-3 py-2.5">
                  <span>{q}</span>
                  <strong className="text-brass-700">sans réponse</strong>
                </span>
              ))}
            </div>
          </article>
        </div>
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
  // Personnes réelles, retours oraux reformulés par le fondateur ; la citation
  // de Willy reste à valider avec lui. Les avis à recueillir ne s'affichent pas en production.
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
    <section aria-labelledby="avis-titre" className="pb-28">
      <div className={wrap}>
        <p className={`${kicker} text-brand-700`}>ILS L’UTILISENT</p>
        <h2 id="avis-titre" className={`${h2} mb-10 mt-3 text-[2.5rem] leading-[1.1] sm:text-5xl`}>
          Ce qu’en disent nos utilisateurs.
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {visible.map((t) => (
            <figure key={t.name + t.role} className="flex flex-col gap-6 rounded-3xl border border-slate-200 bg-white p-7">
              <blockquote className="text-[17px] leading-7 text-slate-900">« {t.quote} »</blockquote>
              <figcaption className="mt-auto flex items-center gap-3">
                <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 font-display font-extrabold text-signal-400">
                  {t.name.replace(/[^A-ZÀ-Ý]/g, '').slice(0, 2) || '?'}
                </span>
                <span className="text-sm leading-5">
                  <strong className="block font-display font-bold">{t.name}</strong>
                  <span className="text-slate-500">{t.role}</span>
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
    { title: 'Accès maîtrisés', body: 'Assistant public ou privé, droits par connecteur, clés d’accès révocables, suppression de vos données sur demande.' },
  ];
  return (
    <section id="securite" aria-labelledby="securite-titre" className="scroll-mt-6 bg-night-950 py-24 text-night-100">
      <div className={wrap}>
        <p className={`${kicker} text-signal-400`}>SÉCURITÉ</p>
        <h2 id="securite-titre" className="mb-11 mt-3 max-w-[42.5rem] font-display text-[2.5rem] font-extrabold leading-[1.12] tracking-[-0.04em] text-white sm:text-[44px]">
          Vos données restent les vôtres. Point.
        </h2>
        <div className="grid gap-px overflow-hidden rounded-[18px] border border-night-700 bg-night-700 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((it) => (
            <div key={it.title} className="bg-night-900 p-[26px]">
              <h3 className="mb-2 font-display text-lg font-bold text-white">{it.title}</h3>
              <p className="text-[15px] leading-6 text-night-300">{it.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Pricing({ isLoggedIn }: { isLoggedIn: boolean }) {
  // Paliers lus dans lib/billing/plans.ts : le tableau de bord et la page d'accueil décrivent les mêmes offres.
  return (
    <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-6 pb-24 pt-28">
      <div className={wrap}>
        <p className={`${kicker} text-brand-700`}>TARIFS</p>
        <h2 id="tarifs-titre" className={`${h2} mt-3 text-[2.5rem] leading-[1.1] sm:text-5xl`}>
          Des crédits inclus chaque mois, sans surprise.
        </h2>
        <p className="mb-10 mt-4 max-w-2xl text-slate-600">
          1 crédit couvre environ 2,5 questions courantes. Les questions sur de longs documents et l’analyse de documents en
          consomment davantage. Prix HT, sans engagement.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PLAN_ORDER.map((plan) => {
            const featured = plan === 'pro';
            const limit = PLAN_LIMITS[plan];
            const paid = plan !== 'free' && plan !== 'metier';
            const cta = `${btn} mt-auto h-11 text-[15px] ${
              featured ? 'bg-signal-400 text-night-950 hover:bg-signal-500 focus-visible:outline-signal-400' : 'bg-slate-100 text-slate-900 hover:bg-slate-200 focus-visible:outline-brand-500'
            }`;
            return (
              <div
                key={plan}
                className={`relative flex flex-col gap-1.5 rounded-[18px] border px-5 py-6 ${
                  featured ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                {featured && (
                  <span className="absolute -top-3 left-5 rounded-full bg-signal-400 px-2.5 py-0.5 font-mono text-[11px] font-medium tracking-[0.06em] text-night-950">
                    LE PLUS ÉQUILIBRÉ
                  </span>
                )}
                <h3 className="font-display text-lg font-extrabold">{PLAN_LABELS[plan]}</h3>
                <p className={`min-h-10 text-sm leading-5 ${featured ? 'text-night-300' : 'text-slate-500'}`}>{PLAN_TAGLINES[plan]}</p>
                <p className="mt-2.5 font-display text-[34px] font-extrabold leading-[38px] tracking-[-0.03em]">
                  {PLAN_PRICES[plan]}
                  {paid && <span className={`text-[13px] font-semibold tracking-normal ${featured ? 'text-night-300' : 'text-slate-500'}`}> HT / mois</span>}
                </p>
                <p className={`text-sm ${featured ? 'text-night-200' : 'text-slate-600'}`}>
                  {limit === null
                    ? 'Crédits et intégrations sur devis'
                    : `${limit.toLocaleString('fr-FR')} crédits par mois${plan === 'free' ? ', 5 par jour sur le widget' : ''}`}
                </p>
                <ul className={`mb-5 mt-3 space-y-1.5 text-sm leading-5 ${featured ? 'text-night-100' : 'text-slate-600'}`}>
                  {PLAN_FEATURES[plan].map((f) => (
                    <li key={f} className="flex gap-2">
                      <svg viewBox="0 0 24 24" className={`mt-0.5 h-4 w-4 flex-shrink-0 ${featured ? 'text-signal-400' : 'text-success-600'}`} fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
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
                    {plan === 'free' ? 'Commencer gratuitement' : `Choisir ${PLAN_LABELS[plan]}`}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-5 max-w-3xl text-[15px] text-slate-600">
          Au-delà de votre quota, choisissez : vos assistants s’arrêtent jusqu’au mois suivant, ou continuent et les crédits
          supplémentaires sont facturés 2 € HT les 100. Une jauge et des alertes à 80 % et 100 % vous préviennent avant.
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
      q: 'Mes documents servent-ils à entraîner un modèle ?',
      a: 'Non. Vos documents servent uniquement à répondre à vos propres questions et à celles de vos clients. Ils ne servent jamais à entraîner un modèle et ne sont jamais partagés.',
    },
    {
      q: 'Mes données sont-elles isolées des autres clients ?',
      a: 'Oui. Chaque entreprise dispose d’un espace cloisonné : aucune autre ne peut voir vos documents, vos actions ni vos conversations.',
    },
    {
      q: 'Quels formats de documents sont supportés ?',
      a: 'PDF (y compris scannés), images (PNG, JPG, WebP), Word, texte, CSV, Excel, pages web et enregistrements audio.',
    },
    {
      q: 'Un assistant peut-il servir à la fois à mon équipe et à mon site ?',
      a: 'Chaque assistant est soit privé, réservé à votre équipe, soit public, intégrable à votre site. Vous pouvez en créer plusieurs et passer de l’un à l’autre. Les assistants qui contiennent des réunions ou des pièces administratives restent privés, pour protéger vos données internes.',
    },
    { q: 'Puis-je annuler à tout moment ?', a: 'Oui, sans engagement ni préavis.' },
    {
      q: 'Comment fonctionnent les crédits ?',
      a: 'Chaque palier inclut des crédits par mois : 30 en Gratuit, 400 en Solo, 1 000 en Pro, 3 000 en PME. 1 crédit couvre environ 2,5 questions courantes ; une question sur de longs documents, l’analyse ou l’indexation d’un document en coûtent davantage. Une jauge et des alertes à 80 % et 100 % vous préviennent. Au-delà, vous choisissez entre l’arrêt jusqu’au mois suivant et 2 € HT les 100 crédits supplémentaires.',
    },
    {
      q: 'Puis-je modifier un assistant après sa création ?',
      a: 'Oui. Documents, consignes, fonctionnalités activées, apparence du widget : tout se règle à tout moment depuis sa page, sans repartir de zéro.',
    },
  ];
  return (
    <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-6 pb-28 pt-8">
      <div className={`${wrap} grid gap-12 lg:grid-cols-[0.8fr_1.2fr]`}>
        <div>
          <h2 id="faq-titre" className={`${h2} text-[2.5rem] leading-[46px]`}>
            Les questions qu’on nous pose
          </h2>
          <div className="mt-8 rounded-3xl bg-white p-6 ring-1 ring-slate-200">
            <p className="font-display font-bold">Une autre question ?</p>
            <p className="mt-1 text-[15px] text-slate-600">Écrivez-nous, on vous répond rapidement.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="tel:+33744847992" className={`${btn} h-11 bg-slate-900 px-4 text-[15px] text-white hover:bg-slate-800 focus-visible:outline-brand-500`}>
                07 44 84 79 92
              </a>
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={`${btn} h-11 bg-slate-100 px-4 text-[15px] text-slate-900 hover:bg-slate-200 focus-visible:outline-brand-500`}>
                WhatsApp
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-300">
          {items.map((item, i) => (
            <details key={item.q} open={i === 0} className="group border-b border-slate-300 py-5">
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
    <section aria-labelledby="cta-titre" className="pb-[72px]">
      <div className={wrap}>
        <div className="relative grid items-center gap-10 overflow-hidden rounded-[28px] bg-night-950 px-8 py-16 text-white sm:px-16 lg:grid-cols-[1.2fr_0.8fr]">
          <DotGrid id="cta-dots" />
          <div className="relative">
            <h2 id="cta-titre" className="font-display text-[2.5rem] font-extrabold leading-[1.08] tracking-[-0.045em] sm:text-[52px] sm:leading-[56px]">
              Branchez votre catalogue. <span className="text-signal-400">Il répond ce soir.</span>
            </h2>
            <p className="mt-[18px] text-lg text-night-300">
              Pilote gratuit et sans engagement pour les premières entreprises. Importez votre fichier, posez vos questions,
              jugez sur pièce.
            </p>
          </div>
          <div className="relative flex flex-col items-start gap-3">
            <Link href={start} className={`${btnSignal} h-[58px] px-7 text-[17px]`}>
              {isLoggedIn ? 'Ouvrir mon espace' : 'Créer mon assistant gratuitement'}
            </Link>
            <span className="font-mono text-xs tracking-[0.08em] text-night-400">SANS CARTE BANCAIRE · 30 CRÉDITS PAR MOIS OFFERTS</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-300 py-7">
      <div className={`${wrap} flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600`}>
        <span className="flex items-center gap-2.5 font-display font-extrabold text-slate-900">
          <Mark dark />
          Corpus.ai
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
