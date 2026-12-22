import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
const { hitMcpRate, recordMcpWrite } = await import('./writeJournal');

const rpcClient = (result: { data: unknown; error: { message: string } | null } | Error) =>
  ({
    rpc: async () => {
      if (result instanceof Error) throw result;
      return result;
    },
  }) as never;

describe('hitMcpRate', () => {
  it('follows the shared counter of the database', async () => {
    expect(await hitMcpRate(rpcClient({ data: [{ allowed: true, retry_after: 40 }], error: null }), 'k1', 'write', 120)).toEqual({ allowed: true });
    expect(await hitMcpRate(rpcClient({ data: [{ allowed: false, retry_after: 17 }], error: null }), 'k1', 'write', 120)).toEqual({
      allowed: false,
      retryAfterSeconds: 17,
    });
  });

  it('falls back to the in-memory counter when the database does not answer, never blocking the tool', async () => {
    expect((await hitMcpRate(rpcClient({ data: null, error: { message: 'down' } }), 'k-down', 'search', 300)).allowed).toBe(true);
    expect((await hitMcpRate(rpcClient(new Error('network')), 'k-down2', 'search', 300)).allowed).toBe(true);
  });
});

describe('recordMcpWrite', () => {
  it('stores the write with its key, corpus, summary and previous value', async () => {
    const rows: unknown[] = [];
    const admin = { from: () => ({ insert: async (row: unknown) => (rows.push(row), { error: null }) }) } as never;
    await recordMcpWrite(admin, { organizationId: 'org1', keyId: 'k1' }, {
      tool: 'set_behavior',
      chatbotId: 'c1',
      summary: 'Corpus « Contrats »',
      previous: { kind: 'behavior', systemPrompt: 'Ancien' },
    });
    expect(rows).toEqual([
      {
        organization_id: 'org1',
        api_key_id: 'k1',
        chatbot_id: 'c1',
        tool: 'set_behavior',
        target_id: null,
        summary: 'Corpus « Contrats »',
        previous: { kind: 'behavior', systemPrompt: 'Ancien' },
      },
    ]);
  });

  it('never throws when the journal cannot be written', async () => {
    const admin = {
      from: () => ({
        insert: async () => {
          throw new Error('down');
        },
      }),
    } as never;
    await expect(recordMcpWrite(admin, { organizationId: 'org1', keyId: 'k1' }, { tool: 'add_document', summary: 'x' })).resolves.toBeUndefined();
  });
});
