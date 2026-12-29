'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Label } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import { describeAuthError } from '@/lib/userErrors';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Set by app/auth/callback when the Google return or the email link fails. Read here, not via useSearchParams (needs a Suspense boundary).
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error');
    if (code === 'callback') setError("La connexion n'a pas abouti. Réessayez.");
    if (code === 'reset') setError('Ce lien de réinitialisation a expiré ou a déjà servi : demandez-en un nouveau avec « Mot de passe oublié ? ».');
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);
    if (error) {
      setError(describeAuthError(error));
      return;
    }

    router.push('/dashboard');
    router.refresh();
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
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">Connexion</h1>
          <p className="mt-1 text-sm text-slate-500">Accédez à votre espace Corpus.ai.</p>

          <div className="mt-6">
            <GoogleSignInButton onError={setError} />
          </div>
          <div className="mt-6 flex items-center gap-3 text-xs text-slate-500">
            <span className="h-px flex-1 bg-slate-200" />
            ou
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-1">Email</Label>
              <Input
                id="login-1"
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="login-2">Mot de passe</Label>
                <Link href="/forgot-password" className="text-xs font-medium text-brand-700 hover:text-brand-800">
                  Mot de passe oublié ?
                </Link>
              </div>
              <Input
                id="login-2"
                autoComplete="current-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-danger-600">{error}</p>}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>
        </Card>

        <p className="mt-6 text-center text-sm text-slate-500">
          Pas encore de compte ?{' '}
          <Link href="/signup" className="font-medium text-brand-700 hover:text-brand-800">
            Créer un compte
          </Link>
        </p>
      </div>
    </div>
  );
}
