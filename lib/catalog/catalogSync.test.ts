// Tests pour lib/catalog/catalogSync.ts : mise à jour automatique d'un catalogue importé par adresse (roadmap V2 P3.26).

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => undefined) }));

const { hasImportInProgress, nextSyncFailureState, notifyPausedSyncs, recordSyncOutcome, runCatalogSyncStep, scheduleCatalogSyncs, syncJobInsert, syncSkipBeforeQueries } =
  await import('./catalogSync');
const { describeCatalogSync, describeLastSync } = await import('./catalogSyncText');
const { sendEmail } = await import('@/lib/email');
const { logInfo, logWarn } = await import('@/lib/logger');

const NOW = new Date('2026-12-23T05:00:00Z');
const URL_WITH_TOKEN = 'https://boutique.test/flux.xml?token=secret';

type Row = Record<string, unknown>;

function source(overrides: Row = {}): Row {
  return {
    chatbot_id: 'c1',
    organization_id: 'org1',
    url: URL_WITH_TOKEN,
    filename: 'flux.xml',
    sync_frequency: 'daily',
    remove_missing: true,
    read_product_pages: true,
    consecutive_failures: 0,
    paused_at: null,
    pause_notified_at: null,
    last_sync_at: null,
    last_sync_job_id: null,
    created_at: '2026-12-20T10:00:00Z',
    updated_at: '2026-12-20T10:00:00Z',
    organizations: { plan: 'pro' },
    chatbots: { name: 'Boutique' },
    ...overrides,
  };
}

/** Base simulée : filtres eq / in / is / not appliqués aux lignes, écritures relevées. */
function fakeDb(tables: Record<string, Row[]>, options: { failInsertFor?: string } = {}) {
  const calls: string[] = [];
  const inserted: { table: string; row: Row }[] = [];
  const updates: { table: string; row: Row; filter: [string, unknown] }[] = [];
  const admin = {
    auth: {
      admin: { getUserById: async (id: string) => ({ data: { user: { email: `${id}@exemple.test` } } }) },
    },
    from(table: string) {
      calls.push(table);
      let rows = [...(tables[table] ?? [])];
      const filterBy = (fn: (r: Row) => boolean) => {
        rows = rows.filter(fn);
        return builder;
      };
      const builder: Record<string, unknown> = {
        select: () => builder,
        order: () => builder,
        limit: () => builder,
        returns: () => builder,
        eq: (col: string, value: unknown) => filterBy((r) => r[col] === value),
        in: (col: string, values: unknown[]) => filterBy((r) => values.includes(r[col])),
        is: (col: string, value: unknown) => filterBy((r) => (r[col] ?? null) === value),
        not: (col: string, _op: string, value: unknown) => filterBy((r) => (r[col] ?? null) !== value),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
        insert: (row: Row) => ({
          select: () => ({
            single: async () => {
              if (options.failInsertFor && row.chatbot_id === options.failInsertFor) return { data: null, error: { message: 'refusé' } };
              inserted.push({ table, row });
              return { data: { id: `job-${inserted.length}` }, error: null };
            },
          }),
        }),
        update: (row: Row) => ({
          eq: async (col: string, value: unknown) => {
            updates.push({ table, row, filter: [col, value] });
            for (const r of tables[table] ?? []) if (r[col] === value) Object.assign(r, row);
            return { error: null };
          },
        }),
      };
      return builder;
    },
  };
  return { admin: admin as never, calls, inserted, updates };
}

describe('pure rules', () => {
  it('waits about a day between two automatic updates and keeps the catalogue plans', () => {
    expect(syncSkipBeforeQueries({ last_sync_at: null }, 'pro', NOW)).toBeNull();
    expect(syncSkipBeforeQueries({ last_sync_at: '2026-12-23T01:00:00Z' }, 'pro', NOW)).toBe('not_due');
    expect(syncSkipBeforeQueries({ last_sync_at: '2026-12-22T05:00:00Z' }, 'pme', NOW)).toBeNull();
    expect(syncSkipBeforeQueries({ last_sync_at: null }, 'solo', NOW)).toBe('plan');
    expect(syncSkipBeforeQueries({ last_sync_at: null }, null, NOW)).toBe('plan');
  });

  it('counts an import in progress, but not a file upload abandoned for more than an hour', () => {
    expect(hasImportInProgress([{ status: 'queued', created_at: '2026-12-01T00:00:00Z' }], NOW)).toBe(true);
    expect(hasImportInProgress([{ status: 'awaiting_confirmation', created_at: '2026-12-20T00:00:00Z' }], NOW)).toBe(true);
    expect(hasImportInProgress([{ status: 'awaiting_upload', created_at: '2026-12-23T04:30:00Z' }], NOW)).toBe(true);
    expect(hasImportInProgress([{ status: 'awaiting_upload', created_at: '2026-12-22T04:30:00Z' }], NOW)).toBe(false);
    expect(hasImportInProgress([{ status: 'done', created_at: '2026-12-23T04:30:00Z' }], NOW)).toBe(false);
  });

  it('reuses the options of the last import by address, and never waits for a field confirmation', () => {
    const insert = syncJobInsert(source() as never);
    expect(insert).toMatchObject({
      organization_id: 'org1',
      chatbot_id: 'c1',
      filename: 'flux.xml',
      file_format: 'xml',
      status: 'queued',
      remove_missing: true,
      read_product_pages: true,
      source_url: URL_WITH_TOKEN,
      auto_sync: true,
    });
    expect(insert?.storage_path.startsWith('org1/c1/imports/')).toBe(true);
    expect(syncJobInsert(source({ remove_missing: false, read_product_pages: false }) as never)).toMatchObject({ remove_missing: false, read_product_pages: false });
    expect(syncJobInsert(source({ filename: 'flux.bin' }) as never)).toBeNull();
  });

  it('pauses at the third consecutive failure only, and a success resets the counter', () => {
    expect(nextSyncFailureState(0, false, NOW)).toEqual({ consecutive_failures: 1 });
    expect(nextSyncFailureState(1, false, NOW)).toEqual({ consecutive_failures: 2 });
    expect(nextSyncFailureState(2, false, NOW)).toEqual({ consecutive_failures: 3, paused_at: NOW.toISOString(), pause_notified_at: null });
    expect(nextSyncFailureState(2, true, NOW)).toEqual({ consecutive_failures: 0 });
  });
});

describe('texts of the setting (screen and MCP)', () => {
  const done = { status: 'done' as const, created_at: '2026-12-23T05:00:00Z', finished_at: '2026-12-23T05:10:00Z', created_count: 2, updated_count: 5, removed_count: 1, error_message: null };

  it('gives the date and the counts, or the failure and its reason, without the address', () => {
    expect(describeLastSync(null)).toBe('aucune pour l’instant.');
    expect(describeLastSync(done)).toMatch(/^23\/12 \d\d:10, 2 ajoutés, 5 modifiés, 1 retirés\.$/);
    expect(describeLastSync({ ...done, status: 'error', error_message: 'Format non reconnu.' })).toContain('échec. Format non reconnu.');
    expect(describeCatalogSync({ sync_frequency: 'off', paused_at: null }, done)).toBe('désactivée');
    expect(describeCatalogSync({ sync_frequency: 'daily', paused_at: '2026-12-22T05:00:00Z' }, done)).toContain('en pause après 3 échecs');
    expect(describeCatalogSync({ sync_frequency: 'daily', paused_at: null }, done)).toMatch(/^tous les jours ; dernière : /);
  });
});

describe('scheduleCatalogSyncs', () => {
  beforeEach(() => {
    vi.mocked(logInfo).mockClear();
    vi.mocked(logWarn).mockClear();
  });

  it('does nothing beyond reading the sources when none is active', async () => {
    const db = fakeDb({ catalog_sources: [source({ sync_frequency: 'off' }), source({ chatbot_id: 'c2', paused_at: '2026-12-20T05:00:00Z' })] });
    const summary = await scheduleCatalogSyncs(db.admin, NOW);
    expect(summary).toEqual({ queued: 0, skipped: { not_due: 0, plan: 0, busy: 0, file_import: 0 }, failed: 0 });
    expect(db.calls).toEqual(['catalog_sources']);
    expect(db.inserted).toEqual([]);
  });

  it('queues one import per active source with the catalogue plan and no import in progress', async () => {
    const db = fakeDb({
      catalog_sources: [
        source({ chatbot_id: 'ok' }),
        source({ chatbot_id: 'solo', organizations: { plan: 'solo' } }),
        source({ chatbot_id: 'busy' }),
        source({ chatbot_id: 'file' }),
        source({ chatbot_id: 'today', last_sync_at: '2026-12-23T02:00:00Z' }),
      ],
      import_jobs: [
        { chatbot_id: 'busy', status: 'running', kind: 'catalog', created_at: '2026-12-23T04:00:00Z' },
        { chatbot_id: 'file', status: 'done', kind: 'catalog', source_url: null, created_at: '2026-12-22T10:00:00Z' },
        { chatbot_id: 'ok', status: 'done', kind: 'catalog', source_url: URL_WITH_TOKEN, created_at: '2026-12-22T05:00:00Z' },
      ],
    });
    const summary = await scheduleCatalogSyncs(db.admin, NOW);
    expect(summary).toEqual({ queued: 1, skipped: { not_due: 1, plan: 1, busy: 1, file_import: 1 }, failed: 0 });
    expect(db.inserted).toHaveLength(1);
    expect(db.inserted[0].row).toMatchObject({ chatbot_id: 'ok', auto_sync: true, source_url: URL_WITH_TOKEN, remove_missing: true });
    expect(db.updates).toEqual([
      { table: 'catalog_sources', row: { last_sync_at: NOW.toISOString(), last_sync_job_id: 'job-1', updated_at: NOW.toISOString() }, filter: ['chatbot_id', 'ok'] },
    ]);
  });

  it('keeps going after a source that fails, and never logs the feed address', async () => {
    const db = fakeDb({ catalog_sources: [source({ chatbot_id: 'broken' }), source({ chatbot_id: 'next' })] }, { failInsertFor: 'broken' });
    const summary = await scheduleCatalogSyncs(db.admin, NOW);
    expect(summary.failed).toBe(1);
    expect(summary.queued).toBe(1);
    expect(db.inserted.map((i) => i.row.chatbot_id)).toEqual(['next']);
    const logged = JSON.stringify([...vi.mocked(logInfo).mock.calls, ...vi.mocked(logWarn).mock.calls]);
    expect(logged).not.toContain('boutique.test');
    expect(logged).not.toContain('token');
  });
});

describe('failure counter, pause and email', () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockReset();
    vi.mocked(sendEmail).mockResolvedValue(undefined);
  });

  function world() {
    const sources = [source({ last_sync_job_id: 'j1' })];
    return fakeDb({
      catalog_sources: sources,
      import_jobs: [{ id: 'j1', chatbot_id: 'c1', error_message: 'Le flux n’a pas pu être récupéré à son adresse.' }],
      users_organizations: [
        { organization_id: 'org1', user_id: 'owner', role: 'owner' },
        { organization_id: 'org1', user_id: 'admin', role: 'admin' },
        { organization_id: 'org1', user_id: 'member', role: 'member' },
      ],
    });
  }

  it('sends the email at the third failure only, once, to owners and administrators', async () => {
    const db = world();
    const job = { id: 'j1', chatbot_id: 'c1' };

    await recordSyncOutcome(db.admin, job, false, NOW);
    await recordSyncOutcome(db.admin, job, false, NOW);
    expect(await notifyPausedSyncs(db.admin, NOW)).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    await recordSyncOutcome(db.admin, job, false, NOW);
    expect(await notifyPausedSyncs(db.admin, NOW)).toBe(1);
    expect(vi.mocked(sendEmail).mock.calls.map(([p]) => p.to)).toEqual(['owner@exemple.test', 'admin@exemple.test']);
    expect(vi.mocked(sendEmail).mock.calls[0][0].body).toContain('Le flux n’a pas pu être récupéré');
    expect(vi.mocked(sendEmail).mock.calls[0][0].body).not.toContain('boutique.test');

    expect(await notifyPausedSyncs(db.admin, NOW)).toBe(0);
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it('resets the counter after a success, and ignores the outcome of a job that is no longer the current one', async () => {
    const db = world();
    await recordSyncOutcome(db.admin, { id: 'j1', chatbot_id: 'c1' }, false, NOW);
    await recordSyncOutcome(db.admin, { id: 'j1', chatbot_id: 'c1' }, false, NOW);
    await recordSyncOutcome(db.admin, { id: 'j1', chatbot_id: 'c1' }, true, NOW);
    expect(db.updates.at(-1)?.row).toMatchObject({ consecutive_failures: 0 });

    const before = db.updates.length;
    await recordSyncOutcome(db.admin, { id: 'old-job', chatbot_id: 'c1' }, false, NOW);
    expect(db.updates).toHaveLength(before);
  });

  it('retries the email at the next run when none could be sent', async () => {
    const db = fakeDb({
      catalog_sources: [source({ paused_at: '2026-12-22T09:00:00Z', consecutive_failures: 3 })],
      users_organizations: [{ organization_id: 'org1', user_id: 'owner', role: 'owner' }],
    });
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error('Resend indisponible'));
    expect(await notifyPausedSyncs(db.admin, NOW)).toBe(0);
    expect(await notifyPausedSyncs(db.admin, NOW)).toBe(1);
  });

  it('never throws from the cron step, so the web pages are still refreshed', async () => {
    const admin = {
      from: () => {
        throw new Error('relation "catalog_sources" does not exist');
      },
    } as never;
    const summary = await runCatalogSyncStep(admin, NOW);
    expect(summary.error).toContain('catalog_sources');
    expect(summary.queued).toBe(0);
  });
});
