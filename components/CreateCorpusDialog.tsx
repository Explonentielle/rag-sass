'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { defaultTemplateForModel, PROMPT_TEMPLATES, templatesForModel } from '@/lib/ai/prompts';
import { PLAN_LABELS, PLAN_ORDER } from '@/lib/billing/plans';
import { CORPUS_MODELS, DOCUMENT_FORMAT_LABELS, type CatalogVariant, type CorpusModel } from '@/lib/ai/corpusModels';
import { describeFailedResponse } from '@/lib/userErrors';
import { Button } from '@/components/ui/Button';
import { Card, Input, Label } from '@/components/ui/Card';
import { Icon, ICONS } from '@/components/icons';
import type { CorpusTypeId, DocumentFormat, OrgPlan } from '@/types/database';

interface CustomTemplate {
  id: string;
  label: string;
  template: string;
}

const MODEL_ICONS: Record<CorpusTypeId, React.ReactNode> = {
  catalogue: ICONS.grid,
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

const NAME_PLACEHOLDERS: Record<CorpusTypeId, string> = {
  catalogue: 'Ex. : Catalogue 2026',
  site: 'Ex. : Accueil du site',
  equipe: 'Ex. : Procédures internes',
  analyse: 'Ex. : Factures fournisseurs 2026',
};

const FORMAT_ORDER: DocumentFormat[] = [
  'facture',
  'devis',
  'bon_commande',
  'bon_livraison',
  'note_frais',
  'fiche_paie',
  'contrat',
  'planning',
  'libre',
];

const selectClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

function lowestPlanLabel(plans: OrgPlan[]): string {
  const order = PLAN_ORDER;
  const lowest = order.find((p) => plans.includes(p));
  return lowest ? PLAN_LABELS[lowest] : '';
}

// Création d'un corpus en deux étapes : choix du modèle de départ, puis le
// nom et le seul réglage utile dès la création (comportement, ou format des
// documents pour un analyseur). Tout le reste se règle ensuite sur sa page.
export default function CreateCorpusDialog({
  organizationId,
  plan,
  customTemplates = [],
  label = 'Nouveau corpus',
}: {
  organizationId: string;
  plan: OrgPlan;
  customTemplates?: CustomTemplate[];
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [model, setModel] = useState<CorpusModel | null>(null);
  const [name, setName] = useState('');
  const [templateKey, setTemplateKey] = useState(`default:${PROMPT_TEMPLATES[0].id}`);
  const [useDocuments, setUseDocuments] = useState(true);
  const [format, setFormat] = useState<DocumentFormat>('facture');
  const [variant, setVariant] = useState<CatalogVariant['id']>('catalogue');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function close() {
    if (loading) return;
    setOpen(false);
    setModel(null);
    setName('');
    setError(null);
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading]);

  function resolveTemplateText(key: string): string {
    const [kind, id] = key.split(':');
    if (kind === 'custom') {
      return customTemplates.find((t) => t.id === id)?.template ?? PROMPT_TEMPLATES[0].template;
    }
    return PROMPT_TEMPLATES.find((t) => t.id === id)?.template ?? PROMPT_TEMPLATES[0].template;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!model) return;
    setLoading(true);
    setError(null);

    const isAnalyzer = model.kind === 'analyse';
    const catalogVariant = model.variants?.find((v) => v.id === variant);
    try {
      const res = await fetch('/api/chatbots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          name,
          useCase: model.useCase,
          corpusType: model.id,
          ...(isAnalyzer
            ? { documentFormat: format }
            : catalogVariant
              ? {
                  systemPromptTemplate: resolveTemplateText(`default:${catalogVariant.templateId}`),
                  useDocuments: true,
                }
              : {
                  systemPromptTemplate: resolveTemplateText(templateKey),
                  useDocuments,
                  allowTaskCreation: model.taskCreation,
                }),
        }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        setLoading(false);
        return;
      }
      const { id } = await res.json();
      router.push(`/dashboard/chatbots/${id}`);
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <span aria-hidden>+</span> {label}
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-[2px]">
      {/* Conteneur à hauteur minimale de l'écran : la fenêtre reste centrée
          et garde une marge en haut et en bas, même quand elle défile. */}
      <div
        className="flex min-h-full items-center justify-center px-4 py-8 sm:px-6 sm:py-12"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
      <Card
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-corpus-title"
        className={`w-full rounded-2xl p-6 shadow-2xl sm:p-8 ${model ? 'max-w-2xl' : 'max-w-3xl lg:max-w-6xl'}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Étape {model ? '2' : '1'} sur 2
            </p>
            <h2 id="create-corpus-title" className="mt-1 text-xl font-semibold text-slate-900">
              {model ? model.label : 'Que doit faire ce corpus ?'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {model
                ? 'Donnez-lui un nom. Tous les autres réglages se font ensuite depuis sa page.'
                : 'Choisissez un type : la page du corpus n’affichera que ce qui lui sert. Tout reste modifiable ensuite.'}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Fermer"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {!model ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORPUS_MODELS.map((m) => {
              const allowed = m.allowedPlans === null || m.allowedPlans.includes(plan);
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!allowed}
                  onClick={() => {
                    setModel(m);
                    setTemplateKey(`default:${defaultTemplateForModel(m.id).id}`);
                  }}
                  className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-500 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-slate-200 disabled:hover:shadow-none sm:p-5"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <Icon className="h-5 w-5">{MODEL_ICONS[m.id]}</Icon>
                    </span>
                    <span className="font-semibold text-slate-900">{m.label}</span>
                  </span>
                  <span className="mt-2.5 block text-sm text-slate-500">{m.tagline}</span>
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                    {m.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <span aria-hidden className="mt-1.5 h-1 w-1 flex-shrink-0 rounded-full bg-brand-500" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {!allowed && m.allowedPlans && (
                    <span className="mt-auto pt-4 text-xs font-medium text-amber-700">
                      Disponible à partir du palier {lowestPlanLabel(m.allowedPlans)}
                    </span>
                  )}
                </button>
              );
            })}
            {CORPUS_MODELS.some((m) => m.allowedPlans && !m.allowedPlans.includes(plan)) && (
              <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">
                Besoin d&apos;un modèle grisé ?{' '}
                <Link href="/dashboard/plan" className="font-medium text-brand-700 hover:text-brand-800">
                  Comparer les paliers
                </Link>
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="corpus-name">Nom</Label>
              <Input
                id="corpus-name"
                type="text"
                required
                autoFocus
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={NAME_PLACEHOLDERS[model.id]}
              />
            </div>

            {model.kind === 'analyse' ? (
              <div className="space-y-1.5">
                <Label htmlFor="corpus-format">Type de documents à analyser</Label>
                <select
                  id="corpus-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as DocumentFormat)}
                  className={selectClass}
                >
                  {FORMAT_ORDER.map((f) => (
                    <option key={f} value={f}>
                      {f === 'libre' ? 'Libre (champs identifiés automatiquement)' : DOCUMENT_FORMAT_LABELS[f]}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">
                  Détermine les champs extraits de chaque document. Il ne pourra pas être changé ensuite.
                </p>
                {format === 'fiche_paie' && (
                  <p className="text-xs text-amber-700">
                    Les fiches de paie contiennent des données personnelles sensibles. Limitez l&apos;accès à ce
                    corpus et définissez une durée de conservation.
                  </p>
                )}
                {format === 'contrat' && (
                  <p className="text-xs text-slate-500">
                    Un contrat par analyse : pour en étudier un autre, créez un nouveau corpus.
                  </p>
                )}
              </div>
            ) : model.variants ? (
              <div className="space-y-1.5">
                <Label htmlFor="corpus-variant">Quel est votre catalogue ?</Label>
                <select
                  id="corpus-variant"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value as CatalogVariant['id'])}
                  className={selectClass}
                >
                  {model.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">
                  Règle la façon de répondre. Les caractéristiques sur lesquelles vos clients chercheront (prix, dimensions,
                  destination…) seront proposées à l’import de votre catalogue. Tout reste modifiable ensuite.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="corpus-template">Comportement de départ</Label>
                  <select
                    id="corpus-template"
                    value={templateKey}
                    onChange={(e) => setTemplateKey(e.target.value)}
                    className={selectClass}
                  >
                    <optgroup label="Proposés pour ce modèle">
                      {templatesForModel(model.id).map((t) => (
                        <option key={t.id} value={`default:${t.id}`}>
                          {t.label}
                        </option>
                      ))}
                    </optgroup>
                    {customTemplates.length > 0 && (
                      <optgroup label="Mes templates">
                        {customTemplates.map((t) => (
                          <option key={t.id} value={`custom:${t.id}`}>
                            {t.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <p className="text-xs text-slate-500">
                    {PROMPT_TEMPLATES.find((t) => `default:${t.id}` === templateKey)?.description ??
                      'Votre template enregistré.'}{' '}
                    Le texte complet reste modifiable dans l&apos;onglet Comportement.
                  </p>
                </div>

                <label className="flex items-start gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={useDocuments}
                    onChange={(e) => setUseDocuments(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-900">Répondre à partir de documents</span>
                    <span className="block text-xs text-slate-500">
                      Décochez si vous n&apos;avez pas de documents : les réponses s&apos;appuieront uniquement sur le
                      texte de comportement, où vous pourrez écrire vos informations.
                    </span>
                  </span>
                </label>
              </>
            )}

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-5">
              <Button type="button" variant="ghost" onClick={() => setModel(null)} disabled={loading}>
                ← Changer de modèle
              </Button>
              <Button type="submit" disabled={loading || !name.trim()}>
                {loading ? 'Création…' : 'Créer le corpus'}
              </Button>
            </div>
          </form>
        )}
      </Card>
      </div>
    </div>
  );
}
