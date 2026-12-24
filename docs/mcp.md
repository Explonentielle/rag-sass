# Serveur MCP : brancher ses corpus sur ses outils IA

Corpus.ai expose un serveur [MCP](https://modelcontextprotocol.io)
(Model Context Protocol). Un outil IA compatible (Claude Code, Claude
Desktop, Cursor, n8n…) peut alors chercher dans les corpus d'une
organisation et lire ses documents, puis rédiger lui-même la réponse. Avec
une clé qui le permet, il peut aussi **ajouter**, **modifier** ou
**supprimer** des documents dans tout corpus (Documents internes, Site et
FAQ, Catalogue produits), jamais dans une Analyse de documents, et
**configurer** un corpus (comportement, réglages, champs du catalogue). Disponible à
partir du palier **Solo** (docs/roadmap.md items 97 et 99).

## 1. Créer une clé

**Connecteurs** > section **Vos corpus dans vos assistants IA**
(propriétaires et administrateurs). Les réglages de chaque corpus y mènent
aussi (« Brancher un assistant IA »).

1. Donner un nom à la clé, celui de l'outil qui l'utilisera (« Claude
   Desktop de Marie »).
2. Choisir les corpus accessibles dans le menu : tous (y compris ceux créés
   plus tard), ou une sélection. Une clé ne voit jamais rien d'autre.
3. Choisir les droits : **lecture seule** (par défaut, aucune case cochée),
   plus une ou plusieurs cases indépendantes :
   - **Ajout** : ajouter un texte, une page web, un fichier ou un catalogue,
     et créer une action dans la page Actions ;
   - **Modification** : remplacer le contenu d'un document Markdown,
     réindexer, terminer ou rouvrir une action ;
   - **Suppression** : mettre un document à la corbeille (restaurable 30
     jours) ;
   - **Configuration** : lire et modifier le comportement, les réglages et
     les champs du catalogue des corpus ouverts, y compris un corpus public.

   Les droits sont fixés à la création : pour en changer, générer une autre
   clé et révoquer l'ancienne.
4. Générer la clé, puis la copier (`corpus_…`) : elle n'est **affichée
   qu'une fois**, avec la configuration prête à copier pour Claude Code,
   Cursor et Claude Desktop. La base n'en garde qu'un hachage.

Une clé se révoque en un clic dans la même section (« Révoquer l'accès ») :
l'accès est coupé à la requête suivante.

## 2. Brancher l'outil

- **Adresse** : `https://<domaine de l'application>/api/mcp`
- **Transport** : HTTP « streamable » (sans état)
- **Authentification** : en-tête `Authorization: Bearer corpus_…`

**Claude Code** (`--scope user` : disponible dans tous les projets ; sans
lui, Claude Code ne l'ouvre que dans le dossier où la commande a été lancée)

```bash
claude mcp add --scope user --transport http corpus-ai https://<domaine>/api/mcp --header "Authorization: Bearer corpus_…"
```

**Cursor** (`.cursor/mcp.json` ou `~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "corpus-ai": {
      "url": "https://<domaine>/api/mcp",
      "headers": { "Authorization": "Bearer corpus_…" }
    }
  }
}
```

**Claude Desktop** : le plus simple est le relais `mcp-remote`, déclaré
dans `claude_desktop_config.json` (il transmet l'en-tête au serveur). Forme
reprise du README de `mcp-remote` (relu le 2026-12-07) :
- l'en-tête passe par une variable d'environnement : Claude Desktop sous
  Windows n'échappe pas les espaces des arguments quand il lance `npx` ;
- `--no-oauth` : sans lui, une clé refusée (401) déclenche une connexion
  OAuth dans le navigateur, que ce serveur ne propose pas ; avec lui, le
  démarrage s'arrête sur une erreur claire ;
- Node.js 18 ou plus : Claude Desktop utilise la version de Node du système.

```json
{
  "mcpServers": {
    "corpus-ai": {
      "command": "npx",
      "args": ["mcp-remote", "https://<domaine>/api/mcp", "--header", "Authorization:${AUTH_HEADER}", "--no-oauth"],
      "env": { "AUTH_HEADER": "Bearer corpus_…" }
    }
  }
}
```

**n8n** et autres clients : même adresse, transport HTTP streamable,
authentification par en-tête (`Authorization`, valeur `Bearer corpus_…`).
Les noms des réglages varient selon l'outil et sa version.

ChatGPT et claude.ai (web) exigent OAuth : pas encore pris en charge.

## 3. Outils exposés

| Outil | Rôle | Crédits |
|---|---|---|
| `list_corpora` | Corpus ouverts à la clé (identifiant, nom, type) | Non |
| `list_documents` | Documents indexés d'un corpus, filtre facultatif sur le nom | Non |
| `search_corpus` | Extraits les plus pertinents pour une question : même recherche que le chat (reformulation, recherche hybride, tri par pertinence), sans rédaction | Oui, comme une question |
| `get_document` | Texte indexé d'un document, coupé au-delà de 100 000 caractères | Non |
| `get_original` | Original du document tel qu'il a été ajouté (PDF, Word, image, page enregistrée…) : lien de téléchargement signé, valable 5 minutes | Non |

Le lien de `get_original` donne accès au fichier à quiconque le détient
pendant ses 5 minutes : l'outil doit le télécharger aussitôt, pas le
recopier ailleurs.

Avec le droit **ajout** :

| Outil | Rôle | Crédits |
|---|---|---|
| `add_document` | Ajoute un texte (titre et contenu en Markdown, 200 000 caractères au plus) à un corpus ouvert à l'écriture, puis l'indexe ; le Markdown est gardé comme original, à rouvrir depuis le dashboard | Comme un document envoyé depuis l'application |
| `add_documents` | Ajoute jusqu'à 50 textes en un appel (2 millions de caractères au plus en tout), indexés en arrière-plan ; à préférer pour un import | Idem, par document |
| `add_url` | Importe une page web publique (http ou https) dans un corpus ouvert à l'écriture, puis l'indexe | Idem |
| `find_site_pages` | Liste les pages d'un site (500 au plus, `robots.txt` respecté, `path_prefix` facultatif) sans rien ajouter ; signale celles déjà dans le corpus | Non |
| `add_urls` | Ajoute plusieurs pages web, un document par page ; celles déjà présentes sont ignorées. 20 pages au plus par appel ; jusqu'à 500 quand le travailleur prend les imports de site (migration 0077) | Idem, par page |
| `get_site_import` | Où en est le dernier import de site confié au travailleur | Non |
| `get_upload_url` | Prépare l'envoi direct d'un fichier local (PDF, Word, texte, Markdown, tableur, image) : renvoie une adresse signée valable 2 heures et la commande `curl` ; le contenu ne passe pas par la conversation (aucun token) | Non |
| `finish_upload` | Lance l'indexation d'un fichier envoyé avec `get_upload_url` (vérifie qu'il est bien arrivé et qu'il tient dans l'espace du palier) | Comme un document envoyé depuis l'application |
| `get_document_status` | Où en est l'indexation d'un document : en attente, en cours, indexé, en erreur (aussi avec le seul droit modification) | Non |
| `import_catalog` | Importe un catalogue (CSV, JSON ou Excel, une ligne par produit, ou flux produits XML Google Merchant). Avec `filename` : adresse d'envoi signée et commande `curl`, le contenu ne passe pas par la conversation, puis `start_import`. Avec `url` (flux, fichier en ligne, boutique Shopify ou WooCommerce) : l'import part tout de suite (roadmap V2 P5.8). `read_product_pages` (facultatif) : lit aussi la page de chaque produit (roadmap V2 P3.23) | Non |
| `start_import` | Lance le traitement du catalogue envoyé ; une fiche par produit, traitée par le travailleur du VPS ; un réimport ne réindexe que les produits modifiés | Non (indexation standard) |
| `get_import_status` | Avancement d'un import : produits traités sur le total, ajoutés, mis à jour, inchangés, en échec ; une fois terminé, compte rendu de qualité du fichier (roadmap V2 P3.20 : prix manquants, doublons, critères presque vides, liens mal formés, échantillon relu par un modèle), avec des lignes du fichier en exemple et la correction à faire | Non |

Avec le droit **modification** ou **suppression** (cases à cocher à la
création de la clé, item 104), sur tout document d'un corpus ouvert à la
clé, sauf une Analyse de documents :

| Outil | Rôle | Crédits |
|---|---|---|
| `update_document` | Remplace le contenu d'un document Markdown (contenu complet sans le titre, titre facultatif), puis le réindexe en écrasant l'ancien index ; sans changement de contenu, rien n'est réindexé | Comme un ajout, sauf contenu identique (aucun) |
| `delete_document` | Met un document à la corbeille : il n'est plus cherché, reste restaurable 30 jours depuis le tableau de bord (original gardé), puis est effacé | Non |
| `delete_documents` | Met plusieurs documents à la corbeille en une fois (200 au plus) ; indique ceux traités, en échec et introuvables | Non |
| | Plafond : 500 suppressions par jour (UTC) et par clé, `delete_document` et `delete_documents` confondus ; au-delà, l'appel est refusé sans rien supprimer | |
| `reindex_documents` (droit modification) | Réindexe à l'identique les documents Markdown d'un corpus (ajoutés via MCP, import de catalogue, envoi .md) depuis leur original, par lots de 25 dans l'ordre ; renvoie `after` pour le lot suivant. Sert à faire profiter un document ancien d'une évolution de l'indexation (critères structurés, roadmap V2 P3.1). PDF, pages web et connecteurs ignorés | Non (indexation standard) |

Régler un bot depuis l'outil IA (item 107) :

| Outil | Rôle | Crédits |
|---|---|---|
| `ask_corpus` | **Toutes les clés.** Pose une question au bot d'un corpus et renvoie sa vraie réponse (même pré-prompt, même recherche hybride, même tri ; règle du widget public pour un corpus Site web), avec un historique simulé facultatif. Aucun outil qui agit (courriel, tâche, agenda, document généré), aucune conversation enregistrée. Avec `debug`, détaille la reformulation, les candidats de la recherche et les extraits gardés | Comme une question |
| `get_behavior` | Droit **configuration**. Lit le comportement (pré-prompt) d'un corpus | Non |
| `set_behavior` | Droit **configuration**. Remplace le comportement d'un corpus, effet immédiat (widget en ligne compris) ; renvoie l'ancien texte pour revenir en arrière | Non |
| `get_catalog_fields` | Droit **configuration**. Lit les champs du catalogue d'un corpus (ce sur quoi il filtre et trie), dans l'ordre d'importance, et les modèles disponibles | Non |
| `set_catalog_fields` | Droit **configuration**. Remplace les champs par un modèle (`catalogue`, `voyage`, `materiaux`) ou une liste, puis recalcule les critères de tous les documents du corpus dans Elasticsearch (sans relire les textes) | Non |
| `get_settings` | Droit **configuration**. Lit les réglages d'un corpus hors comportement et champs : nom, visibilité, widget (publication, sites autorisés, nom affiché, accueil, questions proposées, bulle d'invitation, messages d'attente, fiches produit), options des visiteurs, prospects et rendez-vous, mise à jour des pages | Non |
| `set_settings` | Droit **configuration**. Modifie les réglages donnés (noms de `get_settings`) par `lib/chatbots/updateSettings.ts`, la même fonction que l'onglet du tableau de bord : mêmes contrôles, mêmes paliers ; renvoie les anciennes valeurs. Webhook des prospects, outil email, tâches, agenda et documents générés restent au tableau de bord | Non |

Actions de l'organisation (roadmap V2 P5.6, `lib/mcp/taskTools.ts`), les
mêmes que la page Actions. Une clé limitée à certains corpus ne voit et ne
crée que des actions rattachées à ses corpus ; une clé ouverte à tous voit
aussi celles sans corpus. Le rappel par email va à la personne qui a créé la
clé, comme pour une action créée dans l'application :

| Outil | Rôle | Crédits |
|---|---|---|
| `list_tasks` | **Toutes les clés.** Actions à faire (par défaut), terminées ou toutes, filtre facultatif par corpus ; titre, échéance, priorité, rappel, corpus, `task_id` ; 100 au plus | Non |
| `create_task` | Droit **ajout**. Crée une action : intitulé, détails, échéance AAAA-MM-JJ et heure facultatives (heure de Paris), priorité, rappel (à l'échéance, 1 h avant, la veille), corpus ; une date ou un rappel illisibles sont ignorés et signalés | Non |
| `complete_task` | Droit **modification**. Termine une action, ou la rouvre (`status: pending`) | Non |

Tout ajout ou modification par MCP passe par l'indexation standard, jamais
par l'indexation IA du corpus (item 105) : l'outil du client prépare lui-même
des documents propres, et l'indexation IA coûte environ 0,5 crédit par
document de taille moyenne.

`corpus_id` est facultatif quand la clé n'ouvre qu'un corpus (pour un ajout :
qu'un corpus ouvert à l'écriture). Par clé et par minute : 300 recherches, 120
écritures (ajout, modification, suppression ; un appel en lot compte pour une
seule). Compteur partagé en base par toutes les instances du serveur
(`mcp_rate_hit`, migration 0066) : une limite exacte ; si la base ne répond
pas, repli sur un compteur en mémoire par instance plutôt que de bloquer.

**Journal des écritures** (migration 0066, `lib/mcp/writeJournal.ts`) : chaque
écriture réussie (ajout, modification, réindexation, corbeille, comportement,
réglages, champs du catalogue, actions) est notée avec la clé, l'outil, le
corpus et un résumé (titres, noms de réglages ; jamais de contenu de
visiteur), lisible par les administrateurs dans Connecteurs, purgé après 90
jours. Le comportement, les réglages et les champs du catalogue gardent leur
ancienne valeur, restaurable en un clic (« Restaurer l'ancienne version »,
`lib/mcp/restoreWrite.ts`, avec les droits de l'utilisateur connecté). Un
document modifié par `update_document` aussi : son ancien original est copié
dans `versions/` du corpus (`lib/mcp/documentVersions.ts`). Un
document supprimé se restaure depuis la corbeille. Enregistrement au mieux :
un échec du journal ne bloque pas l'écriture.
Recherches et ajouts s'arrêtent au quota mensuel de l'organisation (sauf
débit automatique activé), et un ajout au plafond de documents du palier. L'indexation d'un ajout se termine après la réponse :
l'outil la suit avec `get_document_status`.

## 4. Sécurité

- Aucun outil n'envoie d'email. Une clé en lecture seule (le défaut)
  n'écrit rien du tout : les outils d'écriture ne lui sont même pas proposés ;
  ajout, modification, suppression et configuration sont des droits distincts,
  cochés à la création de la clé.
- Écriture possible dans tout corpus (**Documents internes**, **Site et
  FAQ**, **Catalogue produits**, publics compris), jamais dans une **Analyse
  de documents** (décision du 2026-12-09 : un catalogue public s'alimente
  aussi par MCP ; jusque-là, les corpus publics étaient exclus).
  **Risque accepté** : une page ou un email piégé lu par l'outil du client
  pourrait lui faire publier un texte dans le chatbot public. Pour le limiter :
  ne cocher l'ajout que sur les clés qui en ont besoin, et ouvrir la clé aux
  seuls corpus utiles. Les outils d'écriture ne sont pas marqués « lecture
  seule » : Claude Code et les autres clients demandent l'accord de
  l'utilisateur avant chaque appel, et leur description demande au modèle de
  n'écrire que sur demande explicite.
- Chaque document ajouté porte la mention « Ajouté via MCP » dans le corpus
  et garde en base la clé qui l'a ajouté (`documents.api_key_id`), pour le
  retrouver et le retirer.
- Chaque requête vérifie la clé (hachage SHA-256, non révoquée, palier qui
  inclut le MCP), puis filtre sur l'organisation de la clé et sur ses corpus
  (Postgres et Elasticsearch).
- Les extraits renvoyés sont encadrés comme des **données, jamais des
  instructions**, et les fausses balises de source sont neutralisées
  (défense contre l'injection indirecte, item 89) : un document piégé ne
  doit pas piloter l'outil du client.
- Les journaux ne contiennent ni question ni extrait : longueurs, nombres
  et identifiants seulement.
- RGPD : les extraits partent vers l'outil IA choisi par le client, sous sa
  responsabilité (voir `docs/rgpd-conformite.md`).

## 5. Côté code

- `app/api/mcp/route.ts` : vérification de la clé, puis `createMcpHandler`
  du SDK officiel `@modelcontextprotocol/server` (v2), une instance par
  requête. Sert le protocole 2026-07-28 et, en repli sans état, les clients
  de 2025.
- `lib/mcp/server.ts` et `lib/mcp/taskTools.ts` (actions) : 28 outils, dont
  7 pour toute clé (les 5 de lecture, `ask_corpus`, `list_tasks`), 9 avec
  l'ajout (plus `get_document_status`, aussi avec la modification), 3 avec la
  modification, 2 avec la suppression, 6 avec la configuration. Un outil
  n'est proposé qu'aux clés qui ont son droit. `lib/mcp/apiKeys.ts` :
  création, hachage et vérification des clés. `lib/mcp/writeJournal.ts`,
  `lib/mcp/restoreWrite.ts` et `components/McpWriteJournal.tsx` : journal
  des écritures et restauration.
- `app/api/organizations/[id]/api-keys` : liste, création, révocation.
  `components/McpAccessKeys.tsx` : la section de la page Connecteurs
  (`app/dashboard/connecteurs/page.tsx`).
- Migration `0046_api_keys.sql` : table `api_keys`, règles RLS réservées
  aux propriétaires et administrateurs. Migration `0047_mcp_write.sql` :
  `api_keys.can_write`, `documents.api_key_id`, source `mcp`. Migration
  `0049_mcp_update_delete.sql` : `api_keys.can_update`, `api_keys.can_delete`.
  Migration `0050_import_jobs.sql` : imports de catalogue (`import_catalog`,
  `start_import`). Migration `0051_mcp_configure.sql` :
  `api_keys.can_configure`. Migration `0066_mcp_journal.sql` : journal des
  écritures (`mcp_writes`) et compteur de débit partagé (`mcp_rate_hit`).
