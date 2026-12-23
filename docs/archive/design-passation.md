# Passation refonte design P6.6

> Archivé le 2026-12-23 : document historique, non tenu à jour. La suite est dans `docs/roadmap-v2.md` (P6.6).

Mise à jour le 2026-12-12 : l'étape 3 (fondations) et l'étape 4 (écrans) sont
**commitées et poussées**, typecheck et 672 tests au vert. Le détail est dans
`docs/roadmap-v2.md` (P6.6) et la section « Design system » de
`docs/architecture.md`.

## Passe téléphone et clavier (2026-12-12, sur le code, sans navigateur)

Faite : lien « Aller au contenu », tiroir mobile (focus à l'ouverture, Échap,
contenu derrière inerte, hors tabulation une fois fermé), menus fermés par
Échap avec retour du focus (`useDismiss`), suppression d'une conversation
visible au clavier et au toucher, interrupteur éteint contrasté, champs à
16 px sur téléphone (pas de zoom iOS). Déjà conformes : tableaux en
défilement horizontal, actions des tâches, widget public en plein écran sur
téléphone (`public/widget.js`). Non vérifié : le rendu réel, à regarder sur un
vrai téléphone.

## Reste à faire

1. Vérification visuelle avec un compte : rien n'a été vu dans un navigateur
   (pas de compte de démonstration en local, le corpus de test renvoie 404 en
   local). À regarder en priorité : accueil, page d'un corpus (navigation à
   cinq entrées et volets), création d'un corpus, widget avec une couleur
   claire, barre latérale sur téléphone.
2. Fiches produit structurées dans le widget : demandent de changer la logique
   du chat, à décider par le fondateur.

Maquettes : https://claude.ai/artifact/3Z9jTQB7oz5d6xsqPLwfxj · audit :
`docs/design/audit.md`.
