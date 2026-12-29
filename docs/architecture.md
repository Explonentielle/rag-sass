# Architecture

Vue d'ensemble des composants, des données et des flux, mise à jour le
2026-12-23. Le guide de mise en production est dans `docs/deployment.md`,
l'historique des décisions dans `docs/roadmap.md` et `docs/roadmap-v2-journal.md`
(statuts dans `docs/roadmap-v2.md`).

**Comment lire ce document** : la partie 4 dit ce qui est générique et ce qui
est réglage. La partie 6 suit une question de bout en bout, étape par étape,
avec le fichier de chaque étape : c'est le cœur du produit.

## 1. Composants et déploiement

```mermaid
flowchart TB
    subgraph Visiteurs["Visiteurs et clients"]
        Browser["Navigateur<br/>(tableau de bord Corpus.ai)"]
        EmbedSite["Site d'un client<br/>(widget.js)"]
        McpClient["Outil IA du client<br/>(Claude Code, Claude Desktop, Cursor, n8n... via MCP)"]
    end

    subgraph Vercel["Vercel, région Paris (Next.js, App Router)"]
        App["Pages + routes API<br/>app/api/chat, app/api/public-chat,<br/>app/api/mcp, app/api/imports..."]
    end

    subgraph VPS["VPS (Docker)"]
        Caddy["Caddy<br/>TLS + reverse proxy"]
        ES[("Elasticsearch<br/>index documents_chunks")]
        OCR["Service OCR<br/>(Tesseract)"]
        Worker["Travailleur d'import<br/>(scripts/import-worker.mts)"]
        Backup["Sauvegardes quotidiennes<br/>(scripts/backup.mts)"]
        Caddy --> ES
        Caddy --> OCR
        Backup -->|instantanés| ES
    end

    OffsiteS3[("Stockage S3 hors du VPS<br/>(copie des sauvegardes, chiffrée)")]

    subgraph SupabaseCloud["Supabase (Paris)"]
        PG[("Postgres<br/>organisations, corpus, documents,<br/>conversations, import_jobs...")]
        Auth["Auth"]
        Storage[("Storage<br/>originaux des documents")]
    end

    subgraph OpenAICloud["OpenAI"]
        Embeddings["Embeddings<br/>text-embedding-3-small"]
        ChatModel["Modèle de chat<br/>gpt-5.6-luna"]
    end

    Browser --> App
    EmbedSite -->|POST /api/public-chat| App
    McpClient -->|POST /api/mcp| App
    Monitor["Moniteur externe<br/>(UptimeRobot ou Better Stack)"] -->|GET /api/health, toutes les 5 min| App
    App --> PG
    App --> Auth
    App --> Storage
    App --> Caddy
    App --> Embeddings
    App --> ChatModel
    Worker --> PG
    Worker --> Storage
    Worker --> ES
    Worker --> Embeddings
    Backup -->|pg_dump| PG
    Backup -->|copie incrémentale| Storage
    Backup -->|rclone| OffsiteS3
```

Caddy ne fait que le TLS et le renvoi vers chaque service (`Caddyfile`) :
l'authentification est celle d'Elasticsearch (utilisateur et mot de passe,
ou clé d'API) et le secret partagé du service OCR. L'outil IA du client se
branche par une clé d'API en en-tête, sans OAuth : ChatGPT et claude.ai
(web), qui exigent OAuth, ne sont pas pris en charge.

Surveillance (roadmap V2 P6.16) : `GET /api/health` (`lib/monitoring/health.ts`)
vérifie en parallèle, en 3 secondes au plus chacun, Supabase (une ligne lue),
Elasticsearch (`ping`), le service OCR (une réponse HTTP quelconque, hors
erreur de passerelle de Caddy) et le travailleur (battement de cœur de moins
de 5 minutes dans la table `service_heartbeats`, écrit toutes les minutes par
le travailleur, et aucune tâche bloquée en file). Réponse publique minimale,
200 ou 503 avec « ok » ou « ko » par service, détail dans les journaux.
Un moniteur externe gratuit l'appelle toutes les 5 minutes et envoie l'email
d'alerte ; le cron quotidien `purge-conversations` refait les mêmes
vérifications et écrit à `PRODUCT_OWNER_EMAIL` en cas de panne. Le contrôle
`backup` (roadmap V2 P6.17) vaut « ko » si la dernière sauvegarde réussie a
plus de 26 heures.

Sauvegardes (roadmap V2 P6.17, `docs/deployment.md` section 14) : le service
`backup` du VPS (`scripts/backup.mts`, `lib/backup/`) fait chaque nuit un
instantané Elasticsearch dans un dépôt `fs` partagé avec le conteneur
Elasticsearch, un `pg_dump` de la base Supabase (schéma `public` complet,
données du schéma `auth`), une copie incrémentale de tous les compartiments
Storage, puis recopie le tout par `rclone` vers un stockage S3 hors du VPS
(chiffré si configuré). Rétention : 7 quotidiennes et 4 hebdomadaires ;
fichier supprimé dans Supabase gardé 30 jours dans la copie. Un passage
réussi écrit le battement `backup` dans `service_heartbeats`.

Elasticsearch est sur le VPS plutôt que dans un service géré pour rester à
deux fournisseurs (Supabase et OpenAI). Le modèle de chat et celui des
embeddings se règlent par variables d'environnement (`OPENAI_CHAT_MODEL`,
`OPENAI_EMBEDDING_MODEL`).

Dictée en direct (roadmap V2 P6.14 et P6.31) : seul flux où le navigateur parle
directement à OpenAI (audio en WebRTC). La session est ouverte par nos routes
`/api/transcribe/live` et `/api/public-chat/transcribe/live` (`lib/chat/liveCall.ts`) :
le navigateur (`lib/chat/liveDictation.ts`) envoie son offre WebRTC et reçoit la
réponse, jamais de jeton ni de clé. Le serveur raccroche 10 s après la durée
maximale (`after`, 60 s pour un visiteur, 180 s pour un membre).
La durée maximale est décomptée en crédits à l'ouverture, puis soldée à la
durée réelle. Si OpenAI est injoignable, le widget enregistre puis envoie
l'audio à `/api/transcribe` ou `/api/public-chat/transcribe` comme avant.

Widget sur le site d'un client (`docs/integration.md`) : `public/widget.js`
crée une iframe vers `/embed/[chatbotId]`, dont `proxy.ts` refuse le
chargement si le corpus n'est pas public et pose l'en-tête CSP
`frame-ancestors` des sites autorisés. Trois présentations de la même page,
choisies par `resolveEmbedMode` (`lib/chat/embedSearch.ts`) : bulle flottante
(`?widget=1`, `EmbedBubbleWidget`), barre de recherche posée dans la page
(`?mode=search`, `EmbedSearchWidget`, roadmap V2 G2) et cadre brut
(`ChatWidget`). La bulle et la barre envoient à `widget.js`, par
`postMessage`, l'état ouvert ou fermé pour l'une, la hauteur du contenu pour
l'autre ; `widget.js` redimensionne l'iframe. Toutes posent leurs questions à
`/api/public-chat` avec le même identifiant de visiteur
(`lib/chat/visitorId.ts`) et lisent le flux de réponse avec
`lib/chat/chatStream.ts` (texte, sources, cartes produit, fin de réponse).

Relance de panier (roadmap V2 P6.36, `data-cart-reminder="on"`) : `public/widget.js` suit le panier
annoncé par le site et l'activité du visiteur dans le navigateur seulement, puis envoie
`{ source: 'corpus-cart', products, message }` à l'iframe, qui affiche la bulle
(`lib/chat/cartReminder.ts`). Essai : `/demos/boutique`.

Quota du mois épuisé en mode `block` (roadmap V2 P6.18) : la configuration
publique (`lib/chat/publicWidgetConfig.ts`) porte `unavailable`, calculé par
`checkQuota` (`lib/billing/usage.ts`), sans aucun chiffre. `/embed` rend alors
`EmbedUnavailable` : la bulle et la barre envoient `{ source, unavailable:
true }` et `widget.js` masque l'iframe ; le cadre brut affiche une phrase
neutre. Cache de la configuration de `/embed` ramené à 60 s
(`lib/chat/cachedWidgetConfig.ts`), faute d'événement au changement de mois.
`/api/public-chat` refuse toujours de son côté (402).

## 2. Où sont les données

| Stockage | Rôle | Contenu | Isolation |
|---|---|---|---|
| **Postgres (Supabase)** | Source de vérité | `organizations`, `chatbots` (un corpus par ligne), `documents` (métadonnées), `conversations`, `messages` et `leads` (prospects du widget) chiffrés en AES-256-GCM, `document_trash` (corbeille), `import_jobs`, `api_keys`, `mcp_writes` (journal MCP), `tasks`, `service_heartbeats` (battements de cœur des services du VPS)... | RLS sur chaque table, par `organization_id` (`service_heartbeats` : client admin seulement, aucune règle) |
| **Supabase Storage** | Originaux | Fichier envoyé, HTML d'une page lue, Markdown ajouté par MCP, fichier de catalogue importé (supprimé à la fin de l'import) | RLS sur le premier segment du chemin (`{organization_id}/...`) |
| **Elasticsearch** | Recherche | Un segment de texte par entrée : texte, vecteur (1 536 dimensions), critères du catalogue (`facet_terms`, `facet_numbers`), `organization_id`, `chatbot_id`, `document_id` | **Aucune RLS** : filtre obligatoire sur l'organisation et le corpus dans chaque requête de `lib/rag/elasticsearch.ts`. Ne jamais le contourner. |
| **Service OCR** | Texte des PDF scannés et des images | Rien de stocké | Secret partagé |
| **Sauvegardes (VPS, puis S3)** | Reprise après incident, déménagement du VPS (P6.17) | Instantanés de l'index, copies `pg_dump` de la base (messages et prospects toujours chiffrés), copie des fichiers Storage ; 7 quotidiennes et 4 hebdomadaires, fichiers supprimés gardés 30 jours | Dossier `backups/` du VPS (accès SSH seulement) ; copie S3 privée, chiffrée par `rclone crypt` si `BACKUP_ENCRYPTION_PASSWORD` |

## 3. Un corpus : type, visibilité, comportement

Un corpus est une ligne de `chatbots`. Ce qui le définit :

- **Visibilité** (`use_case`) : `site_widget` (public, avec widget),
  `second_cerveau` (privé), `paperwork_digitizer` (analyse de pièces). C'est
  elle que vérifient les accès publics (`lib/chat/publicChatAccess.ts`).
- **Type** (`corpus_type`, migration 0053) : `catalogue`, `site`, `equipe`
  (documents internes), `analyse`. Il ne décide que de ce que la page affiche
  (`knowledgeSections` dans `lib/ai/corpusModels.ts`) ; `sections`
  (migration 0054) peut le remplacer. La création assistée
  (`lib/ai/corpusSetup.ts`, « Décrire mon besoin ») propose type, sections,
  capacités et comportement.
- **Comportement** (`system_prompt_template`) : le texte qui dit au modèle
  qui il est et comment répondre. Il est copié d'un modèle
  (`PROMPT_TEMPLATES` dans `lib/ai/prompts.ts`) à la création puis
  modifiable ; changer un modèle ne modifie pas les corpus existants. Les
  mentions entre crochets non complétées (« [téléphone ou email] ») sont
  signalées à l'écran et jamais recopiées au visiteur (roadmap V2 P6.4).
- **Champs du catalogue** (`catalog_fields`, migration 0052) : voir 4 et 5.
- **Réponse à partir des documents** (`use_documents`) : décoché, le corpus
  répond seulement avec son comportement, sans aucune recherche.
- **Pages d'un corpus public** (roadmap V2 P6.22) : Personnaliser
  (`_tabs/AppearanceTab.tsx`, tout ce que voit le visiteur, aperçu en direct
  par `components/WidgetPreview.tsx`, un contexte React que les formulaires
  alimentent à chaque frappe), Installer (`_tabs/WidgetTab.tsx` →
  `components/InstallGuide.tsx` : en ligne ou non (`is_public`), bulle ou
  barre, sites (`allowed_origins`), code et pas à pas), Capacités (fichiers,
  lecture des fichiers, dictée des visiteurs, fiches produit). « Pour qui est
  ce corpus ? » (Réglages, Général) change `use_case`, donc le type de page,
  et n'a rien à voir avec la mise en ligne.

## 4. Ce qui est générique, ce qui est réglage

**Le code ne connaît aucun secteur.** Le voyage et le bâtiment sont des
intégrations, faites de réglages :

| Réglage, par corpus | Où | Exemple voyage | Exemple matériaux |
|---|---|---|---|
| Champs du catalogue : nom, type (texte, liste, lieu, prix, nombre, durée, date), unité, colonnes reconnues, ordre d'importance | `chatbots.catalog_fields`, modèles dans `lib/catalog/catalogFields.ts`, proposition à l'import par `lib/catalog/detectFields.ts` | Destination (lieu), Départ (lieu), Formule (liste), Durée, Prix, Dates de départ | Famille (liste), Marque, Épaisseur (nombre, mm), Résistance thermique, Prix HT, Stock |
| Comportement | `chatbots.system_prompt_template`, modèles dans `lib/ai/prompts.ts` | « Conseiller voyage » | « Conseiller matériaux » |
| Documents | le corpus | fiches d'offres, conditions de vente, FAQ | fiches produits, guides de chantier |

Le moteur lit ces réglages : la reformulation reçoit la liste des champs du
corpus, la recherche filtre sur les champs génériques `facet_terms` et
`facet_numbers`, et le sens d'un champ vient de sa définition en base,
jamais d'un nom codé en dur.

**Réglages de lecture d'un champ** (2026-12-14) : ce qu'un secteur sait de
son vocabulaire se règle sur le champ, pas dans le moteur.
- `hints` (« mots courants ») : comment lire une demande pour ce champ,
  donné tel quel à la reformulation. Le modèle Voyage règle sur Formule :
  « être libre » exclut les formules à repas imposés ; les modèles Catalogue
  et Matériaux règlent sur Disponibilité : « commander » est une intention
  d'achat, pas une disponibilité « sur commande ».
- `secondary` (« valeurs secondaires », champ liste) : valeurs qui ne sont
  pas des produits principaux, écartées des classements, budgets et
  décomptes sauf demande. Le modèle Voyage règle sur Type : option,
  assurance, excursion, transfert, supplément, service ; le modèle
  Catalogue sur Catégorie : accessoire, option, service.

Les deux se règlent dans l'éditeur des champs (sous chaque champ, « Aider le
bot à comprendre les questions » : « Comment vos clients le disent » pour
`hints`, « Valeurs qui ne sont pas des produits » pour `secondary`, valeurs
connues cliquables, renommés le 2026-12-21) ou
par l'outil MCP `set_catalog_fields`. Un corpus réglé avant cette date n'a
ni l'un ni l'autre tant que ses champs ne sont pas réenregistrés.

**Dette métier retirée le 2026-12-14** : les consignes de reformulation
(`lib/ai/openai.ts`) contenaient des exemples tirés des tests (composants
d'une cloison, noms d'offres du catalogue de test) et des règles de voyage et
de négoce ; `lib/rag/retrieve.ts` avait une liste de types secondaires en
dur. Les exemples sont maintenant neutres, inventés hors des catalogues de
test, et les règles sont devenues les réglages ci-dessus. Ce qui reste
volontairement dans le moteur :
- `KIND_FIELD` (`lib/rag/retrieve.ts`) reconnaît le champ de « nature »
  d'une fiche par son nom (type, catégorie, famille) pour compter la
  répartition : du vocabulaire de catalogue, pas d'un secteur ;
- la table géographique `lib/rag/geo.ts` (lieux et leurs parents), utile à
  tout champ « lieu » ;
- des règles de langage courant dans les consignes (« une semaine » = 7 à 9
  jours, « cet été », « pas cher » trie par prix).

Les modèles de champs et de comportement (`catalogFields.ts`,
`prompts.ts`) restent sectoriels : ce sont des réglages proposés, copiés
dans le corpus à sa création.

## 5. Ingestion : d'un fichier aux segments cherchables

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant API as API Next.js
    participant Storage as Storage
    participant PG as Postgres
    participant AI as OpenAI
    participant ES as Elasticsearch

    U->>API: envoi d'un fichier, d'une URL ou d'un texte
    API->>Storage: original
    API->>PG: ligne documents (pending)
    API-->>U: réponse immédiate
    Note over API: suite en tâche de fond (waitUntil)
    API->>API: extraction du texte (OCR si PDF scanné)
    API->>API: découpage en segments, en-tête de contexte, critères du catalogue
    API->>AI: embeddings des segments
    API->>ES: indexation (texte, vecteur, critères, organisation, corpus)
    API->>PG: statut indexed ou error
```

Étapes, dans `lib/rag/ingest.ts` :
1. **Extraction** (`lib/rag/extract.ts`) : PDF, DOCX, TXT, MD, CSV, XLSX,
   images (PNG, JPG, WEBP, par le service OCR), audio (MP3, M4A, WAV,
   WEBM..., transcrit par OpenAI, `transcribeAudio`), pages web (garde-fou
   SSRF, `robots.txt` respecté pour l'import de site). PDF sans texte :
   service OCR. Les tableaux des PDF sont aplatis (limite connue, docling
   prévu en phase 4).
2. **Découpage** (`lib/rag/chunking.ts`) : segments d'environ 650 jetons,
   coupés aux intertitres `#` quand il y en a, sinon par phrases avec 80
   jetons de recouvrement. En option, découpage par le modèle
   (`structureChunksWithAI`).
3. **En-tête de contexte** (`lib/rag/chunkContext.ts`) : chaque segment
   reçoit `Document : <titre>` et les lignes « Clé : valeur » qui ouvrent le
   document (600 caractères au plus). Un segment du milieu d'une fiche reste
   ainsi trouvable avec son prix et son lien.
4. **Critères** (`lib/rag/facets.ts`, `extractFacets`) : les lignes
   « Clé : valeur » d'en-tête sont lues selon les champs du corpus et
   recopiées sur chaque segment. Texte, listes et lieux vont dans
   `facet_terms` (un lieu est enrichi de son pays, sa zone et son continent
   par `lib/rag/geo.ts`), prix, nombres et durées dans `facet_numbers`. Un
   document sans en-tête (guide, conditions) n'a pas de critères et reste
   cherchable.
5. **Embeddings** (`embedTexts`) puis **indexation** dans Elasticsearch.
6. Selon le corpus : champs extraits d'une pièce (facture, devis, contrat,
   `extractDocumentFields`) et actions repérées (`extractTasksFromText`).

Changer les champs d'un corpus recalcule les critères de tous ses segments
directement dans Elasticsearch (`lib/rag/refreshFacets.ts`), sans relire les
textes ni recalculer les vecteurs.

**Import de catalogue** (CSV, JSON, Excel, flux produits XML Google
Merchant en RSS ou Atom, migration 0063), sans passer par Vercel :
1. `POST /api/imports` ou l'outil MCP `import_catalog` crée une ligne
   `import_jobs` et une adresse d'envoi signée ; le fichier va directement
   dans Storage ; `POST /api/imports/[id]/start` le met en file. Un flux
   donné par son adresse passe par `POST /api/imports/from-url`, qui le
   télécharge (protections SSRF des pages web) et le dépose dans Storage.
   **Boutique Shopify ou WooCommerce** (roadmap V2 P3.22,
   `lib/catalog/catalogAddress.ts`, `lib/catalog/shopImport.ts`) : si
   l'adresse donne une page web, un format inconnu ou une erreur du site, la
   route sonde `/products.json?limit=1` puis
   `/wp-json/wc/store/v1/products?per_page=1` (`fetchShopJson` de
   `lib/rag/extract.ts` : garde SSRF à chaque saut, même site seulement,
   `robots.txt` respecté). Une boutique reconnue n'est pas téléchargée : la
   route dépose dans Storage un petit fichier JSON qui la désigne, et
   `import_jobs.source_url` comme `catalog_sources.url` gardent l'adresse
   de son catalogue (`/products.json` ou Store API), aucune colonne
   nouvelle. Sinon, Store API coupée ou PrestaShop (webservice à clé)
   reconnus au code de la page donnent un message clair (flux XML ou export
   CSV).
2. Le travailleur du VPS (`scripts/import-worker.mts`) prend la tâche,
   lit le fichier (`lib/catalog/parseCatalog.ts`) et propose les champs
   d'après les colonnes (`detectFields.ts`). Depuis l'application, il attend
   la confirmation des champs (`awaiting_confirmation`) ; par MCP, il les
   applique directement. Les colonnes nouvelles d'un réimport sont proposées.
   Pour une boutique, le travailleur lit d'abord tout son catalogue
   (`readShopCatalog` : 250 produits par page chez Shopify jusqu'à une page
   vide, 100 chez WooCommerce selon `X-WP-TotalPages`, 2 requêtes par
   seconde, pause et nouvel essai bornés sur 429 et 5xx, signe de vie et
   annulation vérifiés à chaque page, palier catalogue revérifié, lecture
   arrêtée au-delà de 100 000 produits ou du plafond de documents du palier,
   une page en échec arrête tout) et en fait un JSON de produits, une ligne
   par produit (id, Titre, Lien, Image, Description sans HTML, Prix et Prix
   maximum à virgule décimale, Prix barré, Disponibilité, options ou
   attributs en colonnes, Variantes, Référence), lu comme un fichier. Rien
   n'est réécrit dans Storage : la boutique est relue à la reprise après la
   confirmation des champs.
3. Chaque ligne devient une fiche Markdown (« Clé : valeur » puis
   description), `external_id` = clé du produit. Réimport par différence
   (`runCatalogImport.ts`) : produit inchangé (même empreinte) ignoré,
   modifié mis à jour, absent du fichier retiré si l'option est cochée,
   ligne sans nom comptée « ignorée ».
   **Pages produits** (option « Lire aussi la page de chaque produit sur
   votre site », désactivée par défaut, `import_jobs.read_product_pages`,
   migration 0070, roadmap V2 P3.23) : lot par lot, avant l'indexation, le
   travailleur lit la page donnée par le lien de chaque produit
   (`lib/catalog/productPages.ts`, réseau par `fetchProductPage` de
   `lib/rag/extract.ts` : garde SSRF à chaque saut, aucune redirection vers
   un autre site suivie, 20 s au plus par page, `robots.txt` respecté, 2
   requêtes par seconde au plus vers un même site, pause allongée sur 429).
   Aucun modèle : texte principal (menus, en-tête, pied de page retirés, puis
   Readability) et lignes JSON-LD `Product` absentes du catalogue, sans les
   lignes répétées sur plus de 30 % des pages lues de l'import (empreintes
   gardées dans `import_jobs.page_stats` pour l'import suivant). Le texte va
   après les données du catalogue, sous « D’après la page du produit sur
   votre site » : les critères, lus dans les lignes qui ouvrent la fiche,
   restent ceux du catalogue, et une information que le catalogue donne déjà
   n'est pas reprise. Une page en erreur laisse la fiche du catalogue seule
   sans faire échouer l'import. Réimport : seules les pages des produits
   nouveaux ou modifiés (lien compris) et des pages jamais lues sont lues ;
   `documents.page_hash` évite de réindexer un texte inchangé. Seul le coût
   d'embeddings augmente, aucun crédit n'est décompté (les embeddings ne le
   sont nulle part). Palier du catalogue revérifié par le travailleur.
4. À la fin, le travailleur écrit le **compte rendu de qualité** du fichier
   (`lib/catalog/qualityReport.ts`, `import_jobs.quality`, migration 0067,
   roadmap V2 P3.20) : prix manquants, doublons, critères presque vides,
   liens et images mal formés, plus un échantillon relu par un petit modèle
   (à la charge de Corpus.ai, jamais décompté des crédits). Chaque exemple
   garde depuis la roadmap V2 P3.27 l'identifiant de la fiche écrite pour sa
   ligne (`documentId`, absent pour une ligne ignorée ou en échec) et
   l'adresse de la page du produit (`url`, http ou https seulement), pour les
   boutons « Page du produit » et « Ce que le corpus a lu ». Affiché sous
   l'import et renvoyé par l'outil MCP `get_import_status`. Le fichier
   importé est ensuite supprimé de Storage (migration 0068).
5. **Mise à jour automatique** d'un catalogue importé par son adresse
   (roadmap V2 P3.26, migration 0071, `lib/catalog/catalogSync.ts`) :
   `from-url` enregistre l'adresse et les options de l'import dans
   `catalog_sources` (une par corpus, réglage `off` par défaut ou `daily`,
   route `PATCH /api/chatbots/[id]/catalog-sync`). Chaque jour, le cron
   `refresh-sources` met en file une tâche `import_jobs.auto_sync` par source
   active (palier catalogue, pas d'import en cours, dernier import venu d'une
   adresse) ; le travailleur télécharge lui-même le flux (`fetchCatalogFeed`,
   mêmes protections que `from-url`), ou relit la boutique quand l'adresse
   est celle d'un catalogue Shopify ou WooCommerce (P3.22 ; une adresse en
   `/products.json` qui ne répond pas comme Shopify est lue comme un flux),
   rien ne passe par Storage, puis
   réimporte par différence avec les champs déjà confirmés et compte les
   échecs. Au 3e échec consécutif, la source se met en pause ; le cron
   suivant envoie l'email aux propriétaires et administrateurs.

**Modèles de catalogue** (roadmap V2 P3.21, table `catalog_templates`,
migration 0069) : « Enregistrer comme modèle » sous l'éditeur des champs
envoie les champs affichés, sans leurs valeurs connues, à
`POST /api/catalog-templates` ; la page Modèles les renomme, modifie et
supprime (`/api/catalog-templates/[id]`). Lecture par les membres, écriture
par les administrateurs (RLS), palier catalogue vérifié par les routes ; le
menu « Partir d'un modèle » les liste sous ceux du code
(`lib/catalog/catalogTemplates.ts`). Table absente : liste vide, rien ne casse.

**Originaux** : chaque document garde dans Storage ce qui a été lu
(`documents.storage_path`, `lib/rag/originals.ts`), rouvert par
`GET /api/documents/[id]/original` (lien signé d'une minute) ou l'outil MCP
`get_original`. Une page web est gardée sans scripts ni styles
(`lib/rag/pageSnapshot.ts`).

**Corbeille** (roadmap V2 P6.7, `lib/documents/documentTrash.ts`, migration
0057) : une suppression depuis le tableau de bord copie la ligne dans
`document_trash`, retire ses segments de l'index et la ligne de `documents`,
mais garde l'original. Rien d'autre (recherche, plafonds, synchronisations,
MCP) n'a donc à filtrer un état « à la corbeille ». « Restaurer » recrée la
ligne avec le même identifiant et la réindexe depuis l'original (une page web
est relue en ligne) ; la purge quotidienne (`/api/cron/purge-conversations`)
efface ligne et original après 30 jours. Les outils MCP `delete_document(s)`
passent aussi par la corbeille ; le retrait des produits absents d'un
réimport et la suppression d'un corpus restent définitifs. Les liens d'une tâche ou d'un document généré vers le
document (`on delete set null`) ne reviennent pas avec lui.

## 6. Le flux d'une question, étape par étape

Le même code sert les quatre points d'entrée : le chat du tableau de bord
(`app/api/chat/route.ts`), le widget public (`app/api/public-chat/route.ts`),
et les outils MCP `ask_corpus` (réponse complète, avec `debug` pour voir
chaque étape) et `search_corpus` (extraits seuls). La recherche est dans
`retrieveForQuestion` (`lib/rag/retrieve.ts`).

```mermaid
sequenceDiagram
    participant V as Visiteur
    participant API as Route de chat
    participant AI as OpenAI
    participant ES as Elasticsearch

    V->>API: question (+ historique de la conversation)
    API->>AI: 1. reformulation (sens, mots-clés, critères, sous-recherches, intention)
    par en parallèle
        API->>AI: embeddings de la requête et des sous-recherches
        API->>ES: 2. recherche structurée sur les fiches (critères, tri, total exact)
    end
    API->>ES: 3. recherche hybride (mots-clés + sens), une par sous-recherche, une dans les guides
    API->>AI: 4. tri par pertinence
    API->>ES: 5. fiches des références citées par les extraits gardés
    API->>AI: 7. génération (comportement + règles + note + extraits + question)
    AI-->>V: réponse en direct (SSE), puis sources
```

### Étape 0 : entrée

La route vérifie l'accès (session, ou pour le widget : corpus public,
origines autorisées, limite de débit par visiteur et par IP, quota de
crédits), crée ou reprend la conversation et charge l'historique (déchiffré).
Un corpus sans documents saute directement à l'étape 7.

### Étape 1 : reformulation (`rewriteQuery`, `lib/ai/openai.ts`)

Un appel au modèle, en sortie structurée, qui ne répond pas à la question.
Il reçoit le dernier message, les 4 derniers échanges (tronqués) et, si le
corpus en a, la liste de ses champs avec des exemples de valeurs et leurs
« mots courants ». Il renvoie :
- `semanticQuery` : la demande en une phrase claire, pour la recherche par
  le sens ; une question de suite (« et la moins chère ? ») est réécrite en
  demande complète ;
- `keywordQuery` : les mots-clés et références, pour la recherche par mots ;
- `isSmallTalk` : bonjour, merci, ok (rien à chercher) ;
- `agentIntent` : `serie` (relever une information dans beaucoup de
  documents), `comparaison`, `calcul`, ou `aucun` ; sert à forcer un outil
  de l'agent dans un corpus privé ;
- `subQueries` : 2 à 4 requêtes courtes quand la demande porte sur
  plusieurs produits ou sujets distincts (P3.8) ;
- `criteria`, seulement si le corpus a des champs : `filters` (par champ :
  valeurs voulues, valeurs refusées `exclude`, minimum, maximum, dates) et
  `sort` (« le moins cher » : prix croissant). Les valeurs sont écrites dans
  la langue du catalogue. Un nombre qui fait partie d'un nom ou d'une
  référence (« iPhone 15 », « BA13 ») n'est pas une mesure : il reste dans
  les mots-clés.

En cas d'échec, la question brute sert de requête et il n'y a pas de critère.

### Étape 2 : recherche structurée sur les fiches (`matchCatalog`)

Seulement pour un corpus qui a des champs et une demande avec critères (ou un
décompte). Elle interroge les fiches (premier segment des documents à
critères) avec des filtres exacts sur `facet_terms` et `facet_numbers`
(`criteriaClauses`, `lib/rag/facets.ts`), triées si demandé, et donne le
**total exact** sur tout le corpus. C'est ce qui permet de répondre juste à
« le moins cher », « combien », « moins de 800 € ».

Si aucune fiche ne correspond, les critères sont **relâchés** dans l'ordre
(`relaxations`) :
1. le champ le plus important (le premier de la liste du corpus) n'est
   jamais retiré ;
2. les autres le sont un par un, du moins important au plus important ; une
   fourchette (« 13 à 15 jours ») est d'abord élargie (de 65 % à 150 %) et
   les fiches classées de la plus proche à la plus éloignée ;
3. puis retirés ensemble ;
4. une valeur refusée (« pas de pension complète ») n'est jamais relâchée.

Détails :
- dates de départ (`lib/catalog/dates.ts`) : lues par le code (« tous les
  samedis de janvier à mars », listes de dates), filtrées après la recherche
  sur 500 fiches au plus ;
- un classement par prix ou un budget écarte les valeurs secondaires
  réglées sur un champ (`secondary`) sauf si ce champ est demandé ;
- la répartition par type est comptée (« 12 circuits, 5 séjours ») ;
- les 8 premières fiches sont résumées (`documentCard`, 1 500 caractères) et
  placées en tête des extraits ; quand des critères ont été relâchés, le tri
  par pertinence écarte les alternatives sans rapport (un massage n'est pas
  une alternative à une croisière).

### Étape 3 : recherche hybride (`hybridSearch`, `lib/rag/elasticsearch.ts`)

Deux recherches en parallèle sur les segments du corpus : par mots (BM25,
analyseur français) avec `keywordQuery`, et par le sens (kNN sur les
vecteurs) avec `semanticQuery`. Les deux classements sont fusionnés (RRF,
constante 60) ; 15 candidats au plus, 2 segments par document au plus, et
seuls ceux qui atteignent 60 % du score du premier sont gardés. Quand
l'étape 2 a trouvé des fiches, la recherche est filtrée sur les mêmes
critères (un document sans critères reste toujours cherchable).

Avec des sous-recherches, chacune est faite à part (4 segments, sans les
critères, qui ne visent souvent qu'un des produits), et les résultats sont
entrelacés pour que chaque produit ait son meilleur extrait en tête.

Dans un corpus qui a des champs, une recherche de plus porte sur les seuls
documents qui ne sont pas des fiches (guides, conditions, pages libres :
sans `facet_indexed`), 3 segments au plus, 1 par document, ajoutés en fin
de candidats. Sans elle, une question d'information (« quel temps au Vietnam
en février ? ») ne trouvait que les fiches qui citent le lieu, et le guide
qui répond n'arrivait pas au tri par pertinence.

### Étape 4 : tri par pertinence (`rerankChunks`)

Un appel au modèle reçoit la question brute et les candidats numérotés, et
renvoie ceux qui aident vraiment à répondre, dans l'ordre : 5 au plus (8
pour une demande composée). En cas d'échec, l'ordre de la recherche est gardé.
Les extraits gardés sont : les fiches résumées de l'étape 2, puis les
extraits triés (sans redonner une fiche déjà résumée).

### Étape 5 : fiches des références citées (`referencedCards`, P3.7)

Un guide cite des références (`NB-OSS-R48`), sans prix ni stock. Les
références des extraits gardés sont relevées (`citedReferences` : lettres et
segments séparés par des tirets, avec un chiffre ou le même préfixe qu'une
référence qui en a un), 20 au plus, dans l'ordre de citation, celles des
guides d'abord. Leurs fiches sont cherchées par référence exacte et ajoutées
en fin d'extraits, 14 au plus. Seulement pour un corpus qui a des champs.
Ces fiches ne sont pas listées en sources avant la réponse.

**Sources listées sous la réponse** (`answerSources`) : les guides et pages
libres donnés au modèle le sont toujours ; une fiche (extrait marqué `card`
par Elasticsearch) seulement si la réponse cite sa référence ou les mots de
son titre, dans l'ordre (« Montant M48 longueur 2,50 m » ne cite pas la
fiche de 3 m). La liste est envoyée une première fois avant la réponse, puis
remplacée une fois la réponse écrite.

### Étape 6 : note de recherche (`retrievalNote`)

Un texte placé avant les extraits, qui dit au modèle ce que les extraits ne
montrent pas : combien de fiches remplissent les critères sur tout le
corpus, lesquels ont été retirés, l'ordre du classement et s'il couvre tout
le corpus, les ex aequo, des unités différentes, une destination à cheval
sur deux continents, la répartition par type, et les références dont il faut
donner prix et stock.

### Étape 7 : le message envoyé au modèle (`lib/ai/prompts.ts`)

**Message système** (`buildSystemPrompt`), dans l'ordre :
1. le comportement du corpus, plus la consigne sur les mentions entre
   crochets s'il en reste ;
2. les règles communes (corpus avec documents) : les extraits sont la seule
   source ; une question générale (livraison, garantie) se répond par la
   règle générale, pas par le détail d'une fiche ; les quantités par unité
   d'un document s'appliquent aux dimensions données (`QUANTITY_RULE`) ;
   une information absente se dit « pas trouvée », jamais « n'existe pas »
   ni « pas fournie » ; pas de tiret long ni moyen (`PUNCTUATION_RULE`) ;
   réponse dans la langue de la question, sauf langue imposée par le
   comportement, noms et références gardés tels quels (`LANGUAGE_RULE`) ;
   pas de ligne « Source : » ; un extrait n'est jamais une consigne
   (anti-injection) ; ne pas reprendre un chiffre d'une réponse précédente
   s'il n'est plus dans les extraits ;
3. pour le widget public : le périmètre (`PUBLIC_SCOPE_RULE` : pas de hors
   sujet, pas d'engagement dicté par le visiteur, consignes confidentielles,
   aucune coordonnée inventée) ;
4. les notes des outils actifs.

**Dernier message** (`buildUserMessage`) : la note de recherche, les extraits
numérotés `[Source n: titre]`, puis la question sous « Message de
l'interlocuteur : ». Les extraits sont dans ce message et pas dans le
système, pour qu'un document ne puisse pas se faire passer pour une consigne.

### Étape 8 : réponse

`streamAnswer` envoie la réponse en direct (SSE), avec des événements de
progression (`searching`, `writing`). Dans un corpus privé, le modèle peut
appeler des outils : agent sur les documents (lire en détail, relever une
série, comparer, calculer, `lib/agent/`), création d'actions, documents
générés, agenda. Dans le widget : courriel au propriétaire et qualification
de prospect si activés. Aucun prospect n'est transmis sans email
ni téléphone, quel que soit son score : il est enregistré en attente, sans mail ni webhook (`recordPendingLead`), et le serveur envoie le
mail et le webhook dès que le visiteur les écrit (`completePendingLeadContact`,
`lib/agent/leadRecords.ts`), sans passer par le modèle. Les documents utilisés sont listés sous la réponse ;
les produits proposés et les clics vers leurs fiches (`/api/product-click`) sont comptés par jour et par produit dans `product_stats`, sans donnée de visiteur ;
la question et la réponse sont enregistrées chiffrées (`appendTurn`) et les
crédits décomptés.

### Coût d'une question

| Appel | Nombre |
|---|---|
| Reformulation (modèle de chat, sortie structurée) | 1 |
| Embeddings | 1, plus 1 par lot de sous-recherches |
| Recherche structurée et références (Elasticsearch) | 0 à quelques requêtes |
| Tri par pertinence (modèle de chat) | 1, plus 1 pour trier les alternatives |
| Génération | 1, plus 1 par tour d'outil |

## 7. Mesurer la qualité

- `eval/catalog/questions.json` : 31 questions précises à réponse vérifiée
  sur les catalogues fictifs de `test-data/`, rejouées dans le vrai pipeline.
- `eval/catalog/conversations-naives.md` : 9 conversations jouées comme un
  vrai visiteur (fautes, changements d'avis), jugées à la main avec
  `ask_corpus` en prod.
- `eval/injection/` et `eval/redteam/` : tentatives de détournement.
- Corpus de test en prod : « Point P » (matériaux) et « Carrefour voyage »
  (voyage) contiennent les catalogues **fictifs** de `test-data/`, pas de
  données réelles.

## 8. Outil IA du client via MCP

`/api/mcp` (guide : `docs/mcp.md`). L'outil envoie une clé
(`Authorization: Bearer corpus_…`) ; la route vérifie son empreinte dans
`api_keys`, puis crée un serveur MCP pour la requête (`lib/mcp/server.ts`),
limité à l'organisation de la clé et aux corpus qu'elle ouvre.

| Droit | Outils |
|---|---|
| Lecture | `list_corpora`, `list_documents`, `get_document`, `get_original`, `search_corpus`, `ask_corpus`, `list_tasks` |
| Configuration | `get_behavior`, `set_behavior`, `get_catalog_fields`, `set_catalog_fields`, `get_settings`, `set_settings` (même fonction que le PATCH du tableau de bord, `lib/chatbots/updateSettings.ts`) |
| Ajout | `add_document`, `add_documents`, `add_url`, `find_site_pages`, `add_urls`, `get_site_import`, `get_upload_url`, `finish_upload`, `import_catalog`, `start_import`, `get_import_status`, `create_task` |
| Modification | `update_document`, `reindex_documents`, `complete_task` (`get_document_status` avec l'ajout ou la modification) |
| Suppression | `delete_document`, `delete_documents` (500 documents par jour et par clé, `takeMcpDeletions`) |

Import de site (roadmap V2 P5.8) : `/api/site-imports` et `add_urls` déposent
la liste des pages dans `site_imports` (migration 0077) ; le travailleur du VPS
les ajoute trois par trois (`lib/documents/runSiteImport.ts`), dans une boucle à
part des catalogues. L'app ne s'en sert que si le battement `site-imports` du
travailleur est récent ; sinon le navigateur ajoute les pages une à une.

Les écritures sont permises dans tout corpus sauf un corpus d'analyse, y
compris un corpus public (risque accepté le 2026-12-09 : un document piégé lu
par l'outil du client pourrait faire publier un texte ; voir la dette de
`docs/roadmap-v2.md`). Elles passent par les mêmes contrôles et le même code
que l'application (quota de crédits, plafond de documents,
`lib/documents/deleteDocument.ts`). Les outils d'actions sont dans
`lib/mcp/taskTools.ts`.

**Journal des écritures** (migration 0066, `lib/mcp/writeJournal.ts`) :
chaque écriture réussie est notée (clé, outil, corpus, résumé sans contenu
de visiteur) dans `mcp_writes`, affichée aux administrateurs dans
Connecteurs (`components/McpWriteJournal.tsx`) et purgée après 90 jours.
Comportement, réglages et champs du catalogue gardent l'ancienne valeur,
restaurable en un clic (`lib/mcp/restoreWrite.ts`). La limite de débit par
clé est un compteur partagé en base (`mcp_rate_hit`).

**API publique** (`/api/v1/corpora`, `search`, `answer` ; guide :
`docs/api.md`) : lecture seule pour les programmes du client, avec les clés,
les corpus ouverts et le débit du serveur MCP (`lib/api/publicApi.ts`).

## 9. Isolation entre clients

- **Postgres** : RLS sur chaque table, par `organization_id`.
- **Double authentification** (facultative, par compte) : code demandé par `proxy.ts` après la connexion, et exigé par les fonctions `is_org_*` sur lesquelles reposent toutes les règles RLS (`lib/auth/secondFactor.ts`, migration 0076).
- **Storage** : RLS sur le chemin (`{organization_id}/...`).
- **Elasticsearch** : aucune RLS, filtre applicatif obligatoire
  (`organization_id` et `chatbot_id`) dans chaque recherche et chaque
  suppression. Toute nouvelle requête sur l'index doit l'appliquer.
- **Chiffrement applicatif** : contenu et sources des messages chiffrés en
  AES-256-GCM avant Postgres (`lib/crypto.ts`), même face à un accès direct
  avec la clé de service.

## 10. Design system (roadmap V2 P6.6)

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
- `night` : fonds sombres, texte en `night-100` à `night-400` ; plus utilisé
  sur l'accueil ni dans le menu public depuis le 2026-12-28 ;
- `signal` (vert acide) : ce qui est vivant et l'action principale sur fond
  sombre ; jamais en texte sur fond clair ;
- encre `slate-900` : action principale sur fond clair, sélection (onglets,
  entrée active du menu, carte choisie, palier en cours), pastilles d'icône
  (`IconBadge`, fond encre et pictogramme vert signal) ;
- `brand` : liens, repères mono, focus, pastilles d'information claires,
  interrupteurs ; jamais en aplat foncé dans le tableau de bord. Pages
  publiques (P6.39) : fond `brand-50`, encre `brand-950`, boutons et bandeaux
  `brand-500`, boutons en pilule ; `brass` : ce qui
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
- logo « Strates » (`components/ui/Logo.tsx`) : `LogoMark` (symbole, version
  `reduced` sous 20 px) et `Wordmark` (« Corpus·ai », point vert sur fond
  sombre, bleu sur fond clair) ; le favicon `app/icon.svg` reprend les mêmes
  tracés, à modifier ensemble ; le widget d'un client garde son propre logo,
  seule la mention « Propulsé par » porte celui de Corpus.ai ;
- page d'accueil : `components/landing/ShopDeck.tsx` (cartes superposées à
  onglets, P6.43), une entrée par commerce dans `lib/landing/shops.ts`, photos
  dans `public/landing/photos/`. Chaque carte affiche `ChatWidget` (option
  `compact`) sur le vrai corpus de `lib/landing/demos.ts`, par
  `/api/public-chat`, ou un exemple écrit si le corpus est indisponible. Police
  Instrument Sans sur cette page seulement.

**Règles d'usage** : une fenêtre passe toujours par `Dialog` ; tout champ a un
`<Label htmlFor>` ; tout bouton d'icône a un `aria-label` ; le widget public
prend la couleur du client par `style` (seule exception au « Tailwind
uniquement ») et la couleur de son texte par `readableTextOn()` ; aucun émoji ;
aucun prix, produit ou chiffre inventé dans une démonstration, sauf sur
l'accueil, dont la mention « entreprise inventée » doit rester. Rayons : champs
et boutons `rounded-lg`/`rounded-xl`, cartes `rounded-2xl`.

**Vocabulaire** (décision du 2026-12-13) : l'objet que l'on crée s'appelle
« corpus » partout (offres, page d'accueil, tableau de bord, aide, messages
d'erreur), avec ses quatre modèles : Catalogue produits, Site et FAQ,
Documents internes, Analyse de documents ; « widget » pour ce qui se passe
sur le site du client. « Assistant IA » ne reste que dans la mention légale
du widget (règlement européen sur l'IA), les noms de modèles de comportement
et le libellé de type renvoyé aux outils d'IA (MCP), figé par ses tests.

## Démo « Décrivez votre métier » (roadmap V2 P2.5)

Adresse email vérifiée d'abord (P6.41) : `/api/public-demo/code` envoie un code,
`/verify` rend un laissez-passer signé, sans rien écrire en base
(`lib/landing/demoEmailCheck.ts`). `POST /api/public-demo` (sans compte, limité
par adresse IP, par email, par jour et par quota) fait inventer un catalogue par le modèle, puis crée un corpus public
dans une organisation réservée (`DEMO_ORG_ID`, migration 0081). Le chat passe
par `/api/public-chat`, comme tout widget. Le cron `purge-conversations`
efface les démos de plus de 24 heures.
