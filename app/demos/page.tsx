import type { Metadata } from 'next';
import Link from 'next/link';
import ChatWidget from '@/components/ChatWidget';
import { LogoMark, Wordmark } from '@/components/ui/Logo';
import { PUBLIC_DEMOS } from '@/lib/landing/demos';
import { getAdminClient } from '@/lib/supabase/admin';
import { loadPublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';

export const metadata: Metadata = {
  title: 'Démos en direct | Corpus.ai',
  description: 'Essayez Corpus.ai sur le catalogue d’une agence de voyage et d’un négoce de matériaux, sans créer de compte.',
};

// Réglages des corpus relus au plus toutes les minutes : une modification dans le dashboard s'y voit sans redéploiement.
export const revalidate = 60;

// Démos publiques (roadmap V2 P2.4) : les vrais widgets de deux corpus de démonstration, avec leurs réglages.
export default async function DemosPage() {
  const admin = getAdminClient();
  const configs = await Promise.all(PUBLIC_DEMOS.map((demo) => loadPublicWidgetConfig(admin, demo.corpusId)));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-night-800 bg-night-950 text-night-100">
        <nav aria-label="Navigation principale" className="mx-auto flex h-[72px] w-full max-w-[75rem] items-center gap-6 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-[-0.03em] text-white">
            <LogoMark className="h-[30px] w-[30px]" />
            <Wordmark tone="dark" />
          </Link>
          <Link href="/" className="ml-auto hidden px-3.5 text-[15px] font-semibold text-night-100 hover:text-white sm:inline">
            ← Retour à l’accueil
          </Link>
          <Link
            href="/signup"
            className="ml-auto inline-flex sm:ml-0 h-11 items-center rounded-xl bg-signal-400 px-[18px] text-[15px] font-semibold text-night-950 hover:bg-signal-500"
          >
            Créer mon corpus
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[75rem] px-5 py-12 sm:px-8">
        <p className="font-mono text-[13px] tracking-[0.1em] text-brand-700">DÉMOS EN DIRECT</p>
        <h1 className="mt-3 max-w-3xl font-display text-[2.25rem] font-extrabold leading-[1.1] tracking-[-0.04em] sm:text-5xl">
          Posez-leur vos questions, comme le feraient vos clients.
        </h1>
        <p className="mt-4 max-w-3xl text-slate-600">
          Deux corpus réels, remplis avec les catalogues d’entreprises inventées : ce que vous voyez ici est exactement le
          widget que vos visiteurs auraient sur votre site.
        </p>

        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          {PUBLIC_DEMOS.map((demo, i) => (
            <section key={demo.id} aria-labelledby={`demo-${demo.id}`} className="flex flex-col gap-3">
              <div>
                <h2 id={`demo-${demo.id}`} className="font-display text-xl font-bold tracking-[-0.02em]">
                  {demo.sector}
                </h2>
                <p className="mt-1 text-sm text-slate-600">{demo.pitch}</p>
              </div>
              <div className="flex h-[40rem] flex-col">
                <ChatWidget
                  chatbotId={demo.corpusId}
                  apiEndpoint="/api/public-chat"
                  placeholder="Posez votre question..."
                  className="h-full rounded-2xl border border-slate-200 bg-white shadow-float"
                  loadingMessages={configs[i].loadingMessages}
                  allowUploads={configs[i].allowUploads}
                  allowDictation={configs[i].allowDictation}
                  showLoadingSteps={configs[i].showLoadingSteps}
                  appearance={configs[i].appearance}
                />
              </div>
            </section>
          ))}
        </div>

        <p className="mt-8 text-xs text-slate-500">
          Escales Lumière, Comptoir Verdel et leurs produits sont inventés pour la démonstration : rien ne peut y être réservé
          ni commandé.
        </p>
      </main>
    </div>
  );
}
