'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { METIERS, type MetierProduct } from '@/lib/landing/metiers';

const COLUMNS = 3;

function Answer({ text }: { text: string }) {
  return <p>{text.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}</p>;
}

function ProductExample({ product }: { product: MetierProduct }) {
  const available = /^(en stock|disponible)$/i.test(product.availability);
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-brand-200 bg-white">
      {/* Dessin SVG du dépôt : rien à optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={product.image} alt="" width={240} height={126} className="aspect-[240/126] w-full object-cover" />
      <div className="flex flex-1 flex-col gap-1.5 px-3 pb-3 pt-2.5">
        <p className="font-display text-sm font-bold leading-5">{product.name}</p>
        <p className="mt-auto whitespace-nowrap font-display text-lg font-bold leading-6">{product.price}</p>
        <span
          className={`self-start whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
            available ? 'bg-success-50 text-success-800' : 'bg-brass-100 text-brass-800'
          }`}
        >
          {product.availability}
        </span>
      </div>
    </li>
  );
}

/** Cube des métiers de la page d'accueil (roadmap V2 P6.39) : chaque case change l'exemple de conversation. */
export default function CubeMetiers({ note }: { note: string }) {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const metier = METIERS[active];

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (index + step + METIERS.length) % METIERS.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="flex flex-col gap-3.5">
      <h2 id="metiers-titre" className="font-display text-[22px] font-bold leading-7 tracking-[-0.01em]">
        Voyez ce qu’il répond dans votre métier
      </h2>
      <div
        role="tablist"
        aria-labelledby="metiers-titre"
        className="grid grid-cols-3 gap-[7px] rounded-[22px] border-b-8 border-brand-200 bg-brand-950 p-[7px]"
      >
        {METIERS.map((m, i) => {
          const selected = i === active;
          return (
            <button
              key={m.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${m.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`flex min-w-0 flex-col overflow-hidden rounded-[15px] text-[15px] font-semibold leading-6 transition-colors sm:text-base ${
                selected ? 'bg-brand-500 text-white' : 'bg-white hover:bg-brand-100'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.image} alt="" width={240} height={118} className="aspect-[240/118] w-full object-cover" />
              <span className="w-full px-0.5 py-1 text-center">{m.label}</span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${metier.id}`}
        className="mt-1 overflow-hidden rounded-[22px] bg-white shadow-float"
      >
        <p className="border-b border-brand-100 px-[18px] py-3 text-base font-semibold leading-6">
          Votre assistant, {metier.label.toLowerCase()}
        </p>
        {/* key : la conversation repart du haut à chaque changement de métier. */}
        <div
          key={metier.id}
          tabIndex={0}
          role="group"
          aria-label="Exemple de conversation"
          className="flex h-[472px] flex-col gap-3.5 overflow-y-auto overflow-x-hidden p-4 [scrollbar-width:thin] motion-safe:animate-fade"
        >
          <p className="max-w-[85%] self-end rounded-[18px] rounded-br-[5px] bg-brass-200/70 px-4 py-2.5 text-base font-medium leading-6">
            {metier.question}
          </p>
          <div className="flex flex-shrink-0 flex-col gap-3 rounded-[18px] rounded-bl-[5px] bg-brand-50 px-3.5 py-3 text-[15px] leading-[22px]">
            <Answer text={metier.answer} />
            <ul aria-label="Produits cités" className="grid grid-cols-2 gap-2.5">
              {metier.products.map((p) => (
                <ProductExample key={p.name} product={p} />
              ))}
            </ul>
            <p className="border-t border-brand-200 pt-2 text-[13px] leading-5 text-slate-600">Sources : {metier.sources}</p>
          </div>
          <p className="max-w-[85%] self-end rounded-[18px] rounded-br-[5px] bg-brass-200/70 px-4 py-2.5 text-base font-medium leading-6">
            Vous pouvez me recontacter demain ?
          </p>
          <p className="max-w-[85%] self-start rounded-[18px] rounded-bl-[5px] bg-brand-50 px-3.5 py-3 text-[15px] leading-[22px]">
            Bien sûr. Indiquez-moi votre email ou votre téléphone, je transmets votre demande à l’équipe.
          </p>
        </div>
        <div className="border-t border-brand-100 p-3">
          <Link
            href="/demos"
            className="flex min-h-12 items-center justify-between gap-3 rounded-full border border-brand-300 py-1 pl-4 pr-1 text-base text-slate-600 transition-colors hover:border-brand-500"
          >
            Posez vos propres questions
            <span className="flex h-10 items-center whitespace-nowrap rounded-full bg-brand-500 px-4 text-[15px] font-semibold text-white">Essayer</span>
          </Link>
        </div>
      </div>
      <p className="text-[15px] leading-6 text-slate-600">{note}</p>
    </div>
  );
}
