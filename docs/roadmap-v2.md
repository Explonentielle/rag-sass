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
| P0.1 | Mention « vous échangez avec une IA » dans le widget public | 📝 |
| P0.2 | Nom de domaine | 📝 |
| P0.3 | Domaine vérifié chez Resend | 📝 |
| P0.4 | Stripe en mode live | 📝 |

**P0.1** : depuis le 2026-08-02, l'article 50 du règlement européen sur l'IA
impose d'informer l'utilisateur qu'il échange avec une IA. Aucune mention
trouvée le 2026-12-09 dans `components/ChatWidget.tsx` ni
`components/EmbedBubbleWidget.tsx`. Une ligne discrète sous le message
d'accueil ou dans l'en-tête suffit, non désactivable par le client.

**P0.3** : sans domaine vérifié, les emails (leads, rappels) ne partent que
vers l'adresse du compte Resend, jamais vers un vrai client.

## Phase 1 : offre et prix

| # | Item | Statut |
|---|---|---|
| P1.1 | Niveau de prix des paliers | ❓ |
| P1.2 | Plafonds en nombre de produits, pas de documents | ❓ puis 📝 |
| P1.3 | Forfait « mise en route catalogue » | ❓ |
| P1.4 | Page tarifs : indexation standard incluse, indexation IA en option | 📝 |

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
| P2.1 | Démo voyage : corpus Site web public | 📝 |
| P2.2 | Démo matériaux : corpus Site web public | 📝 |
| P2.3 | Comportements « Conseiller voyage » et « Conseiller matériaux » | 📝 |
| P2.4 | Renseigner `DEMOS` dans `app/page.tsx` | 📝 |

**P2.1** : les fiches de test voyage (item 101, hors dépôt) viennent d'un
site tiers : réservées au test, **jamais montrées en public**. Il faut un
catalogue fictif réaliste ou celui d'une agence qui l'accepte par écrit.

**P2.2** : catalogue fictif de négoce (le CSV de test
`catalog-test/catalogue-test.csv` en est l'amorce) plus de vraies fiches
techniques PDF de fabricants, sous réserve que leur réutilisation publique
soit permise. C'est la démo de P4 : « la caractéristique cachée dans le
tableau page 3 ».

**P2.3** : comportement réglé et mesuré avec `ask_corpus` (item 107).
Questions d'accueil propres à chaque démo.

**P2.4** : adresse `/embed/<id>` de chaque corpus. La section Démos, son
lien dans le menu et le bouton « Voir les démos » du hero s'affichent alors
d'eux-mêmes.

## Phase 3 : qualité du moteur de catalogue

| # | Item | Statut |
|---|---|---|
| P3.1 | Critères structurés et filtres (item 108) | 📝 À concevoir |
| P3.2 | Variété des résultats : plusieurs fiches par réponse | 📝 |
| P3.3 | Réimport : retirer les produits absents du fichier | 📝 |
| P3.4 | Lignes sans nom comptées « ignorées », pas « en échec » | 📝 |
| P3.5 | Script d'évaluation catalogue (vérité terrain `fiches.json`) | 📝 |
| P3.6 | Import de site : `robots.txt`, sitemaps, JSON-LD (item 103) | 📝 |

**P3.1** : type, destination, prix, durée, disponibilité, dimensions,
usage… stockés à côté du texte dans Elasticsearch, lus dans la question par
l'appel de reformulation existant, appliqués avant la recherche hybride puis
relâchés s'il ne reste rien. Détail dans l'item 108.

**P3.2** : aujourd'hui 5 extraits au plus, souvent de la même fiche (item
107). Viser 2 segments au plus par fiche et jusqu'à 8 fiches.

**P3.3** : un produit retiré du catalogue reste dans le corpus (limite connue
de l'item 105). Option à la tâche d'import : « supprimer les produits absents
de ce fichier ».

**P3.4** : `runCatalogImport.ts` ajoute les lignes sans titre à
`failed_count`. Un compteur `skipped_count` (migration) rendrait le compte
rendu exact.

**P3.6** : à faire avant d'agrandir l'import de site : respecter
`robots.txt` (défaut constaté), parcourir les sitemaps déclarés, filtre par
chemin, lecture du JSON-LD `Product`, import en vagues sur le travailleur du
VPS.

## Phase 4 : service Python d'extraction de documents (docling)

| # | Item | Statut |
|---|---|---|
| P4.1 | Vérifier la mémoire du VPS (Elasticsearch + docling) | ❓ |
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

**P5.5** : reporté. La landing générique et les deux démos passent d'abord ;
une édition par secteur seulement si un secteur décolle.

## Terrain

1. **Valider** : 5 appels par secteur de démo (questions répétitives des
   clients, où sont le catalogue et les fiches, prix acceptable). Si 2 sur 5
   veulent une démo, continuer.
2. **Démos et pilotes** : 10 à 15 démos, pilote gratuit d'un mois.
3. **Critère d'arrêt** : moins de 3 clients payants en 8 semaines, revoir la
   cible sans rien jeter du code.

## Dette connue, à garder en vue

- Limite de débit MCP en mémoire, par instance Vercel : compteur partagé
  (base ou Redis) si une limite exacte devient nécessaire (item 104).
- Écritures MCP sans portée restreinte : corbeille, historique des versions,
  plafond de suppressions, journal des écritures (item 104).
- Envoi direct `get_upload_url` jamais terminé : document laissé « en
  attente », à nettoyer à la main ; envoi `curl -X PUT` binaire à vérifier en
  prod (item 105 A).
- Import de site : originaux HTML lourds (item 103).

## Reporté

Langfuse (item 95), tests automatiques quotidiens (item 96), LangGraph.js
(item 98), Supabase auto-hébergé (item 14). Déplacement des traitements
lourds de Vercel vers le VPS (item 105) : au fil de l'eau, chaque nouveau
traitement lourd va sur le travailleur du VPS.
