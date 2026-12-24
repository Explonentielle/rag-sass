'use client';

import { useState } from 'react';
import { formatHintRules, parseHintRules, type HintRule } from '@/lib/catalog/hintRules';

const EMPTY: HintRule = { said: '', meaning: '' };

// Une ligne par expression de client, au lieu d'une syntaxe à écrire (roadmap V2 P6.26).
export default function HintRulesEditor({
  value,
  example,
  maxChars,
  inputClass,
  onChange,
}: {
  value: string;
  example: string;
  maxChars: number;
  inputClass: string;
  onChange: (next: string) => void;
}) {
  const [rules, setRules] = useState<HintRule[]>(() => {
    const parsed = parseHintRules(value);
    return parsed.length > 0 ? parsed : [EMPTY];
  });
  const [full, setFull] = useState(false);
  const sample = parseHintRules(example)[0] ?? EMPTY;

  function apply(next: HintRule[]) {
    const text = formatHintRules(next);
    if (text.length > maxChars && text.length > value.length) {
      setFull(true);
      return;
    }
    setFull(false);
    setRules(next.length > 0 ? next : [EMPTY]);
    onChange(text);
  }

  const edit = (index: number, patch: Partial<HintRule>) => apply(rules.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  return (
    <div className="mt-1 space-y-2">
      {rules.map((rule, index) => (
        <div key={index} className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
          <input
            className={inputClass}
            value={rule.said}
            placeholder={index === 0 ? `Ex. : ${sample.said}` : ''}
            aria-label={`Règle ${index + 1} : le client dit`}
            onChange={(e) => edit(index, { said: e.target.value })}
          />
          <span className="flex-shrink-0 text-slate-500">veut dire</span>
          <input
            className={inputClass}
            value={rule.meaning}
            placeholder={index === 0 ? `Ex. : ${sample.meaning}` : ''}
            aria-label={`Règle ${index + 1} : l’assistant comprend`}
            onChange={(e) => edit(index, { meaning: e.target.value })}
          />
          <button
            type="button"
            className="min-h-9 self-end px-2 text-slate-500 hover:text-danger-600 sm:self-auto"
            aria-label={`Retirer la règle ${index + 1}`}
            onClick={() => apply(rules.filter((_, i) => i !== index))}
          >
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="font-medium text-brand-700 hover:text-brand-800" onClick={() => setRules([...rules, EMPTY])}>
        + Ajouter une expression
      </button>
      {full && <p className="text-danger-600">La place est limitée pour ce critère : raccourcissez ou retirez une expression.</p>}
    </div>
  );
}
