'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Card, Input } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import { PENDING_ORG_NAME_KEY } from '@/lib/auth/signupForm';

// initialName / initialError : repli quand la création automatique du nom saisi à l'inscription a échoué (roadmap V2 P6.20).
export default function CreateOrgForm({ initialName = '', initialError = null }: { initialName?: string; initialError?: string | null }) {
  const router = useRouter();
  const [orgName, setOrgName] = useState(initialName);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.rpc('create_organization', { org_name: orgName });

    if (error) {
      setLoading(false);
      setError(error.message);
      return;
    }

    // Le nom gardé à l'inscription a servi : sans ce nettoyage, il recréerait une organisation plus tard sans rien demander.
    if (initialName) await supabase.auth.updateUser({ data: { [PENDING_ORG_NAME_KEY]: null } });
    setLoading(false);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-sm py-12">
      <div className="mb-6 flex justify-center">
        <Logo />
      </div>
      <Card className="p-8">
        <h1 className="text-lg font-semibold text-slate-900">Bienvenue</h1>
        <p className="mt-1 text-sm text-slate-500">
          Donnez un nom à votre organisation pour commencer.
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Input
            type="text"
            required
            placeholder="Nom de l'entreprise"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
          />
          {error && <p className="text-sm text-danger-600">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? 'Création...' : 'Créer mon organisation'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
