// Tests pour lib/agent/leadRecords.ts : prospects du widget enregistrés, chiffrés, puis relus pour l'onglet Leads.

import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { listLeads, withLeadRecording } from './leadRecords';

// Clé de test générée ici : ne lit jamais la vraie CONVERSATION_ENCRYPTION_KEY.
const ENV_VAR = 'CONVERSATION_ENCRYPTION_KEY';
const originalValue = process.env[ENV_VAR];
beforeAll(() => {
  process.env[ENV_VAR] = randomBytes(32).toString('base64');
});
afterAll(() => {
  if (originalValue === undefined) delete process.env[ENV_VAR];
  else process.env[ENV_VAR] = originalValue;
});

function fakeClient(insertError: { message: string } | null = null) {
  const rows: Record<string, unknown>[] = [];
  const client = {
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        if (!insertError) rows.push({ id: `l${rows.length + 1}`, created_at: '2026-12-14T10:00:00Z', ...row });
        return { error: insertError };
      },
      select: () => ({
        eq: () => ({ order: () => ({ limit: async () => ({ data: [...rows].reverse(), error: null }) }) }),
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient<Database>, rows };
}

describe('withLeadRecording', () => {
  it('stores a qualified lead encrypted, then hands it to the webhook', async () => {
    const { client, rows } = fakeClient();
    const webhook = vi.fn(async () => {});
    const notify = withLeadRecording(client, { chatbotId: 'c1', conversationId: 'v1' }, webhook, {});

    await notify('lead.qualified', { score: 'chaud', summary: 'Cloison de 12 m²', contact: 'marie@exemple.fr' });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ chatbot_id: 'c1', conversation_id: 'v1', kind: 'qualified', score: 'chaud' });
    expect(rows[0].contact).not.toContain('marie');
    expect(webhook).toHaveBeenCalledWith('lead.qualified', expect.objectContaining({ contact: 'marie@exemple.fr' }));

    const leads = await listLeads(client, 'c1');
    expect(leads?.[0]).toMatchObject({ kind: 'qualified', score: 'chaud', summary: 'Cloison de 12 m²', contact: 'marie@exemple.fr' });
  });

  it('records a callback request without a score, and still notifies when the record fails', async () => {
    const ok = fakeClient();
    await withLeadRecording(ok.client, { chatbotId: 'c1', conversationId: 'v1' }, undefined, {})('contact.requested', {
      summary: 'Rappel demain',
      contact: '06 12 34 56 78',
    });
    expect(ok.rows[0]).toMatchObject({ kind: 'callback', score: null });

    const failing = fakeClient({ message: 'relation "leads" does not exist' });
    const webhook = vi.fn(async () => {});
    await withLeadRecording(failing.client, { chatbotId: 'c1', conversationId: 'v1' }, webhook, {})('contact.requested', {
      summary: 'x',
      contact: 'y',
    });
    expect(webhook).toHaveBeenCalledTimes(1);
  });
});
