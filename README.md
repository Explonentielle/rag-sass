# Corpus.ai : plateforme de chatbots RAG multi-tenant

Chaque organisation crée des chatbots, y indexe ses documents (ou des pages web), puis les déploie sur son site (widget ou iframe) ou les garde en interne. Les réponses s'appuient uniquement sur les documents de l'organisation et citent leurs sources.

## Fonctionnalités

- **Chatbots** : templates de prompt, mode « prompt seul » (sans documents), chatbot public (widget) ou privé/interne, couleur et domaines autorisés pour l'embed.
- **Ingestion** : PDF (texte ou scanné via OCR), DOCX, TXT, MD, CSV, XLSX, images (PNG/JPG/WEBP), audio (transcrit), pages web et site entier, catalogues produits (CSV, JSON, Excel, flux XML Google Merchant). Indexation en arrière-plan, plusieurs fichiers en parallèle, indexation assistée par IA sur les plans supérieurs.
- **Recherche** : hybride (BM25 + vecteurs, fusion RRF), reformulation de la question, reranking, analyseur français.
- **Chat** : streaming SSE, historique chiffré, conversations consultables dans le dashboard, étapes de chargement personnalisables ou réelles, envoi de fichiers par le visiteur (réglable par chatbot).
- **Outils agentiques** : email au propriétaire sur demande du visiteur (avec confirmation), qualification de leads.
- **Serveur MCP** : les corpus ouverts aux outils IA du client (Claude Code, Claude Desktop, Cursor, n8n) en lecture, et selon les droits de la clé en ajout, modification, suppression de documents (tout corpus sauf une Analyse de documents) et configuration ; clé d'API par organisation, journal des écritures (`docs/mcp.md`).
- **Modules** : analyse de documents (contrats, factures, devis : l'ancien analyseur de contrats y est fusionné, migration 0033), transcription de réunions (« Second cerveau »).
- **Compte** : multi-organisations, équipe (rôles, invitations), onboarding guidé, suppression d'organisation.
- **Facturation** : Stripe (plans Gratuit / Solo / Pro / PME / Métier, portail client, dépassement au choix : blocage ou débit automatique).
- **Conformité** : rétention de 90 jours avec purge automatique (cron Vercel), chiffrement des messages, pages légales (brouillon).

## Stack

| Couche | Technologie |
|---|---|
| App | Next.js 16 (App Router, Turbopack), React 19, TypeScript strict, Tailwind |
| Données | Supabase : Postgres (RLS), Auth, Storage |
| Recherche | Elasticsearch 8 (auto-hébergé sur VPS en prod) |
| IA | OpenAI (embeddings + chat, `gpt-5.6-luna` par défaut) |
| OCR | Service Tesseract maison (`ocr-service/`), sur le même VPS |
| Paiement / email | Stripe / Resend |
| Hébergement | Vercel (app + crons) + VPS OVH (Elasticsearch, OCR, travailleur d'import, Caddy) |

OpenAI est le seul fournisseur de modèles : `lib/ai/anthropic.ts` et la dépendance Anthropic ont été retirés.

## Démarrage en local

Prérequis : Node 24 (le SDK OpenAI 7 exige Node 22 ou plus ; `engines` impose 24.x), Docker, un projet Supabase, une clé API OpenAI.

```bash
# 1. Dépendances
npm install

# 2. Elasticsearch local (port 9201, sans authentification, dev uniquement)
docker compose up -d

# 3. Variables d'environnement
cp .env.example .env.local
# Renseigner au minimum : NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY, CONVERSATION_ENCRYPTION_KEY.
# ELASTICSEARCH_URL par défaut (http://localhost:9201) convient en local.

# 4. Lancer
npm run dev
```

**Base de données** : dans le *SQL Editor* de Supabase, exécuter **toutes** les migrations de `supabase/migrations/` dans l'ordre (`0001` à `0068`, pas de `0058`, voir `docs/deployment.md` §2). Pour un pilote, désactiver « Confirm email » dans Authentication > Providers > Email évite la friction des tests.

Ouvrir [http://localhost:3000](http://localhost:3000), créer un compte (`/signup`, cela crée aussi l'organisation), créer un chatbot, uploader un document puis poser une question.

### Variables d'environnement

Voir `.env.example`, qui est la référence. Obligatoires pour le cœur du produit : Supabase, Elasticsearch, OpenAI, `CONVERSATION_ENCRYPTION_KEY`. Optionnelles selon les fonctions : `OCR_SERVICE_*` (PDF scannés et images), `STRIPE_*` (abonnements), `RESEND_*` (emails), `CRON_SECRET` (protège les endpoints de cron).

### Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` / `build` / `start` | Serveur de dev, build et lancement de prod |
| `npm run typecheck` | Vérification des types (pas de lint : `next lint` a disparu avec Next 16, et ESLint n'est pas installé) |
| `npm test` / `test:watch` | Tests unitaires (Vitest) |
| `npm run smoke-test` | Vérifie extraction, embeddings, indexation et isolation multi-tenant sans passer par Supabase |
| `npm run rag-eval` | Évaluation de la qualité des réponses (charge les variables d'environnement, appelle OpenAI) |
| `npm run injection-eval` / `redteam` | Tentatives de détournement avec promptfoo (`eval/injection/`, `eval/redteam/`), mêmes variables d'environnement |

## Structure

```
app/
  (auth)/                 login, signup
  dashboard/              chatbots, documents, bibliotheque, connecteurs, tasks, paperasse, second-cerveau, templates, docs, plan, settings
  embed/[chatbotId]/      page chargée dans l'iframe du widget
  api/                    chat, public-chat, chatbots, documents, imports, mcp, connectors, tasks, transcribe, billing, cron, webhooks, organizations...
  legal/[slug]/           mentions légales, CGU, confidentialité
lib/                      logique métier (RAG, ingestion, plans, usage, Stripe, outils agentiques...)
components/               composants React (components/ui/ = primitives partagées)
supabase/migrations/      schéma SQL + RLS, à exécuter dans l'ordre
ocr-service/              service OCR Tesseract (déployé sur le VPS)
docker-compose.yml        Elasticsearch de dev
docker-compose.prod.yml   Elasticsearch sécurisé + OCR + travailleur d'import + Caddy (VPS)
docs/                     documentation (voir plus bas)
```

## Production

- **App** : Vercel, région Paris. Les 4 crons quotidiens de `vercel.json` gèrent la purge (conversations, corbeilles, journal MCP, fichiers d'import), le débit des dépassements, l'actualisation des pages web et fichiers de connecteurs, et les rappels de tâches.
- **Elasticsearch + OCR + travailleur d'import** : VPS avec `docker-compose.prod.yml`. Seul Caddy est exposé (HTTPS automatique), Elasticsearch et l'OCR restent sur le réseau Docker interne, avec authentification (mot de passe d'Elasticsearch, secret partagé de l'OCR).
- **Données** : Supabase.

Le pas-à-pas complet est dans `docs/deployment.md`.

## Sécurité multi-tenant

- Toutes les tables Postgres ont RLS activé, scopé par organisation. Les buckets Storage sont privés, avec des policies basées sur l'organisation.
- Elasticsearch n'a **pas** de RLS : chaque requête filtre explicitement sur `organization_id` et `chatbot_id` (`lib/rag/elasticsearch.ts`). Ne jamais contourner ce filtre dans une nouvelle route qui touche l'index.
- Les chatbots publics sont limités par `allowed_origins` (vérification d'origine + CSP `frame-ancestors`) et par un rate limiting.
- L'ingestion par URL est protégée contre le SSRF (adresses privées bloquées, redirections revalidées).

## Note sur la fusion RRF

L'API `retriever.rrf` native d'Elasticsearch exige une licence Platinum. `hybridSearch()` fait donc deux requêtes (BM25 sur `content`, kNN sur `embedding`) et fusionne côté application avec la même formule (`score = Σ 1 / (60 + rang)`), ce qui fonctionne sous licence Basic.

## Documentation

- `docs/architecture.md` : composants, flux d'ingestion et de chat, bases de données.
- `docs/deployment.md` : mise en production (VPS, migrations, Vercel).
- `docs/integration.md` : intégrer un chatbot sur un site tiers (widget, iframe).
- `docs/mcp.md` : brancher ses corpus sur ses outils IA (serveur MCP, clés d'API).
- `docs/onboarding-bot/` : base de connaissances du produit (offres, démarrage, widget, fonctionnalités, FAQ), lue par le bot d'accueil.
- `docs/rgpd-conformite.md` : sous-traitants, registre de traitement, mentions visiteur.
- `docs/roadmap-v2.md` : backlog, statuts des items et points à reprendre (en cours).
- `docs/roadmap-v2-journal.md` : détail daté de la roadmap V2 (décisions et leurs raisons, mesures, tests en prod, audits, passations).
- `docs/roadmap.md` : ancienne roadmap, figée (références « item N » des anciens commentaires).

## Méthode de travail

Les règles de collaboration (plan avant les gros changements, TypeScript strict, pas de dépendance sans validation) sont dans `CLAUDE.md`.
