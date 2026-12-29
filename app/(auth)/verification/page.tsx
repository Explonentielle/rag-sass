'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card, Input, Label } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import { describeAuthError } from '@/lib/userErrors';
import { safeNextPath } from '@/lib/auth/secondFactor';

// Second temps de la connexion (roadmap V2 P6.27) : proxy.ts y envoie tout compte dont le code n'a pas encore été saisi.
export default function VerificationPage() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Chargement complet, pas router.push : les pages gardées en mémoire l'ont été avant le code.
  const leave = (path: string) => window.location.assign(path);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { mfa } = createClient().auth;
    const { data, error: listError } = await mfa.listFactors();
    const factor = data?.totp[0];
    if (listError || !factor) {
      setLoading(false);
      setError(listError ? describeAuthError(listError) : 'Votre session a expiré. Reconnectez-vous puis recommencez.');
      return;
    }
    const { error } = await mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (error) {
      setLoading(false);
      setCode('');
      setError(describeAuthError(error));
      return;
    }
    leave(safeNextPath(new URLSearchParams(window.location.search).get('next')));
  }

  async function signOut() {
    await createClient().auth.signOut({ scope: 'local' });
    leave('/login');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <Card className="p-8">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">Votre code</h1>
          <p className="mt-1 text-sm text-slate-500">Ouvrez votre application de codes et saisissez les 6 chiffres affichés pour Corpus.ai.</p>
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="verification-code">Code à 6 chiffres</Label>
              <Input
                id="verification-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            {error && <p className="text-sm text-danger-600">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Vérification…' : 'Continuer'}
            </Button>
          </form>
          <p className="mt-4 text-xs text-slate-500">
            Téléphone perdu ? Ajoutez de nouveau le compte avec la clé notée à l’activation, ou écrivez au support.
          </p>
        </Card>
        <button type="button" onClick={signOut} className="mt-6 w-full text-center text-sm font-medium text-brand-700 hover:text-brand-800">
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
