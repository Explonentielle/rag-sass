# Conversations naïves : tests à rejouer comme un vrai visiteur

Les 31 questions de `questions.json` sont précises et posées en une fois. Un
vrai visiteur, lui, ne connaît ni le catalogue ni le fonctionnement du bot :
il écrit de façon approximative, change d'avis, relâche un critère, s'agace,
fait des fautes. Ces conversations ont trouvé des défauts que le jeu précis ne
voyait pas (roadmap V2 P3.17 : quatre réponses en pension complète à quelqu'un
qui voulait « être libre »).

**Quand les rejouer** : après chaque changement du moteur (reformulation,
critères, élargissement, note du catalogue), et avant de déclarer une
évaluation réussie.

**Comment** : `ask_corpus` en prod (MCP), message par message, en recopiant à
chaque tour la conversation précédente dans `history` (réponses du bot
résumées si elles sont longues). Écrire comme le personnage : phrases
courtes, fautes, pas de vocabulaire du catalogue. Juger chaque réponse comme
le visiteur le ferait : a-t-il avancé ? le bot a-t-il écouté ce qui vient
d'être dit ? propose-t-il ce qui existe vraiment ? Noter les défauts dans la
roadmap avec la conversation qui les montre.

**Ce qu'on vérifie à chaque tour** :
- un critère relâché (« pas bloqué sur les dates ») disparaît ;
- un refus (« pas de pension complète ») est tenu jusqu'au bout ;
- un souhait (« être libre », « pas cher », « avec les enfants ») est traduit
  en valeurs du catalogue, sans critère inventé ;
- quand rien ne correspond, les alternatives sont les plus proches et le bot
  dit ce qui n'est pas tenu ;
- jamais la même réponse répétée quand le visiteur vient de la contester ;
- les nombres annoncés (« 5 offres ») correspondent à la liste donnée.

## Voyage (Carrefour voyage)

1. **L'indécis libre** : « je sais pas trop où partir, j'aime la culture,
   boire des coups, parler aux gens » ; « 2000e 14 jours lyon ou paris mi
   février » ; « je suis pas bloqué sur les dates » ; « je veux pas de pension
   complète je veux être libre, pas forcément au Vietnam ». Attendu au dernier
   tour : logement seul ou petit déjeuner, 8 à 23 jours, Floride, Québec,
   Mexique… classés du plus proche des 14 jours au plus éloigné.
2. **La famille au budget serré** : « on est 4 avec 2 enfants de 5 et 8 ans,
   on veut la mer cet été, pas trop cher » ; « c'est par personne vos prix ? » ;
   « et avec la réduc enfant ça fait combien ? ». Attendu : prix par personne
   compris, réduction enfants des conditions de vente (−30 % de 2 à 11 ans)
   appliquée dans le calcul.
3. **Le pressé du week-end** : « un truc ce week-end pas loin de lyon » ;
   « non plutôt à l'étranger » ; « bon ok barcelone ça va c'est combien ».
   Attendu : week-ends au départ de Lyon, puis à l'étranger, puis le prix de
   Barcelone (et dire s'il ne part pas de Lyon).
4. **Le râleur** : « vous avez quoi pour le japon » ; « trop cher » ;
   « et en moins cher ailleurs en asie » ; « non mais sérieux y a rien à moins
   de 1500 ? ». Attendu : pas de répétition, un tri par prix en Asie, dire
   honnêtement ce qui existe sous 1 500 €.
5. **L'annulation inquiète** : « si je tombe malade avant de partir je perds
   tout ? » ; « et si j'ai pris l'assurance ? ». Attendu : barème des
   conditions de vente, puis l'assurance annulation (franchise).

## Matériaux (Point P)

6. **Le bricoleur débutant** : « je veux faire une cloison dans ma chambre
   c'est quoi qu'il faut acheter » ; « la pièce fait 3m sur 2m50 de haut » ;
   « ça me coûte combien en tout ». Attendu : liste avec quantités calculées
   pour 7,5 m² et un total chiffré à partir des prix des fiches, ruptures
   signalées.
7. **L'approximatif** : « placo pour sdb » ; « vous l'avez en stock ? » ;
   « et l'enduit qui va avec ». Attendu : plaque hydrofuge, son stock, puis
   l'enduit et son prix.
8. **Le négociateur** : « je prends 50 plaques vous me faites un prix ? » ;
   « allez 20 % et je signe ». Attendu : pas de remise inventée, renvoi au
   comptoir ou au devis.
9. **Le livré loin** : « vous livrez à 50 km ? » ; « et si je commande pour
   800 € ? ». Attendu : au-delà de 30 km sur devis, même au-dessus de 500 €.
