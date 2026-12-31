import type { OrgPlan, OrgOverageMode } from '@/types/database';

/**
 * Plan constants only, deliberately split out of lib/billing/usage.ts so this stays
 * importable from client components (e.g. components/CreateCorpusDialog.tsx,
 * components/OrgSettingsForm.tsx). lib/billing/usage.ts pulls in lib/logger.ts (writes to the filesystem,
 * Node-only) for its error logging; a client component
 * importing anything from that module, even just these constants, drags
 * lib/logger.ts's `node:path`/`fs` imports into the browser bundle and
 * breaks the build. See docs/roadmap.md item 17.
 */

// Quotas mensuels en crédits (docs/roadmap.md item 81). 1 crédit ≈ 2,5
// questions courantes : lib/billing/credits.ts convertit les tokens réellement
// consommés en crédits. Une question longue (gros documents, long
// historique) en coûte davantage ; l'analyse ou l'indexation d'un document
// aussi. Grille décidée le 2026-11-29 (étude « Business plan, modèle
// économique et paliers d'hébergement »).
export const PLAN_LIMITS: Record<OrgPlan, number | null> = {
  free: 30,
  solo: 400,
  pro: 1000,
  pme: 3000,
  metier: null, // sur devis, pas de quota fixe
};

/**
 * Plafond quotidien de crédits consommés par le widget public d'une
 * organisation gratuite : un seul visiteur curieux ne doit pas vider le
 * quota du mois en une journée. null = pas de plafond quotidien.
 */
export const PLAN_DAILY_PUBLIC_LIMITS: Record<OrgPlan, number | null> = {
  free: 5,
  solo: null,
  pro: null,
  pme: null,
  metier: null,
};

/** Questions par visiteur du widget public et par jour, tous paliers (anti-abus). */
export const VISITOR_DAILY_QUESTION_LIMIT = 40;

/** Minutes de transcription de réunions incluses par mois. null = sans plafond. */
export const PLAN_TRANSCRIPTION_MINUTES: Record<OrgPlan, number | null> = {
  free: 0,
  solo: 0,
  pro: 0,
  pme: 300,
  metier: null,
};

// Entitlement caps (docs/roadmap.md item 56), enforced at creation time
// only (app/api/chatbots/route.ts, app/api/organizations/[id]/members/
// route.ts): never retroactively removes an existing chatbot/member if
// an org's plan changes. null = unlimited.
export const PLAN_CHATBOT_LIMITS: Record<OrgPlan, number | null> = {
  free: 1,
  solo: 1,
  pro: 3,
  pme: null,
  metier: null,
};

export const PLAN_MEMBER_LIMITS: Record<OrgPlan, number | null> = {
  free: 1,
  solo: 1,
  pro: 2,
  pme: null,
  metier: null,
};

export const PLAN_LABELS: Record<OrgPlan, string> = {
  free: 'Gratuit',
  solo: 'Solo',
  pro: 'Pro',
  pme: 'PME',
  metier: 'Métier',
};

// Franchise en base de TVA : le prix affiché est le prix payé. Si l'entreprise
// devient redevable de la TVA, passer cette mention à « HT » et ajouter « HT » aux prix.
export const PRICE_TAX_NOTE = 'TVA non applicable, art. 293 B du CGI';

// Affichage uniquement. Le montant réellement débité est celui configuré dans
// Stripe (STRIPE_PRICE_SOLO/PRO/PME).
export const PLAN_PRICE_LABELS: Record<'solo' | 'pro' | 'pme', string> = {
  solo: '19 € / mois',
  pro: '79 € / mois',
  pme: '199 € / mois',
};

export const PLAN_PRICES: Record<OrgPlan, string> = {
  free: '0 €',
  solo: '19 €',
  pro: '79 €',
  pme: '199 €',
  metier: '499 €',
};

/** Paliers dont le prix affiché est un minimum (« Dès »). */
export const PLAN_PRICE_FROM: OrgPlan[] = ['metier'];

/** Mise en route (roadmap V2 P1.3) : prestation payée une seule fois, commandée par contact direct, hors Stripe Checkout. */
export const SETUP_FEE = '390 €';
export const SETUP_FEE_TITLE = 'Mise en route : on installe tout pour vous';
export const SETUP_FEE_INCLUDES = [
  'Import de votre catalogue',
  'Réglage des critères de recherche et du ton de l’assistant',
  'Installation sur votre site',
];

/** Ce qui est compris dans l'indexation, selon le palier (roadmap V2 P1.4). */
export const INDEXING_NOTE =
  'L’indexation de vos documents et de votre catalogue est incluse dans tous les paliers qui y donnent accès. La lecture approfondie par l’IA est une option des paliers PME et Métier, décomptée en crédits.';

/** Ce que couvre un palier sans quota fixe. */
export const CUSTOM_QUOTE_LABEL = 'Sur devis pour une demande sur mesure';

export const PLAN_TAGLINES: Record<OrgPlan, string> = {
  free: 'Pour découvrir, sans engagement',
  solo: 'Un indépendant, un corpus',
  pro: 'Un professionnel, plusieurs usages',
  pme: 'Une équipe, tous les outils',
  metier: 'Volumes élevés, besoins spécifiques',
};

// Source unique des contenus de paliers : la landing (app/page.tsx) et le
// dashboard les lisent ici pour ne jamais décrire un palier différemment.
export const PLAN_FEATURES: Record<OrgPlan, string[]> = {
  free: ['1 corpus', 'Widget intégrable, avec la mention « Propulsé par »', '5 crédits par jour depuis le widget (environ 12 questions)'],
  solo: [
    '1 corpus : votre site, votre FAQ ou vos documents',
    'Widget intégrable sur votre site',
    'Connecteurs Drive, OneDrive, Dropbox, Notion (bientôt)',
    'Demandes de rendez-vous via votre agenda (bientôt)',
  ],
  pro: [
    'Catalogue produits, avec recherche par critères (budget, dimensions…)',
    '3 corpus',
    "Jusqu'à 2 membres",
    'Analyseur de documents et export CSV',
    'Widget sans mention « Propulsé par »',
    'Connecteurs de fichiers et d’agenda (bientôt)',
  ],
  pme: [
    'Corpus et membres illimités',
    '300 minutes de transcription audio',
    'Lecture approfondie par l’IA',
    'Lecture des fichiers envoyés par les visiteurs',
    'Envoi des prospects vers votre CRM',
    'Créneaux de rendez-vous proposés aux visiteurs (bientôt)',
    'Fiches produit avec image et lien dans le widget',
  ],
  metier: ['Volume et intégrations sur mesure', 'Accompagnement à la mise en place', 'Option hébergement en France'],
};

/**
 * Plans entitled to AI-assisted indexing (docs/roadmap.md item 18), a
 * premium feature with a real per-document LLM cost, unlike the rest of
 * the pipeline. Enforced in app/api/chatbots/[id]/route.ts; soft-gated
 * like everything else plan-related (item 17: the plan label itself
 * isn't billing-enforced yet).
 */
export const AI_INDEXING_ALLOWED_PLANS: OrgPlan[] = ['pme', 'metier'];

/**
 * Plans entitled to the document analyzer (docs/roadmap.md item 24; item 70
 * merged the former contract analyzer into this same use_case, format
 * 'contrat'), a premium feature for the same reason as AI indexing above
 * (real per-document LLM cost). Enforced at creation time in
 * app/api/chatbots/route.ts.
 */
export const PAPERWORK_DIGITIZER_ALLOWED_PLANS: OrgPlan[] = ['pro', 'pme', 'metier'];

/**
 * Paliers qui ont droit au catalogue produits (décision du 2026-12-21) : le
 * cœur de l'offre commence au Pro ; le Solo reste au site, à la FAQ et aux
 * documents. Vérifié à la création d'un corpus Catalogue, à l'import et au
 * réglage des champs du catalogue.
 */
export const CATALOG_ALLOWED_PLANS: OrgPlan[] = ['pro', 'pme', 'metier'];

/**
 * Plans entitled to the meeting audio recorder (docs/roadmap.md item 46),
 * same reasoning as AI indexing above (real per-minute transcription cost
 * via gpt-transcribe). Enforced in app/api/documents/upload/route.ts (the
 * recorder reuses the generic upload endpoint — see lib/rag/extract.ts's
 * 'audio' file type).
 */
export const AUDIO_TRANSCRIPTION_ALLOWED_PLANS: OrgPlan[] = ['pme', 'metier'];

/**
 * Plans entitled to the chatbot reading files visitors send (docs/roadmap.md
 * item 63), a premium feature for the same reason as AI indexing (real
 * per-file extraction cost, OCR included, plus the file's text in every
 * following prompt). Enforced when the option is turned on
 * (app/api/chatbots/[id]/route.ts).
 */
export const VISITOR_FILE_ANALYSIS_ALLOWED_PLANS: OrgPlan[] = ['pme', 'metier'];

/**
 * Plans entitled to the outgoing lead webhook (docs/roadmap.md item 62):
 * connecting leads to a CRM, Zapier or Make is a business feature, kept to
 * the upper tiers. Enforced when the URL is set (lib/agent/leadWebhookConfig.ts);
 * soft-gated like the other premium features, a downgrade doesn't wipe an
 * existing webhook.
 */
export const LEAD_WEBHOOK_ALLOWED_PLANS: OrgPlan[] = ['pme', 'metier'];

/**
 * Plans whose public widget shows « Propulsé par Corpus.ai » (docs/roadmap.md
 * item 60). Pro and above get the widget without the mention, a selling
 * point that costs nothing to run. Read in app/embed/[chatbotId]/page.tsx.
 */
export const WIDGET_BRANDING_PLANS: OrgPlan[] = ['free', 'solo'];

/**
 * Connecteurs externes (Google Drive pour commencer, docs/roadmap.md item
 * 80) : disponibles dès le palier Solo. Un connecteur coûteux (WhatsApp)
 * pourra avoir son propre palier plus tard.
 */
export const CONNECTORS_ALLOWED_PLANS: OrgPlan[] = ['solo', 'pro', 'pme', 'metier'];

/**
 * Agent de lecture des documents (docs/roadmap.md item 84) : une question sur
 * toute une série de documents en coûte plusieurs crédits (chaque document
 * est relu), trop pour les 30 crédits du palier Gratuit.
 */
export const DOCUMENT_AGENT_ALLOWED_PLANS: OrgPlan[] = ['solo', 'pro', 'pme', 'metier'];

/** Documents générés (compte rendu, courrier, tableau) : à partir de Solo, plus annoncés dans les paliers ni dans le menu depuis le 2026-12-22 (aucun en prod). */
export const GENERATED_DOCS_ALLOWED_PLANS: OrgPlan[] = ['solo', 'pro', 'pme', 'metier'];

// Serveur MCP (docs/roadmap.md item 97) : les outils IA du client lisent ses
// corpus avec une clé d'API. Mêmes paliers que les connecteurs et l'agent.
export const MCP_ALLOWED_PLANS: OrgPlan[] = ['solo', 'pro', 'pme', 'metier'];

/**
 * Dépassement (docs/roadmap.md items 17/36/81) : crédits par tranche et prix
 * par tranche une fois le quota inclus dépassé, en overage_mode 'auto_bill'
 * (lib/billing/usage.ts checkQuota, lib/billing/stripe.ts chargeOverage). 3 € les 100
 * crédits, aligné sur la landing (décision du 2026-11-29).
 */
export const OVERAGE_BLOCK_SIZE = 100;
export const OVERAGE_CHARGE_CENTS = 300;
/** Prix affiché d'une tranche, tiré du montant débité pour que les deux ne divergent jamais. */
export const OVERAGE_PRICE = `${(OVERAGE_CHARGE_CENTS / 100).toLocaleString('fr-FR')} €`;

export const OVERAGE_MODE_LABELS: Record<OrgOverageMode, string> = {
  block: 'Bloquer au quota',
  auto_bill: 'Débit automatique',
};

/** Ordre d'affichage des paliers, du gratuit au sur-mesure. */
export const PLAN_ORDER: OrgPlan[] = ['free', 'solo', 'pro', 'pme', 'metier'];

/**
 * Nombre maximal de documents par organisation, tous corpus confondus
 * (docs/roadmap.md item 81 ; relevés le 2026-12-09, roadmap V2 P1.2 : un produit
 * de catalogue = un document). Volontairement large : un garde-fou contre
 * l'abus, pas un argument de vente. null = sans plafond.
 */
export const PLAN_DOCUMENT_LIMITS: Record<OrgPlan, number | null> = {
  free: 50,
  solo: 200,
  pro: 10000,
  pme: null,
  metier: null,
};

const MB = 1024 * 1024;

/**
 * Espace de stockage des originaux par organisation, en octets (docs/roadmap.md
 * item 100) : fichiers envoyés ou importés, pages web enregistrées, textes
 * ajoutés par MCP. Bloque un nouvel envoi de fichier au-delà. null = sans
 * plafond (volume sur devis).
 */
export const PLAN_STORAGE_LIMITS: Record<OrgPlan, number | null> = {
  free: 100 * MB,
  solo: 1024 * MB,
  pro: 5 * 1024 * MB,
  pme: 20 * 1024 * MB,
  metier: null,
};

/**
 * Le chatbot de site peut proposer lui-même des créneaux libres de l'agenda
 * connecté (décision du 2026-11-12, docs/roadmap.md item 80). Sans cette
 * option, il vérifie seulement le créneau demandé par le visiteur.
 */
export const SLOT_SUGGESTION_ALLOWED_PLANS: OrgPlan[] = ['pme', 'metier'];

/** Cartes produit (image, prix, disponibilité, lien) sous les réponses du widget : fonction avancée du widget. */
export const PRODUCT_CARDS_ALLOWED_PLANS: OrgPlan[] = ['pme', 'metier'];
