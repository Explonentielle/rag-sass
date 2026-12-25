'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import { MAX_BOT_NAME_CHARS, MAX_LOGO_BYTES, parseWidgetColor } from '@/lib/chat/widgetAppearance';

// Identité de marque de l'organisation (roadmap V2 P6.22) : reprise par les corpus qui n'ont pas la leur.
const PICKER_FALLBACK = '#0f172a';
const NETWORK_ERROR = 'Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.';

export default function OrgBrandForm({
  orgId,
  initialName,
  initialColor,
  initialLogoUrl,
}: {
  orgId: string;
  initialName: string | null;
  initialColor: string | null;
  initialLogoUrl: string | null;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName ?? '');
  const [color, setColor] = useState(initialColor ?? '');
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [busy, setBusy] = useState<'save' | 'logo' | null>(null);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const parsedColor = parseWidgetColor(color);

  async function send(kind: 'save' | 'logo', init: RequestInit): Promise<{ logoUrl?: string } | null> {
    setBusy(kind);
    setError(null);
    const res = await fetch(`/api/organizations/${orgId}/brand`, init).catch(() => null);
    const body = await res?.json().catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setError(res ? body?.error || 'Erreur lors de l’enregistrement.' : NETWORK_ERROR);
      return null;
    }
    router.refresh();
    return body ?? {};
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsedColor.ok) {
      setError(parsedColor.error);
      return;
    }
    const done = await send('save', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color: parsedColor.value }),
    });
    if (done) setSaved(true);
  }

  async function handleLogoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      setError(`Le logo dépasse ${MAX_LOGO_BYTES / 1024} Ko.`);
      return;
    }
    const form = new FormData();
    form.set('file', file);
    const done = await send('logo', { method: 'POST', body: form });
    if (done?.logoUrl) setLogoUrl(done.logoUrl);
  }

  async function handleLogoRemove() {
    if (await send('logo', { method: 'DELETE' })) setLogoUrl(null);
  }

  function change(set: (value: string) => void, value: string) {
    set(value);
    setSaved(false);
    setError(null);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-1.5">
        <Label>Logo</Label>
        <div className="flex flex-wrap items-center gap-3">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Logo de l’organisation" className="h-12 w-12 rounded-full border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs text-slate-500">
              Aucun
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleLogoSelected}
            className="hidden"
            tabIndex={-1}
          />
          <Button type="button" variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()} disabled={busy !== null}>
            {busy === 'logo' ? 'Envoi…' : logoUrl ? 'Changer le logo' : 'Ajouter un logo'}
          </Button>
          {logoUrl && (
            <Button type="button" variant="secondary" size="sm" onClick={handleLogoRemove} disabled={busy !== null}>
              Retirer
            </Button>
          )}
        </div>
        <p className="text-xs text-slate-500">PNG, JPEG ou WebP, {MAX_LOGO_BYTES / 1024} Ko maximum. Affiché en rond, enregistré tout de suite.</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="brand-name">Nom de l’assistant</Label>
        <Input
          id="brand-name"
          value={name}
          onChange={(e) => change(setName, e.target.value)}
          maxLength={MAX_BOT_NAME_CHARS}
          placeholder="Ex. Léa, votre conseillère"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="brand-color">Couleur</Label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="color"
            aria-label="Choisir la couleur"
            value={parsedColor.ok && parsedColor.value?.length === 7 ? parsedColor.value : PICKER_FALLBACK}
            onChange={(e) => change(setColor, e.target.value)}
            className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
          />
          <Input
            id="brand-color"
            value={color}
            onChange={(e) => change(setColor, e.target.value)}
            placeholder="Ex. #0f766e"
            maxLength={7}
            className="w-36 font-mono"
          />
          {color ? (
            <button type="button" onClick={() => change(setColor, '')} className="text-sm font-medium text-slate-600 hover:text-slate-900">
              Effacer
            </button>
          ) : (
            <span className="text-sm text-slate-500">Couleur par défaut</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
        <Button type="submit" size="sm" disabled={busy !== null || saved}>
          {busy === 'save' ? 'Enregistrement…' : saved ? 'Enregistré' : 'Enregistrer'}
        </Button>
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </div>
    </form>
  );
}
