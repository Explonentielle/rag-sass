'use client';

import { useId, useRef, useState } from 'react';

// Démonstrations de la page d'accueil (refonte P6.6) : produits, prix et dates
// tirés des catalogues fictifs de test-data/, jamais inventés.
const METIERS = [
  {
    id: 'negoce',
    label: 'Négoce de matériaux',
    question: '12 plaques BA13 et 2 sacs d’enduit, ça fait combien ?',
    answer:
      'Pour 12 plaques standard et 2 sacs d’enduit à prise 2 h, le total est de 143,00 € HT. Les deux sont en stock. Pensez à la bande à joint papier, 6,90 € HT le rouleau de 150 m.',
    cards: [
      { ref: 'NB-PLQ-BA13-270', name: 'Plaque de plâtre standard BA13 2,70 x 1,20 m', meta: '12 × 8,60 € HT · en stock', price: '103,20 €' },
      { ref: 'NB-JNT-ENDP25', name: 'Enduit à joint prise 2 h 25 kg', meta: '2 × 19,90 € HT · en stock', price: '39,80 €' },
    ],
    steps: [
      'A reconnu deux produits et leurs quantités dans la question.',
      'A lu les deux fiches de votre catalogue : prix HT et stock.',
      'A fait le calcul ligne par ligne, puis proposé le produit complémentaire.',
    ],
    source: 'Sources : catalogue plaquiste · 2 fiches lues',
  },
  {
    id: 'voyage',
    label: 'Agence de voyage',
    question: 'Un séjour pour deux en Asie mi-février, autour de 3 000 € ?',
    answer:
      'Le circuit Thaïlande Triangle d’or et plages part de Paris les 3, 10, 17 et 24 février 2027, à partir de 1 590 € par personne, soit 3 180 € pour deux. Si vous préférez la plage, Bali en villa démarre à 1 890 € par personne.',
    cards: [
      { ref: 'HE-2101', name: 'Circuit Thaïlande Triangle d’or et plages', meta: '12 jours / 10 nuits · départ Paris', price: '1 590 €' },
      { ref: 'HE-2102', name: 'Séjour Bali en amoureux, villa avec piscine', meta: '10 jours / 8 nuits · dernières places', price: '1 890 €' },
    ],
    steps: [
      'A traduit la demande en critères : Asie, février, deux personnes, budget.',
      'A cherché dans les offres d’hiver par destination et date de départ.',
      'A classé par proximité du budget et signalé les dernières places.',
    ],
    source: 'Sources : offres hiver 2027 · 2 offres retenues',
  },
  {
    id: 'boutique',
    label: 'Boutique en ligne',
    question: 'Une tente légère pour randonner, moins de 250 € ?',
    answer:
      'La Tente Ultralight Solo d’Altiva pèse 1,1 kg pour 249 €. Pour deux personnes, la Tente Dôme Trek 2 est à 189 € au lieu de 229 €, mais pèse 2,4 kg.',
    cards: [
      { ref: 'SC-3002', name: 'Tente Ultralight Solo', meta: 'Altiva · 1,1 kg · en stock', price: '249 €' },
      { ref: 'SC-3001', name: 'Tente Dôme Trek 2', meta: 'Altiva · 2,4 kg · au lieu de 229 €', price: '189 €' },
    ],
    steps: [
      'A compris « légère » comme un critère de poids, et le budget maximal.',
      'A trié les tentes du catalogue sous 250 € par poids.',
      'A ajouté l’alternative pour deux, en promotion.',
    ],
    source: 'Sources : catalogue de la boutique · 2 fiches lues',
  },
];

export default function MetierDemo() {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + METIERS.length) % METIERS.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label="Choisir un métier" className="mt-10 flex flex-wrap gap-2">
        {METIERS.map((m, i) => (
          <button
            key={m.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            id={`${baseId}-tab-${m.id}`}
            role="tab"
            type="button"
            aria-selected={i === active}
            aria-controls={`${baseId}-panel-${m.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`h-12 rounded-xl border-[1.5px] px-5 text-base font-semibold transition-colors ${
              i === active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900 hover:border-slate-900'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Les trois panneaux sont dans le HTML (robots, import web) ; classe hidden et non attribut hidden, que Readability ignore. */}
      {METIERS.map((current, index) => (
        <div
          key={current.id}
          id={`${baseId}-panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${current.id}`}
          className={`mt-6 gap-6 lg:grid-cols-[1.7fr_1fr] ${index === active ? 'grid' : 'hidden'}`}
        >
          <div className="flex min-h-[22rem] flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-7">
            <p className="max-w-[80%] self-end rounded-2xl rounded-br-md bg-slate-900 px-4 py-3 text-white">{current.question}</p>
            <p className="max-w-[92%] text-slate-900">{current.answer}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {current.cards.map((c) => (
                <div key={c.ref} className="flex flex-col gap-1 rounded-2xl border border-slate-200 px-4 py-3.5">
                  <span className="font-mono text-xs text-slate-500">{c.ref}</span>
                  <strong className="font-semibold leading-snug text-slate-900">{c.name}</strong>
                  <span className="text-sm text-slate-500">{c.meta}</span>
                  <span className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-900">{c.price}</span>
                </div>
              ))}
            </div>
          </div>
  
          <div className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-slate-100 p-7 text-slate-900">
            <p className="font-display text-lg font-bold">Ce qu’il a fait en coulisse</p>
            <ol className="flex flex-1 flex-col justify-evenly gap-3.5">
              {current.steps.map((step, i) => (
                <li key={step} className="grid grid-cols-[2rem_1fr] items-start gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-slate-900 font-display text-sm font-extrabold text-signal-400">
                    {i + 1}
                  </span>
                  <span className="text-[15px] leading-6">{step}</span>
                </li>
              ))}
            </ol>
            <p className="border-t border-slate-300 pt-4 text-sm text-slate-600">{current.source}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
