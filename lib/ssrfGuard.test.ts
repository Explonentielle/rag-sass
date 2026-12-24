import { describe, expect, it } from 'vitest';
import { assertPublicHostname, BlockedAddressError, isPrivateOrReservedIp } from './ssrfGuard';

describe('isPrivateOrReservedIp', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.18.0.2', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fd00::1', 'fe80::1', 'febf::1', 'fe80::1%eth0', 'ff02::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::FFFF:172.18.0.2', '0:0:0:0:0:ffff:0a00:0001', '64:ff9b::7f00:1', '2002:7f00:1::',
    'pas une adresse',
  ])('refuses %s', (ip) => expect(isPrivateOrReservedIp(ip)).toBe(true));

  it.each(['8.8.8.8', '172.32.0.1', '100.128.0.1', '51.15.0.1', '2001:4860:4860::8888', '::ffff:8.8.8.8'])('accepts %s', (ip) =>
    expect(isPrivateOrReservedIp(ip)).toBe(false)
  );

  it('refuses a private address given as a host name', async () => {
    await expect(assertPublicHostname('localhost')).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(assertPublicHostname('172.18.0.2')).rejects.toBeInstanceOf(BlockedAddressError);
  });
});
