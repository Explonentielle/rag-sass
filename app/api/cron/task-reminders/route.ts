import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { sendTaskReminders } from '@/lib/tasks/taskReminders';
import { sendDueScheduledEmails } from '@/lib/documents/generatedDocuments';
import { logError } from '@/lib/logger';

// Voir le commentaire équivalent dans app/api/cron/purge-conversations/
// route.ts : forcer le mode dynamique évite que Next.js optimise cette route
// statiquement et ne l'exécute qu'au build.
export const dynamic = 'force-dynamic';

// Planifié une fois par jour par vercel.json (limite du plan Vercel gratuit).
// Pour respecter l'heure des rappels, appeler aussi cette route toutes les 5
// à 15 minutes depuis un planificateur externe (voir docs/deployment.md) :
// elle est idempotente. Refuse tout appel si CRON_SECRET n'est pas défini,
// puisqu'elle est alors appelable depuis l'extérieur.
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected || request.headers.get('authorization') !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  }

  try {
    const admin = getAdminClient();
    // Même passage fréquent pour les documents dont l'envoi est planifié.
    const result = { ...(await sendTaskReminders(admin)), documents: await sendDueScheduledEmails(admin) };
    return NextResponse.json(result);
  } catch (err) {
    logError('cron.task_reminders_failed', { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: 'Échec de l’envoi des rappels.' }, { status: 500 });
  }
}
