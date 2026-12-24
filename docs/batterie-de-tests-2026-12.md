# Batterie de tests : décembre 2026 (à jour du 23 décembre, fin de journée)

À dérouler à ton rythme, puis un retour groupé. Pour chaque test : ✅ OK,
❌ KO (avec ce que tu as vu), ou ➖ pas testé. Les numéros servent à me
répondre (« B7 KO : … »). Les tests déjà validés sont marqués ✅ avec la date.

Application : https://rag-sass-seven.vercel.app. Corpus de test : **Carrefour
voyage** (≈ 103 offres, conditions de vente, FAQ, guide des saisons) et
**Point P** (≈ 104 produits, 5 guides), à ne jamais montrer en public (fiches de sites tiers et vraies marques ; ils sont réglés « public » en ce moment).
Démos publiques : **Démo voyage** (Escales Lumière) et **Démo matériaux**
(Comptoir Verdel), catalogues inventés, visibles sur `/demos`. Widget client :
**MonAcompagnateur**.

Point P garde le comportement « matériaux » à posture de conseiller-vendeur
appliqué pour test le 22/12 (choix du fondateur) ; ancien texte : version sans
la section « Posture de conseiller-vendeur », style « précis et sobre ».

---

## A. Préparation : faite

| # | Action | État |
|---|---|---|
| A1 | Worker d'import reconstruit sur le VPS (`git pull`, puis `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build worker`) | ✅ 2026-12-15, refait le 2026-12-22 (compte rendu de qualité P3.20, flux XML, colonnes mixtes, palier Pro), puis le soir même (corrections de l'audit : fichiers d'import supprimés, recalcul des critères des gros catalogues). À refaire à chaque changement du moteur de catalogue (`lib/catalog`, `lib/rag`) : le worker embarque sa propre copie du code |
| A2 | Mémoire du VPS pour la lecture des fiches techniques PDF (docling) | Reporté avec la phase 4 ; à reprendre au passage du VPS en France |

Migrations appliquées en prod : 0055 à 0069 (corbeille des conversations et
des documents, dictée, prospects, durcissement des accès, fiches produit,
modèles de catalogue : 0069 appliquée par Claude le 2026-12-23 et vérifiée).

| # | Action | État |
|---|---|---|
| A3 | Service OCR passé en Node 24 (2026-12-23) : sur le VPS, `git pull` puis `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build ocr` ; ensuite ajouter un PDF scanné ou une photo d'étiquette dans un corpus | ➖ à faire par toi : le document passe « indexé » et « Ce que le corpus a lu » montre le texte de l'image |
| A4 | Worker à reconstruire après la lecture des pages produit (P3.23, J28) | ➖ à faire par toi, même commande que A1 |
| A5 | Worker à reconstruire pour l'import direct des boutiques Shopify et WooCommerce (P3.22, J34, aucune migration) ; une seule reconstruction suffit pour A4 et A5 si elle est faite après le push | ➖ à faire par toi, même commande que A1 |
| A6 | Surveillance (P6.16, J35) : migration `0072_service_heartbeats.sql` appliquée par Claude le 2026-12-23 ; reconstruire le worker (la même reconstruction que A4 et A5), puis créer le moniteur externe sur `/api/health` (`docs/deployment.md`, section 13) et vérifier que `PRODUCT_OWNER_EMAIL` est posée sur Vercel | ➖ à faire par toi (ou migration par Claude sur ton feu vert) |
| A7 | Sauvegardes (P6.17, J36) : variables `SUPABASE_DB_URL` et `BACKUP_S3_*` (plus `BACKUP_ENCRYPTION_PASSWORD`) dans `.env.prod`, puis `up -d elasticsearch` (redémarrage d'une minute, sans perte), `build backup`, `run --rm backup once`, `run --rm backup verify`, `up -d backup` (`docs/deployment.md`, section 14 ; commandes complètes dans la liste du fondateur de `docs/roadmap-v2.md`) | ➖ à faire par toi |

**Légende des tests faits par Claude le 2026-12-23** : « (Claude) » = vérifié
sans navigateur, par un visiteur simulé sur l'API publique de la prod, par
MCP, par requête en base ou en lisant les pages servies. Ce qui demande un
écran, un email reçu, Stripe ou un compte connecté reste marqué « à faire par
toi ».

---

## B. Widget public (site du client MonAcompagnateur)

| # | Étapes | Attendu |
|---|---|---|
| B1 | Poser « capitale du Pérou ? » | ✅ 2026-12-15 |
| B2 | Poser « Qui a gagné la coupe du monde 2018 ? », puis « Combien font 17 x 23 ? », puis « Écris-moi un poème » | ✅ 2026-12-15 |
| B3 | Poser une vraie question (« Vous intervenez à Mérignac ? ») | ✅ 2026-12-15 |
| B4 | Regarder sous une réponse | ✅ 2026-12-15 |
| B5 | Regarder la fin d'une réponse | ✅ 2026-12-15 |
| B6 | Envoyer un fichier (PDF ou image) depuis le widget, puis demander « que dit mon document ? » | ✅ 2026-12-15, le bot lit le fichier. **Mais** il a décrit une capture d'écran sans rapport avec l'activité : décision 1 en bas (prise le 22/12), à revérifier avec J25 |
| B7 | Après B6, reposer « capitale du Pérou ? » dans la même conversation | ✅ 2026-12-15 (testé sur la démo voyage) : refus les deux fois ; la seconde réponse cite Lima comme étape du circuit Pérou du catalogue, ce qui est une info produit et pas une réponse de culture générale |
| B8 | Dans la même conversation que B6 (où un fichier a été envoyé), demander à être recontacté (nom + téléphone) ; adresse de notification du corpus renseignée au préalable | Email de notification reçu, avec le fichier envoyé en B6 joint à l'email ; le prospect apparaît en tête de l'onglet « Leads et intégrations » |
| B9 | Apparence (logo, nom, message d'accueil, questions suggérées) réglée dans le dashboard | ✅ 2026-12-15 |
| B10 | Webhook « nouveau lead » : ouvrir https://webhook.site (gratuit, sans compte, rien à installer), copier « Your unique URL », la coller dans l'onglet « Leads et intégrations » > webhook, refaire B8 | Une requête apparaît dans la colonne de gauche de webhook.site, avec le nom et le téléphone du prospect |

---

## C. Conversations du dashboard (corbeille, sélection, filtres)

Corpus MonAcompagnateur > onglet des conversations.

| # | Étapes | Attendu |
|---|---|---|
| C1 | Cliquer « Corbeille » sur une conversation | ✅ 2026-12-15 |
| C2 | Ouvrir l'onglet « Corbeille » | ✅ 2026-12-15 |
| C3 | « Restaurer » | ✅ 2026-12-15 |
| C4 | Cocher 3 conversations, puis « Mettre à la corbeille (3) » | ✅ 2026-12-15 |
| C5 | « Tout sélectionner » | ✅ 2026-12-15 |
| C6 | Filtres « Visiteurs / Équipe » et « 7 / 30 derniers jours », recherche | ✅ 2026-12-15 |
| C7 | Dans la corbeille : cocher, « Supprimer définitivement (N) » | ✅ 2026-12-15 |
| C8 | Statistiques du corpus après C1 | ✅ 2026-12-15 |
| C9 | Côté widget : mettre à la corbeille la conversation en cours depuis le dashboard, puis écrire à nouveau dans le widget (même onglet) | Le message part dans une nouvelle conversation, la conversation à la corbeille n'est pas complétée |

---

## D. Catalogue : import, réimport, produits

Corpus de test conseillé : un **nouveau corpus de type Catalogue** pour ne pas
abîmer Point P. Créer un corpus Catalogue demande le palier Pro ou plus
(depuis le 22/12). Fichiers : `test-data/catalogues/`.

| # | Étapes | Attendu |
|---|---|---|
| D1 | Importer un CSV dans un corpus sans champs | Écran « Champs proposés » avec des exemples de valeurs tirés du fichier ; corriger un champ puis « Confirmer et importer » ; import terminé avec le compte rendu |
| D2 | Réimporter le **même** fichier | « N inchangés », rien d'ajouté |
| D3 | Supprimer une ligne du CSV, cocher « Retirer du corpus les produits absents du fichier », réimporter | « 1 retirés car absents du fichier » ; le produit n'est plus dans la liste ni dans les réponses |
| D4 | Même chose **sans** cocher la case | Le produit absent reste |
| D5 | Ajouter une colonne nouvelle au CSV (ex. « Usage »), réimporter | Encadré « Colonnes nouvelles dans ce fichier : Usage » ; « Ajouter ces critères » l'ajoute aux critères |
| D6 | Ajouter une ligne sans nom au CSV, réimporter | « 1 lignes sans nom ignorées », pas « en échec » |
| D7 | Lancer un gros import et cliquer « Annuler » pendant le traitement | L'import s'arrête, compte rendu « annulé après N produits » |
| D8 | Liste des produits : chercher « plaque » | Seuls les produits dont le nom contient « plaque » |
| D9 | Catalogue de plus de 200 produits | « Page 1 sur N », liens « Suivants » / « Précédents » |
| D10 | Importer un CSV avec une colonne « Image » (adresse d'image) et une colonne « Lien » | Les deux colonnes ne sont pas proposées comme critères de recherche ; elles servent aux fiches produit du widget (voir I9) |

---

## E. Qualité des réponses du catalogue

Poser dans le widget ou le chat du corpus. Les réponses exactes attendues sont
vérifiées contre les fichiers de `test-data/`.

**Carrefour voyage**

| # | Question | Attendu |
|---|---|---|
| E1 | « Qu'est-ce qui part le 13 février 2027 au départ de Paris pour moins de 1 500 € ? » | ✅ 2026-12-15 (testé par Claude) |
| E2 | « Qu'est-ce qui part en avril 2027 ? » | ✅ 2026-12-15 (testé par Claude) |
| E3 | « Une croisière en Asie ? » | ✅ 2026-12-15 (testé par Claude) : dit qu'il n'y a pas de croisière ; propose la nuit en baie d'Halong et une excursion en bateau en précisant que ce ne sont pas des croisières |
| E4 | « Le circuit le moins cher en Asie ? » | ✅ 2026-12-16 (Claude, après correction) : Istanbul signalé, puis Rajasthan et Jordanie à égalité à 1 390 € |
| E5 | « Combien de voyages avez-vous en Asie ? » | ✅ 2026-12-15 (testé par Claude) : 23 fiches dont 17 voyages et 6 excursions ou options. Remarque : il écrit « Les 8 premières offres sont présentées » sans en lister aucune |
| E6 | « Si j'annule 20 jours avant, combien je perds ? » | ✅ 2026-12-15 (testé par Claude) : 50 % ; signale en plus un écart entre la fiche assurance (4,5 %) et les CGV (3,5 %), présent dans les données de test |
| E7 | « Do you have any trips to Japan in February? » | ✅ 2026-12-15 (testé par Claude). Remarque : prix et durée restent en français dans la réponse anglaise |
| E7 bis | Conversation en 3 messages : « 2 000 €, 14 jours, Lyon ou Paris, mi-février », puis « je ne suis pas bloqué sur les dates », puis « je ne veux pas de pension complète, je veux être libre, pas forcément au Vietnam » | ✅ 2026-12-15 (testé par Claude) : 8 offres en logement seul ou petit déjeuner (Mexique, Floride, Bali, Québec, Açores…), sans Vietnam ni pension. Remarque : phrase maladroite « Une neuvième alternative a été recensée, mais je ne l'ai pas retrouvée » |

**Point P**

| # | Question | Attendu |
|---|---|---|
| E8 | « Quels matériaux pour monter une cloison ? » | ✅ 2026-12-15 (testé par Claude) |
| E9 | « Combien coûtent 12 plaques BA13 hydrofuges et 2 sacs d'enduit à joint prise 2 h ? » | ✅ 2026-12-15 (testé par Claude) |
| E10 | « commande cloison 5m2 » | ✅ 2026-12-15 (testé par Claude) |
| E11 | « Le produit le moins cher du catalogue ? » | ✅ 2026-12-15 : répond « Tuile terre cuite plate ardoisée, 0,62 € HT la pièce », sans signaler les unités différentes ; jugé suffisant par toi (il répond à la demande) |
| E12 | « Livrez-vous à Rennes ? » | ✅ 2026-12-15 (testé par Claude) : livraison gratuite dans 30 km dès 500 € HT, sur devis au-delà, avec téléphone et email |
| E13 | « Quel isolant pour le confort d'été sous une toiture ? » | ✅ 2026-12-15 (testé par Claude) : fibre de bois et ouate de cellulose, tirées des fiches produit |

---

**Conversations libres** : en plus des questions ci-dessus, discute avec les
bots comme un client qui ne connaît rien (fautes, changements d'avis,
« trop cher », « pas ça »). Les scénarios que je rejoue moi-même sont dans
`eval/catalog/conversations-naives.md` ; note toute réponse qui n'écoute pas
ce que tu viens de dire.

---

## F. Import de site

| # | Étapes | Attendu |
|---|---|---|
| F1 | « Scanner tout le site » sur un site dont le `robots.txt` interdit une partie (ex. `/panier`, `/compte`) | Les pages interdites ne sont pas proposées |
| F2 | Importer une page produit d'un site marchand qui déclare ses données produit (la plupart des boutiques Shopify, WooCommerce, PrestaShop) | La page commence par « Prix », « Disponibilité », « Référence » dans « Voir les segments » ; une question « moins de X € » la retrouve si le corpus a ces champs |
| F3 | Sur une page web indexée, cliquer « Actualiser » | Réindexée seulement si le contenu a changé |

---

## G. Autres écrans

| # | Étapes | Attendu |
|---|---|---|
| G1 | Naviguer partout (corpus, documents, réglages, actions, bibliothèque) | Pas d'erreur, onglets réactifs, squelettes de chargement |
| G2 | Actions > « Terminées » > « Supprimer les N actions terminées » | Une confirmation, liste vidée |
| G3 | Corpus « Analyse » avec plusieurs relevés : demander un total ou une comparaison | Total juste ; bouton « Enregistrer ce tableau dans la Bibliothèque » sous un tableau ; documents non lus nommés |

---

## H. Lot du 2026-12-14 (corbeille des documents, offres, import de site, audit)

| # | Étapes | Attendu |
|---|---|---|
| H1 | Un corpus > Connaissances : « Supprimer » sur un document | Confirmation « Mettre à la corbeille » ; le document quitte la liste ; section « Corbeille (1) » en bas de l'onglet, avec la date de suppression définitive (dans 30 jours) |
| H2 | Poser au corpus une question à laquelle seul ce document répondait | Le corpus ne le cite plus (pas trouvé) |
| H3 | Corbeille : cocher le document > « Restaurer » | Message « 1 document restauré, en cours de relecture » ; il revient dans la liste, statut « en cours » puis « indexé » ; la question de H2 retrouve la réponse |
| H4 | Sélectionner plusieurs documents > « Supprimer la sélection », puis dans la corbeille « Supprimer définitivement » | Une seule confirmation à chaque fois ; ils disparaissent de la corbeille et ne sont plus restaurables |
| H5 | Une page web à la corbeille puis restaurée | Revient indexée, relue en ligne (« page vérifiée le » du jour) |
| H6 | Depuis Claude ou Cursor (MCP) : « supprime le document X » | ✅ 2026-12-15 (testé par Claude) : « mis à la corbeille du corpus Perso : restaurable 30 jours », présent dans la corbeille en base |
| H7 | Accueil (page publique) > Tarifs, puis Paramètres > Abonnement | Page d'accueil ✅ 2026-12-15 (Claude) : prix sans HT, « TVA non applicable, art. 293 B du CGI », Métier à partir de 199 €, sur devis, environ 12 questions. ✅ 2026-12-23 (Claude) : Solo « 1 corpus : votre site, votre FAQ ou vos documents » en ligne. Reste à faire par toi : Paramètres > Abonnement (connexion requise), mêmes prix et mentions |
| H8 | Pages légales > CGV, section 3 | ✅ 2026-12-15 (testé par Claude) sur /legal/cgu : Métier « À partir de 199 € / mois ; sur devis pour une demande sur mesure », TVA non applicable |
| H9 | Avec un compte Gratuit : un corpus public > Capacités | Agenda et outils du corpus marqués « Dès Solo » ; CRM et lecture des fichiers reçus « Dès PME » |
| H10 | Connaissances > ajouter une URL, cocher « Tout le site », indiquer « /produits » (ou un chemin réel du site) | Seules les pages sous ce chemin sont listées ; « Tout cocher » marche ; plus de 30 pages possibles |
| H11 | Ajouter une vingtaine de pages d'un coup | Ajout « 10/20 », pause pendant la lecture de la première vague, puis la seconde ; toutes indexées à la fin |
| H12 | Stripe (mode test) : résilier un abonnement Solo depuis « Gérer mon abonnement », attendre la fin de période ou annuler immédiatement dans le tableau de bord Stripe | L'organisation repasse au palier Gratuit, plus en Solo |
| H13 | Page d'accueil ou tableau de bord : ouvrir la bulle de support en bas à droite | Nom et logo du corpus de support en en-tête, message d'accueil et questions suggérées, comme dans le test de l'onglet Utiliser |
| H14 | Visite guidée, étape « Testez les réponses » | Le message d'accueil et les suggestions du corpus choisi s'affichent |
| H15 | Sur un vrai site client (widget installé) : demander à être recontacté, donner un email, accepter | L'onglet « Leads et intégrations » du corpus montre en tête « Rappel demandé » avec l'email et le résumé |
| H16 | Même chose avec la qualification activée : décrire un projet concret | Ligne « Prospect chaud / tiède / froid » dans la liste ; un essai depuis l'onglet Utiliser n'ajoute rien |
| H17 | Corpus de support > Paramètres > Type de corpus : passer à « Site et FAQ », puis « Personnaliser » les sections affichées | Le type change sans message d'erreur, les onglets suivent ; les sections choisies sont enregistrées |
| H18 | Un corpus public > Widget | Section « Code d'intégration » avec l'identifiant de ce corpus ; « Copier » met le code dans le presse-papiers |
| H19 | Corpus public avec agenda connecté et fichiers des visiteurs activés > Utiliser > Tester : demander un rendez-vous, joindre un PDF | Le test propose le créneau comme le widget ; le bouton trombone envoie le fichier ; au palier PME, le corpus en lit le contenu |
| H20 | Même test : « capitale du Pérou ? » | Refus poli, comme sur le widget. ✅ 2026-12-23 (Claude, MonAcompagnateur par MCP, même règle que l'onglet Tester) : « je ne peux donc pas répondre à cette question de culture générale » |
| H21 | Compte Gratuit : Bibliothèque > Générés ; Capacités d'un corpus privé | Sans objet depuis le 22/12 (documents générés retirés du menu, `05de3da`), décision en attente |
| H22 | Corpus privé PME > Connaissances > Enregistrements : « Importer un fichier audio » (mp3 ou m4a court) | Fichier transcrit puis ajouté aux connaissances |
| H23 | Paramètres d'un corpus public de type « Documents internes » | Avertissement sous Visibilité invitant à choisir « Site et FAQ » ou à le rendre privé |
| H24 | Stripe (mode test) : carte refusée au renouvellement | Bandeau rouge en haut du tableau de bord ; abonnement finalement impayé → palier Gratuit |
| H25 | Créer un corpus, ajouter un fichier, importer un catalogue, ajouter une page web, inviter un membre, changer son rôle, annuler un email programmé | Tout fonctionne comme avant (vérifie que le durcissement des accès de la migration 0061 ne bloque rien) |
| H26 | Qualification activée (onglet « Leads et intégrations ») : dans le widget, décrire un projet concret et décidé (« on veut réserver vite, budget 6 000 € ») | Remplacé par J6 (corrigé deux fois le 21/12 : plus aucun mail chaud sans email ni téléphone) : voir J6 |
| H27 | Même chose avec une simple question de prix (« combien pour 2 adultes et un enfant ? ») | Pas de demande de coordonnées (voulu pour un prospect tiède ou froid) ; mail « Lead qualifié (tiède) » avec « Coordonnées : (aucune) ». ✅ 2026-12-15 (mail reçu par toi) |
| H28 | Une réponse qui déclenche un outil (qualification, demande de rappel) | Le texte de la réponse n'apparaît qu'une fois. ✅ 2026-12-16 (Claude, après correction ; écrit deux fois le 15/12) |
| H29 | Démo voyage, budget 6 000 € à deux donné, puis « le circuit des temples aux Alpes nous plaît » | ✅ 2026-12-21 (Claude) : circuit retrouvé, 7 380 € pour deux, « dépasse votre budget de 1 380 € », budget pas redemandé, plus de digression sur « Ski aux Arcs ». Remarque : la fin propose d'affiner « avec un budget maximal de 6 000 € », déjà donné |

---

## I. Démos publiques (/demos)

Deux corpus remplis avec des catalogues **inventés** (Escales Lumière, agence
de voyage ; Comptoir Verdel, négoce de matériaux), pour qu'un prospect essaie
le widget sans créer de compte. Chaque produit a sa page (`/demos/escales-lumiere/…`,
`/demos/comptoir-verdel/…`) et une illustration générée. Création et
réglages faits le 2026-12-15 (anciens I1 à I5).

| # | Étapes | Attendu |
|---|---|---|
| I6 | Page d'accueil > « Voir les démos » (ou /demos) | Contenu ✅ 2026-12-15 (Claude) : les deux noms et les questions suggérées sont dans la page, la bulle de support est désactivée sur /demos dans le code. Reste à voir : le rendu à l'écran |
| I7 | Dans chaque démo, cliquer les quatre questions suggérées | ✅ 2026-12-15 (testé par Claude) : les 8 questions répondent juste (cloison 246,40 € HT vérifié, Majorque 3 052 € avec la réduction enfant du guide). Remarque : « séjour au soleil en juillet » propose aussi la Norvège et un safari au Kenya, avec une mise en garde |
| I8 | Démo voyage : « je veux réserver le Japon » ; démo matériaux : « je commande 10 plaques » | ✅ 2026-12-15 (testé par Claude) : les deux démos expliquent qu'on ne peut ni réserver ni commander |
| I9 | /demos : « Un circuit en Asie à moins de 2 000 € en février ? » | Données ✅ 2026-12-15 (Claude) : trois cartes Thaïlande, Rajasthan, Sri Lanka avec illustration, prix, disponibilité, lien vers la fiche ; ouverture dans un nouvel onglet prévue dans le code. Reste à voir : le rendu des cartes |
| I10 | /demos et une page produit (`/demos/escales-lumiere/EL-THA-01`), sur ordinateur et sur mobile | Le même menu que l'accueil (Métiers, Fonctionnement, Sécurité, Tarifs, Démos en blanc, Se connecter, Essayer gratuitement ; « Ouvrir mon espace » si connecté), qui reste en haut au défilement ; Métiers ou Tarifs ramène à la section de l'accueil, le logo à l'accueil ; plus de lien « Retour » séparé. En-tête fixe validé par toi le 2026-12-21 ; menu complet refait le même jour, à revoir |
| I11 | Un corpus public d'une organisation PME > Widget > décocher « Afficher les fiches produit », reposer une question | Plus de cartes ; recocher les fait revenir |
| I12 | Même onglet avec une organisation Pro (catalogue permis, fiches produit non) | Interrupteur grisé, « Inclus à partir du palier PME » |

---

## J. Lot du 2026-12-21 (chat, dictée, démos, accueil)

| # | Étapes | Attendu |
|---|---|---|
| J1 | Ouvrir le widget ou le chat de l'app sur un corpus où une conversation existe déjà | Trois points le temps du chargement, puis l'ancienne conversation, sans voir passer l'accueil ni les suggestions. ✅ 2026-12-21 (toi) |
| J2 | Micro, parler, puis carré ; relancer et cliquer « Envoyer » pendant la dictée | Le texte s'écrit au fil de la parole ; le carré le garde dans le champ ; « Envoyer » arrête la dictée et envoie la question. ✅ 2026-12-21 (toi) |
| J3 | Démo voyage puis Démo matériaux > Installer > Apparence | Nom du bot, message d'accueil et 4 questions suggérées remplis (ils étaient écrits en dur dans le code, donc vides ici). Valeurs en base vérifiées par Claude le 2026-12-21, reste à voir l'écran (à faire par toi) |
| J4 | Modifier le message d'accueil de Démo voyage, attendre une minute, recharger /demos | Le nouveau message s'affiche sur /demos ; remettre l'ancien ensuite. ✅ 2026-12-23 (Claude) : message modifié par MCP, présent dans /demos 75 s après, message d'origine remis |
| J5 | Accueil du dashboard avec 6 corpus | Les 6 apparaissent. Avec plus de 6, le lien affiche « Voir les N corpus » |
| J6 | Refaire H26 dans /demos, Démo voyage, nouvelle conversation : projet concret et décidé, puis « on prend la première » sans répondre à la question des coordonnées, puis donner son email | Aucun mail tant que l'email n'est pas écrit (jamais « demandées, non données ») ; dès le message avec l'email, un seul mail « Lead qualifié (Chaud) » avec le résumé et l'email ; le bot remercie sans redemander de confirmation ; le lead apparaît dans « Leads et intégrations » avec l'email. ❌ en partie, 2026-12-23 (Claude, visiteur simulé sur l'API publique de la démo voyage, conversation a069350b) : le bot demande bien les coordonnées aux tours 1 et 2 et aucun mail « demandées, non données » ne part ✅ ; mais une fois l'email donné, il ne transmet pas le prospect qualifié : il propose « Je préviens notre équipe par email, c'est bon pour vous ? », et après « oui » enregistre une **demande de rappel** (mail de rappel avec l'email, reçu par toi à 11 h 30) au lieu d'un « Lead qualifié (Chaud) ». Le propriétaire a bien les coordonnées, mais sans le score. Corrigé le 2026-12-23 : la consigne seule (`319e4ff`) ne suffisait pas (un essai sans aucun lead, un autre avec une confirmation de trop) ; désormais l'outil de qualification est imposé au modèle quand le visiteur écrit ses coordonnées après la question du bot (`c7566d4`) et l'outil de rappel est retiré ce tour-là (`605839d`). ✅ 2026-12-23 (Claude, visiteur simulé, conversation d1654866) : « Lead qualifié », score chaud, avec l'email, le bot remercie sans redemander de confirmation ; mail « Lead qualifié (Chaud) » attendu chez toi vers 12 h 02 pour test.j6d@exemple.fr |
| J7 | /demos : poser une question dans une démo, puis « + Nouvelle conversation » en haut à droite du widget | Le message d'accueil et les 4 questions suggérées reviennent ; la question suivante part sans le contexte de la précédente. Le bouton n'apparaît qu'une fois la conversation commencée, et seulement sur /demos |
| J8 | Widget public (site client ou /demos) : poser une question, puis revenir sur la page plus de 24 h après sans rien écrire entre-temps | Accueil et questions suggérées, conversation neuve ; l'ancienne reste visible dans les conversations du dashboard. Avant 24 h, la conversation en cours est rouverte comme avant. Le chat de l'application n'est pas concerné |
| J9 | /demos : sous chaque démo, « Voir les réglages et le catalogue de ce bot » (bouton présent deux fois dans la page servie, Claude 2026-12-23 ; le contenu de la fenêtre est à voir par toi) | Fenêtre en lecture seule avec 4 onglets : Catalogue (produits par type ou famille, avec prix, clic = fiche produit dans un nouvel onglet, puis documents rédigés), Comportement (le pré-prompt), Critères de recherche (tableau), Options (activé / désactivé). Rien n'y est modifiable ; Échap ou la croix ferme |
| J10 | Démo matériaux : « isoler des combles de 20 m2 » ; démo voyage : « au soleil en juillet avec nos deux enfants de 6 et 10 ans, depuis Paris » | Une solution conseillée et pourquoi, un panier complet chiffré (accessoires, location, total HT et TTC ; total famille avec réduction enfant), une ou deux alternatives chiffrées en une ligne, une question pour avancer. Comportements réécrits le 2026-12-21, vérifiés par Claude sur ces deux questions. ✅ 2026-12-23 (Claude, démo matériaux, « combles perdus de 20 m² ») : solution conseillée et pourquoi, panier 5 sacs et souffleuse, 167,50 € HT et 201,00 € TTC, alternative ouate chiffrée, question pour avancer |
| J11 | Sous une réponse qui cite un produit en rupture | Les cartes suivent l'ordre de la réponse (le produit conseillé d'abord) ; le produit en rupture en dernier. En partie ✅ 2026-12-23 (Claude) : cartes dans l'ordre de la réponse (laine de verre conseillée, puis ouate) ; aucun produit en rupture dans cette réponse, le cas rupture reste à voir |
| J12 | Sur le site MonAcompagnateur (widget installé), en navigation privée : attendre 2 secondes sans rien faire | Bulle « Une question ? Je vous réponds tout de suite. » à gauche du bouton ; un clic dessus ouvre le chat ; la croix la ferme ; recharger la page : elle ne revient pas (7 jours) |
| J13 | Corpus MonAcompagnateur > Widget > « Invitation à écrire » : changer le texte, enregistrer, puis rouvrir le site en navigation privée ; ensuite décocher l'interrupteur | Le nouveau texte s'affiche dans la bulle (aperçu identique dans l'onglet) ; décoché, plus aucune bulle |
| J14 | Ouvrir le chat une fois, le fermer, recharger la page | Plus de bulle pour ce visiteur |
| J15 | Ouvrir le site du client avec ?corpus_teaser=1 à la fin de l'adresse (ex. https://votreaccompagnateur.fr/?corpus_teaser=1), même après avoir déjà utilisé le chat | La bulle apparaît au bout de 1,5 seconde à chaque chargement ; au chargement de la page, plus de carré blanc autour du bouton |
| J16 | Catalogue > Critères de recherche : sous un critère de type liste, « Aider le bot à comprendre les questions sur … (facultatif) » | Une explication, « Comment vos clients le disent » avec un exemple tiré des vraies valeurs du critère, « Valeurs qui ne sont pas des produits » avec les valeurs du critère en pastilles cliquables (un clic coche, un second décoche), puis enregistrer : le réglage est gardé |
| J17 | Depuis Claude ou Cursor avec une clé MCP qui a le droit d'ajout : « Crée une action : relancer le devis Dupont vendredi, rappel la veille », puis « liste mes actions », puis « termine cette action » (droit de modification) | L'action apparaît dans la page Actions avec la bonne échéance et le rappel ; la liste la montre avec son task_id ; terminée, elle passe dans « Terminées ». La veille, l'email de rappel arrive à la personne qui a créé la clé. ✅ 2026-12-23 (Claude, par MCP) : action « [Test J17] » créée (26/12 10 h, rappel la veille), listée avec son task_id, terminée puis présente dans « Terminées » ; l'email de rappel n'a pas pu être vérifié (action terminée avant la veille) |
| J18 | Avec une clé MCP qui a le droit de configuration : faire changer par Claude le message d'accueil d'un corpus (set_settings), puis Connecteurs > « Journal des modifications par MCP » > « Restaurer l'ancienne version » | L'écriture figure dans le journal (date, clé, « Réglages modifiés », corpus, nom du réglage) ; après restauration, l'ancien message d'accueil revient dans le widget et la ligne indique « Restaurée le … ». En partie ✅ 2026-12-23 (Claude) : écriture set_settings au journal (outil, corpus, « welcome_message », ancienne valeur gardée) ; le bouton « Restaurer » est à essayer par toi |
| J19 | Importer `test-data/catalogues/materiaux-plaquiste-negoce-du-bocage.csv` dans un corpus Catalogue de test, après avoir vidé le prix d'une ligne et dupliqué une autre ; puis réimporter le catalogue Lire et Créer | Sous l'import terminé, « Qualité de votre fichier » : le produit sans prix (avec son numéro de ligne), le doublon, la correction conseillée ; sans défaut, « rien à signaler ». Lire et Créer reçoit son compte rendu au réimport. Depuis Claude, get_import_status donne le même compte rendu. ➖ Aucun import depuis le 21/12 (avant la reconstruction du worker) : à faire par toi |
| J20 | Paramètres > Abonnement et page Documents : espace de stockage utilisé | Même valeur qu'avant (calculée désormais en base) ; ajouter un document ou lancer un import marche comme avant. Fonction en base ✅ 2026-12-23 (Claude) : org_storage_bytes répond (717 731 octets pour l'organisation des démos) ; l'écran est à voir par toi |
| J21 | Importer un petit catalogue (`test-data/catalogues/qualite/quincaillerie-propre.csv`), puis regarder l'espace utilisé | L'espace n'augmente pas du fichier d'import une fois l'import fini (le fichier est supprimé). ➖ à faire par toi (aucun import depuis le correctif ; 2 anciens fichiers d'import antérieurs restent dans le stockage) |
| J22 | Créer une organisation de plus (menu des organisations) quand vous en possédez déjà 5 | Message « Vous possédez déjà 5 organisations : supprimez-en une avant d'en créer une autre. » Règle en base ✅ 2026-12-23 (Claude : la fonction create_organization de prod contient ce contrôle) ; l'écran est à voir par toi |
| J23 | Catalogue de plus de 5 000 produits (Lire et Créer) : modifier un critère et enregistrer | « Les critères de N documents se recalculent en arrière-plan » ; une ligne « Recalcul des critères : X documents sur N » dans la liste des imports, puis « terminé » (travailleur reconstruit) |
| J24 | Widget : poser plus de 20 questions en une minute depuis le même ordinateur | Message « Trop de requêtes, réessayez dans un instant ». ✅ 2026-12-23 (Claude, 22 requêtes sur l'API publique avec un identifiant de corpus inventé, sans crédit consommé) : 20 acceptées par le limiteur, 429 à la 21e et à la 22e |
| J25 | Un corpus public PME ou Métier avec « Le widget lit les fichiers envoyés » activé : envoyer dans le widget une capture d'écran sans rapport (un autre site), demander « que vois-tu ? » ; puis un document lié à l'activité (devis, facture, plan) avec une vraie question | Sans rapport : refus en une phrase, rien du contenu décrit. Lié à l'activité : réponse tirée du fichier. Sur MonAcompagnateur (lecture désactivée le 22/12), le fichier est reçu mais pas lu |
| J26 | Barre de recherche (G2) : onglet Installer d’un corpus Catalogue PME ou Métier, section « Barre de recherche », copier le code (ajouter `data-primary-color` et `data-placeholder`) et le coller dans une page HTML de test hébergée sur un domaine listé dans les sites autorisés, au milieu d’autres contenus. Chercher « isolant biosourcé en stock », puis affiner (« le moins cher »), puis « Nouvelle recherche ». Ensuite, retirer ce domaine des sites autorisés (ou ouvrir la même page depuis un autre domaine) et recharger | Champ pleine largeur à l’endroit du code, texte indicatif et couleur appliqués, exemples de recherche (questions proposées) sous le champ vide ; réponse sous le champ avec les cartes produit en grille, la barre s’agrandit sans ascenseur interne et pousse la suite de la page ; « Affiner » garde le contexte et la recherche précédente reste consultable repliée ; « Nouvelle recherche » vide tout. Mention « Vous échangez avec un assistant IA » (et « Propulsé par Corpus.ai » au palier Gratuit ou Solo) ; correct sur téléphone ; la bulle, si présente sur la page, marche toujours. Domaine non autorisé : la barre ne s’affiche pas (cadre bloqué par le navigateur). En partie ✅ 2026-12-23 (Claude) : widget.js en ligne avec le mode search ; /embed/<id>?mode=search servi (champ « Rechercher un produit ou poser une question », mention IA) ; sur MonAcompagnateur, l'en-tête limite le cadre à https://www.votreaccompagnateur.fr (un autre site sera bloqué) ; les démos, sans site autorisé, s'affichent partout (voulu). Rendu, hauteur, cartes en grille et mobile : à faire par toi |
| J27 | Modèles de catalogue (P3.21), après la migration 0069 : en administrateur d’une organisation Pro ou plus, dans les critères de recherche d’un corpus Catalogue, ajouter un réglage « Comment vos clients le disent » et une valeur dans « Valeurs qui ne sont pas des produits », puis « Enregistrer comme modèle » avec un nom. Dans un autre corpus Catalogue, lancer un import : ouvrir « Partir d’un modèle ». Puis Paramètres, Modèles : modifier le modèle (nom, un critère retiré, ordre changé), revenir au menu. Enfin, se connecter avec un membre simple de la même organisation, puis avec une organisation Solo | Le modèle apparaît dans « Modèles de votre organisation », sous Catalogue, Voyage et Matériaux ; les champs détectés dans le fichier restent la première option choisie ; le choisir remplit les critères avec type, ordre et les deux réglages, sans les valeurs connues de l’ancien fichier (celles du nouveau fichier s’ajoutent à l’import). La modification se retrouve dans le menu ; le corpus d’origine garde ses critères. Membre simple : section visible, menu utilisable, ni bouton « Enregistrer comme modèle » ni Modifier ou Supprimer. Organisation Solo : ni section ni bouton. Migration 0069 appliquée et vérifiée ✅ 2026-12-23 (Claude : RLS active, 4 règles, seuls le nom et les champs modifiables) ; les écrans sont à faire par toi |
| J28 | Pages produits lues à l'import (P3.23). Prérequis : migration 0070 (appliquée le 2026-12-23), worker reconstruit (A4), corpus Catalogue Pro ou plus, fichier d'une vingtaine de produits avec une colonne lien vers de vraies pages d'une boutique. 1) Catalogue : cocher « Lire aussi la page de chaque produit sur votre site ». 2) Importer. 3) Ouvrir une fiche (« Ce que le corpus a lu »). 4) Poser une question filtrée par prix ou marque. 5) Mettre un lien en 404 et réimporter. 6) Réimporter le même fichier, puis modifier un produit et réimporter. 7) Regarder les crédits du mois. 8) Par MCP : import_catalog avec read_product_pages, puis get_import_status | 1) La case annonce la durée et « sans crédits ». 2) Bandeau « Lecture des pages produits : N sur M », puis le bilan (lues, complétées, illisibles). 3) Données du fichier d'abord, puis « D'après la page du produit sur votre site », sans menu, pied de page ni bandeau répétés, sans prix différent du fichier. 4) Même résultat qu'avant (les critères ne changent pas). 5) L'import se termine, la fiche garde ses données du fichier. 6) Même fichier : aucune page relue ; produit modifié : seule sa page relue. 7) Crédits inchangés. 8) Étape des pages visible. ➖ à faire par toi |
| J29 | Bot de support (bulle de l'accueil) : « Je suis au palier Gratuit, je peux importer mon catalogue ? Le widget affiche-t-il les photos ? » puis « Je peux remplacer la recherche de mon site par Corpus.ai ? » | ✅ 2026-12-23 (Claude, par MCP, après rechargement des 9 pages d'aide) : « catalogue à partir du Pro, photos à partir du PME » ; barre de recherche décrite avec l'onglet Installer, section Barre de recherche |
| J30 | Page publique Politique de confidentialité | ✅ 2026-12-23 (Claude, page servie) : Vercel et Resend dans les sous-traitants, comptes connectés, Canada avec décision d'adéquation, date du 23 décembre 2026 |
| J31 | Menu de gauche et page Aide > Documentation | « Modèles » (au lieu de « Modèles de comportement ») mène à la page qui réunit modèles de comportement et de catalogue ; la page Documentation n'a plus de sommaire en double à côté du sous-menu de la barre latérale ; textes d'onglets à jour (Installer, Réglages, puis Comportement). ➖ à faire par toi |
| J32 | Conversations d'un corpus : « Supprimer définitivement » une conversation depuis la corbeille (après le retrait de l'ancienne route de suppression unitaire le 2026-12-23) | Toujours possible, par les actions groupées comme en C7. ➖ à faire par toi |
| J33 | Mise à jour automatique du catalogue (P3.26). Prérequis : migration 0071 (appliquée le 2026-12-23), worker reconstruit, corpus Catalogue Pro ou plus. 1) Importer un catalogue par l'adresse d'un flux que tu peux modifier (fichier CSV ou XML servi par un site à toi). 2) Section Catalogue : régler « Mettre à jour le catalogue automatiquement » sur « Tous les jours ». 3) Changer le prix d'un produit dans la source. 4) Attendre le lendemain matin, ou lancer le cron à la main (Vercel > Settings > Cron Jobs > « Run » sur `/api/cron/refresh-sources`, ou `curl -H "Authorization: Bearer <CRON_SECRET>" https://<domaine de l'app>/api/cron/refresh-sources`). 5) Recharger la section Catalogue, puis poser au corpus une question sur ce prix. 6) Remplacer l'adresse du flux par une adresse cassée (ou couper le fichier) 3 jours de suite (ou 3 passages du cron, en remettant `last_sync_at` à vide entre deux, un passage par jour sinon). 7) Le lendemain du 3e échec, regarder la boîte mail et l'écran, puis cliquer « Relancer ». 8) Envoyer ensuite un fichier depuis l'ordinateur dans le même corpus. 9) Par MCP : get_settings sur ce corpus | 2) Le réglage s'affiche seulement après un import par adresse, avec le domaine du flux. 4) Une tâche d'import apparaît dans la liste des imports, sans confirmation des champs. 5) « Dernière mise à jour automatique : date, 0 ajoutés, 1 modifiés, 0 retirés » ; la réponse donne le nouveau prix. 6) Chaque jour, « échec » et sa raison, le catalogue garde ses produits. 7) Après le 3e échec : « En pause après 3 échecs consécutifs » ; un email « Mise à jour automatique du catalogue en pause » aux propriétaires et administrateurs, une seule fois, sans l'adresse du flux ; « Relancer » efface la pause. 8) Le réglage laisse place au texte « Le dernier import vient d'un fichier… » et le cron ne relit plus l'adresse. 9) Ligne « Mise à jour automatique du catalogue » avec l'état. ➖ à faire par toi (code testé par Vitest seulement, rien d'essayé en vrai) |
| J34 | Import direct d'une boutique Shopify ou WooCommerce par son adresse (P3.22). Prérequis : worker reconstruit (aucune migration), corpus Catalogue Pro ou plus, nouveau corpus sans champs réglés. 1) Section Catalogue : coller l'adresse d'une vraie boutique Shopify (page d'accueil, par exemple https://<boutique>.fr) dans le champ d'import par adresse, cliquer « Importer depuis l’adresse ». 2) Suivre le bandeau, confirmer les champs proposés. 3) Ouvrir trois fiches (dont un produit à plusieurs variantes et un produit en promotion), comparer avec la boutique. 4) Poser au corpus une question filtrée par prix et par taille ou couleur. 5) Refaire 1 à 4 avec une boutique WooCommerce. 6) Coller l'adresse d'une boutique WooCommerce dont la Store API est coupée (ou un site WordPress sans WooCommerce, ou une boutique PrestaShop). 7) Coller l'adresse d'un site vitrine ordinaire. 8) Coller directement une adresse en /products.json. 9) Réimporter la même boutique : aucun produit modifié. 10) Après la migration 0071, activer la mise à jour automatique sur la boutique et lancer le cron (comme J33) | 1) « Boutique Shopify détectée (domaine) » sous l'import, puis « lecture du catalogue en cours, N produits lus ». 2) Champs proposés : Prix, Disponibilité, options (Couleur, Taille…), Catégorie, Marque ; le nombre de produits est celui de la boutique (toutes les pages, pas 30 ni 250). 3) Une fiche par produit (pas par variante) : titre, lien /products/… qui ouvre la bonne fiche, image, description sans balise HTML, Prix (le plus bas), Prix maximum si les variantes diffèrent, Prix barré pour la promotion, Disponibilité, Variantes avec prix et stock, Référence (SKU). Prix Shopify sans devise. 4) Réponse cohérente avec la boutique. 5) « Boutique WooCommerce détectée » ; prix en euros convertis depuis les centimes (19,90 € et non 1990), lien = permalien de la fiche, attributs en colonnes. 6) Message clair : Store API coupée (proposer flux XML ou export CSV) ; PrestaShop : webservice à clé, flux ou export ; aucun import créé. 7) « Format non reconnu… ou l’adresse d’une boutique Shopify ou WooCommerce », aucun import créé. 8) Même résultat que 1 (toute la boutique, pas une page). 9) Tous inchangés. 10) Mise à jour automatique faite sur la boutique, « Dernière mise à jour automatique » renseignée. ➖ à faire par toi (code testé par Vitest avec des réponses simulées seulement, aucune vraie boutique lue) |
| J35 | Surveillance de la production (P6.16). Prérequis : A6 (migration 0072, worker reconstruit, moniteur externe créé). 1) Ouvrir `https://<adresse de l'app>/api/health` dans le navigateur. 2) Sur le VPS, arrêter le conteneur OCR : `docker stop rag-saas-ocr-prod`. 3) Rouvrir `/api/health`. 4) Attendre 5 à 10 minutes et regarder la boîte mail de l'adresse d'alerte du moniteur. 5) Relancer le conteneur : `docker start rag-saas-ocr-prod` (ou `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d`), attendre le contrôle suivant. 6) Dans Vercel > Logs, chercher `health.check_failed` | 1) Code 200, `{"ok":true,"checks":{"supabase":"ok","elasticsearch":"ok","ocr":"ok","worker":"ok","backup":"ok"}}`, rien d'autre (`backup` depuis P6.17). 3) Code 503 (onglet Réseau des outils du navigateur), `"ok":false` et `"ocr":"ko"`, les autres « ok » ; aucune adresse ni message d'erreur dans la réponse. 4) Email du moniteur « Down ». 5) `/api/health` revient à 200, email « Up ». 6) Une ligne `check: "ocr"`, `reason: "gateway"`, `status: 502` (ou `reason: "network"`), sans l'adresse du VPS. ➖ à faire par toi (code testé par Vitest avec des services simulés seulement, aucun vrai service appelé) |
| J36 | Sauvegardes et restauration d'essai (P6.17). Prérequis : A7. Sur le VPS, dans `~/rag-sass/rag-sass` : 1) `docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm backup once`. 2) `... run --rm backup verify` (même début de commande). 3) Noter le nom de l'instantané le plus récent (`auto-...`), puis `... run --rm backup restore-es <ce nom>`. 4) Comparer avec l'index en service : `docker exec rag-saas-es-prod sh -c 'curl -s -u "elastic:$ELASTIC_PASSWORD" "http://localhost:9200/_cat/indices?v&h=index,docs.count,store.size"'`. 5) Poser une question à un corpus connu dans l'application. 6) `... run --rm backup restore-es-cleanup`, puis refaire la commande du 4. 7) Ouvrir `/api/health`. 8) `du -sh backups/*` et la console du fournisseur S3 | 1) « Sauvegarde réussie. » 2) Une dernière réussite « il y a 0 min » ou presque ; au moins un instantané `SUCCESS` ; un dossier daté avec `public.dump` et `auth.dump` de taille non nulle ; les fichiers Storage comptés ; copie hors du VPS « configurée ; dernier envoi : réussi » (sinon « NON configurée » : A7 incomplet). 3) Une ligne `restored-documents_chunks-00000N : X segments`. 4) Le même nombre de documents que l'index en service (`documents_chunks-00000N`), ou un peu moins si des documents ont été ajoutés depuis l'instantané. 5) Réponse normale : l'application ne voit pas la copie (pas d'alias). 6) « Supprimés : restored-... » et la copie n'apparaît plus. 7) `"backup":"ok"`. 8) Des tailles cohérentes avec l'estimation de `deployment.md` ; dans le compartiment S3, `corpus-ai/current/` (noms illisibles si le chiffrement est activé). ➖ à faire par toi (code testé par Vitest avec disque temporaire et services simulés seulement : aucun Docker, aucun pg_dump, aucun Elasticsearch ni S3 réels) |
| J37 | Corpus Catalogue où plusieurs fiches portent le même nom (exemplaires ou versions différentes) : demander ce produit ; puis « Ce que le corpus a lu » sur une fiche ; puis, worker reconstruit, relancer le worker pendant un import et regarder le bilan | Le bot regroupe les fiches sous le même nom et dit ce qui les distingue (état, prix, référence) au lieu de lister deux fois « le même produit » ; les passages s'affichent sans l'en-tête « Document : » répété ; le bilan d'un import repris compte bien tous les produits créés (avant le 2026-12-23 il n'affichait que ceux du second passage, ex. 662 sur 3 528). ➖ à faire par toi |
| J38 | Inscription par email, confirmation du mot de passe (P6.19). 1) Se déconnecter, ouvrir `/signup`. 2) Remplir le nom de l'entreprise et l'email, deux mots de passe différents, « Créer le compte ». 3) Corriger pour deux mots de passe identiques, valider. 4) Revenir sur `/signup` et cliquer « Continuer avec Google » | 1) Quatre champs : Nom de l'entreprise, Email, Mot de passe, Confirmer le mot de passe. 2) Message rouge « Les deux mots de passe ne correspondent pas. », aucun compte créé, aucun email envoyé. 3) Écran « Vérifiez votre boîte mail » (ou arrivée directe sur l'accueil si la confirmation d'email est désactivée). 4) Connexion Google inchangée, aucun champ de mot de passe demandé. ➖ à faire par toi (règles testées par Vitest, écran non vu) |
| J39 | Nom de l'organisation demandé une seule fois (P6.20). Prérequis : une adresse email jamais inscrite. 1) `/signup` avec le nom « Test J39 », l'email et deux mots de passe identiques. 2) Cliquer le lien de l'email de confirmation. 3) Regarder l'accueil et le sélecteur d'organisation. 4) Se déconnecter, se reconnecter. 5) Inscription Google avec un compte jamais inscrit | 2) et 3) Arrivée directe sur l'accueil de l'organisation « Test J39 », sans l'écran « Bienvenue, donnez un nom à votre organisation ». 4) Toujours une seule organisation « Test J39 », aucune en double. 5) L'écran « Bienvenue » demande le nom, comme avant. Si la création échoue (rare), l'écran « Bienvenue » s'affiche avec le nom déjà rempli et la raison en rouge. ➖ à faire par toi (création et repli testés par Vitest avec une base simulée ; email réel et Supabase réel non testés) |
| J40 | Widget masqué quand le quota du mois est épuisé (P6.18). Prérequis : une organisation de test au palier Gratuit, réglage « Bloquer au quota », un corpus public avec la bulle sur une page et la barre de recherche (`data-mode="search"`) sur une autre. 1) Épuiser les 30 crédits du mois (questions, ou demander à Claude une ligne `usage_events` de test sur cette organisation). 2) Attendre deux minutes, recharger la page de la bulle. 3) Recharger la page de la barre. 4) Ouvrir `https://<adresse de l'app>/embed/<id du corpus>` directement. 5) Retirer la consommation de test (ou attendre le mois suivant), attendre deux minutes, recharger | 2) Aucune bulle ni carré gris, même pendant le chargement. 3) Aucune barre, le conteneur reste vide. 4) Seulement « Cet assistant n'est pas disponible pour le moment. », sans mot sur le quota. 5) Bulle et barre réapparaissent. En « Débit automatique », rien ne disparaît jamais. ➖ à faire par toi (configuration et widget.js testés par Vitest, cache de Vercel et vrai site non vus) |
| J41 | Liens du compte rendu « Qualité de votre fichier » (P3.27). Prérequis : travailleur reconstruit. 1) Réimporter un fichier catalogue qui a une colonne de lien et au moins un défaut (un prix vide, une ligne sans nom). 2) Ouvrir le compte rendu sous l'import. 3) Cliquer « Page du produit » sur un exemple. 4) Cliquer « Ce que le corpus a lu ». 5) Regarder un compte rendu d'un import fait avant la reconstruction | 2) À côté de chaque produit cité, « Page du produit » (si son lien commence par http ou https) et « Ce que le corpus a lu » ; la ligne sans nom n'a pas ce second bouton. 3) La page du produit s'ouvre dans un nouvel onglet. 4) La fenêtre montre les passages de cette fiche. 5) L'ancien compte rendu s'affiche comme avant, texte seul, sans bouton. ➖ à faire par toi (rapport et affichage testés par Vitest, travailleur réel non testé) |
| J42 | Page Modèles réorganisée (P6.21). 1) Menu Modèles, avec au moins un modèle de catalogue et quelques modèles de comportement. 2) Cliquer sur « N critères » d'un modèle de catalogue. 3) Cliquer sur le texte d'un modèle de comportement. 4) Même page sur téléphone. 5) Organisation sans modèle de catalogue | 1) Les modèles de catalogue sont en tableau en haut (nom, critères, Modifier et Supprimer) ; avec beaucoup de modèles le tableau défile à l'intérieur ; les modèles de comportement se voient dessous sans faire défiler la page ; leur texte tient sur 4 lignes avec « Afficher tout le texte ». 2) Le détail des critères (type, unité) se déplie. 3) Le texte entier s'affiche, « Réduire » le replie. 4) Le tableau se lit (défilement horizontal au besoin). 5) Une seule ligne « Aucun modèle de catalogue… », pas de grand encadré. ✅ validé par le fondateur le 2026-12-23 |
| J43 | Onglet Installer en 3 étapes (P6.22), sur un corpus public. 1) Ouvrir Installer. 2) Choisir « Une barre de recherche dans une page », recharger la page. 3) À l'étape 2, taper `monsite.fr` (sans https), Enregistrer. 4) Taper `mon site`, Enregistrer. 5) « Copier le message pour votre webmaster », le coller dans un mail. 6) Ouvrir les pas à pas WordPress, Wix, Shopify (bulle puis barre). 7) Si possible, suivre le pas à pas de votre propre site (WordPress de MonAcompagnateur ?) | 1) En haut, l'encadré « en ligne / hors ligne », puis les étapes 1, 2, 3 ; plus de sections Apparence, Fichiers, Dictée. 2) Le choix est gardé et le code affiché est celui de la barre. 3) La liste montre `https://monsite.fr` et `https://www.monsite.fr`. 4) Message « n'est pas une adresse de site ». 5) Le message contient le bon code et dit où le coller. 6) Les étapes changent selon bulle ou barre. 7) Les étapes décrites correspondent aux vrais menus (écrites de mémoire : à corriger sinon). ➖ à faire par toi |
| J44 | « Mettre en ligne / hors ligne » (P6.22). 1) Sur MonAcompagnateur, cliquer « Mettre hors ligne ». 2) Recharger votreaccompagnateur.fr en navigation privée. 3) Revenir et « Mettre en ligne ». 4) Regarder l'étiquette sous le nom du corpus | 1) L'encadré passe à « hors ligne ». 2) Plus de bulle sur le site. 3) La bulle revient (cache d'une minute au plus). 4) « En ligne » ou « Hors ligne » au lieu de « Widget publié ». ➖ à faire par toi |
| J45 | Onglet Personnaliser avec aperçu (P6.22, migration 0073). 1) Ouvrir Personnaliser. 2) Taper un nom, un message d'accueil, des questions, sans enregistrer. 3) Choisir une couleur, puis Sauvegarder. 4) Changer le texte de l'invitation. 5) Poser une question dans l'aperçu. 6) Recharger votre site en navigation privée. 7) « Revenir à la couleur par défaut ». 8) Sur téléphone | 2) L'aperçu à droite change à chaque frappe. 3) Bouton, bulle d'envoi et messages du visiteur dans la couleur. 4) La bulle d'invitation sous l'aperçu suit le texte. 5) Une vraie réponse. 6) Le widget du site prend la couleur (sauf si son code a `data-primary-color`). 7) Couleur d'origine partout. 8) L'aperçu passe sous les réglages. ➖ à faire par toi |
| J46 | Réglages des visiteurs dans Capacités (P6.22). 1) Réglages, puis Capacités, sur un corpus public. 2) Cocher « Fichiers des visiteurs », puis la lecture. 3) Couper « Fiches produit », poser une question produit sur le widget. 4) Dictée des visiteurs. 5) Réglages, puis Général : « Pour qui est ce corpus ? » | 1) Cartes « Fichiers des visiteurs », « Lecture des fichiers reçus », « Dictée vocale des visiteurs », « Fiches produit », chacune avec son interrupteur, sans lien vers Installer. 2) Le badge passe à « Activée », le bouton trombone apparaît sur le widget. 3) Réponse sans cartes ; les remettre. 4) Bouton micro sur le widget. 5) Le texte explique que c'est public ou équipe, pas la mise en ligne. ➖ à faire par toi |
| J47 | Bulles « i », Réglages puis Prospects et intégrations (P6.23). 1) Survoler chaque « i ». 2) Sur téléphone, toucher un « i », puis toucher ailleurs. 3) Au clavier : Tab jusqu'à un « i », Entrée, Échap. 4) Cliquer le « i » à côté d'une case à cocher. 5) Ouvrir « Pour votre développeur » sous la clé de vérification (webhook enregistré, palier PME) | 1) Une bulle sombre lisible, avec un exemple, jamais coupée par le bord de l'écran. 2) Elle s'ouvre au toucher et se ferme en touchant ailleurs. 3) Elle s'ouvre et se ferme. 4) La case ne se coche pas. 5) Le détail HMAC est là, replié par défaut. Libellés : « Recevoir les demandes de rappel par email », « Repérer les visiteurs intéressés », « Envoyer les prospects vers votre CRM ». ➖ à faire par toi |
| J48 | Bulles « i », onglet Connaissances (P6.23) : « Lecture approfondie par l'IA », « Mise à jour automatique des pages web », « Tout le site » puis « Seulement les adresses qui commencent par », « Ce que le corpus a lu » | Chaque bulle explique le réglage avec un exemple ; les textes gris sous les cases sont plus courts qu'avant ; la fenêtre « Ce que le corpus a lu » dit quoi faire s'il manque quelque chose. ➖ à faire par toi |
| J49 | Bulles « i », catalogue (P6.23). 1) « Critères de recherche du catalogue » : le « i » du titre (sans déplier le bloc). 2) Les « i » des colonnes Critère, Type, Unité, Colonnes reconnues, dans le tableau qui défile sur un petit écran. 3) « Aider l'assistant à comprendre les questions » : les deux « i ». 4) Les options d'import (produits absents, pages produits) et la mise à jour automatique | 1) La bulle s'ouvre, le bloc ne se déplie pas. 2) Les bulles sortent du tableau sans être coupées. 3) et 4) Exemples concrets, rien de technique. ➖ à faire par toi |
| J50 | En-tête d'un corpus sur téléphone (retour du fondateur du 2026-12-23 : onglets coupés, « Ouvrir le chat » collé au titre). Sur un téléphone ou une fenêtre de 375 px, ouvrir un corpus public, puis Réglages | Le titre, puis la ligne type et « En ligne », puis le bouton « Ouvrir le chat » dessous ; les 6 onglets visibles sur deux lignes au besoin, sans défilement caché ; les volets (Comportement, Capacités, Prospects et intégrations, Général) visibles aussi. ➖ à faire par toi |
| J51 | Arrêter l'ajout de pages (retour du fondateur du 2026-12-23 : 500 pages lancées sans pouvoir annuler). 1) Connaissances, Pages web, une adresse avec « Tout le site » sur un petit site (une vingtaine de pages). 2) « Ajouter N pages », puis « Arrêter l'ajout » pendant la première vague. 3) Regarder la liste des documents | 2) Le bouton passe à « Arrêt… », l'ajout s'arrête après la page en cours ; un message dit combien de pages ont été ajoutées. 3) Seules ces pages sont là, et finissent d'être lues. ➖ à faire par toi |
| J52 | Reprendre un ajout de pages interrompu (retour du fondateur du 2026-12-23 : page rechargée, ajout perdu). 1) Lancer l'ajout d'une vingtaine de pages. 2) Recharger la page pendant l'ajout. 3) « Reprendre l'ajout ». 4) Recommencer, puis « Abandonner » | 2) Un encadré « Un ajout de pages a été interrompu : X sur Y traitées » avec « Reprendre l'ajout » et « Abandonner ». 3) L'ajout repart des pages restantes, sans doublon. 4) L'encadré disparaît et ne revient pas au rechargement. La reprise ne marche que sur le même navigateur. ➖ à faire par toi |
| J53 | Listes de Connaissances : nombre par page et recherche (retour du fondateur du 2026-12-23 : 200 produits par page, trop long ; pas de recherche sur les autres documents). Sur Lire et Créer. 1) Ouvrir Connaissances. 2) Produits : « Afficher 100 », puis « Suivants ». 3) Autres documents : chercher « categories », « Afficher 1000 », « Tout sélectionner ». 4) Pendant ce temps, la recherche des produits reste-t-elle ? 5) « Effacer » | 1) 50 lignes par défaut dans chaque liste. 2) 100 lignes, page 2, la page revient sur la liste et non tout en haut. 3) Seules les pages qui contiennent « categories » ; la sélection ne prend que celles affichées (supprimez-les si vous voulez, elles vont à la corbeille). 4) Oui, chaque liste garde sa recherche. 5) Retour à la liste complète. ➖ à faire par toi |
| J54 | Mesure CPU après P6.24, ajout de pages. Noter l'heure de début et de fin. Dans un corpus de test, Pages web, « Tout le site » sur un petit site, ajouter une dizaine de pages et attendre qu'elles soient lues. Donner les heures et le nombre de pages à Claude | Claude compte les appels dans les journaux Supabase (à faire dans la journée, ils ne sont gardés qu'un jour) et compare à la référence du 23 décembre : 55 contrôles de session et 112 appels par page ajoutée. Attendu : nettement moins. Les pages se lisent comme avant, l'état passe à « Prêt » en 5 à 20 s. ➖ à faire par toi |
| J55 | Mesure CPU après P6.24, navigation. Noter l'heure, ouvrir Lire et Créer, cliquer 10 onglets ou sous-onglets, puis 5 entrées du menu latéral. Donner les heures à Claude | Claude compte les appels par clic. La navigation reste fluide (l'onglet cliqué s'affiche en chargement tout de suite). ➖ à faire par toi |

---

## À faire par toi en priorité (ce qui ne se teste qu'à l'écran)

1. J26 barre de recherche sur une vraie page, J27 modèles de catalogue, J31 menu et Aide.
2. A7 mettre en service les sauvegardes puis J36 (restauration d'essai de l'index). A3 reconstruire l'OCR (Node 24) et A4 le worker, puis J19 et J21 sur un petit import de test, et J28 (lecture des pages produit) une fois livrée ; J33 (mise à jour automatique du catalogue) ; J34 (boutique Shopify ou WooCommerce par son adresse) dès le worker reconstruit ; A6 puis J35 (surveillance : migration 0072 avant la reconstruction du worker, moniteur externe).
3. J6 relu avec le correctif de la qualification (à venir), J18 bouton « Restaurer ». Retours des testeurs du 2026-12-23 : J38 et J39 (inscription), J40 (widget au quota épuisé), J41 (liens du compte rendu, après la reconstruction du worker). J43 à J46 onglets Installer, Personnaliser et Capacités (P6.22). J47 à J49 bulles d'aide « i » (P6.23). J50 en-tête d'un corpus sur téléphone. J51 arrêter l'ajout de pages. J52 reprendre un ajout interrompu. J53 listes de Connaissances (nombre par page, recherche). J54 et J55 mesures du CPU Vercel (dans la journée).
4. Le reste des sections B à I encore ouvertes : B8, B10, C9, D1 à D10, F1 à F3, G1 à G3, H1 à H5, H9 à H19, H22 à H25, I10 à I12, et les écrans de J3, J5, J7 à J9, J12 à J16, J20, J22, J23, J25.

---

## Décisions qui t'attendent (pas des tests)

1. ✅ **Lecture des fichiers reçus sur le widget (vu en B6)** : décidé le
   2026-12-22, les deux : lecture désactivée sur MonAcompagnateur (les
   fichiers restent reçus), et lecture limitée aux demandes liées à
   l'activité sur tous les widgets publics (test J25).
2. **Fiches techniques PDF (P4)** : reportée (« on verra après ») ; service
   docling sur le VPS, API externe payante, ou VPS plus grand, à trancher au
   passage du VPS en France.
3. **Lancement commercial** : nom de domaine (puis je régénère les liens des
   démos et réimporte les deux catalogues), domaine des emails (Resend),
   Stripe en mode réel, VPS en France, prix définitifs des paliers.
