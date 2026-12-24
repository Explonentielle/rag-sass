'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PROMPT_TEMPLATES, findPlaceholders } from '@/lib/ai/prompts';
import { Button } from '@/components/ui/Button';
import { Badge, Card, Input } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';

interface CustomTemplate {
  id: string;
  label: string;
  template: string;
}

export default function SystemPromptEditor({
  chatbotId,
  organizationId,
  initialValue,
  initialUseDocuments,
  customTemplates,
  documentsToggle = true,
}: {
  chatbotId: string;
  organizationId: string;
  initialValue: string;
  initialUseDocuments: boolean;
  customTemplates: CustomTemplate[];
  /** false pour un analyseur : il répond toujours à partir de ses documents. */
  documentsToggle?: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [useDocuments, setUseDocuments] = useState(documentsToggle ? initialUseDocuments : true);
  const [saved, setSaved] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [savingAsTemplate, setSavingAsTemplate] = useState(false);
  const [newTemplateLabel, setNewTemplateLabel] = useState('');
  const [templateError, setTemplateError] = useState<string | null>(null);

  const matchingTemplate = useMemo(
    () =>
      PROMPT_TEMPLATES.find((t) => t.template === value) ??
      customTemplates.find((t) => t.template === value),
    [value, customTemplates]
  );
  const placeholders = useMemo(() => findPlaceholders(value), [value]);

  function applyTemplate(template: string) {
    setValue(template);
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemPromptTemplate: value, useDocuments }),
    });

    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la sauvegarde.');
      return;
    }
    setSaved(true);
  }

  async function handleSaveAsTemplate(e: React.FormEvent) {
    e.preventDefault();
    setTemplateError(null);

    const res = await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, label: newTemplateLabel, template: value }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setTemplateError(body.error || 'Erreur lors de la sauvegarde.');
      return;
    }

    setNewTemplateLabel('');
    setSavingAsTemplate(false);
    router.refresh();
  }

  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center text-xs font-medium text-slate-500">
            Partir d'un modèle
            <InfoTip label="Partir d'un modèle">
              Remplace le texte actuel par un texte prêt à l’emploi, que vous adaptez ensuite. Rien n’est enregistré tant que vous
              n’avez pas cliqué sur « Sauvegarder ». Si le modèle change plus tard, votre texte ne change pas.
            </InfoTip>
          </span>
          {PROMPT_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyTemplate(t.template)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-brand-300 hover:text-brand-700"
            >
              {t.label}
            </button>
          ))}
          {customTemplates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyTemplate(t.template)}
              className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:border-brand-300"
            >
              {t.label}
            </button>
          ))}
        </div>
        {matchingTemplate ? (
          <Badge tone="blue">Modèle : {matchingTemplate.label}</Badge>
        ) : (
          <Badge tone="neutral">Personnalisé</Badge>
        )}
      </div>

      <textarea
        aria-label="Consignes de l’assistant"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        rows={10}
        className="w-full rounded-lg border border-slate-400 px-3 py-2 font-mono text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      />

      {placeholders.length > 0 && (
        <p className="rounded-lg border border-brass-200 bg-brass-50 px-3 py-2 text-xs text-brass-800">
          À compléter : {placeholders.join(', ')}. Tant que ces mentions restent entre crochets, le
          corpus ne les affiche pas et répond sans elles (« contactez-nous » sans coordonnées, par
          exemple).
        </p>
      )}

      {documentsToggle && (
      <label className="flex items-start gap-2.5 border-t border-slate-100 pt-3">
        <input
          type="checkbox"
          checked={useDocuments}
          onChange={(e) => {
            setUseDocuments(e.target.checked);
            setSaved(false);
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
        />
        <span>
          <span className="flex items-center text-sm font-medium text-slate-900">
            Répondre à partir de documents
            <InfoTip label="Répondre à partir de documents">
              Coché : l’assistant cherche ses réponses dans vos fichiers, vos pages et votre catalogue. Décoché : il ne connaît que
              le texte des consignes, ce qui suffit à une petite activité (horaires, adresse, tarifs, contact). Le modèle « Fiche
              express » est prévu pour cela.
            </InfoTip>
          </span>
          <span className="block text-xs text-slate-500">Décoché, il répond seulement avec le texte des consignes.</span>
        </span>
      </label>
      )}

      {error && <p className="text-sm text-danger-600">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={handleSave} disabled={saving || saved} size="sm">
          {saving ? 'Sauvegarde...' : saved ? 'Sauvegardé' : 'Sauvegarder'}
        </Button>
        {!savingAsTemplate && (
          <Button variant="secondary" size="sm" onClick={() => setSavingAsTemplate(true)}>
            Enregistrer comme modèle
          </Button>
        )}
      </div>

      {savingAsTemplate && (
        <form onSubmit={handleSaveAsTemplate} className="flex flex-wrap items-start gap-2 border-t border-slate-100 pt-3">
          <Input
            type="text"
            required
            placeholder="Nom du modèle"
            value={newTemplateLabel}
            onChange={(e) => setNewTemplateLabel(e.target.value)}
            className="max-w-xs"
          />
          <Button type="submit" size="sm">
            Enregistrer
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSavingAsTemplate(false);
              setTemplateError(null);
            }}
          >
            Annuler
          </Button>
          {templateError && <p className="w-full text-sm text-danger-600">{templateError}</p>}
        </form>
      )}
    </Card>
  );
}
