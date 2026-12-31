// Tests pour lib/agent/leadRecords.ts : prospects du widget enregistrés, chiffrés, puis relus pour l'onglet Leads.

import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { encryptText } from '@/lib/crypto';
import { hasQualifiedLead, listLeads, listRecentLeads, withLeadRecording } from './leadRecords';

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

describe('hasQualifiedLead', () => {
  function countClient(result: { count: number | null; error: { message: string } | null }) {
    const filters: [string, unknown][] = [];
    const query = {
      eq: (column: string, value: unknown) => {
        filters.push([column, value]);
        return filters.length === 3 ? Promise.resolve(result) : query;
      },
    };
    const client = { from: () => ({ select: () => query }) } as unknown as SupabaseClient<Database>;
    return { client, filters };
  }

  it('is true once the conversation has a qualified lead', async () => {
    const { client, filters } = countClient({ count: 1, error: null });
    expect(await hasQualifiedLead(client, 'c1', 'v1')).toBe(true);
    expect(filters).toEqual([['chatbot_id', 'c1'], ['conversation_id', 'v1'], ['kind', 'qualified']]);
  });

  it('is false without one, and when the check fails (qualification stays possible)', async () => {
    expect(await hasQualifiedLead(countClient({ count: 0, error: null }).client, 'c1', 'v1')).toBe(false);
    expect(await hasQualifiedLead(countClient({ count: null, error: { message: 'boom' } }).client, 'c1', 'v1')).toBe(false);
  });
});

describe('listRecentLeads', () => {
  function client(error: { message: string } | null = null) {
    const row = () => ({ id: 'l1', chatbot_id: 'c2', kind: 'qualified', score: 'tiede', summary: encryptText('Vélo pour enfant'), contact: encryptText(''), created_at: '2026-12-30T10:00:00Z' });
    const inFilter = vi.fn(() => ({
      order: () => ({ limit: async () => ({ data: error ? null : [row()], error }) }),
      gte: async () => ({ count: 4, error: null }),
    }));
    return { db: { from: () => ({ select: () => ({ in: inFilter }) }) } as unknown as SupabaseClient<Database>, inFilter };
  }

  it('reads the latest leads of the given corpora, decrypted, with the count of the period', async () => {
    const { db, inFilter } = client();
    const result = await listRecentLeads(db, ['c1', 'c2'], '2026-12-24T00:00:00Z', 5);
    expect(inFilter).toHaveBeenCalledWith('chatbot_id', ['c1', 'c2']);
    expect(result).toMatchObject({ countSince: 4, leads: [{ chatbotId: 'c2', summary: 'Vélo pour enfant', contact: '', score: 'tiede' }] });
  });

  it('asks nothing without corpus, and gives null when the read fails', async () => {
    const empty = client();
    expect(await listRecentLeads(empty.db, [], '2026-12-24T00:00:00Z', 5)).toEqual({ leads: [], countSince: 0 });
    expect(empty.inFilter).not.toHaveBeenCalled();
    expect(await listRecentLeads(client({ message: 'panne' }).db, ['c1'], '2026-12-24T00:00:00Z', 5)).toBeNull();
  });
});
