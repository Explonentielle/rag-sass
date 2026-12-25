'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { OVERAGE_PRICE, OVERAGE_MODE_LABELS } from '@/lib/billing/plans';
import { describeDbError } from '@/lib/userErrors';
import type { OrgOverageMode } from '@/types/database';

const OVERAGE_MODE_OPTIONS: { value: OrgOverageMode; description: string }[] = [
  { value: 'block', description: "Vos corpus cessent de répondre jusqu'au mois suivant." },
  { value: 'auto_bill', description: `Vos corpus continuent ; les crédits supplémentaires sont facturés ${OVERAGE_PRICE} les 100.` },
];

export default function OrgSettingsForm({
  orgId,
  initialName,
  initialOverageMode,
  hasStripeCustomer,
}: {
  orgId: string;
  initialName: string;
  initialOverageMode: OrgOverageMode;
  // True once the org has paid at least once (stripe_customer_id set by
  // the webhook), auto_bill needs a saved payment method to charge.
  hasStripeCustomer: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [overageMode, setOverageMode] = useState<OrgOverageMode>(initialOverageMode);
  const [saved, setSaved] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase
      .from('organizations')
      .update({ name: name.trim(), overage_mode: overageMode })
      .eq('id', orgId);

    setSaving(false);
    if (error) {
      setError(describeDbError(error));
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor="org-name">Nom de l&apos;organisation</Label>
        <Input
          id="org-name"
          type="text"
          required
          maxLength={120}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
        />
        <p className="text-xs text-slate-500">Visible par les membres et dans les emails envoyés par vos corpus.</p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-900">
          Quand les crédits du mois sont épuisés
          <InfoTip label="Quand les crédits du mois sont épuisés">
            Soit vos assistants s’arrêtent jusqu’au mois suivant et vous ne payez rien de plus ; soit ils continuent et les crédits en
            plus sont facturés {OVERAGE_PRICE} les 100, environ 250 questions courantes.
          </InfoTip>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {OVERAGE_MODE_OPTIONS.map(({ value, description }) => {
            const disabled = value === 'auto_bill' && !hasStripeCustomer;
            const selected = overageMode === value;
            return (
              <label
                key={value}
                className={`flex gap-3 rounded-xl border-2 p-4 text-sm transition ${
                  disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                } ${selected ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'}`}
              >
                <input
                  type="radio"
                  name="overage_mode"
                  className="mt-0.5 h-4 w-4 border-slate-300 text-brand-600 focus:ring-brand-500"
                  checked={selected}
                  disabled={disabled}
                  onChange={() => {
                    setOverageMode(value);
                    setSaved(false);
                  }}
                />
                <span>
                  <span className="block font-medium text-slate-900">{OVERAGE_MODE_LABELS[value]}</span>
                  <span className="mt-0.5 block text-slate-500">{description}</span>
                  {disabled && (
                    <span className="mt-1 block text-xs text-brass-700">Disponible une fois abonné à un palier payant.</span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
        <Button type="submit" size="sm" disabled={saving || saved || !name.trim()}>
          {saving ? 'Enregistrement…' : saved ? 'Enregistré' : 'Enregistrer'}
        </Button>
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </div>
    </form>
  );
}
