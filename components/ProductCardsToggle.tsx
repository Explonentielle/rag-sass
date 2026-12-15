'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

// Cartes produit sous les réponses du widget (migration 0062), réservées aux paliers PME et Métier.
export default function ProductCardsToggle({
  chatbotId,
  initialValue,
  allowed,
}: {
  chatbotId: string;
  initialValue: boolean;
  allowed: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(checked: boolean) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showProductCards: checked }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Erreur lors de la mise à jour.');
        return;
      }
      setValue(checked);
      router.refresh();
    } catch {
      setError('Erreur réseau. Réessayez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <label className={`flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 ${allowed ? 'cursor-pointer' : 'opacity-70'}`}>
      <input
        type="checkbox"
        checked={allowed && value}
        disabled={saving || !allowed}
        onChange={(e) => handleChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
      />
      <span className="flex-1">
        <span className="block text-sm font-medium text-slate-900">Afficher les fiches produit sous les réponses</span>
        <span className="block text-xs text-slate-500">
          Quand une réponse cite des produits de votre catalogue, le widget les montre en cartes : image, nom, prix,
          disponibilité et lien vers la fiche. Il faut des colonnes « Lien » et « Image » dans le catalogue importé.
        </span>
        {!allowed && (
          <span className="mt-1 block text-xs text-brass-700">
            Inclus à partir du palier PME.{' '}
            <Link href="/dashboard/plan" className="font-semibold underline">
              Voir les paliers
            </Link>
          </span>
        )}
        {error && <span className="mt-1 block text-xs text-danger-600">{error}</span>}
      </span>
    </label>
  );
}
