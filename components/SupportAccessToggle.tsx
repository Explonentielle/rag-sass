'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeDbError } from '@/lib/userErrors';
import { InfoTip } from '@/components/ui/InfoTip';

// Autorisation donnée par le client au support Corpus.ai (roadmap V2 P6.25, migration 0074) : lire le texte des
// questions restées sans réponse de ses corpus, pour l'aider à les compléter. Désactivée par défaut, réservée aux
// propriétaires et administrateurs (règle organizations_update).
export default function SupportAccessToggle({ orgId, initialValue, canManage }: { orgId: string; initialValue: boolean; canManage: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setSaving(true);
    setError(null);
    const { error: dbError } = await createClient()
      .from('organizations')
      .update({ support_access: next, support_access_changed_at: new Date().toISOString() })
      .eq('id', orgId);
    setSaving(false);
    if (dbError) {
      setError(describeDbError(dbError));
      return;
    }
    setValue(next);
    router.refresh();
  }

  return (
    <label className={`flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 ${canManage ? 'cursor-pointer' : ''}`}>
      <input
        type="checkbox"
        checked={value}
        disabled={saving || !canManage}
        onChange={(e) => void change(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
      />
      <span className="flex-1">
        <span className="flex items-center text-sm font-medium text-slate-900">
          Autoriser le support Corpus.ai à lire les questions sans réponse
          <InfoTip label="Autoriser le support Corpus.ai à lire les questions sans réponse">
            Les questions auxquelles vos corpus n’ont pas su répondre, rien d’autre : ni les réponses, ni les conversations
            entières, ni les fichiers. Le support s’en sert pour vous conseiller les documents à ajouter. Chaque consultation
            est enregistrée, et vous pouvez retirer cette autorisation à tout moment.
          </InfoTip>
        </span>
        <span className="block text-xs text-slate-500">
          Pour vous aider à compléter vos corpus. Sans cette case, le support ne voit que leur nombre.
          {!canManage && ' Modifiable par les propriétaires et administrateurs.'}
        </span>
        {error && <span className="mt-1 block text-xs text-danger-600">{error}</span>}
      </span>
    </label>
  );
}
