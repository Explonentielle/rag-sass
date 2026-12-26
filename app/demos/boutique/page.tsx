import type { Metadata } from 'next';
import Script from 'next/script';
import CartDemo, { type CartDemoProduct } from '@/components/landing/CartDemo';
import { findDemoProduct } from '@/lib/landing/demoCatalogs';
import { PUBLIC_DEMOS } from '@/lib/landing/demos';

export const metadata: Metadata = { title: 'Boutique d’essai | Corpus.ai', robots: { index: false } };

const SHOP = 'comptoir-verdel';
const REFS = ['CV-PL-BA13-250', 'CV-PL-BA13-H', 'CV-JT-ENDP2', 'CV-OS-R48', 'CV-LV-240N', 'CV-LR-200'];

// Fausse boutique pour essayer la relance de panier (roadmap V2 P6.36) : le vrai widget.js, comme sur le site d'un client.
export default function CartDemoPage() {
  const products: CartDemoProduct[] = REFS.flatMap((ref) => {
    const row = findDemoProduct(SHOP, ref)?.row;
    return row ? [{ ref, name: row['Nom'], price: row['Prix HT'], image: new URL(row['Image'], 'https://corpus.invalid').pathname }] : [];
  });
  const demo = PUBLIC_DEMOS.find((d) => d.shop === SHOP);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <CartDemo products={products} />
      <Script
        src="/widget.js"
        data-chatbot-id={demo?.corpusId}
        data-cart-reminder="on"
        data-cart-delay="0.25"
        data-cart-return="on"
      />
    </div>
  );
}
