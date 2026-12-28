import type { Metadata } from 'next';
import ChatWidget from '@/components/ChatWidget';
import TopNav from '@/components/landing/TopNav';
import CustomDemo from '@/components/landing/CustomDemo';
import DemoSettingsDialog from '@/components/landing/DemoSettingsDialog';
import { demoProductGroups } from '@/lib/landing/demoCatalogs';
import { loadDemoSettings } from '@/lib/landing/demoSettings';
import { customDemoAvailable } from '@/lib/landing/customDemo';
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
  const [configs, settings, customDemo] = await Promise.all([
    Promise.all(PUBLIC_DEMOS.map((demo) => loadPublicWidgetConfig(admin, demo.corpusId))),
    Promise.all(PUBLIC_DEMOS.map((demo) => loadDemoSettings(admin, demo.corpusId))),
    customDemoAvailable(admin),
  ]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav active="demos" />

      <main className="mx-auto w-full max-w-[75rem] px-5 py-12 sm:px-8">
        <p className="font-mono text-[13px] tracking-[0.1em] text-brand-700">DÉMOS EN DIRECT</p>
        <h1 className="mt-3 max-w-3xl font-display text-[2.25rem] font-extrabold leading-[1.1] tracking-[-0.015em] sm:text-5xl">
          Posez-leur vos questions, comme le feraient vos clients.
        </h1>
        <p className="mt-4 max-w-3xl text-slate-600">
          Deux corpus réels, remplis avec les catalogues d’entreprises inventées : ce que vous voyez ici est exactement le
          widget que vos visiteurs auraient sur votre site.
        </p>

        {customDemo && <CustomDemo />}

        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          {PUBLIC_DEMOS.map((demo, i) => (
            <section key={demo.id} aria-labelledby={`demo-${demo.id}`} className="flex flex-col gap-3">
              <div>
                <h2 id={`demo-${demo.id}`} className="font-display text-xl font-bold tracking-[-0.02em]">
                  {demo.sector}
                </h2>
                <p className="mt-1 text-sm text-slate-600">{demo.pitch}</p>
              </div>
              {settings[i] && (
                <DemoSettingsDialog
                  botName={configs[i].appearance?.botName || demo.sector}
                  settings={settings[i]}
                  groups={demoProductGroups(demo.shop)}
                />
              )}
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
                  allowNewConversation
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
