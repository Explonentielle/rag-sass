import Link from 'next/link';
import { LogoMark, Wordmark } from '@/components/ui/Logo';
import NavAuthActions, { AuthLinks } from '@/components/landing/NavAuthActions';

const SECTIONS = [
  { id: 'essai', label: 'Essayer' },
  { id: 'fonctionnement', label: 'Fonctionnement' },
  { id: 'securite', label: 'Sécurité' },
  { id: 'tarifs', label: 'Tarifs' },
];

/**
 * Menu des pages publiques (accueil, démos). Hors de l'accueil, les sections
 * pointent vers /#section. isLoggedIn absent : session lue dans le navigateur.
 */
export default function TopNav({ isLoggedIn, onLanding = false, active }: { isLoggedIn?: boolean; onLanding?: boolean; active?: 'demos' }) {
  return (
    <div className="sticky top-0 z-30 border-b border-brand-100 bg-white/95 text-brand-950 backdrop-blur">
      <nav aria-label="Navigation principale" className="mx-auto flex h-[72px] w-full max-w-[75rem] items-center gap-8 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-[-0.03em]">
          <LogoMark className="h-[30px] w-[30px]" />
          <Wordmark />
        </Link>
        <div className="ml-6 hidden gap-7 text-[15px] text-slate-700 lg:flex">
          {SECTIONS.map((s) =>
            onLanding ? (
              <a key={s.id} href={`#${s.id}`} className="hover:text-brand-700">
                {s.label}
              </a>
            ) : (
              <Link key={s.id} href={`/#${s.id}`} className="hover:text-brand-700">
                {s.label}
              </Link>
            )
          )}
          <Link
            href="/demos"
            aria-current={active === 'demos' ? 'page' : undefined}
            className={active === 'demos' ? 'font-semibold text-brand-700' : 'hover:text-brand-700'}
          >
            Votre démo
          </Link>
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          {isLoggedIn === undefined ? <NavAuthActions /> : <AuthLinks isLoggedIn={isLoggedIn} />}
        </div>
      </nav>
    </div>
  );
}
