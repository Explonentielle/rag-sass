'use client';

import Link, { useLinkStatus } from 'next/link';

// Onglets d'un corpus : l'onglet cliqué s'affiche aussitôt comme en cours de
// chargement, sans attendre la réponse du serveur.

interface NavItem {
  id: string;
  label: string;
  href: string;
  active: boolean;
}

function TabLabel({ label, active }: { label: string; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={`-mb-px flex min-h-11 items-center border-b-2 px-3.5 text-sm transition-colors ${
        active || pending
          ? 'border-slate-900 font-semibold text-slate-900'
          : 'border-transparent font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900'
      } ${pending ? 'animate-pulse' : ''}`}
    >
      {label}
    </span>
  );
}

function SubLabel({ label, active }: { label: string; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={`flex min-h-9 items-center rounded-lg px-3 text-sm transition-colors ${
        active || pending ? 'bg-white font-semibold text-slate-900 ring-1 ring-inset ring-slate-300' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      } ${pending ? 'animate-pulse' : ''}`}
    >
      {label}
    </span>
  );
}

export default function CorpusTabsNav({ tabs, subTabs = [] }: { tabs: NavItem[]; subTabs?: NavItem[] }) {
  return (
    <div className="space-y-3">
      <nav
        aria-label="Onglets du corpus"
        className="-mx-4 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        <ul className="flex min-w-max gap-1">
          {tabs.map((t) => (
            <li key={t.id}>
              <Link href={t.href} aria-current={t.active ? 'page' : undefined} className="block rounded-t-lg">
                <TabLabel label={t.label} active={t.active} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {subTabs.length > 1 && (
        <nav aria-label="Volets" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <ul className="flex min-w-max gap-1">
            {subTabs.map((t) => (
              <li key={t.id}>
                <Link href={t.href} aria-current={t.active ? 'page' : undefined} className="block rounded-lg">
                  <SubLabel label={t.label} active={t.active} />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
