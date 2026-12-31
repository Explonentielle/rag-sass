// Tests pour les leads chauds en attente de coordonnées (H26) : jamais de mail sans elles, envoi dès qu'elles sont écrites.

import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { sendEmail } = await import('@/lib/email');
const { completePendingLeadContact, recordPendingLead } = await import('@/lib/agent/leadRecords');
const { decryptText } = await import('@/lib/crypto');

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
beforeEach(() => {
  vi.mocked(sendEmail).mockClear();
});

// Une seule table leads en mémoire : insert, lecture du dernier lead chaud, mise à jour des coordonnées.
function fakeClient() {
  const rows: Record<string, unknown>[] = [];
  const lookup = {
    eq: () => lookup,
    order: () => lookup,
    limit: () => lookup,
    maybeSingle: async () => ({ data: rows[rows.length - 1] ?? null, error: null }),
  };
  const client = {
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        rows.push({ id: `l${rows.length + 1}`, ...row });
        return { error: null };
      },
      select: () => lookup,
      update: (patch: Record<string, unknown>) => ({
        eq: async (_col: string, id: string) => {
          const row = rows.find((r) => r.id === id);
          if (row) Object.assign(row, patch);
          return { error: null };
        },
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient<Database>, rows };
}

const base = { chatbotId: 'c1', conversationId: 'v1' };

describe('leads chauds en attente de coordonnées', () => {
  it("envoie le mail et le webhook du lead dès que le visiteur écrit son email, une seule fois", async () => {
    const { client, rows } = fakeClient();
    const webhook = vi.fn(async () => {});
    await recordPendingLead(client, base, { summary: 'Japon à deux en avril', score: 'chaud' }, {});
    expect(sendEmail).not.toHaveBeenCalled();

    const params = { ...base, ownerEmail: 'owner@example.com', notifyWebhook: webhook, logCtx: {} };
    expect(await completePendingLeadContact(client, { ...params, visitorMessage: 'Très bien, merci' })).toBe(false);
    expect(await completePendingLeadContact(client, { ...params, visitorMessage: 'marie@exemple.fr' })).toBe(true);
    expect(await completePendingLeadContact(client, { ...params, visitorMessage: 'ou marie2@exemple.fr' })).toBe(false);

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Prospect qualifié (Chaud) sur votre widget Corpus.ai',
        body: expect.stringContaining('marie@exemple.fr'),
      })
    );
    expect(webhook).toHaveBeenCalledWith('lead.qualified', expect.objectContaining({ contact: 'marie@exemple.fr' }));
    expect(decryptText(rows[0].contact as string)).toBe('marie@exemple.fr');
  });

  it('transmet aussi un prospect tiède, avec son score, quand il laisse ses coordonnées ensuite (P6.33)', async () => {
    const { client } = fakeClient();
    await recordPendingLead(client, base, { summary: 'Bretagne en famille', score: 'tiede' }, {});
    expect(await completePendingLeadContact(client, { ...base, visitorMessage: '06 12 34 56 78', ownerEmail: 'owner@example.com', logCtx: {} })).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Prospect qualifié (Tiède) sur votre widget Corpus.ai' }));
  });

  it('complète la fiche sans mail quand le corpus n\'a pas d\'adresse de notification (P6.35)', async () => {
    const { client, rows } = fakeClient();
    const webhook = vi.fn(async () => {});
    await recordPendingLead(client, base, { summary: 'Bretagne en famille', score: 'tiede' }, {});
    expect(await completePendingLeadContact(client, { ...base, visitorMessage: 'marie@exemple.fr', ownerEmail: null, notifyWebhook: webhook, logCtx: {} })).toBe(true);
    expect(decryptText(rows[0].contact as string)).toBe('marie@exemple.fr');
    expect(webhook).toHaveBeenCalledTimes(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("n'envoie rien sans lead chaud en attente dans la conversation", async () => {
    const { client } = fakeClient();

    const sent = await completePendingLeadContact(client, { ...base, visitorMessage: 'marie@exemple.fr', ownerEmail: 'owner@example.com', logCtx: {} });

    expect(sent).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
