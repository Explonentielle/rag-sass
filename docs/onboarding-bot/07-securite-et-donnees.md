# Sécurité et données dans Corpus.ai

## Mes données sont-elles séparées de celles des autres clients de Corpus.ai ?

Oui. Dans Corpus.ai, chaque organisation dispose d'un espace cloisonné au niveau de la base de données et du moteur de recherche documentaire. Aucune autre organisation ne peut voir vos documents, vos conversations, vos prospects ou vos actions.

À l'intérieur de votre organisation, un corpus privé n'est accessible qu'à vos membres. Un corpus public ne donne accès aux visiteurs qu'à ses réponses, jamais à l'espace de gestion.

Ce cloisonnement s'applique aussi aux outils d'intelligence artificielle branchés sur Corpus.ai : une clé d'accès ne voit que les corpus de son organisation qui lui ont été ouverts.

## Mes documents servent-ils à entraîner une intelligence artificielle ?

Non. Les conditions générales de Corpus.ai précisent que le client reste pleinement propriétaire des documents et des données qu'il dépose. Corpus.ai ne les utilise que pour fournir le service au client et ne les réutilise à aucune autre fin, notamment pas pour entraîner un modèle d'intelligence artificielle. Vos documents ne sont jamais partagés avec d'autres clients.

Pour produire les réponses, des extraits de vos documents et les questions posées sont transmis au prestataire de génération des réponses de Corpus.ai, OpenAI, comme indiqué dans la politique de confidentialité. Ce transfert est encadré par des clauses contractuelles types.

## Où sont hébergées les données de Corpus.ai ?

D'après les pages légales de Corpus.ai, les données sont réparties entre plusieurs prestataires :
- **Supabase**, dans l'Union européenne : base de données, authentification et stockage des fichiers ;
- **OVH**, au Canada : moteur de recherche documentaire et lecture des scans ;
- **OpenAI**, aux États-Unis : génération des réponses, avec des clauses contractuelles types ;
- **Stripe**, dans l'Union européenne et aux États-Unis : paiements et abonnements, avec des clauses contractuelles types.

L'application elle-même est hébergée par Vercel, comme l'indiquent les mentions légales.

Les données de Corpus.ai ne sont donc pas toutes hébergées en Europe. Pour des besoins particuliers d'hébergement, l'offre Métier mentionne une option d'hébergement en France, à étudier sur devis avec l'équipe.

## Quels prestataires traitent mes données dans Corpus.ai ?

La politique de confidentialité de Corpus.ai liste les prestataires techniques suivants :
- **Supabase** : base de données, authentification, stockage de fichiers (Union européenne) ;
- **OpenAI** : génération des réponses et préparation des documents pour la recherche (États-Unis, clauses contractuelles types) ;
- **Stripe** : traitement des paiements et des abonnements (Union européenne et États-Unis, clauses contractuelles types) ;
- **OVH** : hébergement du moteur de recherche documentaire et de la lecture des scans (Canada).

Si vous branchez vous-même un outil d'intelligence artificielle sur vos corpus, par exemple Claude ou Cursor, les extraits demandés par cet outil lui sont envoyés. Cet outil est choisi et contrôlé par vous, sous votre responsabilité.

## Les données sont-elles chiffrées dans Corpus.ai ?

Oui. D'après la politique de confidentialité de Corpus.ai, le contenu des messages est chiffré avant d'être stocké. La documentation de l'application précise que les messages, les fichiers reçus des visiteurs et les accès aux comptes connectés (Google, Microsoft, Dropbox, Notion) sont chiffrés.

Les clés d'accès pour les outils d'intelligence artificielle ne sont affichées qu'une fois, à leur création : Corpus.ai n'en garde qu'une empreinte et ne peut pas les réafficher.

Les paiements par carte sont traités entièrement par Stripe : Corpus.ai ne stocke pas les numéros de carte.

## Combien de temps Corpus.ai conserve-t-il les conversations et les documents ?

D'après la politique de confidentialité de Corpus.ai :
- **les conversations** sont conservées 90 jours, puis supprimées automatiquement. Le délai court à partir de la dernière activité de la conversation ;
- **les documents** sont conservés tant que le corpus auquel ils sont rattachés existe ;
- **le compte utilisateur** est conservé pendant toute la durée de vie du compte.

Une conversation supprimée à la main part d'abord dans une corbeille, où elle reste restaurable 30 jours. « Supprimer définitivement » l'efface tout de suite.

Les fichiers envoyés par les visiteurs sont supprimés avec leur conversation. Un document supprimé depuis le tableau de bord n'est plus utilisé pour les réponses et part dans la corbeille du corpus, en bas de l'onglet Connaissances : il reste restaurable 30 jours avec son original, puis il est effacé définitivement. « Supprimer définitivement », dans cette corbeille, l'efface tout de suite. Un document supprimé par un outil d'IA branché en MCP passe aussi par cette corbeille.

## Comment supprimer les données d'un visiteur dans Corpus.ai (RGPD) ?

Quand un visiteur de votre site demande l'effacement de ses données, ouvrez l'onglet Suivi du corpus dans Corpus.ai, sous-onglet Conversations, filtrez par client pour ne voir que ses conversations, sélectionnez-les et cliquez sur « Supprimer la sélection ». Ouvrez ensuite la Corbeille de cette même page, sélectionnez-les et choisissez « Supprimer définitivement » : ses messages et les fichiers qu'il a envoyés sont effacés tout de suite.

Si la conversation avait déclenché un envoi vers votre CRM ou un email de notification, pensez à supprimer aussi ces informations dans vos propres outils : Corpus.ai ne les contrôle plus une fois transmises.

Pour toute personne, l'exercice des droits d'accès, de rectification, d'effacement, de portabilité, d'opposition et de limitation sur les données traitées par Corpus.ai se fait par email à adv.dev.france@gmail.com, avec une réponse dans un délai d'un mois, comme l'indique la politique de confidentialité.

## Que dois-je indiquer aux visiteurs de mon site qui utilisent le widget Corpus.ai ?

Le widget Corpus.ai affiche toujours la mention « Vous échangez avec un assistant IA », pour informer les visiteurs qu'ils parlent à une intelligence artificielle. Cette mention n'est pas désactivable.

Pour le reste, c'est vous, en tant qu'entreprise qui installe le widget, qui informez vos visiteurs du traitement de leurs données, par exemple dans votre politique de confidentialité ou près du widget. Une mention utile indique notamment :
- qu'un assistant conversationnel propulsé par Corpus.ai traite leurs questions ;
- que les échanges sont conservés 90 jours au plus ;
- qu'ils peuvent être transmis à des prestataires techniques (hébergement, génération des réponses) ;
- comment vous contacter pour demander la suppression de leur conversation.

Si vous activez la lecture des fichiers envoyés par les visiteurs, précisez que le contenu de ces fichiers est aussi traité.

## Corpus.ai est-il conforme au RGPD ?

Corpus.ai a mis en place plusieurs mesures liées au RGPD, décrites dans sa politique de confidentialité : liste des prestataires et de leur localisation, transferts hors Union européenne encadrés par des clauses contractuelles types, conversations supprimées automatiquement après 90 jours, chiffrement des messages, suppression d'une conversation à la demande, cookies limités au strict nécessaire, droits des personnes exercés par email.

Les pages légales de Corpus.ai (mentions légales, conditions générales, politique de confidentialité) sont accessibles en bas de la page d'accueil. Elles indiquent avoir été rédigées pour la phase pilote.

Pour une question précise sur le traitement de vos données ou sur un accord de traitement des données, contactez l'équipe Corpus.ai à adv.dev.france@gmail.com.

## Le chatbot public de Corpus.ai peut-il être détourné ?

Corpus.ai protège ses chatbots publics contre le détournement. Une consigne cachée dans un document, une page web ou un message reste une donnée, jamais un ordre : le corpus ne l'exécute pas. Ces protections ont été éprouvées par des campagnes d'attaques automatisées.

Le chatbot public s'en tient aussi à son rôle :
- il refuse poliment les demandes sans rapport avec votre activité (écrire du code, un poème, répondre à une question de culture générale) ;
- il ne reprend pas un engagement, un prix ou une remise dictés par le visiteur si vos documents ne les contiennent pas ;
- il ne donne pas de conseil juridique, financier ou médical sur la situation personnelle d'un visiteur ;
- il ne révèle pas ses consignes ;
- il ne confirme jamais qu'une personne est cliente et ne communique pas de coordonnées personnelles absentes de vos documents.

## Qui peut accéder à mes corpus dans Corpus.ai ?

Dans Corpus.ai, l'accès se règle à trois niveaux.

**Les membres de votre organisation.** Ils ont l'un des trois rôles : Propriétaire, Administrateur ou Membre. Les propriétaires et les administrateurs gèrent les membres, les connecteurs et les clés d'accès. Seul le propriétaire peut supprimer l'organisation.

**Les visiteurs de votre site.** Ils n'accèdent qu'aux réponses des corpus publics, par le widget. Vous pouvez limiter les sites autorisés à afficher le widget et couper le widget à tout moment.

**Vos outils d'intelligence artificielle.** Une clé d'accès ne voit que les corpus que vous lui ouvrez, avec des droits choisis à sa création (lecture seule par défaut). Elle se révoque en un clic.

Pour les comptes connectés (Google, Microsoft, Dropbox, Notion), un administrateur choisit les droits accordés. Retirer un droit s'applique tout de suite.

**Le support Corpus.ai.** Il suit des chiffres sans contenu : nombre de questions, part restée sans réponse, consommation, erreurs. Il ne lit le texte des questions restées sans réponse de vos corpus que si vous l'y autorisez : Paramètres, section Organisation, case « Autoriser le support Corpus.ai à lire les questions sans réponse », réservée aux propriétaires et administrateurs. Cela lui permet de vous conseiller les documents à ajouter. Il ne voit ni les réponses, ni les conversations entières, ni les fichiers ; chaque consultation est enregistrée, et décocher la case retire l'accès tout de suite.

## Comment protéger mon compte Corpus.ai par la double authentification ?

Dans Corpus.ai, ouvrez Paramètres, partie Mon compte, puis cliquez sur « Activer la double authentification ». Scannez le QR code avec une application de codes (Google Authenticator, Microsoft Authenticator, 1Password…), puis saisissez le code à 6 chiffres affiché. Ensuite, chaque connexion demande votre mot de passe puis un code, y compris avec Google.

Gardez en lieu sûr la clé affichée sous le QR code : elle permet de retrouver vos codes sur un nouveau téléphone. Si vous avez perdu le téléphone et la clé, écrivez au support. L'option est facultative, propre à chaque compte, disponible sur tous les paliers, et se désactive au même endroit.

## Comment supprimer mon compte ou mes données Corpus.ai ?

Dans Corpus.ai, plusieurs niveaux de suppression existent :
- **un document** : bouton de suppression dans l'onglet Connaissances du corpus ;
- **un corpus** : onglet Réglages du corpus, section « Supprimer ce corpus » en bas de page ; tous ses documents et conversations sont supprimés définitivement, après confirmation par saisie du nom du corpus ;
- **une organisation** : dans Paramètres, réservé au propriétaire ; corpus, documents, conversations et membres sont supprimés définitivement.

Ces suppressions sont irréversibles.

Pensez à résilier votre abonnement payant depuis Paramètres, puis Abonnement, puis « Gérer mon abonnement ». Pour toute autre demande de suppression de données, écrivez à adv.dev.france@gmail.com.

## Corpus.ai utilise-t-il des cookies publicitaires ?

Non. D'après la politique de confidentialité de Corpus.ai, le service utilise uniquement des cookies strictement nécessaires à l'authentification et au fonctionnement du compte. Aucun cookie publicitaire ni de mesure d'audience tiers n'est déposé.

Pour les visiteurs du widget, Corpus.ai garde dans le navigateur un identifiant anonyme, sans compte, qui permet de retrouver la conversation en cours. Cet identifiant figure parmi les données décrites dans la politique de confidentialité.

Le widget Corpus.ai installé sur votre site ne dépose donc ni cookie publicitaire ni outil de mesure d'audience tiers. Pour toute question sur les cookies ou sur l'identifiant des visiteurs, contactez l'équipe Corpus.ai à adv.dev.france@gmail.com.
