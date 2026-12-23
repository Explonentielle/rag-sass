'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CATALOG_FIELDS_MAX, FIELD_TYPE_LABELS, FIELD_TYPES, HINTS_MAX_CHARS } from '@/lib/catalog/catalogFields';
import { catalogTemplateChoices, type CatalogTemplateSummary } from '@/lib/catalog/catalogTemplates';
import SaveCatalogTemplateButton from '@/components/SaveCatalogTemplateButton';
import type { CatalogField, CatalogFieldType } from '@/types/database';
import { hintsExample, isSecondaryValue, toggleSecondaryValue } from '@/lib/catalog/fieldHelp';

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
                <th className="pb-1 pr-2 font-medium">Champ</th>
                <th className="pb-1 pr-2 font-medium">Type</th>
                <th className="pb-1 pr-2 font-medium">Unité</th>
                <th className="pb-1 pr-2 font-medium">Colonnes reconnues</th>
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
                    <details className="text-xs text-slate-500" open={!!(row.hints || row.secondary)}>
                      <summary className="cursor-pointer">
                        Aider le bot à comprendre les questions{row.label ? ` sur « ${row.label} »` : ''} (facultatif)
                      </summary>
                      <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="text-slate-600">
                          Ces réglages ne changent pas vos fiches : ils aident seulement le bot à traduire les mots d’un client en critères de
                          recherche. Laissez vide si ce n’est pas utile.
                        </p>
                        <label className="block">
                          <span className="font-medium text-slate-800">Comment vos clients le disent</span>
                          <span className="mt-0.5 block text-slate-500">
                            Ce qu’un client écrit, deux-points, ce que le bot doit en comprendre. Séparez plusieurs règles par un point-virgule.
                          </span>
                          <input
                            className={`${inputClass} mt-1`}
                            value={row.hints}
                            maxLength={HINTS_MAX_CHARS}
                            placeholder={`Ex. : ${hintsExample(row.type, row.examples, row.unit)}`}
                            onChange={(e) => update(row.id, { hints: e.target.value })}
                          />
                        </label>
                        {row.type === 'liste' && (
                          <div>
                            <span className="font-medium text-slate-800">Valeurs qui ne sont pas des produits</span>
                            <span className="mt-0.5 block text-slate-500">
                              Les options, accessoires ou services vendus en plus d’un produit. Le bot ne les propose pas à la place d’un produit et
                              ne les compte pas dans « le moins cher », un budget ou un nombre de produits, sauf si le client les demande. Laissez
                              vide si toutes les valeurs sont de vrais produits.
                            </span>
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
          onClick={() => setRows((prev) => [...prev, { id: nextRowId++, label: '', type: 'liste', unit: '', columns: '', examples: [], secondary: '', hints: '' }])}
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
