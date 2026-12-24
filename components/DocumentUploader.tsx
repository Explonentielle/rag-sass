'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { waitForDocuments } from '@/lib/documents/statusPolling';

const POLL_TIMEOUT_MS = 5 * 60 * 1000; // matches the upload route's maxDuration

interface UploadError {
  filename: string;
  message: string;
}

// Formats proposés par le sélecteur ; l'audio (export de réunion) a sa propre entrée, réservée aux paliers avec transcription.
const KINDS = {
  documents: { accept: '.pdf,.docx,.txt,.md,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.webp', label: '+ Ajouter des documents' },
  audio: { accept: '.mp3,.m4a,.wav,.webm,.mp4,.mpga,.mpeg', label: '+ Importer un fichier audio' },
};

export default function DocumentUploader({
  chatbotId,
  align = 'end',
  kind = 'documents',
}: {
  chatbotId: string;
  align?: 'start' | 'end';
  kind?: keyof typeof KINDS;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  // Number of files whose initial upload request is still in flight — not
  // how many are still being indexed in the background (that progress
  // shows up as each row's status badge in the document table below,
  // refreshed by pollUntilDone). Used only to disable the picker and show
  // a count while a batch is being sent.
  const [pendingCount, setPendingCount] = useState(0);
  const [errors, setErrors] = useState<UploadError[]>([]);

  async function uploadOne(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append('chatbotId', chatbotId);
    formData.append('file', file);

    const res = await fetch('/api/documents/upload', { method: 'POST', body: formData }).catch(
      () => null
    );

    if (!res || !res.ok) {
      const body = await res?.json().catch(() => ({}));
      setErrors((prev) => [
        ...prev,
        { filename: file.name, message: body?.error || "Échec de l'upload." },
      ]);
      return null;
    }

    const body = await res.json();
    return body.document?.id ?? null;
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (inputRef.current) inputRef.current.value = '';
    if (files.length === 0) return;

    setErrors([]);
    setPendingCount(files.length);

    // Each file is independent (ingestion is already asynchronous
    // server-side, see app/api/documents/upload/route.ts) — send them all
    // at once instead of waiting for one to finish before starting the
    // next (docs/roadmap.md item 40). Per-file progress is visible in the
    // document table below as each one's status updates.
    const results = await Promise.allSettled(
      files.map((file) => uploadOne(file).finally(() => setPendingCount((n) => n - 1)))
    );
    // Une seule actualisation après l'envoi, puis une à chaque document lu : un suivi groupé pour tout le lot
    // (mesure du 2026-12-24, lib/documents/statusPolling.ts) au lieu d'une requête par fichier toutes les 2 s.
    router.refresh();
    const ids = results.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
    if (ids.length === 0) return;
    await waitForDocuments(ids, Date.now() + POLL_TIMEOUT_MS, { onProgress: () => router.refresh() });
    router.refresh();
  }

  const uploading = pendingCount > 0;

  return (
    <div className={`flex flex-col gap-1 ${align === 'start' ? 'items-start' : 'items-end'}`}>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
      >
        {uploading ? `Envoi en cours (${pendingCount})...` : KINDS[kind].label}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={KINDS[kind].accept}
        multiple
        onChange={handleFileChange}
        disabled={uploading}
        className="hidden"
      />
      <p className="text-xs text-slate-500">{KINDS[kind].accept.split(',').join(', ')}</p>
      {errors.map((e, i) => (
        <p key={`${e.filename}-${i}`} className="text-sm text-danger-600">
          {e.filename} : {e.message}
        </p>
      ))}
    </div>
  );
}
