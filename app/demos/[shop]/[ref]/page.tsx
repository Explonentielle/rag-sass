import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DemoHeader, { BackLink } from '@/components/landing/DemoHeader';
import voyage from '@/demo/voyage/catalogue.json';
import materiaux from '@/demo/materiaux/catalogue.json';

// Pages produit des démos (cartes du widget) : générées depuis les catalogues inventés de demo/.

type Row = Record<string, string>;

const SHOPS: Record<string, { name: string; rows: Row[]; hidden: string[] }> = {
  'escales-lumiere': { name: 'Escales Lumière', rows: voyage as Row[], hidden: ['Nom', 'Lien', 'Image', 'Description'] },
  'comptoir-verdel': { name: 'Comptoir Verdel', rows: materiaux as Row[], hidden: ['Nom', 'Lien', 'Image', 'Description'] },
};

function find(shop: string, ref: string) {
  const s = SHOPS[shop];
  const row = s?.rows.find((r) => r['Référence'] === ref);
  return s && row ? { shop: s, row } : null;
}

export function generateStaticParams() {
  return Object.entries(SHOPS).flatMap(([shop, s]) => s.rows.map((r) => ({ shop, ref: r['Référence'] })));
}

export async function generateMetadata({ params }: { params: Promise<{ shop: string; ref: string }> }): Promise<Metadata> {
  const { shop, ref } = await params;
  const found = find(shop, ref);
  return { title: found ? `${found.row['Nom']} | ${found.shop.name} (démo)` : 'Démo | Corpus.ai', robots: { index: false } };
}

export default async function DemoProductPage({ params }: { params: Promise<{ shop: string; ref: string }> }) {
  const { shop, ref } = await params;
  const found = find(shop, ref);
  if (!found) notFound();
  const { row } = found;
  const details = Object.entries(row).filter(([k, v]) => v && !found.shop.hidden.includes(k));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <DemoHeader />
      <div className="mx-auto w-full max-w-[64rem] px-5 pt-8 sm:px-8">
        <BackLink href="/demos">Revenir aux démos</BackLink>
        <p className="mt-3 text-sm text-slate-500">
          Page de démonstration : {found.shop.name} est une entreprise inventée pour présenter Corpus.ai.
        </p>
      </div>
      <main className="mx-auto grid w-full max-w-[64rem] gap-8 px-5 pb-10 pt-6 md:grid-cols-[1.1fr_1fr] sm:px-8">
        {/* Illustration SVG de la démo, servie telle quelle : pas d'optimisation d'image nécessaire. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={row['Image']} alt="" className="w-full rounded-2xl border border-slate-200 bg-white" />
        <div>
          <p className="font-mono text-[13px] tracking-[0.1em] text-brand-700">{found.shop.name.toUpperCase()}</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em]">{row['Nom']}</h1>
          <p className="mt-3 leading-relaxed text-slate-600">{row['Description']}</p>
          <dl className="mt-6 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white text-sm">
            {details.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </main>
    </div>
  );
}
