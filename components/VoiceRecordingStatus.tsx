'use client';

import { useEffect, useState } from 'react';

// Indicateur d'enregistrement commun aux micros (dictée d'actions, dictée du
// chat, enregistrement vocal d'un corpus) : des barres qui suivent le niveau
// réel du micro, un chrono, et une alerte quand aucun son n'arrive.
const BAR_COUNT = 5;
// Hauteurs discrètes (classes Tailwind littérales, pas de style en ligne) :
// au repos, un point ; à pleine voix, une barre.
const HEIGHTS = ['h-1', 'h-2', 'h-3', 'h-4', 'h-5', 'h-6'] as const;
// Bandes graves au centre : c'est là que la voix porte le plus.
const BAR_ORDER = [3, 1, 0, 2, 4];
const SILENCE_THRESHOLD = 0.06;
const SILENCE_HINT_MS = 2500;
const UPDATE_INTERVAL_MS = 70;

function useVoiceLevels(stream: MediaStream | null): { steps: number[]; silent: boolean } {
  const [steps, setSteps] = useState<number[]>(() => Array(BAR_COUNT).fill(0));
  const [silent, setSilent] = useState(false);

  useEffect(() => {
    setSteps(Array(BAR_COUNT).fill(0));
    setSilent(false);
    if (!stream) return;
    const AudioContextCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;

    let context: AudioContext;
    try {
      context = new AudioContextCtor();
    } catch {
      return;
    }
    // Analyse seule, jamais reliée aux haut-parleurs : rien n'est rejoué.
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.6;
    source.connect(analyser);

    const bins = new Uint8Array(analyser.frequencyBinCount);
    // Fréquences de la voix (~300 Hz à ~6 kHz), réparties entre les barres.
    const firstBin = 2;
    const binsPerBar = Math.max(1, Math.floor(Math.min(34, bins.length - firstBin) / BAR_COUNT));
    let lastUpdate = 0;
    let lastSoundAt = performance.now();
    let previous = '';
    let frame = requestAnimationFrame(tick);

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (now - lastUpdate < UPDATE_INTERVAL_MS) return;
      lastUpdate = now;

      analyser.getByteFrequencyData(bins);
      const levels = Array.from({ length: BAR_COUNT }, (_, bar) => {
        let sum = 0;
        for (let i = 0; i < binsPerBar; i++) sum += bins[firstBin + bar * binsPerBar + i] ?? 0;
        return Math.min(1, (sum / binsPerBar / 255) * 1.6);
      });
      if (Math.max(...levels) > SILENCE_THRESHOLD) lastSoundAt = now;

      const next = BAR_ORDER.map((band) => Math.round(levels[band] * (HEIGHTS.length - 1)));
      const key = next.join(',');
      if (key !== previous) {
        previous = key;
        setSteps(next);
      }
      setSilent(now - lastSoundAt > SILENCE_HINT_MS);
    }

    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      void context.close().catch(() => undefined);
    };
  }, [stream]);

  return { steps, silent };
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

export default function VoiceRecordingStatus({
  stream,
  startedAt,
  label = 'Je vous écoute',
}: {
  stream: MediaStream | null;
  startedAt: number;
  label?: string;
}) {
  const { steps, silent } = useVoiceLevels(stream);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex min-w-0 items-center gap-3 text-sm">
      <span className="relative flex h-2.5 w-2.5 flex-shrink-0" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger-400 opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-danger-500" />
      </span>
      <span className="flex h-6 flex-shrink-0 items-center gap-1" aria-hidden>
        {steps.map((step, i) => (
          <span
            key={i}
            className={`w-1 rounded-full motion-safe:transition-all motion-safe:duration-100 ${HEIGHTS[step]} ${
              silent ? 'bg-slate-300' : 'bg-brand-500'
            }`}
          />
        ))}
      </span>
      <span className="flex-shrink-0 font-mono text-xs tabular-nums text-slate-500">{formatElapsed(now - startedAt)}</span>
      <span role="status" className={`truncate text-xs ${silent ? 'font-medium text-brass-700' : 'text-slate-500'}`}>
        {silent ? 'Aucun son capté : vérifiez votre micro' : label}
      </span>
    </div>
  );
}
