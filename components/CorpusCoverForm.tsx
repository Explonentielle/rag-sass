'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { CorpusTypeCover } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { COVER_GALLERY, galleryPhoto } from '@/lib/dashboard/corpusCover';
import { shrinkPhoto } from '@/lib/dashboard/shrinkPhoto';
import { describeFailedResponse } from '@/lib/userErrors';
import type { CorpusTypeId } from '@/types/database';

/** Photo de la carte du corpus : galerie fournie, image envoyée, ou teinte du type sans photo. */
export default function CorpusCoverForm({ chatbotId, type, initialPhoto }: { chatbotId: string; type: CorpusTypeId; initialPhoto: string | null }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(initialPhoto);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}/cover`, init);
      const text = await res.text().catch(() => '');
      if (!res.ok) {
        setError(describeFailedResponse(res.status, text));
        return;
      }
      setPhoto(JSON.parse(text).photo ?? null);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    const small = await shrinkPhoto(file).catch(() => null);
    if (!small) {
      setBusy(false);
      setError('Cette image ne peut pas être lue. Choisissez une photo JPEG, PNG ou WebP.');
      return;
    }
    const form = new FormData();
    form.set('file', small, 'photo.jpg');
    await send({ method: 'POST', body: form });
  }

  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-900">Photo du corpus</p>
      <p className="text-xs text-slate-500">En haut de sa carte, sur l’accueil et la page Corpus. Visible par votre équipe uniquement.</p>
      <div className="mt-4 flex flex-col gap-5 sm:flex-row">
        <div className="relative h-32 w-full flex-shrink-0 overflow-hidden rounded-xl sm:w-56">
          {photo ? (
            <Image src={photo} alt="Photo actuelle" fill sizes="(min-width: 640px) 14rem, 100vw" unoptimized={!photo.startsWith('/')} className="object-cover" />
          ) : (
            <CorpusTypeCover type={type} />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div role="group" aria-label="Photos proposées" className="flex flex-wrap gap-2">
            {COVER_GALLERY.map((p) => {
              const src = galleryPhoto(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  title={p.label}
                  aria-label={p.label}
                  aria-pressed={photo === src}
                  disabled={busy}
                  onClick={() => send({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gallery: p.id }) })}
                  className={`relative h-12 w-16 overflow-hidden rounded-lg ring-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60 ${
                    photo === src ? 'ring-2 ring-brand-600' : 'hover:ring-2 hover:ring-slate-300'
                  }`}
                >
                  <Image src={src} alt="" fill sizes="4rem" className="object-cover" />
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} className="hidden" tabIndex={-1} />
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? 'Enregistrement…' : 'Envoyer ma photo'}
            </Button>
            {photo && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => send({ method: 'DELETE' })}>
                Retirer
              </Button>
            )}
          </div>
          {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
        </div>
      </div>
    </Card>
  );
}
