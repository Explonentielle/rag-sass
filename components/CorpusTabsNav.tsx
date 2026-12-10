'use client';

import Link, { useLinkStatus } from 'next/link';

// Onglets d'un corpus : l'onglet cliqué s'affiche aussitôt comme en cours de
// chargement, sans attendre la réponse du serveur.

function TabLabel({ label, active }: { label: string; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
        active || pending ? 'border-brand-500 text-slate-900' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
      }`}
    >
      {label}
      {pending && <span aria-hidden className="h-3 w-3 animate-spin rounded-full border-2 border-slate-200 border-t-brand-700" />}
    </span>
  );
}

export default function CorpusTabsNav({ tabs }: { tabs: { id: string; label: string; href: string; active: boolean }[] }) {
  return (
    <nav
      aria-label="Onglets du corpus"
      className="-mx-4 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => (
          <li key={t.id}>
            <Link href={t.href} aria-current={t.active ? 'page' : undefined} className="block">
              <TabLabel label={t.label} active={t.active} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
