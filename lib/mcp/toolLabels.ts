// Sans dépendance serveur : importé aussi par l'écran du journal (components/McpWriteJournal.tsx).

/** Libellé de chaque outil d'écriture dans le journal affiché (Connecteurs). */
export const MCP_TOOL_LABELS: Record<string, string> = {
  add_document: 'Document ajouté',
  add_documents: 'Documents ajoutés',
  add_url: 'Page web ajoutée',
  add_urls: 'Pages web ajoutées',
  finish_upload: 'Fichier ajouté',
  start_import: 'Import de catalogue lancé',
  update_document: 'Document modifié',
  reindex_documents: 'Documents réindexés',
  delete_document: 'Document mis à la corbeille',
  delete_documents: 'Documents mis à la corbeille',
  set_behavior: 'Comportement remplacé',
  set_settings: 'Réglages modifiés',
  set_catalog_fields: 'Critères du catalogue remplacés',
  create_task: 'Action créée',
  complete_task: 'Action terminée ou rouverte',
};
