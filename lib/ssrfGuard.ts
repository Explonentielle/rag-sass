import { BlockList, isIP } from 'node:net';
import dns from 'node:dns/promises';

// Garde SSRF partagée par l'ingestion d'URL (lib/rag/extract.ts) et les webhooks
// sortants (lib/agent/leadWebhook.ts). Module volontairement minuscule : les routes
// de chat l'importent, elles ne doivent pas embarquer jsdom ou pdf-parse.

export class BlockedAddressError extends Error {}

/**
 * Refuse qu'un fetch serveur parte vers une adresse privée, interne ou
 * réservée, quel que soit le demandeur : la requête part de notre serveur
 * (sur un VPS, éventuellement à côté d'autres services internes), donc un
 * compte malveillant ou compromis pourrait sinon s'en servir pour sonder le
 * réseau interne. Limite connue : le nom d'hôte est vérifié *avant* le fetch,
 * une réponse DNS qui change entre la vérification et la connexion (DNS
 * rebinding) n'est pas détectée (docs/roadmap.md item 44).
 */
export async function assertPublicHostname(hostname: string): Promise<void> {
  if (hostname === 'localhost') {
    throw new BlockedAddressError('Cette URL pointe vers une adresse locale, non autorisée.');
  }

  const addresses = isIP(hostname)
    ? [hostname]
    : (await dns.lookup(hostname, { all: true }).catch(() => [])).map((a) => a.address);

  if (addresses.length === 0) {
    throw new BlockedAddressError("Cette adresse n'a pas pu être résolue.");
  }

  for (const address of addresses) {
    if (isPrivateOrReservedIp(address)) {
      throw new BlockedAddressError('Cette URL pointe vers une adresse réseau privée, non autorisée.');
    }
  }
}

// Plages non publiques (registres IANA) : réseau local, opérateur, documentation, multidiffusion, réservées.
const NON_PUBLIC = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) {
  NON_PUBLIC.addSubnet(net, prefix, 'ipv4');
}
// 64:ff9b::/96 et 2002::/16 transportent une adresse IPv4, éventuellement interne.
for (const [net, prefix] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001:db8::', 32], ['2002::', 16],
  ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
] as const) {
  NON_PUBLIC.addSubnet(net, prefix, 'ipv6');
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return NON_PUBLIC.check(ip, 'ipv4');
  if (family !== 6) return true;
  // Adresse IPv4 écrite en IPv6 (::ffff:127.0.0.1 ou ::ffff:7f00:1) : la règle IPv4 s'applique.
  const mapped = new URL(`http://[${ip.split('%')[0]}]`).hostname.match(/^\[::ffff:([0-9a-f]+):([0-9a-f]+)\]$/);
  if (mapped) {
    const [high, low] = [parseInt(mapped[1], 16), parseInt(mapped[2], 16)];
    return NON_PUBLIC.check(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`, 'ipv4');
  }
  return NON_PUBLIC.check(ip.split('%')[0], 'ipv6');
}
