'use client';

import ShareProductsButton from '@/components/ShareProductsButton';
import type { ProductCard } from '@/lib/chat/productCards';

const SAFE_URL = /^https?:\/\//i;

function availabilityTone(value: string): string {
  const v = value.toLowerCase();
  if (/rupture|complet|indisponible|épuisé/.test(v)) return 'border-danger-200 bg-danger-50 text-danger-700';
  if (/en stock|disponible/.test(v) && !/sur demande|sur commande/.test(v)) return 'border-success-200 bg-success-50 text-success-700';
  return 'border-brass-200 bg-brass-50 text-brass-700';
}

// Cartes produit sous une réponse (migration 0062) : image, nom, prix, disponibilité, lien.
// grid : barre de recherche intégrée à la page (roadmap V2 G2), où la largeur permet d'afficher les fiches côte à côte.
export default function ProductCards({ products, layout = 'strip' }: { products: ProductCard[]; layout?: 'strip' | 'grid' }) {
  const grid = layout === 'grid';
  return (
    <>
      <ul
        className={grid ? 'mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4' : '-mx-1 mt-3 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1'}
        aria-label="Produits cités"
      >
        {products.map((p) => {
          const image = p.images.find((src) => SAFE_URL.test(src));
          const url = p.url && SAFE_URL.test(p.url) ? p.url : null;
          return (
            <li
              key={p.title}
              className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 ${grid ? 'min-w-0' : 'w-48 flex-shrink-0 snap-start'}`}
            >
              {image && (
                // Image du catalogue du client, d'un domaine quelconque : pas d'optimisation Next possible.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" loading="lazy" className="h-28 w-full bg-slate-100 object-cover" />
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
                    className="mt-auto pt-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
                  >
                    Voir la fiche →
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {/* Barre de recherche seulement : widget.js ne donne pas le droit de partage à la bulle. */}
      {grid && <ShareProductsButton products={products} />}
    </>
  );
}
