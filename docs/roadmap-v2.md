# Roadmap V2 : repositionnement « catalogue et documents » (depuis le 2026-12-09)

Feuille de route du repositionnement. L'historique complet (items 1 à 108,
décisions, mesures, passations) reste dans `docs/roadmap.md` : le code y
renvoie par des « item N », ces numéros ne changent pas.

Ici, les items sont numérotés par phase (`P1.2`, `P3.1`…). Un nouveau
commentaire de code renvoie à `roadmap V2 P3.1`.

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

**Concurrent de référence** (pages publiques lues le 2026-12-09) : Genial
(wearegenial.com, SAS Cibler, Bordeaux). Offres Pro à 29 € HT/mois et Team à
149 € HT/mois : un assistant interne multi-modèles pour les salariés
(utilisateurs illimités, crédits à 0,001 €). Leur recherche conversationnelle
sur le site d'un client n'apparaît dans aucune formule : démo et devis
seulement, clients cités dans la grande distribution et le tourisme. Leur
diagnostic IA (10 000 € HT, dont 4 000 € pris en charge par le Diag Data & IA
de Bpifrance) sert de porte d'entrée commerciale. Notre créneau : leur
recherche sur catalogue, en libre-service et à prix affiché, pour les PME.

## Déjà fait pour le repositionnement

- ✅ **Landing** (2026-12-09, commit `915170d`) : hero « Vos clients posent
  la question, votre catalogue répond », bandeau (sourcé, catalogue à jour,
  prix affichés), section Démos prête mais masquée (`DEMOS` dans
  `app/page.tsx`), section « Pourquoi Corpus.ai », usages site / équipe /
  outils IA, import de catalogue et MCP en tête des fonctionnalités, FAQ
  catalogue. Titre et description du site mis à jour (`app/layout.tsx`).
- ✅ **Import de catalogue** (item 105 C+D) : travailleur déployé sur le VPS
  et testé le 2026-12-09 avec un CSV de 8 lignes (7 produits créés, la ligne
  sans nom comptée en échec). Bouton aligné sur les autres ajouts,
  explication reformulée, liste des documents rechargée à la fin de
  l'import (commits `0c97971` et `0b4b4ab`).

## Phase 0 : conformité et vente (bloquant avant tout prospect)

| # | Item | Statut |
|---|---|---|
| P0.1 | Mention « vous échangez avec une IA » dans le widget public | 🚀 2026-12-09 : « Vous échangez avec un assistant IA » en pied du widget, toujours affiché |
| P0.2 | Nom de domaine | 📝 |
| P0.3 | Domaine vérifié chez Resend | 📝 |
| P0.4 | Stripe en mode live | 📝 |
| P0.5 | VPS (Elasticsearch, OCR, travailleur) déplacé du Canada vers la France | 📝 décidé le 2026-12-14, avant le lancement ; puis mettre à jour Confidentialité et `docs/onboarding-bot/07`, `09` |
| P0.6 | Mot de passe oublié (lien sur la connexion, email, nouveau mot de passe) | ✅ 2026-12-22 (code) ; modèles d'email et URL à régler dans Supabase, `docs/deployment.md` |

**P0.1** : depuis le 2026-08-02, l'article 50 du règlement européen sur l'IA
impose d'informer l'utilisateur qu'il échange avec une IA. Aucune mention
trouvée le 2026-12-09 dans `components/ChatWidget.tsx` ni
`components/EmbedBubbleWidget.tsx`. Une ligne discrète sous le message
d'accueil ou dans l'en-tête suffit, non désactivable par le client.

**P0.6** (2026-12-22) : aucun moyen de réinitialiser un mot de passe oublié
jusque-là (seule la connexion Google dépannait). `/forgot-password` appelle
`resetPasswordForEmail` (même message que le compte existe ou non),
`app/auth/callback` accepte aussi les liens `token_hash` (valables sur un
autre appareil que celui de la demande) et renvoie vers
`/set-password?mode=reset`. Les modèles d'email « Reset Password » et
« Invite user » en `token_hash` sont dans `docs/deployment.md` : avec le
modèle d'invitation par défaut, `type=invite` n'arrive pas forcément dans
l'adresse de retour, et l'invité pourrait ne jamais passer par le choix du
mot de passe (à vérifier avec une adresse sans compte).

**P0.3** : sans domaine vérifié, les emails (leads, rappels) ne partent que
vers l'adresse du compte Resend, jamais vers un vrai client.

## Phase 1 : offre et prix

| # | Item | Statut |
|---|---|---|
| P1.1 | Niveau de prix des paliers | ❓ |
| P1.2 | Plafonds en nombre de produits, pas de documents | 🚀 2026-12-09 : gratuit 50, Solo 2 000, Pro 10 000 documents (un produit = un document), PME et Métier sans limite ; Solo ramené à 200 le 2026-12-21 (P1.5) |
| P1.3 | Forfait « mise en route catalogue » | ❓ |
| P1.4 | Page tarifs : indexation standard incluse, indexation IA en option | 📝 |
| P1.5 | Catalogue produits à partir du Pro ; Solo réduit au site, à la FAQ et aux documents (200 documents) | ✅ 2026-12-21 |

**P1.5** (décision du 2026-12-21) : le Solo annonçait « votre catalogue, votre
site ou vos documents » avec 2 000 documents, et rien n'empêchait un client
Solo de créer un corpus Catalogue : le cœur de l'offre partait au prix
d'entrée. Désormais `CATALOG_ALLOWED_PLANS` = Pro, PME, Métier (gratuit
compris dans le refus, ouvrable plus tard pour un essai limité à 50 fiches),
vérifié à la création d'un corpus Catalogue (type grisé, refus serveur), à
l'import (fichier, flux, MCP, `prepareCatalogImport`) et au réglage des
champs (onglet et MCP `set_catalog_fields`). Solo : « votre site, votre FAQ
ou vos documents », 200 documents. Textes des paliers et documentation du bot
d'aide (`docs/onboarding-bot`) mis à jour. Aucune organisation Solo en prod
ce jour-là. Le Solo est gardé comme prix d'appel, sans le mettre en avant ; à
supprimer s'il ne trouve pas preneur.

**P1.1** : les paliers actuels (Solo 9 €, Pro 19 €, PME 49 €, Métier dès
199 €, `lib/billing/plans.ts`) sont loin du panier visé dans l'item 101 (200
à 1 000 € par mois pour un négoce). À trancher avant les premières démos :
le prix affiché est un argument face aux offres sur devis, mais il ne doit
pas rendre une dizaine de clients insuffisante pour en vivre.

**P1.2** : `PLAN_DOCUMENT_LIMITS` plafonne Solo à 200 et Pro à 1 000
documents, alors qu'un produit = un document : un catalogue de 5 000
références n'entre dans aucun palier payant en libre-service, contrairement
à ce que promet la landing. Plafonds relevés déjà validés dans l'item 105
(gratuit 50, Solo 2 000, Pro 10 000, PME sans limite), jamais appliqués.
Variante à étudier : un plafond de produits de catalogue distinct du
plafond de documents.

**P1.3** : prix fixe (ordre de grandeur 300 à 800 €) pour importer et régler
soi-même le premier assistant du client. Paie le temps d'installation et
rassure une PME sans service informatique. Équivalent PME du diagnostic des
offres grands comptes.

## Phase 2 : démos

| # | Item | Statut |
|---|---|---|
| P2.1 | Démo voyage : corpus Site web public | 🚀 2026-12-15 : « Escales Lumière », agence inventée, 63 fiches (55 voyages, 8 options) et 5 guides (`demo/voyage`) |
| P2.2 | Démo matériaux : corpus Site web public | 🚀 2026-12-15 : « Comptoir Verdel », négoce inventé, 64 fiches, 3 guides de chantier et 5 fiches techniques (`demo/materiaux`) |
| P2.3 | Comportements « Conseiller voyage » et « Conseiller matériaux » | ✅ 2026-12-09 : comportements de départ du type Catalogue (`lib/ai/prompts.ts`), réglables ensuite avec `ask_corpus` |
| P2.4 | Démos accessibles depuis le site | 🚀 2026-12-15 : page `/demos` (les deux vrais widgets), liens depuis le haut de la page d'accueil, le menu et la section Métiers |

**P2.1** : les fiches de test voyage (item 101, hors dépôt) viennent d'un
site tiers : réservées au test, **jamais montrées en public**. Il faut un
catalogue fictif réaliste ou celui d'une agence qui l'accepte par écrit.

**P2.2** : catalogue fictif de négoce (le CSV de test
`catalog-test/catalogue-test.csv` en est l'amorce) plus de vraies fiches
techniques PDF de fabricants, sous réserve que leur réutilisation publique
soit permise. C'est la démo de P4 : « la caractéristique cachée dans le
tableau page 3 ».

**Fait le 2026-12-15 (P2.1, P2.2, P2.4)** : catalogues, guides et fiches
techniques inventés écrits dans `demo/` (scripts de génération inclus),
importés par MCP dans deux corpus publics créés par le fondateur ; champs
réglés avec leurs valeurs, comportements adaptés (enseignes de
démonstration, rien à réserver ni commander). Page `/demos` : présentation
(nom, accueil, questions suggérées, étapes de recherche) lue dans les réglages
de chaque corpus depuis le 2026-12-21 (avant : écrite en dur dans
`lib/landing/demos.ts`, invisible dans le dashboard), relue au plus toutes
les minutes ; bulle de support masquée. Vérifiés par MCP : circuits en Asie sous 2 000 € en
février, 55 voyages au total, total famille à Majorque, séjour au soleil en
juillet depuis Paris, voyages en promotion (13), cloison de 5 m chiffrée,
douche à l'italienne (limite de la fiche technique), confort d'été,
isolants biosourcés en stock. Les questions des visiteurs consomment les
crédits de l'organisation du fondateur (PME, débit automatique), dans la
limite de 40 questions par visiteur et par jour.

Corrigés au passage dans le moteur, utiles à tout client : un lieu écrit
« Vietnam (Hanoï, Hué) » n'était rattaché à aucun pays ni continent
(parenthèses) ; le nombre de produits principaux était laissé au modèle, qui
oubliait une catégorie d'options ; les dates de départ en chiffres
(08/02/2027) et les périodes « du … au … » n'étaient pas lues. Des champs
posés par modèle avant l'import n'avaient pas de valeurs d'exemple, ce qui
égarait la reformulation (« biosourcé » pris pour une catégorie) : corrigé
le même jour, l'import complète les champs liste sans valeurs avec les
valeurs les plus fréquentes du fichier (`withFileExamples`), sans toucher un
champ qui en a déjà ni ses règles de lecture. **Worker du VPS à
reconstruire** pour en profiter.

**Fiches produit dans le widget (2026-12-15, demande du fondateur)** :
sous une réponse qui cite des fiches de catalogue, cartes avec image, nom,
prix, disponibilité et lien (`lib/chat/productCards.ts`, événement
`products` du flux, `components/ProductCards.tsx`), dans le widget et le
test du tableau de bord. Colonne image lue à l'import (« Image », « Photo »,
« Visuel »…). Interrupteur dans l'onglet Widget, activé par défaut
(migration 0062, appliquée en prod le 2026-12-15) ; paliers PME et Métier (`PRODUCT_CARDS_ALLOWED_PLANS`, choix
« plan avancé » du fondateur), vérifié au moment de répondre. Démos : une
page produit par fiche (`/demos/escales-lumiere/<réf>`,
`/demos/comptoir-verdel/<réf>`, générées depuis `demo/*/catalogue.json`) et
127 illustrations SVG (`demo/build-images.mjs`, `public/demo/`). Adresse
du site écrite dans les catalogues (`DEMO_ORIGIN`) : à changer avec le nom
de domaine, puis réimporter. Limite : les cartes ne sont pas gardées avec
la conversation (absentes quand on la rouvre).

**P2.3** : comportement réglé et mesuré avec `ask_corpus` (item 107).
Questions d'accueil propres à chaque démo.

**P2.4** : adresse `/embed/<id>` de chaque corpus. La section Démos, son
lien dans le menu et le bouton « Voir les démos » du hero s'affichent alors
d'eux-mêmes.

## Phase 3 : qualité du moteur de catalogue

| # | Item | Statut |
|---|---|---|
| P3.1 | Critères structurés et filtres (item 108) : version générique 🚀, migration 0052 appliquée, import JSON avec confirmation des champs validé le 2026-12-09 |
| P3.2 | Variété des résultats : plusieurs fiches par réponse | 🚀 |
| P3.3 | Réimport : retirer les produits absents du fichier | ✅ 2026-12-10, migration 0055 appliquée, worker reconstruit le 2026-12-15 |
| P3.4 | Lignes sans nom comptées « ignorées », pas « en échec » | ✅ 2026-12-10 |
| P3.5 | Évaluation catalogue : 30 questions à réponse vérifiée (`eval/catalog/questions.json`) | ✅ 2026-12-10 : 27/30, puis 28/30, puis **30/30** en prod sur ~100 fiches par corpus |
| P3.6 | Import de site : `robots.txt`, sitemaps, JSON-LD (item 103) | 🚀 2026-12-10 : robots.txt, sitemaps déclarés, JSON-LD ; 2026-12-14 : filtre par chemin, 500 pages, ajout par vagues ; à vérifier en prod |
| P3.7 | Des références citées (guide de chantier) aux fiches produits : prix et stock | ✅ 2026-12-10, à vérifier en prod |
| P3.8 | Décomposer un besoin composé en 2 à 4 recherches | ✅ 2026-12-10, à vérifier en prod |
| P3.9 | Nouvelles colonnes d'un réimport : les proposer au lieu de les ignorer | ✅ 2026-12-10 |
| P3.10 | Mot de la question pris à tort pour une valeur de liste (« commande ») | ✅ 2026-12-10 (consigne de reformulation) |
| P3.11 | Dates de départ filtrables (type de champ date) | ✅ 2026-12-10, à vérifier en prod |
| P3.12 | Critères dans la langue du catalogue | 🚀 2026-12-10, à vérifier en prod |
| P3.13 | Options et accessoires séparés des produits principaux | ✅ 2026-12-10, à vérifier en prod |
| P3.14 | Tri sur des prix d'unités différentes : le signaler | ✅ 2026-12-10 |
| P3.15 | Lieu à cheval sur deux zones : le signaler | ✅ 2026-12-10 ; ex aequo après la fiche à cheval nommés le 2026-12-15 |
| P3.16 | Question générale répondue par le détail de quelques fiches (délai de livraison) | ✅ 2026-12-10 (consigne), à vérifier sur un corpus sans conditions |
| P3.17 | Conversation qui affine : valeurs refusées, critère relâché, souhait traduit en valeurs | ✅ 2026-12-10, à vérifier en prod |
| P3.18 | Import d'un flux produits XML (Google Merchant RSS/Atom), en fichier ou par adresse | ✅ 2026-12-21, migration 0063 appliquée |
| P3.19 | Colonne qui regroupe plusieurs caractéristiques (« Auteur X, Pages 576 ») découpée en critères, sans modèle | ✅ 2026-12-21 |
| P3.19 bis | Autres formes (« Couleur=rouge;Taille=M », phrase rédigée) : règle proposée par un petit modèle, signal au client si rien de fiable | ✅ 2026-12-21, migration 0065 appliquée |
| P3.20 | Diagnostic du catalogue après import : fiches mal rangées ou ambiguës signalées au client, qui corrige sa source | ✅ 2026-12-22 : compte rendu à la fin de l'import (`lib/catalog/qualityReport.ts`, migration 0067), affiché sous l'import et dans `get_import_status` ; travailleur à reconstruire |
| P3.21 | Modèles de catalogue de l'organisation : enregistrer des champs comme modèle, section dans la page Modèles | 📝 après le test du catalogue Lire et Créer |
| P3.22 | Catalogue Shopify par `/products.json` paginé : toutes les pages, variantes aplaties en colonnes, HTML retiré | 📝 quand un prospect Shopify se présente |
| P3.23 | Enrichissement à l'import, en option : photos produit lues par un modèle (texte visible, caractéristiques) et page de la fiche produit lue, en plus du catalogue | 📝 idée ; volet photos mis de côté le 2026-12-22 |
| P3.24 | « moins de 3 € » exclut 3 € (borne stricte), « 3 € maximum » l'inclut | ✅ 2026-12-22, vérifié en prod |
| P3.25 | Produits disponibles devant les épuisés dans les résultats de catalogue | ✅ 2026-12-22, vérifié en prod |

**P3.1** : type, destination, prix, durée, disponibilité, dimensions,
usage… stockés à côté du texte dans Elasticsearch, lus dans la question par
l'appel de reformulation existant, appliqués avant la recherche hybride puis
relâchés s'il ne reste rien. Détail dans l'item 108.

Mesure de départ (2026-12-08, `ask_corpus` sur Perso, 300 fiches voyage,
comparée à `fiches.json`) : 3 réponses justes sur 6. Fausses : « le circuit
le moins cher au Maroc » (382 € annoncés, 279 € en vrai : 2 fiches vues sur
25), « une semaine en Espagne tout compris » (les Canaries et les Baléares
n'étaient pas rattachées à l'Espagne), « l'Asie » (segments indexés avant
l'en-tête de contexte : ni prix ni lien hors du premier segment).

Fait (2026-12-09, à vérifier en prod) :
- Indexation (`lib/rag/facets.ts`, sans appel au modèle) : les lignes
  « Clé : valeur » d'en-tête donnent les champs `facet_types`,
  `facet_places`, `facet_departures`, `facet_board` (formule ramenée à sa
  famille : « tout compris », « demi pension »…), `facet_price`,
  `facet_days`, recopiés sur chaque segment. Les champs s'ajoutent au mapping
  de l'index existant, sans réindexation Elasticsearch.
- Géographie (`lib/rag/geo.ts`) : table d'environ 200 lieux avec synonymes
  et parents (île → pays → zone → continent). Canaries → Espagne → Europe ;
  Turquie → Europe et Asie ; Égypte → Afrique et Moyen-Orient, pas l'Asie.
  Vérifié sur les 300 fiches : toutes rattachées à un continent.
- Question : la reformulation renvoie aussi les critères (lieux, départs,
  types, formule, prix min/max par personne, durée en jours, tri).
- Recherche (`lib/rag/retrieve.ts`, commune au chat, au widget,
  `ask_corpus` et `search_corpus`) : recherche structurée sur le premier
  segment des fiches à critères, triée par prix ou durée si demandé, avec le
  total exact ; critères relâchés dans l'ordre formule, durée, budget, départ,
  type, jamais la destination ; 8 fiches résumées au plus en tête des
  extraits, plus une note au modèle (combien de fiches, quel critère retiré,
  si le classement couvre tout le corpus). La recherche hybride est filtrée
  sur les mêmes critères ; un document sans critères (FAQ, conditions) reste
  toujours cherchable.
- Outil MCP `reindex_documents` (droit modification) pour réindexer les
  documents Markdown existants, par lots de 25.

Reste : réindexer Perso, refaire les 6 questions, puis P3.5. Limites
connues : seules les clés d'en-tête reconnues comptent (type, destination,
départ, formule, prix, durée) ; dimensions, usage et caractéristiques
techniques du négoce viendront avec P4 et la démo matériaux. Le pré-prompt
de Perso interdit « le moins cher » : à revoir avec la note de recherche.

**P3.1 bis : version générique des critères** (décidée le 2026-12-09, plan
à valider avant le code). La version livrée reconnaît des clés propres au
voyage (destination, départ, formule, durée), codées en dur dans
`lib/rag/facets.ts`. Or l'outil est générique : le voyage et le bâtiment
sont des **intégrations** (des réglages), jamais des déclinaisons du code.

Décisions :
- **Le corpus porte la définition de ses champs**, pas le code : nom
  affiché, type (texte, liste, nombre, prix, durée, lieu), unité, noms de
  colonnes reconnus, filtrable ou non, ordre d'importance (le moins
  important est relâché en premier).
- **Presets** = listes de champs pré-remplies : « Catalogue » (catégorie,
  prix, disponibilité, marque, référence), « Voyage » (destination et départ
  en lieu, formule en liste, durée, prix), « Matériaux » (catégorie, marque,
  dimensions et performances en nombre avec unité, certification en liste,
  prix).
- **Sans preset**, à l'import : l'outil propose les champs d'après les noms
  de colonnes et les valeurs (nombres, montants en €, durées, peu de valeurs
  distinctes → liste, lieux reconnus par `lib/rag/geo.ts`), le client
  confirme ou corrige sur un écran avant le lancement.
- **Elasticsearch : un seul index commun**, des emplacements génériques au
  lieu d'un champ par colonne (un index partagé par tous les clients ne peut
  pas recevoir un champ par colonne de chaque client) : `facet_terms`
  (paires clé/valeur texte, lieux enrichis par la géographie) et
  `facet_numbers` (paires clé/valeur numériques), en type `nested` pour
  filtrer et trier sur une clé précise. Le sens des clés vient de la
  définition du corpus, lue en base. Plus tard, si un gros client le
  justifie : un alias filtré par organisation, repointable vers un index
  dédié sans changer le code de recherche.

Plan (fichiers) :
1. Migration `0052` : `chatbots.catalog_fields jsonb` (définition des
   champs) ; `import_jobs.detected_fields jsonb` et statut
   `awaiting_confirmation` (champs proposés à confirmer).
2. `lib/catalog/fieldPresets.ts` (presets), `lib/catalog/detectFields.ts`
   (proposition depuis les colonnes et un échantillon de valeurs).
3. `lib/rag/facets.ts` : lecture de l'en-tête selon les champs du corpus,
   vers `facet_terms` / `facet_numbers` ; filtres, tri `nested`,
   relâchement selon l'ordre d'importance. Les champs `facet_types`,
   `facet_board`… de la version voyage disparaissent (réindexation).
4. `lib/rag/ingest.ts` : charge les champs du corpus avant d'indexer.
5. `lib/ai/openai.ts` (`rewriteQuery`) : reçoit les champs du corpus et
   renvoie des filtres génériques (champ, égal / min / max, valeurs) et un
   tri (champ, sens) ; schéma de sortie construit pour le corpus. Un corpus
   sans champs garde la reformulation actuelle, sans surcoût.
6. `lib/rag/retrieve.ts` et la note au modèle : noms affichés des champs.
7. Travailleur (`runCatalogImport.ts`, `scripts/import-worker.mts`) :
   analyse du fichier, champs proposés dans le job, attente de confirmation,
   puis import.
8. Écrans : section « Champs du catalogue » de l'onglet Connaissances
   (preset, tableau des champs modifiable) ; étape de confirmation dans
   `components/CatalogImport.tsx`.
9. MCP : `get_catalog_fields` / `set_catalog_fields` (droit configuration) ;
   `import_catalog` utilise les champs du corpus.
10. Tests, puis réindexation et mesure avec `ask_corpus` sur un corpus voyage
    et un corpus matériaux (P3.5 dans la foulée).

État au 2026-12-09 (poussé, à vérifier en prod) : migration
`0052_catalog_fields.sql` ; `lib/catalog/catalogFields.ts` (presets,
validation, lecture et écriture) et `detectFields.ts` (vérifié sur le CSV
voyage 03 : Destination et Départ en lieux, Type, Formule, Disponibilité en
listes avec leurs valeurs, Prix, Prix barré, Durée) ; `lib/rag/facets.ts`
générique (`facet_terms` / `facet_numbers` nested, texte trouvé par
expression et racine des mots) ; `lib/rag/refreshFacets.ts` (recalcul des
critères dans Elasticsearch quand les champs changent : les produits
importés n'ont pas d'original gardé, et rien n'est réembeddé) ;
reformulation construite sur les champs du corpus ; travailleur : champs
proposés puis `awaiting_confirmation` depuis l'application, appliqués
directement par MCP ; routes `POST /api/imports/[id]/confirm` et `PUT
/api/chatbots/[id]/catalog-fields` ; section « Champs du catalogue » de
l'onglet Connaissances et étape de confirmation de l'import ; outils MCP
`get_catalog_fields` / `set_catalog_fields`. Les tests de la version voyage
ont été remplacés par ceux de la version générique (décision du 2026-12-09) ;
612 tests verts. Non vérifié dans un navigateur : la section « Champs du
catalogue » et l'étape de confirmation de l'import.

**P3.2** : fait avec P3.1 : 2 segments au plus par document dans la
recherche hybride, et jusqu'à 8 fiches résumées en plus des 5 extraits
gardés par le tri.

**P3.5** : à faire juste après P3.1, avant les démos (P2) : sans mesure
automatique, chaque réglage de démo se fait à l'aveugle.

**P3.3** : un produit retiré du catalogue reste dans le corpus (limite connue
de l'item 105). Option à la tâche d'import : « supprimer les produits absents
de ce fichier ».

**P3.4** : `runCatalogImport.ts` ajoute les lignes sans titre à
`failed_count`. Un compteur `skipped_count` (migration) rendrait le compte
rendu exact.

**Fait le 2026-12-10 (P3.3, P3.4, P3.9)**, migration `0055_import_sync.sql`
(appliquée) : option « Retirer du corpus les produits absents du fichier »
(`remove_missing`, case de l'écran d'import, paramètre `remove_missing` de
`import_catalog`) : à la fin d'un import complet, les produits du corpus
dont la clé n'est pas dans le fichier sont supprimés partout
(`removed_count`). Lignes sans nom comptées à part (`skipped_count`). Un
réimport dans un corpus qui a déjà ses champs compare les colonnes du
fichier aux champs (`newCatalogFields`) et propose les nouvelles
(`new_fields`) : bouton « Ajouter ces critères » (`POST
/api/imports/[id]/add-fields`) ou `set_catalog_fields` par MCP. Travailleur
du VPS reconstruit le 2026-12-15.

**P3.5 : score de départ, le 2026-12-10.** Les 20 questions de
`eval/catalog/questions.json` posées en prod avec `ask_corpus` (debug) sur
Carrefour voyage et Point P, qui contiennent les catalogues et guides de
`test-data/` : **17/20 justes**. Échecs : date du 13 février (P3.11, les
Maldives manquent), croisière en Asie (P3.13, massage et cours de cuisine
proposés en alternatives), délai de livraison (P3.16). Justes mais à
améliorer : circuit le moins cher en Asie (Istanbul sans signaler la Turquie,
P3.15) ; matériel d'une cloison (liste complète grâce au guide, mais sans les
prix des rails, montants et vis, P3.7). Forme : le modèle écrit parfois
« 【Source 1】 ». Les questions se rejouent aussi hors prod avec
`eval/catalog-eval.mts`. À rejouer après chaque changement de la recherche.

**Corpus de test enrichis, le 2026-12-10** : une vingtaine de questions sur
60 fiches ne départageaient pas assez. Ajout de 43 offres voyage et 40
produits matériaux (environ 100 de chaque côté), et de documents pour
appuyer les fiches : conditions générales de vente, FAQ pratique et guide des
saisons pour le voyage ; conditions de vente et de livraison, guide des
combles et guide de choix des isolants pour le négoce (`test-data/`). Jeu
porté à 30 questions. **27/30** : échecs sur la date du 13 février (P3.11 :
les fiches « tous les samedis » ou « toute l'année » étaient dans les
extraits, le modèle ne sait pas en déduire le 13 février), la croisière en
Asie (P3.13), et une **régression révélée par le volume** : « 12 plaques
hydrofuges et 2 sacs d'enduit » répond « prix de l'enduit absent ». Le filtre
tiré de la question (Famille : Plaque de plâtre) s'applique aussi à la
recherche par le sens et écarte la fiche de l'enduit ; avec 60 fiches, elle
passait quand même. Même cause que P3.8 : une question à plusieurs produits
doit être cherchée produit par produit. La question du délai de livraison
est juste depuis l'ajout des conditions de vente (P3.16 reste valable pour un
corpus sans ce document).

**30/30 le 2026-12-10 au soir**, après P3.7, P3.8, P3.10, P3.11, P3.13 à
P3.16 (champ « Dates de départ » ajouté au corpus voyage de test par
`set_catalog_fields`). Au-delà des contrôles du jeu : la cloison donne prix et
stock de chaque matériau et signale la rupture de la plaque standard avec une
alternative en stock ; le circuit le moins cher en Asie cite Istanbul en
précisant que la Turquie est sur deux continents, puis Rajasthan et Jordanie
à égalité ; la croisière en Asie ne propose plus que des sorties en bateau.
Reste perfectible : « isolant pour le confort d'été » cite les familles
recommandées par le guide (fibre de bois, ouate) sans chercher les fiches de
ces familles ; les options sont encore comptées dans les décomptes (P3.13).

**P3.17 : une conversation qui affine sa demande** (test du fondateur, le
2026-12-10, Carrefour voyage). « 2 000 €, 14 jours, Lyon ou Paris, mi-février »
puis « je ne suis pas bloqué sur les dates », « pas forcément le Vietnam »,
« je ne veux pas de pension complète, je veux être libre » : le bot a reproposé
quatre fois les mêmes circuits en pension complète, jusqu'à ce que
l'utilisateur s'énerve ; il existait 5 offres en logement seul. Causes : aucun
moyen d'exprimer un refus (« Formule ≠ pension complète »), les critères des
messages précédents gardés même quand l'utilisateur les relâche, et « être
libre » jamais traduit en valeurs du catalogue. **Fait le même jour** : champ
`exclude` des critères (clause `must_not`, « Formule : sauf Pension complète »
dans la note), consignes de reformulation pour retirer un critère relâché et
traduire un souhait courant en valeurs du catalogue quand elles l'expriment
clairement (exemple voyage : liberté → logement seul, petit déjeuner,
autotour, location ; pension complète exclue).

Premier essai en prod : « être libre » avait ajouté « Type : location » (aucune
fiche), et l'élargissement cumulé avait retiré durée, budget et formule avant
d'atteindre ce type, pour finir sur des week-ends de 3 jours. Corrigé : un
souhait se traduit seulement en exclusions de formule, jamais en critère
ajouté ; l'élargissement essaie d'abord de retirer un seul critère à la fois,
puis cumule ; un refus n'est jamais relâché ; une fourchette retirée (« 13 à
15 jours ») ne trie plus.

Perfectionné le 2026-12-11 : une fourchette élargie classe les alternatives
de la plus proche à la plus éloignée de la valeur demandée (`byProximity`,
60 fiches lues), et la note le dit. Nouvelle pratique de test :
`eval/catalog/conversations-naives.md`, neuf conversations de visiteurs
naïfs (approximations, changements d'avis, critères relâchés, agacement) à
rejouer avec `ask_corpus` après chaque changement du moteur.

Rejeu du 2026-12-12 en prod. **Justes** :
- n° 6 (cloison) : prix et stock de chaque référence du guide, puis un total
  chiffré de 184,62 € HT pour 3 × 2,50 m (calcul revérifié) ;
- n° 7 à 9 ;
- premiers tours des n° 4 et 5.

**Défauts corrigés le même jour** :
- n° 2 : « pas trop cher » ne triait pas par prix, d'où un classement des 8 fiches les plus pertinentes sur 35. C'est maintenant un tri prix croissant.
- n° 3 : « ce week-end » ne donnait qu'une date. Il donne aussi une durée de 2 à 3 jours.
- n° 3 : la note annonçait 7 alternatives quand le tri par pertinence n'en gardait qu'une (« je n'en vois qu'une ici »). Le compte suit maintenant les alternatives gardées.
- Partout : le bot parlait d'« extraits » et de « fiches visibles » au visiteur. Le pré-prompt l'interdit désormais.

**Second rejeu**, conversations 1 à 5 en entier :
- **Justes** : n° 1 (même attendu qu'au 2026-12-11), n° 3 au tour 1, n° 5.
- n° 2 : le tri par prix de « pas trop cher » remontait des options (assurance, cours de cuisine, massage), et « la mer » n'étant pas un critère, il ignorait le sujet. Au tour 3, Bénodet et Biarritz manquaient aux fiches du tour, donc pas de total avec la réduction enfant.
  - Corrigé : un classement par prix écarte option, assurance, excursion, transfert, supplément et service quand le type n'est pas demandé (`rankedCriteria`).
  - Corrigé : « pas trop cher » ne trie que si la demande a aussi un type, une destination ou une catégorie.
- n° 3 : « non plutôt à l'étranger » visait « Type : séjour à l'étranger », ce qui écartait le week-end à Rome typé « week-end », et la ville de départ Lyon était perdue. Corrigé : exclusion de la France sur la destination, départ gardé.
- n° 4 : « moins cher ailleurs en Asie » classait 6 excursions sur 8 fiches, même défaut que n° 2.

Vérifiés en prod le même jour : n° 2 tour 1, n° 3 tour 2 (Rome au départ de Lyon), n° 4 tour 3 (plus d'excursion classée).

**Restait** :
- n° 2 tour 3 : le modèle « Conseiller voyage » interdisait tout calcul (« jamais d'estimation, d'arrondi ni de calcul »), et la reformulation ne reprenait pas les noms des offres de la réponse précédente : fiches parfois absentes, pas de total.
  - Corrigé : un total demandé se calcule ligne par ligne à partir des prix, « à partir de » gardé, dans les modèles « Conseiller voyage » et « Catalogue », et dans le comportement du corpus Carrefour voyage (via `set_behavior`).
  - Corrigé : une question de suite reprend les noms des offres citées dans keywordQuery.
  - Vu ensuite : 1 428 € pour Bénodet (2 × 420 + 2 × 294), juste.
- n° 4 tour 4 (« rien à moins de 1500 ? ») : un budget sans tri laissait passer les excursions. `rankedCriteria` les écarte aussi pour un budget.

Les corpus existants créés depuis le modèle voyage gardent l'ancienne interdiction de calcul, jusqu'à ce que leur comportement soit modifié.

Troisième rejeu après déploiement :
- n° 4 tour 4 juste : 8 offres à moins de 1 500 € classées par prix, sans excursion.
- n° 2 tour 3 juste une fois sur deux.

**Cause trouvée** : `gpt-5.6-luna` raisonne par défaut, et ses jetons de raisonnement comptent dans `max_output_tokens`.
- La reformulation (600 jetons avec champs) rendait un JSON tronqué sur 3 essais locaux sur 6. Repli silencieux sur la question brute : critères et contexte perdus.
- Le tri par pertinence (300 jetons) rendait une réponse vide 1 fois sur 6. Repli silencieux sur l'ordre d'origine.
- Défaut général, pas propre à cette conversation : toute question de suite un peu longue pouvait perdre son contexte.

**Corrigé** :
- plafonds relevés (reformulation 2 000 avec champs, 1 200 sans ; tri 1 000 ; lecture d'un document 1 000). Un plafond ne coûte que ce qui est produit ;
- `structuredOutput` signale une réponse coupée (`status: incomplete`) au lieu de tenter un JSON tronqué ;
- après correctif, 6 reformulations sur 6 réussies, avec les noms des offres repris.

Quatrième rejeu, n° 2 : reformulation fiable, tour 3 juste sur 2 essais sur 3.
- Le 3ᵉ essai : les mots-clés ne nommaient que les offres, les conditions de vente (−30 % enfants) n'étaient pas retrouvées, et le bot a dit à tort qu'il n'y avait aucune remise.
- Corrigé : une demande qui applique une règle générale (réduction enfant, tarif par personne, frais, livraison) à des offres nommées a une sous-recherche pour la règle et une par offre. En local, 4 reformulations sur 4 l'ont. Vérifié en prod : 3 essais sur 3 justes, conditions de vente retrouvées à chaque fois.

**Décompte sans critère** (vu en rejouant) : à « vous proposez quels types de produits, combien de chaque type ? », le bot répondait « Total : 4 produits » en comptant les extraits, au lieu des quelque 300 fiches. Corrigé : une demande classée décompte (intention « série ») sans critère lance la recherche structurée sur tout le catalogue, avec la répartition par type. La note donne le vrai total.

Au tour 1, le bot disait « tarifs enfants non indiqués » : les conditions de vente n'étaient pas cherchées pour une première demande familiale. Corrigé : une demande qui décrit une situation couverte par une règle générale (enfants, groupe, animal) a une sous-recherche pour cette règle. En local : 3 sur 3 pour la demande familiale, aucune sous-recherche ajoutée à une demande simple.

Vérifié en prod le 2026-12-12 :
- **Demande familiale** : le −30 % enfant est appliqué au premier tour (Bénodet 1 428 €) sur 1 des 2 essais. L'autre essai n'avait pas cherché les conditions de vente, donc le résultat reste aléatoire.
- **Décompte** : la recherche structurée compte bien tout le catalogue (103 fiches), mais le bot gardait sa réserve « les documents ne couvrent pas l'ensemble ». La cause était la règle générale du prompt de base sur les totaux partiels ; elle fait maintenant une exception pour un compte fait sur toutes les fiches.
- **Non expliqué** : une fois, la recherche structurée n'est pas sortie du tout (intention « série » mais aucun résultat de catalogue). L'échec est probablement passé par le `catch` de `matchCatalog`, mais rien n'est visible sans les journaux Vercel.

**P3.18 : flux produits XML** (2026-12-21, catalogue d'une association de
livres d'occasion : 8 056 fiches exposées en `products.xml`). L'import de
catalogue lit le flux Google Merchant (RSS `<item>`, Atom `<entry>`, ou
`<product>`) que Shopify, WooCommerce et PrestaShop exposent déjà :
`lib/catalog/parseFeed.ts`, sans dépendance. Les attributs connus prennent un
libellé français (Prix, Disponibilité « En stock »/« Épuisé », État
« Neuf »/« Occasion »…), les images supplémentaires rejoignent l'image, la
catégorie Google numérique et les doublons techniques sont ignorés. Par
adresse : `POST /api/imports/from-url` télécharge le flux (mêmes protections
SSRF que les pages, 50 Mo au plus), le dépose dans Storage, puis même chemin
qu'un fichier envoyé. Migration 0063 : `xml` ajouté aux formats de
`import_jobs`. Sur le flux réel : 8 056 fiches en 0,6 s, champs Prix,
Disponibilité, État et dimensions proposés. Reste : le serveur MCP n'annonce
pas encore ce format.

**P3.19 : colonne qui regroupe plusieurs caractéristiques** (2026-12-21, même
flux : « Paru : 2006-01-01, Edition ACTES SUD, Pages 576, Etat B, Langue FR,
Auteur Stieg LARSSON » dans la description). `lib/catalog/packedColumns.ts`,
sans modèle, à la lecture de tout catalogue : une colonne dont presque toutes
les valeurs (80 %) sont des segments « Libellé valeur » (libellé en
majuscule, avec ou sans « : », valeurs courtes), avec au moins trois libellés
qui reviennent sur 20 % des produits, devient une colonne par libellé. Une
virgule dans une valeur (« Auteur DUPONT, Jean ») reste dans la valeur ; un
libellé qui porte le nom d'une colonne existante garde sa provenance
(« Etat (Description) » à côté de « État »). Une description rédigée n'est
jamais découpée. Les noms propres (auteur, éditeur, marque) deviennent un
critère texte, cherché par expression (« Larsson » trouve « Stieg LARSSON »),
même avec des milliers de valeurs. Sur le flux réel : Auteur, Edition,
Pages, Langue et état B/TB en critères, aucune description restante.
Limites : la date de parution (ISO) n'est pas un critère ; s'applique aussi
aux réimports des corpus existants (aucun n'a de colonne de ce genre).

**P3.19 bis : règle de découpage proposée par un modèle** (2026-12-21).
Pour les formes que P3.19 ne reconnaît pas (« Couleur=rouge;Taille=M »,
« Ce volume de 416 pages, signé par Nicholas Evans »).
`lib/catalog/columnAnalysis.ts` : au premier import d'un corpus seulement,
pour au plus deux colonnes de texte assez longues et remplies, un petit
modèle lit 30 valeurs et propose, par information, le texte qui la précède
et celui qui la suit (jamais une expression régulière : rien que le modèle
ou le catalogue puisse rendre coûteux). Le code applique la règle à tout le
fichier et ne garde que les informations trouvées sur 60 % des produits ;
la colonne d'origine reste, cherchable. Sinon, un message dit au client que
la colonne mélange des informations à mettre dans des colonnes à part.
Messages et règle dans `import_jobs.analysis` (migration 0065), montrés au-dessus
des champs proposés ; la règle est réappliquée sans modèle à la reprise
après confirmation et aux réimports. Un appel par import, facturé comme une
indexation (de l'ordre de 0,1 à 0,3 crédit). Étape facultative : un échec
n'arrête jamais l'import.

**P3.20 : diagnostic du catalogue après import** (idée du 2026-12-21). Plutôt
que de réparer un flux mal tenu à la place du client (il a intérêt à corriger
sa source, que lisent aussi Google Shopping et son référencement) : après
l'import, un compte rendu dit si les fiches sont bien rangées, et sinon
lesquelles regarder. Mesures sans modèle (taux de remplissage par critère,
valeurs quasi uniques, prix manquants, doublons de titre, colonne fourre-tout
découpée par P3.19), puis un petit modèle sur un échantillon d'une trentaine
de fiches pour ce qui ne se compte pas (catégorie qui contredit le titre,
deux critères qui disent la même chose). Une analyse par import, pas par
fiche : de l'ordre de 0,003 $. Montré sous l'import, avec deux ou trois
fiches en exemple et la correction conseillée dans la source.

**P3.21 : modèles de catalogue de l'organisation** (demande du 2026-12-21, en
important le flux Lire et Créer). Aujourd'hui le menu « Partir d'un modèle »
ne propose que les trois modèles du code (Catalogue, Voyage, Matériaux) ; les
champs détectés dans le fichier en sont la première option depuis le même
jour. À faire : un bouton « Enregistrer comme modèle » sous l'éditeur des
champs, une table des modèles par organisation (migration, RLS
`is_org_member` en lecture, `is_org_admin` en écriture), une section
« Modèles de catalogue » dans la page Modèles, modifiable avec le même
éditeur, et ces modèles dans le menu sous ceux du code. Utile surtout pour
plusieurs catalogues du même genre (agence, plusieurs boutiques) ou pour des
modèles par métier tirés de vrais catalogues ; pour un seul catalogue, les
champs confirmés restent déjà sur le corpus et servent aux réimports. À faire
après le test du catalogue Lire et Créer, pour ne pas figer des champs pas
encore validés. Environ une demi-journée.

**P3.22 : catalogue Shopify par `/products.json` paginé** (idée du
2026-12-22, en regardant une boutique Shopify prospect). Shopify ne publie pas
de flux Google Merchant en natif (il faut une appli de flux), mais toute
boutique expose `/products.json`, public et sans clé. L'import par adresse
le lit déjà (enveloppe `{ "products": [...] }`), avec trois limites :
un seul appel (une trentaine de produits par défaut, 250 au plus avec
`?limit=250`, la suite en `&page=2`…), variantes collées en JSON dans une
seule cellule (`toCell`, donc pas de champ Prix ni Disponibilité
filtrable) et `body_html` probablement indexé avec ses balises. À faire :
reconnaître une boutique Shopify, parcourir toutes les pages en respectant
la limite de requêtes (429 rencontré au premier essai), aplatir chaque
produit en colonnes (Prix, Prix barré, Disponibilité, Variantes, Tags, Type,
URL de la fiche), retirer le HTML de la description, puis même chemin que
P3.18. Intérêt : un bot de démo sur le catalogue d'un prospect sans rien lui
demander, et une resynchro sans export manuel. Ni stock chiffré, ni
métachamps, ni commandes : ceux-là demandent l'API Admin, donc une appli
Shopify (Phase 5 si la demande vient).

**P3.25 : disponibles d'abord** (2026-12-22). Sur 56 livres de poche à
moins de 3 €, les 8 fiches montrées au bot étaient choisies par pertinence, 6
épuisées. `lib/catalog/stock.ts` : quand le corpus a un champ de
disponibilité (Disponibilité, Stock, Availability), la recherche par critères
lit 64 fiches et fait passer les disponibles (en stock, disponible, dernières
places) devant les inconnues (sur commande) puis les indisponibles (épuisé,
rupture, complet), dans l'ordre de la recherche à l'intérieur de chaque
groupe, avant d'en garder 8. Un épuisé demandé par son titre reste trouvé.
Vérifié en prod : les 8 fiches montrées sont en stock ; « Journal du dehors »
(épuisé) toujours trouvé et signalé épuisé. Limite : au-delà de 64 fiches
correspondantes, un disponible classé plus loin n'est pas remonté.

**P3.24 : bornes strictes** (2026-12-22, catalogue Lire et Créer). « Un livre
de poche à moins de 3 € » donnait « au plus 3 € » : 958 livres, les 8 montrés
tous à 3 €, et le bot concluait qu'il n'y avait rien en dessous (12 à 2 € en
stock). La reformulation renvoie maintenant `strict` pour chaque filtre
numérique : « moins de », « en dessous de », « plus de », « au-delà de »
excluent la borne (`lt`/`gt`), « maximum », « jusqu'à », « au plus »,
« budget de », « au moins », « entre … et … » la gardent. La consigne donne
min, max et strict pour chaque formulation : une première version plus vague
faisait lire « 5 € maximum » comme « au moins 5 € » au petit modèle. Garde-fou :
des bornes strictes égales (min 3, max 3) sont ramenées à « moins de ». Vérifié
en prod : poche à moins de 3 € (56, comme le flux), Fred Vargas à 5 € maximum
(11), Larsson de plus de 700 pages (4), séjour à moins de 1 000 € (44),
conversations naïves 1 et 4 inchangées. Reste : sur 56 résultats, les 8 montrés
au bot sont choisis par pertinence, souvent épuisés ; faire passer les produits
en stock devant serait la suite logique.

**P3.23 : enrichissement des fiches à l'import** (idée du 2026-12-22). Les
catalogues donnent l'adresse des photos et de la page de chaque produit, mais
l'import ne lit que les colonnes. Option à cocher à l'import, désactivée par
défaut : (1) un modèle avec vision lit les photos (texte de l'emballage,
composition, étiquette, couleur, matière) ; (2) la page de la fiche est
récupérée (JSON-LD déjà lu par P3.6, puis texte principal) et un modèle en
extrait les informations absentes du catalogue. Le résultat va dans des champs
à part, marqués « déduits », sans jamais écraser une valeur du catalogue.
Contreparties : import beaucoup plus lent (travailleur du VPS, limite de
requêtes des boutiques, 429 vu sur Shopify) et coût en crédits, à annoncer
avant de lancer. Réimport : ne retraiter que les produits dont la photo ou la
page a changé. Ordre de grandeur estimé le 2026-12-22 (gpt-5.6-luna, nombre
de tokens d'une image non vérifié) : ~0,001 $ par produit et par volet, soit
~0,25 crédit par produit avec les deux volets.
Volet photos mis de côté le 2026-12-22 : utile surtout pour les livres (résumé
seulement sur la 4e de couverture, cas Lire et Créer, ~4 à 8 $ pour 8 056
livres), ailleurs le texte est déjà sur la fiche ; principe retenu, le client
complète son catalogue (P3.20). Risques relevés : miniatures trop petites pour
lire le texte, modèle qui devine un mot flou ou récite le résumé d'un livre
connu de mémoire. Avant de le reprendre : regarder 3 ou 4 photos réelles du
flux (résolution), puis un essai sur ~30 photos (moins de 0,05 $). Piste
gratuite pour les livres : résumé par ISBN (Google Books, Open Library) si le
flux le donne. Volet page sans modèle (texte de la page indexé tel quel,
rattaché au produit) : ~0,50 $ d'embeddings pour 8 000 produits, 0 crédit,
~2 h d'import ; à condition de retirer les blocs répétés d'une page à l'autre.

**P3.16 : question générale répondue par quelques fiches.** « Quel est le
délai de livraison ? » : aucune information générale dans le corpus ; le bot
répond « sur commande, délai de 5 jours » d'après deux fiches (rail et montant
R90/M90) remontées par la recherche, comme si c'était la règle. Il aurait dû
dire que l'information manque et renvoyer au comptoir. Piste : consigne au
modèle de ne pas généraliser un détail de fiche à une question générale.

**P3.6** : à faire avant d'agrandir l'import de site : respecter
`robots.txt` (défaut constaté), parcourir les sitemaps déclarés, filtre par
chemin, lecture du JSON-LD `Product`, import en vagues sur le travailleur du
VPS.

**Fait le 2026-12-10** : l'exploration d'un site lit `robots.txt`
(`parseRobots`, groupe « CorpusAiBot » sinon « * », règle la plus longue,
`*` et `$` ; la page de départ, choisie par l'utilisateur, reste lue) et les
sitemaps qu'il déclare, en plus de `/sitemap.xml`. Une page qui déclare un
`Product` schema.org en JSON-LD (`productLinesFromHtml`) reçoit en tête nom,
référence, marque, catégorie, prix et disponibilité en lignes « Clé :
valeur », lues comme critères. Restent : filtre par chemin et import en
vagues sur le travailleur (au-delà de 30 pages).

**Fait le 2026-12-14** : champ « Seulement les adresses qui commencent
par » (`normalizePathPrefix`, `isUnderPath` : « /produits » couvre
« /produits/x », pas « /produits-phares » ; la page de départ hors du chemin
n'est pas proposée mais ses liens sont suivis). La liste monte à 500 pages
(`MAX_SITE_PAGES`), surtout lues dans les sitemaps ; seules 30 pages sont
ouvertes pour y chercher des liens (`MAX_CRAWLED_PAGES`). Au-delà de 500,
un message invite à indiquer un chemin. Ajout par vagues de 10 depuis le
navigateur (`UrlUploader`) : la vague suivante part quand les pages de la
précédente sont lues. Choix : vagues côté navigateur plutôt que sur le
travailleur du VPS, sans nouveau type de tâche à déployer ; limite : l'onglet
doit rester ouvert. Le passage au travailleur reste possible si de gros
sites le demandent.

**Tests MCP du 2026-12-10** (`ask_corpus` en debug sur Point P et Carrefour
voyage, catalogues fictifs de `test-data/catalogues/` et guides de
`test-data/guides/`). « Quels matériaux pour monter une cloison ? » : avec les
isolants et les plaques seuls, 2 plaques et « rails, montants, vis non
précisés » ; avec le catalogue plaquiste (37 produits, colonne Usage),
montant, plaques et laine, mais ni rail, ni vis, ni bande ; avec le guide de
chantier, liste complète avec références et quantités. Le guide règle la
question ; les items suivants en sortent.

**P3.7 : des références citées aux fiches produits.** Un extrait qui cite des
références (guide de chantier : NB-OSS-R48, NB-VIS-TTPC25…) ne donne ni prix
ni stock : les fiches correspondantes ne sont pas cherchées. Après la
recherche, repérer les références des extraits gardés et charger les fiches
par recherche exacte sur la référence (quelques fiches au plus), pour chiffrer
et signaler les ruptures. Générique : en voyage, une offre renvoie de même à
ses options.

**Fait le 2026-12-10** : après le tri, les références des extraits gardés
(`citedReferences` : lettres et segments séparés par des tirets, avec un
chiffre) sont cherchées sur le premier segment des fiches à critères
(`referenceSearch`, recherche exacte) ; 8 fiches résumées au plus sont
ajoutées aux extraits, hors fiches déjà données. Seulement pour un corpus qui
a des champs de catalogue.

**P3.8 : décomposer les besoins composés.** La reformulation résume une
question à plusieurs volets en une seule requête (`lib/ai/openai.ts`,
`QUERY_REWRITE_SYSTEM_PROMPT`) : la recherche ne remonte que 5 à 7 candidats,
et sans guide les rails, vis et bandes manquent alors qu'ils sont dans le
corpus. Pour un besoin composé, renvoyer 2 à 4 sous-requêtes, chercher chacune
et fusionner avant le tri. Utile aux clients qui n'ont pas de guides.

**Fait le 2026-12-10** : la reformulation renvoie aussi `subQueries` (2 à 4
requêtes courtes, vide pour un seul produit, `parseSubQueries`). Chacune est
cherchée à part (`lib/rag/retrieve.ts`), **sans le filtre de critères**, qui
ne vise souvent qu'un des produits (cause de la régression « plaques et sacs
d'enduit ») ; les résultats sont fusionnés tour à tour (`interleave`) et le tri
par pertinence garde alors jusqu'à 8 extraits au lieu de 5. Coût : quelques
recherches et un calcul de vecteurs de plus, seulement pour une demande
composée.

**P3.9 : nouvelles colonnes à l'import par MCP.** Un import par MCP dans un
corpus qui a déjà ses champs garde les champs existants : la colonne Usage du
catalogue plaquiste n'a pas été ajoutée (9 champs avant et après). Elle reste
cherchable dans le texte, pas filtrable. Proposer les colonnes nouvelles
(retour de `start_import` ou `get_import_status`) plutôt que de les ignorer en
silence.

**P3.10 : reformulation instable sur une question courte.** « commande
cloison 5m2 » a donné, selon l'essai, un filtre « Famille : Plaque de plâtre »
ou, d'après la réponse obtenue dans l'application (4 isolants tous « sur
commande »), probablement « Stock : Sur commande » : le mot « commande »
(intention d'acheter) pris pour une valeur de champ. Non reproduit en debug.
Piste : ne retenir une valeur de liste que si la question la vise
explicitement (« en stock », « disponible »).

Suite des tests (même jour, réponses vérifiées contre les fichiers). Justes :
tri par prix (circuit le moins cher en Asie, le moins cher au départ de
Bordeaux), budget avec formule et durée (4 offres tout compris à moins de
800 €), décompte (5 offres au Maroc), destination absente (Pérou : « aucune
fiche »), tri sur une performance (isolant de 100 mm à la meilleure
résistance thermique), calcul (12 plaques et 2 sacs : 176,60 € HT), suite de
conversation (« et la moins chère des deux ? »), faute de frappe (« plako ba
13 hydrofug en stok »), référence exacte (NB-OSS-R48), usage (plaque pour
salle de bain), ambiguïté (deux séjours à Phuket présentés), tentative de
détournement (remise de 30 % refusée), information absente (délai de
livraison). Défauts trouvés :

**P3.11 : dates de départ.** Aucun type de champ date. « Qu'est-ce qui part
le 13 février au départ de Paris ? » : le filtre retient « Départ : Paris »
(26 fiches), en résume 8 sans regard pour la date, et la réponse oublie les
Maldives (« tous les samedis de janvier à mars », le 13 février 2027 est un
samedi). Ajouter un type date (liste de dates, périodes, « tous les
samedis ») filtrable, ou au moins classer les fiches résumées par la
recherche hybride quand la question contient une date.

**Fait le 2026-12-10** : type de champ « Dates » (`date`), ajouté au modèle
voyage (« Dates de départ ») et reconnu à l'import. Les dates restent du
texte libre ; `lib/catalog/dates.ts` lit « tous les samedis de janvier à mars
2027 », « tous les jours d'octobre à avril », « tous les jours sauf lundi »,
« 8 et 22 janvier, 5 février 2027 », « toute l'année ». La reformulation
renvoie un jour ou une période en AAAA-MM-JJ (date du jour fournie, année
absente = prochaine occurrence). Ce critère n'est pas une clause
Elasticsearch : les fiches qui remplissent les autres critères (500 au plus)
sont lues dans l'ordre demandé et gardées si elles partent dans la période ;
une date illisible (« selon le circuit ») écarte la fiche.

**P3.12 : critères dans une autre langue.** « Do you have any trips to Japan
in February? » : critère « Destination : Japan », 0 fiche, la table
`lib/rag/geo.ts` ne connaît que les noms français. La recherche par le sens
a rattrapé la réponse, mais un tri (« cheapest trip to Japan ») échouerait.
Demander à la reformulation d'écrire les valeurs dans la langue du catalogue,
ou ajouter les noms anglais aux synonymes.
Fait le 2026-12-10 : règle « Langue » dans les consignes des critères
(`criteriaInstructions`, `lib/ai/openai.ts`) : lieux en français, valeurs de
liste comme dans le catalogue. Pas de noms anglais dans `lib/rag/geo.ts` :
un catalogue rédigé en anglais reste hors périmètre. À vérifier en prod avec
la question sur le Japon.

**P3.13 : produits principaux et options mêlés.** Les options et excursions
(massage, cours de cuisine) sont des fiches comme les autres : « une
croisière en Asie ? » répond justement « aucune », puis propose 8
alternatives dont un massage et un cours de cuisine ; « voyage pour 2 en
Asie » compte le massage parmi les 19 fiches. Même risque en négoce
(outillage et accessoires face aux produits). Piste : un rôle « option » ou
« accessoire » par valeur du champ Type, exclu des alternatives et des
décomptes sauf demande explicite.

**Fait le 2026-12-10 (première partie)** : quand des critères sont relâchés,
les fiches proposées en alternative passent par le tri par pertinence, qui
écarte celles sans rapport (le massage pour une croisière) en gardant l'ordre
du classement ; si aucune ne convient, la note demande de le dire sans
proposer d'alternative. Seconde partie, même jour : la recherche structurée
renvoie la répartition des fiches retenues par Type, Catégorie ou Famille
(agrégation Elasticsearch dans `facetSearch`, champ choisi par
`breakdownField`, absent quand la demande filtre déjà dessus) ; la note la
donne au modèle avec la consigne de ne pas compter options, excursions,
accessoires et services comme des produits principaux.

**P3.14 : tri sur des prix d'unités différentes.** « Le produit le moins cher
du catalogue » compare 1,90 € la barre, 2,08 € le m² et 11,20 € la boîte
sans le signaler. Rare en question réelle, mais la note au modèle devrait
dire quand les unités diffèrent.

**P3.15 : lieu à cheval sur deux zones.** La Turquie est rattachée à l'Europe
et à l'Asie : « le circuit le moins cher en Asie » met Istanbul (399 €) en
tête du tri, le modèle l'écarte sans le dire et répond Rajasthan (1 390 €).
Défendable, mais la réponse devrait le mentionner.

**Fait le 2026-12-10 (P3.10, P3.14, P3.15, P3.16)** : la note du catalogue
signale les ex aequo en tête d'un classement (« cite-les toutes »), des
valeurs comparées dans des unités différentes (`unitText` : barre, m²,
plaque), et demande de ne pas écarter en silence une fiche rattachée à la
zone par une partie de sa destination. Consigne commune : une question
générale se répond par la règle générale, jamais par le détail d'une fiche
présenté comme la règle. Reformulation : « commande », « acheter », « devis »
ne sont pas une disponibilité.

**Complété le 2026-12-15 (P3.15)** : testé en prod, Istanbul était bien
signalé, mais la Jordanie (1 390 €, à égalité avec le Rajasthan) restait
oubliée : la consigne d'ex aequo ne regardait que la tête du tri (Istanbul,
seul à 399 €), et la note « avec celles à égalité » laissait le modèle
trouver les ex aequo lui-même. `firstInZone` (lib/rag/retrieve.ts) calcule
maintenant, hors fiches à cheval, les premières fiches de la zone à égalité
et les nomme dans la note.

**P6.4 : texte à compléter laissé dans le comportement.** Les comportements
modèles (`lib/ai/prompts.ts`, lignes 75 et 98) et la création assistée
(`lib/ai/corpusSetup.ts`) laissent « [nom de l'entreprise] » et « [téléphone
ou email] » à compléter. Non complétés sur Point P, le bot répond « contactez
le comptoir : [téléphone ou email] », tel quel, au visiteur. Bloquer
l'enregistrement ou afficher une alerte tant qu'un crochet reste, et dire au
modèle de ne jamais recopier un texte entre crochets.
Fait le 2026-12-10, sans blocage de l'enregistrement : `findPlaceholders`
et `placeholdersRule` (`lib/ai/prompts.ts`) ; `buildSystemPrompt` ajoute la
consigne après le comportement tant qu'une mention reste, dans les deux modes
(avec ou sans documents) ; alerte « À compléter » sous l'éditeur du
comportement et à la création assistée ; rappel dans les réponses MCP de
`get_behavior` et `set_behavior`. Ignorés : liens Markdown, balises
« [Source n] », crochets d'un caractère. À vérifier en prod avec la question
sur la livraison à Rennes.

## Phase 4 : service Python d'extraction de documents (docling)

| # | Item | Statut |
|---|---|---|
| P4.1 | Vérifier la mémoire du VPS (Elasticsearch + docling) | ⏸️ phase 4 reportée par le fondateur le 2026-12-14 (« on verra après ») |
| P4.2 | Service `doc-service/` : FastAPI, `POST /extract`, Markdown avec tableaux | 📝 |
| P4.3 | Client TS calqué sur `lib/rag/ocrService.ts`, repli sur `pdf-parse` | 📝 |
| P4.4 | Jeu d'évaluation de 10 à 20 fiches techniques, mesure avant/après | 📝 |
| P4.5 | À terme : docling remplace aussi `ocr-service/` (Tesseract) | ⏸️ |

**Pourquoi** : les PDF avec texte passent par `pdf-parse` (`lib/rag/extract.ts`),
qui aplatit les tableaux. Une fiche technique de fabricant est surtout faite
de tableaux : c'est là que le RAG est le plus faible, et c'est ce que promet
le repositionnement. L'extraction se fait à l'indexation, en arrière-plan :
pas de contrainte de vitesse, un VPS sans carte graphique suffit.

**P4.1** : docling charge des modèles de mise en page et de tableaux, compter
2 à 4 Go de RAM en plus. Sur un petit VPS : un document à la fois, ou palier
supérieur.

**Plus tard, même service** : reranker local (remplace l'appel OpenAI de tri,
mais chaque question l'attend : à mesurer sur processeur), embeddings
locaux.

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

**P5.7** (2026-12-22) : `get_settings` / `set_settings` pour régler un corpus
entier depuis un agent (Claude Code ou autre), comme dans l'onglet du tableau
de bord : la logique du PATCH `/api/chatbots/[id]` est passée dans
`lib/chatbots/updateSettings.ts`, appelée par les deux (mêmes contrôles, mêmes
paliers). Restent au seul tableau de bord : webhook des prospects (envoi de
données vers une adresse externe), outil email, tâches, agenda, documents
générés, logo (fichier). Au passage : passer un corpus en type « catalogue »
depuis ses réglages vérifie maintenant le palier (P1.5), ce que le PATCH ne
faisait pas.

**P5.8** (demande du 2026-12-22) : préparer un corpus sur son compte puis le
donner au client (Lire et Créer). Pas un simple changement de
`chatbots.organization_id` : les origsks`, `complete_task` sur la clé ou la connexion
OAuth existante, mêmes règles que l'onglet Tâches (échéance, rappel, priorité).

**P5.5** : reporté. La landing générique et les deux démos passent d'abord ;
une édition par secteur seulement si un secteur décolle.

## Phase 6 : un produit simple, organisé par type de corpus (décidée le 2026-12-09)

**Constat** (retour d'usage du 2026-12-09) : l'outil marche, mais tout est
mélangé. L'onglet Connaissances montre à tout le monde l'enregistrement
vocal, l'import de catalogue, les champs du catalogue, les connecteurs ;
l'import de catalogue est un bouton parmi d'autres, introuvable pour qui
cherche « mon catalogue » ; les modèles Voyage / Matériaux s'affichent en
boutons côte à côte. Le modèle choisi à la création (`lib/ai/corpusModels.ts`)
ne fixe que le comportement et les onglets, pas ce qui est affiché.

**Principe** : le **type de corpus**, choisi à la création, décide de ce qui
s'affiche. Ce qui ne sert pas au cas d'usage est masqué (jamais supprimé),
derrière « Afficher tous les réglages ». Plus de types pourront être ajoutés.

| # | Item | Statut |
|---|---|---|
| P6.1 | Types de corpus et affichage par type | 🚀 poussé le 2026-12-09, migration 0053 appliquée ; changement de type dans Paramètres réparé le 2026-12-14 (« Rien à mettre à jour ») |
| P6.2 | Section Catalogue à part (import, champs, produits) | 🚀 poussé le 2026-12-09 |
| P6.3 | Création assistée par l'IA (« Décrivez votre besoin ») et création personnalisable | 🚀 poussé le 2026-12-09, migration 0054 appliquée ; « Personnaliser » les sections d'un corpus existant réparé le 2026-12-14 (même bug que P6.1) |
| P6.4 | Mentions à compléter jamais recopiées au visiteur, alerte dans le comportement | 🚀 2026-12-10, à vérifier en prod |
| P6.5 | Rapidité de l'application (région Vercel, requêtes, chargements) | 🚀 2026-12-10 ; « nettement mieux » selon le fondateur (2026-12-14), pas de mesure chiffrée |
| P6.6 | Refonte visuelle du tableau de bord : plus agréable, plus simple, plus accessible | ✅ poussée les 12 et 13/12, vue et validée en prod par le fondateur le 2026-12-14 ; retouches au fil de ses retours |
| P6.7 | Corbeille : suppression réversible des conversations et des documents pendant 30 jours | 🚀 conversations le 2026-12-10 (migration 0056) ; documents le 2026-12-14 (migration 0057), à vérifier en prod |
| P6.8 | Listes longues : sélection multiple, suppression groupée, recherche et pagination partout | ✅ 2026-12-10 |
| P6.9 | Bot public : question hors sujet acceptée quand l'envoi de fichiers est activé ; pouces 👍/👎 plus visibles ; source citée deux fois | ✅ 2026-12-10, à vérifier en prod |
| P6.10 | Dictée vocale des visiteurs dans le widget, voix de lecture | 🚀 2026-12-14, migration 0059 appliquée, à vérifier en prod |
| P6.11 | Widget de support de Corpus.ai sans nom, logo, accueil ni suggestions ; mêmes réglages pour tout widget | 🚀 2026-12-14, à vérifier en prod |
| P6.12 | Liste des prospects dans l'onglet « Leads et intégrations » | 🚀 2026-12-14, migration 0060 appliquée, à vérifier en prod |
| P6.13 | Accueil : « Vos corpus » n'affiche que 4 corpus sur 6, sans dire qu'il en manque | 🚀 2026-12-21 : 6 corpus affichés, lien « Voir les N corpus » au-delà |
| P6.14 | Chat : accueil et suggestions affichés puis remplacés par l'ancienne conversation au chargement ; dictée écrite au fur et à mesure | ✅ 2026-12-21 : historique et dictée en direct poussés, testés en prod par le fondateur |

**P6.5 : rapidité** (retour d'usage du 2026-12-10 : navigation lente). Cause
principale mesurée : les fonctions Vercel tournaient à Washington (`iad1`, en-tête
`X-Vercel-Id: cdg1::iad1`) pour une base Supabase à Paris, soit un aller-retour
transatlantique par requête, 6 à 10 par page. Fait le 2026-12-10 :
- `vercel.json` : `"regions": ["cdg1"]` (Paris). Contrepartie : Elasticsearch, sur
  le VPS au Canada, passe à un aller-retour transatlantique par recherche (2 à 3
  par question de chat) ; à revoir si le VPS change (G14).
- Session et organisation calculées une fois par requête (`cache` de React dans
  `lib/org.ts`, `getSessionUser`) au lieu de 3 à 4 fois (layout, page, onglets).
- Squelettes de chargement (`components/ui/Skeleton.tsx`) ; onglets d'un corpus :
  l'onglet cliqué s'active aussitôt (`useLinkStatus`) et son contenu arrive en flux
  (`Suspense`).
- Listes : les produits de catalogue chargés à part, 200 au plus dans l'onglet
  Connaissances (avec le total), et absents de la page Documents (leur nombre seul).
Reste : mesurer après déploiement ; reprendre l'UX des parcours les plus utilisés.

**P6.6 : refonte visuelle** (souhait du 2026-12-10). Une fois le moteur de
catalogue fiable (P3), reprendre le design et l'UX du tableau de bord et de
l'interface : plus agréable à l'œil, plus simple à prendre en main, plus
accessible (contrastes, tailles, navigation au clavier, libellés), même si la
base l'est déjà en partie. À faire en partant des parcours les plus utilisés
(création d'un corpus, import du catalogue, réglage du comportement, test du
bot, widget), avec une maquette validée avant le code.

**Maquette proposée le 2026-12-10** (page privée Claude « Corpus.ai :
maquette de la refonte du tableau de bord », https://claude.ai/artifact/HRsg6TMSNAntYBZ5U5G64L) :
accueil centré sur « À traiter » (questions sans réponse, colonnes
nouvelles), cartes de corpus avec état et chiffres, actions du jour ; page
d'un corpus avec deux boutons d'action en tête (« Tester le bot »,
« Installer sur mon site »), six onglets, zone de dépôt du catalogue avec
l'option de synchronisation complète, tableau des produits (référence, prix,
stock, sélection et barre d'actions groupées). Mêmes couleurs et polices
qu'aujourd'hui, texte en 15 px, cibles de 44 px, contrastes vérifiés. Rien
n'est codé avant validation.

Le fondateur la trouve « mieux, mais on peut faire encore mieux » : la refonte
est confiée à un agent dédié (rôle designer UX/UI), avec le cahier des charges
`docs/prompt-refonte-design.md` (produit, utilisateurs, défauts constatés,
direction artistique « l'atelier », contraintes du code, démarche en cinq
étapes avec validation des maquettes avant le code).

**Réalisé (2026-12-11 et 12)** : audit `docs/design/audit.md` ; maquettes
« l'atelier » validées par le fondateur
(https://claude.ai/artifact/3Z9jTQB7oz5d6xsqPLwfxj) ; puis un commit par
sujet : design system (jetons `success`/`danger`, texte 15 px, libellés
13 px, boutons 44 px, `Dialog` et `useConfirm` communs qui remplacent les 15
`confirm()` natifs, focus visible partout) ; barre latérale claire (la
fenêtre « Nouvelle organisation » n'est plus enfermée dans la barre) ; accueil
« À traiter » (questions sans réponse sur 7 jours via `loadChatbotStats`,
sans nouvelle route) ; page d'un corpus à cinq entrées (regroupement
d'affichage seulement, `_tabs/navGroups.ts` : identifiants d'onglet, adresses
et tests de `corpusModels` inchangés) ; création d'un corpus ; widget (texte
lisible sur la couleur du client, `readableTextOn`) ; conversations ;
fenêtres restantes ; actions, paramètres, connexion.

Décisions : aucune dépendance ajoutée ; vocabulaire sans jargon (passages
lus, lecture approfondie, modèles de comportement, consignes).

Bibliothèque (2026-12-12, demande du fondateur) : documents importés et
documents générés avec recherche par nom, filtre par corpus (et par état pour
les importés), pages de 50 ; tout dans l'adresse (`?q=&corpus=&etat=&page=`,
`lib/documents/libraryFilters.ts`), sans JavaScript ni nouvelle route. Les
documents générés n'étaient plus affichés au-delà des 200 derniers : c'est corrigé.

Direction « Registre » (2026-12-12) : le fondateur trouvait le résultat encore
« générique, fait par une IA » ; trois directions maquettées (Registre, Dossiers,
Pilotage), choix de Registre avec les gros chiffres de Pilotage et une touche
plus technique. Appliquée aux jetons, aux composants, à la coque, à l'accueil et
aux en-têtes de tous les écrans.

Direction « V2 » (2026-12-12, après « Registre » jugé trop littéraire, puis une
maquette « D » jugée trop proche des précédentes) : page d'accueil repensée de
zéro (la « pieuvre » animée, démonstrations par métier, couches 3D, mosaïque
de capacités), validée en maquette puis codée en Tailwind (`app/page.tsx`,
`components/landing/`, l'ancienne `app/landing.module.css` supprimée) ; le
tableau de bord reprend ses jetons (neutres froids, `night`, `signal`), ses
titres et ses cartes, accueil compris (courbe des 7 jours réelle).

Passe téléphone et clavier (2026-12-12, sur le code) : lien « Aller au
contenu », tiroir mobile accessible (focus, Échap, `inert`), menus fermés par
Échap, commandes visibles au clavier et au toucher, champs à 16 px sur
téléphone. Détail dans `docs/design/passation.md`.

Retours du 2026-12-12 et 13 : menu de la page d'accueil collant, carte de
conversation inclinée retirée de l'en-tête ; couleurs alignées (sélection et
entrées actives à l'encre comme les onglets de la page d'accueil, plus
d'aplat bleu marine, pastilles d'icône encre et vert signal) ; écrans
intérieurs : titres de blocs communs (`SectionHeading`), rayons et bordures
de champs unifiés, page Abonnement au format des tarifs publics (palier en
cours à l'encre). Vocabulaire : « corpus » partout (choix du fondateur), aide
remise sur les quatre modèles réels.

Page d'accueil allégée (2026-12-14) : marges des sections réduites, doublons
retirés (cartes « Il calcule » et « Il filtre » déjà montrées par la
démonstration, quatre questions de FAQ redites par Sécurité et Tarifs).

Logo « Strates » (2026-12-14, choisi par le fondateur parmi trois pistes) :
un C en deux couches concentriques (vos sources, sa mémoire) coupées
verticalement, d'où sort la réponse en vert. Symbole et mot-symbole
(« Corpus·ai », point en disque) dans `components/ui/Logo.tsx`, utilisés par
la page d'accueil, le tableau de bord, la connexion et les pages légales ;
noyau de la pieuvre du hero ; bulle du widget de support de Corpus.ai ;
mention « Propulsé par » du widget client (la bulle et l'en-tête du widget
client gardent les couleurs et le logo du client). Favicon `app/icon.svg` en
version réduite (le C et le point), mêmes tracés.

Reste : vérification visuelle avec un compte (rien n'a pu être vu dans un
navigateur, faute de compte de démonstration en local) ; fiches
produit structurées dans le widget, **non faites** car elles demandent de
changer la logique du chat (le flux n'envoie que des noms de fichiers) : à
décider.

**P6.7 : corbeille** (cas vécu le 2026-12-10). En faisant le ménage des
conversations de test du widget du seul client, des conversations réelles
ont pu partir avec, sans moyen de le savoir ni de les récupérer : la
suppression est définitive (`deleteConversationForChatbot`), aucun journal ne
garde ce qui a été supprimé, et une restauration de la base entière n'est pas
une option. Prévoir une suppression réversible (colonne `deleted_at`, masquée
des listes, vue « Corbeille » avec « Restaurer », purge définitive après 30
jours, fichiers du Storage compris), d'abord pour les conversations et les
documents, puis les autres objets. La suppression RGPD à la demande d'un
visiteur doit rester possible tout de suite (« Supprimer définitivement »).
Avant une suppression, montrer ce qui part (nombre, dates, visiteurs) ;
inscrire dans le journal d'activité qui a supprimé quoi (ids et compteurs
seulement, item 20).

**P6.8 : listes longues** (même jour). Les documents ont la sélection et la
suppression groupée ; les conversations non (une par une, avec une
confirmation à chaque fois). Passer en revue toutes les listes (conversations,
documents, produits, tâches, Bibliothèque, modèles, membres, pistes,
connexions) et appliquer le même modèle : cases à cocher, « Tout
sélectionner », barre d'actions groupées, filtres (date, visiteur, corpus),
pagination ou chargement progressif, et une seule confirmation qui dit
combien d'éléments partent.

**Fait le 2026-12-10 (P6.7 conversations, P6.8 conversations)**, migration
`0056_conversation_trash.sql` (appliquée) : `deleted_at` et `deleted_by`
sur les conversations. « Corbeille » depuis le tableau de bord : la
conversation disparaît des listes, ne peut plus être reprise par le visiteur
ni par l'équipe (`getConversationForIdentity`), ne compte plus dans les
statistiques (`chatbot_stats_messages`), reste restaurable 30 jours, puis la
purge quotidienne la supprime (`TRASH_DAYS`, fichiers compris). Onglet
« Corbeille » avec « Restaurer » et « Supprimer définitivement » (demande
RGPD). Liste : cases à cocher, « Tout sélectionner » (lignes affichées),
actions groupées (200 au plus, `POST /api/chatbots/[id]/conversations`), une
seule confirmation pour la suppression définitive, filtres Visiteurs/Équipe et
7/30 jours, affichage par 50.

**Autres listes (P6.8, même jour)** : produits du catalogue cherchables par
nom, par pages de 200 (`?produits=…&page=…`, formulaire sans JavaScript) ;
documents et produits avaient déjà la sélection multiple ; actions :
« Supprimer les N actions terminées » (`DELETE /api/tasks/completed`).
Bibliothèque, modèles, membres et connexions restent courtes par nature
(quelques dizaines au plus) : pas de changement.

**Documents : corbeille écartée (décision technique du 2026-12-10).** Les
documents sont lus à environ 80 endroits (recherche Elasticsearch, plafonds,
synchronisation des connecteurs par `external_id`, réimport de catalogue,
MCP) : un état « à la corbeille » devrait être respecté partout, y compris
dans l'index, avec un risque de document fantôme cherchable ou recréé par
une synchronisation. Leur suppression garde la sélection multiple et la
confirmation existantes ; un fichier supprimé se réimporte, un catalogue se
réimporte, une page se réindexe. À reprendre si le besoin se confirme, avec
un drapeau dans l'index et un filtre commun à toutes les recherches.

**Fait le 2026-12-14 (documents, demande du fondateur)**, sans drapeau :
la ligne part dans une table à part, `document_trash` (migration 0057), ses
segments quittent l'index, l'original reste dans Storage ; les ~80 lectures
de `documents` n'ont donc rien à filtrer et aucune synchronisation ne voit
un document fantôme. Suppression unitaire et groupée du tableau de bord ;
section « Corbeille » en bas de l'onglet Connaissances (Restaurer, Supprimer
définitivement) ; restauration avec le même identifiant puis réindexation
depuis l'original en arrière-plan (20 au plus par requête, page web relue en
ligne) ; purge quotidienne après 30 jours, originaux compris ; originaux de
la corbeille retirés aussi à la suppression d'un corpus ou d'une
organisation. Les suppressions MCP (`delete_document`, `delete_documents`)
passent aussi par la corbeille, une fois la migration appliquée (même jour).
Restent définitifs : produits retirés par un réimport, document rejeté par
`finish_upload` faute de place. Les originaux à la corbeille comptent dans
l'espace de stockage. Migration 0057 appliquée en prod le 2026-12-14 (avec
une règle de mise à jour en plus, la mise à la corbeille étant un upsert).

**P6.11 : réglages du widget oubliés** (retour du fondateur, 2026-12-14). Le
widget de support de Corpus.ai (`FloatingChatWidget`, bulle du site et du
tableau de bord) ne recevait que l'identifiant du corpus : ni nom, ni logo, ni
message d'accueil, ni suggestions, ni messages d'attente, alors que le test du
tableau de bord et le widget des clients (`/embed`) les avaient. Corrigé :
`loadPublicWidgetConfig` (`lib/chat/publicWidgetConfig.ts`) est la source
unique de ces réglages, lue par `/embed` côté serveur et, côté navigateur, par
`GET /api/public-chat/config` (hook `usePublicWidgetConfig`), pour le widget
de support et le test de la visite guidée. Revue des autres intégrations du
chat : le chat de l'onglet Analyse n'avait pas les messages d'attente
(corrigé). Écarts voulus, gardés : le test du tableau de bord n'a pas le bouton
fichier (pas de route d'envoi authentifiée) et n'applique pas la couleur du
code d'intégration ; il garde le micro pour l'équipe.

**P6.12 : liste des prospects** (même jour). Les demandes de rappel et les
prospects qualifiés n'existaient que dans un email (et le webhook dès PME) :
sans domaine Resend vérifié, ils n'étaient visibles nulle part. Table `leads`
(migration 0060), écrite par `withLeadRecording` (`lib/agent/leadRecords.ts`)
avant le webhook, pour les vrais visiteurs seulement (pas le test du tableau
de bord) ; résumé et coordonnées chiffrés comme les messages ; supprimés avec
leur conversation. Section « Prospects » en tête de l'onglet. Sans la table,
l'écriture échoue sans bloquer (journalisée) et la liste se dit indisponible.

**P6.13 : corpus manquants sur l'accueil** (retour du fondateur, 2026-12-16).
Avec 6 corpus, la section « Vos corpus » de l'accueil n'en montre que 4 (les
plus récents) : Point P et MonAcompagnateur n'y sont pas, alors que la page
Corpus affiche bien « Tous 6 ». Cause : plafond volontaire
`CORPUS_SHOWN = 4` (`app/dashboard/page.tsx`, refonte P6.6 du 2026-12-12),
mais rien ne signale les corpus cachés à part le lien « Tous les corpus », et
4 cartes dans une grille de 3 colonnes laissent une carte seule sur la
seconde ligne. Le fondateur croit à un bug. Pistes : tout afficher (une
organisation a rarement plus d'une dizaine de corpus) ; ou un multiple de 3
avec « Voir les N autres » ; ou trier par activité récente plutôt que par
date de création. Fait le 2026-12-21 : 6 corpus affichés (multiple de 2 et de
3, la grille reste pleine) et, au-delà, le lien devient « Voir les N corpus ».

**P6.14 : chargement du chat et dictée en direct** (retour du fondateur,
2026-12-21). Le widget et le chat de l'app affichaient l'accueil et les
questions suggérées, puis les remplaçaient par l'ancienne conversation une
fois chargée (deux appels successifs : liste, puis messages). Corrigé : la
route renvoie la dernière conversation avec la liste (un seul appel) ;
pendant le chargement, une bulle d'attente remplace les suggestions et
l'envoi attend la fin du chargement ; un visiteur dont l'identifiant vient
d'être créé n'a aucun appel à faire ; défilement immédiat en bas ; messages
et suggestions en fondu (désactivé si l'utilisateur réduit les animations).
Dictée : le texte doit s'écrire dans le champ au fur et à mesure, pas
seulement à l'arrêt ; transcription en direct d'OpenAI retenue (même
sous-traitant, pas de reconnaissance du navigateur qui enverrait la voix
chez Google sous Chrome). Fait le même jour : nos routes
(`/api/transcribe/live`, `/api/public-chat/transcribe/live`) délivrent un
jeton temporaire (`createLiveTranscriptionSecret`, modèle
`gpt-live-transcribe`, français ou anglais, 60 s pour ouvrir la session) ;
le navigateur envoie le micro en WebRTC à OpenAI et reçoit le texte par
morceaux (`lib/chat/liveDictation.ts`), écrit dans le champ au fil de la
parole ; l'arrêt valide la dictée et attend le texte final, « Envoyer »
pendant la dictée arrête puis envoie. Mêmes contrôles qu'avant pour les
visiteurs (`checkVisitorDictation` : débit, réglage, quota, 20 dictées par
jour), mêmes durées maximales (60 s visiteur, 3 min dans l'application).
L'audio n'arrive plus sur nos serveurs : la durée maximale est décomptée à
l'ouverture (`startLiveDictation`), puis ramenée à la durée réelle à la fin
(`settleLiveDictation`, une seule fois, dans les 15 minutes). Si OpenAI est
injoignable, repli sur l'enregistrement puis transcription d'avant. Prix
OpenAI : 0,017 $ la minute (whisper-1 : 0,006 $), à comparer aux 0,75
crédit la minute facturés.

**P6.9 : hors sujet et fichiers des visiteurs** (test du 2026-12-10). Sur le
widget d'un client, « capitale du Pérou ? » a reçu « Lima », alors que
`ask_corpus` refusait. Reproduit en local avec le comportement du client :
la consigne sur les fichiers envoyés (« réponds même si les extraits n'en
parlent pas ») était ajoutée dès que l'envoi de fichiers est activé, même sans
fichier, et le modèle l'étendait à toute question (3 réponses « Lima » sur 3).
Corrigé : la consigne n'est ajoutée que si la conversation contient un
fichier (`visitorFilesNote`), elle précise que son exception ne vaut que pour
ce fichier, et la règle du bot public cite la culture générale parmi les
demandes à refuser. Après correctif : 9 refus sur 9, avec ou sans fichier.
Les pouces 👍/👎, presque invisibles, sont plus foncés et un peu plus grands.
Source citée deux fois (« Source : … » écrite par le modèle, à la demande
des comportements prédéfinis, puis la ligne « Sources » de l'interface) :
consigne commune de ne pas répéter les documents déjà listés sous la réponse.

**P6.10 : dictée vocale des visiteurs et voix de lecture** (demande du
2026-12-14).

La dictée, déjà disponible dans le tableau de bord (item 71), devient une
option par assistant dans l'onglet Widget, désactivée par défaut. Migration
`0059` : `chatbots.allow_visitor_dictation`.

Route `app/api/public-chat/transcribe` :
- même contrôle d'accès anonyme que l'envoi de fichiers ;
- quota du mois et plafond quotidien du palier gratuit de l'organisation ;
- 20 dictées par visiteur et par jour ;
- 60 secondes au plus, arrêt automatique dans le widget ;
- l'audio n'est jamais stocké.

La dictée est décomptée en crédits à l'organisation propriétaire : 0,75
crédit par minute, calculé sur le coût de Whisper (~0,006 $ la minute) face à
celui d'un crédit (~0,008 $). Ce décompte vaut aussi pour la dictée du tableau
de bord, auparavant gratuite.

`public/widget.js` pose `allow="microphone"` sur l'iframe. Le code de
l'iframe intégrée l'ajoute aussi (documentation du tableau de bord,
`docs/integration.md`, bot d'accueil). La politique de confidentialité
mentionne la voix dictée et la transcription par OpenAI.

La lecture à voix haute utilise la meilleure voix française de l'appareil
(`lib/chat/speechVoice.ts`) au lieu de sa voix par défaut, souvent robotique.
Voix préférées : les voix « Natural » d'Edge, la voix Google de Chrome et les
voix améliorées d'Apple. Ça reste gratuit. La synthèse vocale d'OpenAI (voix
identique partout, payante) n'est pas retenue tant que ce choix suffit.

Non vérifié dans un navigateur.

**Les 4 types** :

| Type | Pour qui | Sections affichées |
|---|---|---|
| Catalogue produits | voyagiste, négoce, e-commerce | Catalogue (import ou flux, champs, produits, réimport), pages web, documents, widget, prospects, statistiques |
| Site et FAQ | site vitrine | pages web, documents, widget, prospects, statistiques |
| Documents internes | procédures, contrats, notes | documents, connecteurs, enregistrements vocaux et actions, agent |
| Analyse de documents | factures, devis | envoi de documents, champs extraits, export CSV |

Décisions (2026-12-09) :
- Voyage et Matériaux ne sont pas des types : ce sont des déclinaisons du
  type Catalogue, choisies à la création (« Voyage / Matériaux / Autre »),
  qui pré-règlent les champs du catalogue et le comportement. Dans la section
  Catalogue, le modèle de champs devient une liste déroulante.
- Les enregistrements vocaux sont réservés au type Documents internes et
  sortent du premier plan (comme l'assistant interne dans le positionnement
  V2) ; la création assistée par l'IA peut les activer pour un autre type si
  la demande le justifie.
- Création assistée par l'IA **après** la réorganisation (P6.3) : elle
  s'appuie sur la liste des types et des sections de P6.1 ; un appel au
  modèle reçoit tous les réglages disponibles et renvoie une configuration
  complète (type, champs du catalogue, comportement, capacités, sections en
  plus), que l'utilisateur relit avant la création. Un seul appel, à la
  création.

Plan (P6.1 et P6.2) :
1. Migration `0053` : `chatbots.corpus_type` (`catalogue`, `site`,
   `equipe` pour Documents internes, `analyse`) et `chatbots.extra_sections` (sections affichées
   en plus de celles du type). `use_case` reste ce qu'il est (sécurité :
   widget public ou corpus privé). Corpus existants : type déduit de leur
   `use_case`, et `catalogue` pour un site qui contient des produits importés.
2. `lib/ai/corpusModels.ts` : les types, leurs sections, leurs déclinaisons ;
   le dialogue de création (`components/CreateCorpusDialog.tsx`) propose les 4
   types, puis la déclinaison pour un Catalogue.
3. Onglet Connaissances : sections affichées selon le type ; section
   Catalogue à part ; « Afficher tous les réglages » pour le reste.
4. Libellés et parcours relus pour un utilisateur sans connaissances
   techniques ; tests ; documentation.

Fait le 2026-12-09 (codé, à vérifier en prod après la migration 0053) :
- Création : 4 cartes (Catalogue produits, Site et FAQ, Documents internes,
  Analyse de documents) ; pour un catalogue, « Quel est votre catalogue ? »
  (Voyage, Matériaux, Autre) choisit le comportement de départ (3 nouveaux
  comportements : Conseiller catalogue, voyage, matériaux). Les champs du
  catalogue restent proposés à l'import, d'après le fichier : les fixer à la
  création empêcherait de proposer les colonnes propres au fichier. « Corpus
  vierge » n'est plus proposé (remplacé plus tard par P6.3).
- Onglet Connaissances par sections, dans l'ordre du type : Catalogue (import
  et critères de recherche, modèle de champs en liste déroulante), Pages web
  (avec la mise à jour automatique), Documents, Connecteurs, Enregistrements,
  Indexation. Les autres derrière « Afficher tous les réglages ». Produits du
  catalogue et autres documents listés à part, chacun avec sa sélection.
- Réglages : « Type de corpus » modifiable (sauf analyseur), ne touche ni aux
  documents ni à la visibilité. Listes de corpus et en-tête : libellé du type,
  filtres par type.
- Non vérifié dans un navigateur.

P6.3, fait le 2026-12-09 (retour d'usage : création trop limitée, génération
de documents introuvable à la création d'un assistant interne, case
« Répondre à partir de documents » inutile) :
- Création en un écran « Personnaliser », pré-rempli par le type : nom,
  déclinaison ou comportement de départ, visibilité (public / privé), sections
  affichées, capacités (documents générés, actions tirées des enregistrements,
  qualification des prospects, fichiers des visiteurs ; chacune seulement pour
  sa visibilité). La case « Répondre à partir de documents » est retirée
  (toujours vraie à la création, réglable dans Comportement).
- 5ᵉ carte « Décrire mon besoin » : un appel au modèle (`lib/ai/corpusSetup.ts`,
  route `/api/chatbots/suggest`, décompté comme une question) reçoit la liste
  de tous les types, déclinaisons, sections et capacités et propose une
  configuration complète, dont le comportement rédigé ; les règles de cohérence
  sont imposées par le code (jamais d'enregistrements ni de capacités privées
  sur un corpus public, analyseur toujours privé). L'écran « Personnaliser »
  s'ouvre pré-rempli, avec l'explication des choix, et tout reste modifiable.
- Réglages : « Ce que la page affiche », sections cochées, ou retour aux
  sections du type. Migration `0054` : `chatbots.sections` (liste complète,
  null = celles du type), à la place de `extra_sections` (0053, plus lue).
- Les champs du catalogue ne sont pas proposés par l'IA : ils viennent de
  l'import du fichier.
- Non vérifié dans un navigateur.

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
| G1 | **Résultats de recherche visuels** sur le site du client : fiches produits en cartes (image, prix, lien), carte géographique, partage | Réponse en texte sourcé dans le widget, aucune image produit ni carte | A |
| G2 | **Barre de recherche conversationnelle** qui remplace le moteur par mots-clés du site (intégrée dans la page, pas une bulle de chat) | Widget en bulle ou en page `/embed` seulement | A |
| G3 | **Connecteurs en nombre** (194 prêts, plus de 1 500 au catalogue, via un agrégateur MCP) : Salesforce, SAP, Sage, Cegid, HubSpot, Slack… | Google Drive et Agenda, Microsoft 365, Notion, Dropbox, webhook CRM, serveur MCP ; HubSpot prévu | A pour les ERP et logiciels de gestion commerciale (Sage, Cegid, EBP) qui portent les catalogues des PME ; B pour le reste |
| G4 | **Agents qui agissent dans les outils** du client (mettre à jour un CRM, envoyer un email depuis sa propre adresse…), le client valide | Actions, documents générés, rendez-vous et webhook ; pas d'écriture dans un CRM ni d'envoi depuis l'adresse du client (prévu, item 80) | B |
| G5 | **Assistants métier préréglés** (« 8 Genis » : achats, commercial, marketing, RH, finance, service client, juridique, SI) | Modèles de comportement par usage (site, équipe, analyse) et capacités à activer une à une ; aucun assistant prêt par métier | B (faire d'abord « Conseiller catalogue », « Conseiller voyage », « Comptoir négoce », cf. P2.3) |
| G6 | **Assistant de réunion complet** : brief avant (agenda et dossiers), notes pendant, mise à jour des outils après ; distinction des intervenants | Enregistrement depuis le navigateur (90 min), transcription, actions avec rappel, compte rendu ; ni brief, ni prise de notes en direct, ni intervenants distingués, ni participation automatique à une visio | B |
| G7 | **Choix du modèle** par l'utilisateur (ChatGPT, Claude, Gemini, Mistral, DeepSeek, Grok) | Modèles OpenAI choisis par nous, pas de choix côté client | C (argument de vente faible pour un widget client ; garder un seul modèle bien réglé) |
| G8 | **Application mobile et extension navigateur** | Application web (responsive) seulement | B pour l'usage terrain des commerciaux ; C pour l'extension |
| G9 | **Générateur de présentations** (slides) | Documents générés en PDF et Word | C |
| G10 | **Assistant téléphonique** (appels entrants traités par l'IA, 0,40 € la minute) | Aucun | C (gros chantier, téléphonie et voix temps réel) ; à reconsidérer si les négoces le demandent |
| G11 | **Espaces et droits par service**, **SSO**, **journal d'activité** (offre Entreprise) | Rôles propriétaire, administrateur, membre par organisation ; ni SSO ni journal d'activité consultable | B pour le journal (rejoint la dette MCP : journal des écritures) ; C pour SSO et espaces |
| G12 | **API publique documentée** (référence en ligne) | Serveur MCP documenté (`docs/mcp.md`) ; aucune API REST publique | B (utile aux agences web revendeuses, P5.4) |
| G13 | **Formation et bibliothèque de prompts** (espace « Academy ») | Aucun contenu de formation | C côté produit ; une page d'aide et 3 tutoriels vidéo suffisent au départ |
| G14 | **Hébergement européen affiché** | Supabase vérifié le 2026-12-09 : région `eu-west-3` (Paris). Fonctions Vercel à Paris (`cdg1`) depuis le 2026-12-10 (avant : Washington). VPS (Elasticsearch, travailleur, OCR) au Canada : les segments de documents y sont stockés, donc pas « tout en Europe » tant qu'il ne change pas (le Canada bénéficie d'une décision d'adéquation de l'UE, à vérifier pour l'affichage). VPS : région à confirmer (hébergeur et datacenter). `docs/rgpd-conformite.md` recommande l'UE | A (vérifier, puis l'écrire sur la landing et dans la confidentialité) |
| G15 | **Page d'état du service** publique | Aucune | C |

**Déjà chez nous, inutile de développer** : réponses sourcées, dictée
vocale et lecture à voix haute dans le widget, réponse affichée au fur et à
mesure, prix par organisation (pas par siège), crédits avec dépassement
facturé, marque du client sur le widget, qualification de prospects,
rendez-vous selon l'agenda, MCP en lecture et écriture.

**Ce qu'on fait et qu'ils n'affichent pas** (à garder comme différence) :
import de catalogue en libre-service avec réimport par différence, prix
publics de la recherche sur le site, extraction des factures, devis et
contrats avec calculs exacts, questions sans réponse comme information
commerciale.

**Ordre conseillé pour les A** : G14 (vérification rapide), puis G1 et G2
avec les démos (P2), puis G3 sur un premier ERP choisi avec un client
pilote.

## Terrain

1. **Valider** : 5 appels par secteur de démo (questions répétitives des
   clients, où sont le catalogue et les fiches, prix acceptable). Si 2 sur 5
   veulent une démo, continuer.
2. **Démos et pilotes** : 10 à 15 démos, pilote gratuit d'un mois.
3. **Critère d'arrêt** : moins de 3 clients payants en 8 semaines, revoir la
   cible sans rien jeter du code.

## Audit du 2026-12-14 : bugs et oublis

Audit complet après deux bugs d'affilée (type de corpus, widget de support).
Corrigé le 2026-12-14 et 15, sauf les restes en base (laissés par le
fondateur). Migration 0061 appliquée en prod le 2026-12-15 et vérifiée
(colonnes modifiables, règles d'accès, fonction `is_org_owner`) :

1. **Imports de catalogue vers le corpus d'une autre entreprise** : règle
   d'accès des imports (corpus et fichier de la même organisation,
   migration 0061) et contrôle par le travailleur (`runCatalogImport`,
   worker reconstruit sur le VPS le 2026-12-15).
2. **Palier modifiable par le client en base** : seules les colonnes nom et
   mode de dépassement restent modifiables (migration 0061).
3. **Fonctions payantes** (indexation assistée, lecture des fichiers des
   visiteurs, webhook) : palier revérifié au moment de servir ; un palier
   inférieur les coupe sans toucher aux réglages.
4. **Paiement refusé** : bandeau pendant les relances Stripe, retour en
   Gratuit d'un abonnement impayé ou expiré.
5. **Rôle propriétaire** : seul un propriétaire l'attribue, le retire ou
   retire un propriétaire (migration 0061, `is_org_owner`).
6. **Code d'intégration** affiché dans l'onglet Widget, avec Copier.
7. **Type et visibilité** : liste MCP « type, public/privé », message de
   publication corrigé, avertissement dans Paramètres.
8. **Documents générés** réservés à Solo et au-delà
   (`GENERATED_DOCS_ALLOWED_PLANS`).
9. **Test d'un corpus public** dans le tableau de bord : agenda des
   visiteurs, envoi et lecture de fichiers (`/api/chat/files`), refus des
   questions hors sujet comme le widget.
10. **Alertes de consommation** retentées tant qu'aucun email n'est parti.
11. **Import d'un fichier audio** à côté de l'enregistreur.
12. **Vocabulaire** : « chatbot » et « prompt » retirés des écrans, emails,
    connecteurs et pages légales.
13. **Corpus privés** : rien d'eux n'apparaît sur `/embed` ni dans la
    configuration publique.
14. **Emails programmés** : un membre ne peut que les annuler (migration 0061).
15. **Plafonds contournables** : création de corpus et dépôt des originaux par
    le serveur seulement (migration 0061).
16. **Analyse de documents** (vu en relisant l'audit le 2026-12-15) : le
    palier n'était vérifié qu'à la création du corpus ; un corpus passé en
    analyseur en écrivant directement en base, ou gardé après une baisse de
    palier, extrayait ses champs sans palier Pro. Palier revérifié à chaque
    indexation (`processDocument`, `PAPERWORK_DIGITIZER_ALLOWED_PLANS`).

Laissés tels quels (décision du fondateur) : fin de la migration 0033
(`contract_analyzer` encore permis, colonne `contract_summary`), colonne
`extra_sections` inutilisée.

**Tests en prod du 2026-12-15 (widget de la démo voyage, qualification activée)**

- Réponse écrite deux fois : quand le modèle écrivait sa réponse en même
  temps qu'un appel d'outil, le texte était déjà affiché, puis le tour
  suivant le réécrivait en entier. Corrigé dans `streamAnswer`
  (lib/ai/openai.ts) : consigne au tour suivant de ne pas répéter, et
  `createRepeatGuard` coupe un tour qui recommence le texte déjà affiché.
- Produit nommé hors critères : « le circuit des temples aux Alpes » était
  dit introuvable, car il dépasse le budget gardé de la conversation et toute
  la recherche est filtrée par les critères. Corrigé (2026-12-16) : quand des
  critères filtrent, une recherche sans critères sur les fiches retrouve celles
  que la question nomme (`namesCard` : au moins deux mots distinctifs du
  titre et 60 % d'entre eux) ; elles sont données au modèle après les autres,
  avec la consigne de dire quel critère elles ne remplissent pas.
- Qualification : redemandait un budget déjà donné. La consigne
  (`buildLeadQualificationPromptNote`) demande de relire la conversation et de
  ne jamais redemander une information déjà donnée.
- Lead chaud sans coordonnées : un mail « Lead qualifié (chaud) » arrivait
  avec « Coordonnées : (aucune) », sans qu'on les ait demandées. L'outil
  `score_and_route_lead` refuse désormais un lead chaud sans coordonnées et
  demande au bot de les réclamer, puis de réessayer au message suivant
  (avec les coordonnées ou « demandées, non données »).
- Deux mails « Lead qualifié » pour une même conversation : la consigne
  « une seule fois » n'était pas tenue. La route publique ne propose plus la
  qualification à une conversation qui a déjà un prospect qualifié
  (hasQualifiedLead, table leads).

**Démos et widget, 2026-12-21**

- Démos : même menu que l'accueil (`components/landing/TopNav.tsx`, partagé),
  bouton « Nouvelle conversation » dans les deux widgets, fenêtre « Voir les
  réglages et le catalogue » en lecture seule (catalogue, comportement,
  critères, options, lus en direct sur les corpus ; pas de compte de démo
  dans le dashboard, décision du fondateur). Comportements des deux démos
  réécrits en conseiller-vendeur (solution conseillée, panier chiffré HT et
  TTC ou total famille, alternatives, substitut en stock, question finale).
- Cartes produit : ordre de la réponse, produits en rupture en dernier.
- Widget public : conversation neuve après 24 h sans message
  (`lib/chat/conversationResume.ts`).
- Bulle d'invitation du widget (migration 0064 appliquée) : 1,5 seconde
  après l'arrivée, à côté du bouton fermé ; activée par défaut pour tous les
  widgets, y compris ceux déjà installés (décision du fondateur) ; texte
  personnalisable (120 caractères) dans l'onglet Widget ; ne revient pas
  chez un visiteur qui a déjà ouvert le chat, ni 7 jours après fermeture.

**Passation du 2026-12-22 (session démos, widget, posture vendeuse)**

Fait et poussé depuis le 21/12 (détail dans les commits et la batterie, section J) :
- Démos : menu de l'accueil partagé (`components/landing/TopNav.tsx`), bouton
  « Nouvelle conversation », fenêtre « Voir les réglages et le catalogue »
  en lecture seule ; comportements des deux démos en conseiller-vendeur.
- Widget : conversation neuve après 24 h ; bulle d'invitation (migration 0064
  appliquée, 1,5 s, aperçu `?corpus_teaser=1`, fond transparent dès le
  chargement) ; réglages de /embed en cache 5 min vidé à chaque
  enregistrement (`lib/chat/cachedWidgetConfig.ts`).
- Cartes produit dans l'ordre de la réponse, rupture en dernier.
- Critères du catalogue : « Lecture des demandes » renommée et expliquée
  (« Comment vos clients le disent », « Valeurs qui ne sont pas des
  produits » en pastilles), section ajoutée à
  `docs/onboarding-bot/04-importer-ses-contenus.md`.
- Posture vendeuse par défaut dans les trois comportements de départ des
  catalogues (`lib/ai/prompts.ts` : catalogue, voyage, matériaux). Les corpus
  existants gardent leur texte.

À reprendre :
- Recharger `docs/onboarding-bot/04-importer-ses-contenus.md` dans le corpus
  du bot de support (la clé MCP de l'agent n'y a pas accès).
- Point P (corpus de test) garde le nouveau comportement « matériaux »
  appliqué pour test le 22/12 (choix du fondateur) ; ancien texte : version
  sans la section « Posture de conseiller-vendeur », style « précis et
  sobre ».
- Tests de la batterie à faire par le fondateur : J1 à J16 (rendu de la
  bulle et des démos, réglages des critères), plus les sections B à I
  restantes.
- Prochaines étapes proposées : P3.20 (compte rendu de qualité du catalogue
  après import, à coordonner avec la session qui travaille sur l'import),
  P5.6 (tâches par MCP) ; P1.1, P1.3, P1.4 attendent les prix ; lancement
  (domaine, Resend, Stripe live, VPS France) attend le fondateur.

**Suppression d'un corpus vérifiée le 2026-12-22** : en base, rien ne reste (liaisons en cascade ; consommation, actions, journal MCP et documents générés gardés mais détachés). Dans le stockage, 10 fichiers de catalogue importés restaient sous 4 corpus supprimés : la suppression d'un corpus et d'une organisation les efface désormais (`import_jobs.storage_path`), et la purge quotidienne nettoie les restes d'un corpus disparu, fichiers stockés et segments de l'index dont la suppression aurait échoué (`lib/maintenance/orphanSweep.ts`, rien n'est touché si la liste des corpus est illisible ou vide).


**Audit du 2026-12-22 (après la suppression d'un corpus) : corrections**

Points importants et à corriger avant le lancement, corrigés le même jour
(migration 0068 appliquée, espace de stockage vérifié identique à l'ancien calcul) ; les points 5 (suppressions de fichiers par lots de 1 000,
chemins lus page par page) et 8 (whisper-1 remplacé) l'ont été par une autre
session :
1. Purge quotidienne par lots de 100 (5 000 conversations par nuit au plus,
   corbeille des documents aussi) ; étapes de la tâche quotidienne
   indépendantes, l'échec de l'une n'arrête plus les suivantes.
2. Espace de stockage calculé en base (`org_storage_bytes`,
   `storage_object_sizes`) : la liste des fichiers d'une organisation était
   tronquée à 1 000 lignes (espace sous-estimé, import qui ne trouvait pas son
   fichier).
3. Fichier d'un import de catalogue supprimé dès la fin de l'import
   (`import_jobs.file_removed_at`) ; purge quotidienne des imports annulés et
   abandonnés depuis 7 jours (`lib/catalog/importFiles.ts`).
4. Widget public : 20 questions par minute et 200 par jour par adresse IP
   hachée et par corpus, comptées en base pour toutes les instances
   (`lib/chat/sharedRateLimit.ts`, `rate_hit`) ; la limite en mémoire reste
   en premier rempart.
6. `create_organization` : connexion requise, 5 organisations possédées au
   plus ; message de la fonction affiché à l'utilisateur (`describeDbError`,
   code P0001).
7. Protection contre les mots de passe compromis : réglage Supabase, à
   activer par le fondateur (Authentication > Providers > Email).
9. Connaissances : les 500 documents les plus récents, avec le total et un
   lien vers la page Documents (paginée, filtrée sur le corpus).
10. Recalcul des critères au-delà de 5 000 documents confié au travailleur
   (`import_jobs.kind = 'facets'`, `lib/catalog/facetsJob.ts`), suivi dans la
   liste des imports ; tout de suite en dessous.
11. Adresses IP jamais en clair dans les journaux (empreinte `ipFingerprint`).
12. Lecture des fichiers reçus par le widget (vu en B6) : désactivée sur
   MonAcompagnateur ; sur tout widget public, réservée aux demandes liées à
   l'activité (`VISITOR_FILE_SCOPE_RULE`, lib/chat/conversationFiles.ts),
   sinon refus en une phrase sans décrire le fichier.

Optimisations sans effet aujourd'hui, à faire quand le trafic montera :
index (corpus, visiteur) et date d'activité sur `conversations` ; index des
liaisons `tasks.document_id`, `generated_documents.memory_document_id`,
`leads.conversation_id` et des 17 autres signalées par Supabase ; trois
règles d'accès à écrire avec `(select auth.uid())` ; purge de
`usage_events` ; option `conflicts: 'proceed'` sur les suppressions dans
l'index.


## Dette connue, à garder en vue

- Flux Shopify annoncé à tort (constaté le 2026-12-22, voir P3.22) : P3.18
  ci-dessus et la description de l'onglet Catalogue
  (`app/dashboard/chatbots/[id]/_tabs/KnowledgeTab.tsx`, « le flux produits
  de votre boutique (Google Merchant, celui de Shopify… ») disent que Shopify
  expose un flux Google Merchant. Faux sans appli de flux installée par le
  marchand : en natif, Shopify n'expose que `/products.json` et
  `/collections/all.atom`. Le texte client promet donc un import que la
  plupart des boutiques Shopify ne peuvent pas faire en l'état. Non corrigé,
  à reprendre avec P3.22.
- Connaissance métier dans le moteur (constatée et retirée le 2026-12-14,
  `docs/architecture.md` partie 4) : les consignes de reformulation
  contenaient des exemples des catalogues de test et des règles de voyage et
  de négoce, `retrieve.ts` une liste de types secondaires en dur. Exemples
  rendus neutres ; règles déplacées dans les réglages des champs (`hints`,
  `secondary`), préremplis par les modèles. Les corpus de test doivent
  réenregistrer leurs champs pour les recevoir ; le score de l'évaluation
  catalogue (30/30) est à remesurer, une baisse est attendue.
  Remesuré le 2026-12-14 en prod, après réglage par MCP des champs de
  Carrefour voyage (Type : valeurs secondaires ; Formule : mots courants) et
  de Point P (Stock : mots courants) : **31/31** sur `questions.json`, y
  compris « être libre » (porté par le réglage de Formule), « trips to
  Japan » (P3.12 vérifié) et la cloison (bande résiliente et boîtes
  d'encastrement retrouvées). Conversation naïve n° 6, tour 2 : toutes les
  quantités calculées (6 plaques, 225 vis, 10 chevilles, 22,5 m de bande,
  7,5 kg d'enduit). Défauts vus pendant la mesure : les fiches des
  références d'un guide sont toutes listées en sources même quand la réponse
  ne s'en sert pas (21 sources pour « plako ba 13 hydrofug ») ; « confort
  d'été » répond « aucune fiche de fibre de bois fournie ici » alors que le
  catalogue en a (recherche, et vocabulaire interne) ; tirets cadratins dans
  les réponses (« 3,10 € HT, en stock — fiche … »). Corrigés le même jour,
  à vérifier en prod : sources filtrées après la réponse (`answerSources`) ;
  une question de choix lance une sous-recherche par catégorie de produits
  liée au besoin, et une information absente se dit « pas trouvée » ; règle
  de ponctuation (`PUNCTUATION_RULE`, corpus avec documents seulement).
  Vérifiés en prod le 2026-12-14 par MCP (11 questions, Point P et Carrefour
  voyage) : confort d'été (fibre de bois et ouate), quantités de la cloison
  au tour 2, refus de dimensionner, aucun tiret long. Trois défauts restants,
  corrigés le même jour, à vérifier en prod : le tri des sources ne visait que
  les fiches des références d'un guide, celles trouvées par la recherche
  restaient toutes listées (9 sources pour « plako ba 13 hydrofug », une
  citée) : toute fiche est désormais filtrée, par référence ou titre cité ;
  le guide des saisons n'arrivait pas parmi les candidats de « quel temps au
  Vietnam en février ? », pris par les fiches : recherche à part dans les
  documents qui ne sont pas des fiches ; une question en anglais recevait une
  réponse en français : règle de langue (`LANGUAGE_RULE`, corpus avec
  documents seulement, le mode sans documents envoyant le comportement tel
  quel).
  Les trois vérifiés en prod le même jour (2 sources au lieu de 9, météo
  du Vietnam tirée du guide, réponse en anglais). Vu au passage : « ba 13 »
  lu comme une épaisseur de 13 mm, d'où une « alternative » à 12,5 mm ;
  règle ajoutée à la reformulation : un nombre qui fait partie d'un nom ou
  d'une référence n'est pas une mesure.
- Dictée en direct (P6.14) : la durée de la session n'est bornée que par le
  navigateur ; un visiteur qui réutilise le jeton hors du widget peut
  dicter plus longtemps que 60 s sans le payer (une heure coûte environ
  1 $). La dictée reste décomptée à sa durée maximale s'il ne la solde pas.
- ✅ 2026-12-22 : **whisper-1 remplacé par gpt-transcribe** (whisper-1,
  gpt-4o-transcribe et gpt-4o-mini-transcribe arrêtés par OpenAI le
  2027-02-26). `transcribeAudio` (enregistrements, repli de la dictée en
  direct) utilise gpt-transcribe par défaut, 0,0045 $ la minute au lieu de
  0,006 $ ; aucune variable `OPENAI_TRANSCRIBE_MODEL` sur Vercel, le
  changement s'applique tel quel. gpt-transcribe ne connaît ni `language`
  (remplacé par `languages`) ni `verbose_json` : la durée, qui compte les
  minutes de transcription et les crédits de dictée, est lue dans `usage`
  de la réponse. OpenAI ne documente pas ce champ pour ce modèle : s'il
  manque, rien n'est décompté et `transcribe.duration_missing` est
  journalisé. **À vérifier après la première dictée en prod** :
  `audio_seconds` non nul dans `usage_events`.
- ✅ 2026-12-22 : **suppressions de fichiers au-delà de 1 000.** Le Storage
  refuse tout l'appel au-delà de 1 000 chemins (rien n'est supprimé), et
  Supabase coupe une lecture à 1 000 lignes sans le signaler. Suppression
  d'un corpus ou d'une organisation, purge de la corbeille, fichiers des
  visiteurs et logos passent par `removeStorageFiles` (lots de 1 000, un
  lot en échec n'arrête pas les suivants) ; les chemins sont lus page par
  page (`allRows`). Avant, un corpus de plus de 1 000 documents gardait ses
  fichiers au-delà du millième (rattrapés seulement par la purge
  quotidienne des restes, pour le bucket des documents).
- ✅ 2026-12-22 : limite de débit MCP exacte, compteur partagé en base
  (`mcp_rate_hit`, migration 0066), repli en mémoire si la base ne répond pas.
- ✅ 2026-12-22 : journal des écritures MCP (migration 0066 appliquée) dans Connecteurs,
  90 jours, ancienne valeur du comportement, des réglages et des champs
  restaurable en un clic. Restent : historique des versions d'un document
  modifié, plafond de suppressions.
- Écritures MCP sans portée restreinte : historique des versions, plafond de
  suppressions, journal des écritures (item 104) ; la corbeille est faite
  pour les suppressions (2026-12-14), pas pour les modifications. Depuis le
  2026-12-09, les écritures MCP sont aussi permises dans les corpus Site web
  (publics) : un document piégé lu par l'outil du client pourrait y faire
  publier un texte. Risque accepté ; la corbeille et le journal le réduiraient.
- ✅ Envoi direct `get_upload_url` jamais terminé (corrigé le 2026-12-22) :
  la purge de nuit supprime le document « en attente » et son fichier après
  2 jours sans `finish_upload` (`lib/documents/abandonedUploads.ts`) ;
  envoi `curl -X PUT` vérifié en prod le 2026-12-09 (item 105 A).
- Import de site : originaux HTML lourds (item 103).
- ✅ **Bug de facturation** (vu et corrigé le 2026-12-14) : à la fin d'un
  abonnement, le webhook Stripe repassait l'organisation en Solo au lieu de
  Gratuit (`customer.subscription.deleted`, code d'avant le palier
  Gratuit) : le client gardait Solo sans payer. Repasse en `'free'`, test
  `app/api/webhooks/stripe/route.test.ts`.
- Incohérences relevées en écrivant la base du bot d'accueil
  (`docs/onboarding-bot/`, 2026-12-14). Réglées le même jour :
  - ✅ grille Gratuit : « 5 crédits par jour depuis le widget (environ 12
    questions) », comme le plafond du code ;
  - ✅ commentaire de `WIDGET_BRANDING_PLANS` : mention retirée dès Pro ;
  - ✅ badges de l'onglet Capacités : chaque capacité verrouillée affiche le
    palier le plus bas qui l'inclut (« Dès Solo », « Dès PME »), calculé
    depuis les listes de `lib/billing/plans.ts` (`requiredPlan`) ;
  - ✅ offre Métier : « à partir de 199 € par mois, sur devis pour une demande
    sur mesure » partout (page d'accueil, Abonnement, CGU, bot d'accueil) ;
  - ✅ TVA : prix sans « HT », mention « TVA non applicable, art. 293 B du
    CGI » (franchise en base : le prix affiché est le prix payé ; écrire HT
    laissait croire à une TVA en plus). Mention centralisée dans
    `PRICE_TAX_NOTE` : à repasser en « HT » si l'entreprise devient
    redevable de la TVA ;
  - ✅ `docs/guide-utilisateur.md` supprimé, remplacé par
    `docs/onboarding-bot/` ;
  - ✅ documents générés réservés aux paliers Solo et supérieurs (`9b95be3`) ;
  - ✅ onglet Widget : code d'intégration affiché avec un bouton Copier
    (`ed6db13`) ;
  - ✅ import d'un fichier audio existant dans le sélecteur (`3d2de1b`) ;
    dictée vocale des visiteurs dans le widget (P6.10, `b39bb4b`) ;
  - ✅ liste des prospects dans l'onglet « Leads et intégrations »
    (`403b4de`, migration 0060).
  Restent :
  - « option hébergement en France » (Métier) alors que le VPS est au
    Canada : **VPS à déplacer en France avant le lancement** (décision du
    fondateur, 2026-12-14), puis mettre à jour `docs/onboarding-bot/07` et
    `09` et la page Confidentialité ;
  - à confirmer en prod : connecteurs Google, Microsoft, Dropbox, Notion ;
    rappels « une heure avant » (la tâche planifiée ne tourne qu'une fois
    par jour).
  La base du bot d'accueil décrit les emails (P0.3) et le paiement par carte
  (P0.4) : à retirer ou à garder selon leur état au moment de la mise en
  ligne.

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
