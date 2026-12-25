'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { parseWidgetColor } from '@/lib/chat/widgetAppearance';
import { usePreviewUpdate } from '@/components/WidgetPreview';

// Couleur principale du widget (migration 0073, roadmap V2 P6.22) : bouton, messages du visiteur, bouton d'envoi.
const PICKER_FALLBACK = '#0f172a';

export default function WidgetColorForm({
  chatbotId,
  initialColor,
  inheritedColor = null,
}: {
  chatbotId: string;
  initialColor: string | null;
  /** Couleur de l'organisation (Paramètres), reprise quand celle du corpus est vide. */
  inheritedColor?: string | null;
}) {
  const router = useRouter();
  const preview = usePreviewUpdate();
  const [color, setColor] = useState(initialColor ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function change(next: string) {
    setColor(next);
    setSaved(false);
    setError(null);
    const parsed = parseWidgetColor(next);
    if (parsed.ok) preview({ color: parsed.value });
  }

  async function save(value: string) {
    const parsed = parseWidgetColor(value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ widgetColor: parsed.value }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Erreur lors de la sauvegarde.');
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setSaving(false);
    }
  }

  const valid = parseWidgetColor(color);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="color"
          aria-label="Choisir la couleur"
          value={valid.ok && valid.value && valid.value.length === 7 ? valid.value : inheritedColor?.length === 7 ? inheritedColor : PICKER_FALLBACK}
          onChange={(e) => change(e.target.value)}
          className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
        />
        <input
          type="text"
          value={color}
          onChange={(e) => change(e.target.value)}
          placeholder="Ex. #0f766e"
          aria-label="Code de la couleur"
          maxLength={7}
          className="w-36 rounded-lg border border-slate-400 px-3 py-2 font-mono text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        {!color && <span className="text-sm text-slate-500">{inheritedColor ? 'Couleur de l’organisation' : 'Couleur par défaut'}</span>}
        {color && (
          <button
            type="button"
            onClick={() => {
              change('');
              void save('');
            }}
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            {inheritedColor ? 'Reprendre la couleur de l’organisation' : 'Revenir à la couleur par défaut'}
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Celle de votre marque, par exemple le code couleur de votre logo (#0f766e). Elle s’applique au bouton du widget, aux
        messages de vos visiteurs et au bouton d’envoi.
      </p>
      {error && <p className="text-sm text-danger-600">{error}</p>}
      <Button onClick={() => void save(color)} disabled={saving || saved} size="sm">
        {saving ? 'Sauvegarde...' : saved ? 'Sauvegardé' : 'Sauvegarder'}
      </Button>
    </div>
  );
}
