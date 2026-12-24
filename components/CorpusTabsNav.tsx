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
        active || pending ? 'bg-slate-900 font-semibold text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
        className="border-b border-slate-200 sm:overflow-x-auto sm:overflow-y-hidden sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden"
      >
        {/* Téléphone : les onglets passent à la ligne au lieu de défiler hors de l'écran sans le montrer. */}
        <ul className="flex flex-wrap gap-x-1 sm:min-w-max sm:flex-nowrap">
          {tabs.map((t) => (
            <li key={t.id}>
              <Link prefetch={false} href={t.href} aria-current={t.active ? 'page' : undefined} className="block rounded-t-lg">
                <TabLabel label={t.label} active={t.active} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {subTabs.length > 1 && (
        <nav aria-label="Volets" className="sm:overflow-x-auto sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden">
          <ul className="flex flex-wrap gap-1 sm:min-w-max sm:flex-nowrap">
            {subTabs.map((t) => (
              <li key={t.id}>
                <Link prefetch={false} href={t.href} aria-current={t.active ? 'page' : undefined} className="block rounded-lg">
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
