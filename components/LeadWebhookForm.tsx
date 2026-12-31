'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Badge, Input } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DeveloperDetails, InfoTip } from '@/components/ui/InfoTip';

export default function LeadWebhookForm({
  chatbotId,
  initialUrl,
  initialSecret,
  allowed,
}: {
  chatbotId: string;
  initialUrl: string | null;
  initialSecret: string | null;
  /** The org's plan includes the webhook (lib/billing/plans.ts LEAD_WEBHOOK_ALLOWED_PLANS) —
   * re-checked server-side on save, this only controls what the form looks like. */
  allowed: boolean;
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl ?? '');
  const [savedUrl, setSavedUrl] = useState(initialUrl);
  const [secret, setSecret] = useState(initialSecret);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ text: string; ok: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  async function patch(payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      return { ok: false, error: body?.error || 'Erreur lors de la sauvegarde.' };
    }
    return { ok: true };
  }

  // The secret is generated server-side and only readable from the saved
  // row, so after a change the page is refreshed to fetch it.
  async function handleSave() {
    setBusy(true);
    setError(null);
    setTestResult(null);
    const result = await patch({ leadWebhookUrl: url.trim() === '' ? null : url.trim() });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    setSavedUrl(url.trim() === '' ? null : url.trim());
    if (url.trim() === '') setSecret(null);
    router.refresh();
  }

  async function handleRegenerate() {
    if (!(await confirm({ title: 'Générer un nouveau secret ?', message: 'L’ancien cessera de fonctionner immédiatement.', confirmLabel: 'Générer', tone: 'danger' }))) return;
    setBusy(true);
    setError(null);
    const result = await patch({ regenerateWebhookSecret: true });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    router.refresh();
  }

  async function handleTest() {
    setBusy(true);
    setTestResult(null);
    const res = await fetch(`/api/chatbots/${chatbotId}/webhook-test`, { method: 'POST' }).catch(() => null);
    setBusy(false);
    const body = await res?.json().catch(() => ({}));
    if (body?.ok) {
      setTestResult({ ok: true, text: `Test reçu (réponse ${body.status}).` });
    } else {
      setTestResult({ ok: false, text: body?.error || 'Le test a échoué.' });
    }
  }

  async function handleCopy() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the secret stays visible and selectable.
    }
  }

  const dirty = (savedUrl ?? '') !== url.trim();

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
          <span className="flex items-center">
            Envoyer les prospects vers votre CRM
            <InfoTip label="Envoyer les prospects vers votre CRM">
              Chaque nouveau prospect est envoyé automatiquement à l’outil de votre choix, par exemple pour créer une fiche
              dans votre CRM ou une ligne dans un tableur. Collez ici l’adresse fournie par Zapier, Make ou votre
              prestataire. Vous recevez toujours l’email en plus.
            </InfoTip>
          </span>
          <Badge tone="blue">PME</Badge>
        </p>
        <p className="text-xs text-slate-500">Pour Zapier, Make ou un CRM. Vos essais depuis le tableau de bord n’envoient rien.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          type="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(null);
          }}
          disabled={!allowed || busy}
          placeholder="https://hooks.zapier.com/hooks/catch/..."
          className="min-w-[16rem] flex-1"
        />
        <Button size="sm" onClick={handleSave} disabled={!allowed || busy || !dirty}>
          {busy ? '...' : 'Enregistrer'}
        </Button>
      </div>

      {!allowed && (
        <p className="text-xs text-brass-700">Nécessite le palier PME ou Métier (Paramètres → Organisation).</p>
      )}
      {error && <p className="text-xs text-danger-600">{error}</p>}

      {savedUrl && secret && (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <p className="flex items-center text-xs font-medium text-slate-700">
            Clé de vérification
            <InfoTip label="Clé de vérification">
              Elle permet à votre outil de vérifier que l’envoi vient bien de Corpus.ai. Zapier et Make n’en ont pas besoin ;
              votre développeur s’en sert s’il branche son propre outil.
            </InfoTip>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800">
              {secret}
            </code>
            <Button variant="secondary" size="sm" onClick={handleCopy}>
              {copied ? 'Copié' : 'Copier'}
            </Button>
            <Button variant="secondary" size="sm" onClick={handleRegenerate} disabled={busy}>
              Régénérer
            </Button>
          </div>
          <DeveloperDetails>
            <p>
              Chaque envoi est un message JSON (POST) qui porte l&apos;en-tête <code>X-Corpus-Signature</code> : <code>sha256=</code>{' '}
              suivi du HMAC-SHA256 de <code>timestamp.corps</code> (le timestamp est dans <code>X-Corpus-Timestamp</code>),
              calculé avec cette clé.
            </p>
          </DeveloperDetails>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleTest} disabled={busy}>
              Envoyer un test
            </Button>
            {testResult && (
              <span className={`text-xs ${testResult.ok ? 'text-success-600' : 'text-danger-600'}`}>{testResult.text}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
