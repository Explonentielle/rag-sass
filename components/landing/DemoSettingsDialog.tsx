'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import type { DemoSettings } from '@/lib/landing/demoSettings';
import type { DemoProductGroup } from '@/lib/landing/demoCatalogs';

type Tab = 'catalogue' | 'comportement' | 'criteres' | 'options';

const TABS: { id: Tab; label: string }[] = [
  { id: 'catalogue', label: 'Catalogue' },
  { id: 'comportement', label: 'Comportement' },
  { id: 'criteres', label: 'Critères de recherche' },
  { id: 'options', label: 'Options' },
];

// Réglages d'une démo en lecture seule : ce qu'il a fallu régler pour obtenir les réponses du widget.
export default function DemoSettingsDialog({
  botName,
  settings,
  groups,
}: {
  botName: string;
  settings: DemoSettings;
  groups: DemoProductGroup[];
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('catalogue');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-700 hover:text-brand-900 hover:underline"
      >
        Voir les réglages et le catalogue de ce bot
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        eyebrow="Démo en lecture seule"
        title={`Comment ${botName} est réglé`}
        description="Ces réglages sont lus en direct sur le corpus de démonstration. Dans votre espace, vous les modifiez depuis le dashboard, onglet par onglet."
      >
        <div className="px-5 pb-6 pt-4 sm:px-7">
          <div role="tablist" aria-label="Réglages" className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  tab === t.id ? 'bg-night-950 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="mt-4 max-h-[60vh] overflow-y-auto pr-1">
            {tab === 'catalogue' && (
              <div className="space-y-5">
                <p className="text-sm text-slate-600">
                  {settings.productCount} fiches importées depuis un fichier CSV, et {settings.guides.length} documents rédigés (guides,
                  conditions, fiches techniques). Cliquez un produit pour voir sa fiche, puis posez une question au bot à son sujet.
                </p>
                {groups.map((g) => (
                  <section key={g.label}>
                    <h3 className="text-sm font-semibold capitalize text-slate-900">
                      {g.label} <span className="font-normal text-slate-500">({g.products.length})</span>
                    </h3>
                    <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                      {g.products.map((p) => (
                        <li key={p.href} className="flex items-baseline justify-between gap-3 text-sm">
                          <Link href={p.href} target="_blank" className="truncate text-brand-700 hover:underline">
                            {p.name}
                          </Link>
                          <span className="flex-shrink-0 text-slate-500">{p.price}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
                {settings.guides.length > 0 && (
                  <section>
                    <h3 className="text-sm font-semibold text-slate-900">Documents rédigés</h3>
                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                      {settings.guides.map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {tab === 'comportement' && (
              <div>
                <p className="text-sm text-slate-600">
                  Le comportement (ou pré-prompt) : les consignes que le bot suit pour chaque réponse, en plus des règles communes à tous
                  les corpus (répondre seulement d’après les documents, refuser les questions hors sujet).
                </p>
                <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 font-sans text-sm leading-relaxed text-slate-800">
                  {settings.behavior}
                </pre>
              </div>
            )}

            {tab === 'criteres' && (
              <div>
                <p className="text-sm text-slate-600">
                  Les colonnes du catalogue que le bot sait filtrer et trier : c’est ce qui lui permet de répondre « moins de 2 000 € en
                  février en Asie » sur tout le catalogue, et pas seulement sur quelques extraits.
                </p>
                <table className="mt-3 w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Critère</th>
                      <th className="px-3 py-2 font-semibold">Type</th>
                      <th className="px-3 py-2 font-semibold">Exemples de valeurs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {settings.fields.map((f) => (
                      <tr key={f.label}>
                        <td className="px-3 py-2 font-medium text-slate-900">{f.label}</td>
                        <td className="px-3 py-2 text-slate-600">{f.type}</td>
                        <td className="px-3 py-2 text-slate-600">{f.examples.join(', ') || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'options' && (
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white text-sm">
                {settings.options.map((o) => (
                  <li key={o.label} className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <span className="text-slate-800">{o.label}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        o.on ? 'bg-success-50 text-success-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {o.on ? 'Activé' : 'Désactivé'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Dialog>
    </>
  );
}
