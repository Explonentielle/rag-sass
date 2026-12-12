'use client';

import { useState } from 'react';

// Réglages qui ne servent pas au type du corpus (roadmap V2 P6.1) : masqués
// derrière un lien, jamais supprimés.
export default function MoreSettings({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-10 border-t border-slate-200 pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 items-center rounded-lg text-sm font-semibold text-brand-700 hover:text-brand-800"
      >
        {open ? 'Masquer les autres options' : 'Plus d’options'}
      </button>
      {open && children}
    </div>
  );
}
