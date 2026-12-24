'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Badge, Input, Label } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { describeAuthError } from '@/lib/userErrors';

// Double authentification par application de codes (roadmap V2 P6.27), gérée par Supabase Auth.
export default function TwoFactorSettings({ initialEnabled }: { initialEnabled: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [setup, setSetup] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    const { mfa } = createClient().auth;
    // Une activation abandonnée laisse un appareil non vérifié, qui bloquerait la suivante.
    const { data: existing } = await mfa.listFactors();
    for (const f of existing?.all.filter((f) => (f.status as string) === 'unverified') ?? []) await mfa.unenroll({ factorId: f.id });
    const { data, error } = await mfa.enroll({ factorType: 'totp', issuer: 'Corpus.ai' });
    setBusy(false);
    if (error) return setError(describeAuthError(error));
    if (data.type !== 'totp') return;
    setSetup({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!setup) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: setup.factorId, code: code.trim() });
    setBusy(false);
    if (error) return setError(describeAuthError(error));
    setSetup(null);
    setCode('');
    setEnabled(true);
    router.refresh();
  }

  async function disable() {
    const ok = await confirm({
      title: 'Désactiver la double authentification ?',
      message: 'Votre mot de passe suffira de nouveau pour ouvrir votre compte.',
      confirmLabel: 'Désactiver',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    const { auth } = createClient();
    const { data, error: listError } = await auth.mfa.listFactors();
    let failure = listError;
    for (const f of data?.totp ?? []) failure = (await auth.mfa.unenroll({ factorId: f.id })).error ?? failure;
    if (!failure) await auth.refreshSession();
    setBusy(false);
    if (failure) return setError(describeAuthError(failure));
    setEnabled(false);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center text-sm font-medium text-slate-900">
          Double authentification
          <InfoTip label="Double authentification">
            À la connexion, en plus du mot de passe, vous saisissez un code affiché sur votre téléphone. Quelqu’un qui devine votre mot
            de passe ne peut pas entrer. Il faut une application de codes : Google Authenticator, Microsoft Authenticator, 1Password…
          </InfoTip>
        </p>
        <Badge tone={enabled ? 'green' : 'neutral'}>{enabled ? 'Activée' : 'Désactivée'}</Badge>
      </div>

      {setup ? (
        <form onSubmit={verify} className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          {/* Image SVG fournie par Supabase en adresse « data: », sans fichier à optimiser. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qrCode} alt="QR code à scanner avec votre application de codes" className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-2" />
          <div className="space-y-3 text-sm text-slate-600">
            <p>1. Dans votre application de codes, ajoutez un compte et scannez ce QR code.</p>
            <p>
              Impossible de scanner ? Saisissez cette clé : <code className="break-all font-mono text-xs text-slate-900">{setup.secret}</code>
            </p>
            <p>Gardez cette clé en lieu sûr : elle permet de retrouver vos codes si vous perdez votre téléphone.</p>
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="mfa-code">2. Le code à 6 chiffres affiché</Label>
              <Input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? 'Vérification…' : 'Activer'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setSetup(null);
                  setCode('');
                  setError(null);
                }}
              >
                Annuler
              </Button>
            </div>
          </div>
        </form>
      ) : enabled ? (
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={disable}>
          Désactiver
        </Button>
      ) : (
        <Button type="button" size="sm" disabled={busy} onClick={start}>
          {busy ? 'Préparation…' : 'Activer la double authentification'}
        </Button>
      )}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
