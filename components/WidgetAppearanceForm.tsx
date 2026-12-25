'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import {
  MAX_BOT_NAME_CHARS,
  MAX_LOGO_BYTES,
  MAX_SUGGESTED_QUESTIONS,
  MAX_SUGGESTED_QUESTION_CHARS,
  MAX_WELCOME_MESSAGE_CHARS,
} from '@/lib/chat/widgetAppearance';
import type { InheritedBrand } from '@/lib/chat/orgBrand';
import { usePreviewUpdate } from '@/components/WidgetPreview';

export default function WidgetAppearanceForm({
  chatbotId,
  initialBotName,
  initialWelcomeMessage,
  initialSuggestedQuestions,
  initialLogoUrl,
  brandingShown,
  inherited,
  audience = 'visitors',
}: {
  /** « team » : chat privé de l'équipe (onglet Comportement d'un assistant), sans widget ni mention. */
  audience?: 'visitors' | 'team';
  chatbotId: string;
  initialBotName: string | null;
  initialWelcomeMessage: string | null;
  initialSuggestedQuestions: string[] | null;
  initialLogoUrl: string | null;
  /** The org's plan shows « Propulsé par Corpus.ai » in the widget. */
  brandingShown: boolean;
  /** Marque de l'organisation, reprise pour chaque réglage laissé vide. */
  inherited?: InheritedBrand;
}) {
  const router = useRouter();
  const team = audience === 'team';
  const preview = usePreviewUpdate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [botName, setBotName] = useState(initialBotName ?? '');
  const [welcomeMessage, setWelcomeMessage] = useState(initialWelcomeMessage ?? '');
  const [questionsText, setQuestionsText] = useState((initialSuggestedQuestions ?? []).join('\n'));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  function markDirty() {
    setSaved(false);
    setError(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);

    const suggestedQuestions = questionsText
      .split('\n')
      .map((q) => q.trim())
      .filter(Boolean);

    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botName,
        welcomeMessage,
        suggestedQuestions: suggestedQuestions.length > 0 ? suggestedQuestions : null,
      }),
    });

    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la sauvegarde.');
      return;
    }
    setSaved(true);
    router.refresh();
  }

  async function handleLogoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError(`Le logo dépasse ${MAX_LOGO_BYTES / 1024} Ko.`);
      return;
    }

    setLogoBusy(true);
    setLogoError(null);
    const form = new FormData();
    form.set('file', file);
    const res = await fetch(`/api/chatbots/${chatbotId}/logo`, { method: 'POST', body: form }).catch(() => null);
    setLogoBusy(false);

    const body = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      setLogoError(body?.error || "Impossible d'envoyer le logo.");
      return;
    }
    setLogoUrl(body.logoUrl);
    preview({ logoUrl: body.logoUrl });
    router.refresh();
  }

  async function handleLogoRemove() {
    setLogoBusy(true);
    setLogoError(null);
    const res = await fetch(`/api/chatbots/${chatbotId}/logo`, { method: 'DELETE' }).catch(() => null);
    setLogoBusy(false);
    if (!res?.ok) {
      setLogoError('Impossible de retirer le logo.');
      return;
    }
    setLogoUrl(null);
    preview({ logoUrl: null });
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div>
        <p className="text-sm font-medium text-slate-900">{team ? 'Apparence du chat' : 'Apparence du widget'}</p>
        <p className="text-xs text-slate-500">
          {team ? 'Ce que voit votre équipe en ouvrant le chat' : 'Ce que voient vos visiteurs'} : un en-tête avec
          votre logo et le nom affiché dans le chat, un message d&apos;accueil et des questions à cliquer pour démarrer.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>Logo</Label>
        <div className="flex items-center gap-3">
          {logoUrl ?? inherited?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl ?? inherited?.logoUrl ?? ''} alt="Logo actuel" className="h-12 w-12 rounded-full border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs text-slate-500">
              Aucun
            </div>
          )}
          {!logoUrl && inherited?.logoUrl && <span className="text-sm text-slate-500">Celui de l’organisation</span>}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleLogoSelected}
            className="hidden"
            tabIndex={-1}
          />
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()} disabled={logoBusy}>
            {logoBusy ? 'Envoi...' : logoUrl ? 'Changer le logo' : 'Ajouter un logo'}
          </Button>
          {logoUrl && (
            <Button variant="secondary" size="sm" onClick={handleLogoRemove} disabled={logoBusy}>
              Retirer
            </Button>
          )}
        </div>
        <p className="text-xs text-slate-500">PNG, JPEG ou WebP, {MAX_LOGO_BYTES / 1024} Ko maximum. Affiché en rond.</p>
        {logoError && <p className="text-xs text-danger-600">{logoError}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bot-name">Nom affiché dans le chat</Label>
        <Input
          id="bot-name"
          value={botName}
          onChange={(e) => {
            setBotName(e.target.value);
            preview({ botName: e.target.value });
            markDirty();
          }}
          maxLength={MAX_BOT_NAME_CHARS}
          placeholder={team ? 'Ex. Assistant juridique' : 'Ex. Léa, conseillère Votre Accompagnateur'}
        />
        {!botName.trim() && inherited?.botName && (
          <p className="text-xs text-slate-500">Vide : « {inherited.botName} », le nom réglé dans Paramètres.</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>Message d&apos;accueil</Label>
        <textarea
          value={welcomeMessage}
          onChange={(e) => {
            setWelcomeMessage(e.target.value);
            preview({ welcomeMessage: e.target.value });
            markDirty();
          }}
          maxLength={MAX_WELCOME_MESSAGE_CHARS}
          rows={3}
          placeholder={
            team
              ? 'Ex. Bonjour, je retrouve pour vous les informations de nos contrats et procédures.'
              : 'Ex. Bonjour, je réponds à vos questions sur nos accompagnements. Que souhaitez-vous savoir ?'
          }
          className="w-full rounded-lg border border-slate-400 px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>

      <div className="space-y-1.5">
        <Label>Questions suggérées (une par ligne)</Label>
        <textarea
          value={questionsText}
          onChange={(e) => {
            setQuestionsText(e.target.value);
            preview({
              suggestedQuestions: e.target.value
                .split('\n')
                .map((q) => q.trim())
                .filter(Boolean)
                .slice(0, MAX_SUGGESTED_QUESTIONS),
            });
            markDirty();
          }}
          rows={4}
          placeholder={
            team
              ? 'Quelles sont nos conditions de résiliation ?\nQui contacter pour un sinistre ?'
              : 'Quels sont vos tarifs ?\nComment prendre rendez-vous ?'
          }
          className="w-full rounded-lg border border-slate-400 px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        <p className="text-xs text-slate-500">
          {MAX_SUGGESTED_QUESTIONS} questions maximum, {MAX_SUGGESTED_QUESTION_CHARS} caractères chacune. Affichées
          sous le message d&apos;accueil tant que rien n&apos;a été demandé.
        </p>
      </div>

      {!team && (
        <p className="text-xs text-slate-500">
          {brandingShown
            ? "La mention « Propulsé par Corpus.ai » s'affiche en bas du widget avec votre plan. Elle est retirée à partir du plan Pro."
            : 'Votre plan retire la mention « Propulsé par Corpus.ai » du widget.'}{' '}
          La mention « Vous échangez avec un assistant IA » reste toujours affichée : le règlement européen sur l’IA
          impose d’informer vos visiteurs.
        </p>
      )}

      {error && <p className="text-sm text-danger-600">{error}</p>}
      <Button onClick={handleSave} disabled={saving || saved} size="sm">
        {saving ? 'Sauvegarde...' : saved ? 'Sauvegardé' : 'Sauvegarder'}
      </Button>
    </div>
  );
}
