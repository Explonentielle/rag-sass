# Roadmap V2 : repositionnement « catalogue et documents » (depuis le 2026-12-09)

Feuille de route du repositionnement. L'historique complet (items 1 à 108,
décisions, mesures, passations) reste dans `docs/roadmap.md` : le code y
renvoie par des « item N », ces numéros ne changent pas.

Ici, les items sont numérotés par phase (`P1.2`, `P3.1`…). Un nouveau
commentaire de code renvoie à `roadmap V2 P3.1`.

Le détail daté (constats, décisions, mesures, tests en prod, audits,
passations) est dans `docs/roadmap-v2-journal.md`, regroupé par phase.

Statuts : ✅ fait · 🚀 poussé, à vérifier en prod · 🛠️ en cours ·
📝 à faire · ❓ décision à prendre · ⏸️ reporté.

## Positionnement (décidé le 2026-12-09)

**Promesse** : l'assistant qui connaît votre catalogue et vos documents, et
qui répond à vos clients. Prix affichés, en ligne dans l'après-midi.

**Produit générique, deux démos** : le même produit sert tout commerce qui a
un catalogue et des documents techniques. Deux secteurs servent de vitrine :
le **voyage** (séjours, circuits) et les **matériaux du bâtiment** (négoce,
fiches techniques). Ce ne sont pas des cibles exclusives.

**Cible** : TPE et PME marchandes sans équipe technique, qui ont un
catalogue (fichier ou site) et des clients qui posent toujours les mêmes
questions.

**Ce qui nous distingue** :
- face aux **assistants généralistes** (ChatGPT, Claude, Copilot) : ils ne
  connaissent pas le catalogue du client et ne répondent pas aux visiteurs
  de son site ;
- face aux **solutions grands comptes** (sur devis, démo obligatoire, projet
  de plusieurs semaines) : prix publics, essai immédiat sur ses propres
  données ;
- **en profondeur** : import de catalogue avec réimport par différence,
  réponses sourcées, lecture fine des fiches techniques (P4), questions des
  clients transformées en information commerciale.

**Ce qu'on ne fait plus en premier plan** : l'assistant interne « second
cerveau » (terrain des généralistes), le devis et la facture pour artisans
(marché saturé, item 101), les grands comptes.

**Concurrent de référence** : Genial (wearegenial.com), assistant interne
multi-modèles pour les salariés (Pro 29 €, Team 149 € HT/mois) ; leur
recherche sur le site d'un client n'est vendue que sur démo et devis. Notre
créneau : leur recherche sur catalogue, en libre-service et à prix affiché,
pour les PME. Détail (pages lues le 2026-12-09) dans le journal, écarts
fonctionnels plus bas.

## Phase 0 : conformité et vente (bloquant avant tout prospect)

| # | Item | Statut |
|---|---|---|
| P0.1 | Mention « vous échangez avec une IA » dans le widget public | 🚀 2026-12-09 : « Vous échangez avec un assistant IA » en pied du widget, toujours affiché |
| P0.2 | Nom de domaine | 📝 |
| P0.3 | Domaine vérifié chez Resend | ✅ de façon provisoire le 2026-12-22 (domaine votreaccompagnateur.fr, `9196143`) ; à refaire sur le domaine du produit avec P0.2 |
| P0.4 | Stripe en mode live | 📝 |
| P0.5 | VPS (Elasticsearch, OCR, travailleur) déplacé du Canada vers la France | 📝 décidé le 2026-12-14, avant le lancement ; puis mettre à jour Confidentialité et `docs/onboarding-bot/07`, `09` ; l'« option hébergement en France » du palier Métier en dépend |
| P0.6 | Mot de passe oublié (lien sur la connexion, email, nouveau mot de passe) | ✅ 2026-12-22 (code) ; modèles d'email et URL à régler dans Supabase, `docs/deployment.md` |
| P0.7 | Protection contre les mots de passe compromis (Supabase Auth) | 📝 réglage à activer par le fondateur (Authentication > Providers > Email), relevé par l'audit du 2026-12-22, point 7 |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 0.

## Phase 1 : offre et prix

| # | Item | Statut |
|---|---|---|
| P1.1 | Niveau de prix des paliers | 🛠️ décidé le 2026-12-25 : Solo 19 €, Pro 79 €, PME 199 €, Métier dès 499 €, crédits supplémentaires 3 € les 100 ; **publié le 2026-12-25** à la demande du fondateur, avant Stripe ; prix remplacés dans Stripe (mode test) et vérifiés à l'écran le 2026-12-28. Reste le portail client, puis les mêmes prix en mode réel (P0.4). Test J89 |
| P1.2 | Plafonds en nombre de produits, pas de documents | ✅ 2026-12-09 : gratuit 50, Solo 2 000, Pro 10 000 documents (un produit = un document), PME et Métier sans limite ; Solo ramené à 200 le 2026-12-22 (P1.5) |
| P1.3 | Forfait « mise en route catalogue » | 🛠️ décidé le 2026-12-25 : 490 €, une seule fois, commandé par contact ; publié le 2026-12-25 ; passé à 390 € le 2026-12-28 pour ne plus être confondu avec le Métier dès 499 € ; encadré « En option » plus visible, commun à l'accueil et à la page Abonnement (`components/SetupOffer.tsx`), le 2026-12-28. Test J99 |
| P1.4 | Page tarifs : indexation standard incluse, indexation IA en option | ✅ publié le 2026-12-25 |
| P1.5 | Catalogue produits à partir du Pro ; Solo réduit au site, à la FAQ et aux documents (200 documents) | ✅ décidé le 2026-12-21, codé le 2026-12-22 (`638baa7`) |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 1.

## Phase 2 : démos

| # | Item | Statut |
|---|---|---|
| P2.1 | Démo voyage : corpus Site web public | ✅ 2026-12-15 : « Escales Lumière », agence inventée, 63 fiches (55 voyages, 8 options) et 5 guides (`demo/voyage`) ; vérifiée en prod (batterie I7, I8) |
| P2.2 | Démo matériaux : corpus Site web public | ✅ 2026-12-15 : « Comptoir Verdel », négoce inventé, 64 fiches, 3 guides de chantier et 5 fiches techniques (`demo/materiaux`) ; vérifiée en prod (batterie I7, I8) |
| P2.3 | Comportements « Conseiller voyage » et « Conseiller matériaux » | ✅ 2026-12-09 : comportements de départ du type Catalogue (`lib/ai/prompts.ts`), réglables ensuite avec `ask_corpus` |
| P2.4 | Démos accessibles depuis le site | ✅ 2026-12-15 : page `/demos` (les deux vrais widgets), liens depuis le haut de la page d'accueil, le menu et la section Métiers ; menu refait le 2026-12-21, rendu à revoir (batterie I10) |
| P2.5 | Démo « Décrivez votre métier » : à l'écrit ou à la voix, catalogue fictif, guide et réglages créés pour essayer tout de suite | ✅ ouverte au public le 2026-12-25 (migration 0081 appliquée). Première création réelle : 28 s, 20 fiches. Dictée non essayée. Test J91. Suite possible : garder sa démo en créant son compte, partir de l'adresse de son site |
| P2.6 | Page « Démos » : ne descend plus toute seule jusqu'aux chats | ✅ 2026-12-25 : le chat ne fait défiler que sa propre fenêtre, partout où il est affiché. Test J96 |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 2.

## Phase 3 : qualité du moteur de catalogue

| # | Item | Statut |
|---|---|---|
| P3.1 | Critères structurés et filtres (item 108) | ✅ version générique, migration 0052 appliquée, import JSON avec confirmation des champs validé le 2026-12-09 ; vérifié en prod (évaluation 31/31 du 2026-12-14, batterie E1 à E13) |
| P3.2 | Variété des résultats : plusieurs fiches par réponse | ✅ vérifié en prod (évaluation 31/31 du 2026-12-14) |
| P3.3 | Réimport : retirer les produits absents du fichier | ✅ 2026-12-10, migration 0055 appliquée, worker reconstruit le 2026-12-15 |
| P3.4 | Lignes sans nom comptées « ignorées », pas « en échec » | ✅ 2026-12-10 |
| P3.5 | Évaluation catalogue : 30 questions à réponse vérifiée (`eval/catalog/questions.json`) | ✅ 2026-12-10 : 27/30, puis 28/30, puis **30/30** en prod sur ~100 fiches par corpus |
| P3.6 | Import de site : `robots.txt`, sitemaps, JSON-LD (item 103) | 🚀 2026-12-10 : robots.txt, sitemaps déclarés, JSON-LD ; 2026-12-14 : filtre par chemin, 500 pages, ajout par vagues ; à vérifier en prod |
| P3.7 | Des références citées (guide de chantier) aux fiches produits : prix et stock | ✅ 2026-12-10, vérifié en prod (batterie E8, I7) |
| P3.8 | Décomposer un besoin composé en 2 à 4 recherches | ✅ 2026-12-10, vérifié en prod (batterie E8, E9) |
| P3.9 | Nouvelles colonnes d'un réimport : les proposer au lieu de les ignorer | ✅ 2026-12-10 |
| P3.10 | Mot de la question pris à tort pour une valeur de liste (« commande ») | ✅ 2026-12-10 (consigne de reformulation) |
| P3.11 | Dates de départ filtrables (type de champ date) | ✅ 2026-12-10, vérifié en prod (batterie E1, E2) |
| P3.12 | Critères dans la langue du catalogue | ✅ 2026-12-10, vérifié en prod le 2026-12-14 (« trips to Japan », batterie E7) |
| P3.13 | Options et accessoires séparés des produits principaux | ✅ 2026-12-10, vérifié en prod (batterie E3, E5) |
| P3.14 | Tri sur des prix d'unités différentes : le signaler | ✅ 2026-12-10 |
| P3.15 | Lieu à cheval sur deux zones : le signaler | ✅ 2026-12-10 ; ex aequo après la fiche à cheval nommés le 2026-12-15 |
| P3.16 | Question générale répondue par le détail de quelques fiches (délai de livraison) | ✅ 2026-12-10 (consigne), à vérifier sur un corpus sans conditions |
| P3.17 | Conversation qui affine : valeurs refusées, critère relâché, souhait traduit en valeurs | ✅ 2026-12-10, vérifié en prod (batterie E7 bis) |
| P3.18 | Import d'un flux produits XML (Google Merchant RSS/Atom), en fichier ou par adresse | ✅ 2026-12-21, migration 0063 appliquée |
| P3.19 | Colonne qui regroupe plusieurs caractéristiques (« Auteur X, Pages 576 ») découpée en critères, sans modèle | ✅ 2026-12-21 |
| P3.19 bis | Autres formes (« Couleur=rouge;Taille=M », phrase rédigée) : règle proposée par un petit modèle, signal au client si rien de fiable | ✅ 2026-12-21, migration 0065 appliquée |
| P3.20 | Diagnostic du catalogue après import : fiches mal rangées ou ambiguës signalées au client, qui corrige sa source | ✅ 2026-12-22 : compte rendu à la fin de l'import (`lib/catalog/qualityReport.ts`, migration 0067), affiché sous l'import et dans `get_import_status` ; travailleur reconstruit le 2026-12-22 (`fa66863`) |
| P3.21 | Modèles de catalogue de l'organisation : enregistrer des champs comme modèle, section dans la page Modèles | 🚀 2026-12-23 : codé, migration 0069 appliquée le 2026-12-23 |
| P3.22 | Catalogue Shopify par `/products.json` paginé : toutes les pages, variantes aplaties en colonnes, HTML retiré | 🚀 2026-12-23 : Shopify et WooCommerce par l'adresse de la boutique (aucune migration), travailleur reconstruit le 2026-12-23 |
| P3.23 | Enrichissement à l'import, en option : photos produit lues par un modèle (texte visible, caractéristiques) et page de la fiche produit lue, en plus du catalogue | 🚀 2026-12-23 : volet page codé (sans modèle, 0 crédit, `lib/catalog/productPages.ts`), migration 0070 appliquée et travailleur reconstruit le 2026-12-23 ; volet photos mis de côté le 2026-12-22 |
| P3.24 | « moins de 3 € » exclut 3 € (borne stricte), « 3 € maximum » l'inclut | ✅ 2026-12-22, vérifié en prod |
| P3.25 | Produits disponibles devant les épuisés dans les résultats de catalogue | ✅ 2026-12-22, vérifié en prod |
| P3.26 | Mise à jour automatique quotidienne d'un catalogue importé par son adresse (flux relu chaque jour, réimport par différence, pause et email après 3 échecs) | 🚀 2026-12-23 : codé, migration 0071 appliquée et travailleur reconstruit le 2026-12-23 |
| P3.27 | Diagnostic du catalogue (P3.20) : pour chaque produit cité, un bouton vers la page du produit et un bouton vers ce qui a été indexé (la fiche telle que l'assistant la lit) | 🚀 2026-12-23 : boutons « Page du produit » et « Ce que le corpus a lu » sur chaque exemple, `documentId` et `url` enregistrés dans `import_jobs.quality` (aucune migration), travailleur à reconstruire ; anciens comptes rendus affichés comme avant |
| P3.28 | Originaux des pages web allégés : scripts, styles, dessins et images intégrées retirés avant l'enregistrement | 🚀 2026-12-24 : `lib/rag/pageSnapshot.ts`, à l'import et à chaque mise à jour d'une page ; les pages déjà importées s'allègent quand leur contenu change ; batterie J69 |
| P3.29 | « Le voyage le moins cher » : la démo voyage citait Islande à 2 450 € au lieu de Disneyland à 210 € | ✅ corrigé le 2026-12-25 : règle de tri réécrite dans la reformulation, tri par prix imposé par le code quand elle l'oublie (première question d'une conversation). Test J90 |
| P3.30 | Régions, départements et stations français reconnus comme étant en France (Vendée, Bretagne, Ardèche, Les Arcs…) | ✅ 2026-12-25 : `lib/rag/geo.ts` complété ; un pays demandé cherche aussi les lieux qu'il contient (`placeQueryTerms`), donc aucun recalcul des corpus. « Alpes » ou « Pyrénées » seuls ne sont pas rattachés (partagés avec d'autres pays). Test J92 |
| P3.31 | Attente plus courte : produits affichés dès qu'ils sont trouvés, avant le texte | ✅ 2026-12-25 : cartes envoyées juste après la recherche si elles remplissent les critères demandés (`earlyCardSources`), remises dans l'ordre de la réponse à la fin (`createProductCardsSender`), bulle, barre de recherche et chat de test. Test J93. Reste 💡, attend le feu vert : sauter le tri par l'IA quand les critères du catalogue suffisent. Baisser l'effort de réflexion essayé et écarté le 2026-12-25 (gain 0,5 s, plus d'erreurs) |
| P3.32 | Prix valable pour le logement entier multiplié par le nombre de personnes (Camping Côte atlantique, démo voyage) ; carreau de plâtre rangé avec les plaques (démo matériaux) | 📝 trouvé le 2026-12-28 en testant J92 et J93, attend le feu vert. 1) Une précision de la fiche sur le prix passe avant la règle générale des conditions. 2) Corriger la catégorie dans le catalogue de démo et le réimporter |
| P3.33 | Évaluation élargie : 62 questions sur les deux démos publiques, réponses calculées depuis les catalogues (`eval/catalog/build-demos.mts`), puis un grand catalogue réel | 🛠️ 2026-12-28 : mesure de départ des démos en prod **57/62** (`eval/catalog/eval-prod.mts`, sans le VPS). Grand catalogue : une quarantaine de questions à écrire, attend l'export des fiches sur le VPS |
| P3.34 | Description d'une fiche ignorée par le bot : location du lève-plaque à 18 € la journée et retour de la BA13 2,70 m sous 10 jours, écrits sur la fiche, répondus « non indiqué » ; la BA13 2,70 m n'est même pas trouvée | 📝 trouvé le 2026-12-28 par P3.33, cause à chercher, attend le feu vert |
| P3.35 | Fiches produit absentes alors que la réponse cite les produits | 💡 constaté le 2026-12-28 sur la démo matériaux : même question posée quatre fois, total toujours juste (143,00 € HT), mais 2, 2, 1 et 0 fiches. À chaque fois qu'il en manque, l'assistant avait raccourci les noms (« Plaques BA13 » au lieu du titre exact) ; cause à confirmer dans le code. Piste : rattacher la fiche aussi par son prix et ses mots principaux. Attend le feu vert |
| P3.36 | Étapes IA d'une réponse visibles et réglables par corpus, pour répondre plus vite quand un catalogue n'a pas besoin de calcul | 🚧 2026-12-31 : durée de chaque étape dans Tester, écran « Étapes de réponse » (Rapide, Équilibré, Précis, détail), migration 0086 appliquée, 34 questions de test de plus ; J138, J139. Réflexion avec outils actifs vérifiée en vrai le même jour : aucune erreur, premier mot le plus souvent en 12 à 20 s ; les six démos l’utilisent (J141). **Reste la comparaison des profils**, puis le choix par type de catalogue : `docs/etapes-de-reponse.md`. Reprend l'essai restant de P3.31 |
| P3.37 | Temps de réponse dans Suivi, Statistiques | 💡 demandé par le fondateur le 2026-12-31, à faire plus tard. 1. Temps moyen des réponses aux vrais visiteurs, étape par étape, pour voir l'effet d'un changement de profil (P3.36). 2. Graphique des temps de réponse par question et par type de question (prix, filtre, calcul, conditions…). Demande d'enregistrer les durées de chaque réponse (`lib/chat/answerTimings.ts`), donc une migration ; le type de question reste à définir. Pas dans le widget public |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 3.

## Phase 4 : service Python d'extraction de documents (docling)

| # | Item | Statut |
|---|---|---|
| P4.1 | Vérifier la mémoire du VPS (Elasticsearch + docling) | ⏸️ phase 4 reportée par le fondateur le 2026-12-14 (« on verra après ») |
| P4.2 | Service `doc-service/` : FastAPI, `POST /extract`, Markdown avec tableaux | 📝 |
| P4.3 | Client TS calqué sur `lib/rag/ocrService.ts`, repli sur `pdf-parse` | 📝 |
| P4.4 | Jeu d'évaluation de 10 à 20 fiches techniques, mesure avant/après | 📝 |
| P4.5 | À terme : docling remplace aussi `ocr-service/` (Tesseract) | ⏸️ |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 4.

## Phase 5 : selon la demande des premiers clients

| # | Item | Statut |
|---|---|---|
| P5.1 | Prix et stock en temps réel : outil qui interroge l'API du client (item 102, point 5) | 📝 |
| P5.2 | WhatsApp | 📝 |
| P5.3 | HubSpot | 📝 |
| P5.4 | Palier revendeur pour agences web : marque blanche, plusieurs clients | 📝 |
| P5.5 | Éditions par secteur : champ « édition » sur l'organisation, onboarding et modèle d'assistant par secteur (item 101) | ⏸️ |
| P5.6 | Tâches par le serveur MCP : créer, lister, terminer une tâche (avec échéance et rappel) | ✅ 2026-12-22 : `list_tasks`, `create_task` (droit ajout), `complete_task` (droit modification), `lib/mcp/taskTools.ts` |
| P5.7 | Réglages d'un corpus par le serveur MCP (`get_settings`, `set_settings`) | ✅ 2026-12-22 |
| P5.8 | Outils MCP, suite : catalogue importé par son adresse, ancienne version d'un document restaurable, plafond de suppressions, import de plusieurs pages web | 🚀 2026-12-24 : `import_catalog` accepte `url`, versions gardées 90 jours (`lib/mcp/documentVersions.ts`), 500 suppressions par jour et par clé, `find_site_pages` et `add_urls` (20 pages par appel) ; import de site qui continue page fermée : codé (`lib/documents/runSiteImport.ts`), s'active seul après la migration 0077 et la reconstruction du travailleur ; batterie J70, J71, J73 à J75 |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 5.

## Phase 6 : un produit simple, organisé par type de corpus (décidée le 2026-12-09)

| # | Item | Statut |
|---|---|---|
| P6.1 | Types de corpus et affichage par type | 🚀 poussé le 2026-12-09, migration 0053 appliquée ; changement de type dans Paramètres réparé le 2026-12-14 (« Rien à mettre à jour ») |
| P6.2 | Section Catalogue à part (import, champs, produits) | 🚀 poussé le 2026-12-09 |
| P6.3 | Création assistée par l'IA (« Décrivez votre besoin ») et création personnalisable | 🚀 poussé le 2026-12-09, migration 0054 appliquée ; « Personnaliser » les sections d'un corpus existant réparé le 2026-12-14 (même bug que P6.1) |
| P6.4 | Mentions à compléter jamais recopiées au visiteur, alerte dans le comportement | ✅ 2026-12-10, vérifié en prod (batterie E12) |
| P6.5 | Rapidité de l'application (région Vercel, requêtes, chargements) | 🚀 2026-12-10 ; « nettement mieux » selon le fondateur (2026-12-14), pas de mesure chiffrée |
| P6.6 | Refonte visuelle du tableau de bord : plus agréable, plus simple, plus accessible | ✅ poussée les 12 et 13/12, vue et validée en prod par le fondateur le 2026-12-14 ; retouches au fil de ses retours |
| P6.7 | Corbeille : suppression réversible des conversations et des documents pendant 30 jours | conversations ✅ 2026-12-10 (migration 0056, vérifié en prod : batterie C1 à C8) ; documents 🚀 2026-12-14 (migration 0057 ; suppression par MCP vérifiée, H6 ; écrans H1 à H5 à tester) |
| P6.8 | Listes longues : sélection multiple, suppression groupée, recherche et pagination partout | ✅ 2026-12-10 |
| P6.9 | Bot public : question hors sujet acceptée quand l'envoi de fichiers est activé ; pouces 👍/👎 plus visibles ; source citée deux fois | ✅ 2026-12-10, vérifié en prod (batterie B1, B2, B4, B5, B7) |
| P6.10 | Dictée vocale des visiteurs dans le widget, voix de lecture | 🚀 2026-12-14, migration 0059 appliquée ; dictée testée par le fondateur le 2026-12-21 (batterie J2), voix de lecture à vérifier |
| P6.11 | Widget de support de Corpus.ai sans nom, logo, accueil ni suggestions ; mêmes réglages pour tout widget | 🚀 2026-12-14, à vérifier en prod |
| P6.12 | Liste des prospects dans l'onglet « Leads et intégrations » | 🚀 2026-12-14, migration 0060 appliquée, à vérifier en prod |
| P6.13 | Accueil : « Vos corpus » n'affiche que 4 corpus sur 6, sans dire qu'il en manque | 🚀 2026-12-21 : 6 corpus affichés, lien « Voir les N corpus » au-delà |
| P6.14 | Chat : accueil et suggestions affichés puis remplacés par l'ancienne conversation au chargement ; dictée écrite au fur et à mesure | ✅ 2026-12-21 : historique et dictée en direct poussés, testés en prod par le fondateur |
| P6.15 | Grand ménage du 2026-12-23 : code mort, aide client, doc technique, roadmap | ✅ 2026-12-24 : code utilisé seulement par des tests retiré, suppressions dans l'index tolérantes aux réindexations simultanées (batterie J72), statuts de cette roadmap relus |
| P6.16 | Surveillance de la production : route de santé `/api/health`, battement du travailleur, moniteur externe, filet quotidien par email | 🚀 2026-12-23 : route de santé et battement du travailleur codés, migration 0072 appliquée et travailleur reconstruit le 2026-12-23, moniteur externe à créer par le fondateur |
| P6.17 | Sauvegardes quotidiennes : instantané Elasticsearch, `pg_dump` de la base Supabase, copie incrémentale des fichiers Storage, copie hors du VPS (S3, chiffrée), contrôle `backup` dans `/api/health`, procédure de restauration et de déménagement du VPS | 🚀 en service sur le VPS depuis le 2026-12-28, première sauvegarde complète ; restent la copie hors du VPS (S3) et la restauration d'essai (J36) |
| P6.18 | Widget masqué quand le quota du mois est épuisé (mode `block`), au lieu d'un message d'erreur « a atteint son quota » affiché au visiteur après sa question | 🚀 2026-12-23 : `unavailable` dans la config publique (via `checkQuota`), bulle et barre masquées par `widget.js`, cadre brut neutre, cache de `/embed` ramené à 60 s ; `/api/public-chat` refuse toujours |
| P6.19 | Inscription par email : demander de confirmer le mot de passe | 🚀 2026-12-23 : champ « Confirmer le mot de passe », même message que `set-password` |
| P6.20 | Nom de l'organisation demandé deux fois à l'inscription par email | 🚀 2026-12-23 : nom gardé dans les métadonnées (`pending_org_name`), organisation créée au premier accès par `create_organization`, repli sur `CreateOrgForm` pré-rempli si la création échoue |
| P6.21 | Page Modèles lisible : modèles de catalogue en tableau compact en tête, texte des modèles de comportement replié avec un dépliant (retour du fondateur du 2026-12-23) | ✅ 2026-12-23 (`e98c1d4`), validé par le fondateur (J42) |
| P6.22 | Onglets d'un corpus public simplifiés pour un client non technique (retour des collègues du fondateur du 2026-12-23 : « trop tech ») : Installer en parcours de 3 étapes (bulle ou barre de recherche, un seul code affiché ; adresse du site avec « www » ajouté d'office ; code, message pour le webmaster, pas à pas WordPress, Wix, Shopify) et bouton « Mettre en ligne / hors ligne » ; nouvel onglet Personnaliser avec aperçu en direct et couleur réglable à l'écran (migration 0073) ; fiches produit, fichiers et dictée des visiteurs réglés dans Capacités ; « Visibilité » renommée « Pour qui est ce corpus ? » (ce n'est pas la mise en ligne). Point 4 (2026-12-25), identité de marque réglée une fois pour l'organisation : Paramètres, « Votre marque » (logo, nom, couleur), reprise par chaque corpus qui n'a pas la sienne ; migration 0079 appliquée, batterie J84 et J85 | 🚀 2026-12-23 : codé, migration 0073 appliquée et vérifiée, pages d'aide rechargées ; rendu non vu à l'écran, batterie J43 à J46 |
| P6.23 | Bulles d'aide « i » à côté des réglages, pour un client non technique (demande du fondateur du 2026-12-23) : état des lieux dans `docs/audit-aide-ecrans-2026-12.md`, composant commun `InfoTip` (survol, toucher, clavier) et `DeveloperDetails` (technique replié), puis les écrans par lots | 🚀 2026-12-24 : les 7 lots sont faits (batterie J47 à J49, J63 à J65) ; décision sur le mot « corpus » en attente |
| P6.24 | Réduire le CPU Vercel (alerte du 2026-12-24 : 75 % des 4 h gratuites de « Fluid Active CPU », 2 h 57 sur 30 jours) : mesuré, ce n'est ni les fichiers ni la lecture des documents, c'est l'usage du tableau de bord (préchargement des liens, suivi de lecture document par document toutes les 2 s, actualisations de l'onglet). Suivi groupé à intervalle croissant, préchargement coupé sur les liens lourds ; contrôle de session des requêtes publiques écarté (mesuré : aucun appel réseau sans connexion) | 🚀 2026-12-24 : codé ; mesure après (batterie J54, J55) à faire, à annuler si rien ne bouge ; pages lourdes (point 4) après lecture d'Observability |
| P6.25 | Administration de la plateforme (`/dashboard/admin`) : comptes listés dans `ADMIN_USER_IDS` (variable Vercel, jamais dans le code), page introuvable pour tout autre compte. Chiffres de toutes les organisations sur 30 jours (questions, sans réponse, crédits, nouvelles organisations, imports et documents en erreur, état des services), dépense OpenAI du mois (API des coûts, clé `OPENAI_ADMIN_KEY` ; le solde de crédits n'existe pas par API). Texte des questions sans réponse seulement pour les organisations qui cochent « Autoriser le support Corpus.ai » dans leurs Paramètres, chaque consultation journalisée ; politique de confidentialité et CGU à jour | 🚀 2026-12-24 : codé, migrations 0074 et 0075 appliquées et vérifiées ; capacités ajoutées (base et fichiers Supabase, disque du VPS et index Elasticsearch, lien Vercel) ; batterie J56 à J58 et J61 |
| P6.26 | « Comment vos clients le disent » : formulaire ligne par ligne (« le client dit » / « veut dire ») au lieu d'une syntaxe avec deux-points et points-virgules | 🚀 2026-12-24 : `components/HintRulesEditor.tsx`, même texte enregistré qu'avant, aucune migration ; batterie J66 |
| P6.27 | Double authentification par application de codes : activation dans Paramètres, code demandé à chaque connexion, rappel dans l'administration | 🚀 2026-12-24 : codé, migration 0076 appliquée et vérifiée (sans le code, la base elle-même refuse l'accès) ; batterie J67, J68 |
| P6.28 | Audit du code du 2026-12-24 : droits, adresses internes, facturation Stripe, erreurs passées sous silence | 🛠️ 2026-12-24 : corrigé, en production le 2026-12-25 avec l'accord du fondateur ; batterie J77 à J79 ; restent les mises à jour de bibliothèques et les points listés au journal |
| P6.29 | Optimisations de la base : index manquants, trois règles d'accès plus rapides, relevé de consommation gardé 13 mois | 🚀 2026-12-25 : migration 0078 appliquée et vérifiée en base ; batterie J83 |
| P6.30 | Une seule organisation créée quand deux onglets s'ouvrent à la première connexion | 🚀 2026-12-25 : migration 0080 essayée sur une base temporaire puis appliquée en production avec l'accord du fondateur ; batterie J87 |
| P6.31 | Durée des dictées en direct imposée par le serveur (session ouverte et raccrochée par nous) | 🚀 2026-12-25 : poussé, échange réel avec OpenAI à vérifier ; batterie J88 |
| P6.32 | Essai du catalogue sur les petits paliers : l'accueil annonce « importez votre fichier » alors que le catalogue commence au palier Pro | 📝 principe décidé par le fondateur le 2026-12-28 : un essai sur Gratuit et Solo, « vraiment très, très, très limité ». Limites proposées, jugées bonnes par le fondateur le même jour (« pas une mauvaise idée ») : 20 produits, un seul import de fichier, essai dans le tableau de bord seulement (pas de widget), sans mise à jour automatique. Aucun code avant son feu vert. Témoignages : validés le 2026-12-25, ne plus y revenir. Reste aussi : longueur d'une question publique non limitée |
| P6.33 | Prospects : un email seulement quand le visiteur a laissé un email ou un téléphone, ou demandé un rappel | ✅ 2026-12-25 : les autres restent dans la liste, repliés, sans email ni webhook ; envoyés par le serveur si les coordonnées arrivent ensuite. Le bot propose une fois à un prospect tiède d'être recontacté. Le résumé ne fait plus de calcul (un total faux vu dans un email, jamais dans une réponse). Test J94 |
| P6.34 | Résultats du widget : conversations, produits proposés, clics vers les fiches, coordonnées laissées | ✅ 2026-12-25 : code en ligne ; migration 0082 appliquée le 2026-12-28, à vérifier à l'écran (J95). Compteurs par jour et par produit, sans donnée de visiteur. Palier PME, comme les cartes produit. Test J95. Suites 💡, attendent le feu vert : ajouts au panier et achats (ligne de code chez le client), résumé hebdomadaire des demandes sans coordonnées |
| P6.35 | Prospects gardés même sans adresse de notification | ✅ 2026-12-26 : ils étaient perdus (outil non proposé au modèle). Enregistrés dans la liste et envoyés au webhook, sans email. Test J97 |
| P6.36 | Relance de panier par le widget : panier rempli, commande non passée, le bot propose son aide | 🚧 2026-12-26 : première version en ligne, coupée par défaut (`data-cart-reminder="on"`), boutique d'essai `/demos/boutique`, « Bientôt » sur l'accueil. Reste : essai chez un vrai client, statistiques (migration), branchements Shopify, WooCommerce, PrestaShop, palier à décider. Test J98 |
| P6.37 | Alerte de retour en stock : le visiteur laisse son email sur un produit épuisé | 💡 2026-12-26 : idée jugée bonne par le fondateur, attend le feu vert. Étape 1, sans migration : le bot propose l'alerte, la demande va dans les prospects avec le produit, le commerçant prévient. Étape 2 : email automatique au retour en stock, lu dans la mise à jour quotidienne du catalogue (P3.26) ; migration et domaine d'envoi nécessaires. Écarté par le fondateur : proposer des produits complémentaires au panier (trop lié à certains métiers) |
| P6.38 | Gérer les prospects dans la liste (Réglages, Prospects et intégrations) : aujourd'hui, elle se lit seulement | 🔶 2026-12-31 : page « Prospects » au menu, tous corpus réunis (recherche, filtres, suppression, lien vers les conversations du corpus), chiffre de l'accueil cliquable, sans migration ; J120. Fiche prospect (nom, entreprise, email, téléphone, note, suivi) et bouton « Envoyer au CRM », tiède et froid retirés de l'affichage : migration 0083 appliquée le 2026-12-31 ; J122, J124, J125. Proposition d'origine : un onglet « Prospects » dans le corpus, les réglages (emails, webhook) restant dans Réglages. 1) Onglet, recherche, supprimer un prospect, sans migration (la règle de suppression existe). 2) « À rappeler / Contacté / Client / Sans suite », note, coordonnées corrigeables : une migration |
| P6.39 | Page d'accueil, relecture du 2026-12-28 : crédits à traduire en questions, page longue sur téléphone (environ 15 écrans), pastilles d'initiales des avis écrasées. La gratuité ambiguë est suivie en P6.32. Analyse graphique du même jour : exécution soignée, mais codes visuels de logiciel pour développeurs, éloignés des commerçants visés (aucune photo, police de code, schéma technique en haut de page) | 🛠️ finitions corrigées le 2026-12-28 (pastilles, panneau « en coulisse », tarifs en 4 colonnes et Gratuit à part, crédits traduits en questions, titres desserrés, schéma masqué sur téléphone, menu sur tablette) ; trois maquettes d'une direction « commerçant » faites le 2026-12-28 (A « Le comptoir », B « Le catalogue » écartée, C « La conversation »), puis trois autres le même jour, mise en page de A, douceur de C, tous commerces (D « Tous les rayons », E « La rue commerçante », F « À vous de choisir »), puis G « Le cube des métiers », idée du fondateur, retenue comme base et étoffée en G3 (conversation dans la colonne de droite, fiches produit dans la bulle, comme le vrai widget ; G2 écartée) : https://claude.ai/artifact/CdT6gY9YHg1qxwFJCjstvH ; ✅ G3 choisie par le fondateur et mise en ligne le 2026-12-28 (test J102) ; ancienne page gardée sous l'étiquette git `accueil-avant-cube-2026-12-28` |
| P6.40 | Accueil : une carte par métier, chacune sur un vrai corpus de démonstration | 🔶 Voyages (Escales Lumière) et Matériaux (Comptoir Verdel) branchés depuis le 2026-12-28, dans les cartes superposées depuis le 2026-12-29 (P6.43, le cube et ses sept exemples écrits d'avance sont retirés). 2026-12-31 : quatre démos de plus remplies et réglées par Claude via MCP (Mode « Maison Linnéa », Cycles « Cycles Marlo », Jardinerie « Serres de Florelle », Plein air « Vertimont » : 50 produits, 2 ou 3 guides, champs, consigne, accueil et questions chacune), six onglets étroits sur l'accueil, quatre consignes de métier au menu de création (Mode, Vélos, Jardinerie, Sport et plein air) ; J112 et J113 ; onglets qui se chevauchent comme des intercalaires, J126 ; mouvement refait sur téléphone, J140 ; réponses plus vendeuses, réflexion activée et questions qui demandent un vrai calcul, J141. Restent possibles : librairie, mobilier, pièces, cadeaux |
| P6.41 | Page « Votre démo » : seulement « Et pour votre métier ? », contre un email vérifié | ✅ 2026-12-29 : les deux démos fixes sont retirées (elles sont dans les cartes de l'accueil). Description, puis email, puis code à 6 chiffres sur la même page ; case facultative pour être recontacté ; email au fondateur à chaque démo créée ; page Confidentialité complétée. Aucune migration. Test J105. Reste : le vrai domaine d'envoi (P0.2, P0.3) avant d'y amener du monde |
| P6.42 | Widget : deux défilements dans la même petite fenêtre (messages de haut en bas, fiches produit de côté) | ✅ 2026-12-28 : deux fiches côte à côte, puis « Voir les autres produits », pour tous les widgets. Fiches plus larges sur téléphone ; le début de la réponse reste visible quand les fiches arrivent avant le texte |
| P6.43 | Accueil : nouvelle direction à la place du cube et de la section bleue « documents existants » | 🔶 2026-12-29 : maquette M « En vrai » choisie par le fondateur et mise en place. Vraies photos, mots simples, noir sur blanc ; cartes superposées Voyages et Matériaux avec onglets, paquet de cartes (repris le 2026-12-29, validé par le fondateur le 2026-12-30 ; variante « Navigateur » écartée), textes plus vendeurs et section « Un vendeur de plus sur votre site » le 2026-12-30, vrai chat et fiches produits en tête de réponse. Reste : licence des cinq photos à vérifier à la source par le fondateur, regard sur téléphone et ordinateur, photos pour les autres produits de démo (trois voyages sur 63 en ont une, le reste garde des dessins). 2026-12-31 : promesses non tenues en prod retirées des textes (connecteurs et agenda « bientôt », relance de panier « sur demande », essai gratuit sans catalogue dit clairement), J111 |
| P6.44 | Listes : recherche, filtres, nombre de lignes et suppression en masse partout | ✅ 2026-12-29 : conversations (filtre par client, date, contenu ; 25 à 1000 lignes ; tout sélectionner au-delà de l'écran ; plus de blocage à 200), prospects, actions, documents générés, documents analysés ; recherche et filtres sur le journal MCP et les organisations de l'administration. Aucune migration. Tests J106 à J108 |
| P6.45 | Widget bloqué (rond gris) quand le site s'ouvre avec « www » | ✅ 2026-12-29 : une adresse autorisée vaut pour ses deux formes, avec et sans « www », même réglée hors de l'onglet Installer ; un widget bloqué reste invisible au lieu d'un rond gris. Aucune migration, aucun réglage client modifié. Test J109 |
| P6.46 | Bouton « Ajouter au panier » sur les fiches produits du widget | 💡 2026-12-30 : le fondateur croyait la fonction présente ; elle n'existe pas (le widget montre la fiche avec un lien, chiffre un total et relance un panier rempli, P6.36). Proposition : un bouton sur la fiche, que `public/widget.js` transmet à la boutique, d'abord WooCommerce et Shopify, puis une ligne de code pour les autres sites. Attend le feu vert |
| P6.47 | Groupes de corpus dans la liste (démos, clients, internes) | 💡 2026-12-31 : avis donné au fondateur, attend le feu vert |
| P6.48 | Audit de cohérence du produit (promesses, paliers, textes, aide) | ✅ 2026-12-31 : audit fait ; lot 1 argent et légal corrigé (débit coupé au retour au palier Gratuit, conditions d'utilisation acceptées à l'inscription et à la souscription, « crédits » dans les CGU, « jamais partagés avec d'autres clients »), J114 ; lot 2 promesses corrigé (connecteurs « Prochainement » tant que leur compte n'est pas réglé, agenda et connecteurs « bientôt » dans l'app, la visite guidée, la documentation et l'aide, documents générés plus proposés, messages de quota du palier Gratuit, carte rendez-vous sans palier, aide : mise en route à 390 €, API, six démos, sept genres de catalogue, messages de quota), J115 ; lot 3 vocabulaire (Prospects au lieu de Leads, palier au lieu de plan, onglet Général, CRM dès PME) et prix barré facultatif dans le compte rendu d'import, J116. Reste hors code : Stripe en mode réel (P0.4), essai du catalogue au palier Gratuit (P6.32), mot « corpus » (P6.23), comparaison d'une valeur à une plage dans les critères (« 1,70 à 1,85 m », à décider) |
| P6.49 | Style de l'application aligné sur la page d'accueil | 🚧 2026-12-31 : photo d'un corpus réglable (galerie ou envoi, migration 0084 appliquée, J127) ; page d'un corpus refaite, onglet Aperçu, prospects dans Suivi (J131 à J133) ; questions sans réponse à compléter ou ignorer depuis l'accueil, l'aperçu et les statistiques, migration 0085 appliquée (J134 à J137) ; premier lot sur les composants partagés : police Instrument Sans partout (au lieu de Work Sans et Plus Jakarta Sans), titres semi-gras moins serrés, repères de section sans capitales en police à chasse fixe, boutons aux coins de l'accueil ; 26 fichiers, une ou deux classes chacun. Vu par Claude sur les pages publiques seulement (le tableau de bord demande une connexion) ; J117. Accueil du tableau de bord : 9 corpus affichés au lieu de 6 (J5). Deuxième lot, 2026-12-31 : accueil du tableau de bord refait d'après une maquette validée (fond blanc dans toute l'app, bloc noir de la semaine, texte des questions sans réponse, derniers prospects, photos et activité sur les cartes de corpus), J118 ; crédits remontés en haut, bloc de la semaine complété par les corpus les plus sollicités, menu qui déplie tous les corpus au-delà de 5, J119 ; page Corpus avec les cartes de l'accueil, recherche et tri dès 7 corpus, accueil réduit aux 3 corpus les plus sollicités, « Actions » retiré du menu (page ouverte depuis l'accueil), J121. Reste surtout la page d'un corpus |

Détail daté : `docs/roadmap-v2-journal.md`, section Phase 6.

## Écarts fonctionnels avec Genial : ce qu'on devra développer

Relevé le 2026-12-09 d'après leurs pages publiques (accueil, tarifs, AI
Search, agents, intégrations, assistant téléphonique) et le script public de
leur moteur de recherche. Ce qu'ils annoncent n'est pas vérifié à l'usage.
Chaque ligne a été comparée au code du jour.

Priorité : **A** = sert directement le positionnement catalogue, à faire ;
**B** = utile, après les premiers clients ; **C** = hors cible pour
l'instant, noté pour mémoire.

| # | Fonction chez Genial | Chez nous aujourd'hui | Priorité |
|---|---|---|---|
| G1 | **Résultats de recherche visuels** sur le site du client : fiches produits en cartes (image, prix, lien), carte géographique, partage | Cartes produit (image, nom, prix, disponibilité, lien) sous les réponses du widget depuis le 2026-12-15, à partir du palier PME (`4dde682`) ; « Partager ces produits » sous les résultats de la barre de recherche depuis le 2026-12-24 (batterie J80) ; pas de carte géographique | B (pour la carte géographique) |
| G2 | **Barre de recherche conversationnelle** qui remplace le moteur par mots-clés du site (intégrée dans la page, pas une bulle de chat) | Fait le 2026-12-23, à vérifier en prod : `widget.js` avec `data-mode="search"` et un conteneur `<div data-corpus-search>`, iframe pleine largeur `/embed/[id]?mode=search` dont la hauteur suit le contenu ; réponse, cartes produit en grille, « Affiner la recherche », même route `/api/public-chat` (batterie J26) | A (fait) |
| G3 | **Connecteurs en nombre** (194 prêts, plus de 1 500 au catalogue, via un agrégateur MCP) : Salesforce, SAP, Sage, Cegid, HubSpot, Slack… | Google Drive et Agenda, Microsoft 365, Notion, Dropbox, webhook CRM, serveur MCP ; HubSpot prévu | A pour les ERP et logiciels de gestion commerciale (Sage, Cegid, EBP) qui portent les catalogues des PME ; B pour le reste |
| G4 | **Agents qui agissent dans les outils** du client (mettre à jour un CRM, envoyer un email depuis sa propre adresse…), le client valide | Actions, rendez-vous et webhook ; écriture dans Drive, OneDrive, Dropbox, Notion et l'agenda ; actions créées et terminées par MCP (P5.6) ; documents générés sortis du menu le 2026-12-22 (`05de3da`, rédaction encore possible depuis le chat) ; pas d'écriture dans un CRM ni d'envoi depuis l'adresse du client (prévu, item 80) | B |
| G5 | **Assistants métier préréglés** (« 8 Genis » : achats, commercial, marketing, RH, finance, service client, juridique, SI) | Modèles de comportement par usage (site, équipe, analyse) et capacités à activer une à une ; comportements de départ Catalogue, Voyage et Matériaux avec posture de conseiller-vendeur (P2.3, `d76d040`) ; six modèles par métier interne depuis le 2026-12-24 (achats, RH, marketing, finance, juridique, informatique ; batterie J76) | B (fait) |
| G6 | **Assistant de réunion complet** : brief avant (agenda et dossiers), notes pendant, mise à jour des outils après ; distinction des intervenants | Enregistrement depuis le navigateur (90 min), transcription, actions avec rappel, compte rendu ; ni brief, ni prise de notes en direct, ni intervenants distingués, ni participation automatique à une visio | B |
| G7 | **Choix du modèle** par l'utilisateur (ChatGPT, Claude, Gemini, Mistral, DeepSeek, Grok) | Modèles OpenAI choisis par nous, pas de choix côté client | C (argument de vente faible pour un widget client ; garder un seul modèle bien réglé) |
| G8 | **Application mobile et extension navigateur** | Application web (responsive) seulement | B pour l'usage terrain des commerciaux ; C pour l'extension |
| G9 | **Générateur de présentations** (slides) | Documents générés en PDF et Word | C |
| G10 | **Assistant téléphonique** (appels entrants traités par l'IA, 0,40 € la minute) | Aucun | C (gros chantier, téléphonie et voix temps réel) ; à reconsidérer si les négoces le demandent |
| G11 | **Espaces et droits par service**, **SSO**, **journal d'activité** (offre Entreprise) | Rôles propriétaire, administrateur, membre par organisation ; journal partiel : écritures MCP consultables et restaurables dans Connecteurs depuis le 2026-12-22 (`e5c267c`), pas de journal d'activité complet ; ni SSO ni espaces | B pour le journal complet ; C pour SSO et espaces |
| G12 | **API publique documentée** (référence en ligne) | API en lecture `/api/v1` (corpus, recherche, réponse) depuis le 2026-12-24, guide `docs/api.md`, mêmes clés que le serveur MCP (batterie J81) ; écriture par MCP seulement | B (utile aux agences web revendeuses, P5.4) |
| G13 | **Formation et bibliothèque de prompts** (espace « Academy ») | Aucun contenu de formation | C côté produit ; une page d'aide et 3 tutoriels vidéo suffisent au départ |
| G14 | **Hébergement européen affiché** | Supabase vérifié le 2026-12-09 : région `eu-west-3` (Paris). Fonctions Vercel à Paris (`cdg1`) depuis le 2026-12-10 (avant : Washington). VPS (Elasticsearch, travailleur, OCR) au Canada : les segments de documents y sont stockés, donc pas « tout en Europe » tant qu'il ne change pas. Déplacement du VPS en France décidé le 2026-12-14, avant le lancement (P0.5). `docs/rgpd-conformite.md` recommande l'UE | A (P0.5, puis l'écrire sur la landing et dans la confidentialité) |
| G15 | **Page d'état du service** publique | Page `/etat` depuis le 2026-12-24 (batterie J82), pas d'historique des incidents | C |

**Ordre conseillé pour les A** : G14 (VPS en France, P0.5), puis G2, puis G3
sur un premier ERP choisi avec un client pilote.

## Terrain

1. **Valider** : 5 appels par secteur de démo (questions répétitives des
   clients, où sont le catalogue et les fiches, prix acceptable). Si 2 sur 5
   veulent une démo, continuer.
2. **Démos et pilotes** : 10 à 15 démos, pilote gratuit d'un mois.
3. **Critère d'arrêt** : moins de 3 clients payants en 8 semaines, revoir la
   cible sans rien jeter du code.

## À reprendre

**Passation du 2026-12-31, étapes de réponse (P3.36)** : tout est poussé, tests au vert. Prochaine action : comparer Rapide, Équilibré et Précis sur les six démos (accord déjà donné), en suivant `docs/etapes-de-reponse.md`. La réflexion avec des outils actifs est vérifiée (J141) : elle marche, mais le premier mot arrive le plus souvent en 12 à 20 s, jusqu’à 30 s. Les six démos sont réglées sur « tri automatique, réflexion toujours » : après la comparaison, remettre ce réglage, pas `null`.

Points ouverts qui attendent quelqu'un (le fondateur ou la prochaine session).
Une note de passation s'écrit ici ; son récit daté va au journal.

### Liste du fondateur (tenue à jour par Claude, dernière mise à jour 2026-12-31)

Tout ce qui attend une action du fondateur, dans l'ordre conseillé. Une ligne
cochée est retirée à la session suivante.

**1. Tout de suite**
- [ ] Votre démo (P6.41) : supprimer de votre boîte mail les avis de démo de plus de 3 mois quand la personne
  n'a pas accepté d'être recontactée (engagement écrit dans la page Confidentialité). Puis essai J105.
- [ ] Accueil (P6.43, P6.40) : ouvrir les treize pages des photos et vérifier la mention « CC0 » ou
  « domaine public » (liens au journal, « maquette M, de vraies photos et des mots simples » et
  « quatre démos de plus et consignes de métier », « photo d'un corpus »).
  Claude ne peut pas le faire, ces sites refusent la lecture automatique. Puis essai J104.
- [ ] Évaluation élargie (P3.33) : sur le VPS, exporter le grand catalogue Lire et Créer, puis copier
  `eval-donnees` sur le PC (commandes : `eval/README.md`, « Sur le VPS »). Les démos sont mesurées sans le VPS.
- [ ] « Démo matériaux » et « Association » n'ont pas d'adresse de notification : les
  prospects vont dans la liste, sans email (P6.35). Pour être prévenu, la renseigner dans Réglages, Prospects et
  intégrations, « Notifications par email ».

**2. Avant le lancement**
- [ ] P0.2 acheter le nom de domaine, puis P0.3 le vérifier chez Resend et changer
  l'expéditeur SMTP de Supabase.
- [ ] Comptes professionnels sur la seconde adresse email, l'adresse privée gardée pour le
  personnel (demandé par le fondateur le 2026-12-28, à lui rappeler) : Stripe, Vercel,
  Supabase, GitHub, OpenAI, Resend, hébergeur du VPS. Double authentification sur cette
  adresse d'abord ; créer directement dessus les nouveaux comptes (nom de domaine, S3,
  UptimeRobot). Dans Corpus.ai, changer l'email du compte existant au lieu d'en créer un
  autre : l'accès à l'administration dépend de l'identifiant du compte.
- [ ] Clé d'accès (passkey) ou clé de sécurité sur le compte Google, en plus du SMS, et codes
  de secours sur papier : Claude explique la marche à suivre pas à pas (demandé par le
  fondateur le 2026-12-28, pas urgent). À faire en même temps que la bascule ci-dessus.
- [ ] P0.4 Stripe en mode réel (après J78 et J79 en mode test).
- [ ] Vercel Pro dès les premiers clients payants (l'offre Hobby exclut l'usage
  commercial), ou l'app sur un second VPS (avis donné le 2026-12-24).
- [ ] P0.5 VPS déplacé en France, à partir des sauvegardes (`docs/deployment.md`,
  section 14, « Déménager le VPS »).
- [ ] Sauvegardes hors du VPS : compartiment privé chez un fournisseur S3 en France
  (OVH Object Storage ou Scaleway) et clé limitée à ce compartiment, puis relancer
  `setup-backup.sh`. Sans cela, perdre le VPS fait perdre l'index et les sauvegardes.
- [ ] ⏸️ UptimeRobot, reporté par le fondateur le 2026-12-28 (pas urgent ; d'ici là, seul
  l'email quotidien prévient d'une panne) : moniteur sur
  `https://rag-sass-seven.vercel.app/api/health`, toutes les 5 minutes
  (`docs/deployment.md`, section 13).
- [ ] P6.27 double authentification : l'activer sur votre compte administrateur
  (Paramètres, Mon compte) et garder la clé affichée.
- [ ] Supabase : essai d'une invitation vers une adresse sans compte (P0.6) ; protection
  contre les mots de passe compromis (P0.7), encore signalée désactivée par Supabase le
  2026-12-28 (à enregistrer, ou réservée à l'offre payante).
- [ ] Vercel : régler la conservation des déploiements.

**3. À décider**
- [ ] P3.36 profils de réponse (remplace l'essai P3.31) : choisir celui de chaque type de catalogue après la comparaison,
  sauter le tri par l'IA quand les critères ont déjà trouvé les produits.
- [ ] P6.36 relance de panier : à partir de quelle offre (ouverte à toutes pendant le test,
  PME conseillé), accord du client e-commerce pour l'essayer, et avec quoi sa boutique est
  faite (Shopify, WooCommerce, PrestaShop…).
- [ ] P6.37 alerte de retour en stock : feu vert pour l'étape 1 (demande notée dans les
  prospects), puis pour l'email automatique (migration, domaine d'envoi).
- [ ] P6.46 bouton « Ajouter au panier » dans le widget : feu vert, et avec quoi est faite
  la première boutique (Shopify, WooCommerce, autre).
- [ ] P6.34 suites : ajouts au panier et achats, résumé hebdomadaire des demandes
  sans coordonnées.
- [ ] P6.32 essai du catalogue sur Gratuit et Solo : principe et limites d'accord le 2026-12-28,
  reste le feu vert pour programmer (20 produits, tableau de bord seulement, sans widget). Aussi : longueur maximale d'une question publique.
- [ ] P2.5 suites de la démo : garder sa démo en créant son compte, partir de
  l'adresse de son site.
- [ ] Masquer les tâches aux nouveaux clients, ou les laisser.
- [ ] P6.23 bulles d'aide : dire si le mot « corpus » doit changer pour les clients.
- [ ] P6.28 audit : `cross-spawn` bloqué en 7.0.6 par `promptfoo` (outil de test),
  faille sous Windows seulement : le forcer ou non dans `package.json`. `jsdom` reste
  en 24 (la version 31 a cassé la production, voir le journal).

**4. Tests à l'écran** (`docs/batterie-de-tests-2026-12.md`, section « À faire par
toi en priorité »), dans cet ordre :
- [ ] Livrés le 2026-12-25 : J89 nouveaux prix, J90 le moins cher, J91 démo « Décrivez
  votre métier », J92 régions françaises, J93 produits avant le texte, J94 prospects,
  J95 clics (migration 0082 appliquée le 2026-12-28), J96 page « Démos » ouverte en haut,
  J97 prospects sans adresse de notification, J98 relance de panier. Livré le 2026-12-28 :
  J99 encadré « Mise en route ».
- [ ] Livrés du 2026-12-29 au 2026-12-31 : J104 accueil en photos, J105 votre démo, J106 à J108 listes, J109 widget avec et sans « www », J110 et J111 textes de l'accueil, J112 six démos, J113 consignes de métier, J114 à J116 corrections de l'audit.
- [ ] Avant le lancement : J77 suppression d'un corpus par un membre, J78 et J79
  Stripe en mode test, J87 inscription dans deux onglets, J88 dictée.
- [ ] Après les actions du VPS : J36 sauvegarde et restauration d'essai, J41 et J75.
- [ ] P6.24 : mesures J54 et J55, et une capture de Vercel, Observability, Functions
  triées par CPU.
- [ ] Ensuite : J26 à J28, J33 à J35, J38 à J40, J43 à J49, puis le reste des
  sections B à J.

**5. Plus tard**
- [ ] À l'ouverture des connecteurs, retirer « bientôt » : `lib/billing/plans.ts`, `lib/ai/corpusModels.ts`,
  `lib/chat/corpusCapabilities.ts`, `components/OnboardingTour.tsx`, `app/dashboard/docs/page.tsx`, aide 02, 04, 06,
  08 et 09 (la page Connecteurs, elle, suit d'elle-même la configuration).
- [ ] Connecteurs (« on verra plus tard ») : comptes Google Cloud, Microsoft, Notion,
  Dropbox et leurs variables (`docs/deployment.md`, sections 8 à 11).
- [ ] Lire et Créer : quand votre ami aura créé son compte, l'organisation passe en
  Métier, puis transfert du corpus ; le mail d'invitation est prêt.

**Passation du 2026-12-22** (récit complet au journal) :
- Pages d'aide à recharger dans le corpus du bot de support après chaque
  modification de `docs/onboarding-bot` : les neuf pages modifiées le
  2026-12-23 (lot A du ménage, `c0ceec2`) ont été rechargées par MCP le même
  jour et vérifiées (question sur le catalogue au palier Gratuit).
- Tests de la batterie à faire par le fondateur : J1 à J25 (rendu de la bulle
  et des démos, réglages des critères, MCP, audit du 22/12), plus les sections
  B à I restantes (`docs/batterie-de-tests-2026-12.md`).
- P1.1 attend les prix dans Stripe ; lancement (P0.2 domaine, P0.3 Resend
  sur ce domaine, P0.4 Stripe live, P0.5 VPS France) attend le fondateur.
- Réglages Supabase à faire par le fondateur : modèles d'email et URL du mot
  de passe oublié et de l'invitation (P0.6, `docs/deployment.md`),
  protection contre les mots de passe compromis (P0.7).

**Journée du 2026-12-23 (ménage P6.15, G2, P3.21, P3.23, J6)** :
- À faire par le fondateur sur le VPS, après le push : reconstruire l'OCR
  (passé en Node 24) et le travailleur (lecture des pages produits P3.23),
  `docs/deployment.md`, étapes 1b et 1c. Le VPS doit pouvoir appeler les
  sites des clients en HTTP et HTTPS.
- Migrations 0069 (modèles de catalogue) et 0070 (pages produits)
  appliquées par Claude le 2026-12-23 et vérifiées.
- Route DELETE d'une conversation seule supprimée (confirmé : plus appelée
  depuis le 2026-12-10, inaccessible de l'extérieur). `totalBytes` et
  `extractFromUrl` retirés le 2026-12-24.
- Confirmation d'email à l'inscription : active en prod ? À vérifier par le
  fondateur dans Supabase (Authentication > Providers > Email), rappel créé
  dans ses Actions.
- J6 : le prospect chaud partait en demande de rappel sans score, ou pas du
  tout. Corrigé en imposant l'outil de qualification quand le visiteur écrit
  ses coordonnées après la question du bot (`c7566d4`, `605839d`) ; validé
  en prod par un visiteur simulé le 2026-12-23.
- Pages d'aide : 05 et 08 (barre de recherche) rechargées dans le bot de
  support ; 03, 04 et 06 (modèles de catalogue, pages produits) rechargées
  aussi le 2026-12-23. Toutes les pages d'aide sont à jour du dernier commit.
- Seuil des blocs répétés (30 % des pages) et débit annoncé (90 produits par
  minute) de P3.23 à recaler sur un vrai catalogue (batterie J28).
- P3.26 mise à jour automatique du catalogue : migration 0071 appliquée et
  vérifiée le 2026-12-23 ; reconstruire le travailleur (il télécharge lui-même le flux des
  mises à jour automatiques). L'email de pause part au passage du cron qui
  suit le 3e échec, soit le lendemain matin. Pages d'aide 04, 08 et 09
  rechargées dans le bot de support le 2026-12-23. Batterie J33.
- P3.22 import direct d'une boutique Shopify ou WooCommerce par son adresse :
  aucune migration ; reconstruire le travailleur (il lit la boutique page par
  page). Sans reconstruction, un import de boutique part en file et le
  travailleur actuel le termine en échec (« Aucun produit trouvé »), rien
  d'autre ne change. La mise à jour automatique d'une boutique suit P3.26
  (migration 0071). Pages d'aide 04, 08 et 09 rechargées dans le bot
  de support le 2026-12-23. Batterie J34. L'outil MCP `import_catalog` ne prend pas
  d'adresse : la détection n'y est pas (à ajouter si un client MCP le demande).
- P6.16 surveillance de la production : migration 0072 appliquée le
  2026-12-23 ; reconstruire le travailleur (il écrit son battement de cœur) ; créer le
  moniteur externe sur `/api/health` (UptimeRobot ou Better Stack, toutes les
  5 minutes, `docs/deployment.md`, section Surveillance) ; vérifier que
  `PRODUCT_OWNER_EMAIL` est posée sur Vercel (destinataire du filet
  quotidien). Batterie J35.
- P6.17 sauvegardes : rien n'était sauvegardé (Supabase au palier gratuit ne
  fait aucune sauvegarde, l'index Elasticsearch non plus). Service `backup`
  ajouté à `docker-compose.prod.yml` (instantané Elasticsearch, `pg_dump`,
  copie incrémentale de Storage, copie hors du VPS par rclone, chiffrée si
  `BACKUP_ENCRYPTION_PASSWORD`), contrôle `backup` dans `/api/health` (« ko »
  au-delà de 26 heures sans réussite). Aucune migration. Variables, commandes
  et restauration : liste du fondateur ci-dessus et `docs/deployment.md`
  section 14. Non testé en vrai : ni Docker, ni pg_dump, ni Elasticsearch, ni
  S3 (batterie J36). Restauration Supabase dans un nouveau projet à essayer
  une fois pour de bon (projet d'essai gratuit) avant d'en avoir besoin.

**Retours des testeurs du 2026-12-23 (P3.27, P6.18, P6.19, P6.20)**, récit au
journal :
- Aucune migration. P3.27 demande la reconstruction du travailleur (liste
  ci-dessus) ; les autres partent avec le déploiement Vercel.
- P6.18 : le cache de la configuration de `/embed` passe de 5 minutes à
  60 s (une relecture de plus par minute et par widget actif, en arrière-plan) ;
  un widget peut rester visible jusqu'à une minute après l'épuisement du
  quota (la question est alors refusée comme avant), ou rester masqué jusqu'à
  une minute après le passage au mois suivant ou au débit automatique. Le
  widget de support de Corpus.ai et les démos reçoivent le même indicateur
  mais ne le lisent pas (inchangés).
- P6.20 : l'inscription par email avec session immédiate (confirmation
  désactivée) passe aussi par la création au premier accès du tableau de bord.
  Deux onglets ouverts au même instant au tout premier accès pouvaient créer
  deux organisations : corrigé par la migration 0080 (P6.30).

**Vérifications en prod encore ouvertes** (statut 🚀 ou réserve dans les
tableaux) :
- P6.19 et P6.20 inscription (batterie J38, J39) ; P6.18 widget au quota
  épuisé (J40) ; P3.27 liens du compte rendu, après la reconstruction du
  travailleur (J41).
- P0.1 mention IA du widget ; P0.6 invitation d'une adresse sans compte.
- G2 barre de recherche dans la page (batterie J26).
- P3.21 modèles de catalogue (batterie J27).
- P3.23 pages produits lues à l'import (batterie J28).
- P3.26 mise à jour automatique du catalogue (batterie J33).
- P3.22 boutique Shopify ou WooCommerce par son adresse (batterie J34).
- P6.16 surveillance de la production (batterie J35), après la création du moniteur externe.
- P6.17 sauvegardes (batterie J36), après la mise en service par le fondateur.
- P2.4 rendu du menu des démos (batterie I10).
- P3.6 import de site (filtre par chemin, 500 pages, vagues) ; P3.16 sur un
  corpus sans conditions de vente.
- P6.1, P6.2, P6.3 (types, section Catalogue, création assistée) ; P6.5 sans
  mesure chiffrée ; P6.7 corbeille des documents, écrans H1 à H5 ; P6.10 voix
  de lecture ; P6.11 réglages du widget de support ; P6.12 liste des
  prospects ; P6.13 accueil à 6 corpus.
- Première dictée en prod, connecteurs, rappels « une heure avant » : voir
  la dette ci-dessous.

## Dette connue, à garder en vue

- Dictée en direct (P6.31) : durée bornée par le serveur depuis le 2026-12-25
  (70 s pour un visiteur). Reste : un visiteur malhonnête peut déclarer une durée
  plus courte que la vraie ; écart limité à une dictée de 70 s à chaque fois.
- Transcription par gpt-transcribe (depuis le 2026-12-22) : OpenAI ne
  documente pas la durée renvoyée dans `usage` ; s'il manque, rien n'est
  décompté et `transcribe.duration_missing` est journalisé. **À vérifier
  après la première dictée en prod** : `audio_seconds` non nul dans
  `usage_events`.
- Écritures MCP sans portée restreinte (item 104). Faits : l'historique des
  versions d'un document modifié et le plafond de suppressions (2026-12-24,
  P5.8), la corbeille pour les suppressions (2026-12-14) et le journal des écritures,
  restaurable (2026-12-22, `e5c267c`). Depuis le 2026-12-09, les écritures
  MCP sont aussi permises dans les corpus Site web (publics) : un document
  piégé lu par l'outil du client pourrait y faire publier un texte. Risque
  accepté ; la corbeille et le journal le réduisent.
- Import de site : les originaux HTML lourds déjà enregistrés (item 103) ne
  s'allègent que quand leur page change (P3.28, 2026-12-24).
- À confirmer en prod (relevé en écrivant la base du bot d'accueil le
  2026-12-14) : connecteurs Google, Microsoft, Dropbox, Notion ; rappels
  « une heure avant » (la tâche planifiée ne tourne qu'une fois par jour). La
  base du bot d'accueil décrit les emails (P0.3) et le paiement par carte
  (P0.4) : à retirer ou à garder selon leur état au moment de la mise en
  ligne. L'« option hébergement en France » du palier Métier dépend de P0.5.
- Restes en base laissés tels quels par décision du fondateur (fin de la
  migration 0033, colonne `extra_sections`) : journal, audit du 2026-12-14.

## Reporté

Langfuse (item 95), tests automatiques quotidiens (item 96), LangGraph.js
(item 98), Supabase auto-hébergé (item 14). Déplacement des traitements
lourds de Vercel vers le VPS (item 105) : au fil de l'eau, chaque nouveau
traitement lourd va sur le travailleur du VPS.

Whisper auto-hébergé sur le VPS (noté le 2026-12-14), pour ne plus payer
OpenAI la transcription (dictées, enregistrements de réunions). Le modèle
est libre, mais sans carte graphique une dictée de 20 s prendrait plusieurs
secondes, et le VPS est déjà en cours d'évaluation pour docling (phase 4). À
reprendre avec le passage du VPS en France ou un serveur à GPU.
