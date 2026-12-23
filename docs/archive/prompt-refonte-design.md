# Mission : refonte complète du design de Corpus.ai

> Archivé le 2026-12-23 : cahier des charges de la refonte P6.6 (faite les 11 et 12/12), gardé pour mémoire.

Tu interviens comme **designer produit senior (UX et UI)** sur une application
existante qui fonctionne mais qui n'est pas belle et pas assez simple. Ton
travail : proposer puis réaliser une refonte complète, de la direction
artistique jusqu'au code des écrans. Tu as le champ libre sur le visuel et
l'ergonomie ; tu n'as pas le droit de casser le comportement.

Lis ce document en entier avant de toucher à quoi que ce soit.

---

## 1. Le produit en deux minutes

**Corpus.ai** est un SaaS français (Next.js, Supabase, Elasticsearch, OpenAI).
Une organisation crée des **corpus** : chacun est un assistant IA qui répond
uniquement à partir des documents qu'on lui donne.

Quatre types de corpus, choisis à la création :

| Type | À quoi il sert | Exemple réel |
|---|---|---|
| **Catalogue produits** | Un widget sur le site du client répond sur ses produits : filtres, prix, stock, comparaisons, calculs | Négoce de matériaux (« 12 plaques BA13 hydrofuges et 2 sacs d'enduit, combien ? ») ; agence de voyage (« qu'est-ce qui part le 13 février depuis Paris pour moins de 1 500 € ? ») |
| **Site et FAQ** | Un widget répond aux visiteurs d'après les pages du site et la FAQ, capte des contacts | Un conseiller en rénovation énergétique à Bordeaux |
| **Documents internes** | Un assistant privé pour l'équipe : procédures, contrats, notes | « Que dit notre contrat avec tel fournisseur sur les pénalités ? » |
| **Analyse de documents** | Extraire des champs de séries de documents (bulletins, factures), totaliser, comparer | « Total des heures supplémentaires de 2025 sur mes bulletins » |

Autour des corpus :
- **Conversations** : celles des visiteurs du widget et de l'équipe ; corbeille, statistiques, avis 👍/👎 ;
- **Actions** : tâches tirées des enregistrements vocaux ou saisies à la main, avec rappels par email ;
- **Bibliothèque** : documents importés et documents générés (PDF, Word) ;
- **Connecteurs** : Google Drive, OneDrive, Notion, Dropbox ;
- **Paramètres** : organisation, équipe, abonnement, modèles de comportement, clés MCP.

### Qui l'utilise

Des **dirigeants et salariés de TPE et PME françaises** (négociants, agences
de voyage, artisans, conseillers, cabinets), souvent pas technophiles, qui ont
peu de temps. Ils ne connaissent pas les mots « RAG », « chunk », « embedding »,
« prompt ». Ils veulent :
1. mettre leurs documents ou leur catalogue ;
2. vérifier que le bot répond juste ;
3. le poser sur leur site ;
4. voir ce que les clients demandent et ce qui reste sans réponse.

Le visiteur du widget est un **client final** sur un site marchand, souvent
sur mobile.

Toute l'interface est **en français**, vouvoiement, phrases courtes, zéro
jargon technique.

---

## 2. Ce qui ne va pas aujourd'hui

Constats du fondateur et de l'audit :

- **« Pas beau »** : l'ensemble manque d'unité et de finition. Une barre
  latérale bleu nuit sombre juxtapose un contenu blanc cassé ; les
  surcouches (exemple : le formulaire « Nouvelle organisation » s'ouvre en
  petite fenêtre blanche par-dessus la barre latérale, tassé, mal aligné)
  donnent une impression de bricolage.
- **Trop de réglages visibles** : chaque corpus a beaucoup d'options
  techniques (indexation IA, rafraîchissement, critères du catalogue,
  capacités) exposées au même niveau que l'essentiel.
- **Hiérarchie faible** : les actions importantes (tester le bot, l'installer
  sur le site, voir les questions sans réponse) ne ressortent pas.
- **Composants faits main et incohérents** : 4 composants de base seulement
  (`components/ui/` : Button, Card, Logo, Skeleton) et 86 composants métier
  qui refont chacun leurs champs, listes, badges et fenêtres.
- **Accessible en partie seulement** : contrastes et clavier à vérifier
  partout, petites cibles cliquables.

Une première maquette (accueil et page d'un corpus) a été jugée « mieux, mais
on peut faire encore mieux » :
https://claude.ai/artifact/HRsg6TMSNAntYBZ5U5G64L. Sers-t'en comme point de
départ, pas comme cadre. Tu peux aller beaucoup plus loin.

---

## 3. Direction artistique proposée

Une proposition à prendre au sérieux. Tu peux la contester en argumentant
avant de partir ailleurs.

**Concept : « l'atelier ».** Un outil de travail sérieux et chaleureux, pas
une démo d'IA. On doit avoir l'impression d'un bureau bien rangé : du papier
clair, de l'encre, un seul bleu franc pour agir, une touche de laiton pour ce
qui demande l'attention. L'IA est discrète. Ce sont les documents, les
produits et les réponses du client qui sont au centre.

- **Fond et surfaces** : fond papier très légèrement chaud (`#FAFAF7`),
  surfaces blanches, séparations par des filets fins plutôt que par des
  ombres. Une seule élévation pour ce qui flotte (menus, fenêtres).
- **Navigation claire** : barre latérale **claire**, du même papier que le
  fond, pas de bloc sombre. L'unité vient du fond commun et de la typographie.
- **Couleur** :
  - **un bleu d'action** (`brand-500` #3447D9) réservé aux actions
    principales, aux liens et à la sélection ;
  - **le laiton** (`brass`) pour « à traiter », « en retard », les nouveautés ;
  - **un vert sobre** pour « en ligne », « indexé » ;
  - **un rouge** seulement pour les erreurs et les suppressions définitives.
  - Jamais de dégradé, jamais de couleur décorative.
- **Typographie** :
  - **Plus Jakarta Sans** pour les titres et les chiffres ;
  - **Work Sans** pour le texte, à 15 px minimum ;
  - **JetBrains Mono** pour les références produit et les identifiants ;
  - **Newsreader** (serif italique, déjà sur la page d'accueil publique) en
    accent très rare : un mot dans un titre d'écran vide, jamais dans
    l'interface de travail.
  - Les chiffres clés en grand, les libellés petits et gris.
- **Formes** : rayons de 10 à 14 px, cibles cliquables de 44 px minimum,
  espacements sur une grille de 4 px, beaucoup d'air autour des titres.
- **Iconographie** : trait fin régulier (1,75 à 2 px), un seul jeu cohérent,
  toujours accompagné d'un libellé sauf barre d'outils évidente. Pas d'émoji
  dans l'interface.
- **Ton visuel des états** :
  - écrans vides utiles (ce qu'il faut faire, un bouton) ;
  - chargements en squelettes, pas de toupies ;
  - confirmations en bandeau discret, avec « Annuler » quand c'est réversible.

**Le widget public** (`components/ChatWidget.tsx`, page `app/embed/[chatbotId]`)
est un produit à part : il vit sur le site du client et prend sa couleur
(réglage « couleur principale »). Il doit être sobre, très lisible sur
mobile, et faire ressortir les fiches produits : nom, prix, stock, lien. Pas
de marque Corpus.ai envahissante.

---

## 4. Principes d'UX à appliquer partout

1. **Une action principale par écran**, visible sans défiler.
2. **Le parcours d'abord, les réglages ensuite.** Pour un corpus : ajouter
   des connaissances, tester, installer, suivre. Tout le reste va dans
   « Réglages » ou derrière « Plus d'options ».
3. **Montrer ce qui demande une action** : questions sans réponse, imports à
   confirmer, colonnes nouvelles, actions en retard, ruptures de stock citées.
4. **Le vocabulaire du métier du client** : « fiches », « produits »,
   « offres », « pages », « réponses ». Jamais « segments », « chunks »,
   « embeddings », « RAG », « prompt système ».
5. **Réversible quand c'est possible** : corbeille, « Annuler », une seule
   confirmation qui annonce le nombre d'éléments pour les actions groupées.
6. **Listes longues** : recherche, filtres, sélection multiple, pagination,
   pour les conversations, produits, documents et actions.
7. **Mobile** : le tableau de bord doit rester utilisable sur téléphone
   (consulter, répondre, valider), même si la saisie lourde se fait sur
   ordinateur.
8. **Accessibilité (niveau AA)** :
   - contrastes de 4,5:1 pour le texte ;
   - navigation complète au clavier, focus visible ;
   - vrais `<button>`, `<a>`, `<label>` ;
   - fenêtres modales avec piège de focus et fermeture par Échap ;
   - libellés sur les boutons d'icône ;
   - ne jamais coder un état par la couleur seule.

---

## 5. Contraintes techniques (non négociables)

Lis `CLAUDE.md` à la racine du dépôt et `c:\dev\CLAUDE.md` : leurs règles
s'appliquent. L'essentiel pour toi :

- **Stack** : Next.js 16 App Router, React, TypeScript strict, Tailwind CSS.
  Composants serveur par défaut, client seulement si interactif.
- **Tailwind uniquement**, aucun `style=` en ligne. Les couleurs passent
  **uniquement** par les jetons `brand`, `slate`, `brass` de
  `tailwind.config.ts`. Si une teinte manque (succès, danger, surfaces), tu
  **ajoutes un jeton** dans `tailwind.config.ts`, jamais `bg-[#...]` dans un
  composant.
- **Pas de nouvelle dépendance sans validation explicite**. Aujourd'hui il
  n'y a ni bibliothèque d'icônes ni bibliothèque de composants (pas de
  Radix, pas de lucide). Si tu juges qu'une bibliothèque headless ou une
  bibliothèque d'icônes vaut le coup, **propose-la** avec la raison et le
  poids ajouté, puis attends l'accord.
- **Commentaires** : une ligne, seulement pour un pourquoi non évident ; pas
  de bloc de documentation.
- **Ne change aucun comportement** : routes d'API, requêtes Supabase, règles
  RLS, logique du chat et du moteur de recherche restent identiques. Tu
  touches à la présentation et à l'organisation des écrans. Si une
  amélioration d'ergonomie demande une nouvelle donnée ou une nouvelle
  route, note-la et demande avant.
- **Tests** : `npm run typecheck` et `npm test` au vert à chaque étape. Si un
  test échoue à cause d'un texte ou d'une structure d'écran que tu as changé,
  **signale-le avant de modifier le test** (règle du projet).
- **Git** : `main` est déployée directement en production. Un commit par
  sujet (design system, puis écran par écran), message en français, sans
  ligne `Co-Authored-By`, et **pas de push sans demande explicite**.
- **Pas de `console.log`** ; journal via `lib/logger.ts`, sans contenu
  d'utilisateur.

---

## 6. Inventaire des écrans

Tableau de bord (`app/dashboard/`) :

| Écran | Fichier |
|---|---|
| Accueil | `page.tsx` |
| Liste des corpus | `chatbots/page.tsx` |
| Page d'un corpus, à onglets | `chatbots/[id]/page.tsx` et `chatbots/[id]/_tabs/*` (Connaissances, Comportement, Utiliser, Capacités, Conversations, Statistiques, Réglages) |
| Création d'un corpus | `components/CreateCorpusDialog.tsx` (4 types, « Décrire mon besoin », personnalisation) |
| Chat de l'équipe | `chatbots/[id]/chat/page.tsx` |
| Bibliothèque | `documents/page.tsx`, `bibliotheque/generes/*` |
| Actions | `tasks/page.tsx` |
| Connecteurs | `connecteurs/page.tsx` |
| Paramètres, abonnement, modèles de comportement | `settings/page.tsx`, `plan/page.tsx`, `templates/page.tsx` |
| Aide | `docs/page.tsx` |

Coque et composants transverses :
- `app/dashboard/layout.tsx`, `components/Sidebar.tsx`,
  `components/SidebarSectionMenu.tsx`, `components/CorpusTabsNav.tsx` ;
- `components/OnboardingTour.tsx` (visite guidée) ;
- `components/ui/*`.

Hors tableau de bord :
- connexion et inscription (`app/(auth)/*`) ;
- widget public (`components/ChatWidget.tsx`, `app/embed/[chatbotId]`) ;
- page d'accueil publique (`app/page.tsx`, `app/landing.module.css` : sa
  palette est la référence actuelle des jetons, garde la cohérence).

Pour tester sans toucher aux données réelles : `npm run dev` en local, ou
demande au fondateur l'accès à un compte de démonstration. Les corpus de
démonstration « Carrefour voyage » et « Point P » contiennent des catalogues
fictifs (`test-data/`).

---

## 7. Démarche attendue, par étapes, avec validation entre chaque

**Étape 1 : audit (lecture seule).**
Parcours le code de chaque écran listé. Livre une liste priorisée des
problèmes : visuel, hiérarchie, vocabulaire, accessibilité, cohérence.
Chaque problème avec le fichier, ce qui ne va pas, et ce que tu proposes.
Une page maximum par grande zone.

**Étape 2 : direction artistique et design system, en maquette.**
- Planche de fondations : couleurs avec leurs contrastes vérifiés,
  typographie, espacements, rayons, élévations, icônes.
- Planche de composants avec tous leurs états (normal, survol, focus,
  désactivé, chargement, erreur) :
  - bouton (principal, secondaire, discret, danger) ;
  - champ, sélecteur, case, interrupteur ;
  - onglets ;
  - fenêtre modale, panneau latéral, menu ;
  - badge d'état ;
  - tableau avec sélection et barre d'actions ;
  - état vide, squelette, bandeau de confirmation ;
  - carte de corpus ;
  - fiche produit du widget.
- Maquettes de **5 écrans clés**, ordinateur et téléphone : accueil, page
  d'un corpus (Connaissances), conversations, création d'un corpus, widget
  public avec une réponse produit.

Le fondateur valide ou corrige **avant toute ligne de code**.

**Étape 3 : implémentation des fondations.**
Jetons dans `tailwind.config.ts`, composants dans `components/ui/` (types
stricts, accessibles, sans dépendance non validée), coque du tableau de bord
(barre latérale, en-têtes, fenêtres modales). Commit dédié.

**Étape 4 : écran par écran**, dans l'ordre :
1. accueil ;
2. page d'un corpus ;
3. création d'un corpus ;
4. widget public ;
5. conversations ;
6. bibliothèque ;
7. actions ;
8. paramètres ;
9. connexion.

Pour chaque écran : migration vers les composants communs, suppression du
code de style dupliqué, contrôle clavier et contrastes. Un commit par écran.
Vérifie dans le navigateur (le serveur local, sans ouvrir le navigateur
automatiquement : donne l'adresse) que le parcours principal marche.

**Étape 5 : passe finale.**
Cohérence d'ensemble, téléphone, mode clavier seul, liste de ce qui reste.

---

## 8. Ce que je ne veux pas

- Une interface « startup IA » : dégradés violets, étincelles, effets de
  verre, bulles de chat partout, émojis.
- Des maquettes qui ignorent les vraies données : les noms de produits,
  prix « 3,10 € HT la barre », destinations « Asie > Inde > Jaipur »,
  durées « 8 jours / 7 nuits » sont la matière de l'interface. Utilise les
  exemples de `test-data/`.
- Des chiffres inventés dans les maquettes : mets `[N]` quand tu ne sais pas.
- Une refonte qui ajoute des écrans ou des fonctions sans les demander.
- Du texte anglais, du jargon technique, ou du tutoiement.

## 9. Livrables

1. Audit (étape 1), en Markdown dans `docs/design/audit.md`.
2. Maquettes et planches (étape 2), lien partagé.
3. Code (étapes 3 à 5), commits par sujet.
4. Une section « Design system » ajoutée à `docs/architecture.md` : jetons,
   composants, règles d'usage.
5. Une entrée P6.6 à jour dans `docs/roadmap-v2.md`.
