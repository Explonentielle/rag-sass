'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';
import Toggle from '@/components/Toggle';
import type { CalendarBooking, CalendarProvider } from '@/types/database';

const PROVIDER_LABELS: Record<CalendarProvider, string> = { google: 'Google Agenda', microsoft: 'Agenda Outlook' };
const DURATIONS = [15, 30, 45, 60, 90];

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-60';

// Agenda d'un corpus (docs/roadmap.md items 80 et 83). Chatbot de site :
// lequel consulter, durée des rendez-vous, demande transmise ou réservation
// directe, propositions de créneaux (palier PME). Assistant privé : lequel
// consulter ; la création d'événements dépend des droits du compte.
export default function CalendarSettings({
  chatbotId,
  mode,
  available,
  writable,
  initialProvider,
  initialBooking,
  initialDuration,
  initialSuggest,
  suggestAllowed,
  notificationEmailSet,
}: {
  chatbotId: string;
  mode: 'site' | 'private';
  /** Agendas connectés dans l'organisation, avec le droit de consulter les disponibilités. */
  available: CalendarProvider[];
  /** Parmi eux, ceux qui autorisent la création de rendez-vous. */
  writable: CalendarProvider[];
  initialProvider: CalendarProvider | null;
  initialBooking: CalendarBooking;
  initialDuration: number;
  initialSuggest: boolean;
  suggestAllowed: boolean;
  notificationEmailSet: boolean;
}) {
  const router = useRouter();
  const [provider, setProvider] = useState<CalendarProvider | ''>(initialProvider ?? '');
  const [booking, setBooking] = useState<CalendarBooking>(initialBooking);
  const [duration, setDuration] = useState(initialDuration);
  const [suggest, setSuggest] = useState(initialSuggest);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canWrite = !!provider && writable.includes(provider);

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
        Aucun agenda connecté avec le droit « Consulter les disponibilités ».{' '}
        <Link href="/dashboard/connecteurs" className="font-medium text-brand-700 hover:text-brand-800">
          Connecter Google Agenda ou Outlook →
        </Link>
      </p>
    );
  }

  const writeHint = (
    <>
      Autorisez « Créer des rendez-vous » pour ce compte, page{' '}
      <Link href="/dashboard/connecteurs" className="font-medium text-brand-700 hover:text-brand-800">
        Connecteurs
      </Link>
      .
    </>
  );

  const providerSelect = (
    <div className="space-y-1">
      <label htmlFor={`calendar-${chatbotId}`} className="text-xs font-medium text-slate-600">
        Agenda utilisé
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
  );

  if (mode === 'private') {
    return (
      <div className="space-y-4 border-t border-slate-100 pt-4">
        <div className="sm:max-w-xs">{providerSelect}</div>
        <p className="text-xs text-slate-500">
          {!provider
            ? 'Choisissez un agenda pour que l’assistant puisse le consulter.'
            : canWrite
              ? 'L’assistant consulte vos disponibilités et crée des rendez-vous quand vous le lui demandez, après votre confirmation. Les invités reçoivent l’invitation de votre agenda.'
              : <>L’assistant consulte vos disponibilités, sans rien créer. {writeHint}</>}
        </p>
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {providerSelect}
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
        <div className="space-y-1">
          <label htmlFor={`booking-${chatbotId}`} className="text-xs font-medium text-slate-600">
            Quand un visiteur choisit un créneau
          </label>
          <select
            id={`booking-${chatbotId}`}
            value={booking}
            disabled={saving || !provider}
            onChange={async (e) => {
              const next: CalendarBooking = e.target.value === 'book' ? 'book' : 'request';
              if (await patch({ calendarBooking: next })) setBooking(next);
            }}
            className={fieldClass}
          >
            <option value="request">Me transmettre la demande</option>
            <option value="book" disabled={!canWrite}>
              Réserver dans mon agenda
            </option>
          </select>
        </div>
      </div>

      <Toggle
        id={`calendar-suggest-${chatbotId}`}
        label="Le chatbot propose des créneaux libres"
        description={
          suggestAllowed
            ? 'Sinon, il vérifie seulement le créneau demandé par le visiteur.'
            : 'Disponible à partir du palier PME. Sans cette option, le chatbot vérifie le créneau demandé par le visiteur.'
        }
        checked={suggest}
        disabled={saving || !suggestAllowed || !provider}
        onChange={async (next) => {
          if (await patch({ calendarSuggestSlots: next })) setSuggest(next);
        }}
      />

      <p className="text-xs text-slate-500">
        {booking === 'book' && canWrite
          ? 'Le rendez-vous est créé dans votre agenda et le visiteur reçoit une invitation s’il a donné son email. Vous êtes prévenu par email'
          : 'Le chatbot ne réserve pas : chaque demande vous est transmise par email'}
        {notificationEmailSet ? '' : ' (renseignez l’adresse de notification dans l’onglet Leads et intégrations)'} et ajoutée à
        vos actions. Horaires proposés : en semaine, de 9h à 18h.
      </p>
      {booking === 'book' && !canWrite && provider && <p className="text-xs text-brass-700">{writeHint}</p>}
      {!canWrite && booking === 'request' && provider && (
        <p className="text-xs text-slate-500">Pour la réservation directe : {writeHint}</p>
      )}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
