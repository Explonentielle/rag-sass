import { describe, it, expect } from 'vitest';
import { normalizePermissions } from '@/lib/connectors/connectorPermissions';
import { grantedPermissions } from '@/lib/connectors/oauthProviders';

describe('normalizePermissions', () => {
  it('keeps only the permissions the provider offers, in a stable order', () => {
    expect(normalizePermissions('dropbox', ['files_write', 'calendar_read', 'files_read', 'nope'])).toEqual([
      'files_read',
      'files_write',
    ]);
  });

  it('adds availability reading when booking is requested', () => {
    expect(normalizePermissions('google', ['calendar_write'])).toEqual(['calendar_read', 'calendar_write']);
  });
});

describe('grantedPermissions', () => {
  it('drops what Google did not grant (box unticked on the consent screen)', () => {
    const scopes = ['openid', 'https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/calendar.freebusy'];
    expect(grantedPermissions('google', scopes, ['files_read', 'files_write', 'calendar_read', 'calendar_write'])).toEqual([
      'files_read',
      'files_write',
      'calendar_read',
    ]);
  });

  it('reads Microsoft scopes case-insensitively, with or without the Graph prefix', () => {
    const scopes = ['https://graph.microsoft.com/Files.ReadWrite', 'Calendars.Read', 'User.Read'];
    expect(grantedPermissions('microsoft', scopes, ['files_read', 'files_write', 'calendar_read', 'calendar_write'])).toEqual([
      'files_read',
      'files_write',
      'calendar_read',
    ]);
  });

  it('only grants Dropbox writing with files.content.write', () => {
    expect(grantedPermissions('dropbox', ['files.content.read'], ['files_read', 'files_write'])).toEqual(['files_read']);
  });

  it('trusts the requested permissions for Notion, which has no scopes', () => {
    expect(grantedPermissions('notion', [], ['files_read', 'files_write'])).toEqual(['files_read', 'files_write']);
  });
});
