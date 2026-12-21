'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_WIDGET_TEASER, WIDGET_TEASER_MAX_CHARS } from '@/lib/chat/widgetTeaser';

// Bulle d'invitation à côté du bouton du widget (migration 0064) : activée par défaut, texte personnalisable.
export default function WidgetTeaserForm({
  chatbotId,
  initialEnabled,
  initialText,
}: {
  chatbotId: string;
  initialEnabled: boolean;
  initialText: string | null;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [text, setText] = useState(initialText ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(patch: { widgetTeaserEnabled?: boolean; widgetTeaserText?: string | null }) {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Erreur lors de la mise à jour.');
        return false;
      }
      setSaved(true);
      router.refresh();
      return true;
    } catch {
      setError('Erreur réseau. Réessayez.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(checked: boolean) {
    if (await save({ widgetTeaserEnabled: checked })) setEnabled(checked);
  }

  const preview = text.trim() || DEFAULT_WIDGET_TEASER;

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <input
          type="checkbox"
          checked={enabled}
          disabled={saving}
          onChange={(e) => handleToggle(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
        />
        <span className="flex-1">
          <span className="block text-sm font-medium text-slate-900">Afficher une bulle d’invitation à côté du bouton</span>
          <span className="block text-xs text-slate-500">
            Un peu plus d’une seconde après l’apparition du bouton sur votre site. Elle ne revient pas s’il a déjà ouvert le chat, ni
            pendant 7 jours s’il l’a fermée.
          </span>
        </span>
      </label>

      {enabled && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ widgetTeaserText: text.trim() || null });
          }}
          className="space-y-3"
        >
          <div>
            <label htmlFor="widget-teaser-text" className="block text-sm font-medium text-slate-900">
              Texte de la bulle
            </label>
            <input
              id="widget-teaser-text"
              type="text"
              value={text}
              maxLength={WIDGET_TEASER_MAX_CHARS}
              placeholder={DEFAULT_WIDGET_TEASER}
              onChange={(e) => {
                setText(e.target.value);
                setSaved(false);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <p className="mt-1 text-xs text-slate-500">Laissez vide pour le texte par défaut. {WIDGET_TEASER_MAX_CHARS} caractères au plus.</p>
          </div>
          <div className="flex items-end justify-end gap-2 rounded-xl bg-slate-100 p-4" aria-label="Aperçu">
            <span className="max-w-[16.5rem] rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-snug text-slate-800 shadow-float">
              {preview}
            </span>
            <span aria-hidden className="h-11 w-11 flex-shrink-0 rounded-full bg-slate-900" />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer le texte'}
            </button>
            {saved && <span className="text-sm text-success-600">Enregistré.</span>}
          </div>
        </form>
      )}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
