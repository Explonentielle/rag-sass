'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeDbError } from '@/lib/userErrors';
import { Button } from '@/components/ui/Button';
import { FieldError, Input, Label } from '@/components/ui/Card';
import { Dialog, DialogActions } from '@/components/ui/Dialog';

export default function CreateOrgModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [orgName, setOrgName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc('create_organization', {
      org_name: orgName,
    });

    if (rpcError) {
      setLoading(false);
      setError(describeDbError(rpcError));
      return;
    }

    // Switch straight to the newly created organization.
    await fetch('/api/organizations/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId: data.id }),
    });

    setLoading(false);
    onClose();
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!loading}
      title="Nouvelle organisation"
      description="Une organisation regroupe vos corpus, votre équipe et votre abonnement."
    >
      <form onSubmit={handleSubmit} className="space-y-1.5">
        <Label htmlFor="new-org-name">Nom de l&apos;organisation</Label>
        <Input
          id="new-org-name"
          type="text"
          required
          autoComplete="organization"
          value={orgName}
          onChange={(e) => setOrgName(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'new-org-error' : undefined}
        />
        {error && <FieldError id="new-org-error">{error}</FieldError>}
        <DialogActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Annuler
          </Button>
          <Button type="submit" disabled={loading || !orgName.trim()}>
            {loading ? 'Création…' : 'Créer l’organisation'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
