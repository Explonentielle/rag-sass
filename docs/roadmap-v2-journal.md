# Roadmap V2 : journal daté

Détail daté de `docs/roadmap-v2.md` (statuts et points ouverts) : constats, décisions, mesures, tests en prod, audits et passations, par phase, dans l'ordre d'origine.
Les commentaires du code citent « roadmap V2 Px.y » : chercher le numéro dans les deux fichiers (statut dans `docs/roadmap-v2.md`, détail ici).

## Positionnement : concurrent de référence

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
  prix affichés), section Démos d'abord masquée, en ligne depuis le
  2026-12-15 (page `/demos`, P2.4 ; la page d'accueil a été refaite le
  2026-12-12, P6.6), section « Pourquoi Corpus.ai », usages site / équipe /
  outils IA, import de catalogue et MCP en tête des fonctionnalités, FAQ
  catalogue. Titre et description du site mis à jour (`app/layout.tsx`).
- ✅ **Import de catalogue** (item 105 C+D) : travailleur déployé sur le VPS
  et testé le 2026-12-09 avec un CSV de 8 lignes (7 produits créés, la ligne
  sans nom comptée en échec). Bouton aligné sur les autres ajouts,
  explication reformulée, liste des documents rechargée à la fin de
  l'import (commits `0c97971` et `0b4b4ab`).

## Phase 0 : conformité et vente (bloquant avant tout prospect)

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

**P0.3** : sans domaine vérifié, les emails (leads, rappels) ne partaient que
vers l'adresse du compte Resend. Depuis le 2026-12-22 (`9196143`), l'expéditeur
est écrit dans `lib/email.ts` (`corpus@votreaccompagnateur.fr`, domaine déjà
vérifié chez Resend) : les emails partent vers tout destinataire. Provisoire :
à remplacer par une adresse du domaine du produit dès P0.2.

## Phase 1 : offre et prix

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

**P1.2** (constat du 2026-12-09, historique) : `PLAN_DOCUMENT_LIMITS`
plafonnait alors Solo à 200 et Pro à 1 000 documents, alors qu'un produit =
un document : un catalogue de 5 000 références n'entrait dans aucun palier
payant en libre-service. Plafonds relevés le jour même (`118f0a3` : gratuit
50, Solo 2 000, Pro 10 000, PME et Métier sans limite), puis Solo ramené à
200 avec P1.5. Plafonds actuels (`lib/billing/plans.ts`) : 50 / 200 /
10 000 / sans limite. Variante à étudier : un plafond de produits de
catalogue distinct du plafond de documents.

**P1.3** : prix fixe (ordre de grandeur 300 à 800 €) pour importer et régler
soi-même le premier assistant du client. Paie le temps d'installation et
rassure une PME sans service informatique. Équivalent PME du diagnostic des
offres grands comptes.

## Phase 2 : démos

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
champ qui en a déjà ni ses règles de lecture.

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

**P2.4** : adresse `/embed/<id>` de chaque corpus. Fait le 2026-12-15 : page
`/demos` en ligne, liens « Démos » du menu (`components/landing/TopNav.tsx`),
« Essayer les démos en direct » du hero et lien de la section Métiers
(`app/page.tsx`).

## Phase 3 : qualité du moteur de catalogue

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
`<product>`) que WooCommerce et PrestaShop exposent déjà (Shopify seulement
avec une appli de flux, voir la dette connue et P3.22) :
`lib/catalog/parseFeed.ts`, sans dépendance. Les attributs connus prennent un
libellé français (Prix, Disponibilité « En stock »/« Épuisé », État
« Neuf »/« Occasion »…), les images supplémentaires rejoignent l'image, la
catégorie Google numérique et les doublons techniques sont ignorés. Par
adresse : `POST /api/imports/from-url` télécharge le flux (mêmes protections
SSRF que les pages, 50 Mo au plus), le dépose dans Storage, puis même chemin
qu'un fichier envoyé. Migration 0063 : `xml` ajouté aux formats de
`import_jobs`. Sur le flux réel : 8 056 fiches en 0,6 s, champs Prix,
Disponibilité, État et dimensions proposés. Le serveur MCP annonce aussi ce
format (`import_catalog`, `lib/mcp/server.ts`).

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

Codé le 2026-12-23. Table `catalog_templates` (migration 0069) : nom de
80 caractères au plus, 1 à 20 champs, lecture `is_org_member`, insertion,
modification et suppression `is_org_admin`, seuls `label`, `fields` et
`updated_at` modifiables. Routes `POST /api/catalog-templates` et
`PATCH`/`DELETE /api/catalog-templates/[id]`, avec la session de
l'utilisateur : champs validés par `parseCatalogFields`, palier catalogue
revérifié à l'écriture (la suppression reste possible sur tout palier),
50 modèles par organisation au plus. Un modèle garde tout le réglage d'un
champ (type, unité, ordre, colonnes reconnues, « Comment vos clients le
disent », « Valeurs qui ne sont pas des produits ») mais pas ses valeurs
connues : elles viennent de chaque fichier, et l'import ne les complète que
sur un champ qui n'en a pas (`withFileExamples`). « Enregistrer comme
modèle » sous l'éditeur des champs, à l'import et dans les critères du
catalogue, pour les administrateurs d'une organisation qui a le catalogue ;
le menu « Partir d'un modèle » montre ensuite ceux de l'organisation sous
ceux du code (« Modèles de votre organisation »), les champs détectés
restant la première option. Page Modèles : entrée du menu renommée
« Modèles » (elle s'appelait « Modèles de comportement »), section
« Modèles de catalogue » visible des membres, modifiable avec le même
éditeur par les administrateurs. Avant la migration, la lecture échoue
proprement (`catalog_templates.load_failed` journalisé, liste vide) : le
bouton reste masqué et la page affiche un message neutre. Le serveur MCP ne
gère pas ces modèles. Tests : `lib/catalog/catalogTemplates.test.ts`,
`app/api/catalog-templates/route.test.ts` ; rien n'a été affiché dans un
navigateur (batterie J27).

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

**Codé le 2026-12-23, avec WooCommerce** (aucune migration, travailleur à
reconstruire). La plupart des petits e-commerçants sont sur Shopify ou
WooCommerce, et aucun des deux n'expose de flux Google Merchant sans module :
le client colle l'adresse de sa boutique (https://maboutique.fr) dans le
champ d'import par adresse, sans application ni clé. Choix retenus :
- Détection (`lib/catalog/catalogAddress.ts`, route `from-url`) : un
  fichier (XML, JSON, CSV) reste un fichier ; une page web, un format
  inconnu ou une erreur du site font sonder, à l'adresse atteinte après
  redirections (une boutique `.myshopify.com` renvoie vers son domaine),
  `/products.json?limit=1` puis `/wp-json/wc/store/v1/products?per_page=1`
  (WooCommerce d'abord si la page d'accueil le trahit), en vérifiant la
  forme de la réponse. Une adresse collée en `/products.json` ou Store API
  devient un import de toute la boutique ; une adresse en `/products.json`
  qui n'est pas Shopify reste lue comme un fichier, comme avant. Une page
  web ordinaire est refusée avec un message, au lieu d'être importée comme
  flux XML vide. L'écran affiche « Boutique Shopify détectée (domaine) » ou
  « Boutique WooCommerce détectée » sous l'import, pendant toute sa durée :
  la lecture et la proposition des champs se font avant toute indexation,
  le client confirme les champs comme pour un fichier.
- Messages : Store API coupée (404, 401, réponse non JSON) sur une boutique
  reconnue WooCommerce, catalogue Shopify fermé (mot de passe), PrestaShop
  (webservice à clé, non lu : flux XML ou export CSV conseillés),
  `robots.txt` qui interdit, redirection vers un autre site, 429.
- Aucune colonne nouvelle : la route dépose dans Storage un petit fichier JSON
  qui désigne la boutique (`shopPointer`), le travailleur le reconnaît et lit
  la boutique ; l'adresse gardée (`import_jobs.source_url`,
  `catalog_sources.url`) est celle du catalogue (`/products.json` ou Store
  API), dont le chemin dit la plateforme. Une migration 0072 pour le type de
  source n'était pas nécessaire. Le travailleur relit la boutique à chaque
  passage (y compris à la reprise après confirmation des champs) plutôt que
  de déposer le catalogue complet dans Storage (plafond de taille des
  fichiers, écriture inutile).
- Lecture (`lib/catalog/shopImport.ts`, travailleur seulement) : 250 produits
  par page chez Shopify jusqu'à une page vide (ou une page sans produit
  nouveau, si la boutique ignore le numéro de page), 100 chez WooCommerce
  selon `X-WP-TotalPages` ; 2 requêtes par seconde (`HostThrottle` de
  P3.23) ; 429 : pause Retry-After (30 s au plus), 5 essais ; 5xx, délai ou
  réseau : 3 essais ; `robots.txt` lu une fois ; même site seulement
  (`fetchShopJson`, garde SSRF à chaque saut, 30 s et 20 Mo au plus par
  page). Une page en échec arrête tout : un catalogue incomplet ferait
  retirer des produits encore en vente. Signe de vie et annulation vérifiés
  à chaque page, « lecture du catalogue en cours, N produits lus » à l'écran.
  Palier catalogue revérifié ; lecture arrêtée au-delà de 100 000 produits
  ou du plafond de documents du palier (10 000 en Pro), avec un message.
- Conversion : une ligne par produit (une variante n'est pas une fiche) :
  id (clé stable), Titre, Lien (`/products/<handle>` ou `permalink`),
  Image (4 au plus), Description sans HTML (courte puis longue chez Woo),
  Marque (vendor, brands), Catégorie (product_type, catégories), Étiquettes,
  Prix (le plus bas des variantes), Prix maximum si les variantes diffèrent,
  Prix barré (compare_at_price, regular_price en solde), Disponibilité
  (« En stock » si une variante l'est, « Épuisé », « En réapprovisionnement »,
  libellés du flux XML), une colonne par option Shopify (Couleur, Taille…,
  sans l'option par défaut « Title ») ou attribut Woo, Variantes (« Rouge / M :
  19,90, en stock ; … », 50 au plus), Référence (SKU). Prix à virgule
  décimale : `parsePrice` lit « 19.90 » comme 19. Prix Woo convertis depuis
  les unités mineures (`currency_minor_unit`), avec « € » ou le code devise ;
  Shopify ne donne pas sa devise dans `/products.json`, ses prix restent sans
  unité. Le reste du parcours est inchangé : champs à confirmer, différence,
  retrait des absents, pages produits P3.23 (le lien est celui de la fiche).
- Mise à jour automatique (P3.26) : une tâche `auto_sync` dont l'adresse est
  un catalogue Shopify ou WooCommerce relit la boutique au lieu de
  télécharger un flux, sans règle d'espace (rien n'est stocké) ; une adresse
  en `/products.json` qui ne répond pas comme Shopify retombe sur la lecture
  d'un flux.
- MCP : `import_catalog` n'accepte qu'un fichier, pas d'adresse ; la
  détection n'y est donc pas (`docs/mcp.md` inchangé).
- Journaux : plateforme, nombre de produits et de pages, durée ; jamais
  l'adresse ni le contenu.
Testé (Vitest, réponses simulées) : conversion Shopify (variantes, options,
prix barré, HTML, étiquettes en texte) et WooCommerce (unités mineures,
fourchette de prix, autre devise, réapprovisionnement, entités HTML),
lignes reconnues par l'import (clé, titre, lien, image, champs Prix,
Disponibilité, options), pagination et bornes (page vide, page répétée,
`X-WP-TotalPages`, plafond du palier, annulation), 429 avec Retry-After puis
abandon, robots.txt, Store API coupée, redirection vers un autre site,
adresse interne refusée avant toute requête, détection (racine, ordre
WooCommerce, PrestaShop, page ordinaire, page d'accueil en erreur, adresse
`/products.json` qui n'est pas Shopify), travailleur (fichier qui désigne la
boutique, champs proposés, palier refusé, plafond, fichier ordinaire
inchangé, mise à jour automatique avec retrait des absents, échec compté,
retour au flux), adresse absente des journaux. Non testé : aucune vraie
boutique lue (réseau simulé) ; comportement réel de `limit=250&page=N` sur
`/products.json` (point d'entrée public mais peu documenté par Shopify, pas
vérifié ici faute d'accès réseau : une boutique qui ignorerait `page` est
arrêtée par le garde-fou des pages répétées, une qui plafonnerait `limit`
reste lue jusqu'à la page vide) ; robots.txt réels de Shopify et WordPress ;
débit réel ; rendu à l'écran (batterie J34).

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
conversations naïves 1 et 4 inchangées. Sur 56 résultats, les 8 montrés au bot
étaient choisis par pertinence, souvent épuisés : réglé par P3.25 (`0ea7082`),
les produits en stock passent devant.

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

**Volet page codé le 2026-12-23** (`lib/catalog/productPages.ts`, migration
0070, travailleur à reconstruire). Case « Lire aussi la page de chaque produit
sur votre site » à l'import, décochée par défaut, aussi en paramètre
`read_product_pages` de l'outil MCP `import_catalog` ; palier du catalogue,
revérifié par le travailleur. Choix retenus :
- Sans modèle : texte principal de la page (menus, en-tête, pied de page et
  boutons retirés, puis Readability ; à défaut le reste du corps), une ligne
  par bloc, une ligne de tableau à deux cases lue « case : case », plus les
  lignes JSON-LD `Product` (P3.6). Placé après les données du catalogue, sous
  « D’après la page du produit sur votre site ». Les critères ne sont lus que
  dans les lignes qui ouvrent la fiche : la partie page n'en crée ni n'en
  modifie aucun (testé avec `extractFacets`).
- Le catalogue l'emporte : une ligne JSON-LD dont la clé, le champ ou la
  valeur figure déjà au catalogue n'est pas reprise (un prix de la page
  différent du fichier n'apparaît pas), ni une ligne de texte que le
  catalogue contient déjà (comparaison par mots entiers, sans accents ni
  casse). Partie page bornée à 6 000 caractères.
- Blocs répétés : une ligne présente sur plus de 30 % des pages lues de
  l'import (au moins 2 pages, à partir de 3 pages lues) est écartée ; les
  pages d'un lot de 25 sont toutes lues avant d'en tirer le texte. Les
  empreintes (jamais le texte) sont gardées dans `import_jobs.page_stats`
  et reprises par l'import suivant, pour qu'un réimport de quelques produits
  les écarte aussi. Seuil à recaler sur un vrai catalogue.
- Réseau : `fetchProductPage` (garde SSRF de l'import de site à chaque saut,
  redirection vers un autre site non suivie, www compris comme le même site,
  20 s au plus par page), `robots.txt` lu une fois par site, 2 requêtes par
  seconde au plus vers un même site (2 lectures en parallèle, créneaux de
  500 ms), délai doublé et pause (Retry-After, 30 s au plus) sur 429, site
  abandonné pour l'import après 5 refus 429 de suite. Une page en erreur ne
  fait jamais échouer l'import : 404, page non HTML, robots.txt ou autre site
  laissent la fiche du catalogue seule et ne sont pas relus ; un échec
  passager (429, 5xx, délai, réseau) laisse l'empreinte vide, la page est
  relue au prochain import.
- Réimport : page lue pour un produit nouveau ou modifié dans le fichier (un
  lien changé modifie la fiche), ou dont la page n'a jamais été lue (option
  cochée sur un catalogue déjà importé). `documents.page_hash` : un produit
  inchangé dont la page n'apporte rien n'est pas réindexé. Pas de relecture
  périodique. Option décochée : un produit modifié est réindexé sans partie
  page (le texte de page n'est gardé nulle part ailleurs que dans l'index).
- Coût : seuls les embeddings augmentent, et ils ne sont décomptés en crédits
  nulle part (`embedTexts` ne passe pas par le compteur d'usage) : aucun
  crédit facturé pour l'option, rien à changer dans la facturation.
- Écran : la case affiche l'estimation (environ 90 produits par minute,
  `lib/catalog/pageReadEstimate.ts`) et « sans crédits » ; le bandeau d'avancement
  ajoute « Lecture des pages produits : N sur M », l'estimation précise quand
  le nombre de produits est connu (confirmation des champs), et le bilan à la
  fin.
- Sans la migration 0070, rien ne change : l'option est retirée de l'insertion
  si la colonne manque, le travailleur ne lit ni n'écrit aucune colonne
  nouvelle (testé).
Non testé : aucune vraie page lue (réseau simulé), rien affiché dans un
navigateur, débit réel d'un site, qualité de Readability sur de vraies fiches
produits (Shopify, PrestaShop, WooCommerce).

**P3.26 : mise à jour automatique d'un catalogue importé par son adresse**
(2026-12-23, migration 0071, travailleur à reconstruire). Un flux produits
importé par son adresse n'était lu qu'une fois : prix et stocks périmés le
lendemain, premier reproche d'un client de catalogue. Choix retenus :
- Source : table `catalog_sources`, une par corpus, écrite par la route
  d'import par adresse à chaque import (adresse saisie, nom de fichier déduit,
  retrait des absents, lecture des pages produits), réglage `sync_frequency`
  `off` (défaut) ou `daily`. Lecture membres ; modification membres (comme les
  imports et les réglages du corpus), limitée par `GRANT` au réglage et à la
  reprise après pause ; adresse et options seulement côté serveur.
  `import_jobs.source_url` (adresse d'un import par adresse, null pour un
  fichier) et `import_jobs.auto_sync` (tâche de la mise à jour automatique).
- Planification : étape ajoutée en tête du cron `refresh-sources` (5 h), pas
  de cron nouveau : elle ne fait qu'insérer des tâches, quelques requêtes par
  source. Pour chaque source `daily` non en pause, au plus une fois par 20 h
  (un cron relancé à la main le même jour ne refait rien) : palier catalogue
  (`CATALOG_ALLOWED_PLANS`) revérifié, pas d'import en cours sur le corpus
  (file, en cours, champs à confirmer, ou envoi de fichier de moins d'une
  heure), et dernier import terminé venu d'une adresse (un fichier envoyé
  depuis l'ordinateur après le flux suspend la mise à jour sans la désactiver).
  La tâche reprend les options du dernier import par adresse. Une source en
  échec est journalisée et n'arrête pas les autres ; l'étape ne lève jamais
  d'exception (la relecture des pages web suit).
- Travailleur : pour une tâche `auto_sync`, il télécharge lui-même le flux
  (`fetchCatalogFeed` : `fetchPublicFile` de l'import par adresse, garde SSRF à
  chaque saut, 50 Mo, 60 s au plus) au lieu de le lire dans Storage : rien
  n'est déposé. Le format est redéduit du flux reçu. Même règle d'espace de
  stockage qu'un import manuel (`checkStorageCap` avec la taille du flux),
  même plafond de documents, mêmes crédits (les embeddings des produits
  modifiés, comme tout réimport). Jamais de confirmation des champs : sans
  champs confirmés, la tâche s'arrête en échec avant toute analyse ; une
  colonne nouvelle est signalée (`new_fields`), jamais ajoutée seule.
- Échecs : le travailleur remet le compteur à zéro après un succès, l'augmente
  après un échec (téléchargement, format, espace, aucun produit, erreur) ; au
  3e échec consécutif, `paused_at`. Un résultat qui n'est plus celui de la
  dernière tâche de la source est ignoré. Le travailleur n'a pas la clé
  Resend : l'email part au passage suivant du cron (le lendemain matin), aux
  propriétaires et administrateurs comme les alertes de quota, une fois
  (`pause_notified_at`), retenté si aucun envoi n'a réussi. Il donne la raison
  du dernier échec, jamais l'adresse.
- Écran (section Catalogue) : réglage « Mettre à jour le catalogue
  automatiquement : Désactivée / Tous les jours », domaine du flux seul (une
  adresse de flux porte souvent une clé), « Dernière mise à jour automatique :
  date, N ajoutés, N modifiés, N retirés » ou « échec » et sa raison, « En pause
  après 3 échecs consécutifs » avec un bouton « Relancer ». Choisir un réglage
  remet compteur et pause à zéro. Sans source, ou si le dernier import vient
  d'un fichier, un court texte explique que seule une adresse est relue.
- MCP : `get_settings` donne l'état (désactivée, tous les jours avec la
  dernière mise à jour, ou en pause), en lecture seule ; le réglage ne passe
  pas par `set_settings`.
- Journaux : identifiants, compteurs, raison de saut ; jamais l'adresse ni le
  contenu.
- Sans la migration 0071 : l'import par adresse part sans `source_url`
  (colonne retirée de l'insertion), la source n'est pas enregistrée
  (avertissement), le réglage n'est pas affiché, l'étape du cron échoue
  proprement et le travailleur ne voit aucune tâche `auto_sync`.
Testé (Vitest) : sélection des sources (actives, palier, import en cours,
dernier import venu d'un fichier, déjà faite dans la journée), aucune requête
au-delà de la lecture des sources quand rien n'est actif, une source en échec
n'arrêtant pas les autres, compteur et pause au 3e échec, email au 3e échec
seulement et une seule fois, reprise des options, téléchargement par le
travailleur à la place de Storage, colonne nouvelle signalée sans être
ajoutée, refus sans champs confirmés, règle d'espace, import manuel inchangé,
adresse absente des journaux. Non testé : migration appliquée, vrai flux
téléchargé par le travailleur, cron réel, email réel, écran dans un
navigateur.

**P3.27 : liens dans le diagnostic du catalogue** (retour d'un testeur, fait
le 2026-12-23, aucune migration, travailleur à reconstruire). Le compte rendu
« Qualité de votre fichier » ne citait les produits que par numéro de ligne,
nom et valeur : impossible d'ouvrir le produit en cause. Choix retenus :
- Données : chaque exemple de `import_jobs.quality` (jsonb, pas de
  migration) garde `documentId`, la fiche écrite ou mise à jour pour sa ligne
  (créée, mise à jour ou inchangée ; rien pour une ligne ignorée ni pour une
  indexation en échec), et `url`, l'adresse de la page du produit lue dans la
  colonne de lien, seulement en http ou https (`productPageUrl`,
  `lib/catalog/qualityText.ts`, 2 000 caractères au plus). `catalogProducts`
  renvoie aussi `rowKeys` (clé de la fiche de chaque ligne, suffixe des
  doublons compris) ; `syncProduct` renvoie l'identifiant du document ; le
  travailleur passe la liste alignée sur les lignes à `catalogQualityReport`.
- Écran (`components/CatalogQualityReport.tsx`) : à côté de chaque exemple,
  « Page du produit » (nouvel onglet, `noopener noreferrer`, adresse revérifiée
  à l'affichage) et « Ce que le corpus a lu » (`ViewChunksButton` réutilisé,
  passages lus par la route existante sous RLS). Un ancien compte rendu, sans
  ces champs, s'affiche comme avant, texte seul. Le texte renvoyé à l'outil
  MCP `get_import_status` ne change pas.
- Une fiche supprimée depuis l'import (corbeille, réimport avec retrait des
  absents) : la fenêtre affiche son message d'erreur habituel.
Testé (Vitest) : exemples avec fiche et adresse, ligne ignorée sans fiche,
adresses `javascript:`, `ftp:` et relatives refusées, fiche absente après une
indexation en échec, clés par ligne, rendu de l'ancien et du nouveau compte
rendu (`renderToStaticMarkup`). Non testé : travailleur réel, écran dans un
navigateur (batterie J41).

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
un catalogue rédigé en anglais reste hors périmètre. Vérifié en prod le
2026-12-14 avec la question sur le Japon (batterie E7).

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

## Phase 4 : service Python d'extraction de documents (docling)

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

**P5.7** (2026-12-22) : `get_settings` / `set_settings` pour régler un corpus
entier depuis un agent (Claude Code ou autre), comme dans l'onglet du tableau
de bord : la logique du PATCH `/api/chatbots/[id]` est passée dans
`lib/chatbots/updateSettings.ts`, appelée par les deux (mêmes contrôles, mêmes
paliers). Restent au seul tableau de bord : webhook des prospects (envoi de
données vers une adresse externe), outil email, tâches, agenda, documents
générés, logo (fichier). Au passage : passer un corpus en type « catalogue »
depuis ses réglages vérifie maintenant le palier (P1.5), ce que le PATCH ne
faisait pas.

**P5.6** (2026-12-21) : le serveur MCP n'avait aucun outil de tâche ; un
rappel demandé à un agent a dû être écrit directement dans la table `tasks`.
Fait le 2026-12-22 (`69c5fe3`, `lib/mcp/taskTools.ts`) : `list_tasks` pour
toute clé, `create_task` avec le droit d'ajout, `complete_task` avec le droit
de modification, sur la clé ou la connexion OAuth existante ; mêmes règles que
la page Actions (échéance, rappel, priorité), rappel envoyé à la personne qui
a créé la clé. À tester : batterie J17.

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

**P6.15 : grand ménage** (2026-12-23, reprend l'item 106 de `docs/roadmap.md`,
jamais repris jusque-là). Quatre lots : aide client (`docs/onboarding-bot`,
textes à jour des paliers et des fonctions) ; doc technique (déploiement, MCP,
architecture, intégration, RGPD, `CLAUDE.md`, `README`) ; roadmap et passations
(statuts vérifiés contre les commits et la batterie, dette réglée sortie,
anciennes passations rangées dans `docs/archive/`) ; code mort sûr retiré. Le
code « probablement mort » attend la confirmation du fondateur : route DELETE
d'une conversation seule, `totalBytes`, `extractFromUrl`.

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
« [Source n] », crochets d'un caractère. Vérifié en prod le 2026-12-15 avec
la question sur la livraison à Rennes (batterie E12 : téléphone et email
donnés).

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
`docs/archive/prompt-refonte-design.md` (produit, utilisateurs, défauts constatés,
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
téléphone. Détail dans `docs/archive/design-passation.md`.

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

Vérification visuelle : faite en prod par le fondateur le 2026-12-14 (rien
n'avait pu être vu en local, faute de compte de démonstration). Fiches produit
structurées dans le widget : faites le 2026-12-15 (`4dde682`,
`lib/chat/productCards.ts`, voir « Fiches produit dans le widget » en phase 2).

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

**Documents : corbeille écartée (décision technique du 2026-12-10), remplacée :
corbeille faite le 2026-12-14 (`8d5adae`, ci-dessous).** Les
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
OpenAI : 0,017 $ la minute (transcription classique gpt-transcribe : 0,0045 $),
à comparer aux 0,75 crédit la minute facturés.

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
crédit par minute, calculé sur le coût de la transcription (gpt-transcribe,
0,0045 $ la minute depuis le 2026-12-22 ; whisper-1 avant, 0,006 $) face à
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

Dictée testée dans un navigateur par le fondateur le 2026-12-21 (batterie J2,
dictée en direct de P6.14) ; voix de lecture non vérifiée.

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

**P6.16 : surveillance de la production** (2026-12-23). Constat : si le VPS
(Elasticsearch, OCR, travailleur d'import) ne répondait plus, les widgets des
clients répondaient à vide sans que personne ne le sache, et les crons Vercel
ne tournent qu'une fois par jour. Fait :
- Route publique `GET /api/health` (`app/api/health/route.ts`, logique dans
  `lib/monitoring/health.ts`) : quatre vérifications en parallèle, chacune
  bornée à 3 secondes. Supabase : une ligne de `organizations` lue par le
  client admin. Elasticsearch : `ping` du client existant, sans nouvel essai.
  OCR : un `GET` sur `OCR_SERVICE_URL` ; toute réponse compte comme joignable
  (le service répond 404 à un `GET`), **sauf 502, 503 et 504** : derrière
  Caddy, un conteneur OCR arrêté donne un 502 de la passerelle, qui sans
  cette exception passerait pour un service joignable. OCR non configuré :
  « ok » (service optionnel). Travailleur : voir ci-dessous. Réponse 200 si
  tout va bien, 503 sinon, `{ ok, checks: { supabase, elasticsearch, ocr,
  worker } }` avec seulement « ok » ou « ko » ; le détail (raison, code
  d'erreur, statut HTTP, jamais le message d'erreur qui peut contenir une
  adresse) va dans `lib/logger.ts` (`health.check_failed`). En-tête
  `Cache-Control: no-store`, route dynamique, sortie du `proxy.ts` comme
  `/api/mcp` (pas d'appel à Supabase Auth). Protection : limite en mémoire de
  30 appels par minute et par adresse IP (`checkRateLimit`, sans écriture en
  base, contrairement à `rate_hit`), et résultat partagé pendant 10 secondes
  par instance, ce qui borne la charge sur les services quel que soit le
  nombre d'adresses qui appellent.
- Battement de cœur du travailleur : table `service_heartbeats` (migration
  `0072`, RLS sans règle, droits retirés à `anon` et `authenticated`),
  `scripts/import-worker.mts` y écrit son horodatage au démarrage puis toutes
  les 60 secondes (`lib/monitoring/heartbeat.ts`), par une minuterie séparée
  de la boucle : une longue tâche ne l'interrompt pas. Table absente ou base
  injoignable : l'échec est journalisé une fois (`heartbeat.write_failed`)
  jusqu'au prochain succès, jamais de plantage.
- Règle du travailleur : « ko » si le battement a plus de 5 minutes. Le
  contrôle de file proposé (tâche « en file » depuis plus de 15 minutes) est
  étendu : il vaut aussi quand le battement est récent (une minuterie peut
  battre alors que la boucle est bloquée) ou inconnu (table absente avant la
  migration, ou ligne absente avant la reconstruction du travailleur). Une
  tâche en file depuis 15 minutes n'est une panne que si aucune tâche « en
  cours » n'a donné signe de vie (`heartbeat_at`) depuis 10 minutes : un seul
  travailleur traite les tâches l'une après l'autre, et une file derrière un
  long import vivant n'est pas une panne. Sans table et sans file bloquée :
  « ok », journalisé une fois, donc pas de fausse alerte avant la migration.
- Alerte : moniteur externe gratuit (UptimeRobot ou Better Stack) toutes les
  5 minutes sur `/api/health`, procédure dans `docs/deployment.md`, section
  « Surveillance ». Filet quotidien : étape « surveillance » en tête du cron
  `purge-conversations` (3 h UTC, choisi parce que `task-reminders` peut être
  appelé toutes les 10 minutes par un planificateur externe, ce qui
  enverrait un email à chaque passage pendant une panne) : mêmes
  vérifications, appel direct de la fonction, email à `PRODUCT_OWNER_EMAIL`
  (variable existante, déjà « ton adresse ») seulement en cas de panne. Sans
  cette variable : erreur journalisée, aucun email.
- Tests : `lib/monitoring/health.test.ts`, `heartbeat.test.ts`,
  `dailyHealthAlert.test.ts`, `app/api/health/route.test.ts` (27 cas).
  Non testé en vrai : aucun appel réel aux services, migration non
  appliquée, moniteur externe non créé (batterie J35).

**P6.17 : sauvegardes quotidiennes** (2026-12-23). Constat : rien n'était
sauvegardé. Supabase au palier gratuit ne fait aucune sauvegarde (les
quotidiennes sont réservées aux paliers payants et ne couvrent de toute façon
pas les fichiers de Storage) ; l'index Elasticsearch du VPS n'en avait
aucune, et le perdre obligerait à réindexer tous les clients. Fait :
- Service `backup` dans `docker-compose.prod.yml` (image `Dockerfile.backup` :
  mêmes couches npm que le travailleur, plus `pg_dump` 17 et `rclone`),
  script `scripts/backup.mts`, logique dans `lib/backup/`. Une boucle avec
  minuterie (pas de cron système) lance un passage par jour à
  `BACKUP_HOUR_UTC` (2 h UTC par défaut), un seul nouvel essai 2 heures après
  un échec, et un rattrapage 2 minutes après le démarrage si la dernière
  réussite a plus de 25 heures. Verrou fichier (`.lock`, périmé après
  6 heures) : un passage à la fois, même avec un `run --rm backup once`.
  Chaque étape est tentée même si une autre a échoué.
- Elasticsearch : dépôt d'instantanés `fs` (`path.repo` ajouté à la
  configuration d'Elasticsearch, dossier `backups/elasticsearch` monté dans
  les deux conteneurs). Docker crée ce dossier au nom de root : le service le
  donne à l'utilisateur d'Elasticsearch (1000) avant de déclarer le dépôt,
  d'où un montage en lecture et écriture côté `backup` (pas en lecture seule
  comme proposé). Instantané de tous les index hors index système
  (`*,-.*`), sans l'état global, attendu jusqu'à la fin ; rétention sur les
  seuls instantanés `auto-*` (un instantané manuel n'est jamais supprimé),
  ceux en échec ou partiels supprimés.
- Base : `pg_dump` au format custom, deux fichiers par passage :
  `public.dump` (schéma et données de l'application, règles RLS et droits
  compris, `--no-owner`) et `auth.dump` (données des comptes seulement, sans
  `auth.schema_migrations` : le schéma `auth` appartient à Supabase et existe
  dans tout projet ; sans ces données, un nouveau projet n'aurait aucun
  compte et les clés étrangères vers `auth.users` ne se recréeraient pas).
  Le rôle `postgres` de la chaîne Supabase lit le schéma `auth` (le SQL
  Editor tourne avec lui), non vérifié ici par un vrai `pg_dump`. Chaîne de
  connexion `SUPABASE_DB_URL` en mode Session pooler (la connexion directe
  n'est qu'en IPv6 au palier gratuit, le pooler en mode transaction ne permet
  pas `pg_dump`), découpée en variables `PG*` pour le processus fils : jamais
  en argument (visible dans la liste des processus) ni dans les journaux, où
  seule la dernière ligne d'erreur de `pg_dump` est gardée, expurgée de
  l'adresse, de l'utilisateur, du mot de passe et de toute chaîne de
  connexion. Écriture dans un dossier `.partial` renommé seulement si les
  deux fichiers ont réussi.
- Storage : tous les compartiments listés par le client admin (pas une liste
  en dur), parcours récursif paginé, téléchargement de ce qui est nouveau ou
  modifié (taille ou date) ou absent du disque, 4 à la fois ; état dans
  `backups/storage/index.json` (taille, date, type et réglages des
  compartiments, pour la restauration). Objet disparu : marqué supprimé,
  gardé 30 jours, puis effacé. Une erreur de listing arrête l'étape sans rien
  marquer supprimé. Nom d'objet piégé (`..`) ignoré et compté. Mode
  `restore-storage` : crée les compartiments manquants avec leurs réglages et
  envoie les fichiers absents ou de taille différente, sans jamais rien
  supprimer.
- Copie hors du VPS : `rclone` plutôt que `@aws-sdk/client-s3` (aucune
  dépendance npm ajoutée), configuré par variables d'environnement
  (`BACKUP_S3_*`), chiffrement optionnel `rclone crypt` si
  `BACKUP_ENCRYPTION_PASSWORD`. `rclone sync` du dossier entier vers
  `current/`, avec `--backup-dir deleted/<date>` gardé 14 jours : garde-fou si
  le dossier local était vidé (nouveau disque) avant une synchronisation, qui
  sinon effacerait l'historique distant. Variables absentes : sauvegarde
  locale et avertissement `backup.offsite_disabled` à chaque passage ;
  variables à moitié remplies : échec du passage, pour ne pas croire à une
  copie inexistante. Mode `offsite-fetch` pour un nouveau VPS.
- Surveillance : battement `backup` dans `service_heartbeats` (même fonction
  que le travailleur, jamais de plantage) après un passage entièrement
  réussi ; contrôle `backup` ajouté à `/api/health` et au filet quotidien :
  « ko » au-delà de 26 heures, « ok » sans table ou sans aucune sauvegarde
  encore réussie. Aucune migration.
- Modes `verify` (lecture seule : instantanés, copies de la base, état de la
  copie des fichiers, copie hors du VPS, avec leur âge), `restore-es`
  (copie `restored-*` sans alias, sinon l'alias de l'application viserait
  deux index ; `--replace` pour remplacer) et `restore-es-cleanup`.
  Procédures complètes dans `docs/deployment.md`, section 14, dont le
  déménagement du VPS (P0.5).
- Tests : `lib/backup/retention.test.ts`, `storage.test.ts`,
  `postgres.test.ts`, `offsite.test.ts`, `run.test.ts`, `verify.test.ts`, plus
  4 cas `backup` dans `lib/monitoring/health.test.ts` (49 cas nouveaux).
  Non testé en vrai : aucun Docker, aucun `pg_dump` ni `pg_restore`, aucun
  instantané ni restauration Elasticsearch, aucun envoi S3, ni l'image
  construite (paquets `postgresql17-client` et `rclone` d'Alpine supposés
  présents) : batterie J36.

**P6.18, P6.19, P6.20 : retours des testeurs du 2026-12-23** (faits le même
jour, aucune migration).

**P6.19 : confirmation du mot de passe à l'inscription par email.** Champ
« Confirmer le mot de passe » sur `/signup`, mêmes attributs que
`set-password` et `ChangePasswordForm` (étiquette liée, `new-password`,
6 caractères au minimum) et même message « Les deux mots de passe ne
correspondent pas. », vérifié avant tout appel à Supabase
(`signupFormError`, `lib/auth/signupForm.ts`). L'inscription Google ne
change pas.

**P6.20 : nom de l'organisation demandé une seule fois.** Avec la
confirmation d'email, `signUp` ne renvoie pas de session : le nom saisi était
perdu et `CreateOrgForm` le redemandait. Le nom (espaces retirés, 120
caractères au plus comme dans les Paramètres, `maxLength` sur le champ) part
dans les métadonnées de l'utilisateur (`options.data.pending_org_name`). Au
premier accès au tableau de bord sans organisation, `createPendingOrg`
(`lib/auth/pendingOrg.ts`) appelle `create_organization` avec la session de
l'utilisateur (même fonction et même limite de 5 organisations que
`CreateOrgForm`), efface le nom des métadonnées, puis redirige vers
`/dashboard` (la liste des organisations de la requête est en cache). Échec :
`CreateOrgForm` s'affiche avec le nom pré-rempli et la raison
(`describeDbError`, jamais le message brut) ; s'il réussit ensuite, il efface
aussi le nom gardé. Sans nom enregistré (Google, anciens comptes),
`CreateOrgForm` comme avant. Avec session immédiate (confirmation désactivée),
la page d'inscription ne crée plus l'organisation elle-même : elle envoie au
tableau de bord, qui suit le même chemin. Limite : pas de verrou en base, deux
onglets ouverts au même instant au tout premier accès pourraient créer deux
organisations.

**P6.18 : widget masqué au quota épuisé.** `/api/public-chat` répondait 402
après la question, la bulle restait affichée. `loadPublicWidgetConfig` lit
aussi `overage_mode` et appelle `checkQuota` (même calcul que la route, pas
de copie) : `unavailable: true` seulement en mode `block` au-delà du quota du
palier, sans aucun chiffre ; en `auto_bill`, au palier Métier ou si la
consommation ne se lit pas, rien ne change. `/embed` rend alors
`EmbedUnavailable` : pour la bulle et la barre de recherche, un marqueur vide
(fond transparent dès le premier affichage) et un message
`{ source: 'corpus-widget' | 'corpus-search', unavailable: true }` ; `widget.js`
masque l'iframe (`display: none`), seulement pour un message de sa propre
iframe ; un cadre posé à la main affiche « Cet assistant n'est pas disponible
pour le moment. ». Cache : la configuration de `/embed` était gardée
5 minutes, vidée à chaque enregistrement ; la bascule du quota n'a pas
d'événement à écouter au changement de mois (et un changement de palier ou de
réglage de dépassement ne vidait pas ce cache), d'où un délai court plutôt
qu'un vidage : 60 s, relu en arrière-plan par `unstable_cache` (pas d'attente
pour le visiteur). La route garde ses contrôles (402). Le widget de support de
Corpus.ai (`/api/public-chat/config`) et les démos reçoivent l'indicateur sans
le lire.
Testé (Vitest) : validation des deux mots de passe et du nom, lecture des
métadonnées (rien pour un compte Google), création au premier accès puis
effacement du nom, repli avec nom et raison si la création échoue, jamais de
message brut ; configuration « indisponible » seulement en `block` au-delà du
quota (pas en dessous, pas en `auto_bill`, pas au palier Métier, pas en cas
d'échec de lecture), sans chiffre ; `widget.js` qui masque la bulle et la
barre sur message de leur iframe et ignore les autres ; rendu
d'`EmbedUnavailable`. Non testé : vraie inscription avec email de
confirmation, Supabase réel (métadonnées, `updateUser` depuis un composant
serveur), cache de Vercel, vrai site client (batterie J38 à J40).

## Écarts fonctionnels avec Genial : détail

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

**G2** (2026-12-23) : barre de recherche conversationnelle posée dans une page
du site du client, à la place de son moteur par mots-clés.
- Intégration : le même `public/widget.js`, avec `data-mode="search"`, et un
  conteneur `<div data-corpus-search></div>` là où la barre doit apparaître.
  Le script insère dans ce conteneur (le site garde ses classes CSS) une
  iframe pleine largeur vers `/embed/[id]?mode=search`, sans bulle.
  `data-primary-color` et `data-placeholder` (texte du champ, 80 caractères)
  facultatifs. La bulle n'a pas changé ; les deux peuvent cohabiter.
- Hauteur : la page mesure son contenu (`ResizeObserver`) et envoie
  `{ source: 'corpus-search', height }` par `postMessage` ; `widget.js`
  n'accepte que les messages de sa propre iframe et borne la hauteur (48 à
  20 000 px). Pas d'ascenseur interne : la barre pousse la page comme un bloc
  HTML.
- Écran (`components/EmbedSearchWidget.tsx`) : champ et bouton Rechercher,
  questions suggérées du corpus en exemples sous le champ vide, puis la
  demande, la réponse, les cartes produit en grille (`ProductCards`,
  présentation `grid`) et les sources ; champ « Affiner la recherche » qui
  continue la même conversation, bouton « Nouvelle recherche ». Une recherche
  lancée depuis le champ principal repart d'une nouvelle conversation ; les
  étapes précédentes restent consultables, repliées. Cartes sous le texte et
  non au-dessus : elles arrivent à la fin du flux et auraient poussé le texte
  en cours de lecture. Mentions « Vous échangez avec un assistant IA » et
  « Propulsé par Corpus.ai » (selon le palier) identiques au widget,
  `aria-live` et `aria-busy` sur le résultat, libellés sur les champs.
- Sécurité et paliers inchangés : même route `/api/public-chat` (sites
  autorisés, limites par visiteur et par IP, quota, liste noire), même
  identifiant de visiteur que la bulle, même CSP `frame-ancestors` posée par
  `proxy.ts` sur `/embed/[id]` quel que soit le paramètre. Cartes produit
  toujours réservées à PME et Métier et soumises à leur réglage.
- Code partagé avec le chat sans changer son comportement : identifiant de
  visiteur (`lib/chat/visitorId.ts`), lecture du flux SSE et application des
  événements à la réponse (`lib/chat/chatStream.ts`), rendu Markdown
  (`components/chat/AssistantMarkdown.tsx`), mentions
  (`components/chat/AiDisclosure.tsx`), étapes de chargement
  (`lib/chat/loadingMessages.ts`), sortis de `ChatWidget.tsx`. Règles de la
  page dans `lib/chat/embedSearch.ts` (mode, texte du champ, codes
  d'intégration).
- Dashboard : onglet Installer, section « Barre de recherche » avec le code et
  le bouton Copier ; Aide, rubrique « Intégrer le widget ».
- Tests : `embedSearch`, `chatStream`, `visitorId`, étapes de chargement,
  et `public/widget.js` exécuté dans jsdom (bulle inchangée, iframe dans le
  conteneur, paramètres, hauteur, conteneur absent). Non fait : ni reprise
  de la recherche au rechargement, ni fichier, ni dictée, ni lecture à voix
  haute, ni pouce utile ou pas utile dans ce mode ; ni recherche lancée depuis
  un paramètre d'adresse (`?q=`) du site.
- Non vérifié dans un navigateur ni sur un site tiers (batterie J26).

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

## Tests en prod, passation et audit du 2026-12-22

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

**Démos, widget et posture vendeuse (21 et 22/12, passation du 2026-12-22)**

Fait et poussé (détail dans les commits et la batterie, section J) :
- Démos : même menu que l'accueil (`components/landing/TopNav.tsx`, partagé),
  bouton « Nouvelle conversation » dans les deux widgets, fenêtre « Voir les
  réglages et le catalogue » en lecture seule (catalogue, comportement,
  critères, options, lus en direct sur les corpus ; pas de compte de démo
  dans le dashboard, décision du fondateur). Comportements des deux démos
  réécrits en conseiller-vendeur (solution conseillée, panier chiffré HT et
  TTC ou total famille, alternatives, substitut en stock, question finale).
- Cartes produit dans l'ordre de la réponse, produits en rupture en dernier.
- Widget public : conversation neuve après 24 h sans message
  (`lib/chat/conversationResume.ts`) ; réglages de /embed en cache 5 min vidé
  à chaque enregistrement (`lib/chat/cachedWidgetConfig.ts`).
- Bulle d'invitation du widget (migration 0064 appliquée) : 1,5 seconde
  après l'arrivée, à côté du bouton fermé ; activée par défaut pour tous les
  widgets, y compris ceux déjà installés (décision du fondateur) ; texte
  personnalisable (120 caractères) dans l'onglet Widget ; ne revient pas
  chez un visiteur qui a déjà ouvert le chat, ni 7 jours après fermeture ;
  aperçu `?corpus_teaser=1`, fond transparent dès le chargement.
- Critères du catalogue : « Lecture des demandes » renommée et expliquée
  (« Comment vos clients le disent », « Valeurs qui ne sont pas des
  produits » en pastilles), section ajoutée à
  `docs/onboarding-bot/04-importer-ses-contenus.md`.
- Posture vendeuse par défaut dans les trois comportements de départ des
  catalogues (`lib/ai/prompts.ts` : catalogue, voyage, matériaux). Les corpus
  existants gardent leur texte.

À reprendre :
- Pages d'aide rechargées dans le corpus du bot de support le 22/12 ; à
  recharger après chaque modification de `docs/onboarding-bot`.
- Tests de la batterie à faire par le fondateur : J1 à J25 (rendu de la
  bulle et des démos, réglages des critères, MCP, audit du 22/12), plus les
  sections B à I restantes.
- P1.1, P1.3, P1.4 attendent les prix ; lancement (domaine, Resend sur ce
  domaine, Stripe live, VPS France) attend le fondateur.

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
   activer par le fondateur (Authentication > Providers > Email), suivi en P0.7.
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


### 2026-12-23 (soir) : page Modèles et avis sur l'onglet Installer

- P6.21 (`e98c1d4`) : sur la page Modèles, les modèles de comportement prenaient toute la page et cachaient les modèles de catalogue, vides, tout en bas (retour du fondateur). Modèles de catalogue passés en tête dans un tableau compact (hauteur limitée, défilement interne, critères dépliables), texte des modèles de comportement replié sur 4 lignes avec un dépliant (`<details>` natif, sans JavaScript), états vides réduits à une ligne. Batterie J42.
- G2 barre de recherche : le fondateur l'avait prise pour une recherche dans la conversation ; c'est une seconde façon d'installer le même bot (champ posé dans la page). Pas d'interrupteur dédié : décidé le 2026-12-23 de ne pas en ajouter (le code collé ou non et les sites autorisés suffisent).
- P6.22 proposé : onglet Installer jugé « trop tech » et fouillis par les collègues du fondateur (9 blocs mêlant mise en ligne, apparence et capacités, deux codes affichés, couleur à changer dans le code, « Publication » et « Visibilité » en doublon). Proposition détaillée dans la ligne P6.22 ; rien de codé, attend son feu vert.

### 2026-12-23 (soir, suite) : P6.22, onglets Installer et Personnaliser

- Feu vert du fondateur sur les points 1 à 3 de la proposition ; le point 4 (identité de l'organisation) attend sa confirmation.
- Écart avec la proposition : « Publication » et « Visibilité » ne sont pas fusionnées. « Visibilité » change `use_case` (corpus public ou assistant d'équipe, donc les onglets eux-mêmes), alors que la mise en ligne est `is_public`. Gardée dans Réglages sous le titre « Pour qui est ce corpus ? » ; l'Installer a son propre bouton « Mettre en ligne / hors ligne ».
- Installer (`components/InstallGuide.tsx`, règles dans `lib/chat/installGuide.ts`) : choix bulle ou barre gardé sur l'appareil (`localStorage`, il ne change que le code affiché) ; adresse tapée ramenée à son origine, version avec ou sans `www` ajoutée pour un domaine principal (pas pour un autre sous-domaine) ; message pour le webmaster ; pas à pas WordPress (extension WPCode), Wix (Code personnalisé, forfait Premium), Shopify (theme.liquid) écrits de mémoire, à vérifier sur un vrai site (J43). `EmbedCode.tsx` et `EmbedSettingsForm.tsx` supprimés.
- Personnaliser (`_tabs/AppearanceTab.tsx`, `components/WidgetPreview.tsx`, `components/WidgetColorForm.tsx`) : aperçu par le vrai `ChatWidget` sur `/api/chat`, alimenté à chaque frappe ; couleur dans `chatbots.widget_color` (migration 0073, appliquée et vérifiée le 2026-12-23), `data-primary-color` et `?color=` restent prioritaires.
- Capacités : fichiers, lecture des fichiers, dictée des visiteurs et nouvelle carte « Fiches produit » réglés sur place (`tab: null`).
- Aide (05, 02, 08, 09), page Documentation, visite guidée, `integration.md`, `architecture.md` à jour ; pages d'aide rechargées dans le bot de support.
- Rendu non vu à l'écran : typecheck, tests et `next build` seulement.

### 2026-12-23 (nuit) : P6.23, bulles d'aide « i », lots 1 à 3

- Feu vert du fondateur sur la proposition de l'état des lieux (`docs/audit-aide-ecrans-2026-12.md`), lots 1 à 3 d'abord.
- `components/ui/InfoTip.tsx` : bouton « i » (`aria-label` « Aide : … »), bulle en position fixe calculée à l'ouverture pour n'être jamais coupée par un tableau qui défile (seul `style` en ligne, coordonnées), ouverte au survol ou au toucher, fermée par Échap ou un clic ailleurs ; le clic ne coche pas la case du `<label>` qui la contient. `DeveloperDetails` replie le technique.
- Lot 1, Prospects et intégrations : réglages renommés (« Recevoir les demandes de rappel par email », « Repérer les visiteurs intéressés », « Ce qui fait un bon prospect pour vous », « Envoyer les prospects vers votre CRM », « Clé de vérification »), badges « Agentique » retirés, signature HMAC repliée sous « Pour votre développeur », renvois « ci-dessus » remplacés.
- Lot 2, Connaissances : lecture approfondie, mise à jour des pages, « Tout le site » et filtre d'adresses, « Ce que le corpus a lu », relevé des actions des enregistrements.
- Lot 3, Catalogue : critères de recherche, colonnes Critère, Type, Unité, Colonnes reconnues, « Comment vos clients le disent », « Valeurs qui ne sont pas des produits », options d'import, mise à jour automatique.
- Aide 03, 04, 06 et page Documentation alignées sur les nouveaux libellés, pages rechargées dans le bot de support. Rendu non vu à l'écran (typecheck, tests, build).

### 2026-12-23 (nuit, suite) : retours du fondateur à l'écran

- Couleur du widget : le texte « Couleur par défaut » était coupé dans un champ trop étroit (« Couleur par d ») ; le champ montre « Ex. #0f766e » et « Couleur par défaut » s'affiche en clair à côté.
- En-tête d'un corpus sur téléphone : bouton « Ouvrir le chat » collé au titre, onglets et volets coupés dans une bande qui défilait sans barre visible. Le bouton passe sous le titre, onglets et volets passent à la ligne sous 640 px (`components/CorpusTabsNav.tsx`). Batterie J50.
- Ajout de pages « Tout le site » : 500 pages lancées par erreur sans moyen d'arrêter (le bouton Annuler était désactivé pendant l'ajout). Bouton « Arrêter l'ajout » pendant les vagues (`components/UrlUploader.tsx`) : vérifié avant chaque page, les pages déjà envoyées restent et finissent d'être lues, message du nombre ajouté. Aide 04 et 08 à jour, batterie J51.
- Puis : recharger la page coupait l'ajout sans trace (la boucle tourne dans le navigateur). Les pages restantes sont gardées sur l'appareil (`lib/documents/pendingSiteImport.ts`, `localStorage`) et un encadré propose « Reprendre l'ajout » ou « Abandonner » (batterie J52). Limite : la reprise ne vaut que sur le même navigateur ; un ajout tenu côté serveur (par le travailleur, comme les catalogues) le rendrait indépendant de la page, avec une migration : à décider si les imports de site deviennent fréquents.
- Listes de l'onglet Connaissances : 200 produits par page (trop long) et pas de recherche sur les autres documents, limités aux 500 plus récents. Les deux listes ont la même barre (`components/DocumentListToolbar.tsx`, règles dans `lib/documents/listView.ts`) : recherche par nom, 50 par page par défaut, 100, 200 ou 1000 au choix, pages, chacune gardant ses réglages quand on navigue dans l'autre ; « Tout sélectionner » ne prend que ce qui est affiché, donc le résultat de la recherche. Adresse : `produits`, `page`, `par` pour les produits, `docs`, `dpage`, `dpar` pour les autres documents. Aide 04, batterie J53.
- Revue du reste du tableau de bord dans le code (tableaux, largeurs fixes, rangées sans retour à la ligne) : rien d'autre d'évident. Un contrôle à l'écran, page par page à 375 px, demande un compte de test (proposé au fondateur).

### 2026-12-24 : P6.24, CPU Vercel

- Alerte Vercel : 75 % des 4 h gratuites de « Fluid Active CPU » ; 2 h 57 sur 30 jours pour rag-sass (4 min 11 pour mon-accompagnateur). Graphique : 4 à 9 min par jour, pics de 11 à 15 min les jours de tests.
- Hypothèse « lecture des documents » écartée : en base (`usage_events`, `documents`), presque aucun ajout la plupart des jours ; seul le 8 décembre (330 documents par MCP) explique un pic. Pages web relues chaque jour : 14 en tout, négligeable.
- Journaux Supabase du 23 décembre (gardés un jour seulement) : appels de Vercel vers la base calqués sur les sessions du fondateur (1 362 à 13 h, 2 051 à 19 h, 12 à 20 par heure la nuit), widgets des clients environ 300 chargements par jour. Pic à 197 contrôles de session par minute : impossible au clic, c'est l'interrogation automatique.
- **Mesure « avant » (référence)** : ajout de 11 pages « Tout le site » entre 19 h 49 et 19 h 57 UTC le 23 décembre : 604 contrôles de session (`/auth/v1/user`) et 1 234 appels de Vercel vers la base, soit environ 55 contrôles et 112 appels par page ajoutée. Requêtes anonymes (20 fois `widget.js`, 5 fois l'accueil, le 24 à 8 h 19) : aucun appel à la base, d'où l'abandon du point 1 (contrôle de session des requêtes publiques).
- Fait : suivi de lecture groupé (`lib/documents/statusPolling.ts`, route `POST /api/documents/status`) une requête pour tous les documents suivis, toutes les 5 s puis ×1,5 tant que rien ne change, 20 s au plus, dans l'ajout de pages, l'envoi de fichiers (une actualisation après l'envoi au lieu d'une par fichier), l'enregistrement vocal et l'analyse de pièces ; suivi des imports de catalogue de 3 s à 5 s ; préchargement coupé (`prefetch={false}`) sur le menu latéral, les onglets d'un corpus, les pages des listes et `ButtonLink` par défaut.
- **Mesure « après »** : refaire le même ajout d'une dizaine de pages (batterie J54) et une navigation de 10 onglets (J55), noter l'heure ; compter dans les journaux Supabase les `/auth/v1/user` et les appels venant d'Amazon (Vercel) sur la fenêtre, rapportés à une page ajoutée ou à un clic. Si la baisse est nulle, annuler les commits de P6.24. Puis comparer le CPU Vercel d'une journée de tests comparable.
- Point 4 (pages lourdes, onglet Connaissances) : pas mesurable d'ici sans le détail par route de Vercel Observability ; la liste des produits à 50 par page au lieu de 200 (2026-12-23) allège déjà le rendu.

### 2026-12-24 : P6.25, administration de la plateforme

- Demande du fondateur : un panneau pour voir le nombre de questions et les questions sans réponse de tous les clients, d'abord pensé avec une connexion écrite en dur. Écarté : identifiant dans le code (resterait dans l'historique git) ; retenu : session normale et liste `ADMIN_USER_IDS` sur Vercel (`lib/admin/platformAdmin.ts`), vérifiée côté serveur, page introuvable sinon, non indexée.
- RGPD : pour les conversations de leurs visiteurs, les clients sont responsables de traitement et Corpus.ai sous-traitant. Chiffres sans contenu pour toutes les organisations ; texte des questions sans réponse seulement sur autorisation du client (`organizations.support_access`, migration 0074), consultations journalisées (`admin_access_log`, client admin seulement). Politique de confidentialité (finalités, durée du journal) et CGU (propriété des contenus) complétées, date au 24 décembre 2026 ; aide 07.
- La page lit avec le client admin, hors RLS par nature (vue de toutes les organisations) : contrôle d'accès côté serveur dans la page même. Statistiques sans réponse calculées par `loadChatbotStats` (même règle que l'onglet Suivi du client, petites phrases écartées), seulement pour les corpus qui ont eu des questions sur 30 jours.
- Crédits OpenAI : pas d'API du solde prépayé ; dépense du mois par l'API « organization/costs » avec une clé Admin (`lib/admin/openaiCosts.ts`).
- Pas encore : double authentification du compte administrateur (Supabase la permet, l'app ne la propose pas encore), entrée dans le menu latéral (lien dans Paramètres pour les administrateurs seulement).

### 2026-12-24 : 25 lignes par défaut, partout

- Demande du fondateur (capture de la corbeille : 500 lignes d'un coup, titre « Corbeille (500) » faux car la lecture s'arrêtait à 500). Toutes les listes : 25 lignes par défaut, 50, 100, 200 ou 1000 au choix (`lib/documents/listView.ts`, sélecteur `components/PageSizeLinks.tsx`) : produits, autres documents et corbeille de Connaissances (la corbeille a désormais recherche, pages et vrai total, adresse `corbeille`, `cpage`, `cpar`) ; Bibliothèque, documents importés et générés (paramètre `par`, gardé quand on filtre) ; conversations (tranches dans le navigateur, « Afficher N à la fois »).
- Corbeille vérifiée sur téléphone (390 px, compte de test recréé puis supprimé) : vrai total, recherche (« conte », 5 résultats), 100 par page et page 2, rien ne dépasse.
- Tests mis à jour pour ce changement voulu (défaut 50 devenu 25, `size` ajouté aux filtres de la Bibliothèque) : signalé au fondateur. Aide 04, batterie J62.

### 2026-12-24 : P6.25, capacités dans l'administration

- Demande du fondateur : voir les plafonds (espace du VPS, index, Vercel) parce qu'il y en aura même en payant. Section « Capacités » (`lib/admin/platformCapacity.ts`) : base et fichiers Supabase par la fonction `platform_capacity()` (migration 0075, service role seulement, vérifié : ni anon ni membre), plafonds du palier gratuit en constantes (500 Mo, 1 Go) ; disque du VPS par les statistiques de nœud d'Elasticsearch (ses données sont sur ce disque) et taille de l'index ; jauges ambre à 75 %, rouge à 90 % (`components/ui/ProgressBar.tsx`, partagé avec l'import de catalogue). Vercel : pas d'API publique de consommation, lien vers son tableau de bord.

### 2026-12-24 : contrôle du tableau de bord sur téléphone

- Compte de test temporaire (membre de l'organisation AlexMedia, adresse en .invalid, créé en base avec l'accord du fondateur, supprimé le jour même après le contrôle, adhésion comprise) ; Edge sans interface à 390 x 844, connexion par le vrai formulaire, 27 écrans du tableau de bord et 11 pages publiques : aucune largeur qui dépasse au sens strict, mais les captures montrent trois défauts.
- Paramètres, « Mon compte » : cartes plus larges que l'écran (email long dans une grille sans colonne déclarée, coupé par un parent qui masque le débordement). Correction générale dans `app/globals.css` : toute grille sans `grid-cols-*` a une colonne `minmax(0, 1fr)` ; même cause pour le champ de la bulle d'invitation dans Personnaliser.
- Connaissances : la liste « Mise à jour automatique des pages web » sortait de sa carte ; ce réglage et la mise à jour automatique du catalogue s'empilent sous 640 px.
- Recherche des listes : texte du champ coupé ; remplacé par « Nom du produit », « Nom du document ».
- Non corrigé : la bulle du bot de support, fixe en bas à droite, recouvre un peu de contenu au défilement (comportement habituel d'un widget).

### 2026-12-24 : P6.23 lots 4 à 7, P6.26

- Feu vert du fondateur pour tous les travaux de la roadmap faisables sans lui, migrations comprises ; il fera tous les tests d'un coup ensuite.
- P6.23, lots 4 à 7 : bulles sur Comportement, Général, Capacités, Connecteurs, Paramètres et la jauge de crédits. `TabSection` accepte `help`. Textes gris raccourcis, renvois « ci-dessus » et « plus bas » remplacés par le nom de la carte, « Zone de danger » devenue « Supprimer ce corpus » ou « Supprimer l'organisation », « Indexation assistée par IA » renommée partout « Lecture approfondie par l'IA » (nom déjà affiché dans Connaissances).
- Corrigé au passage : la page Connecteurs disait qu'un outil IA ne peut « jamais modifier ni supprimer » et n'écrit que dans les corpus privés, faux depuis les droits par clé.
- P6.26 : `lib/catalog/hintRules.ts` lit et réécrit le texte `hints` existant (`a : b ; c : d`), donc ni migration ni changement du moteur. Le bloc d'aide ne se replie plus quand on vide une règle.
- Rendu non vu à l'écran (typecheck et tests seulement).

### 2026-12-24 : P6.27, double authentification

- Supabase Auth (codes TOTP), `components/TwoFactorSettings.tsx` et page `/verification`. `proxy.ts` y envoie tout compte dont le code n'a pas été saisi, et refuse les routes d'API des membres (403) ; les routes des visiteurs, de Stripe et des tâches planifiées ne sont pas concernées (`lib/auth/secondFactor.ts`).
- Migration 0076 : `session_second_factor_ok()` ajoutée à `is_org_member`, `is_org_admin` et `is_org_owner`, par lesquelles passent toutes les policies : un mot de passe volé ne suffit pas non plus en appelant l'API Supabase directement. Vérifié en prod dans une transaction annulée : accès sans facteur, refus avec facteur et sans code, accès avec le code.
- Pas de codes de secours chez Supabase : la clé affichée à l'activation en tient lieu. Téléphone et clé perdus : supprimer le facteur dans Supabase (Authentication, Users), après avoir vérifié l'identité de la personne.
- `next build` compile sur le VPS mais s'arrête au rendu de `/demos`, faute de variables Supabase sur cette machine : sans rapport avec le code.

### 2026-12-24 : P3.28, P5.8 (première partie), P6.15 (suite)

- P3.28 : `lightenPageHtml` retire scripts, styles, dessins SVG, commentaires, images intégrées et attributs de mise en page avant d'enregistrer l'original d'une page. Le texte est extrait du HTML complet, donc l'indexation ne change pas ; les données produit JSON-LD restent dans l'original.
- P5.8, catalogue par adresse : la logique de `/api/imports/from-url` est passée dans `lib/catalog/importFromAddress.ts`, partagée avec l'outil MCP `import_catalog` (`filename` ou `url`, pas les deux). Mêmes protections contre les adresses internes. Par MCP, pas de confirmation des champs à l'écran.
- P5.8, anciennes versions : `update_document` copie l'original dans `versions/` du corpus avant de l'écraser, le journal garde le chemin (`previous.kind = 'document'`), « Restaurer l'ancienne version » le remet et relance l'indexation. Aucune migration. Copie en échec : la modification se fait quand même, sans retour possible. Purge quotidienne à 90 jours, ou dès que le document est effacé pour de bon. Ces copies comptent dans l'espace de stockage de l'organisation.
- P6.15 : `totalBytes` et `extractFromUrl` retirés (utilisés seulement par des tests). Test de `totalBytes` supprimé avec la fonction ; les tests d'`extractFromUrl` visent maintenant `extractPageFromUrl`, assertions inchangées. Les trois suppressions dans l'index passent en `conflicts: 'proceed'`, avec trois passages au plus, puis une erreur s'il reste des segments.
- Migration 0077 (plafond de suppressions, import de site par le travailleur) : écrite, pas appliquée (appel interrompu, vérifié : rien en base), en attente du fondateur.
- Typecheck et 1 193 tests au vert ; rien vu à l'écran ni essayé sur un vrai site.

### 2026-12-24 (nuit) : P5.8 (fin), P6.15 (fin)

- Demande du fondateur : reprendre la roadmap en autonomie, sans migration ni outil MCP à confirmer. La session précédente attendait sa confirmation pour appliquer la migration 0077 ; tout le code ci-dessous marche sans elle.
- Plafond de suppressions : 500 documents par jour (UTC) et par clé (`takeMcpDeletions`, `lib/mcp/writeJournal.ts`), compté avant de supprimer ; au-delà, rien n'est supprimé et l'outil renvoie vers le tableau de bord. Avec la migration, compteur exact (`mcp_rate_add`) ; avant, compte d'après le journal, donc deux appels au même instant peuvent dépasser un peu.
- Outils MCP `find_site_pages` (liste les pages, n'ajoute rien), `add_urls` (pages déjà présentes ignorées ; 20 par appel, indexées tout de suite ; au-delà, confiées au travailleur s'il est prêt, sinon refus qui demande de découper) et `get_site_import` (suivi).
- Import de site par le travailleur : file `site_imports`, traitée à côté des catalogues (`scripts/import-worker.mts`), 3 pages à la fois, arrêt à tout moment, reprise sans doublon après une interruption. Le travailleur écrit un battement `site-imports` seulement si la migration est là ; l'app ne lui confie un import que si ce battement a moins de 5 minutes. Sinon l'écran ajoute les pages lui-même, comme avant.
- Différence à l'écran une fois actif : un import plus grand que la place restante dans le palier est refusé d'emblée, au lieu de s'arrêter en route.
- P6.15 : statuts relus ; « travailleur à reconstruire » retiré là où il l'a été le 2026-12-23, dette à jour.
- Typecheck, 1 209 tests et compilation au vert ; rien vu à l'écran, rien essayé sur un vrai site ni avec la vraie table.

### 2026-12-24 (nuit) : G5, modèles par métier interne

- Six modèles de comportement pour les corpus « Documents internes » : achats, RH, marketing, finance, juridique, informatique (`lib/ai/prompts.ts`). Ils reviennent sur le choix du 2026-11-29 (pas de modèle par métier) ; à retirer sans effet sur les corpus existants si la liste paraît trop longue.
- Garde-fous propres à chaque métier : pas de donnée personnelle (RH), pas d'avis juridique ou fiscal, jamais de mot de passe. Réponses non évaluées avec un vrai modèle (batterie J76).

### 2026-12-24 (nuit) : P6.28, audit du code

Corrigé :
- **Suppression d'un corpus** : l'index, les fichiers et le logo étaient effacés avant le contrôle des droits, et le refus du RLS ne renvoie pas d'erreur : un simple membre pouvait vider un corpus et lire « supprimé ». Rôle vérifié d'abord.
- **Adresses internes** (`lib/ssrfGuard.ts`) : une adresse IPv4 écrite en IPv6 (`::ffff:127.0.0.1`), `fe90::` à `febf::` et plusieurs plages réservées passaient. Listes complètes et testées.
- **Fichiers Word** : la table de styles fournie par le fichier n'est plus lue (faille connue de `mammoth`).
- **Organisation supprimée** : son abonnement Stripe continuait d'être prélevé. Il est résilié d'abord ; en cas d'échec, rien n'est supprimé. Les anciennes versions de documents (P5.8) sont effacées aussi.
- **Dépassement** : prélèvement enregistré après coup, sans contrôle ; un échec d'écriture aurait fait prélever deux fois. La ligne est écrite avant (`lib/billing/overage.ts`). Réponse de Stripe perdue : on garde la ligne, `cron.charge_overage_uncertain` est journalisé et le paiement se vérifie à la main.
- **Webhook Stripe** : une panne de base répondait 200, l'événement était perdu et le client payant restait sur son ancien palier. Il répond 500, Stripe renvoie ; l'état de l'abonnement est relu chez Stripe, un événement en retard ne rouvre donc rien.
- **Erreurs passées sous silence** : annulation d'un import, statut final d'un document (restait « en cours »), retrait d'un document généré de la mémoire, suppression d'un modèle par un membre.

Vu, pas corrigé :
- `cross-spawn` (critique, mais sous Windows seulement et par des outils), `mammoth` (contourné), `parse5` par `jsdom` 24 (une page piégée peut bloquer l'analyse) : mises à jour à accepter.
- Réponse DNS qui change entre le contrôle et la connexion (limite déjà connue) : demande une bibliothèque de plus.
- `purge-conversations` accepte un appel sans secret si `CRON_SECRET` manque sur Vercel : à vérifier (liste du fondateur).
- Pas de code mort, pas de `console.log`, pas de couleur en dur, pas de test ignoré.

### 2026-12-24 (nuit) : API publique (G12), partage (G1), page d'état (G15)

- **API `/api/v1`** (`lib/api/publicApi.ts`, `docs/api.md`) : `GET /corpora`, `POST /search`, `POST /answer`. Mêmes clés, corpus ouverts, débit et crédits que le serveur MCP ; même code pour chercher et répondre. Lecture seule, sans CORS : la clé ne doit pas se trouver dans une page web.
- **Partage** (`lib/chat/shareProducts.ts`) : menu de partage de l'appareil, sinon copie. Barre de recherche seulement : `widget.js` délègue ce droit à son iframe, la bulle garde le micro seul (vérifié par un test existant).
- **Page `/etat`** (`lib/monitoring/publicStatus.ts`) : même vérification que `/api/health`, en mots de client. La sauvegarde n'y figure pas : son retard ne coupe rien. Hébergée avec l'app : si Vercel tombe, elle tombe aussi.

Laissés de côté : carte géographique (service de cartes à choisir), brief de réunion (G6), HubSpot, WhatsApp, prix en temps réel (comptes ou API d'un tiers), journal d'activité complet (migration).

### 2026-12-25 : migration 0077 appliquée

- Migration `0077_site_imports.sql` appliquée en production avec l'accord du fondateur (version `20261225100136`) : table `site_imports`, ses index, sa règle de lecture, `claim_site_import` et `mcp_rate_add`. Le compteur de suppressions par clé MCP est donc exact à partir de maintenant.
- L'alerte « opérations destructives » de l'outil Supabase était un faux positif : `drop policy if exists` sur une règle recréée trois lignes plus bas, et un `update ... where` à l'intérieur du corps de `claim_site_import`. Aucun `drop table`, `delete` ni `truncate` ; la seule table visée est créée par la migration elle-même.
- Reste à faire par le fondateur : reconstruire le `worker` sur le VPS, sans quoi l'ajout de pages continue de passer par le navigateur comme avant. Le journal ne doit plus contenir `site_imports.unavailable`.
- Cause du blocage de la veille : la session Claude du VPS tournait hors `tmux` (le `tmux new -s claude` avait échoué sur `duplicate session`), donc le process est mort avec la connexion, en laissant sans réponse la demande de confirmation de la migration. Rien n'était perdu pour autant : tout le code avait été poussé. Séquence à utiliser sur le VPS : `tmux new -A -s claude`, puis `Ctrl+b d` pour détacher.
- Typecheck et 1 209 tests au vert après rapatriement des quatre commits de la nuit.

### 2026-12-25 : P6.29, optimisations de la base

- Mesuré en prod : 26 clés étrangères sans index, 3 règles d'accès qui appellent `auth.uid()` à chaque ligne. Tables encore petites (8 123 documents, 50 conversations, 938 lignes de consommation) : aucun gain visible attendu aujourd'hui, c'est pour la montée en charge.
- Migration 0078 : index et `alter policy` seulement, pour ne rien supprimer ni laisser une table sans règle. Appliquée le jour même avec l'accord du fondateur (version `20261225115631`), vérifiée : règles réécrites à droits égaux, aucun index invalide. `documents.api_key_id` garde son index partiel existant (même nom, donc non recréé), qui suffit.
- Relevé de consommation (`usage_events`) : 13 mois entiers gardés, purge dans la tâche quotidienne. Le plus ancien date du 2026-11-29 : rien ne sera effacé avant janvier 2028.
- P6.28 et le travail de la nuit (G1, G5, G12, G15) poussés en production avec l'accord du fondateur.

### 2026-12-25 : P6.22 point 4, identité de marque ; mise à jour de mammoth

- Paramètres, « Votre marque » (`components/OrgBrandForm.tsx`, `/api/organizations/[id]/brand`) : logo, nom de l'assistant et couleur, réservés aux propriétaires et administrateurs. Chaque réglage vide d'un corpus reprend celui de l'organisation (`lib/chat/orgBrand.ts`) : widget, barre de recherche, aperçu, Tester et chat de l'équipe. Les corpus déjà réglés ne changent pas.
- Limite : un corpus ne peut pas demander « aucun logo » quand l'organisation en a un ; il faut lui en donner un autre.
- Migration 0079 : trois colonnes sur `organizations`, appliquée le jour même avec l'accord du fondateur ; sans elle, la section est cachée et rien ne change.
- `mammoth` 1.12.1 vers 1.13.1 (`package-lock.json` seul), essayé sur un vrai .docx avec tableau. `cross-spawn` reste en 7.0.6 : `@opencode-ai/sdk`, dépendance de `promptfoo`, exige cette version exacte.
- Rien vu à l'écran.

### 2026-12-25 : jsdom 31, essai annulé (panne de quelques minutes)

- Mise à jour poussée puis annulée : en production, toute route qui charge `lib/rag/extract.ts` répondait 500 (ajout de pages et de documents, import par adresse, serveur MCP, rappels). `/api/health` restait vert, car il ne charge pas cette bibliothèque.
- Cause : `jsdom` 31 charge par `require()` des modules ES (`@exodus/bytes`). Node 24 l'accepte sur le VPS, l'exécution de Vercel le refuse (`ERR_REQUIRE_ESM`). Compilation, tests et application démarrée localement ne pouvaient pas le voir.
- Aucun rappel manqué : le planificateur repasse toutes les quelques minutes, contrôlé en base.
- Règle pour la suite : une bibliothèque serveur qui change de version majeure s'essaie d'abord sur un déploiement de prévisualisation Vercel (branche à part), jamais directement sur `main`.
- La faille de `parse5` reste donc ouverte : une page piégée, ajoutée par un membre, peut bloquer l'analyse de cette page.

### 2026-12-25 : sauvegardes répétées de bout en bout (P6.17), organisation en double (P6.30)

- Répétition sur le VPS, hors production et avec de fausses données : vraie image de sauvegarde, PostgreSQL 17, Elasticsearch 8.19.23, stockage S3 local, Storage de Supabase simulé. `once` et `verify` réussis ; copie distante chiffrée puis récupérée dans un dossier vide ; index effacé puis restauré ; base restaurée dans une base vierge (28 tables, 62 règles d'accès, 16 fonctions, compte et organisation identiques).
- Pas encore essayé : le vrai Supabase et le vrai fournisseur S3 (première mise en service). Production relevée : PostgreSQL 17.6 (le client 17 de l'image convient), base de 23 Mo, 60 fichiers pour 4 Mo.
- `scripts/setup-backup.sh` : mise en service guidée, essayée avec un faux Docker (mauvais port, sans S3, relance avec S3, échec de la première sauvegarde).
- P6.30 : deux créations simultanées donnaient deux organisations (reproduit), une seule avec la migration 0080 (verrou par utilisateur, même nom redemandé dans la minute). Limite de cinq organisations et refus sans connexion inchangés. Migration appliquée en production le même jour, avec l'accord du fondateur.

### 2026-12-25 : P6.31, durée des dictées imposée par le serveur

- Avant, le navigateur recevait un jeton OpenAI : réutilisé hors du widget, il permettait de dicter bien au-delà de 60 s à nos frais. Maintenant nos routes ouvrent la session (`POST /v1/realtime/calls`), gardent le jeton et raccrochent (`/hangup`) 10 s après la durée maximale, même si le navigateur ne coopère pas.
- Raccrochage avec la clé du projet, puis avec le jeton de la session si OpenAI ne reconnaît pas l'appel. Session sans identifiant : refusée, le navigateur passe à la dictée enregistrée, déjà bornée. Même repli pour une page ouverte avant la mise à jour.
- Coût : la fonction Vercel attend la fin (70 s par dictée de visiteur, 190 s pour un membre), presque sans calcul.
- Vérifié par 8 tests avec un faux OpenAI ; l'échange réel ne l'est pas encore (événements `dictation.limit_enforced` ou `dictation.hangup_failed` dans les journaux Vercel, gardés une heure). Aucun assistant n'avait la dictée des visiteurs activée ce jour-là.

### 2026-12-25 : nouveaux prix décidés (P1.1, P1.3, P1.4), pas encore publiés

- Décision du fondateur : Solo 19 €, Pro 79 € (mis en avant, premier palier avec catalogue), PME 199 €, Métier dès 499 €, mise en route facultative à 490 € payée une fois. Raison : 10 clients au Pro à 19 € ne rapportaient que 190 € par mois. Avis de départ, sans étude de marché ; à confronter aux démos.
- Codé sur la branche locale `tarifs-a-publier` (exception à la branche unique : tout envoi sur `main` est mis en ligne, et l'affichage doit suivre Stripe). Accueil, page Abonnement, conditions d'utilisation (prix lus dans `lib/billing/plans.ts`), aide 02 et 09. Rendu vu en image à 1 280 et 390 px pour l'accueil seulement.
- Un abonnement existant garde son ancien prix, et son organisation garde son palier (le webhook ignore un prix inconnu). Un changement de palier par le portail vers un ancien prix ne serait plus reconnu : retirer les anciens prix du portail.
- Crédits supplémentaires : 3 € les 100 au lieu de 2 € (décision du fondateur, 5 € jugé trop cher). Coût OpenAI mesuré sur `usage_events` depuis le 2026-11-29 : 524 questions, 188,6 crédits, environ 0,77 $ les 100 crédits au tarif noté dans `lib/billing/credits.ts` (0,20 $ et 1,20 $ par million de tokens, non revérifié), hors frais Stripe et coûts fixes. Même branche en attente.

### 2026-12-25 : P3.29, « le voyage le moins cher »

- Constat en production : la même question donnait tantôt Disneyland Paris à 210 € (55 offres triées), tantôt Islande à 2 450 € (aucun tri, quelques extraits pris par ressemblance). Mesure : 4 bonnes réponses sur 8.
- Cause : dans la consigne de tri (`lib/ai/openai.ts`), « seulement si la demande a aussi un filtre » visait « pas cher », mais la phrase pouvait se lire aussi pour « le moins cher ».
- Correctif : trois règles séparées (superlatif : toujours trié ; « pas cher » : seulement avec un filtre ; sinon aucun tri), et `withSuperlativeSort` (`lib/rag/facets.ts`) qui impose le tri par prix sur « le/la/les moins (plus) cher » quand le modèle l'oublie. Limité à la première question : dans une suite, le sujet vient de la conversation.
- Contrôle de non-régression : 24 questions variées sur les deux démos (tris, filtres, suites, décompte, conditions, saisons, référence, calcul, faute de frappe, anglais, produit absent), 24 justes sur 24 à deux passages avant la mise en ligne et 24 sur 24 après ; la question fautive est juste 12 fois sur 12. Conversations naïves 2 et 4 rejouées sur la démo. À surveiller : une réponse, sur l'ensemble, contenait un bout de brouillon du modèle (« 14,? TTC calculate… »), non reproduit en 6 essais.

### 2026-12-25 : P2.5, démo « Décrivez votre métier »

- Page `/demos`, encadré « Et pour votre métier ? » : texte libre ou dictée (60 secondes), puis un seul appel au modèle invente l'entreprise, 20 produits, un guide et 4 questions (`lib/landing/customDemo.ts`). Les fiches passent par le même code que l'import de catalogue (`catalogProducts`, `detectCatalogFields`), le chat est le vrai widget public.
- Rangement : une organisation réservée sans membre (migration 0081), au palier Pro sans dépassement : 1 000 crédits par mois au plus pour toutes les démos. Corpus limité à notre site (`allowed_origins`).
- Limites : 3 créations par adresse IP et par jour, 40 par jour en tout ; dictée 6 et 120. Compteur illisible : refus.
- Effacement : étape « demos » du cron de nuit, démos de plus de 24 heures, donc 48 heures au plus. La description n'est ni enregistrée ni journalisée.
- Pas encore fait : garder la démo en créant son compte ; partir de l'adresse d'un site. Durée et coût réels d'une création non mesurés avant l'application de la migration.

### 2026-12-25 : vitesse des réponses, essai écarté, et avis extérieur

- Temps mesurés sur les démos : premier mot 5,4 s en médiane (12,7 s au pire), réponse complète 6,7 s (19,4 s au pire, une cloison à chiffrer). VPS au Canada : environ 0,09 s par aller-retour avec Paris, soit 0,2 à 0,5 s par question (calcul).
- Essai sur une préversion : effort de réflexion « low » pour la reformulation et le tri. Sur 38 demandes, gain médian de 0,4 s au premier mot et de 0,5 s au total. « La mer cet été, moins de 2 000 € à 4 » : 3 bonnes réponses sur 5, contre 7 sur 7 avec le réglage actuel. Écarté, branche supprimée, production inchangée.
- Cause trouvée du camping oublié : `lib/rag/geo.ts` ne rattache pas la Vendée, la Bretagne, l'Ardèche, les Pyrénées ni les Alpes à la France.
- Avis d'un agent sans contexte : 6 sur 10. Bloquants selon lui : totaux de groupe, essai gratuit trompeur, témoignages. Sur les totaux familiaux, ses questions rejouées deux fois donnent des calculs justes ; l'oubli du camping, lui, se reproduit.

### 2026-12-25 : P3.30, régions françaises, et ouverture de la démo P2.5

- `lib/rag/geo.ts` : régions, départements et stations rattachés à la France. Écartés exprès, parce qu'ils existent ailleurs ou sont des mots courants : Alpes, Pyrénées, Nord, Centre, Manche, Lot, Cher, Creuse.
- `placeQueryTerms` : « France » cherche aussi les lieux qu'elle contient. Les fiches déjà indexées sont trouvées sans recalcul, dans tous les corpus.
- Test périmé mis à jour : `facets.test.ts` attendait exactement `['etats unis']` pour « USA » ; la recherche demande maintenant aussi les lieux contenus.
- Migration 0081 appliquée en production avec l'accord du fondateur : la démo « Décrivez votre métier » est visible sur `/demos`.

### 2026-12-25 : P3.31, produits affichés avant le texte

- L'événement `products` part juste après `sources` ; il est renvoyé à la fin seulement si la réponse change leur ordre ou leur liste (seules les fiches citées restent, comme avant).
- Première version en ligne corrigée aussitôt : « délai de livraison » montrait des produits sans rapport, retirés ensuite. `earlyCardSources` ne montre d'avance que les fiches qui remplissent les critères demandés ; les autres demandes attendent la réponse. Recherche, tri et consignes de l'IA inchangés.
- `components/ChatWidget.tsx` défile une fois à l'arrivée des cartes, sinon elles restaient sous le bord de la fenêtre.

### 2026-12-25 : P6.33 et P6.34, prospects utiles et résultats du widget

- Constat du fondateur : des emails « Coordonnées données : (aucune) », dont on ne peut rien faire. `score_and_route_lead` garde maintenant tout prospect sans email ni téléphone (`recordPendingLead`), quel que soit son score, et `completePendingLeadContact` l'envoie si le visiteur les écrit ensuite. Le webhook suit la même règle.
- Un email annonçait 2 208 € au lieu de 2 484 € : le résumé est écrit par l'appel d'outil, avant la réponse et sans réflexion (`effort: none` avec outils). Les 13 réponses gardées de nos essais donnaient le bon total. Le résumé ne doit plus contenir de calcul.
- Trou vu au premier essai réel : un email donné sans avoir été demandé recevait « voulez-vous que je le transmette ? », perdu si le visiteur partait. `volunteersContact` impose maintenant l'envoi dans ce tour ; la proposition d'être recontacté est retirée des consignes dès qu'elle a été faite.
- Tests changés, règle changée : `agenticTools.test.ts` attendait un email pour un prospect tiède sans coordonnées ; `pendingHotLead.test.ts` suit la nouvelle signature.
- Migration 0082 `product_stats` (essayée sur un Postgres 16 jetable : totaux, cloisonnement entre clients, écriture refusée à un membre). `/api/product-click` n'accepte qu'un produit existant d'un corpus public. Purge à 13 mois.

### 2026-12-25 : P1.1, P1.3, P1.4, nouveaux prix publiés

- Branche `tarifs-a-publier` fusionnée à la demande du fondateur, avant la création des prix dans Stripe. D'ici là, le paiement montre et débite les anciens montants (plus bas) ; les crédits supplémentaires, eux, passent tout de suite à 3 € les 100 (montant dans le code).
- Liste du fondateur réécrite en cinq blocs (tout de suite, avant le lancement, à décider, tests, plus tard), doublons et lignes faites retirés.

### 2026-12-25 : P2.6, page « Démos » qui descendait toute seule

- `ChatWidget` appelait `scrollIntoView` à l'ouverture et à chaque message : le navigateur faisait aussi défiler la page. Remplacé par un défilement de la seule fenêtre de messages.

### 2026-12-26 : accueil en rose pétant, test annulé le jour même

- Mis en ligne à la demande du fondateur (`5e7127f`), puis retiré à sa demande : couleurs, token et notes de test (P6.35, J97) supprimés, numéros de nouveau libres.

### 2026-12-26 : P6.35, prospects perdus sans adresse de notification

- `public-chat` ne proposait `score_and_route_lead` que si `notification_email` était rempli : sans adresse, ni fiche ni webhook. L'outil dépend maintenant du seul réglage « Repérer les visiteurs intéressés » ; `ownerEmail` peut être null (fiche et webhook, pas de mail), y compris quand les coordonnées arrivent ensuite. Le chat de test du tableau de bord, qui n'enregistre aucun prospect, est inchangé.
- Textes de l'onglet et pages d'aide 06 et 09 mis à jour (à recharger dans le bot de support).

### 2026-12-26 : P6.36, idée de relance de panier

- Idée du fondateur, rien de développé : `public/widget.js` ne voit pas le panier aujourd'hui. Ordre proposé : migration 0082 (reportée par le fondateur), suivi du panier et des achats, puis relance. À vérifier avant : règles sur les traceurs pour la mémoire du panier dans le navigateur.

### 2026-12-26 : P6.36, première version de la relance de panier

- `public/widget.js` : `window.corpusCart` (`cart`, `checkout`, `purchase`), inactivité, une relance par panier ; aucun code exécuté sans `data-cart-reminder="on"`. Mémoire de l'onglet par défaut, 7 jours seulement avec `data-cart-return="on"`. Ni serveur, ni migration, ni appel à l'IA pour la relance.
- `EmbedBubbleWidget` : même bulle que l'invitation ; le chat s'ouvre sur le panier (`startFresh`), avec des questions qui nomment le produit, puisque l'assistant ne connaît pas le panier.
- Corrigé au passage : la bulle d'invitation était coupée en haut dès 4 lignes de texte (hauteur fixe de 170 px) ; elle suit maintenant le texte.
- Vu dans un navigateur automatique, ordinateur et téléphone : 15 s, chat, une seule fois, commande, retour.

**2026-12-26, P6.37 alerte de retour en stock (idée).** Proposée avec les compléments de panier ; le fondateur garde l'alerte et écarte les compléments, valables pour des matériaux mais pas pour des vêtements, des bijoux ou des livres. Rien de développé.

## Dette réglée

- Connaissance métier retirée du moteur (exemples neutres, règles dans les réglages des champs) : 2026-12-14 (`a1af02c`), évaluation remesurée à 31/31 en prod le même jour (`82941a3`).
- Fin d'abonnement Stripe qui repassait en Solo au lieu de Gratuit : 2026-12-14 (`e8d904a`).
- Incohérences de la base du bot d'accueil (grille Gratuit, Métier sur devis, TVA non applicable, badges « Dès … » des capacités) : 2026-12-14 (`ae46682`).
- whisper-1 remplacé par gpt-transcribe (arrêt d'OpenAI le 2027-02-26), 0,0045 $ la minute : 2026-12-22 (`5fab983`).
- Suppressions de fichiers au-delà de 1 000 (lots de 1 000, lecture page par page) : 2026-12-22 (`0378969`).
- Limite de débit MCP exacte, partagée en base, et journal des écritures MCP restaurable : 2026-12-22 (`e5c267c`, migration 0066).
- Envois directs MCP (`get_upload_url`) jamais terminés purgés après 2 jours : 2026-12-22 (`9d19e2c`).
- Flux Shopify annoncé à tort (constaté le 2026-12-22, voir P3.22) : P3.18
  (texte corrigé le 2026-12-23) et la description de l'onglet Catalogue
  (`app/dashboard/chatbots/[id]/_tabs/KnowledgeTab.tsx`, « le flux produits
  de votre boutique (Google Merchant, celui de Shopify… ») disent que Shopify
  expose un flux Google Merchant. Faux sans appli de flux installée par le
  marchand : en natif, Shopify n'expose que `/products.json` et
  `/collections/all.atom`. Le texte client promet donc un import que la
  plupart des boutiques Shopify ne peuvent pas faire en l'état. Texte de
  `KnowledgeTab.tsx` et commentaire de `lib/catalog/parseFeed.ts` repris par le
  grand ménage du 2026-12-23 (P6.15, autre lot) ; le commentaire de la
  migration 0063 (appliquée) garde l'ancienne phrase. Import Shopify natif :
  P3.22.

### 2026-12-28 : mise en route à 390 € (P1.3)

- Décision du fondateur : la mise en route passe de 490 € à 390 €, payée une fois. Affichée juste sous le Métier « dès 499 € », elle se confondait avec lui. Changé dans `SETUP_FEE` (`lib/billing/plans.ts`), lu par l'accueil, la page Abonnement et les conditions d'utilisation, et dans l'aide 02.

### 2026-12-28 : migration 0082 appliquée (P6.34, suivi des clics)

Appliquée par MCP avec l'accord du fondateur, après relecture de la migration et de la route `/api/product-click` (même origine exigée, 200 clics par jour et par adresse, seuls les produits réels d'un corpus public sont comptés). Vérifié en base : RLS active, une règle de lecture pour les membres, `product_stats_hit` exécutable seulement par le serveur. Plus aucune migration du dépôt en attente.

### 2026-12-28 : sauvegardes mises en service (P6.17)

- Lancées par le fondateur sur le VPS avec `scripts/setup-backup.sh`, après réinitialisation du mot de passe de la base (utilisé par les sauvegardes seulement, vérifié dans le code). Elasticsearch revenu en 35 s, sauvegarde en 46 s : instantané d'un index, `pg_dump` de 1,8 Mo, 69 fichiers Storage.
- Contrôlé en base par Claude : 69 fichiers dans Storage (65 documents, 3 logos, 1 fichier de visiteur), battement `backup` écrit à 18:42 UTC, `/api/health` au vert.
- Reste : copie hors du VPS (stockage S3 en France) et restauration d'essai (J36). Rien n'a encore été restauré à partir de ces sauvegardes.

### 2026-12-28 : worker reconstruit sur le VPS

- Fait par le fondateur, contrôlé en base : battements `import-worker` et `site-imports` à jour, `/api/health` au vert. L'import de site qui continue page fermée (P5.8) est donc actif, à essayer avec J75.
- Service OCR : image déjà à jour (étapes en cache), conteneur du 2026-12-23 recréé ensuite avec `--force-recreate`.

### 2026-12-28 : nouveaux prix Stripe vérifiés en mode test (P1.1)

- Variables `STRIPE_PRICE_*` remplacées dans Vercel par le fondateur ; Solo 19 €, Pro 79 € et PME 199 € vus sur la page de paiement, sans payer.
- Pour ce test, à sa demande, AlexMedia passée en Gratuit et son abonnement Stripe détaché en base pendant 2 minutes (20 h 05 à 20 h 07), puis remis à l'identique (PME). La prochaine fois, préférer une organisation d'essai : « Souscrire » est caché quand un abonnement existe, et le palier Gratuit bride tous les widgets de l'organisation.

### 2026-12-28 : encadré « Mise en route » plus visible (P1.3)

- Retour du fondateur : peu visible, et rien ne disait que c'était une option. Nouveau composant `SetupOffer`, commun à l'accueil et à la page Abonnement : badge « En option », trois prestations en liste (`SETUP_FEE_INCLUDES`), prix en grand, vrai bouton. Prix et contenu inchangés.
- Vu dans un navigateur automatique à 1280, 800 et 390 px sur l'accueil. La page Abonnement, qui demande une connexion, n'a pas été vue.
- Relevé au passage, non corrigé : à 800 px de large, le menu de l'accueil dépasse de l'écran (« Essayer gratuitement » coupé). Défaut antérieur.

### 2026-12-28 : démos testées en prod par un visiteur simulé (J90 à J93, J96)

- Bon : voyage le moins cher (trois fois sur trois), le plus cher, croisière la moins chère, démo « Décrivez votre métier » (20 fiches, 52 s avec deux questions), page Démos ouverte en haut.
- Défaut 1 : pour 4 personnes, le camping est chiffré 490 € × 4 = 1 960 €. La fiche dit « Prix pour le mobil-home entier » ; le bot a appliqué la règle générale « par personne, base double ». Réponse plausible et fausse.
- Défaut 2 : « Carreau de plâtre Gypsia 7 cm » a la catégorie « Plaque de plâtre » dans `demo/materiaux/catalogue.csv`, il sort donc comme la plaque la moins chère.
- Attente, une question à la fois : cartes entre 4,5 et 6,4 s, texte 0,3 à 1 s plus tard. L'avance des cartes (P3.31) est donc faible : l'essentiel de l'attente est avant, dans la recherche.

### 2026-12-28 : évaluation élargie, première partie (P3.33)

- Constat du fondateur : tests trop étroits, trop centrés sur le voyage, corpus trop petits. Exact : 31 questions, aucune sur les démos que voient les prospects, environ 100 fiches par catalogue de test.
- 62 questions écrites sur les deux démos (32 voyage, 30 matériaux) : tri, décompte, filtre, calcul, prix du logement, conditions, disponibilité, absent, langage naïf, conversation, anglais. Les réponses sont calculées depuis `demo/*/catalogue.csv` ; les faits des guides sont vérifiés dans leur texte ; un ex aequo ou une fiche disparue arrête le script.
- `catalog-eval.mts` : vérification par nombres (`numbers`, `no_numbers`), score par jeu et par famille, 4 questions à la fois, temps médian, réponses complètes dans `backups/eval/` (hors de Git).
- Grand catalogue : d'abord prévu fictif, sur une phrase dictée mal comprise. Le fondateur demandait au contraire d'utiliser le catalogue de l'association Lire et créer. Le contenu des fiches n'est que dans l'Elasticsearch du VPS : `export-corpus.mts` en fait une copie, en lecture seule.
- Pas encore fait : aucune question n'a été posée au bot, donc aucun score. L'Elasticsearch local est éteint (Docker arrêté).

### 2026-12-28 : relecture de la page d'accueil (P6.39)

- Vue en production à 1366 et 390 px, à la demande du fondateur. Titre et démonstration chiffrée convaincants. Cinq points relevés, détaillés dans la ligne P6.39 ; rien n'a été modifié.

### 2026-12-28 : mesure de départ des démos en prod (P3.33)

- Remarque du fondateur : inutile de passer par son VPS pour les démos. Exact : `eval-prod.mts` les interroge comme un visiteur. 62 questions, 29 crédits, aucun refus.
- **57/62** (voyage 30/32, matériaux 27/30). Le script annonçait 58 : à la relecture, « la plaque de plâtre la moins chère » donnait le carreau et passait quand même. Contrôle durci (premier produit affiché), et recompté.
- Tout juste : calculs 14/14, conditions 8/8, filtres 6/6, décomptes 4/4, absents 3/3, conseils 3/3.
- Prix du logement (P3.32) : camping atlantique et Toscane justes, Ardèche (2 800 € au lieu de 560) et ski (3 560 € au lieu de 890) faux. Le même camping atlantique était faux plus tôt dans la soirée : défaut irrégulier, une seule bonne réponse ne prouve rien.
- Nouveau défaut (P3.34) : des faits écrits dans la description de la fiche ne remontent pas.
- Attente du premier mot : 5,4 s en médiane, 8,3 s neuf fois sur dix, avec deux démos interrogées en même temps.

### 2026-12-28 : essai du catalogue sur les petits paliers, principe décidé (P6.32)

- Décision du fondateur après la relecture de l'accueil : un essai du catalogue sur les petits comptes, « vraiment très, très, très limité ». Limites proposées, à valider : 20 produits, un import de fichier, tableau de bord seulement. Sans cette dernière limite, une boutique de 20 produits aurait son assistant sans jamais passer au Pro.
- Lire et Créer (AlexMedia) : 8 056 fiches importées le 21/12, 4 056 restantes. Suppression faite par le fondateur, corbeille vidée par lui. Rien d'anormal.

### 2026-12-28 : analyse graphique de l'accueil (P6.39)

- Demandée par le fondateur, qui avait déjà dit la trouver « un peu trop tech » pour sa clientèle : l'analyse n'est donc pas à l'aveugle. Faite sur la prod à 1440, 1366 et 390 px, avec les trois onglets de la démonstration.
- Mesuré : aucune image sur la page, 14 textes en police de code (JetBrains Mono), contrastes suffisants hors deux éléments décoratifs.
- À garder : grille, hiérarchie, titre, démonstration chiffrée, tarifs. À changer d'abord : haut de page (schéma), photos de produits et de métiers, police de code, part de noir, interlettrage serré des titres. Essai du rose abandonné le 26/12 : ne pas repartir sur un simple changement de couleur.

### 2026-12-31 : démos de l'accueil plus vendeuses, avec de vrais calculs (P6.40)

- Demande du fondateur : des réponses qui vendent, et des questions proposées qui font calculer, même si c'est un peu plus long.
- Six consignes réécrites : conseil et total en gras dès la première phrase, tableau article par article, bon plan, une seule alternative avec l'écart exact, une question. Règles de calcul propres à chaque métier. Quelques données sûres écrites dans la consigne quand la recherche ne les ramenait pas : livraison et prêt de la souffleuse, pots et terreaux, cuisine et matelas de bivouac, trois voyages de noces. **À corriger à la main dans la consigne si ces prix changent dans le catalogue de démo.**
- Réflexion activée sur les six (`answer_steps` = `{"sort":"auto","think":"on"}`), directement en base et sur ces six corpus seulement : le connecteur MCP de la session refusait ce champ. Avant : Matériaux et Vélos `{"sort":"auto","think":"off"}`, les quatre autres vide.
- Accueil et questions proposées remplacés, sur les cartes (`lib/landing/shops.ts`) et dans les corpus (une question simple gardée en quatrième). Exemples affichés sur les cartes inchangés.
- Trois passages de 18 questions sur le widget. Corrigé entre les passages : souffleuse comptée 60 € au lieu d'être prêtée, location comparée à un achat différent, gaz et popote oubliés, noces envoyées en Algarve, vraies sommes données en exemple dans les consignes. Dernier passage : totaux justes partout ; pour l'enfant de 8 ans, le bot hésitait entre deux vélos valables, règle ajoutée ensuite. Quatrième passage après la mise en ligne : calculs justes, mais la haie proposée en laurier-tin, toxique, sans le dire ; photinia fixé en premier choix et toxicité toujours signalée. J141.
- Retour en arrière : anciens textes et réglages dans le journal des écritures du connecteur.

### 2026-12-31 : étapes de réponse mesurées et réglables (P3.36)

- Durée de chaque étape sous les réponses de Tester ; écran « Étapes de réponse » dans Comportement, trois profils et le détail. Équilibré reste le défaut : aucun corpus changé.
- Migration 0086 appliquée (`chatbots.answer_steps`). Réglage aussi par MCP. Quand le tri est sauté, un guide n'est listé en source que si la réponse le cite.
- Évaluation : 34 questions de plus sur mode, vélos, jardinerie et sport, réponses calculées depuis les catalogues ; `eval-prod.mts` donne le score et les temps par démo.
- Pas fait : la comparaison des profils, et l'essai de Précis avec des outils actifs. Suite dans `docs/etapes-de-reponse.md`. J138, J139.

### 2026-12-31 : les six manques du point sur les liens (P6.49)

- Migration 0085 appliquée (`ignored_questions`) : une question sans réponse peut être ignorée puis rétablie. Seule son empreinte est enregistrée, par corpus. Droits vérifiés en base dans une transaction annulée : un membre écrit et lit, un étranger ne voit et ne supprime rien.
- Suivi, Statistiques : « Ajouter la réponse » et « Ignorer » sur place, questions ignorées à rétablir. Un corpus public pas en ligne y mène aussi avec « Y répondre ».
- Accueil : « documents illisibles » ouvre la bibliothèque filtrée, « Avis négatifs » mène aux réponses mal notées. « Tester » de l'en-tête ouvre l'onglet, le plein écran reste accessible depuis celui-ci. Fiche prospect : nom du corpus cliquable, retour selon la provenance.
- Ancre d'un onglet chargé en différé : `ScrollToHash` y descend une fois le contenu affiché. J135 à J137.
- Test modifié : `unansweredLink`, corpus public pas en ligne, attend « Y répondre » et l'ancre des statistiques, puisqu'on peut désormais y répondre.

### 2026-12-31 : de l'accueil à la réponse, point sur les liens (P6.49)

- « Les voir » et la liste des questions de l'accueil menaient aux statistiques, sans moyen de répondre : ils ouvrent l'aperçu, « Ce qu'il manque » (`unansweredLink`). Exceptions : corpus public pas en ligne (statistiques) et analyse de documents (conversations).
- Une question complétée sort aussi de l'accueil (`lib/dashboard/openQuestions.ts`) ; l'aperçu montre jusqu'à 10 questions au lieu de 4. J134.
- Revue de tous les liens internes, corrigée le jour même (ci-dessus) : « documents illisibles » ouvre la bibliothèque sans son filtre ; Suivi, Statistiques liste les questions sans réponse sans bouton pour répondre ; impossible d'écarter une question hors sujet ; « Tester le chat » et « Tester » ouvrent deux écrans différents ; dans une fiche prospect, le nom du corpus n'est pas cliquable et le retour mène toujours à la liste générale ; « Avis négatifs » de l'accueil n'est pas cliquable.

### 2026-12-31 : page d'un corpus (P6.49)

- Onglet « Aperçu » (`ApercuTab`, `CorpusOverview`) ouvert par défaut pour un corpus public ou d'équipe : chiffres des 7 jours, questions sans réponse, prospects à contacter. Corpus public pas en ligne : quatre étapes calculées sur ses contenus, ses essais et son accueil (`lib/dashboard/corpusOverview.ts`). Corpus vide : toujours « Connaissances ». Analyse de documents : toujours « Analyse », sans aperçu.
- « Ajouter la réponse » (`AnswerQuestionForm`) : la réponse devient un document « Réponse - question.md », au nom toujours identique pour une même question ; ce nom sert à la retirer de la liste.
- `CorpusHeader` : grand avec photo dans l'aperçu, réduit ailleurs.
- Liste des prospects déplacée dans Suivi (`ProspectsTab`, `?tab=prospects`) ; `?tab=leads` garde les emails, le repérage et le CRM.
- Style : titres de section et chiffres des statistiques comme sur l'accueil, dans tous les onglets.
- Tests modifiés : trois attentes de `resolveCorpusTab` disent « apercu » au lieu de « utiliser », l'onglet par défaut ayant changé. J131, J132, J133.

### 2026-12-31 : tri de la page Corpus, maquette de la page d'un corpus (P6.49)

- Page Corpus triée par défaut par questions des 7 derniers jours. J130.
- Maquette de la page d'un corpus, validée le même jour (voir ci-dessus) : nouvel onglet « Aperçu » ouvert en premier (en-tête avec photo, chiffres de la semaine, questions sans réponse, prospects) ; avant la mise en ligne, les étapes restantes à la place des chiffres ; en-tête réduit dans les autres onglets ; « Prospects » dans Suivi, emails et CRM restant dans Réglages.

### 2026-12-31 : ajout d'une page web plus clair, valeurs écrites en dur (P6.49)

- Bulles « i » : dans une étiquette sans retour à la ligne, le texte sortait coupé ; corrigé dans le composant commun. Bouton « + Ajouter une URL » remplacé par « Importer cette page » ou « Chercher les pages », avec une phrase dessous et une confirmation. J129.
- Revue du code (identifiants, emails, domaines, téléphones, prix, noms de clients) : email, téléphone, liens WhatsApp et adresse du site, répétés dans trois pages, réunis dans `lib/siteIdentity.ts` ; nom d'un vrai client retiré d'un exemple de champ.
- Migration 0084 appliquée le même jour avec l'accord du fondateur, photos de Corpus ai, de MonAcompagnateur et des six démos enregistrées en base, puis `demoPhoto` et son test supprimés.
- Restent dans le code : la liste des six démos et leurs textes de l'accueil public (`lib/landing/demos.ts`, `shops.ts`), l'expéditeur provisoire des emails (`lib/email.ts`, remplaçable par RESEND_FROM_EMAIL, P0.2), les prix affichés (`lib/billing/plans.ts`, à garder égaux à Stripe).

### 2026-12-31 : photo d'un corpus et accueil de MonAcompagnateur (P6.49)

- La photo des cartes était écrite en dur pour les six démos (`demoPhoto`). Elle devient un réglage : Réglages, Général, Identité, « Photo du corpus » (`CorpusCoverForm`), dix photos proposées ou une photo envoyée, réduite dans le navigateur (1 200 px, moins de 512 Ko) et rangée dans le bucket des logos. 
- Migration 0084, additive (`chatbots.cover`), appliquée le même jour : sans elle, le réglage n'est pas montré. Le fichier part avec le corpus ou l'organisation ; un chemin qui n'est pas celui du corpus est ignoré, à l'affichage comme à la suppression.
- Deux photos ajoutées, CC0 d'après Openverse, à confirmer à la source : solaire https://www.rawpixel.com/image/6031527, bureau, photo Flickr 22405874902 (« Notebook Computer on Desk »). J127.
- MonAcompagnateur, réglé par MCP d'après les pages du site : message d'accueil, quatre questions, bulle d'invitation, messages d'attente (tous vides avant). Les quatre questions testées, réponses conformes au site. J128.

### 2026-12-31 : onglets de l'accueil en intercalaires (P6.40)

- Retour du fondateur : les six onglets collés bout à bout ne ressemblaient pas à des intercalaires. Chaque onglet passe d'environ un rem sous son voisin de gauche, et chaque carte derrière dépasse de 2 px à droite et 3 px en haut de plus que la précédente (`DEPTHS` dans `ShopDeck.tsx`).
- Le nom commence après la partie recouverte et l'onglet ne se décale pas avec sa carte : aucun nom caché. « Matériaux », coupé sur tablette, est maintenant entier. Zone cliquable limitée au pas entre deux onglets.
- Contrôlé avec le vrai composant dans un navigateur, clics compris, à trois largeurs. J126.
- Retouches du même jour : coin cassé à gauche quand Voyages passait au fond, d'où des bords gauches alignés (les cartes du fond dépassent en haut et à droite seulement) ; animation jugée longue et ample, 380 ms au lieu de 900, la carte s'efface en glissant de 5 % au lieu de sortir du paquet.
- Téléphone (sous 640 px), signalé par le fondateur : le chat y couvre toute la carte, le mouvement d'ordinateur mélangeait les deux chats. Premier correctif (carte qui recouvre l'autre, texte en fondu) refusé et annulé. À la place : la photo change d'un coup et le chat monte du bas (`deck-sheet`, 360 ms), aucune carte ne bouge ; les cartes ont la même largeur et ne dépassent plus à droite. J140.
- Ordinateur et tablette : la version à 380 ms (`281c9a1`) était devenue invisible d'après le fondateur. Mouvement d'avant remis : 900 ms, la carte sort entièrement par la droite puis se glisse dessous. Les bords gauches alignés du même commit sont gardés. J126.

### 2026-12-31 : fiche prospect, envoi au CRM, tiède et froid retirés de l'affichage (P6.38)

- Demandé par le fondateur, avec un doute sur l'intérêt des prospects tièdes. Relevé en base sur son organisation : 29 prospects, dont 17 tièdes et 2 froids, aucun de ces 19 avec des coordonnées.
- Affichage autour d'une question, peut-on recontacter la personne : « À contacter » (coordonnées ou rappel demandé, pas encore contactée) par défaut, « Sans coordonnées » à part. Seules étiquettes : « Prioritaire » (chaud) et « Rappel demandé ». Accueil : prospects à contacter sur le total des intéressés. La note chaud, tiède, froid reste enregistrée, dans l'email et dans le webhook : la conduite du bot en dépend.
- Fiche `/dashboard/prospects/[leadId]` : informations de l'équipe chiffrées ensemble dans `leads.card`, suivi, date d'envoi (migration 0083, appliquée le même jour avec l'accord du fondateur ; droits vérifiés en base). Ce que le visiteur a dit n'est jamais modifiable.
- « Envoyer au CRM » : webhook déjà réglé du corpus, évènement `lead.transferred`, palier PME.
- Clés d'accès (page Connecteurs) : actives seulement, révoquées repliées dans leur propre bloc ; le bouton restait « Voir » au milieu de la liste une fois ouvert.
- Limite : la fiche s'efface avec sa conversation (90 jours). Dit sur la fiche ; décision dans la Liste du fondateur. Essais J122 et J123.
- Retour du fondateur : « voir les conversations » menait à toute la liste du corpus. La conversation du prospect s'affiche maintenant dans sa fiche, « Voir la conversation » y mène (`ConversationDetail` partagé avec l'onglet Conversations). J124.
- Conservation, décidée par le fondateur le même jour : la purge des 90 jours détache d'abord les fiches « Contacté » et « Client » (`keepFollowedLeads`), effacées ensuite 3 ans après leur dernière modification (`purgeOldLeadCards`). Si le détachement échoue, rien n'est supprimé ce jour-là. Une conversation mise à la corbeille par un membre emporte toujours sa fiche (demande d'effacement). Page Confidentialité, fiche et aide mises à jour. J125.

### 2026-12-31 : page Corpus, accueil plus court, « Actions » hors du menu (P6.49)

- Les trois validés par le fondateur. Carte de corpus commune (`components/dashboard/CorpusCard.tsx`, données `lib/dashboard/corpusCards.ts`) ; l'ancienne `ChatbotCard` est supprimée.
- Page Corpus : chiffres des 7 jours lus pour 24 corpus au plus, un chargement par corpus ; recherche sans accents et tri dès 7 corpus ; filtres de type sans ceux à 0. La date de création et le format d'un analyseur ne sont plus sur la carte.
- Accueil : 3 corpus, les plus sollicités parmi les 9 plus récents. Les totaux de la semaine portent toujours sur ces 9.
- « Actions » retiré du menu : la page, les rappels et la dictée restent ; la barre latérale ne lit plus les actions en retard à chaque écran. Email de rappel, visite guidée et aide 06 disent où la trouver. Essai J121.

### 2026-12-31 : page Prospects (P6.38, premier point)

- Demandée par le fondateur en voyant « 20 prospects » sur l'accueil sans endroit où les lire tous.
- `app/dashboard/prospects/page.tsx` : les 1 000 plus récents de l'organisation, avec le total. La liste de l'onglet d'un corpus (`LeadsList`) sert aux deux ; `lib/agent/leadItems.ts` prépare les lignes et répartit une sélection par corpus, la route de suppression travaillant sur un corpus à la fois. Aucune migration, lecture et suppression soumises à la RLS.
- Limite : aucune adresse n'ouvre une conversation précise, le lien mène aux conversations du corpus.
- Tests : `leadItems.test.ts`. Aide 09 complétée et rechargée. Essai J120.

### 2026-12-31 : nouvel accueil du tableau de bord (P6.49, deuxième lot)

- Retour du fondateur sur le premier lot : « je vois aucune modif ». Maquette montrée, validée avec « un peu vide, étoffe ».
- Affichage séparé dans `components/dashboard/HomeView.tsx` ; la page ne fait plus que lire les données. Aucune migration.
- Ajouts : prospects et avis négatifs dans le bloc de la semaine, texte des questions sans réponse de tous les corpus affichés (`lib/dashboard/homeFeed.ts`), cinq derniers prospects (`listRecentLeads`, lecture soumise à la RLS), activité des 7 jours par corpus, photos des démos (`demoPhoto`). Coût : deux lectures de plus par ouverture.
- Fond blanc pour tout le tableau de bord (`DashboardShell`), à contrôler sur les autres écrans. Corpus affichés : 9 au lieu de 6.
- Rendu contrôlé avec de fausses données, sans lancer l'application ; tests ajoutés pour la fusion des questions, les prospects et les photos. Test J118.
- Retours du fondateur le même jour (J119) : crédits sur une ligne en haut de page ; bloc de la semaine jugé encore vide, d'où une rangée de 4 chiffres, puis questions par jour et corpus les plus sollicités ; menu limité à 5 corpus sans le dire, d'où « Voir les N autres » (100 corpus lus au plus).

### 2026-12-31 : style de l'application aligné sur l'accueil, premier lot (P6.49)

- Demandé par le fondateur. Écarts relevés : l'accueil est en Instrument Sans, titres semi-gras ; l'application était en Work Sans pour le texte et Plus Jakarta Sans extra-gras pour les titres, avec des repères en capitales à chasse fixe (« 01 · À TRAITER »). Couleurs, boutons noirs et cartes étaient déjà communs.
- Fait sur les composants partagés et les classes en dur : police Instrument Sans pour le texte et les titres (`app/layout.tsx`) ; `font-extrabold` devient `font-semibold` (le logo passe en `font-bold`, rendu inchangé puisque la police n'a pas de 800) ; interlettrage des grands titres -0,025 em au lieu de -0,035 em ; repère de section (`Eyebrow`) et six libellés en texte simple ; boutons `rounded-lg` comme ceux de l'accueil.
- Non vérifié par Claude à l'écran pour le tableau de bord (connexion nécessaire) : test J117 ; pages publiques capturées après le déploiement.

### 2026-12-31 : audit de cohérence du produit et corrections (P6.48)

- Audit en lecture seule par un agent : promesses de l'accueil, des paliers, des CGU, des pages d'aide et de l'interface comparées au code. Cohérents : prix, crédits, équivalent en questions, dépassement, mise en route, plafonds, contrôles de palier côté serveur, vouvoiement, hébergement.
- Lot 1, argent et légal :
  - un abonnement résilié ou abandonné remettait le palier Gratuit sans couper le débit automatique, et la tâche quotidienne facturait aussi le palier Gratuit : `overage_mode` repasse à « block » dans le webhook Stripe (résiliation et abandon), et la tâche ignore le palier Gratuit. Aucune organisation concernée en prod au moment de la correction. Tests du webhook complétés ;
  - les CGU disaient « la création d'un compte vaut acceptation » sans jamais être montrées : mention et liens sous le bouton de création de compte, mention à la souscription (page Abonnement) ;
  - CGU « messages consommés » devient « crédits consommés » ; accueil « jamais partagés » devient « jamais partagés avec d'autres clients » (les extraits passent par OpenAI) ;
  - témoignages : signalés à tort, ils avaient été validés par le fondateur le 2026-12-25 (commit 17695af) ; laissés en ligne.
- Lot 2, promesses :
  - page Connecteurs : un connecteur dont le compte fournisseur n'est pas réglé sur le serveur passe sous « Prochainement », « Bientôt disponible » ; il repassera seul dans « Disponibles » une fois configuré ;
  - « bientôt » pour l'agenda et les connecteurs dans les capacités, la création de corpus, la visite guidée et la page Aide ; la liste des endroits à rétablir est dans la Liste du fondateur ;
  - documents générés (retirés de l'offre le 2026-12-22) : plus proposés ni cochés d'office à la création, retirés de la visite guidée, de la page Aide et des pages d'aide ; deux tests de `corpusSetup.test.ts` mis à jour en conséquence (la capacité n'est plus proposée au modèle) ;
  - palier Gratuit au quota : jauge, email et message du chat disent « passez à un palier payant » au lieu d'« activez le débit automatique », impossible sans abonnement ;
  - accueil : carte « rendez-vous » sans « Dès l'offre Solo » (la demande par email marche dès le Gratuit) ; crédit « environ 2,5 questions » aussi dans la jauge et les CGU ;
  - aide 01 à 09 : six démos, sept genres de catalogue et leurs consignes, mise en route à 390 € pour tous les paliers (au lieu de « offre Métier sur devis »), API en lecture dès Solo, messages de quota nuancés, agenda et connecteurs « bientôt », rédaction de documents retirée.
- Lot 3, vocabulaire et import :
  - « Leads » devient « Prospects » (libellé d'onglet repris par les liens de Capacités, réglages d'agenda, création de corpus, objet et corps de l'email de prospect, message du webhook CRM) ; trois tests d'email mis à jour sur le nouvel objet ;
  - « plan » devient « palier » dans les messages de palier ; onglet « Réglages » nommé « Général » comme dans le menu ; carte CRM de la page Connecteurs « À partir du palier PME » ;
  - compte rendu d'import : seul le premier champ prix (le prix de vente) est contrôlé comme obligatoire ; un autre champ prix (prix barré) n'est signalé que si une valeur est illisible, en orange. Test ajouté.
- Pages d'aide 01 à 06, 08 et 09 rechargées dans le bot de support.

### 2026-12-31 : accès du support activé pour « Lire et créer » (P6.25)

- Activé par Claude en base (`organizations.support_access = true`), à la demande du fondateur, avec l'accord oral du propriétaire de l'organisation, présent à ses côtés. Pour revenir en arrière, le propriétaire décoche « Accès du support » dans ses Paramètres.
- Effet : la page d'administration affiche le texte des questions sans réponse de ses corpus (conversations de visiteurs, hors corbeille, 30 derniers jours) ; chaque lecture est inscrite dans `admin_access_log`.
- Relevé en base avant l'activation (chiffres seulement, textes chiffrés) : Catalogue 2 conversations actives (4 questions, 1 réponse sans source) et 7 à la corbeille (10 questions, 1 sans source) ; Association 1 conversation à la corbeille (2 questions, 1 sans source).

### 2026-12-31 : quatre démos de plus et consignes de métier (P6.40)

- Demandé par le fondateur, qui a créé les corpus vides « Démo Mode », « Démo Cycles », « Démo Jardinerie » et « Démo sport ». Claude a tout rempli et réglé par MCP.
- Catalogues inventés de 50 produits chacun, construits par script comme les deux premières démos (`demo/<métier>/build-catalogue.mjs`, fonction commune `demo/write-catalogue.mjs`) : Maison Linnéa (mode), Cycles Marlo (vélos et atelier), Serres de Florelle (plantes et jardin), Vertimont (plein air). Deux ou trois guides par boutique (tailles, entretien, vélos électriques, arrosage, calendrier, couchage, conditions de vente) dans `demo/<métier>/guides/`.
- Illustrations : un pictogramme par catégorie, ajoutés à `demo/build-images.mjs` (200 fichiers dans `public/demo/`) ; les illustrations existantes ressortent identiques.
- Par MCP pour chaque corpus : import du catalogue, envoi des guides, champs du catalogue, consigne, nom affiché, accueil, questions proposées, étapes d'attente, adresse des prospects. Champs retirés des critères après essai : tailles, taille du cycliste, température et poids. Le moteur lit ces valeurs comme du texte exact ou mélange les unités (grammes et kilos), et répondait « aucune fiche ne remplit le critère » ; le bot les lit toujours dans la fiche.
- Essais par MCP, une à deux questions par démo, réponses justes : pull en laine à 99 € en L, vélo électrique de ville en M pour 1,72 m, aspidistra pour une pièce sombre et un chat, 13 photinias à 219,70 € pour 10 m de haie, tente la plus légère pour deux. Limite vue : un produit annexe (terreau, casque) n'est pas toujours retrouvé, le bot dit alors qu'il n'a pas son prix.
- Quatre consignes de métier dans `lib/ai/prompts.ts` (conseiller mode, vélo, jardinerie, sport et plein air), proposées au menu « Quel est votre catalogue ? » (`lib/ai/corpusModels.ts`).
- Accueil : six cartes. Le paquet n'avait que deux onglets de 148 px placés en dur ; choix du fondateur, six intercalaires étroits (vignette seule sur téléphone, nom dès sm). Photos CC0 trouvées par Openverse, à revérifier à la source : mode https://www.flickr.com/photos/157635012@N07/48124880907 ; plein air https://www.flickr.com/photos/132795455@N08/18019552602 ; jardin https://stocksnap.io/photo/greenhouse-plants-1PH92S4FT5 ; vélos reprend `velo.jpg`.
- Relevé pour l'audit : le compte rendu d'import signale « produits sans prix barré lisible » comme un défaut important, alors qu'un prix barré est facultatif.
- Tests J112 et J113.

### 2026-12-31 : promesses de l'accueil corrigées (P6.43)

- Relecture de l'accueil en ligne par Claude, à la demande du fondateur : plusieurs textes promettaient ce qui ne marche pas encore en prod. Chaque modification validée une à une par le fondateur.
- Connecteurs Drive, OneDrive, Dropbox, Notion, agenda et créneaux de rendez-vous (Solo, Pro, PME) suivis de « (bientôt) » dans `lib/billing/plans.ts` : les comptes Google, Microsoft, Notion et Dropbox ne sont pas créés (Liste du fondateur, « Plus tard »). Visible aussi dans Abonnement et Paramètres.
- Carte « Il prend les demandes de rendez-vous » : « Le client indique quand le rappeler : vous recevez la demande par email. » au lieu de la vérification de l'agenda.
- Carte paniers oubliés : note « Sur demande, selon votre boutique » au lieu de « Nouveau, en cours d'essai » (fonction coupée par défaut, P6.36).
- Haut de page : « Gratuit pour essayer, dès 79 € par mois avec votre catalogue » au lieu de « Dès 79 € par mois » (le bouton crée un compte gratuit).
- Bas de page : « Essayez-le sur votre site. Donnez-lui vos pages ou vos documents… Votre catalogue produits dès l'offre Pro. » au lieu de « Importez votre fichier » (le compte gratuit n'a pas le catalogue, P6.32).
- Signalé, pas modifié : les trois témoignages parlent de l'ancien positionnement (notes, patients, contrats) et nomment des personnes réelles ; au fondateur de confirmer leur accord. Texte coupé à droite sur la capture téléphone, peut-être un défaut de l'outil de capture, à vérifier sur un vrai téléphone.
- Typecheck et 1364 tests au vert. Test J111.

### 2026-12-30 : textes de l'accueil plus vendeurs (P6.43)

- Demande du fondateur : textes plus accrocheurs et plus explicites, fonctions oubliées.
  « Il connaît vos produits parce qu'il a tout lu » devient « Il connaît vos produits par cœur ».
- Nouvelle section « Un vendeur de plus sur votre site » : conseil, fiches, total, relance de
  panier, rendez-vous, langues, avec l'offre nécessaire ou « en cours d'essai ».
- Il citait l'ajout au panier : cette fonction n'existe pas, donc pas annoncée. Notée en
  proposition (P6.46).

### 2026-12-30 : deux tests de notification des prospects qui échouaient au hasard

- Échec vu une fois le 2026-12-29 dans `lib/ai/openai.test.ts`. Cause : l'outil était chargé
  à l'intérieur du premier test. Sur une machine chargée, ce chargement dépasse les 5 s
  autorisées ; le test, compté en échec, finit en retard et envoie son faux email pendant le
  deuxième (« 2 appels au lieu de 1 »). Reproduit à l'identique en ralentissant le chargement.
- Test mal préparé, pas un bug : la notification des prospects n'est pas en cause. L'outil est
  maintenant chargé avant les tests ; aucune vérification changée.

### 2026-12-29 : listes, filtres et suppression en masse (P6.44)

Demande du fondateur : pouvoir afficher 50, 100, 1000 conversations, les supprimer en masse,
filtrer par client, et avoir la même chose sur les listes semblables.

- Outils communs : `components/ListTools.tsx` (nombre de lignes en haut de la liste, tout
  sélectionner, puis toutes celles qui répondent aux filtres) et `lib/lists/batches.ts`
  (lots de 200, arrêt au premier refus). La sélection se vide à chaque changement de filtre :
  une ligne cachée n'est jamais supprimée.
- Conversations : le choix 25 à 1000 existait tout en bas de la liste et les actions étaient
  refusées au-delà de 200. Filtres par client ou membre, date (dont « plus de 30 jours »),
  contenu ; un visiteur est nommé par l'email ou le téléphone qu'il a laissé. Lecture par
  pages de 1 000, 5 000 au plus ; avant, rien n'apparaissait après la millième, et des titres
  pouvaient manquer.
- Prospects : liste filtrable et supprimable (`POST /api/chatbots/[id]/leads`), 1 000 au lieu
  de 200. Actions : recherche, filtres, sélection à la demande (`POST /api/tasks/bulk`).
  Documents générés : cases et suppression (`POST /api/generated-documents/bulk-delete`).
  Documents analysés : recherche, pages et cases. Bibliothèque : nombre de lignes en haut.
- Journal MCP (1 000 lignes au lieu de 100) et organisations de l'administration : recherche
  et filtres, sans suppression, volontairement (trace de sécurité, comptes clients).
- Non changés : corpus, modèles, membres, clés (listes courtes, suppression une par une).

### 2026-12-29 : widget en rond gris chez Lire et Créer (P6.45)

- Signalé par le fondateur, capture à l'appui. Reproduit dans un vrai navigateur : le site
  répond avec et sans « www » sans redirection, le corpus « Catalogue » n'autorisait que
  l'adresse sans « www ». Avec « www », le navigateur bloquait le cadre (`frame-ancestors`)
  et affichait son fond gris dans la bulle.
- L'onglet Installer ajoute déjà les deux formes, mais pas les autres chemins (outil MCP
  `set_settings`). Corrigé à la lecture (`proxy.ts`, `isOriginAllowed`) : vaut pour tous
  les corpus, sans toucher aux réglages du client. C'était le seul corpus public concerné.
- `widget.js` : cadre invisible jusqu'au premier message de l'iframe.

### 2026-12-29 : cartes de l'accueil, retour au paquet de cartes (P6.43)

- L'ouverture en cercle avec liseré bleu a été jugée bizarre. Le fondateur demande le paquet
  de cartes, « vraiment fluide et propre », ou un comportement d'onglets de navigateur.
- En ligne : chaque carte est une pièce avec son onglet. Celle du dessus sort par la droite,
  puis se glisse sous l'autre, qui s'avance. Elle change de plan au demi-tour, à l'arrêt et
  hors de l'autre carte ; rien ne passe sur le titre. Position seulement, 0,9 s, sans fondu.
- Un clic pendant le mouvement est joué à la fin.
- Version « Navigateur » (onglet blanc qui glisse, page qui défile) visible sur la page
  d'essai « Animations de l'accueil ». 2026-12-30 : le fondateur garde le paquet de cartes tel
  qu'il est en ligne, la version « Navigateur » est écartée.

### 2026-12-29 : cartes de l'accueil, ouverture en cercle (P6.43)

- Le glissement simple plaisait moins : page d'essai de quatre animations (artifact privé
  « Animations de l'accueil »), le fondateur a choisi « Ouverture », avec une réserve : les
  onglets semblaient détachés de la carte pendant l'animation.
- L'onglet et la carte sont maintenant une seule pièce : la photo se prolonge dans l'onglet
  choisi, et le cercle part de l'onglet cliqué et emporte onglets et carte ensemble. Le
  panneau de chat ne bouge pas. Ensuite, « un tout petit peu de peps » demandé : départ plus
  vif, liseré bleu devant le cercle, léger rebond du chat, photo qui se pose. 0,8 s, coupé si l'appareil demande moins d'animations.
- `ShopDeck.tsx` : un calque complet (onglets dessinés + carte) par commerce ; les vrais
  boutons, transparents, sont au-dessus. Ajouter une carte demande une entrée dans `TABS`.

### 2026-12-29 : cartes de l'accueil sans bordure, glissement simple (P6.43)

- Retour du fondateur sur la version précédente du jour : « c'est pire », et grosse bordure
  noire. Retirés : bordure noire, inclinaison, carte qui dépasse derrière, fondu (les deux
  textes se lisaient l'un sur l'autre).
- La carte choisie glisse par-dessus l'autre depuis la droite, pleine et droite ; au retour
  elle repart à droite. Une seule transition de position (600 ms), aucun changement de plan,
  reprise en douceur si on clique vite. Les images-clés `deck-*` sont supprimées.

### 2026-12-29 : passage d'une carte à l'autre plus fluide, page de création de compte (P6.43)

- « L'animation n'est pas fluide ». Mesuré : arrêt au milieu du mouvement, échange de plan
  des cartes en plein chevauchement, chat de la seconde carte construit au clic (trou de
  108 ms, processeur ralenti 4 fois), hauteur des onglets animée.
- Refait : la carte choisie avance d'un seul mouvement, celle qu'on quitte s'efface vers la
  gauche puis se range derrière ; échange de plan quand elle est invisible. Seuls la
  position et l'opacité bougent. Chats préparés 1,5 s après l'arrivée. 560 ms au lieu de 700.
- Bas de l'accueil : « Pilote gratuit et sans engagement pour les premières entreprises. »
  retiré aussi, avec l'accord du fondateur.
- Création de compte : mention « Démarrez votre pilote gratuit. » retirée. Marge en haut et
  en bas des cinq pages de compte, où le logo touchait le bord sur un écran bas.

### 2026-12-29 : démo sur mesure contre un email vérifié (P6.41)

Accord du fondateur sur la proposition du jour (« oui vas y »).

- `/demos` ne garde que « Et pour votre métier ? », dans le style de l'accueil. Retirés :
  les deux démos fixes, la modale « Voir les réglages » (`DemoSettingsDialog`,
  `demoSettings`, `demoProductGroups`) et leurs deux tests, remplacés par deux autres
  dans `demoCatalogs.test.ts`. Les pages produit et la boutique d'essai restent.
- `POST /api/public-demo/code` envoie le code, `/verify` l'échange contre un
  laissez-passer de 24 h, exigé par `POST /api/public-demo`. Rien en base : jetons signés
  (`lib/landing/demoEmailCheck.ts`), clé dérivée d'un secret déjà présent.
- Limites par jour : 6 codes par adresse IP, 4 par email, 60 en tout ; 3 démos par email
  et par IP ; 6 essais par code. Compteur illisible : refus. L'email de code ne reprend
  rien de ce que le visiteur a écrit ; aucune adresse dans les journaux.
- Avis au fondateur (`PRODUCT_OWNER_EMAIL`) : adresse, métier, accord ou non.
- Confidentialité : conservation 3 mois sans accord, 3 ans après le dernier contact avec.

### 2026-12-29 : colonne de gauche de l'accueil moins vide (P6.43)

- Demandé par le fondateur. Trois avantages courts sous le bouton : le soir et le
  week-end, vos vrais prix, les demandes transmises. Sur téléphone, ils passent
  après le chat, qui reste à la même hauteur qu'avant. Vu à 1866, 1366 et 390 px.

### 2026-12-29 : menu recouvert par les cartes de l'accueil (P6.43)

- Signalé par le fondateur : en défilant, les cartes passaient devant le menu collé
  en haut, qui n'était plus cliquable à cet endroit. Leur ordre d'affichage (z-index)
  égalait ou dépassait celui du menu. Corrigé avec `isolate` sur `ShopDeck`.
- Vérifié page défilée et pendant l'animation, à 1366 et 390 px : défaut reproduit
  en ligne, plus aucun point du menu recouvert après correction.

### 2026-12-29 : la maquette M devient la page d'accueil (P6.43, P6.40)

Choix du fondateur : maquette M avec ses photos, et des cartes superposées à la
place de la carte « Escales Lumière », vrai chat et fiches produits dedans.

- `components/landing/ShopDeck.tsx` : pile de cartes, un onglet par commerce. La
  carte choisie sort par la droite puis passe devant (`deck-in`, `deck-out` dans
  `tailwind.config.ts`), sans animation si le visiteur les a réduites. Une
  conversation commencée reste en place quand on change de carte.
- `lib/landing/shops.ts` : photo, accueil et trois questions simples par carte,
  affichés à la place de ceux du corpus (réglages des corpus inchangés).
- `ChatWidget`, option `compact` : fiches en tête de réponse, sinon elles
  arrivaient sous un long texte, hors de vue. Les autres widgets ne changent pas.
- Questions essayées sur les vrais assistants. Écartées : « 2 sacs d'enduit » sans
  précision (il choisit un mortier) et la fraîcheur sous les toits (réponse trop
  longue). Les réponses de Matériaux gardent les mots de son catalogue (BA13, lambda).
- Zanzibar, Bali et Thaïlande ont une vraie photo, logée dans leur fichier .svg
  pour garder l'adresse déjà indexée (`demo/build-images.mjs`).
- Retirés : le cube, ses neuf exemples et leurs dessins, les trois arguments du
  haut de page, la section bleue, « Des réponses vérifiables », et le test
  `metiers.test.ts`, remplacé par `shops.test.ts`. Avis, sécurité, tarifs et
  questions fréquentes gardent leur texte, dans le nouveau style.
- Version d'avant : étiquette git `accueil-avant-photos-2026-12-29`.
- Licence des photos : rawpixel et StockSnap refusent la lecture automatique de
  leurs pages. CC0 d'après Openverse, à confirmer à la source par le fondateur.

### 2026-12-29 : maquette M, de vraies photos et des mots simples (P6.43)

Retour du fondateur sur K2, J2 et L2 : « très paperasse », et des exemples trop
techniques. Règle retenue pour l'accueil : exemples génériques dans les textes,
pas de référence ni de terme de métier.

- Haut de page : l'assistant posé sur une grande photo, Voyages puis Travaux.
- Remplace la section bleue : trois photos (canapé, vélo, plante), chacune avec
  une question de client, la réponse et l'endroit où elle a été trouvée. Ces
  trois échanges sont inventés pour l'exemple.
- Fin de page : la demande du client arrive par email.
- Contrôlée à 1366 et 390 px. Même canevas, rangée du haut.
- Photos en licence CC0, usage commercial permis (fiches consultées par
  l'interface Openverse, à revérifier à la source avant mise en ligne) :
  - mer : https://www.rawpixel.com/image/6017224/photo-image-public-domain-blue-nature
  - zanzibar : https://www.rawpixel.com/image/6045357/free-public-domain-cc0-photo
  - barque : https://www.rawpixel.com/image/6033721/photo-image-public-domain-blue-ocean
  - bali : https://www.rawpixel.com/image/5968784/rice-paddy-the-morning
  - canape : https://www.rawpixel.com/image/5965311/red-leather-sofa-with-plant-pot-near
  - velo : https://www.rawpixel.com/image/432038/bicycle-parking
  - plante : https://stocksnap.io/photo/book-interior-KLXLJSBKJI
  - salon : https://www.rawpixel.com/image/3285035/free-photo-image-living-room-map

### 2026-12-29 : deuxième version des trois maquettes (P6.43)

Demandée par le fondateur, sans orientation donnée au designer (qui avait
toutefois ses messages dans son contexte). Premières versions gardées.

- K2, choix du designer : le catalogue du commerçant en haut de page ; cliquer
  une question allume les lignes utilisées et y écrit le calcul. À régler avant
  de développer : relier une question libre aux lignes affichées.
- J2 : le soir, l'assistant répond ; le matin, la demande est dans la boîte mail.
  Risque : laisser croire qu'il ne sert que le soir.
- L2 : la question est posée au patron, réponse affichée en très grand.
- Contrôlées à 1366 et 390 px. Même canevas, rangée du haut.

### 2026-12-29 : avis d'un designer et trois maquettes (P6.43)

H et I jugées « un peu enfantines » ; la section bleue « Il s'appuie sur vos
documents existants » ne plaît pas non plus. Le site n'est pas modifié.

- Causes relevées : dessins à plat (le même dessin de plaque recoloré pour
  trois produits), gros arrondis partout, fond lavande et bleu vif, et surtout
  un calcul jamais montré. La section bleue affirme sans montrer.
- Reste de la page : même moule partout (titre à gauche, puis cartes
  arrondies) ; tarifs chargés de mots internes (corpus, crédits, connecteurs).
- J « Votre client, et vous », recommandée : à gauche la question et le calcul,
  à droite la demande reçue par email ; dessous, chaque document face à la
  réponse qu'il produit.
- K « Le chiffrage » : la réponse en forme de document commercial, puis « Suivez
  le prix, de votre fichier à la réponse ».
- L « La grande question » : très grand champ, réponse affichée en grand.
- Aucune image, aucun dessin. Contrôlées à 1366 et 390 px. Même canevas, rangée
  du haut. Extraits de PDF et de site écrits pour la maquette, à vérifier avant
  mise en ligne.

### 2026-12-29 : deux maquettes pour remplacer le cube (P6.43)

Le fondateur n'est pas convaincu par le cube et demande mieux. Défaut de
fond : deux blocs empilés, et rien ne montre l'assistant sur le site d'un
commerçant. Le site n'est pas modifié. Canevas privé :
https://claude.ai/artifact/CdT6gY9YHg1qxwFJCjstvH, première rangée.

- H « Sur le site d'un client », recommandée : une boutique dans une fenêtre,
  l'assistant ouvert dessus, à zéro. Cliquer une question donne la réponse, et
  les produits cités s'allument dans la boutique. Un onglet par métier branché.
- I « La question d'abord » : titre centré et six questions illustrées ; en
  cliquer une ouvre la conversation à la place.
- Contrôlées à 1366 et 390 px ; à 1366 × 768, tout tient à l'écran, champ de
  saisie compris. Réponses reprises des deux vrais assistants, abrégées.

### 2026-12-28 : conversations du cube à zéro, Matériaux en premier (P6.40)

Retour du fondateur : des conversations déjà remplies ne donnent pas l'idée
qu'on peut essayer. Remplace le fonctionnement décrit dans l'entrée suivante.

- Matériaux en premier, ouvert sur un exemple ; Voyages en deuxième. Pastille
  « En direct » sur ces deux cases, titre « Testez-le dans votre métier ».
- Voyages : vrai chat à zéro, avec son accueil et ses questions à cliquer.
- Les sept autres : à zéro, une question à cliquer révèle la réponse d'exemple.
- Au premier message, l'exemple de Matériaux s'efface : le service ne le connaît
  pas, une question comme « et avec 3 sacs ? » n'aurait pas été comprise.
- `ChatWidget` : `emptyState` remplace `initialQuestion`, retirée.
- Constaté : à 1366 × 768, le champ de saisie est sous le bas de l'écran.

### 2026-12-28 : cube branché sur les deux corpus existants (P6.40, P6.42)

Page d'accueil validée par le fondateur, qui demande de brancher d'abord
voyages et matériaux ; il créera les sept autres corpus.

- Ces deux cases gardent un exemple visible tout de suite, repris d'une vraie
  réponse abrégée, avec les vrais produits, prix et liens. La question tapée
  dessous part au vrai assistant et son chat remplace l'exemple. La
  conversation reste en changeant de case. Rien n'est appelé tant que le
  visiteur n'envoie pas de question.
- Réglages lus côté serveur par `loadCachedPublicWidgetConfig` (cache d'une
  minute). Quota épuisé ou lecture impossible : exemple et lien vers les démos.
- `ChatWidget` : nouvelle propriété `initialQuestion`, envoyée une fois.
- P6.42 : fiches par deux, puis un bouton pour les autres. Deux défauts vus en
  contrôlant : fiches trop étroites sur téléphone (94 px, maintenant 135) et
  fenêtre calée sur la fin de la réponse. Corrigés pour tous les widgets.
- Contrôle : page locale à 1366 et 390 px, questions envoyées au service en
  ligne (Elasticsearch ne tourne pas sur le PC). Réponses en 11 à 19 s.
- Constaté, non corrigé : fiches parfois absentes sur matériaux (P3.35).

### 2026-12-28 : nouvelle page d'accueil en ligne (P6.39)

Feu vert du fondateur sur G3, avec une sauvegarde de l'ancienne page :
étiquette git `accueil-avant-cube-2026-12-28` (poussée sur GitHub) et captures
dans `backups/accueil-2026-12-28/`. Pour y revenir :
`git checkout accueil-avant-cube-2026-12-28 -- app/page.tsx components/landing components/SetupOffer.tsx`,
puis retirer `CubeMetiers.tsx`.

- Haut de page : titre, boutons, trois arguments à gauche ; cube et
  conversation à droite (`CubeMetiers.tsx`, exemples dans
  `lib/landing/metiers.ts`). Sur téléphone, le cube passe avant les arguments.
- Schéma animé, « Trois couches » et ancienne démonstration à onglets retirés ;
  à la place, « Il s'appuie sur vos documents existants ».
- Avis, sécurité, tarifs, questions et appel final gardés, en bleu clair, sans
  noir, vert vif ni police de code. Menu clair, commun avec la page Démos.
- Écarts avec la maquette : pas de « Voir la fiche » (les produits fictifs n'ont
  pas de page) ; le champ de saisie est un lien vers les démos ; ni bouton
  écouter ni pouces.
- Bouton final : « Créer mon compte gratuitement ». Fiche d'aide « Démarrer »
  du bot de support mise à jour en conséquence.

Défaut du vrai widget noté en P6.42 : deux défilements dans la même fenêtre.

### 2026-12-28 : maquette G3, fiches dans la bulle (P6.39)

Retour du fondateur sur G2 : trop large, la conversation ne doit pas déborder
sur la partie gauche, et les fiches vont dans le message qui les cite. G3
reprend l'affichage du vrai widget, vérifié en posant une question à la démo
matériaux en ligne : texte, fiches qui défilent de côté, sources, écoute et
pouces, puis champ de saisie. Les trois arguments passent à gauche, sous les
boutons. Le palier des fiches illustrées (PME ou Pro) se décidera après la page
d'accueil, à sa demande.

Second retour : deux défilements (vertical et de côté) dans une petite fenêtre,
c'est gênant. G3 corrigée : deux fiches côte à côte par réponse, défilement
vertical seulement, textes un peu plus petits. Le vrai widget, lui, fait encore
défiler les fiches de côté.

### 2026-12-28 : maquette G2, le cube avec fiches produit (P6.39)

Retour du fondateur sur G : bonne base, mais la conversation ne montre ni fiches
ni photos, donc moins que le vrai produit. G2 ajoute sous le cube un panneau
large : question, réponse, sources, demande de rappel, et trois fiches par
métier (image, nom, prix, disponibilité, « Voir la fiche »), comme
`components/ProductCards.tsx`. Sur téléphone, les fiches défilent de côté.

À trancher : les fiches illustrées ne sont incluses qu'à partir de PME (199 €),
alors que l'accueil annonce « Dès 79 € ». La maquette l'écrit sous le panneau.

Pour plus tard, à sa demande : cube branché sur neuf vrais corpus (P6.40), page
« Démos » réduite au sur-mesure (P6.41).

### 2026-12-28 : maquette G, « Le cube des métiers » (P6.39)

Idée du fondateur : les neuf cases illustrées de D deviennent cliquables et
pilotent la conversation d'essai de F. Neuf métiers (librairie, cycles,
jardinerie, voyages, mobilier, pièces, sport, cadeaux, matériaux). Les réponses
sont écrites d'avance, pas produites par l'assistant.

Ton demandé plus professionnel, appliqué à D, E, F et G : « Votre meilleur
commercial, pour chaque visiteur », « Il chiffre selon vos tarifs », « Il vous
transmet les demandes », « Il s'appuie sur vos documents existants ».
Le site n'est pas modifié.

### 2026-12-28 : deuxième tour de maquettes d'accueil, tous commerces (P6.39)

Retour du fondateur : B écartée ; C plus douce, A mieux placée ; crainte d'un
accueil trop ciblé sur le négoce et le voyage, il veut viser large. Trois
nouvelles maquettes sur le même canevas, mise en page de A et couleurs de C :

- D « Tous les rayons » : neuf produits de métiers différents, une question
  valable partout (un cadeau à moins de 40 €), six métiers en exemple.
- E « La rue commerçante » : quatre boutiques côte à côte, une question sans
  produit précis.
- F « À vous de choisir » : le visiteur clique son métier, la conversation
  change. Recommandée, avec les visuels de D.
  Retour du fondateur : il aime le principe, pas la formule « Vous vendez
  quoi ? », remplacée par « Voyez ce qu'il répond dans votre métier ».

Les exemples librairie, jardinerie, cycles et ameublement sont inventés (la
maquette dit « donnés en exemple »). Le site n'est pas modifié.

### 2026-12-28 : trois maquettes d'accueil pour les commerçants (P6.39)

Canevas privé du fondateur : https://claude.ai/artifact/CdT6gY9YHg1qxwFJCjstvH.
Même titre, mêmes boutons et même argumentaire dans les trois, pour ne comparer
que l'ambiance ; prix repris des exemples déjà affichés sur l'accueil.

- A « Le comptoir » : boutique dessinée, fermée le soir, l'assistant répond.
  Vert sapin, rouge de store, ambre. Recommandée.
- B « Le catalogue » : jaune, étiquettes de prix, tuiles de produits. La plus
  visible, mais proche du prospectus de promotion.
- C « La conversation » : trois clients, trois questions, trois prix. Garde le
  bleu et les polices actuels, donc la moins coûteuse à faire.

Illustrations dessinées à la main en SVG, faute de photos libres utilisables ;
de vraies photos resteraient à fournir. Le site n'est pas modifié.

### 2026-12-28 : finitions de l'accueil (P6.39)

- Demandées par le fondateur après l'analyse graphique. Corrigé : pastilles des avis (rétrécies par le texte), panneau « en coulisse » clair et mieux rempli, tarifs en quatre colonnes avec le Gratuit sur une ligne à part, crédits traduits en questions (1 crédit pour 2,5 questions, ratio déjà affiché), titres desserrés, « ? » qui passait seul à la ligne, schéma masqué sur téléphone, menu masqué sous 1024 px au lieu de déborder à 800 px.
- La direction artistique ne change pas ici : trois maquettes à part, le fondateur choisira.
