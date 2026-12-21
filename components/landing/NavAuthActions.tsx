'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

const btnSignal =
  'inline-flex h-11 items-center justify-center whitespace-nowrap rounded-xl bg-signal-400 px-[18px] text-[15px] font-semibold text-night-950 transition-colors hover:bg-signal-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-400';

/** Boutons de droite du menu : « Ouvrir mon espace » une fois connecté, sinon connexion et inscription. */
export function AuthLinks({ isLoggedIn }: { isLoggedIn: boolean }) {
  if (isLoggedIn) {
    return (
      <Link href="/dashboard" className={btnSignal}>
        Ouvrir mon espace
      </Link>
    );
  }
  return (
    <>
      <Link href="/login" className="hidden px-3.5 text-[15px] font-semibold text-night-100 hover:text-white sm:inline">
        Se connecter
      </Link>
      <Link href="/signup" className={btnSignal}>
        Essayer gratuitement
      </Link>
    </>
  );
}

// Pages générées à l'avance (démos) : la session est lue dans le navigateur pour qu'elles le restent.
export default function NavAuthActions() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  useEffect(() => {
    let active = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (active) setIsLoggedIn(!!data.session);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return <AuthLinks isLoggedIn={isLoggedIn} />;
}
