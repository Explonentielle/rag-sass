'use client';

import { useEffect, useRef, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import { SectionsProvider } from '@/components/PageSections';
import { Icon, ICONS } from '@/components/icons';
import { Logo } from '@/components/ui/Logo';
import { SIDEBAR_COLLAPSED_COOKIE } from '@/lib/sidebarPrefs';

// Owns the mobile sidebar-drawer state and the desktop collapsed rail —
// app/dashboard/layout.tsx is a Server Component (awaits Supabase calls for
// org/user data) and can't hold useState itself, so that state lives here
// instead, one level down. The collapsed preference is a cookie (read by the
// layout) rather than localStorage, so the first render already has the
// right width instead of jumping after hydration.
export default function DashboardShell({
  orgs,
  currentOrgId,
  userEmail,
  initialCollapsed,
  overdueTasks,
  recentCorpus,
  children,
}: {
  orgs: { id: string; name: string }[];
  currentOrgId: string;
  userEmail: string | undefined;
  initialCollapsed: boolean;
  overdueTasks: number;
  recentCorpus: { id: string; name: string }[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Tiroir du téléphone : le focus y entre à l'ouverture, Échap le ferme et
  // rend le focus au bouton « Menu » ; le contenu derrière est inerte.
  useEffect(() => {
    if (!open) return;
    document.querySelector<HTMLElement>('#menu-principal a, #menu-principal button')?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      setOpen(false);
      menuButtonRef.current?.focus();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      document.cookie = `${SIDEBAR_COLLAPSED_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }

  return (
    <SectionsProvider>
      <div className="flex min-h-screen bg-slate-50">
        <a
          href="#contenu"
          className="sr-only z-50 rounded-[10px] bg-brand-500 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Aller au contenu
        </a>

        <Sidebar
          orgs={orgs}
          currentOrgId={currentOrgId}
          userEmail={userEmail}
          open={open}
          onClose={() => setOpen(false)}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          overdueTasks={overdueTasks}
          recentCorpus={recentCorpus}
        />
        {/* Le menu est fixe à l'écran sur ordinateur : cette colonne vide lui réserve sa place. */}
        <div
          aria-hidden
          className={`hidden flex-shrink-0 transition-[width] duration-200 ease-out lg:block ${collapsed ? 'w-16' : 'w-64'}`}
        />
        {open && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/45 lg:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col" inert={open || undefined}>
          <header className="flex h-14 flex-shrink-0 items-center gap-3 border-b border-slate-200 bg-slate-50 px-2 lg:hidden">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Ouvrir le menu"
              aria-expanded={open}
              aria-controls="menu-principal"
              className="flex h-11 w-11 items-center justify-center rounded-[10px] text-slate-700 hover:bg-slate-100"
            >
              <Icon className="h-5 w-5">{ICONS.menu}</Icon>
            </button>
            <Logo />
          </header>

          {/* overflow-x-clip et non overflow-auto : c'est la fenêtre qui défile, sinon les éléments sticky des pages ne collent plus. */}
          <main id="contenu" tabIndex={-1} className="flex-1 overflow-x-clip focus:outline-none">
            <div className="px-4 py-6 sm:px-8 sm:py-10">{children}</div>
          </main>
        </div>
      </div>
    </SectionsProvider>
  );
}
