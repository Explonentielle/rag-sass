'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';
import type { CalendarProvider } from '@/types/database';

const PROVIDER_LABELS: Record<CalendarProvider, string> = { google: 'Google Agenda', microsoft: 'Agenda Outlook' };
const DURATIONS = [15, 30, 45, 60, 90];

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-60';

// Agenda d'un chatbot de site : lequel consulter, durée des rendez-vous, et
// propositions de créneaux par le chatbot (palier PME).
export default function CalendarSettings({
  chatbotId,
  available,
  initialProvider,
  initialDuration,
  initialSuggest,
  suggestAllowed,
  notificationEmailSet,
}: {
  chatbotId: string;
  /** Agendas connectés dans l'organisation. */
  available: CalendarProvider[];
  initialProvider: CalendarProvider | null;
  initialDuration: number;
  initialSuggest: boolean;
  suggestAllowed: boolean;
  notificationEmailSet: boolean;
}) {
  const router = useRouter();
  const [provider, setProvider] = useState<CalendarProvider | ''>(initialProvider ?? '');
  const [duration, setDuration] = useState(initialDuration);
  const [suggest, setSuggest] = useState(initialSuggest);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patch(payload: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError('Impossible de contacter le serveur.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  if (available.length === 0) {
    return (
      <p className="border-t border-slate-100 pt-4 text-sm text-slate-600">
        Aucun agenda connecté.{' '}
        <Link href="/dashboard/connecteurs" className="font-medium text-brand-700 hover:text-brand-800">
          Connecter Google Agenda ou Outlook →
        </Link>
      </p>
    );
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`calendar-${chatbotId}`} className="text-xs font-medium text-slate-600">
            Agenda consulté
          </label>
          <select
            id={`calendar-${chatbotId}`}
            value={provider}
            disabled={saving}
            onChange={async (e) => {
              const next = e.target.value as CalendarProvider | '';
              if (await patch({ calendarProvider: next || null })) setProvider(next);
            }}
            className={fieldClass}
          >
            <option value="">Désactivé</option>
            {available.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={`duration-${chatbotId}`} className="text-xs font-medium text-slate-600">
            Durée d&apos;un rendez-vous
          </label>
          <select
            id={`duration-${chatbotId}`}
            value={duration}
            disabled={saving}
            onChange={async (e) => {
              const next = Number(e.target.value);
              if (await patch({ meetingDurationMinutes: next })) setDuration(next);
            }}
            className={fieldClass}
          >
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} minutes
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className={`flex items-start gap-3 ${suggestAllowed ? '' : 'opacity-60'}`}>
        <input
          type="checkbox"
          checked={suggest}
          disabled={saving || !suggestAllowed || !provider}
          onChange={async (e) => {
            if (await patch({ calendarSuggestSlots: e.target.checked })) setSuggest(e.target.checked);
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
        />
        <span>
          <span className="block text-sm font-medium text-slate-900">Le chatbot propose des créneaux libres</span>
          <span className="block text-xs text-slate-500">
            {suggestAllowed
              ? 'Sinon, il vérifie seulement le créneau demandé par le visiteur.'
              : 'Disponible à partir du palier PME. Sans cette option, le chatbot vérifie le créneau demandé par le visiteur.'}
          </span>
        </span>
      </label>

      <p className="text-xs text-slate-500">
        Le chatbot ne réserve jamais : chaque demande vous est transmise par email
        {notificationEmailSet ? '' : ' (renseignez l’adresse de notification dans l’onglet Comportement)'} et ajoutée à
        vos tâches. Horaires proposés : en semaine, de 9h à 18h.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
