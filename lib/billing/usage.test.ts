// Tests pour lib/billing/usage.ts, checkQuota uniquement (docs/roadmap.md items
// 17/36/81). Le quota se compte en crédits, lus par la fonction SQL
// org_usage_totals : le faux client Supabase ne simule que cet appel rpc.

import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { checkQuota } from './usage';

function fakeSupabaseWithCredits(credits: number): SupabaseClient<Database> {
  return {
    rpc: async () => ({ data: [{ credits, transcription_seconds: 0 }], error: null }),
  } as unknown as SupabaseClient<Database>;
}

describe('checkQuota', () => {
  it('blocks in "block" mode once the plan limit is reached', async () => {
    const supabase = fakeSupabaseWithCredits(400);
    const result = await checkQuota(supabase, {
      organizationId: 'org-1',
      plan: 'solo',
      overageMode: 'block',
    });
    expect(result).toEqual({ blocked: true, creditsThisMonth: 400 });
  });

  it('does not block in "block" mode below the plan limit', async () => {
    const supabase = fakeSupabaseWithCredits(399);
    const result = await checkQuota(supabase, {
      organizationId: 'org-1',
      plan: 'solo',
      overageMode: 'block',
    });
    expect(result.blocked).toBe(false);
  });

  it('never blocks in "auto_bill" mode even far above the limit', async () => {
    const supabase = fakeSupabaseWithCredits(10_000);
    const result = await checkQuota(supabase, {
      organizationId: 'org-1',
      plan: 'solo',
      overageMode: 'auto_bill',
    });
    expect(result.blocked).toBe(false);
  });

  it('never blocks a "metier" org (null limit, sur devis) in "block" mode', async () => {
    const supabase = fakeSupabaseWithCredits(1_000_000);
    const result = await checkQuota(supabase, {
      organizationId: 'org-1',
      plan: 'metier',
      overageMode: 'block',
    });
    expect(result.blocked).toBe(false);
  });

  it('blocks a "free" org at its own (lower) limit in "block" mode', async () => {
    const supabase = fakeSupabaseWithCredits(30);
    const result = await checkQuota(supabase, {
      organizationId: 'org-1',
      plan: 'free',
      overageMode: 'block',
    });
    expect(result).toEqual({ blocked: true, creditsThisMonth: 30 });
  });
});
