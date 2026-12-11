# Passation refonte design P6.6 (arrêt le 2026-12-11)

État : étape 3 (fondations) **commencée, non terminée, rien de commité ni poussé**.
`npm run typecheck` et `npm test` **n'ont pas été lancés** sur ces changements.

## Fait (dans le working tree, non commité)

- `tailwind.config.ts` : jetons `success` et `danger` (50-900), `fontSize` xs = 13 px,
  sm = 15 px, `boxShadow.card` remplacé par `shadow-float`.
- Remplacement mécanique sur `app/dashboard`, `app/(auth)`, `components`, `app/legal`,
  `app/embed`, `app/error.tsx` (96 fichiers, script dans `%TEMP%/claude-recolor.js`) :
  `red-*` → `danger-*`, `emerald-*` → `success-*`, `amber-*` → `brass-*`
  (`text-amber-600` → `text-brass-700`), `text-slate-400` → `text-slate-500`,
  `text-[10-13px]` → `text-xs`, ombres retirées ou passées en `shadow-float`,
  `backdrop-blur` retiré.
- `components/ui/Button.tsx` : 44 px (`min-h-11`), variantes `ghost` en bleu,
  nouvelle `destructive`, helper `buttonClass()`.
- `components/ui/Card.tsx` : Card sans ombre, `Badge` avec option `dot`,
  `Input`/`Textarea`/`Select` (forwardRef, focus 3 px, `aria-invalid`), `FieldError`.
- Nouveaux : `components/ui/Dialog.tsx` (portail, piège de focus, Échap, retour du
  focus) et `components/ui/ConfirmDialog.tsx` (`ConfirmProvider` + `useConfirm()`).
  **Pas encore branchés** : `ConfirmProvider` n'est pas monté dans `app/layout.tsx`,
  aucun `confirm()` natif n'est encore remplacé, `Textarea`, `Select`, `FieldError`
  et `buttonClass` ne sont utilisés nulle part.

## Attention

- Les modifications de `lib/rag/facets.ts`, `lib/rag/retrieve.ts`,
  `lib/rag/retrieve.test.ts` et `eval/catalog/conversations-naives.md` **ne viennent
  pas de cette session** (travail parallèle) : ne pas les inclure dans le commit
  design, ne pas les annuler.
- Commiter en nommant les fichiers un par un (pas de `git add -A`).
- `git pull --rebase` refusera avec un working tree sale : `--autostash` ou commit avant.

## Reste à faire (ordre prévu)

1. Fondations : monter `ConfirmProvider` dans `app/layout.tsx` ; typecheck + tests ;
   vérifier visuellement (tailles de texte passées à 15 px partout, boutons à 44 px) ;
   `IconBadge` et `Icon` (`components/icons.tsx`) : trait 1,75, `aria-hidden`,
   ombres colorées ; `components/ui/Logo.tsx` sans dégradé ; commit « fondations ».
2. Coque : `Sidebar.tsx` claire (maquette « Barre latérale claire »), `OrgSwitcher`,
   `CreateOrgModal` → `Dialog` (corrige la fenêtre enfermée dans la barre).
3. Écrans dans l'ordre de `docs/prompt-refonte-design.md` §7, un commit chacun.

Décisions prises avec le fondateur (2026-12-11, « je confirme ») :
- pas de dépendance ;
- onglets d'un corpus regroupés en 5 **à l'affichage seulement** : garder
  `corpusTabs`/`resolveCorpusTab` intacts (figés par `lib/ai/corpusModels.test.ts`)
  et ajouter un regroupement de présentation ;
- « sans réponse » : utiliser l'existant (`messages.no_context`,
  `loadChatbotStats` de `lib/chat/chatbotStats.ts`), pas de nouvelle route ;
- fiches produit du widget : **non faisables sans changer la logique du chat** (le
  flux n'envoie que des noms de fichiers) → laissées de côté, à redemander.

Maquettes : https://claude.ai/artifact/3Z9jTQB7oz5d6xsqPLwfxj · audit : `docs/design/audit.md`.
