'use client';

import { useState } from 'react';
import ShareProductsButton from '@/components/ShareProductsButton';
import type { ProductCard } from '@/lib/chat/productCards';

const SAFE_URL = /^https?:\/\//i;

function availabilityTone(value: string): string {
  const v = value.toLowerCase();
  if (/rupture|complet|indisponible|épuisé/.test(v)) return 'border-danger-200 bg-danger-50 text-danger-700';
  if (/en stock|disponible/.test(v) && !/sur demande|sur commande/.test(v)) return 'border-success-200 bg-success-50 text-success-700';
  return 'border-brass-200 bg-brass-50 text-brass-700';
}

const STRIP_COUNT = 2;

// Cartes produit sous une réponse (migration 0062) : image, nom, prix, disponibilité, lien.
// strip : bulle du widget, deux fiches côte à côte puis un bouton pour les autres, sans défilement de côté (roadmap V2 P6.42).
// grid : barre de recherche intégrée à la page (roadmap V2 G2), où la largeur permet d'afficher les fiches côte à côte.
export default function ProductCards({ products, layout = 'strip' }: { products: ProductCard[]; layout?: 'strip' | 'grid' }) {
  const grid = layout === 'grid';
  const [expanded, setExpanded] = useState(false);
  const shown = grid || expanded ? products : products.slice(0, STRIP_COUNT);
  const hidden = products.length - shown.length;
  const strip = products.length === 1 ? 'mt-3 grid max-w-56 grid-cols-1' : 'mt-3 grid max-w-md grid-cols-2 gap-2.5';
  return (
    <>
      <ul
        className={grid ? 'mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4' : strip}
        aria-label="Produits cités"
      >
        {shown.map((p) => {
          const image = p.images.find((src) => SAFE_URL.test(src));
          const url = p.url && SAFE_URL.test(p.url) ? p.url : null;
          return (
            <li
              key={p.title}
              className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900"
            >
              {image && (
                // Image du catalogue du client, d'un domaine quelconque : pas d'optimisation Next possible.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" loading="lazy" className={`w-full bg-slate-100 object-cover ${grid ? 'h-28' : 'aspect-[8/5]'}`} />
              )}
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <p className="line-clamp-2 text-sm font-semibold leading-snug">{p.title}</p>
                {p.price && <p className="font-display text-base font-bold">{p.price}</p>}
                {p.availability && (
                  <span className={`self-start rounded-full border px-2 py-0.5 text-[11px] font-medium ${availabilityTone(p.availability)}`}>
                    {p.availability}
                  </span>
                )}
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-auto whitespace-nowrap pt-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
                  >
                    Voir la fiche →
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-2 min-h-11 w-full max-w-md rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          {hidden === 1 ? 'Voir l’autre produit' : `Voir les ${hidden} autres produits`}
        </button>
      )}
      {/* Barre de recherche seulement : widget.js ne donne pas le droit de partage à la bulle. */}
      {grid && <ShareProductsButton products={products} />}
    </>
  );
}
