# Landing : textes proposés pour l'outil unique (item 76, phase 3)

Proposition à intégrer dans `app/page.tsx` une fois la refonte graphique en
cours poussée. Le nom « corpus » est provisoire : les textes l'évitent autant
que possible pour survivre à un changement de nom.

## À corriger quel que soit le design

| Où | Actuel | Problème | Correction |
|---|---|---|---|
| FAQ « formats » | PDF scannés non supportés, OCR « sur la feuille de route » | L'OCR et les images (png, jpg, webp) fonctionnent | « PDF (y compris scannés), images, Word, texte, CSV, Excel, pages web et enregistrements audio. » |
| FAQ dépassement, cartes tarifs | 2 € les 100 messages | Le code facture 5 € (`OVERAGE_CHARGE_CENTS = 500`, valeur provisoire) | Aligner l'un sur l'autre avant d'activer la facturation |
| FAQ dépassement | « sur Solo et PME » | La carte Solo ne mentionne pas le dépassement | L'ajouter à la carte Solo, ou le retirer de la FAQ |
| Tarif Métier | « Nous contacter » mène à `/signup` | Mauvaise destination | Lien vers le téléphone, WhatsApp ou un email |
| Témoignages | « Nos Patiens », « nos documentation », « Gros Véronique », virgule manquante après « deux heures » | Fautes | « Nos patients », « notre documentation », « Véronique Gros », « Installé en deux heures, le chatbot… » |
| Témoignage de Willy | Citation non validée (commentaire du code) | Risque de publier un avis non approuvé | La faire valider avant mise en ligne |
| Hero | « contrat Dupont », « contrat-dupont.pdf » | Nom propre en exemple | « Contrat de prestation », « contrat-prestation-2026.pdf » |
| Tarifs | Paliers écrits en dur dans la landing et dans `lib/plans.ts` (`PLAN_FEATURES`) | Deux sources qui divergeront | Lire `PLAN_FEATURES` depuis la landing |

## Hero

- **Surtitre** : Pilote gratuit, sans engagement
- **Titre** : Vos documents répondent à votre place
- **Sous-titre** : Un seul outil pour répondre à vos clients sur votre site,
  donner à votre équipe un accès immédiat à vos procédures et réunions, et
  extraire automatiquement les informations de vos factures, devis et
  contrats. Chaque réponse cite sa source.
- **Boutons** : « Créer mon premier assistant » · « Voir comment ça marche »

## Bandeau de confiance (3 points)

- **Réponses sourcées** : chaque réponse renvoie au passage exact du document.
- **Données cloisonnées** : vos documents ne servent qu'à vous, jamais à
  entraîner un modèle.
- **En ligne en quelques minutes** : déposez vos fichiers, le reste est
  automatique.

## Comment ça marche (3 étapes)

1. **Choisissez un usage** : chatbot pour votre site, assistant pour votre
   équipe ou analyseur de documents.
2. **Ajoutez vos contenus** : fichiers, pages de votre site, réunions
   enregistrées. Rien à préparer.
3. **Utilisez-le** : sur votre site, dans votre espace ou en export vers
   votre tableur.

## Trois usages, un seul outil (remplace « Fonctionnalités » et « Catalogue »)

**Sur votre site**. Répond à vos visiteurs à toute heure, qualifie les
prospects intéressés et vous les transmet par email ou vers votre CRM.
*Widget en une ligne de code · qualification des prospects · statistiques
et questions restées sans réponse.*

**Pour votre équipe**. Vos procédures, notes et réunions, interrogeables en
langage naturel. Les décisions prises en réunion deviennent des tâches
avec rappel.
*Réunions transcrites · tâches et rappels · accès réservé à votre équipe.*

**Pour vos documents administratifs**. Factures, devis, bons de commande,
notes de frais, contrats : les informations clés sont relevées à chaque
ajout et exportables en CSV.
*Extraction automatique · export CSV · questions sur l'ensemble des
pièces.*

**Inclus partout** : sources citées, documents scannés lus, pages web
actualisées automatiquement, personnalisation du widget, hébergement des
données en Europe *(à vérifier avant publication)*.

## Bientôt (une ligne, pas une grille)

Connecteurs Google Agenda et Drive, WhatsApp, documents générés et envoyés
par email.

## FAQ, réponses reformulées sans jargon

- **Mes données sont-elles isolées ?** Oui. Chaque entreprise dispose d'un
  espace cloisonné : aucune autre ne peut voir vos documents ni vos
  conversations.
- **Puis-je changer d'usage après coup ?** Oui. Un assistant privé peut
  devenir public pour votre site, et chacun garde ses documents et ses
  réglages. Seuls les analyseurs de documents restent toujours privés.

## Ton

- Parler des résultats (« vos clients ont leur réponse à 23 h ») plutôt que
  de la technique (« vectorisés », « Row Level Security », « webhook »).
- Varier les boutons : « Commencer gratuitement » apparaît six fois.
