# Audit de design : Corpus.ai (étape 1, refonte P6.6)

Audit en lecture seule du code au 2026-12-10 (commit `c8dea4c`). Sert de base
à l'étape 2 (direction artistique et maquettes). Priorités : **P1** bloque la
qualité perçue ou l'accessibilité, **P2** gêne au quotidien, **P3** finition.

Mesures relevées sur `app/` et `components/` (fichiers `.tsx`) :

| Indicateur | Valeur |
|---|---|
| Classes de couleur hors jetons (`red-*`, `amber-*`, `emerald-*`) | 171 dans 82 fichiers (red 147, amber 53, emerald 46) |
| Texte en `text-xs` ou `text-[10-13px]` | 268 occurrences (contre 7 `text-base`) |
| `text-slate-400` sur fond clair (contraste 3,68:1, insuffisant) | 91 dans 42 fichiers |
| Fenêtres modales faites main (`fixed inset-0`) | 8 composants, 3 seulement avec `role="dialog"`, 1 seule avec Échap, aucune avec piège de focus |
| Confirmations natives `confirm()` | 15 |
| Fichiers sans aucun style de focus | ~93 sur 127 |
| Composants de base (`components/ui/`) | 4 (Button, Card avec Badge/Input/Label, Logo, Skeleton) |

Contrastes calculés sur les jetons actuels :

| Paire | Ratio | AA texte |
|---|---|---|
| `slate-500` sur blanc / sur `slate-50` | 5,89 / 5,63 | oui |
| `slate-400` sur blanc / sur `slate-50` | 3,68 / 3,52 | **non** |
| blanc sur `brand-500` | 6,89 | oui |
| `brass-500` sur blanc | 2,70 | **non** (jamais en texte) |
| `brass-700` sur `brass-100` | 5,38 | oui |
| blanc sur `red-500` (pastille « en retard ») | 3,76 | **non** |
| `slate-500` sur `slate-900` (« Bientôt », barre latérale) | 3,03 | **non** |

---

## 1. Fondations et coque

**P1. La fenêtre « Nouvelle organisation » est enfermée dans la barre latérale.**
`components/CreateOrgModal.tsx` est rendue à l'intérieur de
`components/OrgSwitcher.tsx`, lui-même dans l'`<aside>` de
`components/Sidebar.tsx` qui porte une classe `transform`. Un ancêtre
transformé sert de repère aux éléments `fixed` : le `fixed inset-0` de la
fenêtre ne couvre que les 256 px de la barre. C'est la cause exacte du
« petit formulaire tassé ». Elle n'a ni `role="dialog"`, ni titre relié, ni
Échap, ni focus initial ; le `<Label>` n'est pas relié au champ
(`htmlFor` absent) ; l'erreur Supabase brute (`rpcError.message`, souvent en
anglais) est affichée telle quelle.
→ Un composant `Dialog` commun rendu par portail (`createPortal` vers
`document.body`), avec piège de focus, Échap, retour du focus, titre relié.

**P1. Pas de système de fenêtres, menus ni confirmations.** Huit modales
écrites à la main (`CreateCorpusDialog`, `CreateOrgModal`, `CreateTemplateForm`,
`EditTemplateButton`, `OnboardingTour`, `RemoteImportButton`,
`ViewChunksButton`, voile de `DashboardShell`), chacune avec son voile, son
rayon et son ombre. Les menus (`OrgSwitcher`, menu du compte) ne se ferment
pas à Échap et ne gèrent pas les flèches. Quinze `confirm()` natifs : fenêtre
du navigateur, non stylée, sans le nombre d'éléments formulé de façon
homogène, et sans « Annuler » après coup.
→ Composants `Dialog`, `ConfirmDialog`, `Menu`, `Sheet` (panneau latéral) et
`Toast` (bandeau avec « Annuler ») dans `components/ui/`.

**P1. Couleurs d'état hors jetons.** `Badge` (`components/ui/Card.tsx`),
`IconBadge` (`components/icons.tsx`), `Button` variante `danger` et 80 autres
fichiers utilisent `red-*`, `amber-*`, `emerald-*` de Tailwind, contraire à la
règle du projet. `amber` fait doublon avec `brass` sans le même sens.
→ Jetons `success`, `danger` (et `surface`/`line` si utile) dans
`tailwind.config.ts` ; `amber` remplacé par `brass`.

**P1. Texte trop petit et trop pâle.** 268 textes à 10-13 px alors que la cible
est 15 px pour le texte courant ; 91 usages de `slate-400` (3,68:1) pour des
informations utiles (dates, détails de document, « Chargement... »).
→ Échelle typographique fixée (13 px réservé aux métadonnées, jamais en
`slate-400`), `slate-400` réservé aux éléments décoratifs ou désactivés.

**P1. Barre latérale sombre.** `components/Sidebar.tsx` : bloc `slate-900`
avec teintes `white/10`, sous-entrées à 13 px, libellé « Bientôt » à 3,03:1,
pastille de retard rouge (3,76:1) alors que « en retard » relève du laiton
dans la nouvelle direction.
→ Barre claire sur le fond papier, entrées à 15 px et 44 px de haut,
pastille laiton avec le nombre écrit.

**P2. Composants de base incomplets.** `Input` sans état d'erreur ni
`aria-invalid`, `focus:ring-1` à peine visible ; pas de `Select`, `Textarea`,
`Checkbox`, `Switch` (le `components/Toggle.tsx` est hors de `ui/`), `Tabs`,
`Table`, `EmptyState`, `PageHeader`. `CreateCorpusDialog` redéfinit ses
propres `selectClass` et `checkboxClass`. `Button` : taille `md` ≈ 40 px,
`sm` ≈ 32 px, sous les 44 px ; ombre bleue `shadow-brand-500/30` qui contredit
« filets plutôt qu'ombres ».

**P2. Icônes.** `components/icons.tsx` : trait de 1,5 px (cible 1,75-2), pas
d'`aria-hidden` par défaut sur le `<svg>`, `IconBadge` avec ombres colorées.
Quelques émojis ou symboles en interface : `✅` (`OnboardingTour.tsx:194`),
`📎` (`ConversationsPanel.tsx:80`), `📁` (`RemoteImportButton.tsx:213`), `⚠`
(`ChatWidget.tsx:1058`), `✓` (plan, paramètres, `ConnectorInterestButton`).

**P3.** `components/ui/Logo.tsx` : dégradé et ombre bleue sur le pictogramme
(seul dégradé de l'appli). Toupies dans `ChatbotCard.tsx` et
`CorpusTabsNav.tsx` au lieu de squelettes. Jeton Tailwind `font-display`
qui pointe vers Jakarta alors que la variable CSS `--font-display` est
Newsreader : source de confusion à renommer. `app/global-error.tsx` en
`style={{}}` (acceptable : la page s'affiche sans la feuille de style).

---

## 2. Accueil et liste des corpus

**P1. L'accueil ne répond pas aux quatre besoins de l'utilisateur.**
`app/dashboard/page.tsx` : cinq indicateurs de volume (nombre de corpus,
documents indexés, documents générés, actions, crédits) ; rien sur les
questions des visiteurs, les questions sans réponse, l'état des widgets
(publié ou non), les imports en cours. Les corpus, cœur du produit, sont
tout en bas, après Actions, Crédits et Connecteurs.
→ Accueil centré sur « ce qui demande votre attention » (questions sans
réponse, documents en erreur, actions en retard), puis les corpus avec leur
état et un raccourci « Tester ». Les questions sans réponse demandent une
donnée agrégée qui n'est pas chargée ici aujourd'hui : **à valider avant**
(nouvelle requête, éventuellement nouvelle route).

**P2. Hiérarchie plate.** Tous les blocs ont le même poids (`Panel` + `Card`).
Le bandeau d'erreur de documents est rouge vif alors qu'il appelle une action
(laiton). L'indicateur « Crédits » renvoie aux Paramètres alors que la jauge
est déjà sur la page.

**P2. Écrans vides passifs.** « Aucun corpus pour l'instant : créez le premier
avec « Nouveau corpus » » renvoie à un bouton ailleurs au lieu d'en porter un.

**P2. Liste des corpus** (`app/dashboard/chatbots/page.tsx`,
`components/ChatbotCard.tsx`) : filtre par type en pastilles, mais pas de
recherche ; la carte ne montre ni l'état de publication, ni le nombre de
documents, ni l'activité récente ; libellés à 11 px.

---

## 3. Page d'un corpus et création

**P1. Trop d'onglets.** `lib/ai/corpusModels.ts` (`corpusTabs`) : **9 onglets**
pour Catalogue et Site (Tester, Connaissances, Comportement, Capacités,
Widget, Leads et intégrations, Statistiques, Conversations, Réglages), sur
une seule ligne qui défile horizontalement sur téléphone.
→ Regrouper autour du parcours : Connaissances, Tester, Installer (widget),
Suivi (conversations et statistiques), Réglages (comportement, capacités,
prospects, le reste). Changement d'organisation des écrans uniquement ; les
alias d'adresses existants (`TAB_ALIASES`) permettent de garder les anciens
liens.

**P1. Action principale absente de l'en-tête.**
`app/dashboard/chatbots/[id]/page.tsx` : seul bouton « Ouvrir le chat » en
secondaire ; ni « Installer sur mon site », ni état de publication cliquable,
ni compteur de questions sans réponse. Pour l'analyse, « Exporter en CSV » est
un `<a>` qui recopie à la main les classes du bouton secondaire.

**P1. Jargon dans Connaissances.**
`app/dashboard/chatbots/[id]/_tabs/KnowledgeTab.tsx` : « N segments indexés »,
section « Indexation » ; `ViewChunksButton.tsx` : « Contenu indexé », « Aucun
chunk trouvé » ; `app/dashboard/documents/page.tsx:91` : « segments ».
Comportement : « template », « Prompt » (`CreateTemplateForm.tsx`,
`EditTemplateButton.tsx`, `SystemPromptEditor.tsx`, entrée de menu
« Templates de comportement »).
→ « fiches » / « passages lus par l'assistant », « Lecture approfondie »,
« Modèles de réponse », « Consignes ».

**P2. Connaissances : réglages au même niveau que l'ajout.** Critères du
catalogue, actualisation des pages, lecture par IA sont présentés comme des
sections de même rang que « Ajouter des documents ». Chaque ligne de document
aligne cinq contrôles (actualiser, état, original, contenu, supprimer).
→ Une zone d'ajout unique (fichier, adresse, catalogue, connecteur), une liste
avec recherche et actions groupées, les réglages derrière « Plus d'options ».

**P2. Création d'un corpus** (`components/CreateCorpusDialog.tsx`) : seule
modale avec `role="dialog"` et Échap, mais sans piège de focus ni focus
initial ; « Comportement proposé » affiché en police mono 12 px (texte de
consigne brut, jargon de fait) ; descriptions des types en 12 px ; « Étape 1
sur 2 » en `slate-400` ; voile avec `backdrop-blur` (effet de verre exclu par
la direction).

**P3.** `OnboardingTour.tsx` : modale de plus, émoji `✅`, même voile flouté.

---

## 4. Widget public

Fichiers : `components/ChatWidget.tsx`, `components/EmbedBubbleWidget.tsx`,
`app/embed/[chatbotId]/page.tsx`.

**P1. Pas de fiche produit.** Les produits arrivent en texte Markdown ou en
tableau à 12 px dans la bulle (`AssistantMarkdown`) ; sous la réponse, seulement
« Sources : nom-de-fichier ». Nom, prix, stock et lien ne ressortent pas.
→ Une vraie fiche demande que la réponse transporte des données de produit
structurées (nom, prix, stock, adresse) : **nouvelle donnée côté API, à
valider avant**. Sans elle, on peut seulement améliorer le rendu des tableaux
et listes Markdown.

**P1. Mention « assistant IA » illisible.** Ligne 1229 : 11 px en `slate-400`
sur blanc (≈ 3,7:1), alors que c'est une mention légale (P0.1).
→ 13 px minimum, contraste AA.

**P1. Couleur du client sans contrôle de contraste.** La bulle de l'utilisateur
et le bouton « Envoyer » mettent du texte blanc sur la couleur principale
choisie (`style={{ backgroundColor: accentColor }}`) : une couleur claire rend
le texte illisible.
→ Calculer la couleur du texte (blanc ou encre) à partir de la couleur
choisie. Les `style=` restent la seule exception légitime (couleur venue des
données) : les regrouper en une variable CSS posée une fois sur la racine.

**P2. Lisibilité mobile.** Bulles à 14 px avec `max-w-[80%]`, questions
suggérées à 12 px en pilules (cibles < 44 px), boutons 👍/👎 et lecture vocale
petits, `⚠` en texte, chargement en `animate-pulse` sur une phrase.

---

## 5. Conversations, bibliothèque, actions

**P2. Conversations** (`components/ConversationsPanel.tsx`) : recherche,
filtres, sélection multiple et corbeille existent (bonne base). Défauts :
onglets Actives/Corbeille en `role="tab"` sans `tabpanel` ni flèches ;
« Chargement... » en texte gris au lieu d'un squelette ; case « tout
sélectionner » sans libellé ; détails à 11 px ; « Afficher plus » au lieu
d'une pagination ; aucune mise en avant des conversations sans réponse ou
avec un avis négatif ; suppression par `confirm()`.

**P2. Bibliothèque** (`app/dashboard/documents/page.tsx`) : ni recherche, ni
filtre par corpus ou état, ni pagination ; « segments » affiché. Documents
générés (`bibliotheque/generes/*`) : même structure de liste refaite à la main.

**P2. Actions** (`app/dashboard/tasks/page.tsx`, `components/TaskRow.tsx`,
`components/TaskComposer.tsx`) : regroupement En retard / Aujourd'hui / Cette
semaine clair. Défauts : couleurs `emerald`/`amber`/`red` en dur ; boutons
d'icône de 28 px (`p-1.5`) ; priorité haute signalée par une pastille `●`
colorée (couleur seule) ; pas de recherche ni de sélection multiple ;
suppression par `confirm()` sans « Annuler ».

---

## 6. Paramètres, connecteurs, aide, connexion

**P2. Paramètres** (`app/dashboard/settings/page.tsx`) : une longue page de
sections empilées (organisation, équipe, quotas, email, mot de passe,
suppression) dont le sommaire n'existe que dans la barre latérale, donc
caché dans le tiroir sur téléphone ; zones dangereuses (`DeleteOrgSection`, `DeleteChatbotSection`) en
`red-*` hors jetons.

**P2. Connecteurs** (`app/dashboard/connecteurs/page.tsx`) : états
(disponible, en développement) codés par couleur de pastille
`emerald`/`amber`, « Webhook », badge « MCP » affiché tel quel.

**P3. Abonnement et modèles** (`plan/page.tsx`, `templates/page.tsx`) :
coches `✓` textuelles, mots « Templates », « Prompt ».

**P3. Aide** (`app/dashboard/docs/page.tsx`) : contenu riche mais vocabulaire
technique (« Indexation assistée par IA », « Webhook »). Relecture de
vocabulaire plutôt que refonte visuelle.

**P2. Connexion et inscription** (`app/(auth)/*`) : carte blanche centrée
correcte, titre en 18 px, aucune unité visuelle avec la page d'accueil
publique (`app/landing.module.css`, qui reste la référence des jetons).

---

## Points à décider avant l'étape 2

1. **Dépendances.** Je propose de ne rien ajouter : les fenêtres, menus et
   onglets accessibles tiennent en quelques centaines de lignes dans
   `components/ui/`, et le jeu d'icônes maison (`components/icons.tsx`) peut
   être repris au trait de 1,75 px. Alternative si vous préférez gagner du
   temps : Radix UI (primitives headless, environ 10 à 30 ko par composant) et
   lucide-react (icônes à l'unité, environ 1 ko chacune).
2. **Nouvelles données** (hors périmètre « présentation seule », à valider) :
   questions sans réponse à l'accueil et sur la page d'un corpus ; fiche
   produit structurée dans la réponse du widget.
3. **Regroupement des onglets d'un corpus** : réorganisation d'écran sans
   changement de comportement, mais visible par tous les utilisateurs.

---

## Étape 2 : maquettes (2026-12-11)

Toile de design : https://claude.ai/artifact/3Z9jTQB7oz5d6xsqPLwfxj (privée,
à partager depuis claude.ai).

- Page « Design system » : fondations (couleurs et contrastes, typographie,
  espacements, rayons, élévation, focus, icônes), contrôles et leurs états,
  motifs (fenêtres, tableau avec sélection, états vides, squelettes,
  bandeaux, carte de corpus, fiche produit), barre latérale claire.
- Page « Écrans clés » : accueil, corpus (Connaissances), suivi des
  conversations, création d'un corpus, widget public ; ordinateur et
  téléphone.
- Hypothèses prises par défaut, en attente de validation : aucune nouvelle
  dépendance ; deux jetons ajoutés (`success`, `danger`) ; onglets d'un
  corpus regroupés en cinq ; questions sans réponse et fiches produit
  dessinées mais conditionnées à une nouvelle donnée.
