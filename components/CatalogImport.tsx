'use client';

import { useEffect, useRef, useState } from 'react';
import CatalogQualityReport from '@/components/CatalogQualityReport';
import type { CatalogQualityReport as CatalogQualityReportData } from '@/types/database';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Card';
import CatalogFieldsEditor from '@/components/CatalogFieldsEditor';
import type { CatalogField, ImportJobStatus } from '@/types/database';
import type { CatalogTemplateSummary } from '@/lib/catalog/catalogTemplates';
import { pageReadEstimate } from '@/lib/catalog/pageReadEstimate';
import { InfoTip } from '@/components/ui/InfoTip';

// Import d'un catalogue (docs/roadmap.md item 105) : le fichier part directement
// dans Storage (adresse signée), puis le travailleur du VPS crée une fiche par
// produit, en indexation standard. Ce composant affiche l'avancement, et les
// champs proposés à confirmer pour un corpus sans champs (roadmap V2 P3.1 bis).

// 5 s : moins de requêtes au serveur pendant un import (mesure du 2026-12-24), la barre de progression reste fluide.
const POLL_MS = 5000;
const ACTIVE: ImportJobStatus[] = ['awaiting_upload', 'queued', 'running'];

interface JobView {
  id: string;
  status: ImportJobStatus;
  summary: string;
  detectedFields?: CatalogField[] | null;
  newFields?: CatalogField[] | null;
  notes?: string[] | null;
  /** Compte rendu de qualité du fichier (P3.20). */
  quality?: CatalogQualityReportData | null;
  processed?: number;
  total?: number;
  /** Boutique Shopify ou WooCommerce reconnue à l'adresse (roadmap V2 P3.22). */
  detected?: string | null;
}

// Bandeau d'un import, teinté selon son état : l'avancement doit se voir sans chercher.
const STATUS_TONES: Record<ImportJobStatus, string> = {
  awaiting_upload: 'border-brand-200 bg-brand-50 text-brand-800',
  queued: 'border-brand-200 bg-brand-50 text-brand-800',
  running: 'border-brand-200 bg-brand-50 text-brand-800',
  awaiting_confirmation: 'border-brass-200 bg-brass-50 text-brass-800',
  done: 'border-success-200 bg-success-50 text-success-800',
  error: 'border-danger-200 bg-danger-50 text-danger-800',
  cancelled: 'border-slate-200 bg-slate-50 text-slate-700',
};

function StatusBanner({ job }: { job: JobView }) {
  const active = ACTIVE.includes(job.status);
  const percent = job.status === 'running' && job.total ? Math.min(100, Math.round(((job.processed ?? 0) / job.total) * 100)) : null;
  return (
    <div className={`w-full rounded-lg border px-3 py-2 text-sm font-medium ${STATUS_TONES[job.status]}`}>
      <div className="flex items-center gap-2">
        {active && <span className="h-3.5 w-3.5 flex-shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
        <span>{job.summary}</span>
      </div>
      {percent !== null && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full bg-brand-500 transition-all ${PROGRESS_WIDTHS[Math.round(percent / 5)]}`} />
        </div>
      )}
    </div>
  );
}

// Largeurs par pas de 5 % : classes écrites en entier pour que Tailwind les génère (pas de style en ligne).
const PROGRESS_WIDTHS = [
  'w-0', 'w-[5%]', 'w-[10%]', 'w-[15%]', 'w-[20%]', 'w-[25%]', 'w-[30%]', 'w-[35%]', 'w-[40%]', 'w-[45%]', 'w-[50%]',
  'w-[55%]', 'w-[60%]', 'w-[65%]', 'w-[70%]', 'w-[75%]', 'w-[80%]', 'w-[85%]', 'w-[90%]', 'w-[95%]', 'w-full',
];

export default function CatalogImport({
  chatbotId,
  initialJobs,
  orgTemplates,
  templateOrganizationId,
}: {
  chatbotId: string;
  initialJobs: JobView[];
  /** Modèles de catalogue de l'organisation et droit d'en enregistrer (roadmap V2 P3.21). */
  orgTemplates?: CatalogTemplateSummary[];
  templateOrganizationId?: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [jobs, setJobs] = useState<JobView[]>(initialJobs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removeMissing, setRemoveMissing] = useState(false);
  const [readProductPages, setReadProductPages] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [feedUrl, setFeedUrl] = useState('');

  const activeIds = jobs.filter((j) => ACTIVE.includes(j.status)).map((j) => j.id).join(',');

  useEffect(() => {
    if (!activeIds) return;
    const timer = setInterval(async () => {
      const updates = await Promise.all(
        activeIds.split(',').map((id) =>
          fetch(`/api/imports/${id}`)
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null)
        )
      );
      // Calculé hors de setJobs : React peut différer la fonction de mise à jour, l'indicateur y resterait à false.
      const finished = updates.some((u) => u?.job && !ACTIVE.includes(u.job.status));
      setJobs((prev) =>
        prev.map((job) => {
          const next = updates.find((u) => u?.job?.id === job.id);
          return next
            ? {
                id: job.id,
                status: next.job.status,
                summary: next.summary,
                detectedFields: next.job.detected_fields ?? null,
                newFields: next.job.new_fields ?? null,
                notes: next.job.analysis?.notes ?? null,
                quality: next.job.quality ?? null,
                processed: next.job.processed,
                total: next.job.total,
                detected: job.detected,
              }
            : job;
        })
      );
      if (finished) router.refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [activeIds, router]);

  async function handleFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/imports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatbotId, filename: file.name, removeMissing, readProductPages }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'L’import n’a pas pu être préparé.');

      const { error: uploadError } = await createClient()
        .storage.from('documents')
        .uploadToSignedUrl(body.upload.path, body.upload.token, file);
      if (uploadError) throw new Error('L’envoi du fichier a échoué.');

      const start = await fetch(`/api/imports/${body.job.id}/start`, { method: 'POST' });
      const startBody = await start.json().catch(() => ({}));
      if (!start.ok) throw new Error(startBody.error || 'L’import n’a pas pu être lancé.');

      setJobs((prev) => [
        { id: body.job.id, status: 'queued', summary: `« ${file.name} » : en file d'attente, le traitement va commencer.` },
        ...prev,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'L’import a échoué.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  // Flux produits ou boutique par adresse (roadmap V2 P3.18, P3.22) : le serveur la reconnaît, puis même suite qu'un fichier.
  async function handleFeedUrl(e: React.FormEvent) {
    e.preventDefault();
    const url = feedUrl.trim();
    if (!url) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/imports/from-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatbotId, url, removeMissing, readProductPages }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Le flux n’a pas pu être importé.');
      setJobs((prev) => [{ id: body.job.id, status: 'queued', summary: body.summary, detected: body.detected ?? null }, ...prev]);
      setFeedUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Le flux n’a pas pu être importé.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(id: string, fields: CatalogField[]): Promise<string | null> {
    const res = await fetch(`/api/imports/${id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    }).catch(() => null);
    const body = await res?.json().catch(() => ({}));
    if (!res?.ok) return body?.error || 'Les champs n’ont pas pu être confirmés.';
    setJobs((prev) =>
      prev.map((j) => (j.id === id ? { ...j, status: 'queued', summary: 'Champs confirmés : l’import est en file d’attente.' } : j))
    );
    router.refresh();
    return null;
  }

  // Colonnes nouvelles d'un réimport (roadmap V2 P3.9) : ajoutées aux champs du corpus.
  async function handleAddFields(id: string) {
    setAddingId(id);
    setError(null);
    const res = await fetch(`/api/imports/${id}/add-fields`, { method: 'POST' }).catch(() => null);
    const body = await res?.json().catch(() => ({}));
    setAddingId(null);
    if (!res?.ok) {
      setError(body?.error || 'Les champs n’ont pas pu être ajoutés.');
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, newFields: null } : j)));
    router.refresh();
  }

  async function handleCancel(id: string) {
    const res = await fetch(`/api/imports/${id}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status: 'cancelled', summary: `${j.summary} Annulation demandée.` } : j)));
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? 'Envoi en cours...' : '+ Importer un catalogue produits'}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.json,.jsonl,.ndjson,.xlsx,.xls,.xml,.rss,.atom"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
      <form onSubmit={handleFeedUrl} className="mt-1 flex w-full max-w-xl flex-wrap items-center gap-2">
        <Input
          type="url"
          value={feedUrl}
          onChange={(e) => setFeedUrl(e.target.value)}
          placeholder="ou l’adresse de votre flux produits, ou de votre boutique Shopify ou WooCommerce : https://boutique.fr"
          disabled={busy}
          className="min-w-[12rem] flex-1"
        />
        <Button type="submit" variant="secondary" size="sm" disabled={busy || !feedUrl.trim()} className="flex-shrink-0 whitespace-nowrap">
          Importer depuis l’adresse
        </Button>
      </form>
      <label className="mt-1 flex items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={removeMissing}
          onChange={(e) => setRemoveMissing(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300"
        />
        Retirer les produits absents du fichier
        <InfoTip label="Retirer les produits absents du fichier">
          À cocher si votre fichier contient tout votre catalogue : un produit qui n’y est plus (arrêté, épuisé pour de bon)
          disparaît des réponses. À laisser décoché si le fichier n’est qu’une partie de vos produits.
        </InfoTip>
      </label>
      <label className="flex items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={readProductPages}
          onChange={(e) => setReadProductPages(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300"
        />
        Lire aussi la page de chaque produit sur votre site
        <InfoTip label="Lire aussi la page de chaque produit sur votre site">
          Quand votre fichier est pauvre (un nom, un prix), l’assistant lit en plus la page du produit sur votre site : sa
          description, ses détails. Gratuit, mais l’import est plus long. Il faut une colonne avec le lien de chaque produit.
        </InfoTip>
      </label>
      {readProductPages && (
        <p className="max-w-xl rounded-lg border border-brass-200 bg-brass-50 px-3 py-2 text-xs text-brass-800">
          L’import sera plus long : {pageReadEstimate(100)}, {pageReadEstimate(1000)}, car Corpus.ai lit au plus 2 pages par seconde
          pour ne pas surcharger votre site. Cette option ne consomme pas de crédits. Le texte de la page complète la fiche, après les
          données du fichier, sans en remplacer aucune ; les critères de recherche restent ceux du fichier. Au réimport, seules les pages
          des produits nouveaux ou modifiés sont relues.
        </p>
      )}
      {error && <p className="text-sm text-danger-600">{error}</p>}
      {jobs.length > 0 && (
        <ul className="mt-2 w-full max-w-3xl space-y-2 text-sm text-slate-600">
          {jobs.map((job) => (
            <li key={job.id} className="flex flex-wrap items-center gap-2">
              {job.detected && <p className="w-full text-xs font-medium text-brand-700">{job.detected}</p>}
              <StatusBanner job={job} />
              {job.notes && job.notes.length > 0 && (
                <ul className="w-full space-y-1 rounded-lg border border-brass-200 bg-brass-50 p-3 text-sm text-brass-800">
                  {job.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
              {job.status === 'done' && job.quality && <CatalogQualityReport report={job.quality} />}
              {ACTIVE.includes(job.status) && (
                <button type="button" onClick={() => handleCancel(job.id)} className="font-medium text-slate-500 hover:text-slate-700">
                  Annuler
                </button>
              )}
              {job.status === 'done' && job.newFields && job.newFields.length > 0 && (
                <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                  <span>
                    Colonnes nouvelles dans ce fichier : {job.newFields.map((f) => f.label).join(', ')}. Ajoutez-les aux critères pour
                    pouvoir filtrer dessus.
                  </span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => handleAddFields(job.id)} disabled={addingId === job.id}>
                    {addingId === job.id ? 'Ajout...' : 'Ajouter ces critères'}
                  </Button>
                </div>
              )}
              {job.status === 'awaiting_confirmation' && (
                <div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-2 text-sm text-slate-700">
                    Critères proposés d’après les colonnes de votre fichier : ce sont les caractéristiques sur lesquelles vos clients
                    pourront chercher et trier. Corrigez-les si besoin, puis lancez l’import.
                  </p>
                  <CatalogFieldsEditor
                    initialFields={job.detectedFields ?? []}
                    detectedLabel="Champs détectés dans votre fichier (recommandé)"
                    submitLabel="Confirmer et importer"
                    onSubmit={(fields) => handleConfirm(job.id, fields)}
                    orgTemplates={orgTemplates}
                    templateOrganizationId={templateOrganizationId}
                    extraAction={
                      <Button type="button" variant="ghost" size="sm" onClick={() => handleCancel(job.id)}>
                        Annuler l’import
                      </Button>
                    }
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
