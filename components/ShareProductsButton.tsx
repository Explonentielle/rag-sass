'use client';

import { useState } from 'react';
import type { ProductCard } from '@/lib/chat/productCards';
import { shareProducts } from '@/lib/chat/shareProducts';

const FEEDBACK = { shared: '', cancelled: '', copied: 'Liste copiée', failed: 'Partage impossible dans ce navigateur' };

export default function ShareProductsButton({ products }: { products: ProductCard[] }) {
  const [feedback, setFeedback] = useState('');
  return (
    <p className="mt-2 flex items-center gap-2 text-xs">
      <button
        type="button"
        onClick={async () => setFeedback(FEEDBACK[await shareProducts(products, navigator)])}
        className="min-h-11 font-semibold text-brand-700 hover:text-brand-800"
      >
        {products.length > 1 ? 'Partager ces produits' : 'Partager ce produit'}
      </button>
      <span role="status" className="text-slate-500">
        {feedback}
      </span>
    </p>
  );
}
