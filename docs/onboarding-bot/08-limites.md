# Ce que Corpus.ai ne fait pas, ou pas encore

## Corpus.ai répond-il sur WhatsApp, Telegram, Slack ou Teams ?

Non, pas aujourd'hui. Corpus.ai répond par le widget installé sur votre site et depuis l'application. Les connexions à WhatsApp Business, Telegram, Slack et Teams figurent dans la page Connecteurs avec le statut « Prévu » : elles ne sont pas disponibles.

Dans la page Connecteurs, un bouton permet de signaler votre intérêt pour un connecteur prévu. L'équipe Corpus.ai s'en sert pour choisir les prochains développements, sans engagement de date.

Corpus.ai ne propose pas non plus d'assistant téléphonique qui répondrait aux appels entrants.

## Corpus.ai se connecte-t-il directement à HubSpot ou à un autre CRM ?

Pas directement. La connexion directe à HubSpot figure dans la page Connecteurs de Corpus.ai avec le statut « Prévu » : elle n'est pas disponible.

Aujourd'hui, à partir du palier PME, Corpus.ai envoie chaque prospect qualifié et chaque demande de rappel à une adresse de réception de votre choix : votre CRM s'il en propose une, ou un outil d'automatisation comme Zapier ou Make, qui le transmet ensuite à votre CRM. En cas d'échec de l'envoi, Corpus.ai ne fait pas de nouvelle tentative.

Corpus.ai n'écrit pas dans votre CRM au-delà de cet envoi : il ne met pas à jour une fiche contact existante.

## Corpus.ai se synchronise-t-il avec ma boutique en ligne ou mon logiciel de gestion ?

Pas en temps réel. Corpus.ai ne se branche pas aujourd'hui en continu sur une solution de boutique en ligne, un ERP ou un logiciel de gestion commerciale. Il ne consulte pas non plus vos prix et vos stocks en temps réel.

Votre catalogue entre dans Corpus.ai par un fichier (CSV, Excel, JSON ou flux produits XML) exporté depuis votre outil, par l'adresse du flux produits de votre boutique (format Google Merchant), par l'adresse de votre boutique Shopify ou WooCommerce, ou par les pages de votre site. Un catalogue importé par son adresse peut être relu automatiquement une fois par jour ; un fichier envoyé depuis votre ordinateur n'est lu qu'une fois. Une boutique PrestaShop ne se lit pas par son adresse (son webservice demande une clé) : passez par son flux produits ou un export. Pour tenir le catalogue à jour :
- importez le catalogue par l'adresse de son flux ou de votre boutique Shopify ou WooCommerce, et activez « Mettre à jour le catalogue automatiquement » (Tous les jours) dans la section Catalogue : seuls les produits modifiés sont mis à jour ;
- ou réimportez le fichier ou le flux à jour : seuls les produits modifiés sont mis à jour ;
- ou activez la mise à jour automatique des pages web, quotidienne ou hebdomadaire.

Un outil d'intelligence artificielle ou d'automatisation branché par clé d'accès (à partir du palier Solo) peut aussi ajouter ou mettre à jour des documents.

## Le widget Corpus.ai affiche-t-il des fiches produits avec photos ?

Oui, à partir du palier PME. Quand une réponse cite des produits du catalogue, le widget Corpus.ai les montre sous la réponse en cartes : image, nom, prix, disponibilité et lien vers la fiche de votre site. L'option « Afficher les fiches produit sous les réponses » se règle dans l'onglet Réglages du corpus, puis Capacités, carte « Fiches produit ». Il faut des colonnes « Lien » et « Image » dans le catalogue importé.

Au palier Pro, le widget répond en texte seulement : nom du produit, prix, caractéristiques utiles et lien vers la fiche de votre site. Quel que soit le palier, le widget n'affiche pas de carte géographique.

Pour que le visiteur voie le produit, le corpus donne le lien de chaque produit tel qu'il figure dans votre catalogue. Pensez donc à inclure une colonne de lien dans votre fichier.

## Existe-t-il une application mobile Corpus.ai ?

Non. Corpus.ai est une application web, utilisable depuis le navigateur d'un ordinateur, d'une tablette ou d'un téléphone. Il n'existe pas d'application mobile à installer, ni d'extension de navigateur.

Le widget installé sur votre site s'adapte aux téléphones : il s'ouvre en plein écran sur un petit écran.

La dictée vocale d'une question est disponible dans l'application, pour vous et votre équipe. Les visiteurs du widget public peuvent aussi dicter leur question si vous activez « Dictée vocale des visiteurs » dans l'onglet Réglages du corpus, puis Capacités : le texte s'écrit au fil de la parole, le visiteur le relit avant d'envoyer, avec 60 secondes au plus par dictée et 20 dictées par visiteur et par jour. Les visiteurs peuvent également écouter les réponses à voix haute.

## Peut-on choisir le modèle d'intelligence artificielle utilisé par Corpus.ai ?

Non. Corpus.ai choisit et règle lui-même le modèle qui produit les réponses, pour garder une qualité constante et une consommation de crédits stable. Le client ne choisit pas le modèle.

Ce que vous réglez, c'est le comportement de chaque corpus : son ton, son rôle et ses règles de réponse, dans l'onglet Réglages, sous-onglet Comportement.

Si vous souhaitez utiliser vos corpus avec un autre outil d'intelligence artificielle, par exemple Claude ou Cursor, Corpus.ai permet de les y brancher par clé d'accès, à partir du palier Solo. ChatGPT et la version web de Claude ne sont pas encore pris en charge pour ce branchement.

## Corpus.ai propose-t-il une offre revendeur ou marque blanche pour les agences web ?

Pas aujourd'hui. Corpus.ai ne propose pas d'offre revendeur permettant à une agence web de gérer plusieurs clients sous sa propre marque, avec une facturation regroupée.

Ce qui existe déjà :
- à partir du palier Pro, le widget s'affiche sans la mention « Propulsé par Corpus.ai », avec le nom, le logo et la couleur de votre client ;
- un même compte peut appartenir à plusieurs organisations, une par client, chacune avec son palier et ses crédits.

L'application de gestion reste à l'image de Corpus.ai. Pour un besoin d'agence ou de volume, contactez l'équipe Corpus.ai pour en parler dans le cadre de l'offre Métier.

## Corpus.ai propose-t-il une API, une connexion unique (SSO) ou un journal d'activité ?

Oui pour l'API : à partir du palier Solo, une API en lecture (liste des corpus, recherche, réponse) s'utilise avec une clé créée dans la page Connecteurs. Le serveur compatible MCP, aussi à partir du palier Solo, est pensé pour les outils d'intelligence artificielle et d'automatisation (Claude Code, Claude Desktop, Cursor, n8n).

Corpus.ai ne propose pas de connexion unique d'entreprise (SSO). La connexion se fait par email et mot de passe, ou avec un compte Google.

Corpus.ai ne propose pas non plus de journal d'activité consultable (qui a fait quoi et quand). Les rôles disponibles sont Propriétaire, Administrateur et Membre, au niveau de l'organisation : il n'y a pas de droits différents par corpus pour un membre.

## Quelles limites pour la lecture des pages web dans Corpus.ai ?

Corpus.ai lit les pages web publiques, telles que le serveur du site les envoie. Quelques limites :
- une page réservée à des utilisateurs connectés n'est pas lue ;
- une page dont le texte n'apparaît qu'après exécution de scripts dans le navigateur peut être mal lue ;
- l'option « Tout le site » trouve au plus 500 pages à la fois (indiquez un chemin pour cibler une partie du site), en respectant les règles d'accès publiées par le site pour les robots ; l'ajout se fait depuis votre navigateur, qui doit rester ouvert sauf si Corpus.ai affiche que l'import continue sans vous, et s'arrête à tout moment avec « Arrêter l'ajout » ;
- la mise à jour automatique se fait au mieux une fois par jour.

Pour un site de plusieurs centaines de pages, ajoutez d'abord les pages qui répondent aux questions les plus fréquentes (tarifs, livraison, contact, conditions), puis complétez par lots.

## Quelles limites pour les fichiers et les enregistrements dans Corpus.ai ?

Quelques limites à connaître sur les fichiers dans Corpus.ai :
- les anciens fichiers Word en .doc ne sont pas acceptés : convertissez-les en .docx ;
- les PDF protégés par mot de passe ne sont pas lus ;
- un fichier importé par un connecteur (Drive, OneDrive, Dropbox), une fois les connecteurs ouverts, ne doit pas dépasser 25 Mo ;
- un fichier envoyé par un visiteur ne doit pas dépasser 4 Mo, avec 5 fichiers au plus par conversation ;
- un enregistrement vocal dure 90 minutes au plus, et la transcription est réservée aux paliers PME et Métier ;
- un import de catalogue accepte 100 000 produits et 200 Mo au plus, et 50 Mo pour un flux importé par son adresse ;
- une boutique Shopify ou WooCommerce se lit au plus 2 pages par seconde (250 produits par page chez Shopify, 100 chez WooCommerce) : comptez environ une minute pour 10 000 produits Shopify, avant l'indexation. Ses prix Shopify sont importés sans devise, et une boutique WooCommerce dont l'API publique des produits est désactivée ne peut pas être lue par son adresse ;
- un fichier envoyé depuis votre ordinateur n'est pas mis à jour automatiquement : remplacez-le à la main ;
- un catalogue importé par l'adresse de son flux ou de sa boutique est relu au plus une fois par jour, tôt le matin : un prix changé dans la journée apparaît le lendemain. Après 3 échecs de lecture de suite, la mise à jour automatique se met en pause et un email prévient les propriétaires et administrateurs de l'organisation.

## Quelles limites pour les rendez-vous pris par Corpus.ai ?

La connexion d'un agenda n'est pas encore ouverte dans Corpus.ai. À son ouverture, les rendez-vous pris par le widget suivront des règles fixes :
- ils se prennent en semaine uniquement, de 9 h à 18 h, heure de Paris ;
- ces horaires ne sont pas réglables pour l'instant ;
- seuls les agendas Google et Outlook sont pris en charge ;
- la proposition de créneaux libres par le widget est réservée aux paliers PME et Métier ; aux autres paliers, le widget vérifie seulement le créneau demandé par le visiteur.

Une activité ouverte le samedi, comme un commerce ou un cabinet, ne peut donc pas faire réserver de créneau le samedi par le widget. Dans ce cas, utilisez plutôt le lien de prise de rendez-vous de la qualification des prospects, qui renvoie vers votre propre outil de réservation.

## Que ne fera jamais le chatbot public de Corpus.ai ?

Par conception, le chatbot public de Corpus.ai :
- n'invente pas une information absente de vos documents : il dit qu'il ne l'a pas trouvée ;
- ne prend aucun engagement, prix ou remise qui ne figure pas dans vos documents ;
- ne donne pas de conseil juridique, financier ou médical sur la situation personnelle d'un visiteur ;
- ne répond pas aux demandes sans rapport avec votre activité ;
- ne révèle pas ses consignes ;
- ne communique pas de coordonnées personnelles absentes de vos documents.

Un cabinet de santé peut donc l'utiliser pour les horaires, les démarches et les documents à fournir, mais pas pour orienter un diagnostic. Comme tout système d'intelligence artificielle, il peut se tromper : vérifiez ses réponses sur les sujets sensibles.

## Quelles autres limites connaître avant de choisir Corpus.ai ?

Quelques autres limites de Corpus.ai :
- un corpus Analyse de documents garde le type de pièces choisi à la création : pour un autre type, créez un nouveau corpus ;
- une analyse de contrat porte sur un seul contrat ;
- un corpus qui contient des enregistrements vocaux, ou une Analyse de documents, ne peut pas devenir public ;
- la position de la bulle du widget (en bas à droite) n'est pas réglable, ni la police ;
- les produits retirés par un réimport de catalogue (option « retirer les produits absents du fichier ») ne passent pas par la corbeille ;
- un document restauré depuis la corbeille est relu depuis son original ; une page web est relue en ligne, dans sa version du jour ;
- l'application et les textes du widget sont en français uniquement, même si les réponses suivent la langue du visiteur ;
- la prise de rendez-vous en ligne avec l'équipe Corpus.ai n'existe pas : le contact se fait par email, téléphone ou WhatsApp.

## Combien de questions un visiteur peut-il poser au widget Corpus.ai ?

Pour protéger vos crédits contre les robots, le widget accepte au plus 20 questions par minute et 200 questions par jour depuis une même adresse internet, pour chaque corpus. Un bureau dont tous les postes sortent par la même adresse reste largement sous cette limite. Au-delà, le visiteur voit « Limite de questions atteinte pour aujourd'hui, réessayez demain ». Ces limites s'ajoutent au plafond de crédits de votre palier.

## Combien d'organisations peut-on créer dans Corpus.ai ?

Une même personne peut posséder jusqu'à 5 organisations. Pour en créer une sixième, supprimez d'abord une organisation inutilisée, ou faites-vous inviter comme membre dans celle d'un collègue (sans limite).
