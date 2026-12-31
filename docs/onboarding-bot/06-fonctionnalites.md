# Fonctionnalités de Corpus.ai

## Comment Corpus.ai cite-t-il ses sources ?

Dans Corpus.ai, chaque réponse s'appuie sur les documents du corpus, et la liste des documents utilisés s'affiche sous la réponse, après la mention « Sources ». Quand c'est utile, le corpus nomme aussi le document dans sa phrase, par exemple « d'après nos conditions de vente ».

Les sources permettent au client de vérifier l'information, et à vous de comprendre d'où vient une réponse. Si une réponse vous paraît fausse, ouvrez le document cité dans l'onglet Connaissances : l'erreur vient souvent d'un document ancien ou contradictoire.

Exemple : un cabinet d'expertise comptable dont le corpus répond sur les pièces à fournir pour un bilan affiche sous la réponse le nom de sa « Liste des pièces annuelles ».

## Comment Corpus.ai répond-il à une recherche dans un catalogue ?

Un corpus Catalogue produits de Corpus.ai comprend les demandes avec des critères : budget, dimensions, lieu, date de départ, durée, marque. Exemples : « un vélo électrique à moins de 2 000 € », « un séjour d'une semaine au départ de Lyon en mai », « une plaque de plâtre hydrofuge de 13 mm ».

Pour chaque produit proposé, le corpus recopie le prix, les caractéristiques utiles et le lien tels qu'ils figurent dans la fiche, sans estimation. Un produit n'est présenté comme correspondant que s'il respecte chaque critère. Un produit qui n'en respecte qu'une partie peut être cité comme alternative, avec le critère qui n'est pas rempli.

Quand la recherche porte sur toutes les fiches qui remplissent les critères, le corpus peut dire « le moins cher » ou donner le nombre de produits trouvés. Si rien ne correspond, il le dit et propose les produits les plus proches en indiquant l'écart.

## Corpus.ai peut-il calculer des quantités ou des totaux ?

Oui. Quand une personne donne ses dimensions, sa surface, une durée ou un nombre de personnes, et qu'un de vos documents indique une quantité par unité (par m², par mètre, par personne), un corpus Corpus.ai applique ce document. Il donne la quantité à prévoir pour chaque produit, arrondie à l'unité de vente supérieure (boîte, sac, rouleau), avec le calcul en quelques mots.

De la même façon, un total demandé (plusieurs articles, plusieurs voyageurs) se calcule ligne par ligne à partir des prix des fiches. Pour un voyage, le corpus garde la mention « à partir de » et rappelle que le prix reste à confirmer.

Corpus.ai ne fait pas de dimensionnement technique (charge, portée, épaisseur requise) ni d'avis de conformité qui ne figure pas dans un document : le modèle « Conseiller matériaux » renvoie alors vers un professionnel.

## Comment Corpus.ai qualifie-t-il les prospects ?

Dans Corpus.ai, la qualification des prospects s'active dans l'onglet Réglages d'un corpus public, sous-onglet « Prospects et intégrations », section « Visiteurs intéressés » : cochez « Repérer les visiteurs intéressés ». Le corpus pose alors quelques questions aux visiteurs intéressés, repère ceux qui sont prêts à avancer (« Prioritaire ») et leur propose d'être recontactés. Vous recevez un email dès qu'il laisse un email ou un téléphone.

Les prospects qualifiés et les demandes de rappel des visiteurs sont aussi listés en tête de ce sous-onglet, section « Prospects à recontacter », et réunis pour tous vos corpus dans la page « Prospects » du menu. La liste s'ouvre sur « À contacter » : ceux qui ont laissé un email, un téléphone ou demandé un rappel. Le même menu donne accès aux visiteurs intéressés « Sans coordonnées », pour lesquels aucun email n'est envoyé, et aux prospects déjà suivis (« Contacté », « Client », « Sans suite »).

« Ouvrir la fiche » d'un prospect permet de noter son nom, son entreprise, son email, son téléphone et une note, de changer son suivi et de relire sa conversation. À partir du palier PME, « Envoyer au CRM » transmet la fiche à l'outil branché sur le corpus.

Un prospect est supprimé avec sa conversation, 90 jours après la dernière activité. Ceux passés en « Contacté » ou « Client » sont gardés, puis supprimés 3 ans après la dernière modification de leur fiche. Vous pouvez en supprimer à tout moment : cochez-les, puis « Supprimer la sélection ».

Vous pouvez préciser ce qui fait un bon prospect pour vous (« Ce qui fait un bon prospect pour vous »), par exemple « budget minimum 5 000 €, zone Île-de-France, projet sous un mois ». Laissés vides, les critères sont génériques : besoin, budget, délai.

Vous pouvez aussi indiquer un lien de prise de rendez-vous (une page de réservation en ligne ou une page de contact). Le corpus le propose au visiteur quand son projet est concret et qu'il semble prêt à avancer.

La qualification des prospects est disponible dans tous les paliers. Sans adresse de notification enregistrée, les prospects sont gardés dans la liste « Prospects à recontacter », mais aucun email n'est envoyé.

## Comment être prévenu par email des demandes reçues par Corpus.ai ?

Dans Corpus.ai, les notifications par email d'un corpus public se règlent dans l'onglet Réglages, sous-onglet « Prospects et intégrations », section Notifications par email. Cochez « Recevoir les demandes de rappel par email » et enregistrez l'adresse qui reçoit ces emails.

Cette adresse reçoit :
- les demandes de rappel des visiteurs (être recontacté, recevoir des informations) ;
- les prospects qualifiés ;
- les fichiers envoyés par les visiteurs, joints à la demande de rappel.

Le corpus demande toujours confirmation au visiteur avant d'envoyer une demande. Exemple : sur le site d'une agence immobilière, un visiteur demande à être rappelé pour une estimation, confirme ses coordonnées, et l'agence reçoit l'email.

Pour un corpus Documents internes, le corpus peut de même vous transmettre une demande de rappel ou un message important : le réglage se trouve dans l'onglet Réglages, sous-onglet Comportement, section « Envoi d'emails ».

## Corpus.ai peut-il envoyer les prospects vers mon CRM ?

Oui, à partir du palier PME. Dans Corpus.ai, l'onglet Réglages d'un corpus public, sous-onglet « Prospects et intégrations », contient la section « Envoi vers vos outils », réglage « Envoyer les prospects vers votre CRM ». Indiquez l'adresse qui doit recevoir les prospects : votre CRM, Zapier ou Make.

À chaque prospect qualifié et à chaque demande de rappel d'un visiteur, Corpus.ai envoie automatiquement les informations à cette adresse : nom du corpus, résumé du besoin, maturité du prospect et coordonnées données par le visiteur. L'envoi porte une clé de vérification, pour que votre outil vérifie qu'il vient bien de Corpus.ai (Zapier et Make n'en ont pas besoin), et l'adresse doit être sécurisée (https). Un bouton « Envoyer un test » permet de vérifier le branchement.

Les conversations de test faites depuis l'application n'envoient rien. Le détail technique, pour la personne qui branche l'outil, est replié sous « Pour votre développeur » dans ce même réglage, et figure dans Aide, puis Documentation, rubrique « Prospects et rendez-vous ».

Il n'existe pas encore de connexion directe à un CRM particulier : passez par Zapier, Make ou l'adresse de réception de votre CRM.

## Corpus.ai peut-il prendre des rendez-vous avec mon agenda ?

Bientôt. La connexion d'un agenda Google ou Outlook n'est pas encore ouverte dans Corpus.ai. En attendant, la qualification des prospects, disponible dès le palier Gratuit, recueille les demandes de rappel ou de rendez-vous des visiteurs et vous les envoie par email.

À son ouverture, à partir du palier Solo, vous connecterez votre agenda dans le menu Connecteurs, puis réglerez la capacité Agenda dans l'onglet Réglages du corpus, sous-onglet Capacités.

Pour un corpus public, deux modes existent :
- **demande de rendez-vous** : le widget vérifie que le créneau demandé est libre, puis vous transmet la demande par email et dans vos Actions, et vous confirmez ;
- **réservation directe** : si vous l'avez choisi et que le compte connecté l'autorise, le widget réserve dans votre agenda et invite le visiteur.

Au palier PME, le widget peut en plus proposer lui-même des créneaux libres. Sinon, il vérifie seulement le créneau demandé par le visiteur.

Les rendez-vous se prennent en semaine, de 9 h à 18 h, heure de Paris. La consultation de l'agenda lit seulement les horaires occupés, jamais le contenu de vos rendez-vous.

## Que montrent les statistiques d'un corpus Corpus.ai ?

Dans Corpus.ai, l'onglet Suivi d'un corpus public, sous-onglet Statistiques, montre l'activité des visiteurs sur les 30 derniers jours :
- le nombre de questions par jour ;
- les questions restées sans réponse ;
- les réponses jugées pas utiles par les visiteurs.

Vos propres tests depuis l'application ne sont pas comptés.

Les questions sans réponse sont une information commerciale : elles montrent ce que vos clients cherchent et ne trouvent pas. Exemple : une boutique de cosmétiques voit revenir des questions sur la composition d'un produit absent de ses fiches, et complète son catalogue.

Pour un corpus Documents internes, les statistiques et les conversations sont réunies dans l'onglet Historique.

## Peut-on lire les conversations des visiteurs dans Corpus.ai ?

Oui. Dans Corpus.ai, l'onglet Suivi d'un corpus public, sous-onglet Conversations, réunit toutes les conversations, côté équipe et côté visiteurs. Les fichiers envoyés par les visiteurs y sont téléchargeables.

Une conversation supprimée part dans la corbeille, où elle reste restaurable pendant 30 jours, puis elle est effacée définitivement. Pour une demande d'effacement d'un visiteur au titre du RGPD, utilisez « Supprimer définitivement ».

Pour retrouver une conversation, utilisez la recherche (question, email laissé, nom de fichier, identifiant) et les filtres : par client ou membre de l'équipe, par date (y compris « Plus de 30 jours ») et par contenu (coordonnées laissées, avec un fichier, sans message). Un visiteur qui a laissé son email ou son téléphone apparaît sous ces coordonnées ; cliquer sur son nom montre toutes ses conversations.

Pour en supprimer beaucoup d'un coup : choisissez combien en afficher (25, 50, 100, 200 ou 1000), cochez « Tout sélectionner », ou « Sélectionner les N conversations » pour prendre toutes celles qui répondent aux filtres, puis « Supprimer la sélection ».

Les conversations sans activité depuis 90 jours sont supprimées automatiquement.

Pour un corpus Documents internes, les conversations se trouvent dans l'onglet Historique.

## Comment fonctionne l'analyse de documents dans Corpus.ai ?

Le type de corpus « Analyse de documents » de Corpus.ai est disponible à partir du palier Pro. Il relève automatiquement les informations clés de chaque pièce ajoutée.

À la création, vous choisissez le type de pièces : facture, devis, bon de commande, bon de livraison, note de frais, fiche de paie, contrat, planning, ou libre (champs identifiés automatiquement). Ce choix ne peut plus être changé ensuite. Les champs relevés se règlent dans l'onglet Réglages, sous-onglet « Champs à relever ».

Les informations extraites s'exportent en CSV, pour votre tableur ou votre comptabilité. Vous pouvez aussi poser des questions sur l'ensemble des pièces : comparer, totaliser, retrouver une information. Exemple : un restaurant totalise ses factures fournisseurs du trimestre par fournisseur.

Un corpus Analyse de documents reste toujours privé. Pour un contrat, une analyse porte sur un seul document : créez un nouveau corpus pour un autre contrat.

## Corpus.ai peut-il répondre sur un ensemble de documents (totaux, décomptes) ?

Oui, pour les corpus Documents internes et Analyse de documents, à partir du palier Solo. Pour un total, un décompte ou une comparaison sur toute une série de documents, Corpus.ai lit chaque document concerné, puis calcule. La réponse donne le détail par document.

Ces outils se règlent dans l'onglet Réglages, sous-onglet Capacités, un interrupteur par outil : lecture de tous les documents, champs relevés, calculs par période, dates et jours ouvrés, comparaison de deux documents, tableaux enregistrés dans la Bibliothèque, actions créées en lot après confirmation.

Sous la réponse, « Détail des lectures et calculs » montre ce qui a été lu dans chaque document. Exemple : une PME de nettoyage compte les heures facturées à un client sur l'année, à partir de ses relevés mensuels.

Une question de ce type consomme plusieurs crédits, car chaque document est relu.

## Corpus.ai peut-il rédiger des documents ?

Plus dans les offres actuelles : la rédaction de documents enregistrés (comptes rendus, courriers, synthèses en PDF ou Word) a été retirée des offres de Corpus.ai en décembre 2026. Dans le chat, Corpus.ai peut toujours résumer, comparer ou reformuler vos documents dans sa réponse.

## Comment fonctionnent les Actions et les rappels dans Corpus.ai ?

Dans Corpus.ai, la page Actions, ouverte depuis « Vos actions » sur l'accueil du tableau de bord, sert à suivre ce qu'il y a à faire : rendez-vous à planifier, relances, livrables. Vous écrivez ou dictez en langage naturel, plusieurs actions à la fois. Corpus.ai repère la date, l'heure, la priorité et le rappel, que vous relisez avant d'enregistrer.

Les rappels partent par email à l'échéance, une heure avant ou la veille. Un résumé des actions en retard part chaque matin.

Pour un corpus Documents internes, l'option « Relever les actions des enregistrements vocaux », dans l'onglet Réglages, sous-onglet Capacités, ajoute à la page Actions les actions mentionnées dans vos réunions enregistrées. Exemple : un consultant enregistre son point client et retrouve les trois relances à faire dans ses Actions.

La liste des actions peut aussi être exportée en document. Une recherche et des filtres (priorité, corpus) la réduisent ; le bouton « Sélectionner » permet de cocher plusieurs actions pour les marquer comme faites ou les supprimer d'un coup.

## Peut-on utiliser ses corpus Corpus.ai depuis Claude, Cursor ou n8n ?

Oui, à partir du palier Solo. Corpus.ai permet à un outil d'intelligence artificielle compatible avec le protocole MCP (par exemple Claude Code, Claude Desktop, Cursor ou n8n) de chercher dans vos corpus et de lire vos documents.

Un propriétaire ou un administrateur crée une clé d'accès dans le menu Connecteurs, section « Vos corpus dans vos assistants IA ». Pour chaque clé, il choisit :
- les corpus accessibles : tous, ou une sélection ;
- les droits : lecture seule par défaut, ou en plus ajout, modification, suppression de documents, ou réglage du comportement.

La clé n'est affichée qu'une fois, avec la configuration prête à copier. Elle se révoque en un clic. Les recherches faites par l'outil consomment des crédits comme des questions.

L'outil peut aussi gérer vos actions (la page Actions) : les lister avec toutes les clés, en créer une avec le droit d'ajout (intitulé, échéance, rappel par email, corpus), et en terminer une avec le droit de modification. Par exemple : « Crée une action : relancer le devis Dupont vendredi, rappel la veille ». Le rappel est envoyé à la personne qui a créé la clé.

Avec le droit d'ajout, l'outil peut importer un catalogue, depuis un fichier ou depuis l'adresse d'un flux ou d'une boutique Shopify ou WooCommerce. Par exemple : « Importe le catalogue de https://ma-boutique.fr dans mon corpus Boutique ».

Toutes les modifications faites par un outil IA avec une clé sont notées dans le « Journal des modifications par MCP », sous les clés d'accès du menu Connecteurs, pendant 90 jours : la date, la clé utilisée et ce qui a changé. Un comportement, des réglages, des critères du catalogue ou un document modifiés par l'outil se remettent comme avant avec « Restaurer l'ancienne version ». Un document supprimé par l'outil se restaure depuis la corbeille du corpus. Par sécurité, une clé ne peut pas supprimer plus de 500 documents par jour.

ChatGPT et la version web de Claude ne sont pas encore pris en charge.

## Corpus.ai a-t-il une API ?

Oui, à partir du palier Solo. L'API de Corpus.ai permet à votre propre programme de lister vos corpus, d'y chercher des extraits et d'obtenir une réponse rédigée. Elle utilise les mêmes clés d'accès que les assistants IA, créées dans le menu Connecteurs, section « Vos corpus dans vos assistants IA ». Une clé en lecture seule suffit. Chaque recherche ou réponse consomme des crédits comme une question.

La clé doit rester sur votre serveur, jamais dans une page web. L'API ne permet pas d'ajouter ou de modifier des documents. Les adresses à appeler sont données dans la documentation de l'application, section Connecteurs.

## Peut-on régler le ton et les règles de réponse dans Corpus.ai ?

Oui. Dans Corpus.ai, le sous-onglet Comportement de l'onglet Réglages d'un corpus contient le texte qui décide du ton, du rôle et des règles de toutes les réponses. Vous partez d'un modèle proposé, puis vous l'adaptez librement.

Exemples de règles qu'un client ajoute :
- un cabinet médical : « Ne donne jamais d'avis médical, oriente vers le secrétariat » ;
- une boutique en ligne : « Rappelle que la livraison est offerte dès 60 € d'achat » ;
- un indépendant : « Tutoie les visiteurs et propose un appel découverte ».

Vous pouvez enregistrer vos propres modèles dans Paramètres, Modèles, pour les réutiliser sur d'autres corpus. Modifier un modèle ne change pas les corpus qui l'utilisent déjà.

Les changements de comportement s'appliquent aux réponses suivantes, widget en ligne compris.

## Dans quelles langues Corpus.ai répond-il ?

Un corpus Corpus.ai qui répond à partir de documents répond dans la langue du dernier message de la personne : en anglais à une question en anglais, en espagnol à une question en espagnol. Les noms de produits, les références et les prix restent écrits comme dans vos documents.

Vous pouvez imposer une langue dans l'onglet Réglages, sous-onglet Comportement, par exemple « Réponds toujours en français ».

L'application Corpus.ai, les boutons du widget et les mentions affichées aux visiteurs sont en français. Corpus.ai est conçu d'abord pour des contenus en français.

Exemple : une agence de voyage dont le catalogue est en français peut répondre en anglais à un touriste, en reprenant les noms des circuits tels qu'ils figurent dans ses fiches.
