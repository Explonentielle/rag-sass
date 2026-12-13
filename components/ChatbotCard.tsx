'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { IconBadge, ICONS } from '@/components/icons';

// Plain next/link prefetches this page in the background as soon as the
// card scrolls into view, so by the time it's clicked the navigation is
// often instant — too fast for app/dashboard/loading.tsx to ever actually
// flash, which left clicks feeling unresponsive even though nothing was
// wrong. useTransition's pending state covers the click itself (including
// the brief moment even a prefetched navigation still takes to commit),
// so this spinner shows precisely as long as the click is doing something,
// never longer and never not at all.
export default function ChatbotCard({
  id,
  name,
  createdAt,
  icon = ICONS.chat,
  href,
  kindLabel,
  detail,
}: {
  id: string;
  name: string;
  createdAt: string;
  icon?: React.ReactNode;
  href?: string;
  /** Type du corpus (Site web, Équipe...), affiché en badge. */
  kindLabel?: string;
  /** Précision sur le type, ex. le format d'un analyseur. */
  detail?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => router.push(href ?? `/dashboard/chatbots/${id}`))}
      className="block w-full text-left"
    >
      <Card className="relative p-5 transition-colors hover:border-slate-900">
        {isPending && (
          <div className="absolute inset-0 animate-pulse rounded-2xl bg-white/60" role="status" aria-label="Chargement" />
        )}
        <div className="mb-3 flex items-start justify-between gap-2">
          <IconBadge size="sm" spacing="">
            {icon}
          </IconBadge>
          {kindLabel && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {kindLabel}
            </span>
          )}
        </div>
        <p className="truncate font-display text-lg font-bold tracking-[-0.02em] text-slate-900" title={name}>
          {name}
        </p>
        <p className="mt-1 text-xs text-slate-600">
          {detail ? `${detail} · ` : ''}Créé le {new Date(createdAt).toLocaleDateString('fr-FR')}
        </p>
      </Card>
    </button>
  );
}
