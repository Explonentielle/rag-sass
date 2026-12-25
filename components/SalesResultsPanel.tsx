import { Card } from '@/components/ui/Card';
import { StatTile } from '@/components/ChatbotStatsPanel';
import type { SalesResults } from '@/lib/chat/productStats';

const fr = (n: number) => n.toLocaleString('fr-FR');

/** Ce que le widget rapporte au client (roadmap V2 P6.34), en tête des statistiques d'un corpus public. */
export default function SalesResultsPanel({ results, conversations }: { results: SalesResults; conversations: number | null }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Conversations" value={conversations === null ? '–' : fr(conversations)} />
        <StatTile label="Produits proposés" value={fr(results.shown)} hint="cartes affichées dans les réponses" />
        <StatTile label="Clics vers vos fiches" value={fr(results.clicks)} />
        <StatTile label="Coordonnées laissées" value={results.contacts === null ? '–' : fr(results.contacts)} hint="email ou téléphone" />
      </div>
      <Card className="p-4">
        <p className="text-sm font-medium text-slate-900">Produits qui intéressent le plus</p>
        {results.top.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Aucun produit proposé pour l’instant. Le suivi compte les cartes produit du widget (palier PME, fiches avec un lien ou une image).
          </p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Produit</th>
                <th className="pb-2 pl-3 text-right font-medium">Proposé</th>
                <th className="pb-2 pl-3 text-right font-medium">Clics</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.top.map((p) => (
                <tr key={p.product}>
                  <td className="break-words py-2 text-slate-700">{p.product}</td>
                  <td className="py-2 pl-3 text-right tabular-nums text-slate-600">{fr(p.shown)}</td>
                  <td className="py-2 pl-3 text-right font-semibold tabular-nums text-slate-900">{fr(p.clicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
