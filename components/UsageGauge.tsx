import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { PLAN_LABELS, PLAN_LIMITS, PLAN_STORAGE_LIMITS, PLAN_TRANSCRIPTION_MINUTES } from '@/lib/billing/plans';
import { formatBytes, formatCredits, usagePercent } from '@/lib/billing/credits';
import type { OrgOverageMode, OrgPlan } from '@/types/database';

function Bar({ percent, over }: { percent: number; over: boolean }) {
  return (
    <div
      className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all ${over ? 'bg-danger-500' : percent >= 80 ? 'bg-brass-500' : 'bg-brand-600'}`}
        style={{ width: `${Math.max(percent, percent > 0 ? 2 : 0)}%` }}
      />
    </div>
  );
}

// Consommation du mois (docs/roadmap.md item 81) : crédits, et minutes de
// transcription pour les paliers qui en incluent.
export default function UsageGauge({
  plan,
  credits,
  transcriptionMinutes,
  overageMode,
  overageChargedCents = 0,
  compact = false,
  storageBytes,
}: {
  plan: OrgPlan;
  credits: number;
  transcriptionMinutes: number;
  overageMode: OrgOverageMode;
  overageChargedCents?: number;
  compact?: boolean;
  /** Espace occupé par les originaux (item 100) ; non affiché si absent. */
  storageBytes?: number;
}) {
  const storageLimit = PLAN_STORAGE_LIMITS[plan];
  const storagePercent = storageBytes === undefined ? null : usagePercent(storageBytes, storageLimit);
  const limit = PLAN_LIMITS[plan];
  const percent = usagePercent(credits, limit);
  const over = limit !== null && credits >= limit;
  const minutesIncluded = PLAN_TRANSCRIPTION_MINUTES[plan];
  const minutesPercent = usagePercent(transcriptionMinutes, minutesIncluded);

  const planBadge = (
    <span className="flex-shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
      Palier {PLAN_LABELS[plan]}
    </span>
  );

  // En mode compact (accueil), l'en-tête reprend exactement celui des Panel
  // (app/dashboard/page.tsx) : titre et lien sur une seule ligne, hors de la
  // Card, pour que la carte démarre à la même hauteur que sa voisine. Le palier
  // passe dans la carte, sinon l'en-tête déborde sur deux lignes.
  const header = compact ? (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-semibold text-slate-900">Crédits ce mois-ci</h2>
      <Link href="/dashboard/plan" className="text-sm font-medium text-brand-700 hover:text-brand-800">
        Changer de palier →
      </Link>
    </div>
  ) : (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Crédits ce mois-ci</span>
        {planBadge}
      </div>
      <Link href="/dashboard/plan" className="text-xs font-medium text-brand-700 hover:text-brand-800">
        Changer de palier →
      </Link>
    </div>
  );

  return (
    <div className={compact ? 'flex h-full flex-col gap-3' : undefined}>
      {compact && header}
      <Card className={`p-5 ${compact ? 'flex-1' : ''}`}>
        {!compact && header}

        <div className={`${compact ? '' : 'mt-2'} flex items-baseline justify-between gap-3`}>
          <p className="text-2xl font-semibold tabular-nums text-slate-900">
            {formatCredits(credits)}
            {limit !== null && (
              <span className="text-base font-normal text-slate-500"> / {limit.toLocaleString('fr-FR')}</span>
            )}
          </p>
          {compact && planBadge}
        </div>
        {percent !== null ? <Bar percent={percent} over={over} /> : null}

        {!compact && (
          <p className="mt-2 text-xs text-slate-500">
            1 crédit couvre environ 2,5 questions courantes. Les questions sur de longs documents, l&apos;analyse et
            l&apos;indexation assistée de documents en consomment davantage.
          </p>
        )}

        {over && (
          <p className="mt-2 text-xs font-medium text-danger-700">
            {overageMode === 'block'
              ? "Quota atteint : vos assistants ne répondent plus jusqu'au mois prochain. Changez de palier ou activez le débit automatique."
              : 'Quota dépassé : vos assistants continuent, les crédits supplémentaires sont facturés 2 € HT les 100.'}
          </p>
        )}
        {!over && percent !== null && percent >= 80 && (
          <p className="mt-2 text-xs font-medium text-brass-700">Plus de 80 % du quota utilisé ce mois-ci.</p>
        )}
        {overageChargedCents > 0 && (
          <p className="mt-1 text-xs text-slate-500">
            Débité ce mois-ci pour le dépassement : {(overageChargedCents / 100).toFixed(2)} €
          </p>
        )}
        {limit === null && <p className="mt-2 text-xs text-slate-500">Palier Métier : volume sur devis, pas de limite fixe.</p>}

        {minutesIncluded !== 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-slate-600">Transcription audio</span>
              <span className="tabular-nums text-slate-900">
                {transcriptionMinutes} min{minutesIncluded !== null ? ` / ${minutesIncluded}` : ''}
              </span>
            </div>
            {minutesPercent !== null && <Bar percent={minutesPercent} over={minutesPercent >= 100} />}
          </div>
        )}

        {storageBytes !== undefined && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-slate-600">Stockage des documents</span>
              <span className="tabular-nums text-slate-900">
                {formatBytes(storageBytes)}
                {storageLimit !== null ? ` / ${formatBytes(storageLimit)}` : ''}
              </span>
            </div>
            {storagePercent !== null && <Bar percent={storagePercent} over={storagePercent >= 100} />}
            {storagePercent !== null && storagePercent >= 100 && (
              <p className="mt-2 text-xs font-medium text-danger-700">
                Espace plein : supprimez des documents ou changez de palier pour en envoyer d&apos;autres.
              </p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
