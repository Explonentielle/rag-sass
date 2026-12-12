'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PageSection } from '@/components/PageSections';

// Une section devient « en cours » quand son haut passe sous cette distance du
// haut de la zone de contenu : ni trop tôt (elle vient d'apparaître en bas), ni
// trop tard (on la lit déjà).
const ACTIVE_OFFSET_PX = 120;

/**
 * Liste des sections de la page, en retrait sous l'entrée de menu active. Un
 * clic fait défiler jusqu'à la section ; la section en cours de lecture est
 * mise en valeur pendant le défilement. Le conteneur qui défile est le
 * <main> du tableau de bord (components/DashboardShell.tsx), pas la fenêtre.
 */
export default function SidebarSectionMenu({
  sections,
  onNavigate,
}: {
  sections: PageSection[];
  onNavigate: () => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(sections[0]?.id ?? null);
  // Page à onglets : chaque entrée est un lien, l'onglet actif vient de la page.
  const isTabs = sections.some((s) => s.href);

  useEffect(() => {
    if (isTabs || sections.length === 0) return;

    // C'est la fenêtre qui défile (components/DashboardShell.tsx), pas <main>.
    let frame = 0;
    function update() {
      frame = 0;
      let current = sections[0].id;
      for (const section of sections) {
        const el = document.getElementById(section.id);
        if (el && el.getBoundingClientRect().top <= ACTIVE_OFFSET_PX) current = section.id;
      }
      // En bas de page, la dernière section peut ne jamais atteindre le seuil.
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
      if (atBottom && window.scrollY > 0) current = sections[sections.length - 1].id;
      setActiveId(current);
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [sections, isTabs]);

  if (isTabs) {
    return (
      <ul aria-label="Onglets de la page" className="mb-2 ml-[22px] mt-1 space-y-0.5 border-l border-slate-200 pl-3">
        {sections.map((section) => (
          <li key={section.id}>
            <Link
              href={section.href ?? `#${section.id}`}
              onClick={onNavigate}
              aria-current={section.active ? 'page' : undefined}
              className={`flex min-h-10 items-center truncate rounded-lg px-2.5 text-sm transition-colors ${
                section.active
                  ? 'bg-white font-semibold text-slate-900 ring-1 ring-inset ring-slate-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {section.label}
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  function handleClick(e: React.MouseEvent, id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    setActiveId(id);
    onNavigate();
  }

  return (
    <ul aria-label="Sections de la page" className="mb-2 ml-[22px] mt-1 space-y-0.5 border-l border-slate-200 pl-3">
      {sections.map((section) => {
        const active = section.id === activeId;
        return (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              onClick={(e) => handleClick(e, section.id)}
              aria-current={active ? 'location' : undefined}
              className={`flex min-h-10 items-center truncate rounded-lg px-2.5 text-sm transition-colors ${
                active
                  ? 'bg-white font-semibold text-slate-900 ring-1 ring-inset ring-slate-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {section.label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
