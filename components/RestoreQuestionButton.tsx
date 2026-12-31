'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { setQuestionIgnored } from '@/lib/dashboard/ignoreQuestion';

export default function RestoreQuestionButton({ chatbotId, question }: { chatbotId: string; question: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    setBusy(true);
    const failure = await setQuestionIgnored(chatbotId, question, false);
    setBusy(false);
    setError(failure);
    if (!failure) router.refresh();
  }

  return (
    <span className="flex-shrink-0 text-right">
      <Button variant="ghost" size="sm" disabled={busy} onClick={restore} aria-label={`Rétablir la question « ${question} »`}>
        Rétablir
      </Button>
      {error && <span role="alert" className="block text-xs text-danger-600">{error}</span>}
    </span>
  );
}
