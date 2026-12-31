'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Icon, ICONS } from '@/components/icons';

// Bulle d'aide « i » à côté d'un réglage (roadmap V2 P6.23) : survol sur ordinateur, toucher sur téléphone,
// clavier (focus, Entrée, Échap). Le texte reste dans la page pour les lecteurs d'écran.
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const open = hovered || pinned;

  useEffect(() => {
    if (!open) return;
    // Position fixe calculée à l'écran : la bulle n'est jamais coupée par un tableau ou une fenêtre qui défile.
    function place() {
      const button = wrapRef.current?.querySelector('button');
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const width = Math.min(288, window.innerWidth - 32);
      const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
      setPosition({ top: rect.bottom + 6, left, width });
    }
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  useEffect(() => {
    if (!pinned) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPinned(false);
    }
    function onPointer(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setPinned(false);
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [pinned]);

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex align-middle"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-label={`Aide : ${label}`}
        aria-expanded={open}
        aria-describedby={id}
        onClick={(e) => {
          // Dans un <label> ou un <summary>, le clic ne doit ni cocher la case ni déplier le bloc.
          e.preventDefault();
          e.stopPropagation();
          setPinned((p) => !p);
        }}
        onBlur={() => setPinned(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setPinned(false);
            setHovered(false);
          }
        }}
        className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <Icon className="h-4 w-4">{ICONS.info}</Icon>
      </button>
      <span
        id={id}
        role="tooltip"
        // Coordonnées calculées à l'ouverture : seule valeur qui ne peut pas passer par une classe Tailwind.
        style={position ? { top: position.top, left: position.left, width: position.width } : undefined}
        className={`fixed z-50 rounded-lg bg-slate-900 p-3 text-left whitespace-normal text-xs font-normal normal-case leading-relaxed tracking-normal text-white shadow-float ${
          open && position ? 'block' : 'hidden'
        }`}
      >
        {children}
      </span>
    </span>
  );
}

/** Détails techniques repliés, pour la personne qui branche l'outil (webhook, signature…). */
export function DeveloperDetails({ children }: { children: React.ReactNode }) {
  return (
    <details className="text-xs text-slate-500">
      <summary className="cursor-pointer font-medium text-slate-600 hover:text-slate-900">Pour votre développeur</summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  );
}
