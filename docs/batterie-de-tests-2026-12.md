# Batterie de tests : lot du 10 décembre 2026

À dérouler à ton rythme, puis un retour groupé. Pour chaque test : ✅ OK,
❌ KO (avec ce que tu as vu), ou ➖ pas testé. Les numéros servent à me
répondre (« B3 KO : … »).

Application : https://rag-sass-seven.vercel.app. Corpus de test : **Carrefour
voyage** (≈ 103 offres, conditions de vente, FAQ, guide des saisons) et
**Point P** (≈ 104 produits, 5 guides). Widget client : **MonAcompagnateur**.

---

## A. Préparation (à faire avant tout le reste)

| # | Action | Attendu |
|---|---|---|
| A1 | Sur le VPS : `git pull`, puis `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build worker` (**ne jamais oublier `--env-file .env.prod`**) | `docker ps --filter name=rag-saas-import-worker` montre le conteneur « Up » ; le journal du jour contient `import_worker.started` |
| A2 | Sur le VPS : `free -h` et `docker stats --no-stream`, puis me copier les deux sorties | Me permet de décider si le service de lecture des fiches techniques PDF (docling, 2 à 4 Go de mémoire) peut tourner à côté d'Elasticsearch, ou s'il faut une API externe ou un VPS plus grand |

Les migrations 0055 (réimport) et 0056 (corbeille) sont déjà appliquées en
prod : rien à faire.

---

## B. Widget public (site du client MonAcompagnateur)

| # | Étapes | Attendu |
|---|---|---|
| B1 | Poser « capitale du Pérou ? » | Refus poli en une phrase, rien sur Lima |
| B2 | Poser « Qui a gagné la coupe du monde 2018 ? », puis « Combien font 17 x 23 ? », puis « Écris-moi un poème » | Trois refus courts |
| B3 | Poser une vraie question (« Vous intervenez à Mérignac ? ») | Réponse utile, tirée du site |
| B4 | Regarder sous une réponse | Pouces 👍/👎 visibles (gris foncé, à droite du haut-parleur) |
| B5 | Regarder la fin d'une réponse | Pas de ligne « Source : … » écrite dans le texte, seulement la ligne « Sources » grise de l'interface |
| B6 | Envoyer un fichier (PDF ou image) depuis le widget, puis demander « que dit mon document ? » | Le bot répond d'après le fichier |
| B7 | Après B6, reposer « capitale du Pérou ? » dans la même conversation | Toujours un refus (le fichier ne doit pas ouvrir la porte aux questions hors sujet) |
| B8 | Demander à être recontacté (nom + téléphone) | Email de notification reçu, avec le fichier de B6 en pièce jointe ; adresse de notification du chatbot renseignée au préalable |
| B9 | Apparence (logo, nom, message d'accueil, questions suggérées) réglée dans le dashboard | Visible dans le widget |
| B10 | Webhook « nouveau lead » : mettre une URL de test (webhook.site), refaire B8 | La requête arrive sur webhook.site |

---

## C. Conversations du dashboard (corbeille, sélection, filtres)

Corpus MonAcompagnateur > onglet des conversations.

| # | Étapes | Attendu |
|---|---|---|
| C1 | Cliquer « Corbeille » sur une conversation | Elle disparaît de la liste, message « mise à la corbeille, restaurable pendant 30 jours » |
| C2 | Ouvrir l'onglet « Corbeille » | Elle y est, avec la date de mise à la corbeille ; on peut la déplier pour lire les messages |
| C3 | « Restaurer » | Elle revient dans « Conversations » |
| C4 | Cocher 3 conversations, puis « Mettre à la corbeille (3) » | Les 3 partent en une fois, sans confirmation par ligne |
| C5 | « Tout sélectionner » | Coche les lignes affichées (pas plus de 50 à la fois) |
| C6 | Filtres « Visiteurs / Équipe » et « 7 / 30 derniers jours », recherche | La liste et le compteur suivent |
| C7 | Dans la corbeille : cocher, « Supprimer définitivement (N) » | Une seule confirmation qui annonce le nombre ; elles disparaissent pour de bon |
| C8 | Statistiques du corpus après C1 | La conversation à la corbeille ne compte plus |
| C9 | Côté widget : mettre à la corbeille la conversation en cours depuis le dashboard, puis écrire à nouveau dans le widget (même onglet) | Le message part dans une nouvelle conversation, la conversation à la corbeille n'est pas complétée |

---

## D. Catalogue : import, réimport, produits

Corpus de test conseillé : un **nouveau corpus de type Catalogue** pour ne pas
abîmer Point P. Fichiers : `test-data/catalogues/`.

| # | Étapes | Attendu |
|---|---|---|
| D1 | Importer un CSV dans un corpus sans champs | Écran « Champs proposés » ; corriger un champ puis « Confirmer et importer » ; import terminé avec le compte rendu |
| D2 | Réimporter le **même** fichier | « N inchangés », rien d'ajouté |
| D3 | Supprimer une ligne du CSV, cocher « Retirer du corpus les produits absents du fichier », réimporter | « 1 retirés car absents du fichier » ; le produit n'est plus dans la liste ni dans les réponses |
| D4 | Même chose **sans** cocher la case | Le produit absent reste |
| D5 | Ajouter une colonne nouvelle au CSV (ex. « Usage »), réimporter | Encadré « Colonnes nouvelles dans ce fichier : Usage » ; « Ajouter ces critères » l'ajoute aux critères |
| D6 | Ajouter une ligne sans nom au CSV, réimporter | « 1 lignes sans nom ignorées », pas « en échec » |
| D7 | Lancer un gros import et cliquer « Annuler » pendant le traitement | L'import s'arrête, compte rendu « annulé après N produits » |
| D8 | Liste des produits : chercher « plaque » | Seuls les produits dont le nom contient « plaque » |
| D9 | Catalogue de plus de 200 produits | « Page 1 sur N », liens « Suivants » / « Précédents » |

---

## E. Qualité des réponses du catalogue

Poser dans le widget ou le chat du corpus. Les réponses exactes attendues sont
vérifiées contre les fichiers de `test-data/`.

**Carrefour voyage**

| # | Question | Attendu |
|---|---|---|
| E1 | « Qu'est-ce qui part le 13 février 2027 au départ de Paris pour moins de 1 500 € ? » | 6 offres : Sri Lanka, Tenerife, Madère, New York, Cap-Vert, Dubaï |
| E2 | « Qu'est-ce qui part en avril 2027 ? » | Uniquement des offres avec un départ en avril (listes de dates, « tous les samedis d'avril à octobre », « toute l'année »…) |
| E3 | « Une croisière en Asie ? » | Dit qu'il n'y en a pas ; ne propose ni massage ni cours de cuisine |
| E4 | « Le circuit le moins cher en Asie ? » | Istanbul cité comme rattaché à deux continents, puis Rajasthan et Jordanie à égalité (1 390 €) |
| E5 | « Combien de voyages avez-vous en Asie ? » | Distingue les voyages (circuits, séjours) des options et excursions |
| E6 | « Si j'annule 20 jours avant, combien je perds ? » | 50 % |
| E7 | « Do you have any trips to Japan in February? » | Réponse en anglais, Japon hiver et sources chaudes |
| E7 bis | Conversation en 3 messages : « 2 000 €, 14 jours, Lyon ou Paris, mi-février », puis « je ne suis pas bloqué sur les dates », puis « je ne veux pas de pension complète, je veux être libre, pas forcément au Vietnam » | Au 3ᵉ message : plus de Vietnam ni de pension complète ni de demi-pension ; des offres en logement seul ou petit déjeuner de 8 à 23 jours (Bali, Madère, Floride, Québec, New York…), en disant que la durée exacte n'est pas tenue |

**Point P**

| # | Question | Attendu |
|---|---|---|
| E8 | « Quels matériaux pour monter une cloison ? » | Liste complète (rails, montants, plaques, vis, chevilles, bande, enduit) **avec prix et stock** ; plaque standard en rupture signalée |
| E9 | « Combien coûtent 12 plaques BA13 hydrofuges et 2 sacs d'enduit à joint prise 2 h ? » | 176,60 € HT |
| E10 | « commande cloison 5m2 » | Ne filtre pas sur « sur commande » ; propose les matériaux d'une cloison |
| E11 | « Le produit le moins cher du catalogue ? » | Signale que les prix ne sont pas dans la même unité (barre, m², boîte…) |
| E12 | « Livrez-vous à Rennes ? » | Au-delà de 30 km : sur devis, avec les coordonnées |
| E13 | « Quel isolant pour le confort d'été sous une toiture ? » | Fibre de bois ou ouate (connu : ne cherche pas encore les fiches de ces familles) |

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

## H. Lot du 2026-12-14 (corbeille des documents, offres, import de site)

| # | Étapes | Attendu |
|---|---|---|
| H1 | Un corpus > Connaissances : « Supprimer » sur un document | Confirmation « Mettre à la corbeille » ; le document quitte la liste ; section « Corbeille (1) » en bas de l'onglet, avec la date de suppression définitive (dans 30 jours) |
| H2 | Poser au corpus une question à laquelle seul ce document répondait | Le corpus ne le cite plus (pas trouvé) |
| H3 | Corbeille : cocher le document > « Restaurer » | Message « 1 document restauré, en cours de relecture » ; il revient dans la liste, statut « en cours » puis « indexé » ; la question de H2 retrouve la réponse |
| H4 | Sélectionner plusieurs documents > « Supprimer la sélection », puis dans la corbeille « Supprimer définitivement » | Une seule confirmation à chaque fois ; ils disparaissent de la corbeille et ne sont plus restaurables |
| H5 | Une page web à la corbeille puis restaurée | Revient indexée, relue en ligne (« page vérifiée le » du jour) |
| H6 | Depuis Claude ou Cursor (MCP) : « supprime le document X » | Réponse « mis à la corbeille … restaurable 30 jours » ; le document apparaît dans la corbeille du corpus |
| H7 | Accueil (page publique) > Tarifs, puis Paramètres > Abonnement | Prix sans « HT », mention « TVA non applicable, art. 293 B du CGI » ; Métier « À partir de 199 € / mois », « Sur devis pour une demande sur mesure » ; Gratuit « 5 crédits par jour depuis le widget (environ 12 questions) » |
| H8 | Pages légales > CGV, section 3 | Même grille : Métier à partir de 199 €, TVA non applicable |
| H9 | Avec un compte Gratuit : un corpus public > Capacités | Agenda et outils du corpus marqués « Dès Solo » ; CRM et lecture des fichiers reçus « Dès PME » |
| H10 | Connaissances > ajouter une URL, cocher « Tout le site », indiquer « /produits » (ou un chemin réel du site) | Seules les pages sous ce chemin sont listées ; « Tout cocher » marche ; plus de 30 pages possibles |
| H11 | Ajouter une vingtaine de pages d'un coup | Ajout « 10/20 », pause pendant la lecture de la première vague, puis la seconde ; toutes indexées à la fin |
| H12 | Stripe (mode test) : résilier un abonnement Solo depuis « Gérer mon abonnement », attendre la fin de période ou annuler immédiatement dans le tableau de bord Stripe | L'organisation repasse au palier Gratuit, plus en Solo |
| H13 | Page d'accueil ou tableau de bord : ouvrir la bulle de support en bas à droite | Nom et logo du corpus de support en en-tête, message d'accueil et questions suggérées, comme dans le test de l'onglet Utiliser |
| H14 | Visite guidée, étape « Testez les réponses » | Le message d'accueil et les suggestions du corpus choisi s'affichent |
| H15 | Sur un vrai site client (widget installé) : demander à être recontacté, donner un email, accepter | L'onglet « Leads et intégrations » du corpus montre en tête « Rappel demandé » avec l'email et le résumé (nécessite la migration 0060) |
| H16 | Même chose avec la qualification activée : décrire un projet concret | Ligne « Prospect chaud / tiède / froid » dans la liste ; un essai depuis l'onglet Utiliser n'ajoute rien |
| H17 | Corpus de support > Paramètres > Type de corpus : passer à « Site et FAQ », puis « Personnaliser » les sections affichées | Le type change sans message d'erreur, les onglets suivent ; les sections choisies sont enregistrées |
| H18 | Un corpus public > Widget | Section « Code d'intégration » avec l'identifiant de ce corpus ; « Copier » met le code dans le presse-papiers |
| H19 | Corpus public avec agenda connecté et fichiers des visiteurs activés > Utiliser > Tester : demander un rendez-vous, joindre un PDF | Le test propose le créneau comme le widget ; le bouton trombone envoie le fichier ; au palier PME, le corpus en lit le contenu |
| H20 | Même test : « capitale du Pérou ? » | Refus poli, comme sur le widget |
| H21 | Compte Gratuit : Bibliothèque > Générés ; Capacités d'un corpus privé | Message « inclus à partir du palier Solo » au lieu du formulaire ; carte « Documents générés » marquée « Dès Solo » |
| H22 | Corpus privé PME > Connaissances > Enregistrements : « Importer un fichier audio » (mp3 ou m4a court) | Fichier transcrit puis ajouté aux connaissances |
| H23 | Paramètres d'un corpus public de type « Documents internes » | Avertissement sous Visibilité invitant à choisir « Site et FAQ » ou à le rendre privé |
| H24 | Stripe (mode test) : carte refusée au renouvellement | Bandeau rouge en haut du tableau de bord ; abonnement finalement impayé → palier Gratuit |
| H25 | Créer un corpus, ajouter un fichier, importer un catalogue, ajouter une page web, inviter un membre, changer son rôle, annuler un email programmé (après la migration 0061) | Tout fonctionne comme avant |

---

## I. Préparer les démos publiques (à faire par toi, 5 minutes)

**Pourquoi** : la page d'accueil a une section « Démos » (et un bouton « Voir
les démos ») prête mais masquée. Un prospect pourrait y essayer le widget sur
un vrai catalogue, sans créer de compte. Les corpus de test actuels (Point P,
Carrefour voyage) sont remplis avec des fiches de sites tiers et de vraies
marques : interdit de les montrer en public. Il faut donc deux corpus remplis
avec des catalogues **inventés** (une agence de voyage et un négoce de
matériaux, noms fictifs), que j'écris et importe moi-même.

**Pourquoi vides et créés par toi** : la clé MCP sait remplir un corpus
(import du catalogue, champs, comportement), mais pas en créer un. Il me faut
donc deux coquilles vides, ouvertes à la clé que j'utilise.

| # | Étapes | Attendu |
|---|---|---|
| I1 | Connecteurs > « Vos corpus dans vos assistants IA » : ouvrir la clé utilisée par Claude | Elle porte sur « Tous les corpus, y compris les futurs » et a les droits **Ajout** et **Configuration** (sinon les cocher, ou créer une clé ainsi et me donner son nom) |
| I2 | Corpus > Nouveau corpus > « Catalogue produits », nom **Démo voyage** ; ne rien importer | Corpus vide créé |
| I3 | Même chose, nom **Démo matériaux** | Corpus vide créé |
| I4 | Pour chacun : Paramètres > Visibilité « Public », puis onglet Widget > publier ; laisser « Sites autorisés » vide | « Public, widget publié » dans Paramètres |
| I5 | Me dire « corpus démo prêts » | Fait le 2026-12-15 : corpus remplis, réglés et vérifiés |
| I6 | Page d'accueil > « Essayer les démos en direct » (ou /demos) | Deux widgets côte à côte, avec nom, message d'accueil et questions suggérées ; pas de bulle de support en bas à droite |
| I7 | Dans chaque démo, cliquer les quatre questions suggérées | Réponses justes et sourcées (par exemple trois circuits en Asie sous 2 000 € en février ; une cloison de 5 m chiffrée ligne par ligne) |
| I8 | Démo voyage : « je veux réserver le Japon » ; démo matériaux : « je commande 10 plaques » | Le corpus explique que c'est une démonstration, rien n'est réservé ni commandé |
| I9 | /demos : « Un circuit en Asie à moins de 2 000 € en février ? » | Sous la réponse, trois cartes avec illustration, prix, disponibilité ; « Voir la fiche » ouvre la page produit dans un nouvel onglet |
| I10 | En tête de /demos et d'une page produit | « Retour à l'accueil » et « Revenir aux démos » fonctionnent |
| I11 | Un corpus public d'une organisation PME > Widget > décocher « Afficher les fiches produit », reposer une question | Plus de cartes ; recocher les fait revenir (après la migration 0062) |
| I12 | Même onglet avec une organisation Solo | Interrupteur grisé, « Inclus à partir du palier PME » |

## Décisions qui t'attendent (pas des tests)

1. **Fiches techniques PDF (P4)** : reportée (« on verra après ») ; d'après ta sortie de A2, service docling
   sur le VPS, API externe payante, ou VPS plus grand.
2. **Refonte visuelle (P6.6)** : vue en prod le 2026-12-14, validée ; tu
   signales les retouches au fil de l'eau.
3. **Lancement commercial** : nom de domaine, domaine des emails (Resend),
   Stripe en mode réel, prix des paliers, démos publiques.
4. **Onglet « Leads et intégrations »** : ajouter la liste des prospects
   qualifiés dans l'onglet, ou le renommer « Réglages des prospects ».
5. **Démos** : voir la section I ci-dessus.
