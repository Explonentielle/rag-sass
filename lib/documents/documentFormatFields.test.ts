import { describe, it, expect } from 'vitest';
import { DOCUMENT_FORMAT_FIELDS, quotedFieldList } from '@/lib/documents/documentFormatFields';

describe('quotedFieldList', () => {
  it('writes the fields exactly as the extraction instructions expect them', () => {
    expect(quotedFieldList('facture')).toBe(
      '"Numéro de facture", "Date d\'émission", "Fournisseur", "Client", "Montant HT", "Montant TTC", "TVA", "Date d\'échéance", "Mode de paiement"'
    );
    expect(quotedFieldList('note_frais')).toBe('"Date de la dépense", "Montant", "Catégorie de dépense", "Justificatif joint"');
  });

  it('leaves the free format without a fixed list', () => {
    expect(DOCUMENT_FORMAT_FIELDS.libre).toBeNull();
  });
});
