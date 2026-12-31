'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, ICONS } from '@/components/icons';
import { Logo } from '@/components/ui/Logo';
import SignOutButton from '@/components/SignOutButton';
import OrgSwitcher from '@/components/OrgSwitcher';
import SidebarSectionMenu from '@/components/SidebarSectionMenu';
import { usePageSections } from '@/components/PageSections';
import { useDismiss } from '@/lib/useOnClickOutside';

// Barre latérale de l'outil (docs/roadmap.md item 79) : le travail en haut,
// le compte et l'aide en bas. Les groupes se déplient, la barre se réduit en
// rail d'icônes sur ordinateur.

interface NavLeaf {
  label: string;
  href: string;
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
}

const GROUPS_STORAGE_KEY = 'sidebar_open_groups';
// Corpus visibles dans le menu avant « Voir les autres ».
const CORPUS_SHORT_LIST = 5;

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
  { id: 'prospects', label: 'Prospects', icon: ICONS.contact, href: '/dashboard/prospects' },
  { id: 'taches', label: 'Actions', icon: ICONS.checkCircle, href: '/dashboard/tasks', badge: overdueTasks },
  // Documents générés retirés du menu le 2026-12-22 (aucun en prod) : la page reste, ouverte depuis le chat.
  { id: 'bibliotheque', label: 'Bibliothèque', icon: ICONS.document, href: '/dashboard/documents' },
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
      { label: 'Modèles', href: '/dashboard/templates' },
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

  const [allCorpus, setAllCorpus] = useState(false);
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
      ? children.some((c) => leafActive(c.href))
      : isActive(pathname, item.href, item.exact);
    const expanded = hasChildren && !rail && (groupState[item.id] ?? active);
    const hasBadge = !!item.badge && item.badge > 0;
    const railLabel = `${item.label}${hasBadge ? `, ${item.badge} en retard` : ''}`;

    const rowClass = `relative flex min-h-11 w-full items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors ${
      rail ? 'justify-center px-0' : 'px-3'
    } ${
      active && (!hasChildren || rail)
        ? 'bg-slate-900 font-semibold text-white'
        : active
          ? 'text-slate-900 hover:bg-slate-100'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

    const content = (
      <>
        <Icon className="h-5 w-5 flex-shrink-0">{item.icon}</Icon>
        {!rail && <span className="truncate">{item.label}</span>}
        {hasBadge &&
          (rail ? (
            <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-brass-500" aria-hidden />
          ) : (
            <span className="ml-auto rounded-full bg-brass-50 px-2 py-0.5 text-xs font-semibold text-brass-700">
              {item.badge}
              <span className="sr-only"> en retard</span>
            </span>
          ))}
        {!rail && hasChildren && (
          <Icon
            className={`ml-auto h-4 w-4 flex-shrink-0 text-slate-500 transition-transform ${expanded ? 'rotate-180' : ''}`}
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
          <Link prefetch={false}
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
          <ul className="mb-1 ml-[22px] mt-1 space-y-0.5 border-l border-slate-200 pl-3">
            {children.map((child) => {
              const childActive = leafActive(child.href);
              return (
                <li key={child.label}>
                  <Link prefetch={false}
                    href={child.href}
                    onClick={onClose}
                    aria-current={childActive ? 'page' : undefined}
                    className={`flex min-h-10 items-center truncate rounded-lg px-2.5 text-sm transition-colors ${
                      childActive
                        ? 'bg-slate-900 font-semibold text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
            l'entrée Corpus propose les plus récents, puis tous les autres à la demande. */}
        {!hasChildren && active && !rail && sections.length > 0 && (
          <SidebarSectionMenu sections={sections} onNavigate={onClose} />
        )}
        {item.id === 'corpus' && active && !rail && sections.length === 0 && recentCorpus.length > 0 && (
          <div className="mb-1 ml-[22px] mt-1 border-l border-slate-200 pl-3">
          <ul id="menu-corpus" aria-label="Vos corpus" className={`space-y-0.5 ${allCorpus ? 'max-h-[26rem] overflow-y-auto' : ''}`}>
            {(allCorpus ? recentCorpus : recentCorpus.slice(0, CORPUS_SHORT_LIST)).map((c) => (
              <li key={c.id}>
                <Link prefetch={false}
                  href={`/dashboard/chatbots/${c.id}`}
                  onClick={onClose}
                  className="flex min-h-10 items-center truncate rounded-lg px-2.5 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
          {recentCorpus.length > CORPUS_SHORT_LIST && (
            <button
              type="button"
              onClick={() => setAllCorpus((v) => !v)}
              aria-expanded={allCorpus}
              aria-controls="menu-corpus"
              className="mt-0.5 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm font-semibold text-brand-700 hover:bg-slate-100"
            >
              {allCorpus ? 'Voir moins' : `Voir ${recentCorpus.length - CORPUS_SHORT_LIST > 1 ? `les ${recentCorpus.length - CORPUS_SHORT_LIST} autres` : 'l’autre corpus'}`}
              <Icon className={`h-4 w-4 flex-shrink-0 transition-transform ${allCorpus ? 'rotate-180' : ''}`}>{ICONS.chevronDown}</Icon>
            </button>
          )}
          </div>
        )}
      </li>
    );
  }

  return (
    <aside
      id="menu-principal"
      className={`fixed inset-y-0 left-0 z-40 flex h-screen w-64 flex-shrink-0 transform flex-col border-r border-slate-200 bg-white text-slate-900 transition-[transform,width,visibility] duration-200 ease-out lg:visible lg:translate-x-0 ${
        open ? 'visible translate-x-0' : 'invisible -translate-x-full'
      } ${rail ? 'lg:w-16' : ''}`}
    >
      <div
        className={`flex h-16 flex-shrink-0 items-center ${
          rail ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!rail && (
          <Link prefetch={false} href="/" className="ml-2 min-w-0">
            <Logo className="text-slate-900" />
          </Link>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={rail ? 'Déplier le menu' : 'Réduire le menu'}
          title={rail ? 'Déplier le menu' : 'Réduire le menu'}
          className="hidden h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:flex"
        >
          <Icon className="h-5 w-5">{ICONS.sidebar}</Icon>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le menu"
          className="-mr-1 flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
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
        <ul className="mt-auto space-y-1 border-t border-slate-200 pt-4">{BOTTOM_ITEMS.map(renderItem)}</ul>
      </nav>

      <UserMenu email={userEmail} rail={rail} />
    </aside>
  );
}

function UserMenu({ email, rail }: { email: string | undefined; rail: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, closeMenu, triggerRef);
  const initial = (email?.[0] ?? '?').toUpperCase();

  return (
    <div ref={ref} className="relative border-t border-slate-200 p-3">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={rail ? `Mon compte (${email ?? ''})` : undefined}
        className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-100 ${
          rail ? 'justify-center' : ''
        }`}
      >
        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-900">
          {initial}
        </span>
        {!rail && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{email}</span>
            <Icon className={`h-4 w-4 flex-shrink-0 text-slate-500 transition-transform ${open ? '' : 'rotate-180'}`}>
              {ICONS.chevronDown}
            </Icon>
          </>
        )}
      </button>
      {open && (
        <div
          className={`absolute bottom-full z-30 mb-1 rounded-xl border border-slate-200 bg-white p-1 shadow-float ${
            rail ? 'left-3 w-56' : 'left-3 right-3'
          }`}
        >
          {rail && <p className="truncate px-3 py-2 text-xs text-slate-600">{email}</p>}
          <SignOutButton className="min-h-11 w-full justify-start text-slate-700 hover:bg-slate-100 hover:text-slate-900" />
        </div>
      )}
    </div>
  );
}
