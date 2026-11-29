-- ============================================================================
-- Analyseur de documents : format « planning » (planning d'équipe, de
-- chantier, de production...), demandé le 2026-11-29. Élargit la liste des
-- formats autorisés, sans toucher aux corpus existants.
-- ============================================================================

alter table chatbots
  drop constraint if exists chatbots_document_format_check;

alter table chatbots
  add constraint chatbots_document_format_check
  check (
    document_format is null or document_format in (
      'facture', 'devis', 'bon_commande', 'bon_livraison', 'note_frais', 'fiche_paie', 'contrat', 'planning', 'libre'
    )
  );
