# Intégrer un chatbot Corpus.ai sur un site tiers

Trois façons d'intégrer un chatbot sur le site d'un client : la bulle
flottante, la barre de recherche posée dans une page, ou l'iframe brute dont
le client gère lui-même l'apparence.

## Option recommandée : bulle flottante prête à l'emploi

Une seule ligne à coller avant `</body>` :

```html
<script
  src="https://VOTRE-DOMAINE-CORPUS/widget.js"
  data-chatbot-id="ID_DU_CHATBOT"
  data-primary-color="#ff5a1f"
></script>
```

Ça affiche une bulle en bas à droite qui s'ouvre sur le chat au clic —
identique au widget flottant utilisé sur le site de Corpus.ai lui-même,
mais distribuable sur n'importe quel site externe.

`data-primary-color` (optionnel) : couleur hex (`#rgb`/`#rrggbb`/`#rrggbbaa`)
appliquée au bouton bulle, au bouton d'envoi et aux bulles de message du
visiteur — pseudo marque blanche pour matcher la charte du site client, sans
build ni déploiement dédié. Propagée en `?color=` sur l'URL de l'iframe,
validée côté `/embed/[chatbotId]` (`app/embed/[chatbotId]/page.tsx`) : toute
valeur qui n'est pas un hex valide est ignorée et retombe sur la couleur de
marque par défaut. Fonctionne aussi sur l'option iframe brute ci-dessous en
ajoutant `?color=#rrggbb` directement à l'URL. Sans attribut ni `?color=`,
`/embed` prend la couleur choisie dans l'onglet Personnaliser
(`chatbots.widget_color`, migration 0073, roadmap V2 P6.22) : l'attribut passe
avant, pour ne rien changer aux sites déjà installés avec lui.

**Comment ça marche** : `public/widget.js` crée une `<iframe>` qui pointe
vers `/embed/[chatbotId]?widget=1` (chrome bulle+toggle intégré, voir
`components/EmbedBubbleWidget.tsx`). Une iframe ne peut pas dessiner sa
propre bulle par-dessus le reste de la page hôte (barrière de sécurité du
navigateur) — à la place, l'iframe prévient la page parente par
`postMessage` quand elle s'ouvre/se ferme, et `widget.js` redimensionne
l'élément iframe en conséquence (petit cercle fermé, grand panneau ouvert,
plein écran sur mobile, et 300 × 170 px ou plus, selon le texte, le temps qu'une bulle d'invitation
s'affiche à côté du bouton fermé : réglable dans l'onglet Personnaliser, activée par
défaut, migration 0064). Le `data-chatbot-id` doit correspondre à un
chatbot existant ; `origin` est déduit automatiquement de l'URL du script,
donc ça fonctionne sans configuration supplémentaire quel que soit le nom
de domaine où l'app Corpus.ai est déployée.

## Relance de panier (roadmap V2 P6.36, en test)

Pour une boutique : quand le visiteur a rempli son panier puis ne fait plus rien, une petite
bulle lui propose de l'aide. Coupée par défaut, activée sur la balise de la bulle :

```html
<script
  src="https://VOTRE-DOMAINE-CORPUS/widget.js"
  data-chatbot-id="ID_DU_CHATBOT"
  data-cart-reminder="on"
  data-cart-delay="4"
></script>
```

Le site annonce son panier (avant ou après le chargement du script, et aussi à chaque page
s'il le souhaite : un panier identique ne relance pas le délai) :

```js
window.corpusCart = window.corpusCart || [];
corpusCart.push(['cart', ['Nom du produit 1', 'Nom du produit 2']]); // liste vide : panier vidé
corpusCart.push(['checkout']); // page de paiement : aucune relance sur cette page
corpusCart.push(['purchase']); // commande passée : panier oublié
```

- `data-cart-delay` : minutes sans activité, de 0,1 à 120 (4 par défaut).
- `data-cart-message` : texte de la bulle, 120 caractères ; `{produit}` y est remplacé par le nom
  du produit, ou par « votre panier » s'il y en a plusieurs.
- `data-cart-return="on"` : panier retenu 7 jours dans le navigateur (`localStorage`), pour
  relancer aussi au retour. Peut demander l'accord du visiteur (traceurs) : à activer par le
  site après son bandeau. Sinon, `sessionStorage`, oublié à la fermeture de l'onglet.
- Une seule relance par panier, jamais chat ouvert, onglet caché, ou page dont l'adresse
  contient `/checkout`, `/commande`, `/commander`, `/paiement` ou `/payment`.
- Rien n'est envoyé à nos serveurs : noms des produits, heure de la dernière activité et relance
  faite restent dans le navigateur. Les questions proposées contiennent le nom des produits ;
  elles ne partent que si le visiteur clique.

Essai : `/demos/boutique` (vrai `widget.js`, délai de 15 secondes).

## Barre de recherche dans la page (roadmap V2 G2)

Remplace le moteur de recherche par mots-clés du site : un champ posé dans la
page (en-tête, page « Recherche », page catalogue), pas une bulle. Le visiteur
écrit sa demande en langage courant, la réponse s'affiche sous le champ avec
les fiches produit en grille, puis il peut affiner (même conversation) ou
repartir de zéro. Le conteneur se place là où la barre doit apparaître, le
script juste après :

```html
<div data-corpus-search></div>
<script
  src="https://VOTRE-DOMAINE-CORPUS/widget.js"
  data-chatbot-id="ID_DU_CHATBOT"
  data-mode="search"
  data-primary-color="#ff5a1f"
  data-placeholder="Rechercher un séjour"
></script>
```

- `data-mode="search"` : le même `widget.js` que la bulle, qui ne crée alors
  pas de bulle mais une iframe pleine largeur vers
  `/embed/[chatbotId]?mode=search`, insérée **dans** le conteneur (le site
  garde ses classes CSS sur le `div` pour régler largeur et marges).
- `data-primary-color` (facultatif) : bouton Rechercher et bordure des
  exemples de recherche, même validation que pour la bulle.
- `data-placeholder` (facultatif) : texte indicatif du champ, une ligne de
  80 caractères au plus, « Rechercher un produit ou poser une question » par
  défaut (`lib/chat/embedSearch.ts`).
- Plusieurs barres sur une page : une balise `script` par conteneur, chaque
  script prend le premier conteneur libre. La bulle et la barre peuvent
  cohabiter (deux balises `script`, une sans `data-mode`).

**Comment ça marche** : la page `/embed/[chatbotId]?mode=search`
(`components/EmbedSearchWidget.tsx`) mesure sa propre hauteur
(`ResizeObserver`) et l'envoie à la page parente par `postMessage`
(`{ source: 'corpus-search', height }`) ; `widget.js` règle la hauteur de
l'iframe en conséquence (bornée entre 48 et 20 000 px), d'où une barre sans
ascenseur interne qui pousse le contenu de la page comme un bloc HTML normal.
Les questions passent par `/api/public-chat`, avec le même identifiant de
visiteur que la bulle : sites autorisés, limites par visiteur et par IP,
quota, liste noire et palier des cartes produit s'appliquent sans
différence. Les questions suggérées du corpus s'affichent comme exemples sous
le champ vide ; les mentions « Vous échangez avec un assistant IA » et
« Propulsé par Corpus.ai » (selon le palier) sont celles du widget. Pas de
reprise de la conversation précédente au rechargement (une recherche repart
vide), pas de fichier ni de dictée dans ce mode.

## Option alternative : iframe brute, wrapper géré par le client

Pour un client qui veut son propre positionnement/style (pas de bulle,
panneau toujours visible dans une sidebar, etc.) :

```html
<iframe
  src="https://VOTRE-DOMAINE-CORPUS/embed/ID_DU_CHATBOT"
  allow="microphone"
  style="width: 400px; height: 600px; border: 0;"
></iframe>
```

`allow="microphone"` sert à la dictée vocale des visiteurs (roadmap V2
P6.10, option par assistant) : sans lui, le navigateur refuse le micro à
l'iframe. `public/widget.js` le pose de lui-même.

Cette page (`/embed/[chatbotId]` sans `?widget=1`) n'a aucun chrome — elle
remplit exactement le cadre de l'iframe telle que dimensionnée par le
client. À lui de gérer positionnement, ouverture/fermeture, responsive.

## Widget flottant interne (landing + app Corpus.ai)

Distinct de ce qui précède : une bulle de chat en bas à droite, visible sur
toutes les pages de l'app Corpus.ai elle-même (landing publique et
intérieur de l'app), pas destinée à un site tiers. Activée en configurant
`NEXT_PUBLIC_SUPPORT_CHATBOT_ID` dans `.env` avec l'ID d'un chatbot
existant — vide par défaut, le widget ne s'affiche pas tant que la
variable n'est pas renseignée (`components/FloatingChatWidget.tsx`).

**Setup** :
1. Créez un chatbot dédié (ex. "Support Corpus.ai") avec vos propres docs
   (FAQ produit, ce README...) comme documents.
2. Récupérez son ID (visible dans l'URL de sa page : `/dashboard/chatbots/{id}`).
3. Ajoutez `NEXT_PUBLIC_SUPPORT_CHATBOT_ID={id}` dans `.env`.
4. Redémarrez `npm run dev`.

## Endpoint public

`POST /api/public-chat` (`app/api/public-chat/route.ts`) : même pipeline
RAG que le chat authentifié (`/api/chat`), mais **sans vérification de
session**. Utilisé par le widget flottant interne, `/embed/[chatbotId]`,
`/embed/[chatbotId]?widget=1` et `/embed/[chatbotId]?mode=search`.

## Webhook « nouveau lead » (plans PME et Métier)

Réglable dans `/dashboard/chatbots/[id]`, groupe Réglages > sous-onglet
« Prospects et intégrations » > section « Envoi vers vos outils ». À chaque lead
qualifié (`lead.qualified`) ou demande de rappel d'un visiteur
(`contact.requested`), le chatbot envoie un `POST` JSON à l'adresse
configurée (https obligatoire). Un bouton « Envoyer un test » émet un
évènement `test.ping`. Les conversations de test du dashboard n'envoient
rien. Pas de nouvelle tentative en cas d'échec (délai de 5 s, journalisé).

```json
{
  "id": "7b0f6c1e-…",
  "event": "lead.qualified",
  "occurred_at": "2026-11-12T10:15:00.000Z",
  "data": {
    "chatbot": { "id": "5434af79-…", "name": "Mon assistant" },
    "conversation_id": "…",
    "score": "chaud",
    "summary": "Projet de rénovation, budget 20 k€, sous 2 mois.",
    "contact": "Marie, marie@exemple.fr"
  }
}
```

`contact.requested` porte les mêmes champs sauf `score`. `lead.transferred` part quand un
membre clique « Envoyer au CRM » dans la fiche d'un prospect : `lead_id` (à utiliser pour ne
pas créer de doublon au renvoi), `score` s'il existe, `summary`, `contact`, puis `name`,
`company`, `email`, `phone`, `note` et `status` (`nouveau`, `contacte`, `client`,
`sans_suite`). En-têtes :
`X-Corpus-Event`, `X-Corpus-Delivery` (id unique de l'envoi),
`X-Corpus-Timestamp` (secondes Unix) et `X-Corpus-Signature`.

**Vérifier la signature** : `X-Corpus-Signature` vaut `sha256=` suivi du
HMAC-SHA256 hexadécimal de la chaîne `timestamp + "." + corps brut`, calculé
avec le secret affiché dans le dashboard. À faire sur le corps brut, avant
tout `JSON.parse`, et à comparer en temps constant ; rejeter un timestamp
trop ancien (5 minutes par exemple) pour éviter le rejeu.

```js
import { createHmac, timingSafeEqual } from 'crypto';

function isValid(secret, timestamp, rawBody, header) {
  const expected = 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return header.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}
```

## Sécurité et limites connues

- **Allowlist de domaines ✅ fait** (`docs/roadmap.md` item 31) : chaque
  chatbot a une colonne `allowed_origins` (liste, vide par défaut = pas de
  restriction) réglable dans l'onglet Installer, étape 2
  (`components/InstallGuide.tsx` : l'adresse tapée est ramenée à son origine
  et la version avec ou sans `www` ajoutée, `lib/chat/installGuide.ts`). Appliquée en deux couches : header CSP
  `frame-ancestors` posé par `proxy.ts` (ex-`middleware.ts`) sur `/embed/[chatbotId]`
  (bloque le chargement de l'iframe elle-même, couvre aussi bien la bulle
  et la barre de recherche de `widget.js` que l'iframe brute puisque toutes
  passent par cette même route, quel que soit le paramètre `?widget=1` ou
  `?mode=search`), et vérification `Origin`/`Referer` côté `/api/public-chat` pour
  les appels directs. Voir `lib/chat/embedAccess.ts`.
- **Toggle "chatbot public/privé" ✅ fait** (même item) : colonne
  `is_public` (défaut `true`, rétrocompatible). Désactivé, `/api/public-chat`
  et `/embed/[chatbotId]` (donc aussi `widget.js`, qui charge cette même
  route) renvoient `404` uniformément, quel que soit le site appelant.
- **`postMessage` en `'*'`** : `widget.js` et `EmbedBubbleWidget` échangent
  leur message d'état ouvert/fermé sans restreindre l'origine, puisque le
  script est censé fonctionner sur n'importe quel domaine client : le
  payload ne contient qu'un booléen, pas de donnée sensible. Même chose pour
  la barre de recherche (`EmbedSearchWidget`), qui n'envoie qu'une hauteur
  en pixels ; `widget.js` vérifie que le message vient de sa propre iframe.
- **Historique de conversation** : géré par `visitorId` (UUID en
  localStorage du navigateur du visiteur, scopé à l'origine de l'iframe —
  donc à Corpus.ai, pas au site du client). Voir `docs/roadmap.md` item 9.
  Suppression possible à la demande (RGPD) — voir item 20-B.

## Idées pour la suite (non fait)

- Personnalisation visuelle plus poussée (position, police). Aujourd'hui,
  l'onglet Personnaliser règle le nom affiché, le logo, la couleur, le message
  d'accueil, les questions proposées et la bulle d'invitation, avec un aperçu
  en direct (`components/WidgetPreview.tsx`).
- Rôles/permissions différents par domaine autorisé (aujourd'hui
  `allowed_origins` est une liste plate, tout domaine listé a le même accès).
