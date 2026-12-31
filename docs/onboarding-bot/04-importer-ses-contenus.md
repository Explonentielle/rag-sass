# Importer ses contenus dans Corpus.ai

## Quels contenus peut-on ajouter à un corpus Corpus.ai ?

Dans Corpus.ai, les contenus s'ajoutent depuis l'onglet Connaissances de chaque corpus. Cinq sources sont possibles :
- **des fichiers** : PDF, Word, tableurs, textes ou images ;
- **des pages web** : une page précise ou plusieurs pages d'un site ;
- **un catalogue produits** : un fichier avec un produit par ligne, ou le flux produits de votre boutique, à partir du palier Pro ;
- **des connecteurs** (bientôt disponibles) : fichiers de Google Drive, OneDrive, Dropbox ou pages Notion, à partir du palier Solo ;
- **des enregistrements** : réunions et notes vocales, transcrits, pour les corpus privés, à partir du palier PME.

Tout ce que vous ajoutez sert de base aux réponses du corpus, qui citent leur source. Par exemple, une agence de voyage peut combiner son catalogue de séjours, ses conditions générales en PDF et la page « Infos pratiques » de son site dans un même corpus.

## Quels formats de fichiers Corpus.ai accepte-t-il ?

Corpus.ai accepte les formats de fichiers suivants dans la section Documents :
- PDF, y compris les PDF scannés ;
- Word au format .docx ;
- Excel (.xlsx, .xls) et CSV ;
- texte (.txt) et Markdown (.md) ;
- images PNG, JPG et WebP.

Pour un catalogue produits, l'import dédié accepte les fichiers CSV, TSV, JSON, JSON Lines et Excel, les flux produits XML au format Google Merchant (fichiers .xml, .rss ou .atom), et l'adresse d'une boutique Shopify ou WooCommerce.

Les enregistrements vocaux se font directement depuis le navigateur, dans la section Enregistrements, pour les corpus privés et à partir du palier PME.

Les anciens fichiers Word au format .doc ne sont pas acceptés : enregistrez-les en .docx avant de les ajouter. Les PDF protégés par mot de passe ne sont pas lus.

Vous pouvez sélectionner plusieurs fichiers d'un coup : Corpus.ai les traite en parallèle.

## Corpus.ai lit-il les PDF scannés et les images ?

Oui. Corpus.ai lit les PDF scannés et les images (PNG, JPG, WebP) grâce à une reconnaissance de texte automatique. Quand un PDF ne contient pas de texte exploitable, Corpus.ai passe automatiquement par cette lecture d'image.

Exemples : la photo d'une grille tarifaire affichée en magasin, un bon de commande scanné, une ancienne plaquette commerciale numérisée.

La qualité du résultat dépend de la netteté de l'image. Si aucun texte lisible n'est trouvé, le document passe au statut « Illisible » avec un message d'explication. Dans ce cas, essayez avec un scan plus net ou une version du document qui contient du texte.

## Comment ajouter les pages de mon site web à Corpus.ai ?

Dans Corpus.ai, la section Pages web de l'onglet Connaissances accepte l'adresse d'une page, par exemple la page des tarifs ou des conditions de livraison. Collez l'adresse, puis cliquez « Importer cette page » : Corpus.ai lit aussitôt le contenu principal de la page et l'ajoute au corpus, sans autre validation.

Pour ajouter plusieurs pages d'un coup, cochez « Tout le site », puis cliquez « Chercher les pages » : rien n'est importé avant votre choix. Corpus.ai recherche les pages du site, jusqu'à 500 pages, surtout dans le plan du site (sitemap), en respectant les règles d'accès que le site publie pour les robots. Pour ne prendre qu'une partie du site, indiquez un chemin dans « Seulement les adresses qui commencent par », par exemple /produits. Vous voyez la liste des pages trouvées, décochez celles à ne pas ajouter, puis validez. Chaque page devient un document séparé. Gardez la page ouverte jusqu'à la fin de l'ajout, sauf si Corpus.ai affiche que l'import continue sans vous. Le bouton « Arrêter l'ajout » l'interrompt à tout moment : les pages déjà ajoutées restent dans le corpus, et vous pouvez les supprimer depuis la liste des documents. Si la page est rechargée ou fermée pendant l'ajout, celui-ci s'arrête : en revenant sur l'onglet Connaissances, un encadré propose « Reprendre l'ajout » des pages restantes, ou « Abandonner ».

Corpus.ai lit les pages publiques, telles que le serveur du site les envoie. Une page réservée à des utilisateurs connectés, ou dont le texte n'apparaît qu'après exécution de scripts dans le navigateur, peut ne pas être lue correctement.

## Les pages web ajoutées à Corpus.ai sont-elles mises à jour automatiquement ?

Oui, si vous l'activez. Dans Corpus.ai, le réglage « Mise à jour automatique des pages web », dans la section Pages web de l'onglet Connaissances, propose trois choix : Désactivée, Tous les jours, Toutes les semaines.

Avec la mise à jour automatique, Corpus.ai relit régulièrement les pages ajoutées par adresse. Une page n'est relue en profondeur que si son contenu a changé. Si le site est indisponible au moment de la relecture, l'ancien contenu est conservé.

Le bouton « Actualiser », sur chaque page de la liste, force une relecture immédiate, par exemple juste après avoir changé vos horaires d'ouverture.

Les fichiers envoyés depuis votre ordinateur ne sont pas concernés : pour mettre à jour un fichier, supprimez l'ancien et ajoutez la nouvelle version.

## Comment importer un catalogue produits dans Corpus.ai ?

Dans Corpus.ai, un catalogue s'importe depuis la section Catalogue de l'onglet Connaissances, avec le bouton « Importer un catalogue produits ». Le fichier doit contenir un produit par ligne, au format CSV, TSV, JSON, JSON Lines ou Excel. Le catalogue est disponible à partir du palier Pro.

Corpus.ai lit aussi le flux produits XML au format Google Merchant (RSS ou Atom), que proposent les modules de flux de WooCommerce, PrestaShop ou Shopify. Envoyez le fichier du flux (.xml, .rss ou .atom), ou collez son adresse, par exemple https://boutique.fr/products.xml, dans le champ prévu sous le bouton, puis cliquez sur « Importer depuis l’adresse ». Un catalogue importé par son adresse peut ensuite être relu automatiquement chaque jour, si vous activez la mise à jour automatique du catalogue (voir plus bas).

## Comment importer le catalogue de ma boutique Shopify ou WooCommerce dans Corpus.ai ?

Collez simplement l'adresse de votre boutique, par exemple https://maboutique.fr, dans le champ sous le bouton « Importer un catalogue produits », puis cliquez sur « Importer depuis l’adresse ». Il n'y a ni application à installer, ni clé à fournir : Corpus.ai lit le catalogue public de la boutique (celui que Shopify publie pour toute boutique, et l'API publique des produits de WooCommerce).

Corpus.ai affiche « Boutique Shopify détectée » ou « Boutique WooCommerce détectée », lit tout le catalogue page par page, puis propose les critères de recherche à confirmer, comme pour un fichier. Chaque produit devient une fiche : nom, lien vers la fiche de la boutique, photos, description, marque, catégorie, prix (le plus bas des variantes, et le prix barré en cas de promotion), disponibilité, et les options des variantes (couleur, taille...) en critères. Les variantes d'un produit restent dans sa fiche, elles ne deviennent pas des produits à part.

La lecture se fait en arrière-plan, au plus 2 requêtes par seconde pour ne pas surcharger votre boutique, en respectant son fichier robots.txt. La mise à jour automatique quotidienne fonctionne aussi avec une boutique (voir plus bas).

Si Corpus.ai ne peut pas lire la boutique, il en donne la raison :
- boutique WooCommerce dont l'API publique des produits (Store API) est désactivée ou bloquée par une extension de sécurité : importez plutôt le flux produits XML de la boutique ou un export CSV (Produits, puis Exporter) ;
- boutique Shopify protégée par un mot de passe : importez un export CSV des produits (Produits, puis Exporter) ;
- boutique PrestaShop : son webservice demande une clé, que Corpus.ai n'utilise pas ; importez le flux produits XML (module Google Merchant Center) ou un export CSV du catalogue.

Les prix d'une boutique Shopify sont importés sans devise : Shopify ne l'indique pas dans son catalogue public.

Corpus.ai repère les colonnes utiles d'après leur nom : nom, titre ou désignation du produit, lien ou adresse, image ou photo (une ou plusieurs adresses d'images), référence ou code article, description. Les autres colonnes (prix, dimensions, destination, stock...) deviennent les caractéristiques de chaque fiche.

Avant le premier import, Corpus.ai propose les critères de recherche détectés dans les colonnes du fichier. Corrigez-les si besoin, puis lancez l'import. Le traitement se fait en arrière-plan, avec l'avancement affiché à l'écran et la possibilité d'annuler.

Chaque produit devient une fiche, qui compte pour un document dans le plafond de votre palier.

## Que se passe-t-il quand je réimporte mon catalogue dans Corpus.ai ?

Dans Corpus.ai, un catalogue qui change ne se refait pas de zéro. Réimportez simplement votre fichier à jour :
- les nouveaux produits sont ajoutés ;
- les produits modifiés sont mis à jour à leur place ;
- les produits inchangés ne sont pas retraités.

Chaque produit est retrouvé par sa référence dans le fichier, à défaut par son lien, à défaut par son nom : gardez donc une colonne de référence stable. Si votre fichier représente le catalogue complet, cochez « Retirer les produits absents du fichier » : les produits qui n'y figurent plus sont retirés.

Si le nouveau fichier contient des colonnes qui n'existaient pas, Corpus.ai les signale et propose de les ajouter aux critères de recherche.

Exemple : un négoce qui change ses prix chaque trimestre exporte son fichier depuis son logiciel de gestion et le réimporte dans Corpus.ai. Seules les fiches dont le prix a changé sont mises à jour.

## Mon catalogue peut-il se mettre à jour tout seul dans Corpus.ai ?

Oui, s'il est importé par l'adresse de son flux produits ou de sa boutique Shopify ou WooCommerce. Dans Corpus.ai, après un import par adresse, la section Catalogue de l'onglet Connaissances affiche le réglage « Mettre à jour le catalogue automatiquement » : Désactivée (par défaut) ou Tous les jours. Il est disponible partout où le catalogue l'est, à partir du palier Pro.

Chaque jour, tôt le matin, Corpus.ai relit le flux à son adresse (ou tout le catalogue de la boutique) et réimporte le catalogue de la même façon qu'un réimport à la main : produits nouveaux ajoutés, produits modifiés mis à jour, produits inchangés non retraités. Les options de votre dernier import par adresse sont reprises : retrait des produits absents du flux, lecture des pages produits. Les critères de recherche ne changent pas : une colonne nouvelle dans le flux est seulement signalée, à vous de l'ajouter aux critères.

Sous le réglage, Corpus.ai affiche la dernière mise à jour automatique : sa date et son résultat (produits ajoutés, modifiés, retirés), ou l'échec et sa raison. Si la lecture du flux échoue 3 jours de suite (adresse qui ne répond plus, format changé...), la mise à jour se met en pause, les propriétaires et administrateurs de l'organisation reçoivent un email, et le réglage affiche « En pause après 3 échecs consécutifs ». Corrigez l'adresse ou le flux, puis cliquez sur « Relancer ». Le catalogue garde entre-temps les produits de la dernière mise à jour réussie.

Un fichier envoyé depuis votre ordinateur n'est lu qu'une fois : seule une adresse peut être relue automatiquement. Si vous envoyez un fichier après avoir importé le flux, la mise à jour automatique s'arrête jusqu'au prochain import par l'adresse.

## Corpus.ai peut-il lire les pages produits de mon site pendant l'import ?

Oui, si votre catalogue contient le lien de chaque produit vers sa page sur votre site. À l'import d'un catalogue, dans la section Catalogue de l'onglet Connaissances, cochez « Lire aussi la page de chaque produit sur votre site » avant de choisir le fichier ou le flux. La case est décochée par défaut. L'option est disponible partout où le catalogue l'est, à partir du palier Pro.

Pour chaque produit qui a un lien, Corpus.ai lit la page et ajoute son texte principal à la fiche, comme information complémentaire, après les données de votre fichier, dans une partie intitulée « D'après la page du produit sur votre site ». Le menu, l'en-tête, le pied de page et les bandeaux qui se répètent d'une page à l'autre sont écartés. Aucune valeur de votre fichier n'est remplacée : si la page donne un autre prix que le fichier, c'est celui du fichier qui reste. Les critères de recherche restent ceux de votre fichier.

L'import est plus long : Corpus.ai lit au plus 2 pages par seconde pour ne pas surcharger votre site, soit environ 12 minutes pour 1 000 produits. L'écran l'annonce avant le lancement et le bandeau d'avancement montre l'étape de lecture des pages. Cette option ne consomme pas de crédits.

Une page introuvable, lente ou refusée ne fait pas échouer l'import : la fiche garde alors les seules données de votre fichier. Corpus.ai respecte le fichier robots.txt de votre site et ne suit pas une redirection vers un autre site.

Au réimport, seules les pages des produits nouveaux ou modifiés dans le fichier, ou dont le lien a changé, sont relues, ainsi que celles qui n'avaient pas encore pu être lues. Avec la mise à jour automatique du catalogue, la même règle s'applique chaque jour ; la page d'un produit inchangé dans le fichier n'est pas relue.

## À quoi servent les critères de recherche d'un catalogue dans Corpus.ai ?

Dans Corpus.ai, les critères de recherche d'un catalogue sont les caractéristiques sur lesquelles vos clients peuvent chercher et trier : prix, dimensions, épaisseur, destination, durée, date de départ, marque, stock.

Grâce à ces critères, le corpus répond à des demandes comme « un séjour de moins de 800 € en juin », « un isolant de 100 mm d'épaisseur » ou « le moins cher de vos casques ». Quand le classement porte sur toutes les fiches qui remplissent les critères, le corpus peut dire « le moins cher » ou donner le nombre de produits trouvés.

L'ordre des critères compte : le premier est le plus important. Quand aucun produit ne correspond à tout, le dernier critère est relâché en premier, et le corpus présente les produits les plus proches en indiquant l'écart.

Les critères se règlent dans la section Catalogue, rubrique « Critères de recherche du catalogue ».

## Comment savoir si mon fichier catalogue est bien rempli ?

À la fin de chaque import, Corpus.ai affiche sous l'import un compte rendu « Qualité de votre fichier ». Il signale ce qui empêche le corpus de bien répondre :
- produits sans prix lisible : ils n'apparaissent pas dans les recherches par budget ni dans « le moins cher » ;
- lignes sans nom, ignorées à l'import ;
- références ou noms en double ;
- critère presque vide (rempli sur moins de 30 % des produits), critère avec une valeur différente à chaque produit, ou la même valeur partout ;
- liens de fiche produit ou adresses d'images mal formés ;
- quelques incohérences repérées par une relecture automatique d'un échantillon de 30 lignes (une catégorie qui contredit le nom du produit, une valeur dans la mauvaise colonne).

Chaque point donne le numéro de ligne de quelques produits concernés dans votre fichier et la correction à faire. À côté de chaque produit cité, deux boutons : « Page du produit » ouvre sa page sur votre site (quand le fichier en donne une adresse valide), « Ce que le corpus a lu » montre la fiche telle que le corpus la lit pour répondre (sauf pour une ligne ignorée à l'import). Les comptes rendus des imports faits avant cette nouveauté n'ont pas ces boutons : réimportez le fichier pour les obtenir. Corrigez de préférence votre fichier source, puis réimportez-le : seuls les produits modifiés sont réindexés. Cette analyse ne consomme pas de crédits.

## Comment aider le corpus à comprendre les questions de vos clients sur un critère ?

Sous chaque critère, le lien « Aider l'assistant à comprendre les questions (facultatif) » ouvre deux réglages. Ils ne modifient pas vos fiches : ils servent seulement à traduire les mots d'un client en critères de recherche. Laissez-les vides si le corpus comprend déjà bien les questions.

**Comment vos clients le disent** : les expressions de vos clients et ce que le corpus doit en comprendre. Remplissez une ligne par expression : à gauche ce que dit le client, à droite ce qu'il faut comprendre, puis « Ajouter une expression » pour la suivante. Exemples :
- critère État : « comme neuf », « pas d'occasion » : exclure Occasion ;
- critère Formule d'un voyage : « être libre », « sans repas imposés » : exclure Pension complète et Demi-pension ;
- critère Épaisseur : « épais », « costaud » : au moins 100 mm ;
- critère Disponibilité : « commander », « devis » disent une intention d'achat, pas une disponibilité « sur commande ».

**Valeurs qui ne sont pas des produits** (critères de type liste) : les valeurs qui désignent des options, accessoires ou services vendus en plus d'un produit. Cliquez-les parmi les valeurs connues du critère, ou tapez-les séparées par des virgules. Le corpus ne les propose plus à la place d'un produit et ne les compte plus dans « le moins cher », un budget ou un nombre de produits, sauf si le client les demande. Exemples :
- critère Type d'une agence de voyage : option, assurance, excursion, transfert ;
- critère Catégorie d'une boutique : accessoire, service, garantie.

Laissez ce réglage vide quand toutes les valeurs sont de vrais produits, par exemple un critère État avec Neuf et Occasion.

## Peut-on réutiliser les critères d'un catalogue dans Corpus.ai ?

Oui. Dans Corpus.ai, les critères de recherche d'un catalogue s'enregistrent comme modèle, pour repartir des mêmes critères sur un autre corpus : plusieurs boutiques, une agence et ses marques, ou des catalogues du même métier.

Sous les critères, à l'import ou dans la rubrique « Critères de recherche du catalogue », cliquez sur « Enregistrer comme modèle », puis donnez-lui un nom. Le modèle garde chaque critère avec son type, son unité, son ordre, ses colonnes reconnues et ses deux réglages « Comment vos clients le disent » et « Valeurs qui ne sont pas des produits ». Il ne garde pas les valeurs connues du fichier : chaque import retrouve celles de son propre fichier.

Le modèle apparaît ensuite dans le menu « Partir d'un modèle », sous les modèles fournis par Corpus.ai (Catalogue, Voyage, Matériaux), dans « Modèles de votre organisation ». À l'import, les critères détectés dans votre fichier restent proposés en premier.

Les modèles de catalogue se renomment, se modifient et se suppriment dans Paramètres, Modèles, section « Modèles de catalogue ». Tous les membres de l'organisation les voient et peuvent s'en servir ; seuls les propriétaires et administrateurs peuvent en enregistrer, les modifier ou les supprimer. Modifier un modèle ne change pas les corpus qui s'en sont déjà servis. Les modèles de catalogue sont disponibles à partir du palier Pro, comme le catalogue.

## Combien de produits peut-on importer dans Corpus.ai ?

Un import de catalogue dans Corpus.ai accepte jusqu'à 100 000 produits et un fichier de 200 Mo au plus. Un flux produits importé par son adresse fait 50 Mo au plus. Une boutique Shopify ou WooCommerce importée par son adresse n'a pas de limite de taille, seulement celle du nombre de produits.

L'import de catalogue est disponible à partir du palier Pro. Le nombre de produits est aussi limité par le plafond de documents de votre palier, car chaque produit compte pour un document :
- Pro : 10 000 documents ;
- PME et Métier : sans limite.

Lors d'un réimport, seuls les produits nouveaux sont comptés dans ce plafond.

Exemples : une boutique en ligne de 800 articles ou un négoce de 6 000 références entrent dans le palier Pro ; un catalogue de 40 000 produits demande le palier PME ou l'offre Métier.

## Comment importer depuis Google Drive, OneDrive, Dropbox ou Notion dans Corpus.ai ?

Les connecteurs de Corpus.ai seront disponibles à partir du palier Solo. Ils ne sont pas encore ouverts : dans le menu Connecteurs, ils apparaissent sous « Prochainement ». Voici comment ils fonctionneront.

1. Dans le menu Connecteurs, connectez le compte voulu : Google (Drive et Agenda), Microsoft 365 (OneDrive et Outlook), Dropbox ou Notion. Un compte connecté sert à toute l'organisation, et un administrateur choisit ses droits.
2. Dans l'onglet Connaissances d'un corpus, section Connecteurs, choisissez les fichiers ou les pages à importer.

Seuls les fichiers et les pages que vous choisissez sont accessibles à Corpus.ai. Les originaux sont relus chaque jour et mis à jour dans le corpus quand ils changent. Un fichier de plus de 25 Mo n'est pas importé.

Déconnecter un compte coupe l'accès : les documents déjà importés restent, mais ne sont plus mis à jour.

## Comment ajouter des enregistrements de réunions dans Corpus.ai ?

Dans Corpus.ai, les enregistrements vocaux sont réservés aux corpus privés, à partir du palier PME, qui inclut 300 minutes de transcription par mois.

Dans la section Enregistrements de l'onglet Connaissances, vous enregistrez directement depuis le navigateur une note vocale, un appel ou une réunion, jusqu'à 90 minutes par enregistrement. Le navigateur demande l'accès au micro.

L'audio est transcrit, puis le texte devient interrogeable comme un document. Exemple : un cabinet de conseil retrouve ce qui a été décidé lors du point mensuel avec un client.

Les actions à mener mentionnées dans un enregistrement peuvent rejoindre la page Actions, avec rappel par email, si la capacité est activée. Un corpus qui contient des enregistrements ne peut pas être rendu public.

## Qu'est-ce que la lecture approfondie par l'IA dans Corpus.ai ?

La lecture approfondie par l'IA (ou indexation assistée) est une option de Corpus.ai, réservée aux paliers PME et Métier. Dans l'application, elle apparaît sous le nom « Lecture approfondie par l'IA », dans la section Lecture des documents de l'onglet Connaissances.

Avec cette option, chaque document est nettoyé (en-têtes répétés, menus de navigation) et découpé selon son sens plutôt que par taille. Elle est utile pour des documents mal mis en forme, par exemple un règlement intérieur converti depuis un vieux logiciel. En cas d'échec, la lecture standard prend le relais.

L'option consomme des crédits : environ 0,5 crédit par document de 10 pages, contre presque rien en lecture standard. Elle est à éviter pour un catalogue ou un import de centaines de documents.

## Comment vérifier qu'un document est bien pris en compte par Corpus.ai ?

Dans Corpus.ai, chaque document de l'onglet Connaissances affiche un statut :
- **En attente** : le document est reçu ;
- **Lecture en cours** : Corpus.ai le lit ;
- **Prêt** : le document sert aux réponses ;
- **Illisible** : la lecture a échoué, avec un message qui explique pourquoi.

Pour un document prêt, Corpus.ai indique le nombre de passages lus. Le bouton qui affiche « Ce que le corpus a lu » montre les passages tirés du document, dans l'ordre : pratique pour vérifier qu'un tableau de prix ou une fiche technique a bien été compris. Un autre bouton rouvre le document tel qu'il a été ajouté.

Pour un catalogue, la liste des produits a sa propre recherche par nom.

## Comment retrouver ou supprimer plusieurs documents d'un corpus Corpus.ai ?

Dans l'onglet Connaissances d'un corpus, les listes « Produits du catalogue », « Autres documents » (ou « Documents ») et « Corbeille » ont chacune une recherche par nom : tapez une partie du nom, puis « Chercher » ; « Effacer » revient à la liste complète. Elles affichent 25 lignes par page par défaut ; « Afficher 25, 50, 100, 200 ou 1000 par page » change ce nombre, et « Suivants » passe à la page d'après. La Bibliothèque et la liste des conversations ont le même choix.

Pour supprimer plusieurs documents d'un coup, cherchez-les d'abord, puis « Tout sélectionner » : seuls les documents affichés sont sélectionnés. Par exemple, cherchez « categories » pour retrouver les pages de catégories ajoutées par erreur avec « Tout le site », affichez-en 1000 par page, sélectionnez tout et supprimez. Les documents supprimés vont à la corbeille, restaurables 30 jours.

## Que faire si un document est au statut « Illisible » dans Corpus.ai ?

Quand un document est au statut « Illisible » dans Corpus.ai, lisez d'abord le message affiché sous son nom : il indique la cause.

Causes fréquentes et solutions :
- le fichier ne contient pas de texte lisible, ou le scan est flou : ajoutez une version plus nette ou une version texte ;
- le PDF est protégé par mot de passe : retirez la protection, puis ajoutez-le à nouveau ;
- le format n'est pas accepté, par exemple un ancien fichier Word en .doc : convertissez-le en .docx ;
- le tableur ne contient aucune ligne de données : vérifiez la feuille exportée.

Ensuite, supprimez le document en erreur et ajoutez la version corrigée. Si le problème persiste, contactez l'équipe Corpus.ai.

## Un corpus Corpus.ai peut-il répondre sans aucun document ?

Oui. Dans Corpus.ai, un corpus peut répondre uniquement à partir d'informations écrites directement dans son comportement, sans aucun fichier. C'est le modèle « Fiche express, sans documents ».

Le modèle propose une trame à compléter : activité, horaires, adresse ou zone d'intervention, contact, services et tarifs, questions fréquentes. Pour l'activer, décochez « Répondre à partir de documents » dans l'onglet Réglages, sous-onglet Comportement, et remplissez le texte.

Ce mode convient à une petite activité qui a peu d'informations à donner, par exemple un artisan, un praticien ou un indépendant qui veut répondre sur ses horaires et ses prestations. Tant que ce mode est actif, les documents ajoutés au corpus ne sont pas utilisés.
