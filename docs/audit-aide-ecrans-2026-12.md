# État des lieux : écrans compréhensibles par un client non technique (2026-12-23)

Roadmap V2 P6.23. Relu avec les yeux d'un gérant de PME qui n'est pas du
métier, sans rien coder. Pour chaque écran : ce qui bloque, puis la bulle
« i » proposée (une ou deux phrases simples, avec un exemple). Classé du plus
bloquant au moins bloquant.

## Constats généraux

1. **Aucune bulle d'aide dans l'app.** Les explications sont des textes gris
   sous chaque case, souvent de 3 à 5 lignes : on ne les lit pas, et l'écran
   paraît chargé. Proposition : une phrase courte visible, le détail dans la
   bulle « i ».
2. **Le mot « corpus »** est partout (« Corpus », « ce corpus », « type de
   corpus »). C'est notre vocabulaire, pas celui du client, qui pense
   « assistant » ou « chatbot ». À trancher à part (renommer touche toute
   l'app, l'aide et la landing).
3. **Jargon technique** encore visible : lead, webhook, JSON, HMAC-SHA256,
   timestamp, indexation, ré-indexée, segments, MCP, Bearer, scope, quota.
4. **Renvois par position** (« ci-dessus », « plus bas ») qui deviennent faux
   quand un réglage change de place : à remplacer par le nom de la carte ou
   de l'onglet.

## 1. Réglages, Prospects et intégrations (le plus technique)

- **« Webhook « nouveau lead » »** : titre, texte (« message JSON signé »),
  secret, « HMAC-SHA256 de timestamp.corps », en-têtes `X-Corpus-…`.
  Incompréhensible hors développeur. Proposition : titre « Envoyer les
  prospects vers votre CRM (Zapier, Make…) », une phrase, et tout le
  technique (secret, signature) replié dans « Pour votre développeur ».
  Bulle : « Chaque nouveau prospect est envoyé automatiquement à l'outil de
  votre choix, par exemple pour créer une fiche dans votre CRM. Votre
  prestataire ou Zapier s'occupe du branchement. »
- **« Qualifier les leads »** : « lead », « chaud/tiède/froid », « notifie le
  propriétaire ». Proposition : « Repérer les visiteurs intéressés ». Bulle :
  « L'assistant pose 2 ou 3 questions à un visiteur intéressé (son projet, son
  budget, son délai) et vous prévient par email des plus prometteurs. »
- **« Critères de qualification (optionnel) »** : bulle avec un exemple
  (« Projet de rénovation de plus de 20 000 €, en Bretagne »).
- **« Lien de prise de rendez-vous »** : bulle « Calendly, Cal.com ou votre page
  Contact : l'assistant le propose au visiteur prêt à avancer. »
- **Notification par email** : « Autoriser l'envoi d'un email sur demande »
  et son texte long. Bulle : « Quand un visiteur demande à être rappelé,
  vous recevez un email avec sa demande et ses coordonnées. »

## 2. Connaissances (première chose qu'on règle)

- **« Lecture approfondie par l'IA »** : texte de 4 lignes avec coût en
  crédits. Bulle : « Pour des documents mal mis en page (scans, PDF
  désordonnés). Plus précis, mais coûte des crédits ; inutile pour un
  catalogue. »
- **« Mise à jour automatique des pages web »**, « ré-indexée » : bulle
  « Corpus.ai relit vos pages chaque semaine (ou chaque jour) et prend en
  compte ce qui a changé sur votre site. »
- **« Ce que le corpus a lu »**, « passages » : bulle « Le texte que
  l'assistant utilise pour répondre, découpé en morceaux. Utile pour
  vérifier qu'un document a bien été lu. »
- **Ajout de pages** : « Tout le site » / « Seulement les adresses qui
  commencent par » : bulle avec un exemple (« monsite.fr/blog/ pour ne
  prendre que le blog »).
- **Enregistrements vocaux**, « Relever les actions des enregistrements » :
  bulle « Après une réunion enregistrée, les « je m'en occupe pour vendredi »
  deviennent des actions avec rappel. »

## 3. Catalogue (critères de recherche)

- **« Critères de recherche du catalogue »**, « champ », « type du champ »,
  « valeurs connues » : le cœur du produit, et le plus abstrait. Bulle sur le
  titre : « Les caractéristiques que vos clients utilisent pour chercher : prix,
  taille, couleur… L'assistant s'en sert pour filtrer et trier, par exemple
  « moins de 800 € » ou « le moins cher ». »
- **« Type du champ »** (nombre, texte, liste…) : bulle par type, avec un
  exemple.
- **« Comment vos clients le disent »** (« deux-points », « point-virgule ») :
  la syntaxe à écrire fait peur. Bulle avec 2 exemples complets, et à terme un
  formulaire ligne par ligne au lieu d'une syntaxe.
- **« Valeurs qui ne sont pas des produits »** : bulle « Options, accessoires
  ou services (livraison, pose, garantie) : l'assistant ne les propose pas à la
  place d'un produit. »
- **Import** : « Retirer du corpus les produits absents du fichier », « Lire
  aussi la page de chaque produit », « Mettre à jour le catalogue
  automatiquement » : une bulle chacun, avec la conséquence concrète.

## 4. Réglages, Comportement

- **Texte de comportement** (« prompt ») : le grand champ de texte intimide.
  Bulle : « Les consignes de votre assistant, écrites comme pour un nouveau
  vendeur : qui il est, ce qu'il doit dire ou éviter. Partez d'un modèle. »
- **« Partir d'un modèle »** : bulle « Remplace le texte actuel par un texte
  prêt à l'emploi, que vous pouvez ensuite adapter. »
- **« Répondre à partir de documents »** (décoché = « Fiche express ») : bulle
  sur la différence.

## 5. Réglages, Général et Capacités

- **« Type de corpus »** vs **« Pour qui est ce corpus ? »** vs **« Ce que la
  page affiche »** : trois réglages proches. Bulles qui disent clairement ce
  que chacun change (les onglets, l'accès des visiteurs, les sections).
- **« Dans vos assistants IA »** (MCP, Claude, Cursor, n8n) : réservé aux
  initiés ; replier dans « Avancé ».
- **Capacités** : les badges « Activée / Désactivée / Dès PME » sont clairs ;
  bulle sur « Outils de l'agent » (nom technique) et « Documents générés ».
- **« Zone de danger »** : vocabulaire de développeur ; « Supprimer ce
  corpus » suffit.

## 6. Connecteurs (clés MCP)

- « MCP », « Bearer », « --scope user », fichiers de configuration : écran pour
  développeurs. Proposition : une phrase d'accueil (« Pour interroger vos
  documents depuis Claude ou ChatGPT ») et les instructions techniques
  repliées par outil.

## 7. Paramètres de l'organisation

- **« Quand le quota mensuel est atteint »** : bulle « Vos crédits du mois
  sont épuisés : soit l'assistant s'arrête jusqu'au mois suivant, soit il
  continue et les crédits en plus sont facturés 2 € les 100. »
- **Jauge de crédits** : bulle « Ce qu'est un crédit » (environ 2 à 3 questions).

## Déjà correct

Onglets Installer et Personnaliser (refaits le 2026-12-23, P6.22), page
Modèles (P6.21), écran Prospects (liste), corbeille.

## Proposition de mise en œuvre

1. Un composant `InfoTip` commun (survol sur ordinateur, toucher sur
   téléphone, clavier, fermeture à l'Échap), aux couleurs du design system.
2. Les écrans dans l'ordre ci-dessus : 1, 2, 3 d'abord (les plus utilisés
   par un nouveau client), puis 4 à 7.
3. Pour chaque réglage : une phrase courte visible, le détail et l'exemple
   dans la bulle, le technique replié dans « Pour votre développeur ».
4. Batterie, roadmap, aide du bot de support à jour à chaque lot.

Sans migration. Le renommage de « corpus » (constat 2) est une décision à
part.
