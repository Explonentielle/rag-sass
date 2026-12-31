'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import SiteImportProgress from '@/components/SiteImportProgress';
import type { SiteImportSummary } from '@/lib/documents/siteImports';
import { waitForDocuments } from '@/lib/documents/statusPolling';
import { pollDocumentUntilDone } from '@/lib/documents/clientDocumentUpload';
import {
  clearPendingSiteImport,
  readPendingSiteImport,
  savePendingSiteImport,
  type PendingSiteImport,
} from '@/lib/documents/pendingSiteImport';

const POLL_TIMEOUT_MS = 5 * 60 * 1000;
// Pages ajoutées par vagues (roadmap V2 P3.6) : la vague suivante part quand celle-ci est lue,
// pour ne pas lancer des centaines de lectures en même temps.
const WAVE_SIZE = 10;

interface DiscoveredPage {
  url: string;
  alreadyAdded: boolean;
}

function displayPath(url: string): string {
  try {
    const { pathname } = new URL(url);
    return pathname === '/' ? '/ (accueil)' : pathname;
  } catch {
    return url;
  }
}

// Sibling to DocumentUploader.tsx, for URL ingestion (docs/roadmap.md item
// 18, point 5) instead of a file upload — same polling pattern, separate
// component because the input shape (one URL) and request (JSON, not
// multipart) differ enough to not share much code. "Tout le site" (item 50)
// first lists the site's pages, then adds each selected page as its own
// document through the same single-URL endpoint.
export default function UrlUploader({
  chatbotId,
  initialSiteImport = null,
}: {
  chatbotId: string;
  initialSiteImport?: SiteImportSummary | null;
}) {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [wholeSite, setWholeSite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<DiscoveredPage[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [pathPrefix, setPathPrefix] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  // Arrêt demandé pendant l'ajout par vagues : vérifié avant chaque page, les pages déjà envoyées restent.
  const stopRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [siteImport, setSiteImport] = useState(initialSiteImport);
  const [notice, setNotice] = useState<string | null>(null);
  // Ajout interrompu par un rechargement ou une fermeture de la page : proposé à la reprise.
  const [interrupted, setInterrupted] = useState<PendingSiteImport | null>(null);
  useEffect(() => {
    setInterrupted(readPendingSiteImport(window.localStorage, chatbotId));
  }, [chatbotId]);

  /** Returns an error message, or null on success. */
  async function addOneUrl(pageUrl: string, poll = true): Promise<string | { documentId: string } | null> {
    const res = await fetch('/api/documents/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatbotId, url: pageUrl }),
    }).catch(() => null);

    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      return body?.error || "Échec de l'ajout.";
    }
    const body = await res.json().catch(() => null);
    if (body?.document?.id) {
      if (!poll) return { documentId: body.document.id };
      pollDocumentUntilDone(body.document.id, Date.now() + POLL_TIMEOUT_MS, () => router.refresh());
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;

    setSubmitting(true);
    setError(null);
    setNotice(null);

    if (!wholeSite) {
      const addError = await addOneUrl(url.trim());
      setSubmitting(false);
      if (typeof addError === 'string') {
        setError(addError);
        return;
      }
      setUrl('');
      setNotice('Page importée. Sa lecture est en cours, suivez-la dans la liste des documents.');
      router.refresh();
      return;
    }

    const res = await fetch('/api/documents/discover-urls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatbotId, url: url.trim(), pathPrefix }),
    }).catch(() => null);
    setSubmitting(false);

    const body = await res?.json().catch(() => null);
    if (!res?.ok || !Array.isArray(body?.pages)) {
      setError(body?.error || 'Impossible de parcourir ce site.');
      return;
    }
    const discovered: DiscoveredPage[] = body.pages;
    setLimitReached(!!body.limitReached);
    setPages(discovered);
    setSelected(new Set(discovered.filter((p) => !p.alreadyAdded).map((p) => p.url)));
  }

  function toggle(pageUrl: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pageUrl)) next.delete(pageUrl);
      else next.add(pageUrl);
      return next;
    });
  }

  async function handleAddSelected() {
    const toAdd = (pages ?? []).map((p) => p.url).filter((u) => selected.has(u));
    if (toAdd.length === 0) return;
    setSubmitting(true);
    setError(null);
    const res = await fetch('/api/site-imports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatbotId, urls: toAdd }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setSubmitting(false);
    if (res?.ok && body?.siteImport) {
      setSiteImport(body.siteImport);
      setPages(null);
      setSelected(new Set());
      setUrl('');
      return;
    }
    // Le serveur ne peut pas s'en charger (migration 0077 ou travailleur absent) : ajout depuis cette page, comme avant.
    if (body?.reason === 'unavailable') {
      await runAdd(toAdd, 0, toAdd.length);
      return;
    }
    setError(body?.error || "Échec de l'ajout.");
  }

  async function resumeInterrupted() {
    if (!interrupted) return;
    const { remaining, done, total } = interrupted;
    setInterrupted(null);
    setPages(remaining.map((u) => ({ url: u, alreadyAdded: false })));
    setSelected(new Set(remaining));
    setLimitReached(false);
    await runAdd(remaining, done, total);
  }

  function abandonInterrupted() {
    clearPendingSiteImport(window.localStorage, chatbotId);
    setInterrupted(null);
  }

  async function runAdd(toAdd: string[], doneBefore: number, total: number) {
    setError(null);
    setNotice(null);
    stopRef.current = false;
    setStopping(false);
    setProgress({ done: doneBefore, total });
    savePendingSiteImport(window.localStorage, chatbotId, { remaining: toAdd, done: doneBefore, total });
    const failures: string[] = [];
    let added = 0;

    // Une page à la fois dans une vague, puis attente de sa lecture avant la suivante.
    for (let start = 0; start < toAdd.length; start += WAVE_SIZE) {
      const wave = toAdd.slice(start, start + WAVE_SIZE);
      const ids: string[] = [];
      for (const [i, pageUrl] of wave.entries()) {
        if (stopRef.current) break;
        const result = await addOneUrl(pageUrl, false);
        if (typeof result === 'string') failures.push(`${displayPath(pageUrl)} : ${result}`);
        else if (result) {
          ids.push(result.documentId);
          added += 1;
        }
        const processed = start + i + 1;
        setProgress({ done: doneBefore + processed, total });
        savePendingSiteImport(window.localStorage, chatbotId, { remaining: toAdd.slice(processed), done: doneBefore + processed, total });
      }
      if (stopRef.current) break;
      if (start + WAVE_SIZE < toAdd.length) await waitForDocuments(ids, Date.now() + POLL_TIMEOUT_MS, { shouldStop: () => stopRef.current });
      router.refresh();
    }

    clearPendingSiteImport(window.localStorage, chatbotId);
    if (stopRef.current) {
      setNotice(
        `Ajout arrêté : ${added} page${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''} sur ${toAdd.length}. Celles déjà ajoutées restent dans le corpus et finissent d’être lues ; supprimez-les depuis la liste des documents si vous n’en voulez pas.`
      );
    }
    stopRef.current = false;
    setStopping(false);

    setProgress(null);
    setPages(null);
    setSelected(new Set());
    setUrl('');
    router.refresh();
    if (failures.length > 0) {
      setError(`${failures.length} page(s) non ajoutée(s) : ${failures.join(' · ')}`);
    }
  }

  function handleCancel() {
    setPages(null);
    setSelected(new Set());
  }

  const busy = submitting || progress !== null;

  return (
    <div className="flex flex-col items-start gap-1">
      {siteImport && <SiteImportProgress key={siteImport.id} initial={siteImport} onClose={() => setSiteImport(null)} />}
      {interrupted && !progress && (
        <div className="mb-2 w-full max-w-md rounded-lg border border-brass-200 bg-brass-50 p-3 text-sm text-brass-800">
          <p>
            Un ajout de pages a été interrompu : {interrupted.done} sur {interrupted.total} traitées, {interrupted.remaining.length}{' '}
            restante{interrupted.remaining.length > 1 ? 's' : ''}. Gardez cette page ouverte pendant l’ajout.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => void resumeInterrupted()}>
              Reprendre l’ajout
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={abandonInterrupted}>
              Abandonner
            </Button>
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit} className="flex w-full max-w-xl flex-wrap items-center gap-2">
        <Input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://exemple.com/page"
          disabled={busy || pages !== null}
          className="min-w-[12rem] flex-1"
        />
        <label className="flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-slate-600">
          <input
            type="checkbox"
            checked={wholeSite}
            disabled={busy || pages !== null}
            onChange={(e) => setWholeSite(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
          />
          Tout le site
          <InfoTip label="Tout le site">
            Corpus.ai cherche toutes les pages du site à partir de cette adresse, puis vous les montre pour que vous
            choisissiez celles à garder, avant d’ajouter quoi que ce soit.
          </InfoTip>
        </label>
        <Button
          type="submit"
          size="sm"
          disabled={busy || pages !== null || !url.trim()}
          className="flex-shrink-0 whitespace-nowrap"
        >
          {submitting ? (wholeSite ? 'Recherche des pages…' : 'Import…') : wholeSite ? 'Chercher les pages' : 'Importer cette page'}
        </Button>
      </form>
      {pages === null && (
        <p className="text-xs text-slate-500">
          {wholeSite
            ? 'Vous choisirez ensuite les pages à garder : rien n’est importé avant.'
            : 'La page est importée et lue tout de suite, sans autre validation.'}
        </p>
      )}

      {wholeSite && pages === null && (
        <label className="flex w-full max-w-xl flex-wrap items-center gap-2 text-xs text-slate-600">
          Seulement les adresses qui commencent par
          <InfoTip label="Seulement les adresses qui commencent par">
            Pour ne prendre qu’une partie du site. Exemple : /blog pour ne garder que les articles du blog, /produits pour
            les fiches produits. Laissez vide pour tout le site.
          </InfoTip>
          <Input
            value={pathPrefix}
            onChange={(e) => setPathPrefix(e.target.value)}
            placeholder="/produits (facultatif)"
            disabled={busy}
            className="min-w-[10rem] flex-1"
          />
        </label>
      )}

      {pages !== null && (
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-3 text-left">
          <p className="text-sm font-medium text-slate-900">
            {pages.length} page{pages.length > 1 ? 's' : ''} trouvée{pages.length > 1 ? 's' : ''}
          </p>
          <p className="mb-2 text-xs text-slate-500">
            Décochez celles à ne pas ajouter. Chaque page devient un document séparé. Gardez cette page ouverte pendant
            l’ajout, sauf si un message indique qu’il continue sans vous. Vous pouvez l’arrêter à tout moment.
          </p>
          {limitReached && (
            <p className="mb-2 text-xs text-brass-700">
              Liste limitée à {pages.length} pages : indiquez un chemin (par exemple /produits) pour cibler une partie du
              site.
            </p>
          )}
          <label className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={selected.size === pages.length && pages.length > 0}
              disabled={progress !== null}
              onChange={() => setSelected(selected.size === pages.length ? new Set() : new Set(pages.map((p) => p.url)))}
              className="h-3.5 w-3.5 rounded border-slate-300"
            />
            Tout cocher
          </label>
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {pages.map((page) => (
              <li key={page.url}>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={selected.has(page.url)}
                    disabled={progress !== null}
                    onChange={() => toggle(page.url)}
                    className="h-3.5 w-3.5 flex-shrink-0 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
                  />
                  <span className="min-w-0 truncate" title={page.url}>
                    {displayPath(page.url)}
                  </span>
                  {page.alreadyAdded && (
                    <span className="flex-shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                      déjà ajoutée
                    </span>
                  )}
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end gap-2">
            {progress ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={stopping}
                onClick={() => {
                  stopRef.current = true;
                  setStopping(true);
                }}
              >
                {stopping ? 'Arrêt…' : 'Arrêter l’ajout'}
              </Button>
            ) : (
              <Button type="button" variant="secondary" size="sm" onClick={handleCancel}>
                Annuler
              </Button>
            )}
            <Button type="button" size="sm" onClick={handleAddSelected} disabled={busy || selected.size === 0}>
              {progress
                ? `Ajout ${progress.done}/${progress.total}...`
                : `Ajouter ${selected.size} page${selected.size > 1 ? 's' : ''}`}
            </Button>
          </div>
        </div>
      )}

      {notice && <p role="status" className="max-w-md text-sm text-slate-600">{notice}</p>}
      {error && <p role="alert" className="max-w-md text-sm text-danger-600">{error}</p>}
    </div>
  );
}
