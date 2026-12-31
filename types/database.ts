// Hand-written types matching supabase/migrations/0001_init.sql.
// Once you have a live Supabase project, prefer regenerating this with:
//   npx supabase gen types typescript --project-id <id> > types/database.ts

export type DocumentStatus = 'pending' | 'processing' | 'indexed' | 'error';
export type OrgRole = 'owner' | 'admin' | 'member';
export type MessageRole = 'user' | 'assistant';
export type MessageFeedback = 1 | -1;
export type OrgPlan = 'free' | 'solo' | 'pro' | 'pme' | 'metier';
export type UsageKind = 'question' | 'document' | 'tasks' | 'transcription' | 'dictation';
export type OrgOverageMode = 'block' | 'auto_bill';
export type SourceRefreshFrequency = 'off' | 'daily' | 'weekly';
export type FileExtractionStatus = 'ok' | 'empty' | 'failed';
export type OverageChargeStatus = 'succeeded' | 'failed';
export type ChatbotUseCase = 'site_widget' | 'second_cerveau' | 'paperwork_digitizer';

// Tâche extraite d'un enregistrement audio pour un assistant interne (item
// 72). 'done' se fait cocher à la main, 'pending' est ce que le cron de
// rappel (item 73) surveille.
export type TaskStatus = 'pending' | 'done';
export type TaskPriority = 'normal' | 'high';
export type DocumentSourceProvider = 'google_drive' | 'onedrive' | 'dropbox' | 'notion' | 'generated' | 'mcp' | 'catalog';

/** Import de catalogue en masse (migration 0050, docs/roadmap.md item 105). */
export type ImportJobStatus = 'awaiting_upload' | 'awaiting_confirmation' | 'queued' | 'running' | 'done' | 'error' | 'cancelled';
export type CatalogFileFormat = 'csv' | 'json' | 'xlsx' | 'xml';
/** Import de pages web tenu par le travailleur (migration 0077, roadmap V2 P5.8). */
export interface SiteImportRow {
  id: string;
  organization_id: string;
  chatbot_id: string;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  site_url: string;
  urls: string[];
  total: number;
  processed: number;
  added_count: number;
  failed_count: number;
  error_message: string | null;
  created_by: string | null;
  api_key_id: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  heartbeat_at: string | null;
}

export interface ImportJobRow {
  id: string;
  organization_id: string;
  chatbot_id: string;
  /** catalog : import d'un fichier ; facets : recalcul des critères d'un gros catalogue par le travailleur (migration 0068). */
  kind: 'catalog' | 'facets';
  status: ImportJobStatus;
  filename: string;
  file_format: CatalogFileFormat;
  storage_path: string;
  total: number;
  processed: number;
  created_count: number;
  updated_count: number;
  unchanged_count: number;
  failed_count: number;
  error_message: string | null;
  created_by: string | null;
  api_key_id: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  heartbeat_at: string | null;
  /** Champs proposés par l'analyse du fichier (migration 0052). */
  detected_fields: CatalogField[] | null;
  /** Import lancé depuis l'application : les champs proposés attendent une confirmation. */
  confirm_fields: boolean;
  /** Retirer les produits absents du fichier (migration 0055, roadmap V2 P3.3). */
  remove_missing: boolean;
  removed_count: number;
  /** Lignes sans nom, ignorées (P3.4). */
  skipped_count: number;
  /** Colonnes du fichier sans champ du corpus, proposées comme champs (P3.9). */
  new_fields: CatalogField[] | null;
  /** Analyse des colonnes : messages au client et règle d'extraction (migration 0065, P3.19 bis). */
  analysis: ImportAnalysis | null;
  /** Compte rendu de qualité du fichier (migration 0067, roadmap V2 P3.20). */
  quality: CatalogQualityReport | null;
  /** Fichier de l'import supprimé du stockage (migration 0068) : il ne compte plus dans l'espace du client. */
  file_removed_at: string | null;
  /** Lire aussi la page de chaque produit (migration 0070, roadmap V2 P3.23) ; absent avant la migration. */
  read_product_pages?: boolean;
  /** Avancement de la lecture des pages produits (migration 0070) ; null sans l'option. */
  page_stats?: ImportPageStats | null;
  /** Adresse lue par un import depuis une adresse (migration 0071, roadmap V2 P3.26) ; null pour un fichier envoyé, absente avant la migration. */
  source_url?: string | null;
  /** Import créé par la mise à jour automatique du catalogue : le travailleur télécharge source_url lui-même (migration 0071). */
  auto_sync?: boolean;
}

/** Réglage de la mise à jour automatique d'un catalogue importé par adresse (migration 0071, roadmap V2 P3.26). */
export type CatalogSyncFrequency = 'off' | 'daily';

/** Adresse du catalogue d'un corpus et sa mise à jour automatique (migration 0071, roadmap V2 P3.26). */
export interface CatalogSourceRow {
  chatbot_id: string;
  organization_id: string;
  url: string;
  filename: string;
  sync_frequency: CatalogSyncFrequency;
  remove_missing: boolean;
  read_product_pages: boolean;
  consecutive_failures: number;
  /** Mise en pause après 3 échecs consécutifs ; relancée à la main depuis l'écran Catalogue. */
  paused_at: string | null;
  /** Email de mise en pause envoyé aux propriétaires et administrateurs. */
  pause_notified_at: string | null;
  /** Création de la dernière tâche de mise à jour automatique. */
  last_sync_at: string | null;
  last_sync_job_id: string | null;
  created_at: string;
  updated_at: string;
}
/** Lecture des pages produits d'un import (roadmap V2 P3.23) : compteurs, et empreintes des blocs répétés du site (jamais leur texte). */
export interface ImportPageStats {
  toRead: number;
  done: number;
  enriched: number;
  failed: number;
  boilerplate?: string[];
}
/** Une information extraite d'une colonne : le texte entre `before` et `after`. */
export interface ExtractionField {
  label: string;
  before: string;
  after: string;
}
export interface ColumnRule {
  column: string;
  fields: ExtractionField[];
}
/** Un problème du fichier d'un catalogue, avec quelques lignes en exemple et la correction conseillée (P3.20). */
export interface CatalogQualityIssue {
  kind: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  count: number;
  /**
   * Ligne (numéro dans le fichier), nom du produit, valeur en cause. documentId (fiche indexée) et url (page du produit,
   * http ou https) depuis la roadmap V2 P3.27 : absents des anciens comptes rendus et d'une ligne ignorée.
   */
  examples: { row: number; name: string; value?: string; documentId?: string; url?: string }[];
  fix: string;
}
export interface CatalogQualityReport {
  rows: number;
  /** « ligne » (CSV, Excel) ou « produit n° » (JSON, flux) : comment citer une ligne. */
  rowLabel: 'ligne' | 'produit n°';
  issues: CatalogQualityIssue[];
  /** Vérification d'un échantillon par un petit modèle faite (sinon, contrôles sans IA seulement). */
  sampled: boolean;
}
export interface ImportAnalysis {
  notes: string[];
  rules: ColumnRule[];
}
export type ConnectionProvider = 'google' | 'microsoft' | 'notion' | 'dropbox';
export type CalendarProvider = 'google' | 'microsoft';
export type ConnectorPermission = 'files_read' | 'files_write' | 'calendar_read' | 'calendar_write';
export type CalendarBooking = 'request' | 'book';
export interface GeneratedDocumentExport {
  provider: ConnectionProvider;
  url: string | null;
  label: string;
  at: string;
}
export type GeneratedDocumentOrigin = 'manual' | 'chat' | 'tasks';
export type ScheduledEmailStatus = 'scheduled' | 'sending' | 'sent' | 'failed' | 'cancelled';
export type DocumentExportFormat = 'pdf' | 'docx';

// Format choisi à la création d'un digitaliseur de paperasse (item 24),
// oriente l'extraction (lib/ai/openai.ts extractDocumentFields). Stocké sur
// chatbots.document_format, null pour les autres use_cases. 'contrat' (item
// 70) remplace l'ancien use_case contract_analyzer : un contrat est
// désormais un digitaliseur comme un autre, juste limité à un seul document
// par analyse (app/api/documents/upload/route.ts).
export type DocumentFormat =
  | 'facture'
  | 'devis'
  | 'bon_commande'
  | 'bon_livraison'
  | 'note_frais'
  | 'fiche_paie'
  | 'contrat'
  | 'planning'
  | 'libre';

// Paires label/valeur extraites d'un document (lib/ai/openai.ts
// ExtractedField), stockées telles quelles sur documents.extracted_fields —
// un tableau plutôt qu'un objet pour autoriser des labels non uniques et
// préserver l'ordre produit par le modèle.
export type ExtractedFieldsJson = { label: string; value: string }[];

/** Type de corpus (chatbots.corpus_type, migration 0053, roadmap V2 P6.1) : décide de ce que sa page affiche. */
export type CorpusTypeId = 'catalogue' | 'site' | 'equipe' | 'analyse';

/** Champ filtrable d'un catalogue, réglé par corpus (chatbots.catalog_fields, migration 0052, roadmap V2 P3.1 bis). */
export type CatalogFieldType = 'texte' | 'liste' | 'nombre' | 'prix' | 'duree' | 'lieu' | 'date';
export interface CatalogField {
  key: string;
  label: string;
  type: CatalogFieldType;
  unit: string | null;
  /** Noms de colonnes ou de clés d'en-tête reconnus pour ce champ. */
  columns: string[];
  /** Valeurs connues d'un champ liste, données au modèle pour lire la question. */
  examples: string[];
  /** Valeurs d'un champ liste qui ne sont pas des produits principaux (options, accessoires) : hors classements, budgets et alternatives sauf demande. */
  secondary?: string[];
  /** Lecture des mots courants d'une demande pour ce champ (« être libre » : exclure Pension complète), donnée à la reformulation. */
  hints?: string;
}

/** Modèle de catalogue d'une organisation (migration 0069, roadmap V2 P3.21) : des champs sans leurs valeurs connues. */
export interface CatalogTemplateRow {
  id: string;
  organization_id: string;
  label: string;
  fields: CatalogField[];
  created_at: string;
  updated_at: string;
}

/** Ancienne valeur gardée par le journal des écritures MCP (migration 0066), restaurable depuis Connecteurs. */
export type McpWritePrevious =
  | { kind: 'behavior'; systemPrompt: string }
  | { kind: 'settings'; values: Record<string, unknown> }
  | { kind: 'catalog_fields'; fields: CatalogField[] | null }
  | { kind: 'document'; documentId: string; filename: string; path: string };

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          plan: OrgPlan;
          overage_mode: OrgOverageMode;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          stripe_subscription_status: string | null;
          created_at: string;
          /** Migration 0074 : le support peut lire les questions sans réponse. */
          support_access: boolean;
          support_access_changed_at: string | null;
          /** Migration 0079 : identité de marque reprise par les corpus qui n'ont pas la leur. */
          brand_name: string | null;
          brand_color: string | null;
          brand_logo_path: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          plan?: OrgPlan;
          overage_mode?: OrgOverageMode;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          stripe_subscription_status?: string | null;
          created_at?: string;
          support_access?: boolean;
          support_access_changed_at?: string | null;
          brand_name?: string | null;
          brand_color?: string | null;
          brand_logo_path?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          plan?: OrgPlan;
          overage_mode?: OrgOverageMode;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          stripe_subscription_status?: string | null;
          created_at?: string;
          support_access?: boolean;
          support_access_changed_at?: string | null;
          brand_name?: string | null;
          brand_color?: string | null;
          brand_logo_path?: string | null;
        };
      };
      users_organizations: {
        Row: {
          user_id: string;
          organization_id: string;
          role: OrgRole;
          created_at: string;
        };
        Insert: {
          user_id: string;
          organization_id: string;
          role?: OrgRole;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          organization_id?: string;
          role?: OrgRole;
          created_at?: string;
        };
      };
      chatbots: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          system_prompt_template: string;
          is_public: boolean;
          allowed_origins: string[];
          use_documents: boolean;
          use_ai_indexing: boolean;
          allow_email_tool: boolean;
          notification_email: string | null;
          allow_visitor_uploads: boolean;
          allow_visitor_dictation: boolean;
          /** Cartes produit sous les réponses du widget (migration 0062). */
          show_product_cards: boolean;
          widget_teaser_enabled: boolean;
          widget_teaser_text: string | null;
          widget_color: string | null;
          show_loading_steps: boolean;
          loading_messages: string[] | null;
          use_case: ChatbotUseCase;
          document_format: DocumentFormat | null;
          allow_lead_qualification: boolean;
          lead_qualification_criteria: string | null;
          meeting_link: string | null;
          bot_name: string | null;
          welcome_message: string | null;
          suggested_questions: string[] | null;
          logo_path: string | null;
          cover: string | null;
          answer_steps?: { sort: string; think: string } | null;
          lead_webhook_url: string | null;
          lead_webhook_secret: string | null;
          source_refresh: SourceRefreshFrequency;
          analyze_visitor_files: boolean;
          allow_task_creation: boolean;
          task_reminder_email: string | null;
          generated_auto_memory: boolean;
          allow_document_generation: boolean;
          /** Outils de l'agent désactivés (lib/agent/agentTools.ts, migration 0044). */
          agent_tools_disabled: string[];
          catalog_fields: CatalogField[] | null;
          corpus_type: CorpusTypeId | null;
          sections: string[] | null;
          generated_auto_email: string | null;
          calendar_provider: CalendarProvider | null;
          calendar_suggest_slots: boolean;
          calendar_booking: CalendarBooking;
          meeting_duration_minutes: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          system_prompt_template?: string;
          is_public?: boolean;
          allowed_origins?: string[];
          use_documents?: boolean;
          use_ai_indexing?: boolean;
          allow_email_tool?: boolean;
          notification_email?: string | null;
          allow_visitor_uploads?: boolean;
          allow_visitor_dictation?: boolean;
          show_product_cards?: boolean;
          widget_teaser_enabled?: boolean;
          widget_teaser_text?: string | null;
          widget_color?: string | null;
          show_loading_steps?: boolean;
          loading_messages?: string[] | null;
          use_case?: ChatbotUseCase;
          document_format?: DocumentFormat | null;
          allow_lead_qualification?: boolean;
          lead_qualification_criteria?: string | null;
          meeting_link?: string | null;
          bot_name?: string | null;
          welcome_message?: string | null;
          suggested_questions?: string[] | null;
          logo_path?: string | null;
          cover?: string | null;
          answer_steps?: { sort: string; think: string } | null;
          lead_webhook_url?: string | null;
          lead_webhook_secret?: string | null;
          source_refresh?: SourceRefreshFrequency;
          analyze_visitor_files?: boolean;
          allow_task_creation?: boolean;
          task_reminder_email?: string | null;
          generated_auto_memory?: boolean;
          allow_document_generation?: boolean;
          agent_tools_disabled?: string[];
          catalog_fields?: CatalogField[] | null;
          corpus_type?: CorpusTypeId | null;
          sections?: string[] | null;
          generated_auto_email?: string | null;
          calendar_provider?: CalendarProvider | null;
          calendar_suggest_slots?: boolean;
          calendar_booking?: CalendarBooking;
          meeting_duration_minutes?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          system_prompt_template?: string;
          is_public?: boolean;
          allowed_origins?: string[];
          use_documents?: boolean;
          use_ai_indexing?: boolean;
          allow_email_tool?: boolean;
          notification_email?: string | null;
          allow_visitor_uploads?: boolean;
          allow_visitor_dictation?: boolean;
          show_product_cards?: boolean;
          widget_teaser_enabled?: boolean;
          widget_teaser_text?: string | null;
          widget_color?: string | null;
          show_loading_steps?: boolean;
          loading_messages?: string[] | null;
          use_case?: ChatbotUseCase;
          document_format?: DocumentFormat | null;
          allow_lead_qualification?: boolean;
          lead_qualification_criteria?: string | null;
          meeting_link?: string | null;
          bot_name?: string | null;
          welcome_message?: string | null;
          suggested_questions?: string[] | null;
          logo_path?: string | null;
          cover?: string | null;
          answer_steps?: { sort: string; think: string } | null;
          lead_webhook_url?: string | null;
          lead_webhook_secret?: string | null;
          source_refresh?: SourceRefreshFrequency;
          analyze_visitor_files?: boolean;
          allow_task_creation?: boolean;
          task_reminder_email?: string | null;
          generated_auto_memory?: boolean;
          allow_document_generation?: boolean;
          agent_tools_disabled?: string[];
          catalog_fields?: CatalogField[] | null;
          corpus_type?: CorpusTypeId | null;
          sections?: string[] | null;
          generated_auto_email?: string | null;
          calendar_provider?: CalendarProvider | null;
          calendar_suggest_slots?: boolean;
          calendar_booking?: CalendarBooking;
          meeting_duration_minutes?: number;
          created_at?: string;
        };
      };
      custom_templates: {
        Row: {
          id: string;
          organization_id: string;
          label: string;
          template: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          label: string;
          template: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          label?: string;
          template?: string;
          created_at?: string;
        };
      };
      catalog_templates: {
        Row: CatalogTemplateRow;
        Insert: {
          id?: string;
          organization_id: string;
          label: string;
          fields: CatalogField[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          label?: string;
          fields?: CatalogField[];
          updated_at?: string;
        };
      };
      documents: {
        Row: {
          id: string;
          chatbot_id: string;
          filename: string;
          file_type: string;
          storage_path: string | null;
          source_url: string | null;
          status: DocumentStatus;
          error_message: string | null;
          chunk_count: number | null;
          extracted_fields: ExtractedFieldsJson | null;
          content_hash: string | null;
          /** Empreinte du texte retenu de la page produit (migration 0070, roadmap V2 P3.23) ; null si jamais lue. */
          page_hash?: string | null;
          last_checked_at: string | null;
          source_provider: DocumentSourceProvider | null;
          external_id: string | null;
          external_modified_at: string | null;
          api_key_id: string | null;
          uploaded_at: string;
          indexed_at: string | null;
        };
        Insert: {
          id?: string;
          chatbot_id: string;
          filename: string;
          file_type: string;
          storage_path?: string | null;
          source_url?: string | null;
          status?: DocumentStatus;
          error_message?: string | null;
          chunk_count?: number | null;
          extracted_fields?: ExtractedFieldsJson | null;
          content_hash?: string | null;
          page_hash?: string | null;
          last_checked_at?: string | null;
          source_provider?: DocumentSourceProvider | null;
          external_id?: string | null;
          external_modified_at?: string | null;
          api_key_id?: string | null;
          uploaded_at?: string;
          indexed_at?: string | null;
        };
        Update: {
          id?: string;
          chatbot_id?: string;
          filename?: string;
          file_type?: string;
          storage_path?: string | null;
          source_url?: string | null;
          status?: DocumentStatus;
          error_message?: string | null;
          chunk_count?: number | null;
          extracted_fields?: ExtractedFieldsJson | null;
          content_hash?: string | null;
          page_hash?: string | null;
          last_checked_at?: string | null;
          source_provider?: DocumentSourceProvider | null;
          external_id?: string | null;
          external_modified_at?: string | null;
          api_key_id?: string | null;
          uploaded_at?: string;
          indexed_at?: string | null;
        };
      };
      // Journal des écritures MCP (migration 0066).
      mcp_writes: {
        Row: {
          id: string;
          organization_id: string;
          api_key_id: string | null;
          chatbot_id: string | null;
          tool: string;
          target_id: string | null;
          summary: string;
          previous: McpWritePrevious | null;
          restored_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          api_key_id?: string | null;
          chatbot_id?: string | null;
          tool: string;
          target_id?: string | null;
          summary: string;
          previous?: McpWritePrevious | null;
          restored_at?: string | null;
          created_at?: string;
        };
        Update: { restored_at?: string | null; previous?: McpWritePrevious | null };
      };
      /** Migration 0082 : compteurs par produit et par jour, écrits par product_stats_hit. */
      /** Migration 0085. */
      ignored_questions: {
        Row: { chatbot_id: string; question_key: string; created_at: string };
        Insert: { chatbot_id: string; question_key: string; created_at?: string };
        Update: never;
        Relationships: [];
      };
      product_stats: {
        Row: { chatbot_id: string; day: string; product: string; shown: number; clicks: number };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      leads: {
        Row: {
          id: string;
          chatbot_id: string;
          conversation_id: string | null;
          kind: 'qualified' | 'callback';
          score: 'chaud' | 'tiede' | 'froid' | null;
          summary: string;
          contact: string;
          created_at: string;
          /** Migration 0083 : absentes tant qu'elle n'est pas appliquée. */
          card?: string | null;
          status?: 'nouveau' | 'contacte' | 'client' | 'sans_suite';
          crm_sent_at?: string | null;
          card_updated_at?: string | null;
        };
        Insert: {
          id?: string;
          chatbot_id: string;
          conversation_id?: string | null;
          kind: 'qualified' | 'callback';
          score?: 'chaud' | 'tiede' | 'froid' | null;
          summary: string;
          contact: string;
          created_at?: string;
        };
        Update: { card?: string; status?: 'nouveau' | 'contacte' | 'client' | 'sans_suite'; crm_sent_at?: string; card_updated_at?: string; conversation_id?: null };
      };
      document_trash: {
        Row: {
          id: string;
          chatbot_id: string;
          document: Database['public']['Tables']['documents']['Row'];
          deleted_at: string;
          deleted_by: string | null;
        };
        Insert: {
          id: string;
          chatbot_id: string;
          document: Database['public']['Tables']['documents']['Row'];
          deleted_at?: string;
          deleted_by?: string | null;
        };
        Update: {
          deleted_at?: string;
        };
      };
      conversations: {
        Row: {
          id: string;
          chatbot_id: string;
          user_id: string | null;
          visitor_id: string | null;
          created_at: string;
          updated_at: string;
          /** Corbeille (migration 0056, roadmap V2 P6.7). */
          deleted_at: string | null;
          deleted_by: string | null;
        };
        Insert: {
          id?: string;
          chatbot_id: string;
          user_id?: string | null;
          visitor_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          chatbot_id?: string;
          user_id?: string | null;
          visitor_id?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
        };
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          role: MessageRole;
          content: string;
          sources: string[] | null;
          feedback: MessageFeedback | null;
          no_context: boolean;
          /** Résultats des outils du tour, chiffrés (migration 0045). */
          working_notes?: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          role: MessageRole;
          content: string;
          sources?: string[] | null;
          feedback?: MessageFeedback | null;
          no_context?: boolean;
          working_notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          role?: MessageRole;
          content?: string;
          sources?: string[] | null;
          feedback?: MessageFeedback | null;
          no_context?: boolean;
          working_notes?: string | null;
          created_at?: string;
        };
      };
      conversation_files: {
        Row: {
          id: string;
          chatbot_id: string;
          conversation_id: string;
          message_id: string;
          filename: string;
          size_bytes: number;
          storage_path: string;
          extracted_text: string | null;
          extraction_status: FileExtractionStatus | null;
          extraction_truncated: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          chatbot_id: string;
          conversation_id: string;
          message_id: string;
          filename: string;
          size_bytes: number;
          storage_path: string;
          extracted_text?: string | null;
          extraction_status?: FileExtractionStatus | null;
          extraction_truncated?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          chatbot_id?: string;
          conversation_id?: string;
          message_id?: string;
          filename?: string;
          size_bytes?: number;
          storage_path?: string;
          extracted_text?: string | null;
          extraction_status?: FileExtractionStatus | null;
          extraction_truncated?: boolean;
          created_at?: string;
        };
      };
      overage_charges: {
        Row: {
          id: string;
          organization_id: string;
          period_start: string;
          blocks_charged: number;
          amount_cents: number;
          stripe_payment_intent_id: string | null;
          status: OverageChargeStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          period_start: string;
          blocks_charged: number;
          amount_cents: number;
          stripe_payment_intent_id?: string | null;
          status: OverageChargeStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          period_start?: string;
          blocks_charged?: number;
          amount_cents?: number;
          stripe_payment_intent_id?: string | null;
          status?: OverageChargeStatus;
          created_at?: string;
        };
      };
      tasks: {
        Row: {
          id: string;
          organization_id: string;
          chatbot_id: string | null;
          document_id: string | null;
          created_by: string | null;
          title: string;
          description: string | null;
          due_date: string | null;
          due_time: string | null;
          priority: TaskPriority;
          remind_before_minutes: number | null;
          reminder_sent_at: string | null;
          calendar_event_id: string | null;
          calendar_event_url: string | null;
          overdue_notified_on: string | null;
          status: TaskStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          chatbot_id?: string | null;
          document_id?: string | null;
          created_by?: string | null;
          title: string;
          description?: string | null;
          due_date?: string | null;
          due_time?: string | null;
          priority?: TaskPriority;
          remind_before_minutes?: number | null;
          reminder_sent_at?: string | null;
          calendar_event_id?: string | null;
          calendar_event_url?: string | null;
          overdue_notified_on?: string | null;
          status?: TaskStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          chatbot_id?: string | null;
          document_id?: string | null;
          created_by?: string | null;
          title?: string;
          description?: string | null;
          due_date?: string | null;
          due_time?: string | null;
          priority?: TaskPriority;
          remind_before_minutes?: number | null;
          reminder_sent_at?: string | null;
          calendar_event_id?: string | null;
          calendar_event_url?: string | null;
          overdue_notified_on?: string | null;
          status?: TaskStatus;
          created_at?: string;
        };
      };
      generated_documents: {
        Row: {
          id: string;
          organization_id: string;
          chatbot_id: string | null;
          created_by: string | null;
          title: string;
          content: string;
          origin: GeneratedDocumentOrigin;
          memory_document_id: string | null;
          exports: GeneratedDocumentExport[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          chatbot_id?: string | null;
          created_by?: string | null;
          title: string;
          content: string;
          origin?: GeneratedDocumentOrigin;
          memory_document_id?: string | null;
          exports?: GeneratedDocumentExport[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          chatbot_id?: string | null;
          created_by?: string | null;
          title?: string;
          content?: string;
          origin?: GeneratedDocumentOrigin;
          memory_document_id?: string | null;
          exports?: GeneratedDocumentExport[];
          created_at?: string;
          updated_at?: string;
        };
      };
      scheduled_emails: {
        Row: {
          id: string;
          organization_id: string;
          generated_document_id: string;
          recipients: string[];
          subject: string;
          message: string | null;
          format: DocumentExportFormat;
          send_at: string;
          status: ScheduledEmailStatus;
          error: string | null;
          sent_at: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          generated_document_id: string;
          recipients: string[];
          subject: string;
          message?: string | null;
          format?: DocumentExportFormat;
          send_at?: string;
          status?: ScheduledEmailStatus;
          error?: string | null;
          sent_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          generated_document_id?: string;
          recipients?: string[];
          subject?: string;
          message?: string | null;
          format?: DocumentExportFormat;
          send_at?: string;
          status?: ScheduledEmailStatus;
          error?: string | null;
          sent_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
      };
      api_keys: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          key_prefix: string;
          key_hash: string;
          chatbot_ids: string[] | null;
          can_write: boolean;
          can_update: boolean;
          can_delete: boolean;
          can_configure: boolean;
          created_by: string | null;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          key_prefix: string;
          key_hash: string;
          chatbot_ids?: string[] | null;
          can_write?: boolean;
          can_update?: boolean;
          can_delete?: boolean;
          can_configure?: boolean;
          created_by?: string | null;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          name?: string;
          chatbot_ids?: string[] | null;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
      };
      usage_events: {
        Row: {
          id: string;
          organization_id: string;
          chatbot_id: string | null;
          kind: UsageKind;
          input_tokens: number;
          output_tokens: number;
          audio_seconds: number;
          credits: number;
          visitor_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          chatbot_id?: string | null;
          kind: UsageKind;
          input_tokens?: number;
          output_tokens?: number;
          audio_seconds?: number;
          credits?: number;
          visitor_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          chatbot_id?: string | null;
          kind?: UsageKind;
          input_tokens?: number;
          output_tokens?: number;
          audio_seconds?: number;
          credits?: number;
          visitor_id?: string | null;
          created_at?: string;
        };
      };
      usage_alerts: {
        Row: { organization_id: string; period_start: string; threshold: number; sent_at: string };
        Insert: { organization_id: string; period_start: string; threshold: number; sent_at?: string };
        Update: { organization_id?: string; period_start?: string; threshold?: number; sent_at?: string };
      };
      connector_interests: {
        Row: { id: string; organization_id: string; user_id: string | null; connector: string; created_at: string };
        Insert: { id?: string; organization_id: string; user_id?: string | null; connector: string; created_at?: string };
        Update: { id?: string; organization_id?: string; user_id?: string | null; connector?: string; created_at?: string };
      };
      connections: {
        Row: {
          id: string;
          organization_id: string;
          provider: ConnectionProvider;
          account_email: string | null;
          scopes: string[];
          permissions: ConnectorPermission[];
          refresh_token: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          provider: ConnectionProvider;
          account_email?: string | null;
          scopes?: string[];
          permissions?: ConnectorPermission[];
          refresh_token: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          provider?: ConnectionProvider;
          account_email?: string | null;
          scopes?: string[];
          permissions?: ConnectorPermission[];
          refresh_token?: string;
          created_by?: string | null;
          created_at?: string;
        };
      };
      import_jobs: {
        Row: ImportJobRow;
        Insert: {
          id?: string;
          organization_id: string;
          chatbot_id: string;
          kind?: 'catalog' | 'facets';
          status?: ImportJobStatus;
          filename: string;
          file_format: CatalogFileFormat;
          storage_path: string;
          created_by?: string | null;
          api_key_id?: string | null;
          confirm_fields?: boolean;
          remove_missing?: boolean;
          read_product_pages?: boolean;
          source_url?: string | null;
          auto_sync?: boolean;
        };
        Update: Partial<Omit<ImportJobRow, 'id' | 'organization_id' | 'chatbot_id'>>;
      };
      site_imports: {
        Row: SiteImportRow;
        Insert: Pick<SiteImportRow, 'organization_id' | 'chatbot_id' | 'site_url' | 'urls' | 'total'> &
          Partial<Pick<SiteImportRow, 'created_by' | 'api_key_id'>>;
        Update: Partial<Omit<SiteImportRow, 'id' | 'organization_id' | 'chatbot_id'>>;
      };
      catalog_sources: {
        Row: CatalogSourceRow;
        Insert: {
          chatbot_id: string;
          organization_id: string;
          url: string;
          filename: string;
          sync_frequency?: CatalogSyncFrequency;
          remove_missing?: boolean;
          read_product_pages?: boolean;
          consecutive_failures?: number;
          paused_at?: string | null;
          pause_notified_at?: string | null;
          last_sync_at?: string | null;
          last_sync_job_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<CatalogSourceRow, 'chatbot_id' | 'organization_id' | 'created_at'>>;
      };
      /** Battements de cœur des services du VPS (migration 0072, roadmap V2 P6.16) ; client admin seulement. */
      service_heartbeats: {
        Row: { name: string; seen_at: string };
        Insert: { name: string; seen_at?: string };
        Update: { seen_at?: string };
      };
      admin_access_log: {
        Row: { id: string; admin_user_id: string; organization_id: string; action: string; created_at: string };
        Insert: { id?: string; admin_user_id: string; organization_id: string; action: string; created_at?: string };
        Update: { action?: string };
      };
    };
    Functions: {
      platform_capacity: {
        Args: Record<string, never>;
        Returns: { database_bytes: number; storage_bytes: number; storage_files: number }[];
      };
      org_storage_bytes: {
        Args: { p_organization_id: string };
        Returns: number;
      };
      storage_object_sizes: {
        Args: { p_paths: string[] };
        Returns: { path: string; size_bytes: number }[];
      };
      product_stats_hit: {
        Args: { p_chatbot_id: string; p_products: string[]; p_kind: 'shown' | 'click' };
        Returns: undefined;
      };
      rate_hit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: { allowed: boolean; retry_after: number }[];
      };
      mcp_rate_hit: {
        Args: { p_key_id: string; p_bucket: string; p_limit: number; p_window_seconds: number };
        Returns: { allowed: boolean; retry_after: number }[];
      };
      /** Migration 0077 : compte plusieurs unités d'un coup, ou refuse sans rien compter. */
      mcp_rate_add: {
        Args: { p_key_id: string; p_bucket: string; p_amount: number; p_limit: number; p_window_seconds: number };
        Returns: { allowed: boolean; retry_after: number }[];
      };
      claim_site_import: {
        Args: Record<string, never>;
        Returns: SiteImportRow[];
      };
      claim_import_job: {
        Args: Record<string, never>;
        Returns: ImportJobRow[];
      };
      org_usage_totals: {
        Args: { p_organization_id: string; p_since: string };
        Returns: { credits: number; transcription_seconds: number }[];
      };
      org_original_sizes: {
        Args: { p_organization_id: string };
        Returns: { path: string; size_bytes: number }[];
      };
      create_organization: {
        Args: { org_name: string };
        Returns: Database['public']['Tables']['organizations']['Row'];
      };
      is_org_member: {
        Args: { org_id: string };
        Returns: boolean;
      };
      is_org_admin: {
        Args: { org_id: string };
        Returns: boolean;
      };
      chatbot_stats_messages: {
        Args: { p_chatbot_id: string; p_since: string; p_visitors_only: boolean; p_limit?: number };
        Returns: {
          id: string;
          conversation_id: string;
          role: MessageRole;
          content: string;
          no_context: boolean;
          feedback: MessageFeedback | null;
          created_at: string;
        }[];
      };
    };
  };
}
