import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoMark, Wordmark } from '@/components/ui/Logo';

// En-tête des pages de démo (/demos et pages produit), fixé en haut comme celui de l'accueil.
export default function DemoHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-night-800 bg-night-950/90 text-night-100 backdrop-blur">
      <nav aria-label="Navigation principale" className="mx-auto flex h-[72px] w-full max-w-[75rem] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-[-0.03em] text-white">
          <LogoMark className="h-[30px] w-[30px]" />
          <Wordmark tone="dark" />
        </Link>
        <Link
          href="/signup"
          className="ml-auto inline-flex h-11 items-center rounded-xl bg-signal-400 px-[18px] text-[15px] font-semibold text-night-950 hover:bg-signal-500"
        >
          Créer mon corpus
        </Link>
      </nav>
    </header>
  );
}

/** Lien de retour en haut à gauche du contenu, au-dessus du titre. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}
