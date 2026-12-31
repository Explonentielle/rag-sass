import { formatSeconds, timingSteps, timingTotals, type AnswerTimings } from '@/lib/chat/answerTimings';

/** Durée de chaque étape sous une réponse de l'onglet Tester ; la plus longue ressort. */
export default function AnswerTimingsPanel({ timings }: { timings: AnswerTimings }) {
  const steps = timingSteps(timings);
  const { firstWord, total } = timingTotals(timings);
  const longest = Math.max(...steps.map((s) => s.ms));
  return (
    <details open className="mt-2 border-t border-slate-300/60 pt-1.5 text-xs text-slate-600">
      <summary className="cursor-pointer select-none font-medium text-slate-700 hover:text-slate-900">
        Premier mot en {formatSeconds(firstWord)}, réponse complète en {formatSeconds(total)}
      </summary>
      <ul className="mt-1.5 space-y-1">
        {steps.map((s) => (
          <li key={s.label} className={`flex items-baseline justify-between gap-4 ${s.ms === longest ? 'font-semibold text-slate-900' : ''}`}>
            <span className="min-w-0">
              {s.label}
              {s.ai && <span className="ml-1.5 rounded bg-brand-50 px-1 font-medium text-brand-700">IA</span>}
              <span className="ml-1.5 font-normal text-slate-500">{s.detail}</span>
            </span>
            <span className="flex-shrink-0 tabular-nums">{s.skipped ? 'sautée' : formatSeconds(s.ms)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
