# Guide de déploiement — pilote à petite échelle

Objectif : passer de "tourne en local sur ma machine" à "accessible
publiquement, testable par de vrais utilisateurs". Voir `docs/architecture.md`
pour la topologie complète.

Briques à déployer, dans cet ordre (chacune dépend de la précédente) :
**VPS (Elasticsearch)** → **Supabase (migrations + SMTP)** → **Stripe (optionnel)** → **Vercel (l'app)**.
Le SMTP (étape 3) n'est nécessaire que pour les invitations d'équipe /
changement d'email, et Stripe (étape 4) que pour la facturation
automatique — sans ça, passe directement à l'étape 5 (Vercel).

---

## 1. VPS — Elasticsearch

Le `docker-compose.yml` à la racine est **dev-only** (sécurité désactivée,
pas de TLS) — jamais à exposer sur une IP publique tel quel.
`docker-compose.prod.yml` + `Caddyfile` sont la version prod : auth
activée, TLS automatique (Let's Encrypt) via Caddy en reverse-proxy.

**Prérequis** : un VPS avec Docker installé, et un sous-domaine DNS (ex.
`es.corpus-ai.fr`) dont l'enregistrement A pointe déjà vers l'IP publique
du VPS — Caddy a besoin que le DNS soit propagé *avant* de démarrer, sinon
la validation du certificat échoue.

```bash
# Sur le VPS, dans le dossier du projet (ou juste ces 3 fichiers copiés) :
cp .env.prod.example .env.prod
# Remplir ES_DOMAIN (le sous-domaine ci-dessus) et ELASTIC_PASSWORD
# (généré avec: openssl rand -base64 24)

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d

# Vérifier (depuis le VPS ou n'importe où) :
curl -u elastic:LE_MOT_DE_PASSE https://es.corpus-ai.fr/_cluster/health
```

Garder `.env.prod` et le mot de passe `ELASTIC_PASSWORD` : ils seront
recopiés dans les variables d'environnement Vercel à l'étape 5.

**Note** : l'index `documents_chunks` (alias + analyseur français, item 39
du roadmap) se crée automatiquement au premier appel de l'app
(`ensureChunksIndex()`) — rien à faire manuellement ici si c'est un
environnement neuf. S'il y a déjà des données à migrer depuis un ancien
environnement, voir `scripts/migrate-french-analyzer.mts`.

### 1b. Même VPS — service OCR (optionnel, item 7 du roadmap)

Un second service, `ocr` (défini dans le même `docker-compose.prod.yml`),
tourne un petit serveur HTTP qui fait de l'OCR (Tesseract) sur les PDF
scannés — voir `ocr-service/`. Optionnel : sans lui, un PDF scanné est
simplement rejeté avec un message clair à l'upload, comme avant qu'il
existe.

**Pas de prérequis DNS supplémentaire** : ce service tourne sur le même
nom d'hôte que `ES_DOMAIN` (DNS acheté, ou nom auto-fourni par
l'hébergeur — ex. `xxx.vps.ovh.ca`), juste sur un port différent
(`8443`), via un second bloc dans le `Caddyfile`. Si un vrai domaine est
acheté pour le produit plus tard, ça peut être changé pour un sous-domaine
dédié, mais ce n'est pas nécessaire pour démarrer.

```bash
# Dans .env.prod (même fichier qu'à l'étape 1 ci-dessus), en plus de
# ES_DOMAIN/ELASTIC_PASSWORD, remplir :
#   OCR_SERVICE_SECRET (généré avec: openssl rand -base64 24)

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

# Vérifier (depuis le VPS ou n'importe où) :
curl -X POST \
  -H "Authorization: Bearer LE_SECRET" \
  -H "Content-Type: application/pdf" \
  --data-binary @un-pdf-scanne.pdf \
  https://<ES_DOMAIN>:8443/ocr
# → {"text": "...", "pageCount": N}
```

Garder `OCR_SERVICE_SECRET` — à recopier dans les variables Vercel à
l'étape 5 (`OCR_SERVICE_URL=https://<ES_DOMAIN>:8443`,
`OCR_SERVICE_SECRET=<même valeur>`).

Après une mise à jour de `ocr-service/` (par exemple le passage de Node 20 à
Node 24 du 2026-12-23), reconstruire seulement ce service : `git pull` puis la
commande ci-dessous, **avec `--env-file .env.prod`** (voir l'incident décrit à
l'étape 1c), et vérifier avec le même `curl` :

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build ocr
```

### 1c. Même VPS — travailleur des imports de catalogue (item 105 du roadmap)

Un troisième service, `worker` (même `docker-compose.prod.yml`, image
`Dockerfile.worker`), traite les imports de catalogue : il lit le fichier
déposé dans Supabase Storage, crée une fiche par produit et l'indexe dans
l'Elasticsearch voisin par le réseau Docker interne. Il tourne ici plutôt que
sur Vercel pour n'avoir ni limite de taille de requête ni limite de durée.
Sans lui, l'import se prépare dans l'application mais reste « en file
d'attente » ; tout le reste fonctionne.

**Prérequis** : la migration `0050_import_jobs.sql` appliquée, et le dépôt
cloné sur le VPS (l'image est construite à partir de `lib/`, `types/`,
`scripts/`, pas seulement des 3 fichiers de l'étape 1).

```bash
# Dans .env.prod, en plus des variables des étapes 1 et 1b, ajouter :
#   NEXT_PUBLIC_SUPABASE_URL   (même valeur que sur Vercel)
#   SUPABASE_SERVICE_ROLE_KEY  (même valeur que sur Vercel, jamais côté client)
#   OPENAI_API_KEY             (même valeur que sur Vercel)
#   OPENAI_EMBEDDING_MODEL et ELASTICSEARCH_INDEX : seulement s'ils sont
#   définis sur Vercel, avec la même valeur (sinon des vecteurs incomparables)

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build worker

# Vérifier : le conteneur tourne, et son journal du jour existe
docker ps --filter name=rag-saas-import-worker
tail -n 20 logs/$(date +%F).log   # doit contenir import_worker.started
```

Après chaque mise à jour du code qui touche `lib/` (ingestion, découpage,
catalogue), reconstruire le service : `git pull` puis la même commande, **avec
`--env-file .env.prod`** :

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build worker
```

**Ne jamais omettre `--env-file .env.prod`** (incident du 2026-12-09) : sans
lui, Docker Compose recrée le conteneur Elasticsearch avec un
`ELASTIC_PASSWORD` vide. Les données et le mot de passe enregistré ne
changent pas (Vercel continue de passer par Caddy), mais le contrôle de santé
échoue (« failed to authenticate user [elastic] » dans `docker logs
rag-saas-es-prod`), Elasticsearch reste « unhealthy » et le travailleur, qui
l'attend, ne démarre pas (« Created »). Correction : relancer la commande
avec `--env-file .env.prod`.

**Lecture des pages produits (2026-12-23, roadmap V2 P3.23)** : l'option
d'import « Lire aussi la page de chaque produit sur votre site » tourne dans
ce service. Appliquer `0070_product_pages.sql`, **puis** reconstruire le
travailleur avec la commande ci-dessus. Le travailleur fait alors des
requêtes sortantes vers les sites des clients (au plus 2 par seconde et par
site, `robots.txt` respecté) : rien à ouvrir en entrée, mais le VPS doit
pouvoir joindre Internet en HTTP et HTTPS. Avant la migration, l'option est
ignorée proprement (l'import ne lit que le fichier).

**Mise à jour automatique du catalogue (2026-12-23, roadmap V2 P3.26)** : le
travailleur télécharge lui-même le flux des catalogues dont la mise à jour
quotidienne est activée (tâches mises en file par le cron
`refresh-sources`). Appliquer `0071_catalog_sync.sql`, **puis** reconstruire
le travailleur avec la commande ci-dessus. Aucune variable nouvelle : l'email
de pause part de Vercel (cron), pas du travailleur. Avant la migration, le
réglage n'est pas affiché et le cron saute l'étape.

**Import direct d'une boutique Shopify ou WooCommerce (2026-12-23, roadmap V2
P3.22)** : aucune migration, aucune variable. Reconstruire le travailleur avec
la commande ci-dessus : c'est lui qui lit le catalogue de la boutique page
par page (`/products.json` de Shopify, Store API de WooCommerce), au plus 2
requêtes par seconde, `robots.txt` respecté. La route Vercel ne fait que
sonder l'adresse (au plus 4 requêtes). Tant que le travailleur n'est pas
reconstruit, un import de boutique se termine en échec (« Aucun produit
trouvé ») ; les autres imports ne changent pas.

**Battement de cœur (2026-12-23, roadmap V2 P6.16)** : le travailleur écrit
toutes les minutes un horodatage dans la table `service_heartbeats`, lu par
`/api/health` (§13). Appliquer `0072_service_heartbeats.sql`, **puis**
reconstruire le travailleur avec la commande ci-dessus. Aucune variable
nouvelle. Avant la migration, le journal du jour contient une seule ligne
`heartbeat.write_failed` (`missingTable: true`) et le travailleur continue
normalement.

---

## 2. Supabase — appliquer les migrations

**Aucune des 71 migrations (de `0001` à `0072`, pas de `0058`) n'est protégée contre une double exécution par
un mécanisme de suivi automatique** (pas de CLI Supabase liée, voir
`supabase/migrations/`), mais la plupart sont écrites de façon
idempotente (`create table if not exists`, `add column if not exists`,
`drop ... if exists` avant de recréer). Dans **Supabase Dashboard → SQL
Editor**, exécute-les dans l'ordre, une par une :

| # | Fichier | Si déjà appliquée |
|---|---|---|
| 1 | `0001_init.sql` | Erreur sur un `create policy` → déjà appliquée, passe à la suivante |
| 2 | `0002_storage.sql` | Idem (policies storage) |
| 3 | `0003_custom_templates.sql` | Idem |
| 4 | `0004_conversations.sql` | Idem |
| 5 | `0005_multiple_conversations.sql` | Sans effet si déjà appliquée (`drop index if exists`) |
| 6 | `0006_conversation_retention.sql` | Sans effet si déjà appliquée (upsert du job cron) |
| 7 | `0007_chatbot_embed_controls.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 8 | `0008_chatbot_no_document_mode.sql` | Sans effet si déjà appliquée |
| 9 | `0009_organization_plan.sql` | Sans effet si déjà appliquée |
| 10 | `0010_org_member_self_leave.sql` | Sans effet si déjà appliquée (`drop policy if exists` avant recréation) |
| 11 | `0011_organization_billing.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 12 | `0012_chatbot_ai_indexing.sql` | Sans effet si déjà appliquée |
| 13 | `0013_document_url_source.sql` | Sans effet si déjà appliquée |
| 14 | `0014_chatbot_email_tool.sql` | Sans effet si déjà appliquée |
| 15 | `0015_chatbot_loading_messages.sql` | Sans effet si déjà appliquée |
| 16 | `0016_chatbot_notification_email.sql` | Sans effet si déjà appliquée |
| 17 | `0017_visitor_file_uploads.sql` | Sans effet si déjà appliquée (`drop policy if exists`, `on conflict do nothing`) |
| 18 | `0018_retention_purge_to_vercel_cron.sql` | Sans effet si déjà appliquée (désactive l'ancien job `pg_cron`, voir §5) |
| 19 | `0019_chatbot_loading_steps.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 20 | `0020_organization_overage.sql` | Erreur sur un `create policy` → déjà appliquée, passe à la suivante |
| 21 | `0021_chatbot_use_case.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 22 | `0022_organization_free_plan.sql` | Erreur de colonne ou de contrainte existante → déjà appliquée |
| 23 | `0023_contract_analyzer.sql` | Sans effet si déjà appliquée (`drop constraint if exists` avant recréation) |
| 24 | `0024_private_internal_chatbots.sql` | Sans effet si déjà appliquée (simple mise à jour de données) |
| 25 | `0025_lead_qualification.sql` | Erreur de colonne existante → déjà appliquée |
| 26 | `0026_paperwork_digitizer.sql` | Sans effet si déjà appliquée (`if not exists`, `drop constraint if exists`) |
| 27 | `0027_message_feedback_and_stats.sql` | Sans effet si déjà appliquée (`add column if not exists`, `create or replace function`) |
| 28 | `0028_widget_appearance.sql` | Sans effet si déjà appliquée (`add column if not exists`, `on conflict do nothing` sur le bucket) |
| 29 | `0029_source_refresh.sql` | Sans effet si déjà appliquée (`add column if not exists`, `create index if not exists`) |
| 30 | `0030_lead_webhook.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 31 | `0031_visitor_file_analysis.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 32 | `0032_digitizer_more_formats.sql` | Sans effet si déjà appliquée (`drop constraint if exists` avant recréation) |
| 33 | `0033_merge_document_analyzer.sql` | Sans effet si déjà appliquée (plus aucune ligne `use_case = 'contract_analyzer'` après la première exécution, voir le commentaire en tête du fichier) |
| 34 | `0034_tasks.sql` | Erreur `policy "tasks_select" already exists` → déjà appliquée |
| 35 | `0035_tasks_v2.sql` | Sans effet si déjà appliquée (`if not exists`, `drop ... if exists` avant recréation) |
| 36 | `0036_corpus_capabilities.sql` | Sans effet si déjà appliquée (colonne créée une seule fois, `add column if not exists`) |
| 37 | `0037_connectors.sql` | Sans effet si déjà appliquée (`if not exists`, `drop ... if exists` avant recréation) |
| 38 | `0038_credits.sql` | Sans effet si déjà appliquée (`if not exists`, `create or replace`, contrainte de palier recréée) |
| 39 | `0039_generated_documents_and_connectors.sql` | Sans effet si déjà appliquée (`if not exists`, `drop ... if exists` avant recréation) |
| 40 | `0040_digitizer_planning_format.sql` | Sans effet si déjà appliquée (`drop constraint if exists` avant recréation) |
| 41 | `0041_document_generation_toggle.sql` | Sans effet si déjà appliquée (`add column if not exists`) |
| 42 | `0042_fractional_credits.sql` | Sans effet si déjà appliquée (conversion de type idempotente, fonction recréée) |
| 43 | `0043_connector_permissions.sql` | Sans effet si déjà appliquée (`if not exists`, droits des comptes déjà connectés repris une seule fois) |
| 44 | `0044_agent_tools.sql` | Sans effet si déjà appliquée (`if not exists`, contrainte recréée). Avant elle, le chat fonctionne avec tous les outils actifs, seuls les interrupteurs ne s'enregistrent pas |
| 45 | `0045_message_working_notes.sql` | Sans effet si déjà appliquée (`if not exists`). Avant elle, les réponses s'affichent normalement mais les données lues ne sont pas gardées d'un tour à l'autre |
| 46 | `0046_api_keys.sql` | Sans effet si déjà appliquée (`if not exists`, règles recréées). Avant elle, la section « Vos corpus dans vos assistants IA » de la page Connecteurs affiche une erreur et `/api/mcp` refuse toutes les clés (401) ; le reste fonctionne |
| 47 | `0047_mcp_write.sql` | Sans effet si déjà appliquée (`if not exists`, contrainte recréée). **À appliquer avant de déployer le code de l'item 99** : sans `api_keys.can_write`, `/api/mcp` refuse toutes les clés (401) et la liste des clés ne se charge plus ; le reste fonctionne |
| 48 | `0048_storage_usage.sql` | Sans effet si déjà appliquée (`create or replace`). Avant elle, les tailles et l'espace de stockage ne s'affichent pas (0) et le plafond d'espace ne bloque rien ; le reste fonctionne |
| 49 | `0049_mcp_update_delete.sql` | Sans effet si déjà appliquée (`if not exists`). **À appliquer avant de déployer le code de l'item 104** : sans `api_keys.can_update` et `can_delete`, `/api/mcp` refuse toutes les clés (401) et la liste des clés ne se charge plus ; le reste fonctionne |
| 50 | `0050_import_jobs.sql` | Sans effet si déjà appliquée (`if not exists`, règles et contrainte recréées). Avant elle, le bouton « Importer un catalogue » échoue et les outils MCP d'import répondent « introuvable » ; la liste des imports de l'onglet Connaissances reste vide ; le reste fonctionne. Le travailleur du VPS (étape 1c) en a besoin pour démarrer |
| 51 | `0051_mcp_configure.sql` | Sans effet si déjà appliquée (`if not exists`). **À appliquer avant de déployer le code de l'item 107** : sans `api_keys.can_configure`, `/api/mcp` refuse toutes les clés (401) et la liste des clés ne se charge plus ; le reste fonctionne |
| 52 | `0052_catalog_fields.sql` | Rejouable (`if not exists`, contrainte retirée puis recréée). Contient un `drop constraint` : à coller dans l'éditeur SQL. **À appliquer avant de déployer le code de la roadmap V2 P3.1 bis** : sans `import_jobs.confirm_fields`, un import de catalogue lancé depuis l'application échoue dès sa création ; sans `chatbots.catalog_fields`, les corpus sont traités sans champs (recherche comme avant) |
| 53 | `0053_corpus_types.sql` | Rejouable (`if not exists`, mises à jour limitées aux corpus sans type). **À appliquer avant de déployer le code de la roadmap V2 P6.1** : sans `chatbots.corpus_type`, la création d'un corpus échoue et les listes de corpus ne se chargent plus ; l'onglet Connaissances, lui, déduit le type tant que la colonne manque |
| 54 | `0054_corpus_sections.sql` | Rejouable (`if not exists`). **À appliquer avant de déployer le code de la roadmap V2 P6.3** : sans `chatbots.sections`, la création d'un corpus (hors analyseur) échoue ; le reste de l'application fonctionne |
| 55 | `0055_import_sync.sql` | Sans effet si déjà appliquée (`add column if not exists`). Réimport d'un catalogue (roadmap V2 P3.3, P3.4, P3.9) : retrait des produits absents du fichier, lignes ignorées comptées à part, colonnes inconnues proposées comme champs |
| 56 | `0056_conversation_trash.sql` | Sans effet si déjà appliquée (`if not exists`, `create or replace function`). Corbeille des conversations (roadmap V2 P6.7), restaurables 30 jours |
| 57 | `0057_document_trash.sql` | Sans effet si déjà appliquée (`if not exists`, règles recréées). Corbeille des documents (table `document_trash`), purgée après 30 jours |
| 58 | `0059_visitor_dictation.sql` | Sans effet si déjà appliquée (`add column if not exists`). Dictée vocale des visiteurs dans le widget (roadmap V2 P6.10), désactivée par défaut. Pas de fichier `0058` |
| 59 | `0060_leads.sql` | Sans effet si déjà appliquée (`if not exists`, règles recréées). Prospects reçus par le widget, listés dans l'onglet des prospects, chiffrés comme les messages |
| 60 | `0061_access_hardening.sql` | Rejouable (règles retirées puis recréées, droits de colonnes reposés). Durcissement des accès directs à la base (audit du 2026-12-14) : imports, organisation, rôles, emails programmés, création de corpus, dépôt des originaux |
| 61 | `0062_product_cards.sql` | Sans effet si déjà appliquée (`add column if not exists`). Fiches produit dans le widget (paliers PME et Métier) ; avant elle, les cartes sont considérées comme activées |
| 62 | `0063_catalog_xml_feed.sql` | Rejouable (`drop constraint if exists` avant recréation). Flux XML Google Merchant à l'import de catalogue (roadmap V2 P3.18) |
| 63 | `0064_widget_teaser.sql` | Sans effet si déjà appliquée (`add column if not exists`, contrainte créée une seule fois). Bulle d'invitation du widget |
| 64 | `0065_import_analysis.sql` | Sans effet si déjà appliquée (`add column if not exists`). Analyse des colonnes d'un catalogue à l'import (roadmap V2 P3.19 bis) |
| 65 | `0066_mcp_journal.sql` | Sans effet si déjà appliquée (`if not exists`, `create or replace function`, règles recréées). Journal des écritures MCP (90 jours, restauration depuis Connecteurs) et limite de débit partagée par clé |
| 66 | `0067_import_quality.sql` | Sans effet si déjà appliquée (`add column if not exists`). Compte rendu de qualité du fichier d'import (roadmap V2 P3.20). **À appliquer avant de reconstruire le travailleur du VPS** |
| 67 | `0068_audit_fixes.sql` | Rejouable (`create or replace function`, `if not exists`, contrainte retirée puis recréée). Corrections de l'audit du 2026-12-22 : espace de stockage calculé en base, fichier d'import supprimé après l'import, limite de débit du widget public, création d'organisation limitée à cinq, recalcul des critères confié au travailleur |
| 68 | `0069_catalog_templates.sql` | Rejouable (`if not exists`, règles retirées puis recréées, droits de colonnes reposés). Modèles de catalogue de l'organisation (roadmap V2 P3.21), lus par les membres, écrits par les administrateurs. Le code déployé avant elle fonctionne : le bouton « Enregistrer comme modèle » reste masqué et la page Modèles affiche un message neutre |
| 69 | `0070_product_pages.sql` | Sans effet si déjà appliquée (`add column if not exists`). Lecture des pages produits à l'import (roadmap V2 P3.23) : option de l'import, avancement, empreinte de la page par fiche. Le code déployé avant elle fonctionne : l'option cochée est ignorée et l'import ne lit que le fichier. **À appliquer avant de reconstruire le travailleur du VPS** (étape 1c) |
| 70 | `0071_catalog_sync.sql` | Rejouable (`if not exists`, règles retirées puis recréées, droits de colonnes reposés). Mise à jour automatique d'un catalogue importé par son adresse (roadmap V2 P3.26) : table `catalog_sources` (une par corpus, lue et réglée par les membres, adresse et options écrites côté serveur), colonnes `import_jobs.source_url` et `import_jobs.auto_sync`. Le code déployé avant elle fonctionne : le réglage n'est pas affiché, l'étape du cron `refresh-sources` échoue proprement et l'import par adresse part comme avant. **À appliquer avant de reconstruire le travailleur du VPS** (étape 1c) |
| 71 | `0072_service_heartbeats.sql` | Rejouable (`if not exists`, droits retirés à chaque passage). Surveillance de la production (roadmap V2 P6.16) : table `service_heartbeats` (battement de cœur du travailleur, client admin seulement, RLS sans règle). Le code déployé avant elle fonctionne : le travailleur journalise une fois l'échec de son battement et continue, `/api/health` ne signale pas le travailleur en panne pour autant. **À appliquer avant de reconstruire le travailleur du VPS** (étape 1c) |
| 72 | `0076_second_factor.sql` | Rejouable. Double authentification (roadmap V2 P6.27) : `is_org_member`, `is_org_admin` et `is_org_owner` refusent une session sans code quand le compte a activé un code. Le code déployé avant elle fonctionne. Appliquée le 2026-12-24 |
| 73 | `0077_site_imports.sql` | Rejouable. File des imports de site tenus par le travailleur et compteur exact des suppressions par MCP (roadmap V2 P5.8). Le code déployé avant elle fonctionne (ajout par le navigateur). Après elle, reconstruire le `worker` : le journal ne doit plus contenir `site_imports.unavailable`. Appliquée le 2026-12-25 |
| 74 | `0078_database_tuning.sql` | Rejouable. Index manquants (conversations, clés étrangères) et trois règles d'accès évaluées une fois par requête (roadmap V2 P6.29). Aucune donnée modifiée, aucun code n'en dépend. Appliquée le 2026-12-25 |
| 75 | `0079_organization_brand.sql` | Rejouable. Logo, nom et couleur de l'organisation, repris par les corpus qui n'ont pas les leurs (roadmap V2 P6.22). Le code déployé avant elle fonctionne : la section « Votre marque » reste cachée. Appliquée le 2026-12-25 |

Pour les n° 1 à 4 : si l'exécution s'arrête sur une erreur
`policy "..." already exists`, c'est le signal que cette migration (au
moins sa partie policies) est déjà en place — passe simplement à la
migration suivante, rien d'autre à faire.

**Si c'est un projet Supabase tout neuf** (jamais aucune migration
appliquée) : exécute simplement toutes les migrations dans l'ordre,
aucune erreur attendue.

**Vérification rapide après coup** : la purge de rétention (item 48 du
roadmap) ne tourne plus via `pg_cron` — `0018` désactive l'ancien job
SQL-only `purge-old-conversations` créé par `0006`, au profit d'un Vercel
Cron Job (`app/api/cron/purge-conversations/route.ts`), seul capable de
nettoyer aussi les fichiers visiteurs dans Storage (pas juste les lignes en
base). Rien à vérifier côté SQL Editor pour ça — la vérification se fait
côté Vercel, voir §5 et §6.

Dans **Authentication → Providers → Email**, désactive "Confirm email"
pour le pilote (évite la friction de confirmation pendant les tests) —
voir le README pour le détail.

---

## 3. Supabase — SMTP (invitations d'équipe, changement d'email)

Sans ça : les emails d'invitation (item 13) et de confirmation de
changement d'email (item 12) passent par l'expéditeur intégré de
Supabase, limité à quelques emails/heure sur le plan gratuit — suffisant
pour tester, pas pour un vrai pilote.

**Important** : ce n'est **pas** notre code applicatif qui envoie ces
emails — c'est Supabase Auth lui-même (`supabase.auth.admin.inviteUserByEmail`,
`supabase.auth.updateUser({ email })` dans le code appellent l'API Auth de
Supabase, qui envoie l'email de son côté). La configuration se fait donc
entièrement dans le **dashboard Supabase**, pas dans les variables
d'environnement Vercel.

**Avec Resend** : leur API REST (le SDK `resend` npm) ne convient pas
ici — Supabase Auth ne sait parler que SMTP pour son expéditeur
personnalisé, pas appeler une API tierce. Resend fournit justement un
**relai SMTP** pour ce genre de cas (`smtp.resend.com`) :

1. Créer un compte Resend, vérifier un domaine d'envoi (DNS).
2. Récupérer une clé API Resend (sert de mot de passe SMTP).
3. Dans **Supabase Dashboard → Project Settings → Auth → SMTP Settings** :
   - Host : `smtp.resend.com`
   - Port : `465` (SSL) ou `587` (STARTTLS)
   - Username : `resend`
   - Password : la clé API Resend
   - Sender email : une adresse du domaine vérifié (ex. `no-reply@corpus-ai.fr`)
4. Tester : inviter un membre depuis **Paramètres > Organisation et équipe** dans l'app, vérifier que l'email arrive.

Aucun changement de code nécessaire une fois ça configuré.

### Liens des emails Supabase : mot de passe oublié et invitation (2026-12-22)

`app/auth/callback/route.ts` accepte deux formes de lien : `code` (lien par
défaut de Supabase, qui ne marche que dans le navigateur où la demande a été
faite) et `token_hash` (valable sur n'importe quel appareil : demande faite
sur l'ordinateur, email ouvert sur le téléphone). Les modèles ci-dessous
utilisent `token_hash`.

1. **Authentication → URL Configuration**
   - Site URL : `https://rag-sass-seven.vercel.app` (puis le nom de domaine
     définitif au lancement : c'est lui que `{{ .SiteURL }}` met dans les liens).
   - Redirect URLs : `https://rag-sass-seven.vercel.app/auth/callback**`
     (les `**` laissent passer `?type=recovery`), plus
     `http://localhost:3000/auth/callback**` pour le local.
2. **Authentication → Emails → Templates → Reset Password**
   - Objet : `Choisissez un nouveau mot de passe Corpus.ai`
   - Corps :
     ```html
     <h2>Nouveau mot de passe</h2>
     <p>Bonjour,</p>
     <p>Vous avez demandé à changer le mot de passe de votre compte Corpus.ai ({{ .Email }}).</p>
     <p><a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery">Choisir un nouveau mot de passe</a></p>
     <p>Ce lien est valable une heure et ne sert qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe actuel reste valable.</p>
     <p>L'équipe Corpus.ai</p>
     ```
3. **Authentication → Emails → Templates → Invite user**
   - Objet : `Vous êtes invité sur Corpus.ai`
   - Corps :
     ```html
     <h2>Invitation sur Corpus.ai</h2>
     <p>Bonjour,</p>
     <p>Vous êtes invité à rejoindre une organisation sur Corpus.ai, l'outil qui répond à partir des documents et du catalogue de l'entreprise.</p>
     <p><a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=invite">Accepter l'invitation et choisir mon mot de passe</a></p>
     <p>Ce lien ne sert qu'une fois. Si vous ne vous attendiez pas à cette invitation, ignorez cet email.</p>
     <p>L'équipe Corpus.ai</p>
     ```
4. Tester : « Mot de passe oublié ? » sur la page de connexion avec un compte
   existant, en ouvrant l'email sur un autre appareil ; puis une invitation
   vers une adresse qui n'a jamais eu de compte. Sans SMTP personnalisé
   (section précédente), l'expéditeur intégré de Supabase n'envoie que
   quelques emails par heure.

**Même domaine pour l'outil email agentique** : une fois le domaine vérifié
sur Resend ici, il sert aussi à `RESEND_API_KEY`/`RESEND_FROM_EMAIL` (étape
5, Vercel) — pas besoin de vérifier un deuxième domaine, une seule clé API
Resend suffit pour les deux usages.

---

## 4. Stripe — facturation (optionnel pour un pilote facturé à la main)

Deux façons de souscrire, toutes les deux aboutissent au même webhook
(`app/api/webhooks/stripe/route.ts`), qui garde `organizations.plan`
synchronisé avec ce qui se passe côté Stripe :
- **Self-service, depuis l'app** (2026-10-30) : bouton "Souscrire" dans
  Paramètres > Abonnement (`app/dashboard/plan/page.tsx`, `components/SubscribeButton.tsx` →
  `POST /api/billing/checkout` → `createCheckoutSession`,
  `lib/billing/stripe.ts`) : crée une vraie session Stripe Checkout avec le bon
  `client_reference_id` injecté automatiquement (l'id de l'org
  connectée), pas besoin de lien à partager à la main. Le bouton existe pour
  Solo, Pro et PME seulement : `POST /api/billing/checkout` refuse `metier`
  (sur devis, « Nous contacter » sur la page Abonnement), à souscrire par
  Payment Link ou à la main.
- **Manuel, via Payment Link** (toujours possible) : voir plus bas,
  utile pour un client qui ne passe pas par le flux normal de l'app.

Une fois abonnée, une org gère elle-même son abonnement (changer de
palier, mettre à jour sa carte, annuler) via le bouton "Gérer mon
abonnement" (Paramètres > Abonnement), qui ouvre le **portail client
Stripe** (`lib/billing/stripe.ts` `createBillingPortalSession`). **Configuration
à faire une fois dans Stripe** (mode test, puis à refaire en mode live) :
Dashboard → Settings → Billing → Customer portal → active "Update
subscription" et sélectionne les prix Solo/Pro/PME comme destinations de
changement autorisées. Sans ça, le portail ne propose que
l'annulation/moyen de paiement, pas le changement de palier.

**Dépassement de quota (docs/roadmap.md items 17/36)** : chaque org
choisit elle-même, dans Paramètres > Organisation, d'être bloquée au
quota de son plan ou débitée automatiquement par tranche de dépassement
(`lib/billing/plans.ts` : `OVERAGE_BLOCK_SIZE`/`OVERAGE_CHARGE_CENTS`,
3 € les 100 crédits, décidé le 2026-12-25 ; l'affichage est tiré de ce montant).
Le débit automatique réutilise le moyen de paiement déjà enregistré lors
du paiement via Payment Link (`lib/billing/stripe.ts` `chargeOverage`), facturé
une fois par jour par le cron `app/api/cron/charge-overage/route.ts`
(même mécanisme `CRON_SECRET` que `purge-conversations`, déjà dans
`vercel.json`). Applique la migration
`supabase/migrations/0020_organization_overage.sql` avant de l'activer.
**Teste d'abord en mode test Stripe** (carte `4242 4242 4242 4242`) :
vérifie qu'un débit automatique réussit bien et que `overage_charges`
reçoit la ligne attendue, avant d'envisager un abonnement live.

1. Créer un compte Stripe (mode test d'abord), un produit par plan
   (Solo/Pro/PME/Métier) avec un prix récurrent chacun.
2. *(Optionnel, le bouton "Souscrire" dans l'app suffit pour l'usage
   normal)* Pour chaque prix, un **Payment Link** (Stripe Dashboard →
   Payment Links, aucun code requis) peut aussi être créé — utile pour un
   client à qui on envoie un lien directement (hors flux normal de
   l'app). **Important** : en partageant ce lien avec un client précis,
   ajouter `?client_reference_id=<organization_id>` à l'URL (l'id de son
   organisation, visible dans Supabase → table `organizations`) — c'est
   ce qui permet au webhook de savoir quel org vient de payer.
3. Récupérer les ids de prix (`price_...`, pas les ids de produit
   `prod_...`) et les mettre dans les variables d'environnement Vercel :
   `STRIPE_PRICE_SOLO`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PME`,
   `STRIPE_PRICE_METIER` (ce dernier ne sert qu'au webhook, pour reconnaître
   un abonnement Métier souscrit par Payment Link).
4. Récupérer la clé secrète (Dashboard → Developers → API keys) →
   `STRIPE_SECRET_KEY`.
5. Créer le webhook (Dashboard → Developers → Webhooks → Add endpoint) :
   URL `https://TON-DOMAINE-VERCEL/api/webhooks/stripe`, événements à
   écouter : `checkout.session.completed`, `customer.subscription.updated`,
   `customer.subscription.deleted`. Récupérer le "Signing secret" généré →
   `STRIPE_WEBHOOK_SECRET`.
6. Tester : depuis Paramètres > Abonnement, clique "Souscrire" (ou paie
   via un Payment Link) avec la carte de test Stripe
   (`4242 4242 4242 4242`), vérifier dans Supabase que l'organisation a
   bien `plan` et `stripe_customer_id` mis à jour. Confirmé fonctionnel en
   mode test le 2026-10-30 (les deux flux).

---

## 5. Vercel — déployer l'app

1. Importer le repo GitHub dans Vercel (Next.js détecté automatiquement).
   `vercel.json` à la racine du repo déclare déjà les quatre Cron Jobs
   quotidiens (heures UTC) ; rien à configurer manuellement pour eux, juste
   `CRON_SECRET` ci-dessous :
   - `/api/cron/purge-conversations` (`0 3 * * *`, item 48 du roadmap) :
     conversations au-delà de la durée de conservation, corbeilles de plus
     de 30 jours, journal MCP de plus de 90 jours, fichiers d'import et envois
     MCP abandonnés, restes des corpus supprimés (Storage et index) ; en
     premier, filet quotidien de la surveillance (§13) ;
   - `/api/cron/charge-overage` (`0 4 * * *`) : débit des tranches de
     dépassement des organisations en débit automatique (§4) ;
   - `/api/cron/refresh-sources` (`0 5 * * *`, item 61) : relecture des pages
     web et fichiers de connecteurs dont l'actualisation automatique est
     activée, et, en premier, mise en file de la mise à jour quotidienne des
     catalogues importés par adresse avec l'email des mises à jour mises en
     pause (roadmap V2 P3.26) ;
   - `/api/cron/task-reminders` (`0 6 * * *`) : rappels de tâches et envoi
     des emails programmés (voir ci-dessous pour un passage plus fréquent).

   **Région des fonctions** : `"regions": ["cdg1"]` (Paris) dans `vercel.json`,
   au plus près de Supabase (`eu-west-3`). Sans ce réglage, Vercel exécute les
   pages à Washington (`iad1`) et chaque requête à la base traverse
   l'Atlantique (roadmap V2 P6.5). Vérification : l'en-tête `X-Vercel-Id`
   d'une page dynamique doit commencer par `cdg1::cdg1`, pas `cdg1::iad1`.

   **Rappels de tâches à l'heure** : le plan Vercel gratuit n'exécute un
   cron qu'une fois par jour. `/api/cron/task-reminders` y tourne à 6h UTC
   (résumé des retards du matin), mais un rappel « 1 h avant » ou « à
   l'heure » demande un appel toutes les 5 à 15 minutes. La route est
   idempotente (chaque rappel ne part qu'une fois) : la faire appeler par un
   planificateur externe, au choix :
   - **cron-job.org** (gratuit) : tâche toutes les 10 minutes, méthode GET
     sur `https://<domaine>/api/cron/task-reminders`, en-tête
     `Authorization: Bearer <CRON_SECRET>` ;
   - **le VPS d'Elasticsearch**, dans `crontab -e` :
     `*/10 * * * * curl -fsS -H "Authorization: Bearer <CRON_SECRET>" https://<domaine>/api/cron/task-reminders > /dev/null`.

   Sans `CRON_SECRET`, la route refuse tout appel (401).
2. Renseigner les variables d'environnement (Project Settings →
   Environment Variables) :

| Variable | Valeur |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Depuis Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Idem |
| `SUPABASE_SERVICE_ROLE_KEY` | Idem — **jamais** exposée côté client, uniquement en env serveur Vercel |
| `ELASTICSEARCH_URL` | `https://es.corpus-ai.fr` (le domaine de l'étape 1) |
| `ELASTICSEARCH_USERNAME` | `elastic` |
| `ELASTICSEARCH_PASSWORD` | Le `ELASTIC_PASSWORD` généré à l'étape 1 |
| `ELASTICSEARCH_API_KEY` | Optionnel : clé d'API Elasticsearch, alternative au couple utilisateur et mot de passe (prioritaire si elle est posée) |
| `ELASTICSEARCH_INDEX` | Optionnel : nom de l'index des segments, `documents_chunks` par défaut. Même valeur sur le travailleur du VPS (étape 1c) |
| `OCR_SERVICE_URL` | `https://<ES_DOMAIN>:8443` (même domaine que ci-dessus, port 8443 — étape 1b) — optionnel, sans lui un PDF scanné est juste rejeté comme avant |
| `OCR_SERVICE_SECRET` | Le `OCR_SERVICE_SECRET` généré à l'étape 1b |
| `OPENAI_API_KEY` | platform.openai.com, avec facturation active |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` (défaut) |
| `OPENAI_CHAT_MODEL` | `gpt-5.6-luna` (défaut, ou un modèle plus cher si besoin de qualité) |
| `OPENAI_TRANSCRIBE_MODEL` | Optionnel : modèle de transcription des fichiers audio et des dictées enregistrées, `gpt-transcribe` par défaut |
| `OPENAI_LIVE_TRANSCRIBE_MODEL` | Optionnel : modèle de la dictée en direct, `gpt-live-transcribe` par défaut |
| `CONVERSATION_ENCRYPTION_KEY` | `openssl rand -base64 32` — **si plusieurs environnements partagent la même base Supabase, cette clé doit être strictement identique partout**, sinon les messages chiffrés sur l'un deviennent illisibles depuis l'autre |
| `CRON_SECRET` | Project Settings → Cron Jobs sur Vercel en génère un automatiquement à l'activation, ou en définir un toi-même (`openssl rand -base64 24`). **Fortement recommandé en prod** — sans ça, `/api/cron/purge-conversations` n'a aucune authentification (voir item 48 du roadmap) |
| `RESEND_API_KEY` | Clé API Resend (platform resend.com → API Keys) — pour l'outil email agentique (`lib/email.ts`), distinct du SMTP Supabase de l'étape 3 ci-dessus mais même compte/domaine Resend |
| `RESEND_FROM_EMAIL` | **À ne pas poser en prod** depuis le 2026-12-22 : l'expéditeur est écrit dans `lib/email.ts` (`DEFAULT_FROM`). La variable ne sert qu'à le remplacer (essais en local) ; posée sur Vercel, elle passe avant le code |
| `PRODUCT_OWNER_EMAIL` | Optionnel : ton adresse, qui reçoit un récapitulatif à chaque « Je suis intéressé » sur la page Connecteurs, et l'email du filet quotidien de la surveillance si un service est en panne (§13). Sans elle, ce filet ne fait que journaliser |
| `APP_URL` | Optionnel : adresse publique de l'app (ex. `https://rag-sass-seven.vercel.app`), utilisée pour l'adresse de retour Google. Sans elle, l'adresse de la requête est utilisée |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Connecteur Google Drive, voir §8 |
| `NEXT_PUBLIC_GOOGLE_API_KEY` / `NEXT_PUBLIC_GOOGLE_APP_ID` | Sélecteur de fichiers Google, voir §8 |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | Connecteur Microsoft 365 (OneDrive, agenda Outlook), voir §9 |
| `NOTION_CLIENT_ID` / `NOTION_CLIENT_SECRET` | Connecteur Notion, voir §10 |
| `DROPBOX_APP_KEY` / `DROPBOX_APP_SECRET` | Connecteur Dropbox, voir §11 |
| `NEXT_PUBLIC_SUPPORT_CHATBOT_ID` | Optionnel — voir `docs/integration.md` |
| `STRIPE_SECRET_KEY` | Optionnel (étape 4) — Stripe Dashboard → Developers → API keys |
| `STRIPE_WEBHOOK_SECRET` | Optionnel (étape 4) — généré à la création du webhook |
| `STRIPE_PRICE_SOLO` / `_PRO` / `_PME` / `_METIER` | Optionnel (étape 4) — ids `price_...` de chaque plan |

**Mise à jour du 2026-12-22** : domaine `votreaccompagnateur.fr` vérifié sur le même compte
Resend, expéditeur provisoire `Corpus.ai <corpus@votreaccompagnateur.fr>` écrit dans
`lib/email.ts` ; `RESEND_FROM_EMAIL` retirée de Vercel. Même adresse dans le SMTP de
Supabase (clé Resend « Sending access » dédiée). Au vrai domaine : vérifier le domaine
chez Resend, changer `DEFAULT_FROM` et l'expéditeur du SMTP Supabase.

*Historique* : du 2026-11-27 au 2026-12-22, faute de domaine vérifié, Resend
était en mode bac à sable et ne livrait qu'à l'adresse du compte Resend.

3. Déployer. Vercel gère `waitUntil`/`maxDuration` (déjà configurés dans
   le code pour l'ingestion async et le streaming de chat) nativement.

---

## 6. Vérification post-déploiement

1. Créer un compte, une organisation, un chatbot.
2. Uploader un document, vérifier qu'il passe `pending` → `indexed`.
3. Poser une question dans le chat, vérifier le streaming + les sources citées.
4. Tester l'embed public (`widget.js` ou `/embed/[chatbotId]`) depuis un
   autre domaine — voir `docs/integration.md`.
5. Vérifier que l'index ES a bien l'analyseur français :
   ```bash
   curl -u elastic:MOT_DE_PASSE https://es.corpus-ai.fr/documents_chunks/_mapping
   # doit montrer "content": { "analyzer": "french_content" }
   ```

## 7. Avant d'onboarder un vrai client externe (pas juste toi en test)

Voir `docs/rgpd-conformite.md` — mention à afficher aux visiteurs du
widget + gabarit de DPA à faire signer. Pas strictement bloquant pour
*toi* qui testes en interne, mais requis dès qu'un vrai visiteur externe
discute avec le bot (RGPD).

---

## 8. Google Cloud — connecteur Google Drive (docs/roadmap.md item 80)

Sans ces réglages, la carte Google Drive de la page Connecteurs affiche
« Activation en cours » et rien d'autre ne change.

**Droit demandé : `drive.file`.** L'application ne voit que les fichiers que
l'utilisateur choisit lui-même dans le sélecteur Google, jamais le reste de
son Drive. C'est un droit « non sensible » : pas d'audit de sécurité, et
l'application peut passer en production sans la vérification longue
qu'exigent les droits sensibles (Agenda) ou restreints (lecture complète du
Drive, Gmail).

1. **Créer le projet** : https://console.cloud.google.com, avec ton compte
   Google, « Nouveau projet » (ex. `corpus-ai`). Noter le **numéro du
   projet** (tableau de bord du projet) : c'est `NEXT_PUBLIC_GOOGLE_APP_ID`.
2. **Activer les API** : « API et services » → « Bibliothèque » → activer
   **Google Drive API** et **Google Picker API**.
3. **Écran de consentement** : « API et services » → « Écran de
   consentement OAuth » (« Google Auth Platform ») :
   - type d'utilisateur **Externe** ;
   - nom de l'application, email d'assistance, logo facultatif (un logo
     déclenche une vérification de la marque, à éviter pour commencer) ;
   - **domaines autorisés** : le domaine de l'app. Le sous-domaine Vercel
     (`rag-sass-seven.vercel.app`) s'y déclare sans problème, vérifié le
     2026-12-01 sur le projet de connexion Google (§ « Connexion avec
     Google ») ; le remplacer par le vrai domaine une fois pris ;
   - liens vers la page d'accueil et la politique de confidentialité
     (`/legal/confidentialite`) ;
   - **accès (scopes)** : `openid`, `.../auth/userinfo.email`,
     `.../auth/drive.file`.
   - pour Google Agenda, ajouter aussi `.../auth/calendar.freebusy`
     (disponibilités) et `.../auth/calendar.events` (création de
     rendez-vous : réservation directe du chatbot, actions ajoutées à
     l'agenda, demandes à l'assistant), et activer **Google Calendar API**.
     Ces droits sont « sensibles » : en production, Google demande une
     vérification de l'application (quelques semaines, gratuite). En mode
     test, ils fonctionnent tout de suite pour les comptes déclarés.
   - `drive.file` couvre à la fois l'import des fichiers choisis et
     l'enregistrement des documents générés (dossier « Corpus.ai ») : rien
     à ajouter pour l'écriture dans Drive.
   - Chaque administrateur choisit ensuite, page Connecteurs, les droits
     réellement demandés pour son compte (docs/roadmap.md item 83) : seuls
     ceux-là apparaissent sur l'écran de consentement.
4. **Mode test ou production** :
   - **Test** (tout de suite) : ajouter à la main les comptes Google
     autorisés (« Utilisateurs test », 100 au maximum). Limite : Google
     expire l'autorisation au bout de 7 jours, il faut alors reconnecter le
     compte depuis la page Connecteurs.
   - **Production** (une fois le vrai domaine pris et déclaré) : « Publier
     l'application ». Avec seulement `drive.file`, pas de vérification
     longue ni d'expiration à 7 jours.
5. **Identifiants OAuth** : « Identifiants » → « Créer des identifiants »
   → « ID client OAuth » → type **Application Web** :
   - origines JavaScript autorisées : l'adresse de l'app
     (`https://rag-sass-seven.vercel.app`, puis le vrai domaine) ;
   - URI de redirection autorisés :
     `https://<adresse de l'app>/api/connectors/google/callback` (une
     ligne par adresse, y compris `http://localhost:3000/...` pour tester en
     local, port par défaut de `npm run dev`) ;
   - récupérer l'ID client et le code secret : `GOOGLE_CLIENT_ID`,
     `GOOGLE_CLIENT_SECRET`.
6. **Clé d'API** pour le sélecteur : « Identifiants » → « Créer des
   identifiants » → « Clé API », puis la restreindre :
   - restriction d'application : **Sites web**, avec l'adresse de l'app ;
   - restriction d'API : **Google Picker API** uniquement ;
   - c'est `NEXT_PUBLIC_GOOGLE_API_KEY` (visible dans le navigateur par
     nature : c'est la restriction qui la protège).
7. **Vercel** : ajouter les quatre variables, plus `APP_URL`, puis
   redéployer (les variables `NEXT_PUBLIC_` sont figées au build).
8. **Vérifier** : page Connecteurs → « Connecter un compte Google » →
   onglet Connaissances d'un corpus → « Importer depuis Google Drive ».

**RGPD** : Google devient un sous-traitant pour les organisations qui
connectent un compte. Ajouter le connecteur au registre et à la politique de
confidentialité avant de l'ouvrir à des clients (docs/rgpd-conformite.md).

---

## 9. Microsoft — connecteur Microsoft 365 (OneDrive, agenda Outlook)

Compte gratuit : un compte Microsoft personnel suffit pour créer
l'application ; les comptes professionnels (Microsoft 365) peuvent ensuite
s'y connecter.

1. https://entra.microsoft.com (ou portail Azure) → « Inscriptions
   d'applications » → « Nouvelle inscription ».
2. Nom : `Corpus.ai`. Types de comptes : **comptes dans un annuaire
   organisationnel et comptes Microsoft personnels**.
3. URI de redirection, plateforme **Web** :
   `https://<adresse de l'app>/api/connectors/microsoft/callback`.
4. « Certificats et secrets » → nouveau secret client : copier sa
   **valeur** (affichée une seule fois) → `MICROSOFT_CLIENT_SECRET`.
   L'« ID d'application (client) » → `MICROSOFT_CLIENT_ID`.
5. « Autorisations d'API » → Microsoft Graph → autorisations déléguées :
   `offline_access`, `User.Read`, `Files.Read`, `Files.ReadWrite`,
   `Calendars.Read`, `Calendars.ReadWrite`. Les versions « ReadWrite »
   servent à enregistrer les documents générés dans OneDrive et à créer des
   rendez-vous Outlook ; elles ne sont demandées que si l'administrateur
   coche ces droits page Connecteurs.
   Aucune n'exige le consentement d'un administrateur pour un compte
   personnel ; dans une entreprise, l'administrateur Microsoft 365 du
   client peut devoir approuver l'application une fois.
6. Facultatif mais recommandé avant d'ouvrir à des clients : « Image de
   marque et propriétés » → vérification de l'éditeur (évite l'avertissement
   « éditeur non vérifié » ; demande un compte Microsoft Partner gratuit).

---

## 10. Notion — connecteur Notion

1. https://www.notion.so/profile/integrations → « Nouvelle intégration ».
2. Type : **Publique** (pour que vos clients connectent leur propre
   espace). Renseigner nom, site web, liens vers la politique de
   confidentialité et les CGU (`/legal/confidentialite`, `/legal/cgu`).
3. URI de redirection : `https://<adresse de l'app>/api/connectors/notion/callback`.
4. Capacités : **Lire le contenu** et **Insérer du contenu** (création de
   pages à partir des documents générés). Pas de mise à jour ni de
   commentaires ; « informations utilisateur » sans email suffit. Notion ne
   permet pas de choisir ces capacités compte par compte : le droit
   « Créer des pages Notion » coché ou non page Connecteurs est appliqué
   par l'application elle-même.
5. Copier l'**ID client OAuth** → `NOTION_CLIENT_ID` et le **secret client
   OAuth** → `NOTION_CLIENT_SECRET`.

À la connexion, l'utilisateur choisit lui-même les pages partagées avec
l'application : seules celles-ci apparaissent à l'import.

---

## 11. Dropbox — connecteur Dropbox

1. https://www.dropbox.com/developers/apps → « Create app ».
2. API : **Scoped access**. Accès : **Full Dropbox** (pour parcourir les
   fichiers existants de l'utilisateur ; « App folder » ne verrait qu'un
   dossier dédié). Nom : `Corpus.ai` (unique sur Dropbox).
3. Onglet « Permissions » : cocher `account_info.read`,
   `files.metadata.read`, `files.content.read` et
   `files.content.write` (enregistrement des documents générés dans un
   dossier « Corpus.ai »), puis « Submit ». L'écriture n'est demandée à
   l'utilisateur que si l'administrateur coche ce droit page Connecteurs.
4. Onglet « Settings » : « Redirect URIs » →
   `https://<adresse de l'app>/api/connectors/dropbox/callback`. Copier
   **App key** → `DROPBOX_APP_KEY` et **App secret** → `DROPBOX_APP_SECRET`.
5. L'application démarre en mode « Development », limité à 500
   utilisateurs : largement suffisant pour le pilote. Au-delà, « Apply for
   production » (examen gratuit par Dropbox).

**Pour tous les connecteurs** : après avoir ajouté les variables sur
Vercel, redéployer. Chaque fournisseur devient un sous-traitant pour les
organisations qui le connectent : à ajouter au registre RGPD et à la
politique de confidentialité avant d'ouvrir à des clients.

## 12. Google : connexion avec un compte Google (bouton « Continuer avec Google »)

Distinct du connecteur Google Drive du §8 : ici Google sert seulement à se
connecter. Utiliser un **projet Google Cloud séparé** de celui du §8 : ce
projet-là demande des droits sensibles (`calendar.events`) qui bloquent la
publication tant que Google ne l'a pas vérifié, et en mode Test seuls les
utilisateurs de test listés peuvent se connecter. Un projet qui ne demande
que `openid`, `email` et `profile` se publie sans vérification.

1. Google Cloud → nouveau projet → « Écran de consentement OAuth » :
   externe, nom `Corpus.ai`, champs `openid`, `email`, `profile`
   uniquement, puis « Publier l'application ».
2. « Identifiants » → « Créer des identifiants » → « ID client OAuth »,
   type « Application Web » :
   - Origines JavaScript autorisées : `https://<adresse de l'app>` (et
     `http://localhost:3000` pour le développement) ;
   - URI de redirection autorisés :
     `https://<ref du projet>.supabase.co/auth/v1/callback` (c'est Supabase
     qui reçoit le retour de Google, pas l'app).
3. Supabase → Authentication → Providers → Google : activer, coller l'ID
   client et le code secret (ils restent dans Supabase, aucune variable à
   ajouter sur Vercel).
4. Supabase → Authentication → URL Configuration : « Site URL » =
   `https://<adresse de l'app>`, et `https://<adresse de l'app>/auth/callback`
   dans « Redirect URLs » (plus la version localhost si besoin).

Un compte Google dont l'email vérifié existe déjà est rattaché au compte
existant ; sinon un nouveau compte est créé et arrive sur la création
d'organisation. Tant que le fournisseur n'est pas activé dans Supabase, le
bouton affiche simplement une erreur.

## 13. Surveillance (roadmap V2 P6.16)

Sans surveillance, une panne du VPS (Elasticsearch, OCR, travailleur) passe
inaperçue : les widgets des clients répondent à vide. L'app expose une route
publique, `https://<adresse de l'app>/api/health`, qui vérifie en quelques
secondes Supabase, Elasticsearch, le service OCR, le travailleur d'import et
la sauvegarde quotidienne (§14, depuis le 2026-12-23) :
- **200** et `{"ok":true,"checks":{"supabase":"ok","elasticsearch":"ok","ocr":"ok","worker":"ok","backup":"ok"}}`
  quand tout répond ;
- **503** et `"ok":false` dès qu'un service vaut `"ko"`.

La réponse ne contient rien d'autre (ni adresse, ni message d'erreur). Le
détail de chaque échec part dans les journaux (`health.check_failed`, avec
la vérification, la raison et le code d'erreur), visibles dans Vercel →
projet → Logs. Au plus 30 appels par minute et par adresse IP.

**Prérequis** : migration `0072_service_heartbeats.sql` appliquée (§2), puis
travailleur reconstruit (étape 1c) pour qu'il écrive son battement de cœur.
Avant ça, la route ne signale pas le travailleur en panne, sauf si une tâche
d'import reste bloquée en file plus de 15 minutes.

La page publique `/etat` montre le même résultat aux clients, sans la
sauvegarde.

### Créer le moniteur externe (gratuit, une seule fois)

Vercel ne lance un cron qu'une fois par jour : c'est un service externe qui
appelle la route toutes les 5 minutes et envoie l'email d'alerte. Au choix,
**UptimeRobot** ou **Better Stack**, tous deux avec une offre gratuite
suffisante pour un moniteur toutes les 5 minutes (relire leurs conditions à
la création : usage commercial, nombre de moniteurs). Les libellés
ci-dessous peuvent avoir changé depuis le 2026-12-23.

Avec UptimeRobot :
1. Créer un compte sur uptimerobot.com avec l'adresse qui doit recevoir les
   alertes, puis confirmer cette adresse (lien reçu par email) : c'est le
   « contact d'alerte » par défaut.
2. « New monitor » → type **HTTP(s)**.
3. « Friendly name » : `Corpus.ai production` ; « URL » :
   `https://<adresse de l'app>/api/health`.
4. « Monitoring interval » : **5 minutes**.
5. Laisser la méthode `GET` et la vérification par défaut : UptimeRobot
   déclare le moniteur en panne quand la réponse n'est pas un code 2xx ou 3xx,
   donc sur le 503 de la route. Pas de mot-clé ni d'en-tête à ajouter (la
   route est publique).
6. « Alert contacts to notify » : cocher l'adresse email du point 1.
7. « Create monitor ». Le premier contrôle part tout de suite : il doit être
   vert (« Up »). S'il est rouge, ouvrir `/api/health` dans le navigateur
   pour voir quel service vaut `"ko"`.

Avec Better Stack (Uptime) : « Create monitor » → « Alert us when » : **URL
becomes unavailable** (le 503 de la route compte comme indisponible) ; URL
`https://<adresse de l'app>/api/health` ; « Check frequency » : 5 minutes ;
« On-call escalation » : notifier par email l'adresse du compte.

### Lire une alerte

L'email du moniteur dit seulement que la route ne répond plus 200. Ouvrir
`https://<adresse de l'app>/api/health` pour voir quel service vaut `"ko"`,
puis :

| Service `"ko"` | Quoi vérifier en premier |
|---|---|
| `elasticsearch` | Sur le VPS : `docker ps` (le conteneur `rag-saas-es-prod` doit être « healthy ») et `docker ps --filter name=rag-saas-caddy` (Caddy fait le TLS). Puis `docker logs --tail 50 rag-saas-es-prod`. Relancer avec `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d` (**jamais sans `--env-file .env.prod`**, voir l'incident de l'étape 1c) |
| `ocr` | `docker ps --filter name=rag-saas-ocr-prod`, puis `docker logs --tail 50 rag-saas-ocr-prod`. Caddy répond 502 quand le conteneur OCR est arrêté : la route compte ce 502 comme une panne |
| `worker` | `docker ps --filter name=rag-saas-import-worker`, puis le journal du jour : `tail -n 50 logs/$(date +%F).log` dans le dossier du projet sur le VPS (`import_worker.started`, `heartbeat.write_failed`, `import_worker.claim_failed`). Si le conteneur est arrêté ou « Created » : même commande `up -d` que ci-dessus. Le travailleur est « ko » si son dernier battement a plus de 5 minutes, ou si une tâche attend en file depuis plus de 15 minutes sans tâche en cours vivante |
| `supabase` | Page d'état de Supabase (status.supabase.com) et tableau de bord du projet (projet en pause, quota). Rien à faire sur le VPS |
| `backup` | La dernière sauvegarde réussie a plus de 26 heures (§14). Sur le VPS : `docker ps --filter name=rag-saas-backup`, puis `grep backup. logs/$(date +%F).log` (et la veille) pour lire `backup.step_failed` (étape et raison). Relancer à la main : `docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup once`. Le contrôle repasse « ok » dès qu'un passage complet réussit |
| tous en même temps | Le VPS lui-même (redémarrage, disque plein : `df -h`) ou le réseau ; si `supabase` est aussi « ko », regarder d'abord Vercel |

Un service tombé puis revenu seul (redémarrage Docker, `restart:
unless-stopped`) se voit dans le moniteur comme une courte panne suivie d'un
email « Up » : vérifier quand même le journal pour en connaître la cause.

### Filet quotidien

En plus du moniteur, le cron `/api/cron/purge-conversations` (3 h UTC) refait
les mêmes vérifications en premier et, si un service est en panne, envoie un
email à `PRODUCT_OWNER_EMAIL` (variable déjà décrite au §5, à poser sur
Vercel avec ton adresse) avec la liste des services en panne. Sans cette
variable, le filet ne fait que journaliser (`health.daily_check_failed`). Il
ne remplace pas le moniteur : une panne à 4 h n'est vue par lui que le
lendemain.

---

## 14. Sauvegardes et restauration (roadmap V2 P6.17)

**Pourquoi** : Supabase au palier gratuit ne fait **aucune** sauvegarde (les
sauvegardes quotidiennes sont réservées aux paliers payants, et même alors
elles ne couvrent pas les fichiers de Storage). L'index Elasticsearch du VPS
n'en avait aucune non plus : le perdre obligerait à réindexer tous les
clients (des heures et un coût d'embeddings). Le service `backup` de
`docker-compose.prod.yml` (image `Dockerfile.backup`, script
`scripts/backup.mts`) fait chaque jour, à `BACKUP_HOUR_UTC` (2 h UTC par
défaut, 3 h à Paris l'hiver) :

1. **Elasticsearch** : un instantané natif de tous les index (hors index
   système), dans le dépôt `corpus-backups` (type `fs`), dossier
   `backups/elasticsearch` du projet sur le VPS. Les instantanés sont
   incrémentaux : seuls les segments nouveaux depuis le précédent sont écrits.
2. **Base Supabase** : `pg_dump` au format custom (compressé), dans
   `backups/postgres/<date>/` : `public.dump` (tout le schéma de
   l'application, données, fonctions, règles RLS et droits) et `auth.dump`
   (les comptes : données du schéma `auth`, sans son schéma qui appartient à
   Supabase).
3. **Fichiers Storage** : copie de tous les compartiments (`documents`,
   `conversation-files`, `chatbot-logos` et tout nouveau compartiment) dans
   `backups/storage/files/<compartiment>/...`, en ne téléchargeant que les
   fichiers nouveaux ou modifiés (taille ou date). Un fichier supprimé dans
   Supabase reste 30 jours dans la copie, puis il est effacé.
4. **Copie hors du VPS** (si les variables `BACKUP_S3_*` sont remplies) :
   tout le dossier `backups/` est recopié par `rclone` vers un stockage
   compatible S3. **Sans elle, une perte du VPS emporte aussi les
   sauvegardes** : le journal le rappelle à chaque passage
   (`backup.offsite_disabled`) et `verify` l'affiche.

Rétention : 7 quotidiennes et 4 hebdomadaires (la plus récente de chacun des
7 derniers jours ayant une sauvegarde, et de chacune des 4 dernières
semaines), soit au plus 11 copies de la base et 11 instantanés, environ
4 semaines d'historique. Côté stockage S3, un fichier supprimé ou remplacé par
la synchronisation est déplacé dans `deleted/<date>/` et gardé 14 jours :
c'est le garde-fou si le dossier local était un jour vidé (nouveau disque)
avant la synchronisation suivante.

Surveillance : chaque passage réussi écrit un battement `backup` dans
`service_heartbeats` ; `/api/health` vaut `"backup":"ko"` (donc 503 et email
du moniteur) si la dernière réussite a plus de **26 heures**, et `"ok"` tant
qu'aucune sauvegarde n'a jamais réussi (pas de fausse alerte avant la mise en
service). Après un échec, le service refait un essai 2 heures plus tard, puis
attend l'heure prévue du lendemain. Au démarrage, si la dernière réussite a
plus de 25 heures (ou n'existe pas), il lance un passage 2 minutes après.
Journaux : `logs/<date>.log` du projet (`backup.started`, `backup.step_done`
avec tailles, durées et nombres d'objets, `backup.step_failed` avec la raison,
`backup.finished`), jamais de chaîne de connexion, de clé ni de contenu.

### Variables à ajouter dans `.env.prod` (noms seulement)

| Variable | Rôle |
|---|---|
| `SUPABASE_DB_URL` | **Obligatoire.** Chaîne de connexion Postgres du projet, en mode **Session pooler** : tableau de bord Supabase → bouton **Connect** (en haut du projet) → onglet « Connection string » → **Session pooler** (port 5432, hôte `aws-0-<région>.pooler.supabase.com`, utilisateur `postgres.<référence du projet>`), en remplaçant `[YOUR-PASSWORD]` par le mot de passe de la base (Project Settings → Database → « Reset database password » si tu ne l'as plus ; le changer ne casse rien dans l'app, qui passe par les clés d'API). Pourquoi pas la « Direct connection » : au palier gratuit elle n'est joignable qu'en IPv6, que les conteneurs Docker n'ont pas par défaut. Pas le « Transaction pooler » (port 6543) : `pg_dump` ne fonctionne pas à travers lui. Si le mot de passe contient `@`, `#`, `/`, `:` ou `%`, les écrire encodés (`%40`, `%23`, `%2F`, `%3A`, `%25`) ou choisir un mot de passe sans ces caractères |
| `BACKUP_S3_ENDPOINT` | Adresse S3 du stockage hors du VPS (ex. OVH Object Storage : `https://s3.<région>.io.cloud.ovh.net` ; Scaleway : `https://s3.fr-par.scw.cloud`) |
| `BACKUP_S3_REGION` | Région du stockage (ex. `gra`, `fr-par`) ; facultative selon le fournisseur |
| `BACKUP_S3_BUCKET` | Nom du compartiment, **à créer d'abord** dans la console du fournisseur (privé, région UE, de préférence en France) |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | Clé d'accès S3 limitée à ce compartiment (lecture, écriture, suppression ; pas besoin du droit de créer des compartiments) |
| `BACKUP_S3_PREFIX` | Facultatif : dossier dans le compartiment (défaut `corpus-ai`) |
| `BACKUP_ENCRYPTION_PASSWORD` | **Recommandé** : chiffre la copie hors du VPS (rclone crypt : contenu et noms de fichiers) avant l'envoi. Longue phrase de passe, **à garder aussi hors du VPS** (gestionnaire de mots de passe) : sans elle la copie distante est illisible, y compris pour toi. Ne jamais la changer après le premier envoi (les anciens fichiers resteraient chiffrés avec l'ancienne) |
| `BACKUP_HOUR_UTC` | Facultatif : heure du passage quotidien en UTC (défaut `2`) |
| `BACKUP_HOST_DIR` | Facultatif : dossier des sauvegardes sur le VPS (défaut `./backups` dans le dossier du projet) ; par exemple un disque supplémentaire monté sur `/mnt/backups`. Le changer **avant** la première mise en service, car Elasticsearch y lit aussi son dépôt |

Les quatre `BACKUP_S3_*` obligatoires (endpoint, bucket, les deux clés) vont
ensemble : en remplir une partie seulement fait échouer le passage
(`offsite_config_incomplete`), pour ne pas croire à une copie qui n'existe pas.
Garder aussi une copie de `.env.prod` complet hors du VPS (gestionnaire de
mots de passe) : il n'est pas dans les sauvegardes, et
`CONVERSATION_ENCRYPTION_KEY` (Vercel) est indispensable pour relire les
messages et prospects d'une base restaurée (ils sont chiffrés).

### Mise en service (une seule fois)

**Le plus simple** : `cd ~/rag-sass/rag-sass && git pull && bash scripts/setup-backup.sh`.
Le script demande la chaîne « Session pooler » et le mot de passe de la base,
puis le stockage S3 (Entrée pour le remettre à plus tard), complète `.env.prod`
sans toucher au reste, et enchaîne les cinq étapes ci-dessous. Il se relance
sans risque ; `--ressaisir` redemande les valeurs. Le mot de passe y est saisi
tel quel, le script encode les caractères spéciaux. À la main, sinon :

```bash
cd ~/rag-sass/rag-sass && git pull
# 1. Elasticsearch prend la nouvelle configuration (path.repo et le dossier des instantanés) :
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d elasticsearch
# 2. Construire l'image de sauvegarde :
docker compose -f docker-compose.prod.yml --env-file .env.prod build backup
# 3. Premier passage, à la main, pour voir tout de suite si la configuration est bonne :
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup once
# 4. Ce qui a été sauvegardé :
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup verify
# 5. Lancer le service quotidien :
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d backup
```

- Étape 1 : **Elasticsearch redémarre** (30 secondes à une minute) parce que
  sa configuration change ; **aucune donnée n'est perdue** (l'index est dans
  le volume `esdata_prod`, qui n'est pas touché). Pendant ce temps, les
  recherches des widgets échouent et `/api/health` peut passer « ko » le
  temps d'un contrôle : le faire à une heure calme, sans import en cours. Le
  travailleur et Caddy, qui attendent Elasticsearch, reprennent seuls.
- Étape 3 : `once` lance les quatre étapes et affiche « Sauvegarde réussie. »
  ou « Sauvegarde en échec » ; le détail est dans
  `tail -n 30 logs/$(date +%F).log` (`backup.step_failed` avec une raison :
  `db_url_missing`, `pg_dump_failed` avec la dernière ligne de `pg_dump`
  expurgée, `es_repository_chown_failed`, `offsite_sync_failed`...). Le
  premier passage télécharge tous les fichiers de Storage : il est plus long
  que les suivants.
- `pg_dump_failed` avec « server version mismatch » : le Postgres du projet
  est plus récent que le client de l'image (17 par défaut). Voir la version
  dans Supabase → Project Settings → Infrastructure, puis reconstruire avec
  `docker compose -f docker-compose.prod.yml --env-file .env.prod build --build-arg PG_CLIENT=postgresql18-client backup`
  (par exemple).
- Étape 5 : `docker ps --filter name=rag-saas-backup` doit montrer le
  conteneur « Up » ; le journal du jour contient `backup.loop_started` avec
  l'heure du prochain passage.

Après une mise à jour du code qui touche `lib/` ou `scripts/backup.mts` :
`docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build backup`
(toujours avec `--env-file .env.prod`, voir l'incident de l'étape 1c).

### Espace disque à prévoir

- Instantanés Elasticsearch : environ la taille de l'index, plus les
  changements de la période gardée (fusions de segments comprises) : compter
  **1,5 à 2 fois la taille de l'index**. Taille actuelle :
  `docker exec rag-saas-es-prod sh -c 'curl -s -u "elastic:$ELASTIC_PASSWORD" "http://localhost:9200/_cat/indices?v&h=index,docs.count,store.size"'`
  (les guillemets simples font lire le mot de passe dans le conteneur, il
  n'est jamais tapé).
- Base : au plus 11 copies compressées (souvent 3 à 5 fois plus petites que
  la base ; taille de la base dans Supabase → Database → Usage, 500 Mo au
  plus au palier gratuit).
- Fichiers : une fois le volume de Storage (1 Go au plus au palier gratuit),
  plus les fichiers supprimés gardés 30 jours.
- Suivi : `du -sh backups/*` dans le dossier du projet, et `df -h` (la ligne
  « tous en même temps » du tableau des alertes rappelle qu'un disque plein
  arrête aussi Elasticsearch). Le même volume est occupé chez le fournisseur
  S3, plus 14 jours de fichiers remplacés.

### Lister les sauvegardes (lecture seule)

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup verify
```

Affiche la dernière réussite, chaque instantané Elasticsearch (nom, état,
âge), chaque copie de la base (date, tailles de `public.dump` et
`auth.dump`), l'état de la copie des fichiers (nombre, fichiers supprimés
gardés, taille) et l'état de la copie hors du VPS. Ne crée, ne déplace et ne
supprime rien.

### Restaurer Elasticsearch

Un instantané se restaure d'abord **en copie**, à côté des vrais index, sous
le préfixe `restored-` et sans alias (l'application ne le voit pas) :

```bash
# Nom de l'instantané : colonne de gauche de verify (ex. auto-2026-12-23t021500z)
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup restore-es auto-2026-12-23t021500z
# → restored-documents_chunks-000001 : 123456 segments
# Comparer avec l'index en service :
docker exec rag-saas-es-prod sh -c 'curl -s -u "elastic:$ELASTIC_PASSWORD" "http://localhost:9200/_cat/indices?v&h=index,docs.count,store.size"'
# Supprimer la copie d'essai :
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup restore-es-cleanup
```

Pour **remplacer** l'index en service (index perdu ou abîmé) : même commande
avec `--replace`. Le script ferme les index du même nom, restaure
l'instantané (alias `documents_chunks` compris) et les rouvre ; il affiche le
nombre de segments de chaque index restauré.

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup restore-es auto-2026-12-23t021500z --replace
```

Ensuite : ouvrir `/api/health` (`"elasticsearch":"ok"`) et poser une question
à un corpus connu. Les documents ajoutés ou modifiés **après** l'heure de
l'instantané sont dans la base mais pas dans l'index restauré : les retrouver
dans Supabase (SQL Editor : `select id, chatbot_id, filename, indexed_at from
documents where indexed_at > '<heure de l'instantané>'`) et les renvoyer, ou,
pour les documents Markdown et de catalogue, les réindexer par l'outil MCP
`reindex_documents`. Si la restauration échoue après la fermeture, les index
restent fermés : les rouvrir avec
`docker exec rag-saas-es-prod sh -c 'curl -s -X POST -u "elastic:$ELASTIC_PASSWORD" "http://localhost:9200/documents_chunks-*/_open"'`.

### Restaurer la base Supabase

Les copies sont des fichiers `pg_dump` au format custom : `pg_restore` (dans
l'image de sauvegarde) les relit en entier ou table par table. La chaîne de
connexion de la base **cible** se saisit sans écho, pour qu'elle n'aille ni à
l'écran ni dans l'historique du shell :

```bash
read -rs RESTORE_DB_URL && export RESTORE_DB_URL
# coller la chaîne « Session pooler » du projet cible, puis Entrée
```

**Voir ce que contient une copie** (aucune connexion) :

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --entrypoint sh backup -c 'pg_restore --list /backups/postgres/2026-12-23T021500Z/public.dump | grep "TABLE DATA"'
```

**Dans un nouveau projet Supabase** (projet perdu, ou essai de restauration) :

1. Créer le projet dans la même région (Paris, `eu-west-3`), noter le mot de
   passe de la base, récupérer sa chaîne « Session pooler » (voir
   `SUPABASE_DB_URL` ci-dessus) et la saisir avec `read -rs` comme ci-dessus.
2. Les comptes d'abord (les tables de l'application y font référence) :
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm -e RESTORE_DB_URL --entrypoint sh backup -c 'PGOPTIONS="-c session_replication_role=replica" pg_restore --dbname "$RESTORE_DB_URL" --data-only --no-owner /backups/postgres/2026-12-23T021500Z/auth.dump'
   ```
3. Puis l'application (schéma, données, fonctions, règles RLS, droits) :
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm -e RESTORE_DB_URL --entrypoint sh backup -c 'PGOPTIONS="-c session_replication_role=replica" pg_restore --dbname "$RESTORE_DB_URL" --no-owner /backups/postgres/2026-12-23T021500Z/public.dump'
   ```
   `session_replication_role=replica` coupe les déclencheurs pendant la
   copie (aucun effet de bord, ordre des tables indifférent). `pg_restore`
   termine par « errors ignored on restore: N » : des erreurs `already
   exists` (schéma `public`, extensions déjà présentes dans tout projet) sont
   attendues ; toute autre erreur est à lire.
4. Dans le SQL Editor du nouveau projet, rejouer les migrations qui touchent
   au Storage (compartiments et règles d'accès aux fichiers, qui ne sont pas
   dans le schéma `public`) : `0002_storage.sql`,
   `0017_visitor_file_uploads.sql`, `0028_widget_appearance.sql`,
   `0061_access_hardening.sql` (toutes rejouables, voir §2).
5. Remettre les fichiers (voir ci-dessous) avec l'adresse et la clé du
   nouveau projet.
6. Refaire les réglages qui ne sont pas dans la base : Authentication
   (fournisseurs, « Confirm email », URL du site et de redirection, modèles
   d'email : §3), SMTP (§3), connexion Google (§12).
7. Basculer : sur Vercel, `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` du nouveau
   projet (garder **le même** `CONVERSATION_ENCRYPTION_KEY`), redéployer ;
   dans `.env.prod`, les mêmes plus `SUPABASE_DB_URL`, puis
   `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d worker backup`.
   L'index Elasticsearch reste valable : les identifiants des organisations,
   corpus et documents sont ceux de la copie.

**Dans le projet en service** (lignes effacées par erreur) : ne pas restaurer
toute la copie par-dessus (conflits sur chaque ligne existante). Restaurer
plutôt la copie dans un projet d'essai (procédure ci-dessus, étapes 1 à 3),
y retrouver les lignes perdues, puis les recopier dans le projet en service
(SQL Editor). Pour une table entière à remettre, `pg_restore --data-only
--table=<nom de la table>` vers le projet en service, après l'avoir vidée.

### Remettre les fichiers Storage

```bash
# Même projet (fichiers effacés) : envoie seulement ce qui manque, ne supprime rien
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup restore-storage
# Nouveau projet : adresse et clé du projet cible, la clé saisie sans écho
read -rs NEW_SERVICE_ROLE_KEY && export NEW_SERVICE_ROLE_KEY
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm -e NEXT_PUBLIC_SUPABASE_URL=https://<référence>.supabase.co -e SUPABASE_SERVICE_ROLE_KEY="$NEW_SERVICE_ROLE_KEY" backup restore-storage
```

Le mode crée les compartiments manquants avec leurs réglages (public ou non,
taille maximale, types de fichiers), puis envoie chaque fichier de la copie
absent du projet ou de taille différente (`--overwrite` : tous ;
`--bucket=documents` : un seul compartiment). Les fichiers marqués supprimés
(gardés 30 jours) ne sont pas renvoyés. Il affiche le nombre de fichiers
envoyés, déjà présents et en échec.

### Déménager le VPS (P0.5, VPS en France)

Les sauvegardes servent aussi au déménagement : rien à réindexer, rien à
retélécharger depuis Supabase.

1. Sur l'ancien VPS : `run --rm backup once` puis `verify` (copie hors du VPS
   « réussi »). Prévenir les clients d'une courte coupure de la recherche si
   besoin.
2. Nouveau VPS : Docker, dépôt cloné au même chemin, **`.env.prod` recopié**
   depuis le gestionnaire de mots de passe (mêmes valeurs, y compris
   `BACKUP_ENCRYPTION_PASSWORD`), DNS de `ES_DOMAIN` repointé vers la nouvelle
   adresse IP (§1).
3. Récupérer les sauvegardes **avant** de démarrer le service `backup` :
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod up -d elasticsearch
   docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup offsite-fetch
   docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup verify
   ```
   (Sans copie hors du VPS : recopier le dossier `backups/` de l'ancien VPS
   avec `rsync -a ubuntu@<ancienne IP>:~/rag-sass/rag-sass/backups/ backups/`.)
4. Restaurer l'index : `run --rm backup restore-es <dernier instantané> --replace`
   (le nouvel Elasticsearch est vide : rien n'est fermé, tout est créé).
5. Démarrer le reste :
   `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`
   (Caddy obtient son certificat dès que le DNS pointe sur le nouveau VPS).
6. Vérifier `/api/health` (tout à « ok ») et une question sur un corpus connu.
   Les documents ajoutés entre l'instantané et la bascule : voir « Restaurer
   Elasticsearch ». Mettre à jour Vercel seulement si l'adresse
   (`ELASTICSEARCH_URL`, `OCR_SERVICE_URL`) change.
7. Éteindre l'ancien VPS quelques jours plus tard, après une sauvegarde
   réussie du nouveau (`verify`).
