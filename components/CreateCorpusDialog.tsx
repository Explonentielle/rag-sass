'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { defaultTemplateForModel, findPlaceholders, PROMPT_TEMPLATES, templatesForModel } from '@/lib/ai/prompts';
import { PLAN_LABELS, PLAN_ORDER } from '@/lib/billing/plans';
import {
  ALL_KNOWLEDGE_SECTIONS,
  CORPUS_MODELS,
  CREATION_CAPABILITIES,
  DEFAULT_CAPABILITIES,
  DOCUMENT_FORMAT_LABELS,
  SECTION_LABELS,
  type CatalogVariant,
  type CorpusModel,
  type CorpusSetupSuggestion,
  type CreationCapability,
  type KnowledgeSection,
} from '@/lib/ai/corpusModels';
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

type Visibility = 'public' | 'private';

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
const checkboxClass = 'mt-0.5 h-4 w-4 flex-shrink-0 rounded border-slate-300 text-brand-700 focus:ring-brand-500';

function lowestPlanLabel(plans: OrgPlan[]): string {
  const lowest = PLAN_ORDER.find((p) => plans.includes(p));
  return lowest ? PLAN_LABELS[lowest] : '';
}

function defaultVisibility(model: CorpusModel): Visibility {
  return model.useCase === 'site_widget' ? 'public' : 'private';
}

// Création d'un corpus (roadmap V2 P6.1 et P6.3) : un type, ou le besoin décrit
// à l'IA, puis un seul écran « Personnaliser » pré-rempli (nom, comportement,
// visibilité, sections affichées, capacités), relu avant la création. Tout
// reste modifiable ensuite sur la page du corpus.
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
  const [step, setStep] = useState<'type' | 'ai' | 'details'>('type');
  const [model, setModel] = useState<CorpusModel | null>(null);
  const [name, setName] = useState('');
  const [templateKey, setTemplateKey] = useState(`default:${PROMPT_TEMPLATES[0].id}`);
  const [format, setFormat] = useState<DocumentFormat>('facture');
  const [variant, setVariant] = useState<CatalogVariant['id']>('catalogue');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [sections, setSections] = useState<Set<KnowledgeSection>>(new Set());
  const [capabilities, setCapabilities] = useState<Set<CreationCapability>>(new Set());
  const [need, setNeed] = useState('');
  const [aiPrompt, setAiPrompt] = useState<string | null>(null);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function reset() {
    setStep('type');
    setModel(null);
    setName('');
    setAiPrompt(null);
    setAiExplanation(null);
    setError(null);
  }

  function close() {
    if (loading) return;
    setOpen(false);
    reset();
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

  function chooseType(m: CorpusModel) {
    setModel(m);
    setTemplateKey(`default:${defaultTemplateForModel(m.id).id}`);
    setVisibility(defaultVisibility(m));
    setSections(new Set(m.sections));
    setCapabilities(new Set(DEFAULT_CAPABILITIES[m.id]));
    setAiPrompt(null);
    setAiExplanation(null);
    setStep('details');
  }

  function changeVisibility(next: Visibility) {
    setVisibility(next);
    if (next === 'public') setSections((prev) => new Set([...prev].filter((s) => s !== 'vocal')));
    setCapabilities((prev) => new Set([...prev].filter((id) => CREATION_CAPABILITIES.find((c) => c.id === id)?.visibility === next)));
  }

  const toggle = <T,>(set: Set<T>, value: T) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  async function askAi() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/chatbots/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, description: need }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'La proposition n’a pas pu être faite.');
        return;
      }
      const s: CorpusSetupSuggestion = body.suggestion;
      const m = CORPUS_MODELS.find((x) => x.id === s.type);
      if (!m) {
        setError('La proposition n’a pas pu être lue.');
        return;
      }
      if (m.allowedPlans && !m.allowedPlans.includes(plan)) {
        setError(`L’IA propose « ${m.label} », disponible à partir du palier ${lowestPlanLabel(m.allowedPlans)}.`);
        return;
      }
      setModel(m);
      setName(s.name);
      setVisibility(s.visibility);
      setSections(new Set(s.sections));
      setCapabilities(new Set(s.capabilities));
      if (s.variant) setVariant(s.variant);
      if (s.documentFormat) setFormat(s.documentFormat);
      setAiPrompt(s.systemPrompt);
      setAiExplanation(s.explanation);
      setStep('details');
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setLoading(false);
    }
  }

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
    const systemPromptTemplate = aiPrompt?.trim()
      ? aiPrompt.trim()
      : catalogVariant
        ? resolveTemplateText(`default:${catalogVariant.templateId}`)
        : resolveTemplateText(templateKey);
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
            : {
                systemPromptTemplate,
                useDocuments: true,
                visibility,
                sections: ALL_KNOWLEDGE_SECTIONS.filter((s) => sections.has(s)),
                capabilities: [...capabilities],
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

  const title = step === 'type' ? 'Que doit faire ce corpus ?' : step === 'ai' ? 'Décrivez votre besoin' : model?.label;
  const subtitle =
    step === 'type'
      ? 'Choisissez un type : la page du corpus n’affichera que ce qui lui sert. Ou décrivez votre besoin, l’IA le configure pour vous.'
      : step === 'ai'
        ? 'En quelques phrases : votre activité, qui posera les questions (vos clients, votre équipe), et sur quels documents.'
        : 'Vérifiez et ajustez. Tout reste modifiable ensuite depuis la page du corpus.';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50">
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
          className={`w-full rounded-2xl p-6 shadow-float sm:p-8 ${step === 'type' ? 'max-w-3xl lg:max-w-6xl' : 'max-w-2xl'}`}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Étape {step === 'details' ? '2' : '1'} sur 2</p>
              <h2 id="create-corpus-title" className="mt-1 text-xl font-semibold text-slate-900">
                {title}
              </h2>
              <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Fermer"
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {step === 'type' && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CORPUS_MODELS.map((m) => {
                const allowed = m.allowedPlans === null || m.allowedPlans.includes(plan);
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!allowed}
                    onClick={() => chooseType(m)}
                    className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-500 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-slate-200 disabled:hover:shadow-none sm:p-5"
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
                      <span className="mt-auto pt-4 text-xs font-medium text-brass-700">
                        Disponible à partir du palier {lowestPlanLabel(m.allowedPlans)}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('ai');
                }}
                className="flex items-center gap-3 rounded-xl border border-dashed border-brand-500 bg-brand-50 p-4 text-left transition hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:col-span-2 sm:p-5 lg:col-span-4"
              >
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-white text-brand-700">
                  <Icon className="h-5 w-5">{ICONS.bolt}</Icon>
                </span>
                <span>
                  <span className="block font-semibold text-slate-900">Décrire mon besoin</span>
                  <span className="block text-sm text-slate-600">
                    L’IA choisit le type, rédige le comportement et ne garde que ce qui vous sert. Vous relisez avant de créer.
                  </span>
                </span>
              </button>
              {CORPUS_MODELS.some((m) => m.allowedPlans && !m.allowedPlans.includes(plan)) && (
                <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">
                  Besoin d&apos;un type grisé ?{' '}
                  <Link href="/dashboard/plan" className="font-medium text-brand-700 hover:text-brand-800">
                    Comparer les paliers
                  </Link>
                </p>
              )}
            </div>
          )}

          {step === 'ai' && (
            <div className="mt-6 space-y-4">
              <textarea
                value={need}
                onChange={(e) => setNeed(e.target.value)}
                rows={6}
                maxLength={2000}
                autoFocus
                placeholder="Ex. : Je vends des menuiseries aluminium aux particuliers. Mes clients demandent les dimensions, les couleurs, les délais et les aides possibles. J'ai un catalogue Excel et des fiches techniques PDF."
                className={selectClass}
              />
              {error && <p className="text-sm text-danger-600">{error}</p>}
              <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-5">
                <Button type="button" variant="ghost" onClick={() => setStep('type')} disabled={loading}>
                  ← Choisir un type moi-même
                </Button>
                <Button type="button" onClick={askAi} disabled={loading || need.trim().length < 10}>
                  {loading ? 'Proposition en cours…' : 'Proposer une configuration'}
                </Button>
              </div>
            </div>
          )}

          {step === 'details' && model && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-6">
              {aiExplanation && (
                <p className="rounded-md border border-brand-500/30 bg-brand-50 px-4 py-3 text-sm text-slate-700">
                  <span className="font-medium">Proposé par l’IA :</span> {aiExplanation}
                </p>
              )}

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
                  <select id="corpus-format" value={format} onChange={(e) => setFormat(e.target.value as DocumentFormat)} className={selectClass}>
                    {FORMAT_ORDER.map((f) => (
                      <option key={f} value={f}>
                        {f === 'libre' ? 'Libre (champs identifiés automatiquement)' : DOCUMENT_FORMAT_LABELS[f]}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500">Détermine les champs extraits de chaque document. Il ne pourra pas être changé ensuite.</p>
                  {format === 'fiche_paie' && (
                    <p className="text-xs text-brass-700">
                      Les fiches de paie contiennent des données personnelles sensibles. Limitez l&apos;accès à ce corpus et définissez une
                      durée de conservation.
                    </p>
                  )}
                  {format === 'contrat' && (
                    <p className="text-xs text-slate-500">Un contrat par analyse : pour en étudier un autre, créez un nouveau corpus.</p>
                  )}
                </div>
              ) : (
                <>
                  {aiPrompt !== null ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="corpus-prompt">Comportement proposé</Label>
                      <textarea
                        id="corpus-prompt"
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        rows={8}
                        className={`${selectClass} font-mono text-xs`}
                      />
                      {findPlaceholders(aiPrompt).length > 0 ? (
                        <p className="text-xs text-brass-700">
                          À compléter : {findPlaceholders(aiPrompt).join(', ')}. Sinon, le chatbot répond sans ces mentions. Modifiable ensuite dans l’onglet Comportement.
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500">Modifiable ensuite dans l’onglet Comportement.</p>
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
                        Règle la façon de répondre. Les caractéristiques sur lesquelles vos clients chercheront (prix, dimensions, destination…)
                        seront proposées à l’import de votre catalogue.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="corpus-template">Comportement de départ</Label>
                      <select id="corpus-template" value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} className={selectClass}>
                        <optgroup label="Proposés pour ce type">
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
                        {PROMPT_TEMPLATES.find((t) => `default:${t.id}` === templateKey)?.description ?? 'Votre template enregistré.'} Le texte
                        complet reste modifiable dans l&apos;onglet Comportement.
                      </p>
                    </div>
                  )}

                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-slate-900">Visibilité</legend>
                    {(
                      [
                        ['public', 'Public', 'Répond aux visiteurs de votre site, par un widget.'],
                        ['private', 'Privé', 'Réservé à votre équipe, jamais accessible depuis l’extérieur.'],
                      ] as const
                    ).map(([value, title, hint]) => (
                      <label key={value} className="flex items-start gap-2 text-sm text-slate-700">
                        <input
                          type="radio"
                          name="visibility"
                          checked={visibility === value}
                          onChange={() => changeVisibility(value)}
                          className="mt-0.5 h-4 w-4 border-slate-300 text-brand-700 focus:ring-brand-500"
                        />
                        <span>
                          <span className="font-medium text-slate-900">{title}</span> : {hint}
                        </span>
                      </label>
                    ))}
                  </fieldset>

                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-slate-900">Ce que la page affiche</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {ALL_KNOWLEDGE_SECTIONS.map((s) => {
                        const disabled = s === 'vocal' && visibility === 'public';
                        return (
                          <label key={s} className={`flex items-start gap-2 text-sm ${disabled ? 'text-slate-500' : 'text-slate-700'}`}>
                            <input
                              type="checkbox"
                              checked={sections.has(s) && !disabled}
                              disabled={disabled}
                              onChange={() => setSections((prev) => toggle(prev, s))}
                              className={checkboxClass}
                            />
                            {SECTION_LABELS[s]}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-slate-900">Capacités</legend>
                    {CREATION_CAPABILITIES.filter((c) => c.visibility === visibility).map((c) => (
                      <label key={c.id} className="flex items-start gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={capabilities.has(c.id)}
                          onChange={() => setCapabilities((prev) => toggle(prev, c.id))}
                          className={checkboxClass}
                        />
                        <span>
                          <span className="font-medium text-slate-900">{c.label}</span> : {c.description}
                        </span>
                      </label>
                    ))}
                    <p className="text-xs text-slate-500">Les autres capacités (e-mails, agenda, outils de l’agent) se règlent dans l’onglet Capacités.</p>
                  </fieldset>
                </>
              )}

              {error && <p className="text-sm text-danger-600">{error}</p>}

              <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-5">
                <Button type="button" variant="ghost" onClick={reset} disabled={loading}>
                  ← Changer de type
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
