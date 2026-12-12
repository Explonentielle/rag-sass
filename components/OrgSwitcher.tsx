'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDismiss } from '@/lib/useOnClickOutside';
import { Icon, ICONS } from '@/components/icons';
import CreateOrgModal from '@/components/CreateOrgModal';

interface Org {
  id: string;
  name: string;
}

export default function OrgSwitcher({ orgs, currentOrgId }: { orgs: Org[]; currentOrgId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [switching, setSwitching] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const closeMenu = useCallback(() => setOpen(false), []);
  useDismiss(menuRef, open, closeMenu, triggerRef);

  const currentOrg = orgs.find((o) => o.id === currentOrgId);

  async function handleSwitch(orgId: string) {
    if (orgId === currentOrgId) {
      setOpen(false);
      return;
    }
    setSwitching(true);
    await fetch('/api/organizations/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId: orgId }),
    });
    setSwitching(false);
    setOpen(false);
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <div ref={menuRef} className="relative px-3 pb-3">
      <p className="mb-1.5 px-1 font-mono text-xs uppercase tracking-[0.08em] text-slate-500">Organisation</p>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={switching}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:border-slate-300"
      >
        <span className="truncate text-sm font-semibold text-slate-900">
          {switching ? 'Changement...' : currentOrg?.name}
        </span>
        <Icon className="h-4 w-4 flex-shrink-0 text-slate-500">
          <polyline points="6,9 12,15 18,9" />
        </Icon>
      </button>

      {open && (
        <div className="absolute left-3 right-3 top-full z-30 -mt-2 rounded-xl border border-slate-200 bg-white p-1 shadow-float">
          {orgs.map((org) => (
            <button
              key={org.id}
              onClick={() => handleSwitch(org.id)}
              className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm ${
                org.id === currentOrgId
                  ? 'font-semibold text-brand-700'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="truncate">{org.name}</span>
              {org.id === currentOrgId && (
                <Icon className="h-4 w-4 flex-shrink-0">{ICONS.checkCircle}</Icon>
              )}
            </button>
          ))}
          <div className="my-1 border-t border-slate-200" />
          <button
            onClick={() => {
              setOpen(false);
              setShowCreateModal(true);
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
          >
            Nouvelle organisation…
          </button>
        </div>
      )}

      {showCreateModal && <CreateOrgModal onClose={() => setShowCreateModal(false)} />}
    </div>
  );
}
