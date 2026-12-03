import type { DocumentFormat } from '@/types/database';

// Champs relevés par l'analyseur pour chaque type de document. Source unique :
// les consignes d'extraction (lib/ai/openai.ts) et l'onglet « Champs à relever »
// d'un analyseur lisent cette liste. null = format libre, le modèle choisit
// lui-même les champs pertinents. Sûr côté navigateur.

export const DOCUMENT_FORMAT_FIELDS: Record<DocumentFormat, readonly string[] | null> = {
  facture: [
    'Numéro de facture',
    "Date d'émission",
    'Fournisseur',
    'Client',
    'Montant HT',
    'Montant TTC',
    'TVA',
    "Date d'échéance",
    'Mode de paiement',
  ],
  devis: ['Numéro de devis', "Date d'émission", 'Client', 'Montant HT', 'Montant TTC', 'Date de validité', 'Prestations'],
  bon_commande: [
    'Numéro de commande',
    'Date',
    'Fournisseur',
    'Articles commandés',
    'Quantités',
    'Montant total',
    'Date de livraison prévue',
  ],
  bon_livraison: ['Numéro de livraison', 'Date de livraison', 'Articles livrés', 'Quantités', 'Destinataire'],
  note_frais: ['Date de la dépense', 'Montant', 'Catégorie de dépense', 'Justificatif joint'],
  fiche_paie: ["Nom de l'employé", 'Période', 'Salaire brut', 'Salaire net', 'Cotisations sociales'],
  contrat: [
    'Parties',
    'Objet',
    'Durée et reconduction',
    'Conditions de résiliation',
    'Pénalités',
    'Modalités de paiement',
    'Clause de confidentialité',
    'Clause de non-concurrence',
    'Points notables',
  ],
  planning: [
    'Période couverte',
    'Personnes ou équipes concernées',
    'Lieux, postes ou missions',
    'Répartition des créneaux',
    'Échéances et jalons',
    'Volume horaire total',
    'Absences, congés ou indisponibilités',
    "Points d'attention",
  ],
  libre: null,
};

/** Liste entre guillemets, telle qu'écrite dans les consignes d'extraction. */
export function quotedFieldList(format: Exclude<DocumentFormat, 'libre'>): string {
  return (DOCUMENT_FORMAT_FIELDS[format] ?? []).map((f) => `"${f}"`).join(', ');
}
