import { expect, it } from 'vitest';
import { CONTACT_PHONE_HREF, CONTACT_WHATSAPP } from './siteIdentity';

it('tire les liens d’appel et WhatsApp du numéro affiché', () => {
  expect(CONTACT_PHONE_HREF).toMatch(/^tel:\+33[1-9]\d{8}$/);
  expect(CONTACT_WHATSAPP).toMatch(/^https:\/\/wa\.me\/33[1-9]\d{8}$/);
});
