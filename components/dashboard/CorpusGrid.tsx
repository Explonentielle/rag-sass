'use client';

import { useMemo, useState } from 'react';
import CorpusCard from '@/components/dashboard/CorpusCard';
import { Input, Select } from '@/components/ui/Card';
import { matchesName, sortCorpora, type CorpusCardData, type CorpusSort } from '@/lib/dashboard/corpusCards';

// En dessous, tout se voit d'un coup d'œil : pas d'outils.
const TOOLS_FROM = 7;

/** Cartes de la page Corpus, avec recherche et tri quand elles sont nombreuses. */
export default function CorpusGrid({ corpora }: { corpora: CorpusCardData[] }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CorpusSort>('questions');
  const shown = useMemo(() => sortCorpora(corpora.filter((c) => matchesName(c.name, query)), sort), [corpora, query, sort]);

  return (
    <div className="space-y-6">
      {corpora.length >= TOOLS_FROM && (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un corpus" aria-label="Rechercher un corpus" />
          <Select value={sort} onChange={(e) => setSort(e.target.value as CorpusSort)} aria-label="Trier les corpus">
            <option value="questions">Les plus sollicités</option>
            <option value="recent">Les plus récents</option>
            <option value="unanswered">Le plus de questions sans réponse</option>
          </Select>
        </div>
      )}
      {shown.length === 0 ? (
        <p role="status" className="rounded-2xl bg-slate-50 p-8 text-slate-600">Aucun corpus ne porte ce nom.</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <CorpusCard key={c.id} corpus={c} />
          ))}
        </div>
      )}
    </div>
  );
}
