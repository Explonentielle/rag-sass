# Le widget Corpus.ai sur votre site

## Comment installer le chat Corpus.ai sur mon site ?

Le chat Corpus.ai s'installe sur votre site avec le widget d'un corpus public (type Catalogue produits ou Site et FAQ). L'onglet Installer du corpus vous guide en trois étapes :
1. **Où l'afficher ?** Choisissez « Une bulle en bas de vos pages » (recommandé) ou « Une barre de recherche dans une page ».
2. **Sur quel site ?** Tapez l'adresse de votre site, par exemple monsite.fr, puis « Enregistrer ». La version avec « www » est ajoutée d'elle-même.
3. **Ajoutez-le à votre site** : copiez le code avec le bouton « Copier » et collez-le une seule fois dans votre site, juste avant la balise de fin de page `</body>`. Des pas à pas pour WordPress, Wix et Shopify sont juste en dessous. Si quelqu'un s'occupe de votre site pour vous, le bouton « Copier le message pour votre webmaster » prépare un message tout prêt, code compris.

Cliquez enfin sur « Mettre en ligne », en haut de l'onglet Installer. Vous pouvez installer le code avant : tant que l'assistant est hors ligne, il ne s'affiche nulle part.

Avant d'installer, réglez son apparence dans l'onglet Personnaliser : nom, logo, couleur, message d'accueil, avec un aperçu qui change pendant que vous réglez.

Une bulle apparaît alors en bas à droite de votre site. Au clic, elle s'ouvre sur le chat. Les visiteurs n'ont besoin ni de compte ni de connexion.

Le code contient l'identifiant de votre corpus. Cet identifiant figure aussi dans l'adresse de la page du corpus, après « /dashboard/chatbots/ ».

## À quoi ressemble le code d'intégration du widget Corpus.ai ?

Le code de la bulle flottante Corpus.ai tient en une balise, à coller avant `</body>` :

```html
<script
  src="https://ADRESSE-DE-CORPUS-AI/widget.js"
  data-chatbot-id="IDENTIFIANT-DE-VOTRE-CORPUS"
></script>
```

Les deux valeurs en majuscules sont à remplacer. Le plus simple est de copier le code déjà complété dans l'onglet Installer du corpus : l'adresse de Corpus.ai et l'identifiant de votre corpus y sont déjà renseignés.

La couleur du widget se choisit dans l'onglet Personnaliser, sans toucher au code. L'attribut `data-primary-color="#2563eb"`, si vous l'ajoutez au code, passe avant cette couleur : les sites déjà installés avec lui gardent leur couleur.

## Peut-on intégrer le chat Corpus.ai dans une page plutôt qu'en bulle ?

Oui. En plus de la bulle flottante, Corpus.ai propose un cadre intégré (iframe) pour placer le chat où vous voulez dans une page : un panneau toujours visible dans une colonne, une page « Contact » ou une page « Aide ».

Le code du cadre intégré est disponible dans Aide, puis Documentation, rubrique « Intégrer le widget ». Sa forme est la suivante :

```html
<iframe
  src="https://ADRESSE-DE-CORPUS-AI/embed/IDENTIFIANT-DE-VOTRE-CORPUS"
  width="380"
  height="560"
  allow="microphone"
  style="border:none;"
></iframe>
```

L'attribut `allow="microphone"` sert à la dictée vocale des visiteurs : un bouton micro apparaît dans le widget si vous activez « Dictée vocale des visiteurs » dans l'onglet Réglages du corpus, puis Capacités. Le texte s'écrit au fil de la parole, et le visiteur le relit avant d'envoyer. La dictée est décomptée sur vos crédits, environ 0,75 crédit par minute, 60 secondes au plus par dictée et 20 dictées par visiteur et par jour. L'enregistrement n'est pas conservé.

Avec le cadre intégré, le chat remplit exactement la zone prévue. La taille, la position et l'affichage sur mobile sont à gérer dans votre site. La couleur choisie dans l'onglet Personnaliser s'y applique aussi.

## Peut-on mettre une barre de recherche Corpus.ai dans mon site ?

Oui. En plus de la bulle flottante, Corpus.ai propose une barre de recherche à poser dans une page de votre site, à la place de votre moteur de recherche habituel : dans l'en-tête, sur une page « Recherche » ou en haut de votre catalogue. Ce n'est pas une bulle de chat : c'est un champ de recherche qui prend toute la largeur de l'emplacement choisi.

Le visiteur y écrit sa demande en langage courant, par exemple « un circuit en Asie à moins de 2 000 € en février » ou « isolant biosourcé en stock ». La réponse s'affiche juste sous le champ, avec les fiches produit en cartes (image, nom, prix, disponibilité et lien vers la fiche) à partir du palier PME. Il peut ensuite affiner sa recherche, par exemple « moins cher » ou « plutôt en mars », sans tout retaper, ou repartir de zéro avec le bouton « Nouvelle recherche ». Les questions proposées du corpus s'affichent comme exemples sous le champ vide.

Le code de la barre de recherche se trouve dans l'onglet Installer du corpus : à l'étape 1, choisissez « Une barre de recherche dans une page », et l'étape 3 montre son code, prêt à copier, avec des pas à pas pour WordPress, Wix et Shopify. Il figure aussi dans Aide, puis Documentation, rubrique « Intégrer le widget ». Sa forme est la suivante :

```html
<div data-corpus-search></div>
<script
  src="https://ADRESSE-DE-CORPUS-AI/widget.js"
  data-chatbot-id="IDENTIFIANT-DE-VOTRE-CORPUS"
  data-mode="search"
></script>
```

Collez ce code à l'endroit exact de la page où la barre doit apparaître. La couleur de l'onglet Personnaliser s'applique au bouton Rechercher. Un attribut facultatif s'ajoute avant `></script>` : `data-placeholder="Rechercher un séjour"` remplace le texte affiché dans le champ vide, par défaut « Rechercher un produit ou poser une question ».

La barre de recherche suit les mêmes règles que la bulle : l'assistant doit être en ligne, les mêmes sites (étape 2 de l'onglet Installer) s'appliquent, ainsi que la même limite de questions par visiteur et les mêmes crédits. Elle affiche les mentions « Vous échangez avec un assistant IA » et, selon le palier, « Propulsé par Corpus.ai ». La bulle et la barre peuvent être installées sur la même page. La barre ne permet ni d'envoyer un fichier ni de dicter sa question, et une recherche repart vide quand le visiteur recharge la page.

## Sur quels sites peut-on installer le widget Corpus.ai ?

Le widget Corpus.ai s'installe sur tout site qui permet d'ajouter un morceau de code HTML (une balise `script`) dans ses pages, qu'il s'agisse d'un site vitrine, d'une boutique en ligne ou d'un site développé sur mesure. L'onglet Installer donne des pas à pas pour WordPress, Wix et Shopify. Pour un autre outil de création de site, vérifiez dans son aide qu'il autorise l'ajout de code personnalisé. Si vous ne savez pas où coller le code, le bouton « Copier le message pour votre webmaster » prépare un message à envoyer à la personne qui gère votre site.

Le même corpus peut être affiché sur plusieurs sites. Par exemple, une agence de voyage peut l'installer sur son site principal et sur le mini-site d'une offre saisonnière.

Pour réserver le widget à vos propres sites, indiquez leur adresse à l'étape 2 de l'onglet Installer du corpus.

## Comment réserver le widget Corpus.ai à mon site ?

Dans Corpus.ai, l'étape 2 de l'onglet Installer, « Sur quel site ? », reçoit l'adresse de votre site. Tapez-la simplement, par exemple mon-entreprise.fr, puis cliquez sur « Enregistrer » : la version avec « www » est ajoutée d'elle-même. « + Ajouter un autre site » en ajoute un deuxième.

Quand au moins un site est indiqué, le widget ne s'affiche que sur ces sites : ailleurs, le navigateur le bloque et Corpus.ai refuse les questions. Quand aucun site n'est indiqué, n'importe quel site peut afficher le widget : c'est le réglage par défaut.

Un sous-domaine autre que « www » (par exemple boutique.mon-entreprise.fr) s'ajoute comme un site à part. Si le widget n'apparaît plus après ce réglage, vérifiez d'abord que l'adresse de votre site figure bien dans la liste.

## Comment désactiver temporairement le widget Corpus.ai ?

Dans Corpus.ai, en haut de l'onglet Installer du corpus, cliquez sur « Mettre hors ligne ». Le widget cesse immédiatement de répondre, sur tous les sites, sans que vous ayez à retirer le code de votre site.

Cliquez sur « Mettre en ligne » pour le remettre en service. Les documents, le comportement et les réglages du corpus ne sont pas modifiés.

Exemple : un cabinet qui change ses tarifs peut couper le widget le temps de mettre à jour ses documents, puis le réactiver.

## Comment personnaliser l'apparence du widget Corpus.ai ?

Dans Corpus.ai, l'apparence du widget se règle dans l'onglet Personnaliser du corpus. Un aperçu du widget s'affiche à côté et change pendant que vous réglez, avant même d'enregistrer ; il répond vraiment, comme l'onglet Tester. On y règle :
- **le nom** affiché de l'assistant, 40 caractères au plus ;
- **le logo**, en PNG, JPEG ou WebP, 512 Ko au plus, affiché en rond ;
- **le message d'accueil**, 400 caractères au plus ;
- **les questions proposées** au visiteur à l'ouverture, 4 au plus, de 100 caractères chacune ;
- **la couleur** de votre marque, avec un sélecteur ou son code (par exemple #0f766e) : elle s'applique au bouton du widget, aux messages du visiteur et au bouton d'envoi. « Revenir à la couleur par défaut » l'efface.

Pour ne pas tout refaire dans chaque corpus, réglez une seule fois votre logo, le nom de l'assistant et votre couleur dans Paramètres, section « Votre marque » (propriétaires et administrateurs). Chaque corpus reprend ceux qu'il n'a pas. Par exemple, avec trois corpus et un seul logo, vous l'ajoutez une fois ; si un corpus a son propre logo, il le garde.

Dans l'onglet Personnaliser, la section « Invitation à écrire » affiche, avec la bulle flottante, une petite bulle de texte à côté du bouton du widget, par défaut « Une question ? Je vous réponds tout de suite. ». Elle est activée par défaut, son texte se modifie (120 caractères au plus) et elle peut être désactivée. Elle apparaît un peu plus d'une seconde après le bouton, et ne revient pas chez un visiteur qui a déjà ouvert le chat, ni pendant 7 jours après qu'il l'a fermée.

La section « Pendant la réponse » règle ce que voit le visiteur le temps que la réponse arrive : messages d'attente ou étapes.

La bulle se place en bas à droite de l'écran ; sa position n'est pas réglable.

## Peut-on retirer la mention « Propulsé par Corpus.ai » du widget ?

Oui, selon le palier. Dans Corpus.ai, la mention « Propulsé par Corpus.ai » s'affiche en pied du widget aux paliers Gratuit et Solo. Elle disparaît à partir du palier Pro : Pro, PME et Métier.

La mention « Vous échangez avec un assistant IA », elle, reste toujours affichée, quel que soit le palier. Elle répond à l'obligation d'informer les utilisateurs qu'ils échangent avec une intelligence artificielle, et elle n'est pas désactivable.

Avec votre nom, votre logo, votre couleur et sans la mention Corpus.ai, le widget prend l'apparence de votre marque.

## Que voit un visiteur dans le widget Corpus.ai ?

Dans le widget Corpus.ai, le visiteur voit le nom, le logo et le message d'accueil de l'assistant, puis les questions proposées s'il y en a. Il écrit sa question et la réponse s'affiche au fur et à mesure.

Sous chaque réponse, le visiteur trouve :
- la liste des documents utilisés, sous « Sources » ;
- un bouton pour écouter la réponse à voix haute ;
- deux boutons pour indiquer si la réponse était utile ou non.

Le pied du widget indique « Vous échangez avec un assistant IA ». Le visiteur n'a besoin d'aucun compte. Un visiteur qui revient avec le même navigateur retrouve sa conversation.

Un corpus qui répond à partir de documents répond dans la langue de la question, par exemple en anglais pour un touriste qui écrit en anglais. Les boutons et les mentions du widget restent en français.

## Le widget Corpus.ai peut-il montrer les produits avec leur photo ?

Oui, à partir du palier PME. Quand une réponse cite des produits de votre catalogue, le widget les affiche sous la réponse en cartes : image, nom, prix, disponibilité et bouton « Voir la fiche » vers la page du produit sur votre site. Il faut pour cela des colonnes de lien (« Lien », « url ») et d'image (« Image », « Photo ») dans le catalogue importé. Les cartes sont activées par défaut ; l'interrupteur « Afficher les fiches produit sous les réponses », dans l'onglet Réglages du corpus, puis Capacités, carte « Fiches produit », permet de les couper.

Les assistants à essayer sur la page d'accueil de Corpus.ai (voyages, matériaux, mode, vélos, jardin, plein air) les montrent en situation.

## Le widget Corpus.ai peut-il relancer un panier oublié ?

Oui, pour une boutique en ligne. Cette fonction est nouvelle, en test, et coupée par défaut. Quand un visiteur a rempli son panier puis ne fait plus rien pendant 4 minutes, une petite bulle lui propose de l'aide. Elle vient une seule fois par panier, et jamais sur la page de paiement.

Pour l'activer, ouvrez l'onglet Installer du corpus, choisissez la bulle, puis « Boutique en ligne : relancer un panier oublié ». Vous y trouverez le code à copier. Votre site doit aussi signaler les changements du panier et la commande passée : demandez-le à la personne qui s'occupe de votre site. Le délai et le texte se règlent dans ce code.

Le widget Corpus.ai n'envoie pas d'email de relance.

## Les visiteurs peuvent-ils envoyer des fichiers dans le widget Corpus.ai ?

Oui, si vous l'activez. Dans Corpus.ai, onglet Réglages du corpus, puis Capacités, carte « Fichiers des visiteurs », cochez « Autoriser les visiteurs à envoyer des fichiers dans le chat ». Un bouton d'envoi apparaît alors dans le widget.

Formats acceptés : PDF, PNG, JPG, JPEG, WebP, DOCX, XLSX, CSV, TXT. Chaque fichier fait 4 Mo au plus, et une conversation en compte 5 au plus. Les fichiers sont enregistrés avec la conversation et téléchargeables depuis la liste des conversations. Ils sont joints à l'email de notification quand le visiteur demande à être recontacté.

Par défaut, le corpus ne lit pas ces fichiers. À partir du palier PME, l'option « Le widget lit les fichiers envoyés par les visiteurs », carte « Lecture des fichiers reçus » de l'onglet Capacités, lui permet de répondre à partir du fichier : par exemple, un client joint un devis concurrent ou la photo d'une étiquette et pose sa question.

Le corpus ne lit un fichier que pour une demande liée à votre activité. Si le fichier ou la question n'a pas de rapport avec votre offre (capture d'écran d'un autre site, document personnel, demande de description ou de traduction pour un autre usage), il répond qu'il ne peut aider que sur votre offre, sans décrire le fichier. Cela évite que votre widget serve d'outil gratuit et consomme vos crédits. Le fichier reste enregistré avec la conversation. Si votre activité n'a pas besoin de lire les fichiers, laissez cette option désactivée : les visiteurs peuvent toujours en envoyer, et vous les recevez.

## Le widget Corpus.ai fonctionne-t-il sur mobile ?

Oui. Le widget Corpus.ai s'adapte au téléphone : sur un petit écran, le chat ouvert occupe tout l'écran, puis revient à une simple bulle une fois fermé. Sur ordinateur, il s'ouvre en panneau en bas à droite de la page.

Avec le cadre intégré (iframe) au lieu de la bulle, l'affichage sur mobile dépend de la façon dont votre site dimensionne le cadre.

Pour vérifier le rendu, ouvrez votre site sur votre téléphone après avoir collé le code, et posez une question de test.

## Pourquoi le widget Corpus.ai n'apparaît-il pas sur mon site ?

Si le widget Corpus.ai n'apparaît pas ou ne répond pas, vérifiez dans l'ordre :
1. **Le corpus est public** : onglet Réglages du corpus, sous-onglet Général.
2. **L'assistant est en ligne** : en haut de l'onglet Installer, l'encadré indique « Votre assistant est en ligne » ; sinon, cliquez sur « Mettre en ligne ».
3. **Votre site est autorisé** : si des sites sont indiqués à l'étape 2 de l'onglet Installer, l'adresse de votre site doit y figurer.
4. **Le code est complet** : collé avant `</body>`, avec le bon identifiant de corpus.
5. **Le quota n'est pas atteint** : avec le réglage « Bloquer au quota », le widget disparaît de votre site quand le quota du mois est épuisé ; regardez la jauge de crédits dans les Paramètres.

Après une modification de votre site, videz le cache de votre navigateur ou testez dans une fenêtre de navigation privée.

## Combien de questions un visiteur peut-il poser dans le widget Corpus.ai ?

Dans Corpus.ai, chaque visiteur du widget public peut poser au plus 40 questions par jour, quel que soit le palier. Cette limite protège votre quota contre les abus.

Au palier Gratuit, le widget de l'organisation est en plus limité à 5 crédits par jour, soit environ 12 questions, tous visiteurs confondus.

Chaque question d'un visiteur consomme des crédits sur le quota mensuel de votre organisation, comme une question posée depuis l'application. Au-delà du quota, le comportement dépend de votre réglage dans les Paramètres : arrêt des réponses jusqu'au mois suivant (le widget n'est alors plus affiché sur votre site, sans message de quota pour vos visiteurs), ou débit automatique des crédits supplémentaires à 3 € par tranche de 100.
