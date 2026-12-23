// Tests pour lib/auth/signupForm.ts : inscription par email (roadmap V2 P6.19, P6.20).

import { describe, expect, it } from 'vitest';
import {
  ORG_NAME_MAX_LENGTH,
  ORG_NAME_REQUIRED_MESSAGE,
  ORG_NAME_TOO_LONG_MESSAGE,
  PASSWORD_MISMATCH_MESSAGE,
  normalizeOrgName,
  pendingOrgName,
  signupFormError,
} from './signupForm';

describe('signupFormError', () => {
  const ok = { orgName: 'Agence Soleil', password: 'secret12', confirmPassword: 'secret12' };

  it('lets a complete form through', () => {
    expect(signupFormError(ok)).toBeNull();
  });

  it('refuses two different passwords, with the same message as set-password and ChangePasswordForm', () => {
    expect(signupFormError({ ...ok, confirmPassword: 'secret13' })).toBe(PASSWORD_MISMATCH_MESSAGE);
    expect(PASSWORD_MISMATCH_MESSAGE).toBe('Les deux mots de passe ne correspondent pas.');
  });

  it('refuses an empty or too long organization name', () => {
    expect(signupFormError({ ...ok, orgName: '   ' })).toBe(ORG_NAME_REQUIRED_MESSAGE);
    expect(signupFormError({ ...ok, orgName: 'x'.repeat(ORG_NAME_MAX_LENGTH + 1) })).toBe(ORG_NAME_TOO_LONG_MESSAGE);
    expect(signupFormError({ ...ok, orgName: ` ${'x'.repeat(ORG_NAME_MAX_LENGTH)} ` })).toBeNull();
  });
});

describe('normalizeOrgName and pendingOrgName', () => {
  it('trims the name and refuses what is not a usable name', () => {
    expect(normalizeOrgName('  Agence Soleil ')).toBe('Agence Soleil');
    expect(normalizeOrgName('')).toBeNull();
    expect(normalizeOrgName('x'.repeat(ORG_NAME_MAX_LENGTH + 1))).toBeNull();
    expect(normalizeOrgName(42)).toBeNull();
    expect(normalizeOrgName(null)).toBeNull();
  });

  it('reads the name kept in the user metadata, nothing for a Google account', () => {
    expect(pendingOrgName({ pending_org_name: 'Agence Soleil' })).toBe('Agence Soleil');
    expect(pendingOrgName({ full_name: 'Jean Martin', avatar_url: 'https://x' })).toBeNull();
    expect(pendingOrgName({ pending_org_name: null })).toBeNull();
    expect(pendingOrgName(undefined)).toBeNull();
  });
});
