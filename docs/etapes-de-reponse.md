# Étapes de réponse réglables par corpus (roadmap V2 P3.36)

État au 2026-12-31 : écran, mesure et questions de test livrés. **Comparaison des profils pas encore faite : aucun gain de temps n'est mesuré.** Les six démos publiques utilisent depuis ce jour `{"sort":"auto","think":"on"}` (tri automatique, réflexion toujours).

## Ce qui est en place

- **Tester** (corpus public) : sous chaque réponse, la durée de chaque étape, la plus longue en gras, « sautée » si le tri n'a pas eu lieu. Mesure faite sur le serveur, non enregistrée.
- **Réglages, Comportement, « Étapes de réponse »** : trois profils et le détail.

| Profil | Tri des résultats par l'IA | Réflexion avant de rédiger |
|---|---|---|
| Rapide | Sauté quand les critères du catalogue ont trouvé les produits | Jamais |
| Équilibré (par défaut) | Toujours | Seulement si aucun outil n'est actif (prospects, emails, agenda) |
| Précis | Toujours | Toujours |

- « Comprendre la question » ne se coupe pas : elle lit les critères et relie les questions de suite.
- « Tri : jamais » existe dans le détail seulement : les questions sans réponse ne sont alors presque plus repérées.
- Colonne `chatbots.answer_steps` (migration 0086, appliquée) ; vide = Équilibré, donc aucun corpus n'a changé de comportement.
- Par MCP : `set_settings` avec `answer_steps`, et `ask_corpus` avec `debug` donne les durées de la recherche.
- Code : `lib/chat/answerSteps.ts`, `lib/chat/answerTimings.ts`, `lib/rag/retrieve.ts` (`skipSort`), `components/AnswerStepsForm.tsx`.

## Ce qu'on sait déjà

- Premier mot : 5,4 s en médiane sur les démos (2026-12-28), sans détail par étape.
- Réduire la réflexion des étapes « comprendre » et « trier » a été essayé et écarté le 2026-12-25 : 0,5 s gagnée, plus d'erreurs. Sauter le tri est un autre essai, pas encore mesuré.

- Réflexion avec des outils actifs, essayée en vrai le 2026-12-31 sur les six démos : aucune erreur. 18 questions à calcul, posées deux fois avec les consignes finales : premier mot le plus souvent en 12 à 20 s (de 9 à 30 s), réponse complète 2 à 5 s après. Avec les réglages et consignes d'avant, sur une autre série de 18 questions : premier mot en 8 à 13 s. Consignes et questions ont changé en même temps : ce n'est pas une mesure de la réflexion seule.

## Reste à faire : la comparaison

Accord du fondateur donné le 2026-12-31 pour les six démos publiques : Rapide puis Précis le temps de la mesure, retour au réglage du moment ensuite (`{"sort":"auto","think":"on"}`), sauf démo où un autre profil est clairement meilleur. Moins de 200 crédits annoncés.

1. Fait le 2026-12-31 : la réflexion avec des outils actifs marche sur les démos.
2. Passer les six démos en Équilibré (`answer_steps` = `null`), puis `npx tsx eval/catalog/eval-prod.mts tout equilibre`
3. Passer les six démos en Rapide (`answer_steps` = `{"sort":"auto","think":"off"}`), puis `npx tsx eval/catalog/eval-prod.mts tout rapide`
4. Passer en Précis (`{"sort":"always","think":"on"}`), puis `npx tsx eval/catalog/eval-prod.mts tout precis`
5. Remettre `{"sort":"auto","think":"on"}` partout, comparer score, premier mot et réponse complète par démo, relire les réponses fausses à la main.
6. Choisir le profil de chaque type de catalogue, l'appliquer à la création d'un corpus (`CORPUS_MODELS`, variantes) et compléter ce document.

Le script affiche le score et les temps par démo ; le détail va dans `backups/eval/`. Il pose 96 questions (62 anciennes, 34 nouvelles sur mode, vélos, jardinerie et sport), un peu plus de 2 minutes par profil. Les 34 nouvelles n'ont jamais été jouées : une erreur peut venir de la question elle-même.
