import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseTasksFromText } from '@/lib/ai/openai';
import { TASK_TEXT_MAX } from '@/lib/tasks/taskInput';
import { TASK_TIME_ZONE, todayInParis } from '@/lib/tasks/taskDates';
import { logWarn } from '@/lib/logger';
import { getCurrentOrg } from '@/lib/org';
import { recordUsageEvent } from '@/lib/billing/usage';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';

// Transforme un texte écrit ou dicté en tâches à relire avant
// enregistrement. N'écrit rien en base.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'Décrivez au moins une action.' }, { status: 400 });
  }
  if (text.length > TASK_TEXT_MAX) {
    return NextResponse.json(
      { error: `Texte trop long (${TASK_TEXT_MAX} caractères au maximum).` },
      { status: 400 }
    );
  }

  const now = new Date();
  const weekday = new Intl.DateTimeFormat('fr-FR', { timeZone: TASK_TIME_ZONE, weekday: 'long' }).format(now);
  const time = new Intl.DateTimeFormat('fr-FR', {
    timeZone: TASK_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  const org = await getCurrentOrg();
  const { parsed, usage } = await withUsageMeter(async () => ({
    parsed: await parseTasksFromText(text, { date: todayInParis(now), weekday, time }),
    usage: currentUsage(),
  }));
  if (org) {
    await recordUsageEvent({ organizationId: org.id, chatbotId: null, kind: 'tasks', usage });
  }
  if (parsed === null) {
    logWarn('task.parse_failed', { userId: user.id });
    // L'analyse a échoué : on propose le texte tel quel comme titre, pour
    // que l'utilisateur ne perde pas ce qu'il a saisi.
    return NextResponse.json({ tasks: [], understood: null, question: null, fallback: true });
  }
  return NextResponse.json({ ...parsed, fallback: false });
}
