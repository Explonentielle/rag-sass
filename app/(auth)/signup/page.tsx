'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card, Input, Label } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import { describeAuthError } from '@/lib/userErrors';
import { ORG_NAME_MAX_LENGTH, PENDING_ORG_NAME_KEY, signupFormError } from '@/lib/auth/signupForm';

export default function SignupPage() {
  const router = useRouter();
  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const formError = signupFormError({ orgName, password, confirmPassword });
    if (formError) {
      setError(formError);
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        // Gardé dans le compte : avec la confirmation d'email, il n'y a pas encore de session pour créer l'organisation (roadmap V2 P6.20).
        data: { [PENDING_ORG_NAME_KEY]: orgName.trim() },
      },
    });

    if (signUpError) {
      setLoading(false);
      setError(describeAuthError(signUpError));
      return;
    }

    // Session immédiate (confirmation d'email désactivée) : le tableau de bord crée l'organisation (lib/auth/pendingOrg.ts).
    if (data.session) {
      router.push('/dashboard');
      router.refresh();
      return;
    }

    setLoading(false);
    setPendingConfirmation(true);
  }

  if (pendingConfirmation) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex justify-center">
            <Logo />
          </div>
          <Card className="p-8 text-center">
            <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">Vérifiez votre boîte mail</h1>
            <p className="mt-2 text-sm text-slate-500">
              Un email de confirmation a été envoyé à <span className="font-medium">{email}</span>.
              Cliquez sur le lien pour activer votre compte, puis connectez-vous.
            </p>
          </Card>
        </div>
      </div>
    );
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
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900">Créer un compte</h1>

          {/* No org name asked here: a new Google account lands on CreateOrgForm from the dashboard. */}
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
              <Label htmlFor="signup-1">Nom de l'entreprise</Label>
              <Input
                id="signup-1"
                autoComplete="organization"
                type="text"
                required
                maxLength={ORG_NAME_MAX_LENGTH}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-2">Email</Label>
              <Input
                id="signup-2"
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-3">Mot de passe</Label>
              <Input
                id="signup-3"
                autoComplete="new-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-4">Confirmer le mot de passe</Label>
              <Input
                id="signup-4"
                autoComplete="new-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-danger-600">{error}</p>}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Création...' : 'Créer le compte'}
            </Button>
            <p className="text-center text-xs leading-5 text-slate-500">
              En créant un compte, vous acceptez les{' '}
              <Link href="/legal/cgu" target="_blank" className="font-medium text-brand-700 hover:text-brand-800">
                conditions d&apos;utilisation
              </Link>{' '}
              et la{' '}
              <Link href="/legal/confidentialite" target="_blank" className="font-medium text-brand-700 hover:text-brand-800">
                politique de confidentialité
              </Link>
              .
            </p>
          </form>
        </Card>

        <p className="mt-6 text-center text-sm text-slate-500">
          Déjà un compte ?{' '}
          <Link href="/login" className="font-medium text-brand-700 hover:text-brand-800">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}
