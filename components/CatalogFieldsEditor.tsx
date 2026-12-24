'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CATALOG_FIELDS_MAX, FIELD_TYPE_LABELS, FIELD_TYPES, HINTS_MAX_CHARS } from '@/lib/catalog/catalogFields';
import { catalogTemplateChoices, type CatalogTemplateSummary } from '@/lib/catalog/catalogTemplates';
import SaveCatalogTemplateButton from '@/components/SaveCatalogTemplateButton';
import type { CatalogField, CatalogFieldType } from '@/types/database';
import HintRulesEditor from '@/components/HintRulesEditor';
import { hintsExample, isSecondaryValue, toggleSecondaryValue } from '@/lib/catalog/fieldHelp';
import { InfoTip } from '@/components/ui/InfoTip';

// Champs du catalogue d'un corpus (roadmap V2 P3.1 bis) : partir d'un preset
// ou des champs proposés à l'import, puis corriger. L'ordre est l'ordre
// d'importance : le critère du dernier champ est relâché en premier.

interface Row {
  id: number;
  label: string;
  type: CatalogFieldType;
  unit: string;
  columns: string;
  examples: string[];
  secondary: string;
  hints: string;
  /** Bloc d'aide déplié à l'ouverture ; figé, sinon il se replierait en vidant une règle. */
  helpOpen: boolean;
}

let nextRowId = 1;
const toRow = (f: CatalogField): Row => ({
  id: nextRowId++,
  label: f.label,
  type: f.type,
  unit: f.unit ?? '',
  columns: f.columns.join(', '),
  examples: f.examples,
  secondary: (f.secondary ?? []).join(', '),
  hints: f.hints ?? '',
  helpOpen: !!(f.hints || f.secondary?.length),
});

const DETECTED = 'detected';

const splitList = (value: string) => value.split(',').map((c) => c.trim()).filter(Boolean);

const inputClass =
  'w-full rounded-lg border border-slate-400 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

export default function CatalogFieldsEditor({
  initialFields,
  submitLabel,
  onSubmit,
  extraAction,
  detectedLabel,
  orgTemplates,
  templateOrganizationId,
}: {
  initialFields: CatalogField[];
  /** Champs proposés d'après un fichier : première option du menu des modèles, choisie au départ, pour pouvoir y revenir. */
  detectedLabel?: string;
  submitLabel: string;
  /** Renvoie un message d'erreur, ou null si c'est enregistré. */
  onSubmit: (fields: CatalogField[]) => Promise<string | null>;
  extraAction?: React.ReactNode;
  /** Modèles de catalogue de l'organisation (roadmap V2 P3.21), proposés sous ceux de l'application. */
  orgTemplates?: CatalogTemplateSummary[];
  /** Organisation où enregistrer les champs comme modèle (administrateur, palier catalogue) ; absent : pas de bouton. */
  templateOrganizationId?: string;
}) {
  const choices = catalogTemplateChoices(orgTemplates);
  const [rows, setRows] = useState<Row[]>(() => initialFields.map(toRow));
  const [source, setSource] = useState(detectedLabel ? DETECTED : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (id: number, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (index: number, delta: number) =>
    setRows((prev) => {
      const next = [...prev];
      const [row] = next.splice(index, 1);
      next.splice(index + delta, 0, row);
      return next;
    });

  const currentFields = (): CatalogField[] =>
    rows
      .filter((r) => r.label.trim())
      .map((r) => ({
        key: '',
        label: r.label.trim(),
        type: r.type,
        unit: r.type === 'nombre' && r.unit.trim() ? r.unit.trim() : null,
        columns: splitList(r.columns),
        examples: r.type === 'liste' ? r.examples : [],
        ...(r.type === 'liste' && splitList(r.secondary).length > 0 && { secondary: splitList(r.secondary) }),
        ...(r.hints.trim() && { hints: r.hints.trim() }),
      }));

  async function submit() {
    setBusy(true);
    setError(null);
    setError(await onSubmit(currentFields()));
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        Partir d’un modèle :
        <select
          className={`${inputClass} w-auto`}
          value={source}
          onChange={(e) => {
            const value = e.target.value;
            if (value === DETECTED) {
              setRows(initialFields.map(toRow));
              setSource(value);
              return;
            }
            const choice = choices.find((c) => c.value === value);
            if (!choice) return;
            setRows(choice.fields.map(toRow));
            setSource(value);
          }}
        >
          {detectedLabel ? <option value={DETECTED}>{detectedLabel}</option> : <option value="">Choisir…</option>}
          {choices
            .filter((c) => c.group === 'app')
            .map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          {choices.some((c) => c.group === 'organization') && (
            <optgroup label="Modèles de votre organisation">
              {choices
                .filter((c) => c.group === 'organization')
                .map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
            </optgroup>
          )}
        </select>
      </label>

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="pb-1 pr-2 font-medium">
                  Critère
                  <InfoTip label="Critère">
                    Une caractéristique de vos produits sur laquelle vos clients cherchent : prix, destination, épaisseur,
                    couleur… Le premier de la liste est le plus important : quand rien ne correspond à toute la demande,
                    l’assistant lâche d’abord le dernier.
                  </InfoTip>
                </th>
                <th className="pb-1 pr-2 font-medium">
                  Type
                  <InfoTip label="Type">
                    Liste de valeurs : un choix parmi quelques valeurs (couleur, marque). Nombre : une mesure, pour « plus de » ou
                    « moins de » (épaisseur, poids). Prix et Durée : pour les budgets, « le moins cher », « une semaine ». Lieu :
                    une ville, un pays, une région. Dates : des départs ou des disponibilités. Texte court : le reste.
                  </InfoTip>
                </th>
                <th className="pb-1 pr-2 font-medium">
                  Unité
                  <InfoTip label="Unité">Pour un nombre seulement : mm, kg, m², places… Elle s’affiche dans les réponses.</InfoTip>
                </th>
                <th className="pb-1 pr-2 font-medium">
                  Colonnes reconnues
                  <InfoTip label="Colonnes reconnues">
                    Le nom de la colonne de votre fichier où se trouve ce critère, par exemple « Prix TTC » ou « tarif ». Plusieurs
                    noms possibles, séparés par des virgules, si vos fichiers changent d’un import à l’autre.
                  </InfoTip>
                </th>
                <th className="pb-1" />
              </tr>
            </thead>
            <tbody>
              {rows.flatMap((row, index) => [
                <tr key={row.id} className="align-top">
                  <td className="py-1 pr-2">
                    <input className={inputClass} value={row.label} maxLength={60} aria-label="Nom du champ" onChange={(e) => update(row.id, { label: e.target.value })} />
                    {row.type === 'liste' && row.examples.length > 0 && (
                      <p className="mt-0.5 truncate text-xs text-slate-500" title={row.examples.join(' | ')}>
                        Ex. : {row.examples.slice(0, 4).join(', ')}
                      </p>
                    )}
                  </td>
                  <td className="py-1 pr-2">
                    <select className={inputClass} value={row.type} aria-label="Type du champ" onChange={(e) => update(row.id, { type: e.target.value as CatalogFieldType })}>
                      {FIELD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {FIELD_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="w-24 py-1 pr-2">
                    <input
                      className={inputClass}
                      value={row.unit}
                      maxLength={20}
                      disabled={row.type !== 'nombre'}
                      placeholder={row.type === 'nombre' ? 'mm, kg…' : ''}
                      aria-label="Unité"
                      onChange={(e) => update(row.id, { unit: e.target.value })}
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <input
                      className={inputClass}
                      value={row.columns}
                      placeholder="noms séparés par des virgules"
                      aria-label="Colonnes reconnues"
                      onChange={(e) => update(row.id, { columns: e.target.value })}
                    />
                  </td>
                  <td className="whitespace-nowrap py-1 text-slate-500">
                    <button type="button" className="px-1 hover:text-slate-700 disabled:opacity-30" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Monter">
                      ↑
                    </button>
                    <button type="button" className="px-1 hover:text-slate-700 disabled:opacity-30" disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label="Descendre">
                      ↓
                    </button>
                    <button type="button" className="px-1 hover:text-danger-600" onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))} aria-label="Retirer">
                      ✕
                    </button>
                  </td>
                </tr>,
                <tr key={`${row.id}-lecture`}>
                  <td colSpan={5} className="pb-3 pr-2">
                    <details className="text-xs text-slate-500" open={row.helpOpen}>
                      <summary className="cursor-pointer">
                        Aider l’assistant à comprendre les questions{row.label ? ` sur « ${row.label} »` : ''} (facultatif)
                      </summary>
                      <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-600">Facultatif : ces réglages ne changent pas vos fiches, ils aident seulement l’assistant à comprendre vos clients.</p>
                        <div>
                          <span className="flex items-center font-medium text-slate-800">
                            Comment vos clients le disent
                            <InfoTip label="Comment vos clients le disent">
                              Les mots de vos clients qui ne sont pas dans vos fiches. À gauche ce qu’ils disent, à droite ce que
                              l’assistant doit comprendre. Exemples : « pas cher » veut dire « moins de 500 € » ; « en famille » veut
                              dire « 4 personnes ou plus ».
                            </InfoTip>
                          </span>
                          <HintRulesEditor
                            value={row.hints}
                            example={hintsExample(row.type, row.examples, row.unit)}
                            maxChars={HINTS_MAX_CHARS}
                            inputClass={inputClass}
                            onChange={(hints) => update(row.id, { hints })}
                          />
                        </div>
                        {row.type === 'liste' && (
                          <div>
                            <span className="flex items-center font-medium text-slate-800">
                              Valeurs qui ne sont pas des produits
                              <InfoTip label="Valeurs qui ne sont pas des produits">
                                Les options, accessoires ou services vendus en plus : livraison, pose, garantie, assurance. L’assistant ne
                                les propose pas à la place d’un produit et ne les compte pas dans « le moins cher » ou un budget, sauf si le
                                client les demande.
                              </InfoTip>
                            </span>
                            <span className="mt-0.5 block text-slate-500">Options, accessoires ou services. Laissez vide si tout est un vrai produit.</span>
                            {row.examples.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Valeurs connues de ce champ">
                                {row.examples.map((value) => {
                                  const on = isSecondaryValue(row.secondary, value);
                                  return (
                                    <button
                                      key={value}
                                      type="button"
                                      aria-pressed={on}
                                      onClick={() => update(row.id, { secondary: toggleSecondaryValue(row.secondary, value) })}
                                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                        on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                                      }`}
                                    >
                                      {on ? '✓ ' : ''}
                                      {value}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            <input
                              className={`${inputClass} mt-1.5`}
                              value={row.secondary}
                              placeholder={row.examples.length > 0 ? 'Cliquez les valeurs ci-dessus, ou tapez-les séparées par des virgules' : 'Ex. : option, accessoire, service'}
                              aria-label="Valeurs qui ne sont pas des produits"
                              onChange={(e) => update(row.id, { secondary: e.target.value })}
                            />
                          </div>
                        )}
                      </div>
                    </details>
                  </td>
                </tr>,
              ])}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === 0 && <p className="text-sm text-slate-500">Aucun champ : les fiches restent cherchables par leur texte, sans filtre ni tri.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={rows.length >= CATALOG_FIELDS_MAX}
          onClick={() => setRows((prev) => [...prev, { id: nextRowId++, label: '', type: 'liste', unit: '', columns: '', examples: [], secondary: '', hints: '', helpOpen: false }])}
        >
          + Ajouter un champ
        </Button>
        <Button type="button" size="sm" onClick={submit} disabled={busy}>
          {busy ? 'Enregistrement...' : submitLabel}
        </Button>
        {templateOrganizationId && <SaveCatalogTemplateButton organizationId={templateOrganizationId} getFields={currentFields} />}
        {extraAction}
      </div>
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
