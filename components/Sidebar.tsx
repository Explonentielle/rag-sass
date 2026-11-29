'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, ICONS } from '@/components/icons';
import { Logo } from '@/components/ui/Logo';
import SignOutButton from '@/components/SignOutButton';
import OrgSwitcher from '@/components/OrgSwitcher';
import SidebarSectionMenu from '@/components/SidebarSectionMenu';
import { usePageSections } from '@/components/PageSections';
import { useOnClickOutside } from '@/lib/useOnClickOutside';

// Barre latérale de l'outil (docs/roadmap.md item 79) : le travail en haut,
// le compte et l'aide en bas. Les groupes se déplient, la barre se réduit en
// rail d'icônes sur ordinateur.

interface NavLeaf {
  label: string;
  href?: string;
  /** Pas encore disponible : affiché grisé avec « Bientôt ». */
  soon?: boolean;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  href: string;
  /** Actif seulement sur l'adresse exacte (Accueil). */
  exact?: boolean;
  children?: NavLeaf[];
  badge?: number;
  tag?: string;
}

const GROUPS_STORAGE_KEY = 'sidebar_open_groups';

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

// État choisi par l'utilisateur pour chaque groupe (ouvert ou fermé). Sans
// choix enregistré, un groupe est ouvert s'il contient la page courante.
type GroupState = Record<string, boolean>;

function readStoredGroups(): GroupState {
  try {
    const raw = window.localStorage.getItem(GROUPS_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean')
    );
  } catch {
    return {};
  }
}

function storeGroups(state: GroupState) {
  try {
    window.localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Stockage indisponible (navigation privée...) : l'état reste en mémoire.
  }
}

const MAIN_ITEMS = (overdueTasks: number): NavItem[] => [
  { id: 'accueil', label: 'Accueil', icon: ICONS.grid, href: '/dashboard', exact: true },
  { id: 'corpus', label: 'Corpus', icon: ICONS.index, href: '/dashboard/chatbots' },
  { id: 'taches', label: 'Actions', icon: ICONS.checkCircle, href: '/dashboard/tasks', badge: overdueTasks },
  {
    id: 'bibliotheque',
    label: 'Bibliothèque',
    icon: ICONS.document,
    href: '/dashboard/documents',
    children: [
      { label: 'Documents importés', href: '/dashboard/documents' },
      { label: 'Documents générés', href: '/dashboard/bibliotheque/generes' },
    ],
  },
  { id: 'connecteurs', label: 'Connecteurs', icon: ICONS.plug, href: '/dashboard/connecteurs' },
];

const BOTTOM_ITEMS: NavItem[] = [
  {
    id: 'parametres',
    label: 'Paramètres',
    icon: ICONS.settings,
    href: '/dashboard/settings',
    children: [
      { label: 'Organisation et équipe', href: '/dashboard/settings' },
      { label: 'Abonnement', href: '/dashboard/plan' },
      { label: 'Templates de comportement', href: '/dashboard/templates' },
    ],
  },
  {
    id: 'aide',
    label: 'Aide',
    icon: ICONS.help,
    href: '/dashboard/docs',
    children: [
      { label: 'Documentation', href: '/dashboard/docs' },
      { label: 'Revoir la visite guidée', href: '/dashboard/docs?visite=1' },
    ],
  },
];

export default function Sidebar({
  orgs,
  currentOrgId,
  userEmail,
  open,
  onClose,
  collapsed,
  onToggleCollapsed,
  overdueTasks,
  recentCorpus,
}: {
  orgs: { id: string; name: string }[];
  currentOrgId: string;
  userEmail: string | undefined;
  /** Tiroir mobile (components/DashboardShell.tsx). */
  open: boolean;
  onClose: () => void;
  /** Rail d'icônes, sur ordinateur uniquement. */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  overdueTasks: number;
  recentCorpus: { id: string; name: string }[];
}) {
  const pathname = usePathname() ?? '';
  const sections = usePageSections();
  // Le rail ne s'applique pas au tiroir mobile, toujours affiché en entier.
  const rail = collapsed && !open;

  const [groupState, setGroupState] = useState<GroupState>({});
  useEffect(() => {
    setGroupState(readStoredGroups());
  }, []);

  function toggleGroup(id: string, currentlyExpanded: boolean) {
    const next = { ...groupState, [id]: !currentlyExpanded };
    setGroupState(next);
    storeGroups(next);
  }

  // Une entrée enfant est active sur son adresse ; « Revoir la visite
  // guidée » (même page que Documentation, avec un paramètre) ne l'est jamais.
  const leafActive = (href: string) => !href.includes('?') && isActive(pathname, href);

  function renderItem(item: NavItem) {
    const children = item.children ?? [];
    const hasChildren = children.length > 0;
    const active = hasChildren
      ? children.some((c) => c.href && leafActive(c.href))
      : isActive(pathname, item.href, item.exact);
    const expanded = hasChildren && !rail && (groupState[item.id] ?? active);
    const hasBadge = !!item.badge && item.badge > 0;
    const railLabel = `${item.label}${hasBadge ? `, ${item.badge} en retard` : ''}`;

    const rowClass = `relative flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors ${
      rail ? 'justify-center px-0' : 'px-3'
    } ${
      active && (!hasChildren || rail)
        ? 'bg-white/10 text-white'
        : active
          ? 'text-white hover:bg-white/5'
          : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

    const content = (
      <>
        <Icon className="h-5 w-5 flex-shrink-0">{item.icon}</Icon>
        {!rail && <span className="truncate">{item.label}</span>}
        {hasBadge &&
          (rail ? (
            <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-red-500" aria-hidden />
          ) : (
            <span className="ml-auto rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">
              {item.badge}
            </span>
          ))}
        {!rail && item.tag && (
          <span className="ml-auto rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
            {item.tag}
          </span>
        )}
        {!rail && hasChildren && (
          <Icon
            className={`ml-auto h-4 w-4 flex-shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
          >
            {ICONS.chevronDown}
          </Icon>
        )}
      </>
    );

    return (
      <li key={item.id}>
        {hasChildren && !rail ? (
          <button type="button" onClick={() => toggleGroup(item.id, expanded)} aria-expanded={expanded} className={rowClass}>
            {content}
          </button>
        ) : (
          <Link
            href={item.href}
            onClick={onClose}
            title={rail ? railLabel : undefined}
            aria-label={rail ? railLabel : undefined}
            aria-current={active ? 'page' : undefined}
            className={rowClass}
          >
            {content}
          </Link>
        )}

        {expanded && (
          <ul className="mb-1 ml-[22px] mt-1 space-y-0.5 border-l border-white/10 pl-3">
            {children.map((child) => {
              if (child.soon || !child.href) {
                return (
                  <li key={child.label}>
                    <span className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[13px] text-slate-500">
                      {child.label}
                      <span className="text-[10px] uppercase tracking-wide">Bientôt</span>
                    </span>
                  </li>
                );
              }
              const childActive = leafActive(child.href);
              return (
                <li key={child.label}>
                  <Link
                    href={child.href}
                    onClick={onClose}
                    aria-current={childActive ? 'page' : undefined}
                    className={`block truncate rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                      childActive
                        ? 'bg-white/10 font-medium text-white'
                        : 'text-slate-400 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {child.label}
                  </Link>
                  {childActive && sections.length > 0 && (
                    <SidebarSectionMenu sections={sections} onNavigate={onClose} />
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Page en cours : ses sections ou ses onglets. Hors d'un corpus,
            l'entrée Corpus propose les plus récents. */}
        {!hasChildren && active && !rail && sections.length > 0 && (
          <SidebarSectionMenu sections={sections} onNavigate={onClose} />
        )}
        {item.id === 'corpus' && active && !rail && sections.length === 0 && recentCorpus.length > 0 && (
          <ul aria-label="Corpus récents" className="mb-1 ml-[22px] mt-1 space-y-0.5 border-l border-white/10 pl-3">
            {recentCorpus.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/dashboard/chatbots/${c.id}`}
                  onClick={onClose}
                  className="block truncate rounded-md px-2.5 py-1.5 text-[13px] text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex h-screen w-64 flex-shrink-0 transform flex-col bg-slate-900 text-white transition-[transform,width] duration-200 ease-out lg:sticky lg:top-0 lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      } ${rail ? 'lg:w-16' : ''}`}
    >
      <div
        className={`flex h-16 flex-shrink-0 items-center border-b border-white/10 ${
          rail ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!rail && (
          <Link href="/" className="ml-2 min-w-0">
            <Logo className="text-white" />
          </Link>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={rail ? 'Déplier le menu' : 'Réduire le menu'}
          title={rail ? 'Déplier le menu' : 'Réduire le menu'}
          className="hidden h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-white/5 hover:text-white lg:flex"
        >
          <Icon className="h-5 w-5">{ICONS.sidebar}</Icon>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le menu"
          className="-mr-1 flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-white/5 hover:text-white lg:hidden"
        >
          <Icon className="h-5 w-5">{ICONS.close}</Icon>
        </button>
      </div>

      {!rail && <OrgSwitcher orgs={orgs} currentOrgId={currentOrgId} />}

      <nav
        aria-label="Navigation principale"
        className="flex flex-1 flex-col overflow-y-auto px-3 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <ul className="space-y-1">{MAIN_ITEMS(overdueTasks).map(renderItem)}</ul>
        <ul className="mt-auto space-y-1 border-t border-white/10 pt-4">{BOTTOM_ITEMS.map(renderItem)}</ul>
      </nav>

      <UserMenu email={userEmail} rail={rail} />
    </aside>
  );
}

function UserMenu({ email, rail }: { email: string | undefined; rail: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOnClickOutside(ref, () => setOpen(false));
  const initial = (email?.[0] ?? '?').toUpperCase();

  return (
    <div ref={ref} className="relative border-t border-white/10 p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={rail ? `Mon compte (${email ?? ''})` : undefined}
        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-white/5 ${
          rail ? 'justify-center' : ''
        }`}
      >
        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white">
          {initial}
        </span>
        {!rail && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm text-slate-300">{email}</span>
            <Icon className={`h-4 w-4 flex-shrink-0 text-slate-400 transition-transform ${open ? '' : 'rotate-180'}`}>
              {ICONS.chevronDown}
            </Icon>
          </>
        )}
      </button>
      {open && (
        <div
          className={`absolute bottom-full z-30 mb-1 rounded-lg border border-white/10 bg-slate-800 p-1 shadow-xl ${
            rail ? 'left-3 w-56' : 'left-3 right-3'
          }`}
        >
          {rail && <p className="truncate px-3 py-2 text-xs text-slate-400">{email}</p>}
          <SignOutButton className="w-full justify-start text-slate-300 hover:bg-white/5 hover:text-white" />
        </div>
      )}
    </div>
  );
}
