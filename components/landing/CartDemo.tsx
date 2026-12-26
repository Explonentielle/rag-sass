'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';

export interface CartDemoProduct {
  ref: string;
  name: string;
  price: string;
  image: string;
}

const CART_KEY = 'corpus-demo-cart';

type CartWindow = Window & { corpusCart?: { push: (command: unknown[]) => void } };

// Les deux appels qu'une vraie boutique ajoute à son site (docs/integration.md).
function tellWidget(command: unknown[]) {
  const w = window as CartWindow;
  const queue = w.corpusCart ?? ([] as unknown[][]);
  w.corpusCart = queue;
  queue.push(command);
}

export default function CartDemo({ products }: { products: CartDemoProduct[] }) {
  const [cart, setCart] = useState<string[]>([]);
  const [ordered, setOrdered] = useState(false);

  function save(refs: string[]) {
    setCart(refs);
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(refs));
    } catch {
      // Stockage bloqué : le panier ne survit pas au rechargement.
    }
    tellWidget(['cart', products.filter((p) => refs.includes(p.ref)).map((p) => p.name)]);
  }

  // Panier retrouvé au rechargement, comme dans une vraie boutique.
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
      if (Array.isArray(saved) && saved.length > 0) save(products.filter((p) => saved.includes(p.ref)).map((p) => p.ref));
    } catch {
      // Panier illisible : boutique vide.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(ref: string) {
    setOrdered(false);
    save(cart.includes(ref) ? cart.filter((r) => r !== ref) : [...cart, ref]);
  }

  function order() {
    save([]);
    tellWidget(['purchase']);
    setOrdered(true);
  }

  return (
    <main className="mx-auto w-full max-w-[64rem] px-5 pb-28 pt-8 sm:px-8">
      <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        <strong className="text-slate-900">Boutique d’essai.</strong> Ajoutez un produit au panier, puis ne touchez plus à rien pendant
        15 secondes : l’assistant vous propose son aide. Sur un vrai site, le délai est de 4 minutes. La relance vient une seule fois par
        panier : passez la commande ou videz le panier pour recommencer. Rien n’est vendu ici.
      </p>
      <h1 className="mt-8 font-display text-3xl font-extrabold tracking-[-0.03em]">Comptoir Verdel</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const inCart = cart.includes(p.ref);
          return (
            <article key={p.ref} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
              {/* Illustration SVG de la démo, servie telle quelle. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image} alt="" className="w-full rounded-xl" />
              <h2 className="mt-3 text-sm font-semibold">{p.name}</h2>
              <p className="mb-3 mt-1 text-sm text-slate-600">{p.price} HT</p>
              <Button className="mt-auto" size="sm" variant={inCart ? 'secondary' : 'primary'} onClick={() => toggle(p.ref)}>
                {inCart ? 'Retirer du panier' : 'Ajouter au panier'}
              </Button>
            </article>
          );
        })}
      </div>
      <section aria-live="polite" className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm">
          {ordered ? 'Commande d’essai passée : aucune relance ne viendra.' : `Panier : ${cart.length} produit${cart.length > 1 ? 's' : ''}`}
        </p>
        {cart.length > 0 && (
          <Button size="sm" onClick={order}>
            Passer la commande
          </Button>
        )}
      </section>
    </main>
  );
}
