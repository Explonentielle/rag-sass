'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { ImportJobStatus } from '@/types/database';

// Import d'un catalogue (docs/roadmap.md item 105) : le fichier part directement
// dans Storage (adresse signée), puis le travailleur du VPS crée une fiche par
// produit, en indexation standard. Ce composant n'affiche que l'avancement.

const POLL_MS = 3000;
const ACTIVE: ImportJobStatus[] = ['awaiting_upload', 'queued', 'running'];

interface JobView {
  id: string;
  status: ImportJobStatus;
  summary: string;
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
      let finished = false;
      setJobs((prev) =>
        prev.map((job) => {
          const next = updates.find((u) => u?.job?.id === job.id);
          if (!next) return job;
          if (ACTIVE.includes(job.status) && !ACTIVE.includes(next.job.status)) finished = true;
          return { id: job.id, status: next.job.status, summary: next.summary };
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

  async function handleCancel(id: string) {
    const res = await fetch(`/api/imports/${id}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status: 'cancelled', summary: `${j.summary} Annulation demandée.` } : j)));
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {busy ? 'Envoi...' : 'Importer un catalogue'}
        </button>
        <span className="text-xs text-slate-500">
          CSV, JSON ou Excel, une ligne par produit : une fiche par produit, indexation standard, réimport sans doublon.
        </span>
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
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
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
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
