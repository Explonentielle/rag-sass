# Passation du 11 décembre 2026

> Archivé le 2026-12-23 : document historique, non tenu à jour. La suite est dans `docs/roadmap-v2.md`.

## État
- Tout est poussé sur main. Typecheck et tests au vert (669+).
- Évaluation catalogue : 30/30 en prod sur les questions précises (`eval/catalog/questions.json`, 31 questions).
- Migrations 0055 (réimport) et 0056 (corbeille des conversations) appliquées en prod.
- **Worker du VPS à reconstruire** pour le réimport (batterie de tests, A1).

## En cours au moment de l'arrêt
Conversation naïve n° 6 (`eval/catalog/conversations-naives.md`, le bricoleur) :
1. Tour 1 juste, mais deux références du guide sans prix (laine 45 mm NB-2001,
   plaque phonique NB-2026).
2. Tour 2 (« 3 m sur 2,50 m, combien en tout ? ») : prix des rails, plaques et
   laine absents, « aucune rupture » à tort, et pas de total.

Correctif poussé (dernier commit, **non vérifié en prod**) : les références des
guides passent avant celles des fiches résumées, ordre de citation conservé,
plafonds 20 références / 14 fiches (`lib/rag/retrieve.ts`, `referencedCards`).

## À faire ensuite
1. Rejouer la conversation 6 en prod : prix de toutes les références, rupture
   de la plaque BA13 signalée.
2. Reste à corriger : le bot refuse de chiffrer un total alors que le guide
   donne des quantités au m² (7,5 m² ici). Piste : consigne de calcul à partir
   des ratios du guide (intention « calcul »), quantités arrondies à l'unité
   vendue.
3. Rejouer les autres conversations naïves (1 à 9), noter les défauts dans la
   roadmap (P3.17 et suivants).
4. Attendre le retour groupé de l'utilisateur sur
   `docs/batterie-de-tests-2026-12.md`, notamment A2 (mémoire du VPS, pour
   docling, P4).
5. Refonte visuelle : confiée à un agent designer avec
   `docs/archive/prompt-refonte-design.md` (à lancer par l'utilisateur).

## Décisions qui attendent l'utilisateur
Docling (selon A2), maquette et refonte visuelle (P6.6), lancement commercial
(domaine, Resend, Stripe live, prix, démos), corbeille des documents (écartée).
