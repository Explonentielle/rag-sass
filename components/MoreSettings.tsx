'use client';

import { useState } from 'react';

// Réglages qui ne servent pas au type du corpus (roadmap V2 P6.1) : masqués
// derrière un lien, jamais supprimés.
export default function MoreSettings({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-10">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        {open ? 'Masquer les autres réglages' : 'Afficher tous les réglages'}
      </button>
      {open && children}
    </div>
  );
}
