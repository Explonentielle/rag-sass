// Tests pour lib/admin/platformAdmin.ts : seuls les comptes listés dans ADMIN_USER_IDS sont administrateurs.

import { describe, expect, it } from 'vitest';
import { isPlatformAdmin, parseAdminUserIds } from './platformAdmin';

const A = '11111111-2222-3333-4444-555555555555';
const B = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

describe('platform admin', () => {
  it('reads a comma-separated list of account ids, ignoring anything else', () => {
    expect([...parseAdminUserIds(` ${A} ,${B.toUpperCase()}, pas-un-id, `)]).toEqual([A, B]);
    expect(parseAdminUserIds(undefined).size).toBe(0);
  });

  it('lets in only the listed accounts, and nobody when the variable is missing', () => {
    expect(isPlatformAdmin(A, `${A},${B}`)).toBe(true);
    expect(isPlatformAdmin('99999999-2222-3333-4444-555555555555', `${A},${B}`)).toBe(false);
    expect(isPlatformAdmin(A, undefined)).toBe(false);
    expect(isPlatformAdmin(A, '')).toBe(false);
    expect(isPlatformAdmin(null, A)).toBe(false);
  });
});
