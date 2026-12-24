'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { describeSiteImport, isSiteImportActive } from '@/lib/documents/siteImportText';
import type { SiteImportSummary } from '@/lib/documents/siteImports';

const POLL_MS = 5_000;

/** Import de pages tenu par le serveur (roadmap V2 P5.8) : avancement, arrêt, compte rendu. */
export default function SiteImportProgress({ initial, onClose }: { initial: SiteImportSummary; onClose: () => void }) {
  const router = useRouter();
  const [current, setCurrent] = useState(initial);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = isSiteImportActive(current.status);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      // Onglet masqué : l'import avance sans nous, inutile d'appeler le serveur.
      if (!document.hidden) {
        const res = await fetch(`/api/site-imports/${initial.id}`).catch(() => null);
        const body = res?.ok ? await res.json().catch(() => null) : null;
        if (cancelled) return;
        if (body?.siteImport) {
          setCurrent(body.siteImport);
          if (!isSiteImportActive(body.siteImport.status)) router.refresh();
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, initial.id, router]);

  async function stop() {
    setStopping(true);
    setError(null);
    const res = await fetch(`/api/site-imports/${initial.id}`, { method: 'DELETE' }).catch(() => null);
    setStopping(false);
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      setError(body?.error || 'L’import n’a pas pu être arrêté.');
      return;
    }
    setCurrent((prev) => ({ ...prev, status: 'cancelled' }));
    router.refresh();
  }

  return (
    <div className="mb-2 w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">
      <p>{describeSiteImport(current)}</p>
      {active && <p className="mt-1 text-xs text-slate-500">Vous pouvez fermer cette page : l’import continue sans vous.</p>}
      {error && <p className="mt-1 text-sm text-danger-600">{error}</p>}
      <div className="mt-2">
        {active ? (
          <Button type="button" variant="secondary" size="sm" disabled={stopping} onClick={() => void stop()}>
            {stopping ? 'Arrêt…' : 'Arrêter l’import'}
          </Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Fermer
          </Button>
        )}
      </div>
    </div>
  );
}
