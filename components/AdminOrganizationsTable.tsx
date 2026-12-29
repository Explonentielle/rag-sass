'use client';

import { useMemo, useState } from 'react';
import { Badge, Card, Input, Select } from '@/components/ui/Card';
import { PageSizeButtons, ShowMore, useListTools } from '@/components/ListTools';

export interface AdminOrganizationRow {
  id: string;
  name: string;
  plan: string;
  createdAt: string;
  createdLabel: string;
  questions: number;
  unanswered: number;
  credits: number;
  supportAccess: boolean;
}

const SORTS = {
  recent: { label: 'Plus récentes', compare: (a, b) => b.createdAt.localeCompare(a.createdAt) },
  questions: { label: 'Plus de questions', compare: (a, b) => b.questions - a.questions },
  unanswered: { label: 'Plus de questions sans réponse', compare: (a, b) => b.unanswered - a.unanswered },
  credits: { label: 'Plus de crédits', compare: (a, b) => b.credits - a.credits },
} satisfies Record<string, { label: string; compare: (a: AdminOrganizationRow, b: AdminOrganizationRow) => number }>;

export default function AdminOrganizationsTable({ rows }: { rows: AdminOrganizationRow[] }) {
  const [query, setQuery] = useState('');
  const [plan, setPlan] = useState('all');
  const [sort, setSort] = useState<keyof typeof SORTS>('recent');
  const plans = useMemo(() => [...new Set(rows.map((r) => r.plan))], [rows]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => (plan === 'all' || r.plan === plan) && (!q || r.name.toLowerCase().includes(q))).sort(SORTS[sort].compare);
  }, [rows, query, plan, sort]);
  const tools = useListTools(filtered.map((r) => r.id), JSON.stringify([query, plan, sort]));

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(14rem,2fr)_auto_auto]">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une organisation…" aria-label="Rechercher une organisation" />
        <Select value={plan} onChange={(e) => setPlan(e.target.value)} aria-label="Filtrer par palier">
          <option value="all">Tous les paliers</option>
          {plans.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} aria-label="Trier">
          {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((key) => (
            <option key={key} value={key}>
              {SORTS[key].label}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-slate-600" role="status">
          {filtered.length.toLocaleString('fr-FR')} organisation{filtered.length > 1 ? 's' : ''}
        </span>
        {filtered.length > 25 && <PageSizeButtons tools={tools} noun="organisations" />}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2 font-semibold">Organisation</th>
              <th className="px-4 py-2 font-semibold">Palier</th>
              <th className="px-4 py-2 font-semibold">Créée le</th>
              <th className="px-4 py-2 text-right font-semibold">Questions</th>
              <th className="px-4 py-2 text-right font-semibold">Sans réponse</th>
              <th className="px-4 py-2 text-right font-semibold">Crédits</th>
              <th className="px-4 py-2 font-semibold">Support autorisé</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.slice(0, tools.visibleIds.length).map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5 font-medium text-slate-900">{r.name}</td>
                <td className="px-4 py-2.5 text-slate-600">{r.plan}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{r.createdLabel}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.questions.toLocaleString('fr-FR')}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.unanswered.toLocaleString('fr-FR')}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.credits.toLocaleString('fr-FR')}</td>
                <td className="px-4 py-2.5">{r.supportAccess ? <Badge tone="green">Oui</Badge> : <span className="text-slate-500">Non</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ShowMore tools={tools} total={filtered.length} />
      </Card>
    </div>
  );
}
