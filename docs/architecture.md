# Architecture

Vue d'ensemble des composants, des bases de données et des flux de données.
Référence technique — pour le guide de mise en prod, voir `docs/deployment.md`.

## Composants et topologie de déploiement cible

```mermaid
flowchart TB
    subgraph Visiteurs["Visiteurs / clients"]
        Browser["Navigateur<br/>(dashboard Corpus.ai)"]
        EmbedSite["Site tiers d'un client<br/>(widget.js / iframe embed)"]
    end

    subgraph Vercel["Vercel (Next.js, App Router)"]
        App["App Next.js<br/>pages + API routes<br/>app/api/chat, app/api/public-chat,<br/>app/api/documents/upload..."]
    end

    subgraph VPS["VPS (Docker, auto-hébergé)"]
        Caddy["Caddy (reverse proxy)<br/>TLS + Basic Auth"]
        ES[("Elasticsearch<br/>index documents_chunks<br/>(alias -> index physique versionné)")]
        OCR["Service OCR<br/>(Tesseract + poppler-utils)"]
        Caddy --> ES
        Caddy --> OCR
    end

    subgraph SupabaseCloud["Supabase Cloud"]
        PG[("Postgres<br/>orgs, chatbots, documents,<br/>conversations, messages...")]
        Auth["Auth<br/>(comptes utilisateurs)"]
        Storage[("Storage<br/>fichiers sources uploadés")]
        Cron["pg_cron<br/>purge RGPD quotidienne"]
        Cron --> PG
    end

    subgraph OpenAICloud["OpenAI API"]
        Embeddings["Embeddings<br/>text-embedding-3-small"]
        ChatModel["Chat<br/>gpt-5.6-luna"]
    end

    Browser -->|HTTPS| App
    EmbedSite -->|HTTPS, POST /api/public-chat| App
    App -->|requêtes SQL via supabase-js| PG
    App -->|auth, sessions| Auth
    App -->|upload/lecture fichiers| Storage
    App -->|HTTPS + auth| Caddy
    App -->|HTTPS + secret partagé, PDF scanné uniquement| Caddy
    App -->|embeddings + génération| Embeddings
    App -->|génération réponse| ChatModel
```

**Pourquoi un VPS pour Elasticsearch et pas un service managé** : décision
actuelle pour rester sur deux fournisseurs (Supabase + OpenAI) plutôt que
trois ; un ES managé (Elastic Cloud) reste une option si l'auto-hébergement
devient un fardeau opérationnel. Voir `docs/deployment.md` pour le
compose de prod (sécurité activée, contrairement à `docker-compose.yml`
qui est dev-only).

## Bases de données et ce qu'elles contiennent

| Store | Rôle | Contenu | Notes |
|---|---|---|---|
| **Postgres (Supabase)** | Source de vérité métier, multi-tenant | `organizations`, `chatbots`, `documents` (métadonnées), `conversations`/`messages` (chiffrés en AES-256-GCM), `custom_templates`, `users_organizations` | RLS sur toutes les tables, scopées par `organization_id` (directement ou via jointure). Voir `supabase/migrations/`. |
| **Supabase Storage** | Fichiers sources uploadés | PDF/DOCX/TXT/MD/CSV/XLSX bruts, à `{organization_id}/{chatbot_id}/{document_id}-{filename}` | RLS basée sur le 1er segment du chemin. Pas le contenu indexé — juste l'original, pour re-traitement éventuel. |
| **Elasticsearch** | Index de recherche hybride | `documents_chunks` (alias) → chunks de texte + vecteurs d'embedding (1536 dims), `organization_id`/`chatbot_id`/`document_id` en `keyword` | **Pas de RLS native** — l'isolation multi-tenant est appliquée à la main dans `lib/rag/elasticsearch.ts` (filtre obligatoire sur `organization_id` + `chatbot_id` à chaque requête). Point critique à ne jamais contourner. Analyseur français (stemming) depuis l'item 39 du roadmap. |
| **Service OCR** | Fallback OCR pour les PDF scannés (`ocr-service/`, item 7 du roadmap) | Ne stocke rien — reçoit un PDF, renvoie le texte reconnu (Tesseract), rien de persisté côté service | Appelé uniquement quand `lib/rag/extract.ts` détecte un PDF sans texte natif. Optionnel : non configuré, un tel PDF est simplement rejeté. Secret partagé (`OCR_SERVICE_SECRET`), pas de RLS applicable (pas de base de données). |

## Type de corpus et visibilité (roadmap V2 P6.1)

Un corpus (ligne de `chatbots`) porte deux notions distinctes :
- `use_case` : la **visibilité** et les onglets (`site_widget` public avec
  widget, `second_cerveau` privé, `paperwork_digitizer` analyseur). C'est elle
  que vérifient les accès publics (`lib/chat/publicChatAccess.ts`) ; le bouton
  public / privé la fait basculer.
- `corpus_type` (migration 0053) : le **type** choisi à la création
  (`catalogue`, `site`, `equipe` pour Documents internes, `analyse`), qui
  décide seulement de ce que la page affiche (sections de l'onglet
  Connaissances, `knowledgeSections` dans `lib/ai/corpusModels.ts`) ;
  `sections` (migration 0054), choisies à la création ou dans Réglages,
  remplacent celles du type. La création assistée par l'IA
  (`lib/ai/corpusSetup.ts`) propose type, sections, capacités et comportement. Sans la colonne, `corpusTypeOf` le déduit de la
  visibilité et des champs du catalogue.

## Flux : ingestion d'un document

```mermaid
sequenceDiagram
    participant U as Utilisateur (dashboard)
    participant API as API Next.js<br/>(upload/route.ts)
    participant Storage as Supabase Storage
    participant PG as Postgres
    participant Extract as lib/rag/extract.ts +<br/>lib/rag/chunking.ts
    participant OpenAI as OpenAI Embeddings
    participant ES as Elasticsearch

    U->>API: POST fichier (PDF/DOCX/TXT/MD/CSV/XLSX)
    API->>Storage: sauvegarde le fichier original
    API->>PG: crée la ligne documents (status: pending)
    API-->>U: réponse immédiate (202)
    Note over API: traitement continue en tâche de fond (waitUntil)
    API->>Extract: extraction texte + découpage en chunks
    API->>OpenAI: embedTexts(chunks)
    OpenAI-->>API: vecteurs (1536 dims) par chunk
    API->>ES: bulk index (content, embedding, organization_id, chatbot_id...)
    API->>PG: update documents (status: indexed | error)
    U->>API: GET /api/documents/[id] (polling 2s)
    API-->>U: statut à jour
```

Import de catalogue (item 105) : le fichier (CSV, JSON, Excel) ne passe pas
par Vercel. `POST /api/imports` (ou l'outil MCP `import_catalog`) crée une
ligne `import_jobs` et une adresse d'envoi signée ; le navigateur (ou `curl`)
dépose le fichier dans Storage ; `POST /api/imports/[id]/start` le met en
file. Le travailleur du VPS (`scripts/import-worker.mts`, service `worker` de
`docker-compose.prod.yml`) prend la tâche (`claim_import_job`, `for update
skip locked`), lit le fichier (`lib/catalog/parseCatalog.ts`) et crée une
fiche Markdown par produit (`source_provider = 'catalog'`, `external_id` =
clé du produit). Synchronisation par différence (`lib/catalog/
runCatalogImport.ts`) : un produit de même empreinte n'est pas réindexé, un
produit modifié est mis à jour à sa place. Indexation standard uniquement.
L'avancement est enregistré à chaque lot de 25 ; une tâche sans signe de vie
depuis 10 minutes est reprise depuis le début, sans doublon.

Contexte par segment (item 105) : avant l'embedding, chaque segment reçoit
un en-tête court (`lib/rag/chunkContext.ts`) : `Document : <titre>`, plus les
lignes « Clé : valeur » qui ouvrent le document (prix, durée, lien d'une
fiche produit), 600 caractères au plus. Un segment du milieu d'un document
reste ainsi trouvable et citable seul. `get_document` (MCP) retire cet
en-tête avant de recoller le texte. Un Markdown ajouté par MCP ou généré
garde ses intertitres `#` pour que le découpage se fasse par section.

Originaux (item 100) : chaque document garde dans Storage ce qui a été
réellement lu, rattaché par `documents.storage_path` : le fichier envoyé (ci-
dessus) ou importé d'un connecteur, le HTML d'une page web au moment de sa
lecture (remplacé quand une actualisation change son contenu), le Markdown
d'un texte ajouté par MCP (`lib/rag/originals.ts`). Le dashboard le rouvre
par `GET /api/documents/[id]/original`, qui redirige vers un lien signé
d'une minute (lecture filtrée par la RLS du document et du bucket), et le
serveur MCP par `get_original`. L'espace occupé se lit dans
`storage.objects` (fonction `org_original_sizes`, migration 0048) et se
compare au plafond du palier (`PLAN_STORAGE_LIMITS`).

## Flux : question dans le chat (RAG)

```mermaid
sequenceDiagram
    participant U as Utilisateur / visiteur
    participant API as /api/chat ou<br/>/api/public-chat
    participant OpenAI as OpenAI
    participant ES as Elasticsearch
    participant PG as Postgres

    U->>API: question (+ conversationId optionnel)
    API->>PG: charge l'historique de la conversation (déchiffré)
    API->>OpenAI: rewriteQuery(question)
    OpenAI-->>API: semanticQuery + keywordQuery + critères (lieu, prix, durée, tri…)
    API->>OpenAI: embedText(semanticQuery)
    OpenAI-->>API: vecteur de la requête
    API->>ES: facetSearch (fiches à critères, filtrées, triées, total exact ; critères relâchés si rien)
    ES-->>API: fiches résumées (8 au plus)
    API->>ES: hybridSearch (BM25 + kNN, filtré org+chatbot + mêmes critères, 2 segments par document)
    ES-->>API: chunks candidats (fusionnés par RRF)
    API->>OpenAI: rerankChunks(question brute, chunks)
    OpenAI-->>API: chunks réordonnés/filtrés (max 5)
    API->>OpenAI: streamAnswer(system prompt + note de recherche + fiches + chunks + historique)
    OpenAI-->>U: réponse en streaming (SSE)
    API->>PG: appendTurn (question + réponse chiffrées)
```

Recherche commune (roadmap V2 P3.1, P3.1 bis, P3.2) : `lib/rag/retrieve.ts`
(`retrieveForQuestion`) sert le chat, le widget, `ask_corpus` et
`search_corpus`. Chaque corpus porte ses **champs du catalogue**
(`chatbots.catalog_fields`, migration 0052, `lib/catalog/catalogFields.ts`) :
nom, type (liste, texte, lieu, prix, nombre, durée), unité, colonnes reconnues,
dans l'ordre d'importance ; choisis dans un modèle (catalogue, voyage,
matériaux) ou proposés à l'import d'un fichier (`lib/catalog/detectFields.ts`).
À l'indexation, `lib/rag/facets.ts` lit les lignes « Clé : valeur » d'en-tête
selon ces champs et les recopie sur chaque segment, dans deux emplacements
génériques `nested` de l'index commun : `facet_terms` (texte, listes, lieux
enrichis de leur pays, zone et continent par `lib/rag/geo.ts`) et
`facet_numbers` (prix, nombres, durées) ; jamais un champ Elasticsearch par
colonne de client. La reformulation reçoit les champs du corpus et renvoie les
filtres et le tri de la question. Un document sans en-tête n'a pas de
critères et reste toujours cherchable. Changer les champs recalcule les
critères de tout le corpus directement dans Elasticsearch
(`lib/rag/refreshFacets.ts`), sans relire les textes ni recalculer les
vecteurs. Les champs sont ajoutés au mapping de l'index existant à la première
indexation (`ensureChunksIndex`), sans réindexation Elasticsearch.

## Flux : outil IA du client via MCP (item 97)

`/api/mcp` (guide : `docs/mcp.md`) : l'outil envoie une clé d'API
(`Authorization: Bearer corpus_…`). La route vérifie son hachage dans
`api_keys` (client admin, aucune session), puis crée une instance du serveur
MCP pour cette requête. `search_corpus` reprend le début du flux de chat
(reformulation, embedding, `hybridSearch` filtré org + corpus, rerank) et
renvoie les extraits sans rédiger : c'est le modèle du client qui répond.
`list_documents` et `get_document` lisent Postgres et Elasticsearch, filtrés
sur l'organisation de la clé et les corpus qu'elle ouvre.

Écriture (item 99), seulement avec une clé `can_write` : `add_document` et
`add_url` créent une ligne `documents` (`source_provider = 'mcp'`,
`api_key_id`) dans un corpus Assistant ouvert à la clé, après les mêmes
contrôles qu'un envoi depuis l'application (quota de crédits, plafond de
documents), puis lancent l'indexation après la réponse (`waitUntil`) :
`reindexDocumentFromText` pour un texte, `processUrlDocument` (garde-fou
SSRF compris) pour une page. Jamais dans un corpus Site web.
`get_document_status` en donne l'issue.

Modification et suppression (item 104), chacune avec son droit
(`can_update`, `can_delete`), sur tout document d'un corpus Assistant ouvert
à la clé. `update_document` (Markdown seulement) réécrit l'original, puis
`reindexDocumentFromText` remplace les segments ; si l'empreinte
`content_hash` est inchangée, rien n'est réindexé. `delete_document` passe
par `lib/documents/deleteDocument.ts`, le même code que la suppression depuis
l'application (segments Elasticsearch, original Storage, ligne).
`delete_documents` et la route `POST /api/documents/bulk-delete` (sélection
multiple des pages Documents et Connaissances) passent par
`lib/documents/deleteDocuments.ts`, qui applique la même suppression 5 par 5.

## Isolation multi-tenant — récapitulatif

- **Postgres** : RLS sur chaque table, scopée par `organization_id`.
- **Storage** : policy RLS sur le chemin (`{organization_id}/...`).
- **Elasticsearch** : aucune RLS native — filtre applicatif obligatoire
  (`organization_id` + `chatbot_id`) dans `hybridSearch`,
  `deleteDocumentChunks`, `deleteOrganizationChunks`. Toute nouvelle route
  qui touche l'index doit respecter ce filtre.
- **Chiffrement applicatif** : `content`/`sources` des messages chiffrés en
  AES-256-GCM avant insertion Postgres (`lib/crypto.ts`) — protège même
  contre un accès direct avec la clé service-role.

## Design system (roadmap V2 P6.6)

Direction « V2 » (validée le 2026-12-12, maquette « Landing v2 » de la toile de
design) : nuit profonde et blanc net, vert signal pour ce qui est vivant, bleu
pour l'action secondaire, une seule famille de titres très serrés, le mono
réservé aux petites étiquettes. Fil rouge : la « pieuvre » (le corpus au
centre, ses sources, les endroits où il répond). Audit et maquettes :
`docs/design/`.

**Jetons** (`tailwind.config.ts`, jamais de couleur en dur) :
- `slate` (neutres froids) : fond `slate-50`, filets `slate-200`, bordure de
  champ `slate-400` (3:1), libellés `slate-500` (minimum pour un texte utile),
  texte second `slate-600`, encre `slate-900` ;
- `night` : fonds sombres (en-tête et bandeaux de la page d'accueil), texte en
  `night-100` à `night-400` ;
- `signal` (vert acide) : ce qui est vivant et l'action principale sur fond
  sombre ; jamais en texte sur fond clair ;
- encre `slate-900` : action principale sur fond clair, sélection (onglets,
  entrée active du menu, carte choisie, palier en cours), pastilles d'icône
  (`IconBadge`, fond encre et pictogramme vert signal) ;
- `brand` : liens, repères mono, focus, pastilles d'information claires,
  interrupteurs ; jamais en aplat foncé ; `brass` : ce qui
  attend une action ; `success` / `danger` : états ;
- tailles : `text-sm` = 15 px, `text-xs` = 13 px, rien en dessous dans
  l'interface ; ombres `shadow-float` (ce qui flotte) et `shadow-lifted`
  (éléments 3D de la page d'accueil) ;
- animations `animate-ring`, `animate-drift`, `animate-breathe`,
  `animate-caret`, toujours derrière `motion-safe:`.

**Composants** :
- `components/ui/Page.tsx` : `PageHeader` (repère mono bleu, titre Jakarta
  800), `Eyebrow`, `SectionHeading` (titre de bloc d'un onglet, des
  réglages ou de l'aide), `Stat` (chiffre clé sur carte, courbe facultative) ;
- `Button` / `ButtonLink` / `buttonClass()` : `primary` à l'encre (un par
  écran), `secondary`, `ghost`, `danger`, `destructive` ; 44 px en `md` ;
- `Card`, `Badge` (`dot`, `live`), `Input`, `Textarea`, `Select`, `Label`,
  `FieldError` ;
- `Dialog` (portail, focus retenu, Échap) et `useConfirm()` à la place de
  `window.confirm()` ; `Pagination` ; `Skeleton` ;
- page d'accueil : `components/landing/Pieuvre.tsx` (SVG animé sans
  JavaScript) et `components/landing/MetierDemo.tsx` (onglets accessibles,
  produits des catalogues de `test-data/`).

**Règles d'usage** : une fenêtre passe toujours par `Dialog` ; tout champ a un
`<Label htmlFor>` ; tout bouton d'icône a un `aria-label` ; le widget public
prend la couleur du client par `style` (seule exception au « Tailwind
uniquement ») et la couleur de son texte par `readableTextOn()` ; aucun émoji ;
aucun prix, produit ou chiffre inventé dans une démonstration. Rayons : champs
et boutons `rounded-lg`/`rounded-xl`, cartes `rounded-2xl`.

**Vocabulaire** (décision du 2026-12-13) : l'objet que l'on crée s'appelle
« corpus » partout (offres, page d'accueil, tableau de bord, aide, messages
d'erreur), avec ses quatre modèles : Catalogue produits, Site et FAQ,
Documents internes, Analyse de documents ; « widget » pour ce qui se passe
sur le site du client. « Assistant IA » ne reste que dans la mention légale
du widget (règlement européen sur l'IA), les noms de modèles de comportement
et le libellé de type renvoyé aux outils d'IA (MCP), figé par ses tests.
