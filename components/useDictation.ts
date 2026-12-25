'use client';

import { useEffect, useRef, useState } from 'react';
import { describeFailedResponse } from '@/lib/userErrors';

// Dictée courte : enregistre au micro, puis renvoie le texte transcrit.
// Un clic démarre, un second clic arrête et lance la transcription.
const MAX_DICTATION_MS = 3 * 60 * 1000;

export function useDictation(onText: (text: string) => void, { url = '/api/transcribe', maxMs = MAX_DICTATION_MS } = {}) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [startedAt, setStartedAt] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    },
    []
  );

  async function transcribe(blob: Blob) {
    setTranscribing(true);
    try {
      const form = new FormData();
      form.set('file', blob, 'dictation.webm');
      const res = await fetch(url, { method: 'POST', body: form });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = await res.json();
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (text) onTextRef.current(text);
      else setError("Je n'ai rien entendu. Réessayez en parlant plus près du micro.");
    } catch {
      setError('La transcription a échoué. Vérifiez votre connexion et réessayez.');
    } finally {
      setTranscribing(false);
    }
  }

  async function toggle() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    setError(null);

    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError("Votre navigateur ne permet pas la dictée. Écrivez votre texte à la place.");
      return;
    }

    let micStream: MediaStream;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Accès au micro refusé. Autorisez le micro dans votre navigateur pour dicter.');
      return;
    }

    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : undefined;
    const recorder = new MediaRecorder(micStream, mimeType ? { mimeType } : undefined);
    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      micStream.getTracks().forEach((track) => track.stop());
      setStream(null);
      setRecording(false);
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || 'audio/webm' });
      chunksRef.current = [];
      if (blob.size > 0) void transcribe(blob);
    };

    recorderRef.current = recorder;
    recorder.start();
    setStream(micStream);
    setStartedAt(Date.now());
    setRecording(true);
    timeoutRef.current = setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), maxMs);
  }

  return { recording, transcribing, stream, startedAt, error, toggle, clearError: () => setError(null) };
}
