// Lecture de la liste des conversations du tableau de bord (roadmap V2 P6.44) : au-delà de 1 000 lignes, titre et coordonnées.

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { encryptText } from '@/lib/crypto';
import { listAllConversationsForChatbot } from './conversations';

beforeAll(() => {
  process.env.CONVERSATION_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
});

function clientWith(total: number) {
  const urls: URL[] = [];
  const row = (i: number) => ({
    id: `c${i}`,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    user_id: null,
    visitor_id: `v${i}`,
    deleted_at: null,
    messages: i === 1 ? [] : [{ content: encryptText(`Question ${i}`) }],
    leads: i === 0 ? [{ contact: encryptText('') }, { contact: encryptText('marie@exemple.fr') }] : [],
  });
  const fetchPage = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/conversation_files')) return Response.json([]);
    urls.push(url);
    const from = Number(url.searchParams.get('offset') ?? 0);
    const size = Number(url.searchParams.get('limit'));
    return Response.json(Array.from({ length: Math.max(0, Math.min(size, total - from)) }, (_, i) => row(from + i)));
  });
  return { client: createClient<Database>('http://base.test', 'cle', { global: { fetch: fetchPage } }), urls };
}

describe('listAllConversationsForChatbot', () => {
  it('lit toutes les pages, avec le premier message et les coordonnées de chacune', async () => {
    const { client, urls } = clientWith(2300);
    const list = await listAllConversationsForChatbot(client, 'bot');
    expect(list).toHaveLength(2300);
    expect(urls.map((u) => u.searchParams.get('offset'))).toEqual(['0', '1000', '2000']);
    expect(urls[0].searchParams.get('messages.limit')).toBe('1');
    expect(urls[0].searchParams.get('messages.role')).toBe('eq.user');
    expect(list[0]).toMatchObject({ title: 'Question 0', contact: 'marie@exemple.fr' });
    expect(list[1]).toMatchObject({ title: null, contact: null });
    expect(list[2299].title).toBe('Question 2299');
  });

  it('s’arrête à 5 000 conversations', async () => {
    const { client, urls } = clientWith(9000);
    expect(await listAllConversationsForChatbot(client, 'bot')).toHaveLength(5000);
    expect(urls).toHaveLength(5);
  });
});
