'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import CatalogFieldsEditor from '@/components/CatalogFieldsEditor';
import type { CatalogField, ImportJobStatus } from '@/types/database';

// Import d'un catalogue (docs/roadmap.md item 105) : le fichier part directement
// dans Storage (adresse signée), puis le travailleur du VPS crée une fiche par
// produit, en indexation standard. Ce composant affiche l'avancement, et les
// champs proposés à confirmer pour un corpus sans champs (roadmap V2 P3.1 bis).

const POLL_MS = 3000;
const ACTIVE: ImportJobStatus[] = ['awaiting_upload', 'queued', 'running'];

interface JobView {
  id: string;
  status: ImportJobStatus;
  summary: string;
  detectedFields?: CatalogField[] | null;
}

export default function CatalogImport({ chatbotId, initialJobs }: { chatbotId: string; initialJobs: JobView[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [jobs, setJobs] = useState<JobView[]>(initialJobs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
            ? { id: job.id, status: next.job.status, summary: next.summary, detectedFields: next.job.detected_fields ?? null }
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
        body: JSON.stringify({ chatbotId, filename: file.name }),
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

  async function handleCancel(id: string) {
    const res = await fetch(`/api/imports/${id}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status: 'cancelled', summary: `${j.summary} Annulation demandée.` } : j)));
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? 'Envoi en cours...' : '+ Importer un catalogue produits'}
      </Button>
      <p className="max-w-xl text-xs text-slate-400">
        Un tableau .csv, .xlsx ou .json avec un produit par ligne : chaque produit devient un document. Réimporter le
        fichier à jour ne met à jour que les produits modifiés, sans doublon.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.json,.jsonl,.ndjson,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      {jobs.length > 0 && (
        <ul className="space-y-1 text-xs text-slate-600">
          {jobs.map((job) => (
            <li key={job.id} className="flex flex-wrap items-center gap-2">
              <span className={job.status === 'error' ? 'text-red-600' : ''}>{job.summary}</span>
              {ACTIVE.includes(job.status) && (
                <button type="button" onClick={() => handleCancel(job.id)} className="font-medium text-slate-500 hover:text-slate-700">
                  Annuler
                </button>
              )}
              {job.status === 'awaiting_confirmation' && (
                <div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-2 text-sm text-slate-700">
                    Champs proposés d’après les colonnes du fichier : ce sont les caractéristiques sur lesquelles le corpus pourra
                    filtrer et trier. Corrigez-les si besoin, puis lancez l’import.
                  </p>
                  <CatalogFieldsEditor
                    initialFields={job.detectedFields ?? []}
                    submitLabel="Confirmer et importer"
                    onSubmit={(fields) => handleConfirm(job.id, fields)}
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
