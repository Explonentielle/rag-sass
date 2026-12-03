'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import VoiceRecordingStatus from '@/components/VoiceRecordingStatus';
import {
  uploadDocumentFile,
  pollDocumentUntilDone,
  DOCUMENT_POLL_TIMEOUT_MS,
} from '@/lib/documents/clientDocumentUpload';

// Débit fixé explicitement (plutôt que le défaut du navigateur, variable) :
// assez pour de la voix, et prévisible pour tenir sous la limite de 24 Mo de
// lib/rag/extract.ts (MAX_AUDIO_BYTES) sur tout l'intervalle ci-dessous.
const AUDIO_BITS_PER_SECOND = 32_000;
const MAX_RECORDING_MS = 90 * 60 * 1000;

function extensionForMimeType(mimeType: string): string {
  if (mimeType.includes('webm')) return 'webm';
  if (mimeType.includes('mp4')) return 'mp4';
  return 'webm';
}

// Enregistre une réunion depuis le navigateur et l'envoie à la route
// d'upload générique comme n'importe quel document (docs/roadmap.md item
// 46) : transcrite (lib/ai/openai.ts transcribeAudio) puis indexée normalement
// — à côté de components/DocumentUploader.tsx et components/UrlUploader.tsx,
// une troisième façon de nourrir le RAG.
export default function AudioRecorder({ chatbotId, allowed }: { chatbotId: string; allowed: boolean }) {
  const router = useRouter();
  const [recording, setRecording] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }

  async function handleStart() {
    setError(null);

    let micStream: MediaStream;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Accès au micro refusé ou indisponible. Vérifiez les autorisations du navigateur.");
      return;
    }

    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : undefined;
    const recorder = new MediaRecorder(micStream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });

    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => handleStop(recorder.mimeType || mimeType || 'audio/webm');

    mediaRecorderRef.current = recorder;
    streamRef.current = micStream;
    startedAtRef.current = Date.now();
    recorder.start();
    setStream(micStream);
    setStartedAt(startedAtRef.current);
    setRecording(true);

    timerRef.current = setInterval(() => {
      if (Date.now() - startedAtRef.current >= MAX_RECORDING_MS) handleRequestStop();
    }, 1000);
  }

  function handleRequestStop() {
    mediaRecorderRef.current?.stop();
    stopStream();
    setRecording(false);
  }

  async function handleStop(mimeType: string) {
    const blob = new Blob(chunksRef.current, { type: mimeType });
    chunksRef.current = [];
    if (blob.size === 0) return;

    setUploading(true);
    const ext = extensionForMimeType(mimeType);
    const name = `Enregistrement ${new Date().toLocaleString('fr-FR').replace(/[/:]/g, '-')}.${ext}`;
    const file = new File([blob], name, { type: mimeType });

    const result = await uploadDocumentFile(chatbotId, file);
    setUploading(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
    pollDocumentUntilDone(result.documentId, Date.now() + DOCUMENT_POLL_TIMEOUT_MS, () => router.refresh());
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-2">
        {!allowed && <Badge tone="blue">Premium</Badge>}
        {recording ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-1.5 shadow-sm">
            <VoiceRecordingStatus stream={stream} startedAt={startedAt} label="Enregistrement en cours" />
            <Button variant="secondary" size="sm" onClick={handleRequestStop}>
              Arrêter et transcrire
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" onClick={handleStart} disabled={!allowed || uploading}>
            {uploading ? 'Envoi en cours...' : '+ Enregistrement vocal'}
          </Button>
        )}
      </div>
      {!allowed && (
        <p className="max-w-xs text-xs text-amber-600">
          Nécessite le plan PME ou Métier.
        </p>
      )}
      <p className="text-xs text-slate-400">90 min max, transcrite puis indexée automatiquement.</p>
      {error && <p className="max-w-xs text-sm text-red-600">{error}</p>}
    </div>
  );
}
