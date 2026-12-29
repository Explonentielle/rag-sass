import type { Metadata } from 'next';
import Link from 'next/link';
import TopNav from '@/components/landing/TopNav';
import CustomDemo from '@/components/landing/CustomDemo';
import { landingFont } from '@/components/landing/font';
import { customDemoAvailable } from '@/lib/landing/customDemo';
import { getAdminClient } from '@/lib/supabase/admin';

export const metadata: Metadata = {
  title: 'Votre démo sur mesure | Corpus.ai',
  description: 'Décrivez votre métier : Corpus.ai invente un catalogue et son conseiller, que vous essayez tout de suite, sans créer de compte.',
};

export const revalidate = 60;

// Démo sur mesure seule (roadmap V2 P6.41) : les deux démos fixes sont dans les cartes de l'accueil.
export default async function DemosPage() {
  const available = await customDemoAvailable(getAdminClient());

  return (
    <div className={`${landingFont} min-h-screen bg-white text-[17px] leading-7 text-slate-900`}>
      <TopNav active="demos" />
      <main className="mx-auto w-full max-w-[75rem] px-5 pb-20 pt-10 sm:px-8 lg:pt-14">
        <h1 className="max-w-[46rem] text-balance text-[2.375rem] font-semibold leading-[1.08] tracking-[-0.025em] sm:text-[3rem]">
          Et pour votre métier ?
        </h1>
        <p className="mt-4 max-w-[42rem] text-pretty text-xl leading-[1.45] text-slate-500">
          Dites-nous ce que vous vendez. Nous inventons un catalogue et son conseiller, et vous lui posez les questions de vos
          clients.
        </p>
        {available ? (
          <CustomDemo />
        ) : (
          <p className="mt-10 rounded-2xl bg-slate-50 p-6">Cette démo est indisponible pour le moment. Revenez un peu plus tard.</p>
        )}
        <p className="mt-10 text-base text-slate-500">
          Juste envie de voir ?{' '}
          <Link href="/#essai" className="font-semibold text-slate-900 underline underline-offset-4 hover:text-brand-500">
            Essayez les conseillers de l’accueil
          </Link>
          , sans email.
        </p>
      </main>
    </div>
  );
}
