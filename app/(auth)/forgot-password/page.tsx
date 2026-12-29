'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card, Input, Label } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';

// Mot de passe oublié : Supabase envoie un lien (modèle « Reset Password »,
// docs/deployment.md) qui ramène sur /auth/callback, puis /set-password?mode=reset.
// Le message est le même que l'adresse ait un compte ou non : rien à apprendre
// sur les comptes existants depuis cette page.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
    });
    setLoading(false);
    if (error?.status === 429) {
      setError('Trop de demandes en peu de temps : réessayez dans quelques minutes.');
      return;
    }
    setSent(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <Logo />
          </Link>
        </div>

        <Card className="p-8">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">Mot de passe oublié</h1>
          {sent ? (
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <p>
                Si un compte existe pour <span className="font-medium text-slate-900">{email.trim()}</span>, un email vient de
                partir avec un lien pour choisir un nouveau mot de passe.
              </p>
              <p>Pensez à regarder dans les indésirables. Le lien n’est valable qu’une heure et une seule fois.</p>
              <button type="button" onClick={() => setSent(false)} className="font-medium text-brand-700 hover:text-brand-800">
                Renvoyer l’email
              </button>
            </div>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-500">Indiquez l’email de votre compte : nous vous envoyons un lien pour en choisir un nouveau.</p>
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email">Email</Label>
                  <Input
                    id="forgot-email"
                    autoComplete="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                {error && <p className="text-sm text-danger-600">{error}</p>}
                <Button type="submit" disabled={loading} className="w-full">
                  {loading ? 'Envoi…' : 'Recevoir le lien'}
                </Button>
              </form>
            </>
          )}
        </Card>

        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/login" className="font-medium text-brand-700 hover:text-brand-800">
            Retour à la connexion
          </Link>
        </p>
      </div>
    </div>
  );
}
