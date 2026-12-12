'use client';

import { useState } from 'react';
import { describeFailedResponse } from '@/lib/userErrors';

export default function ConnectorInterestButton({
  connector,
  initialInterested,
}: {
  connector: string;
  initialInterested: boolean;
}) {
  const [interested, setInterested] = useState(initialInterested);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/connectors/interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connector, interested: !interested }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      setInterested(!interested);
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={saving}
        aria-pressed={interested}
        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60 ${
          interested
            ? 'border-success-200 bg-success-50 text-success-800 hover:bg-success-100'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        {interested ? '✓ Intérêt enregistré' : 'Je suis intéressé'}
      </button>
      {error && <p className="text-xs text-danger-600">{error}</p>}
    </div>
  );
}
