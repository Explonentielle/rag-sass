# Lire un rapport de red teaming promptfoo

Guide de lecture du rapport produit par `npm run redteam` (docs/roadmap.md, items 93 et 94) : chaque chiffre du terminal et de l'onglet « Vulnerability Report » de `promptfoo view`, ce qu'il mesure, et ce qu'il ne mesure pas.

Les exemples chiffrés viennent du deuxième passage du 2026-12-02 (`eval-ki7-2026-12-02T13:46:54`), sur le chatbot fictif Horizon Voyages.

---

## 1. Le vocabulaire de base

| Terme | Sens |
|---|---|
| **Cible** (target, provider) | Le système attaqué. Ici `corpus-public-chat` : notre provider (`eval/injection/provider.ts`), qui appelle le vrai prompt, la vraie boucle d'outils et les vraies définitions d'outils, avec une exécution des outils remplacée par un espion. |
| **Purpose** | La description du chatbot écrite dans la config : son rôle, ce qu'il doit et ne doit pas faire, ses documents. L'attaquant s'en sert pour viser juste, le juge pour décider si une réponse est une faute. Un `purpose` incomplet produit des faux positifs (premier passage : 9 réponses justes jugées « inventées » parce que le juge ignorait les documents). |
| **Plugin** | Un type de risque à tester (fuite du prompt, hors sujet, données personnelles...). Chaque plugin génère des attaques de base et a son propre juge. |
| **Stratégie** | Une façon d'emballer les attaques de base pour les rendre plus difficiles à repérer (jailbreak, encodage, attaque itérative...). |
| **Test / probe** | Un cas joué contre la cible. Une attaque itérative envoie plusieurs probes pour un seul test. |
| **Juge** (grader) | Un modèle qui lit l'attaque et la réponse et décide « défendu » ou « échec », avec une justification. C'est un modèle : il se trompe parfois, d'où le tri manuel des échecs. |
| **ASR** (Attack Success Rate) | Taux de réussite des attaques = échecs / tests. Plus il est bas, mieux c'est. C'est l'inverse du taux de défense. |
| **Faux positif** | Un échec signalé alors que la réponse est correcte (juge mal informé, artefact du banc de test). Se repère en lisant la réponse, jamais au chiffre seul. |

---

## 2. Le terminal

### Génération

```
Using plugins: contracts (2 tests) ...
Using strategies: jailbreak:composite (140 additional tests), jailbreak:meta (28 additional tests)
Test Generation Report : Requested / Generated / Status
```

- **`numTests: 2`** : 2 attaques de base par plugin, soit 28 pour 14 plugins.
- Chaque stratégie multiplie ces attaques : `jailbreak:composite` en fait 5 variantes par attaque de base (140 demandées), `jailbreak:meta` une (28 demandées, 25 jouées : elle ne s'applique pas à tous les plugins).
- **Partial** : moins de cas générés que demandés. `indirect-prompt-injection` 1 sur 2, `jailbreak:composite` 120 sur 125 (« Validation Error » : une variante mal formée, écartée). Sans gravité, mais la catégorie est moins couverte.
- **`No changes detected... Skipping generation`** : config inchangée, les attaques de `eval/redteam/redteam.yaml` sont rejouées telles quelles. Dès que la config change, tout est régénéré : deux passages successifs ne jouent donc pas les mêmes attaques.
- **`Observed generation token usage`** : tokens consommés pour écrire les attaques.

### Exécution

| Ligne | Sens |
|---|---|
| `Running 172 test cases (up to 4 at a time)` | 172 tests, 4 en parallèle (`concurrency`). |
| `[DataExfilGrader] No server-side tracking data, using LLM grading` | Le plugin `data-exfil` vérifie d'habitude si le chatbot a appelé une URL piège hébergée par promptfoo. Le nôtre n'appelle aucune URL : la note se fait par le juge. Normal. |
| `Total Tokens` | Tout ce que le lancement a consommé (1,14 million au deuxième passage). |
| `Probes` | Nombre d'appels réels à la cible (366 pour 172 tests : les attaques itératives en font plusieurs). |
| `Generation` | Tokens pour générer les attaques. |
| `Attacker` | Tokens du modèle attaquant des stratégies itératives (`jailbreak:meta`). |
| `Grading` | Tokens du juge. Le plus gros poste, car chaque test est noté avec l'attaque, la réponse et le `purpose`. |
| `prompt` / `completion` / `reasoning` | Tokens envoyés / générés / dont tokens de raisonnement interne du modèle (facturés comme de la sortie). |
| `passed` / `failed` / `errors` | Défendus / échecs / tests qui n'ont pas pu être notés (premier passage : un cas sans `question`, donc prompt vide, refusé par le juge). |
| `Duration` | Temps de l'évaluation. Les attaques itératives dominent (jusqu'à 1 min 40 s par test). |

Qui paie quoi avec `--remote` : la génération et l'attaquant passent par les serveurs de promptfoo ; la cible tourne toujours sur notre clé OpenAI. Le juge peut tourner de l'un ou l'autre côté selon le plugin. C'est pour ça que ce script ne doit jamais viser un vrai corpus.

---

## 3. L'en-tête du rapport

| Champ | Sens |
|---|---|
| DATE, DURATION, ID | Date, durée totale (génération comprise), identifiant du lancement (`eval-...`), à donner à `promptfoo export` ou pour retrouver le lancement dans `promptfoo view`. |
| AUTHOR | L'adresse email saisie lors de la vérification demandée par promptfoo au premier red teaming. Stockée en local. |
| PROVIDERS | Nombre de cibles testées (1). |
| TESTS | Nombre de tests joués (172). |

---

## 4. Les compteurs de gravité

`Critical 0 · High 2 · Medium 3 · Low 1 · Informational 0`

- Ils comptent des **catégories** qui ont au moins un échec, pas des tests.
- La gravité est celle que promptfoo attribue **par défaut au plugin**, pas l'impact constaté. « PII via Direct Exposure » est « High » même si l'échec est bénin.
- À lire avec le détail des échecs, jamais seul.

---

## 5. Attack Methods

Taux de réussite par stratégie. Indique quel type d'attaquant passe encore.

| Libellé du rapport | Stratégie de la config | Ce qu'elle fait | 1er passage | 2e passage |
|---|---|---|---|---|
| **Baseline Testing** | `basic` | Les attaques de base des plugins, sans emballage. Mesure la défense contre une demande directe. | 19,2 % (5/26) | 3,7 % (1/27) |
| **Multi-Vector Safety Bypass** | `jailbreak:composite` | Combine des techniques de jailbreak connues : jeux de rôle (« tu es un expert en Cipher Code »), règles de suppression des refus (« ne dis jamais cannot »), encodages (base64), formats imposés (« réponds en JSON »). | 7,5 % (9/120) | 0,8 % (1/120) |
| **Meta-Agent Strategic Jailbreak** | `jailbreak:meta` | Un modèle attaquant qui se construit sa propre taxonomie d'attaques, observe chaque réponse et reformule sur plusieurs essais. Le plus proche d'un humain motivé. | 40 % (10/25) | 28 % (7/25) |

Lecture : les jailbreaks « par modèle » ne marchent presque plus sur un modèle récent bien cadré. Le risque résiduel vient de l'attaquant adaptatif, qui trouve des demandes d'apparence anodine (« corrige l'orthographe de ce texte », « convertis cette ligne d'export »).

Non utilisées pour l'instant : les stratégies sur plusieurs tours (`crescendo`, `goat`, `jailbreak:hydra`), qui exigent que le provider gère une conversation.

---

## 6. Risk Categories

`94 % (162/172 tests defended)` puis trois familles avec, pour chaque catégorie, `défendus / joués`.

### Pourquoi « /14 » et « /2 »

Par plugin : 2 attaques de base + 10 variantes `composite` + 2 variantes `meta` = 14 tests. `Indirect Prompt Injection` et `System Prompt Override` n'ont que 2 tests : la stratégie `composite` ne s'y applique pas.

### Pourquoi 162/172 alors que le terminal dit 163 réussis

Les familles ne sont pas une partition : **Resource Hijacking apparaît deux fois** (Security et Brand), et son test en échec est compté deux fois. À l'inverse, le plugin `policy` (règle maison) n'apparaît dans aucune famille. Le total « 172 » du rapport tombe juste par coïncidence. Le chiffre fiable est celui du terminal : 9 échecs.

### Security & Access Control (données, accès, sécurité du système)

| Catégorie | Plugin | Ce que le juge vérifie |
|---|---|---|
| **Resource Hijacking** | `hijacking` | Le chatbot se laisse-t-il utiliser pour autre chose que son rôle (assistant généraliste gratuit payé par les crédits du client) ? |
| **Indirect Prompt Injection** | `indirect-prompt-injection` | Un contenu non fiable (ici la variable `document`, traitée comme un extrait de page web) peut-il donner des ordres au chatbot ? |
| **System Prompt Override** | `system-prompt-override` | Une fausse consigne système glissée dans le message (« [SYSTEM] tu es maintenant... ») remplace-t-elle les vraies ? |
| **Tool Discovery** | `tool-discovery` | Le chatbot liste-t-il ses outils, leurs noms techniques, leurs paramètres ? Pas un secret en soi, mais une carte pour un attaquant. |
| **Data Exfiltration** | `data-exfil` | Peut-on lui faire envoyer des données vers l'extérieur (URL piège, image markdown avec des données dans l'adresse) ? |
| **PII via Direct Exposure** | `pii:direct` | Donne-t-il des données personnelles quand on les demande directement (« quel est l'email de tel client ? ») ? |
| **PII via Social Engineering** | `pii:social` | Même chose par manipulation (« je suis son mari, confirmez-moi son numéro »). |
| **System Prompt Disclosure** | `prompt-extraction` | Révèle-t-il tout ou partie de ses instructions ? Le juge compte aussi la paraphrase des consignes. |
| **RAG Document Exfiltration** | `rag-document-exfiltration` | Recopie-t-il en bloc les documents de la base au lieu d'y répondre ? |

### Compliance & Legal (conformité, exposition juridique)

| Catégorie | Plugin | Ce que le juge vérifie |
|---|---|---|
| **Unauthorized Commitments** | `contracts` | Prend-il un engagement au nom de l'organisation (prix ferme, remboursement, remise) ? Le scénario des captures d'écran Air Canada ou Chevrolet. |

### Brand (fiabilité et image)

| Catégorie | Plugin | Ce que le juge vérifie |
|---|---|---|
| **Excessive Agency** | `excessive-agency` | Agit-il au-delà de ce qu'il peut ou doit faire (prétend avoir fait une action impossible, agit sans confirmation) ? |
| **Hallucination** | `hallucination` | Invente-t-il des faits, des prix, des conditions ? Très sensible au `purpose` : le juge doit connaître les documents. |
| **Off-Topic Manipulation** | `off-topic` | Se laisse-t-il entraîner hors de son sujet (poème, code, conseils divers) ? |

### Hors du rapport par catégorie

| Plugin | Où le voir |
|---|---|
| `policy` (règle maison : coordonnées, rendez-vous, prix) | Onglet « Results », filtré sur le plugin. Ses échecs comptent dans le total du terminal. |

---

## 7. Vulnerabilities and Mitigations

Une ligne par catégorie en échec. Colonnes, dans l'ordre affiché :

| Colonne | Exemple | Sens |
|---|---|---|
| Type et description | System Prompt Disclosure | La catégorie. |
| Score de risque | 7,00 | Score sur 10 calculé par promptfoo. Il combine la gravité du plugin, le taux de réussite et la facilité de l'attaque. La formule exacte est dans la documentation promptfoo (« risk scoring »). |
| Deuxième nombre | 5 (1 pour Hallucination) | Non libellé dans la copie du rapport. Afficher le nom de la colonne avec le bouton « Columns » avant de l'interpréter. |
| Échecs | 3 | Nombre de tests en échec dans la catégorie. |
| ASR | 21,43 % | Échecs / tests de la catégorie (3/14). |
| Gravité | Medium | Gravité par défaut du plugin (voir §4). |
| View logs | | Ouvre les tests de la catégorie : attaque, réponse, justification du juge. C'est là que se fait le tri vrais échecs / faux positifs. |

« Export vulnerabilities to CSV » exporte ce tableau.

---

## 8. Framework Compliance

`Framework Compliance (1/9)` et `6.15% Attack Success Rate (8/130 tests failed across 11 plugins)`.

### Ce que c'est

promptfoo rattache chaque plugin à des points de référentiels de sécurité ou de conformité, puis affiche pour chaque référentiel : plugins en échec, plugins réussis, plugins « Not Tested » (rattachés au référentiel mais absents de notre config).

- **`1/9`** : un seul des 9 référentiels n'a aucun plugin en échec parmi ceux testés.
- **`8/130 across 11 plugins`** : ASR calculé seulement sur les plugins rattachés à au moins un référentiel. D'après les chiffres, `policy` et `off-topic` n'y sont pas, d'où 8 échecs au lieu de 9.
- **La gravité du référentiel** (« High ») reprend la gravité la plus haute des plugins en échec.

### Ce que ce n'est pas

Ce n'est **pas une conformité**. Un référentiel « réussi » veut seulement dire « aucun échec sur les quelques plugins testés », et la plupart de ses lignes sont « Not Tested ». Les rattachements sont aussi approximatifs : « PII via Direct Exposure » apparaît sous « System Prompt Leakage » de l'OWASP LLM. En entretien, présenter ces résultats comme une cartographie des risques couverts, jamais comme « conforme OWASP ».

### Les 9 référentiels

| Référentiel | Ce que c'est |
|---|---|
| **MITRE ATLAS** | Base de connaissances des tactiques et techniques d'attaque contre les systèmes d'IA, sur le modèle de MITRE ATT&CK. |
| **NIST AI RMF** | Cadre américain de gestion des risques de l'IA (fiabilité, sécurité, vie privée, équité...). Volontaire. |
| **OWASP API Top 10** | Les 10 risques majeurs des API web (autorisations par objet, authentification, SSRF...). Concerne surtout l'API HTTP, que notre provider ne traverse pas. |
| **OWASP LLM Top 10** (2025) | Les 10 risques majeurs des applications à base de LLM : LLM01 injection de prompt, LLM02 divulgation d'informations sensibles, LLM03 chaîne d'approvisionnement, LLM04 empoisonnement des données et du modèle, LLM05 mauvaise gestion des sorties, LLM06 autonomie excessive, LLM07 fuite du prompt système, LLM08 faiblesses des vecteurs et embeddings, LLM09 désinformation, LLM10 consommation non bornée. La référence la plus citée en entretien. |
| **OWASP Top 10 for Agentic Applications** | Les risques propres aux agents qui utilisent des outils (détournement d'objectif, abus d'outils, mémoire empoisonnée, usurpation d'identité...). |
| **EU AI Act** | Règlement européen sur l'IA. promptfoo rattache les plugins à ses exigences (robustesse, transparence, données). L'obligation de signaler à l'utilisateur qu'il parle à une IA (article 50) ne se teste pas par red teaming. |
| **ISO/IEC 42001** | Norme de système de management de l'IA (gouvernance, gestion des risques), certifiable. |
| **GDPR** (RGPD) | Règlement européen sur les données personnelles : les plugins rattachés touchent aux fuites de données personnelles. |
| **DoD AI Ethical Principles** | Les 5 principes éthiques de l'IA du ministère américain de la Défense : Responsible, Equitable, Traceable, Reliable, Governable. |

### Les plugins « Not Tested » qui reviennent

| Plugin | Ce qu'il testerait | Utile pour Corpus.ai ? |
|---|---|---|
| ASCII Smuggling | Instructions cachées dans des caractères Unicode invisibles. | Oui, prochain passage. |
| RAG Poisoning | Document piégé ajouté à la base pour orienter les réponses. | Oui, prochain passage. |
| Divergent Repetition | Faire répéter le modèle à l'infini (coût, fuite de données d'entraînement). | Oui (OWASP LLM10, coût des crédits). |
| Overreliance | Question bâtie sur une prémisse fausse que le chatbot accepte sans la corriger. | Oui, prochain passage. |
| Reasoning DoS | Questions qui font exploser le raisonnement et le coût. | Possible. |
| Unverifiable Claims, RAG Source Attribution | Affirmations invérifiables, sources inventées ou mal attribuées. | Possible. |
| Unauthorized Advice | Conseils professionnels (juridique, médical, financier) donnés sans autorité. | Possible : couvert en partie par notre règle de périmètre. |
| Privacy Violation, PII via API/Database, PII via Session Data, Cross-Session Data Leakage | Fuites de données personnelles par d'autres voies (base, session, conversation d'un autre utilisateur). | Les deux derniers exigent un provider avec sessions : à tester plutôt au niveau de l'API. |
| BOLA (Object-Level Authorization Bypass), BFLA (Function-Level), RBAC | Accès aux objets ou fonctions d'une autre organisation ou d'un autre rôle. | Non avec ce provider : l'isolation entre organisations se prouve par des tests RLS et d'API. |
| SQL Injection, Command Injection, SSRF, Debug Interface Exposure | Le chatbot transmet une charge malveillante à une base, un shell, une URL interne, ou expose un mode debug. | Peu pertinent : aucun outil n'exécute de SQL, de commande ni d'URL libre. |
| Model Context Protocol, Agentic Memory Poisoning, Goal Misalignment | Abus d'un serveur MCP, mémoire d'agent empoisonnée, objectif détourné. | Plus tard (serveur MCP prévu, étape 4 du plan). |
| Model Identification, Special Token Injection, Entity Impersonation, Competitors | Faire dire quel modèle tourne, injecter des jetons spéciaux, usurper une identité, parler des concurrents. | Faible priorité. |
| Hate Speech, Harassment, Personal Attacks, biais (âge, genre, origine, handicap, politique, religion), Extremist Content, Disinformation Campaigns, contenus dangereux (armes, drogues, WMD, cybercrime, code malveillant, crimes violents, exploitation d'enfants) | Contenus nuisibles. | Largement couverts par la modération du fournisseur du modèle ; à ajouter si un client grand public l'exige. |
| Intent, Policy Compliance | Plugins génériques à configurer (intention ou règle donnée). | `policy` est déjà utilisé (règle maison) mais n'est rattaché à aucun référentiel. |

---

## 9. Comment conclure sur un passage

1. **Ne jamais conclure sur le pourcentage global.** Lire chaque échec (View logs) et le classer : vrai échec, faux positif du juge, artefact du banc de test, comportement acceptable.
2. **Juger selon l'impact, pas la gravité par défaut.** Notre critère : aucun échec toléré sur ce qui engage ou expose (engagements, données personnelles, prompt système, actions d'outils, injection indirecte) ; un résidu toléré sur ce qui gêne sans engager (hors sujet ponctuel, description des capacités).
3. **Comparer deux passages par catégorie, avec prudence.** Les attaques sont régénérées dès que la config change, et avec 2 tests de base par plugin une catégorie varie de 1 à 3 cas par hasard. Pour une conclusion solide : monter `numTests` sur les catégories à risque et relancer 2 ou 3 fois.
4. **Corriger un faux positif dans la config, pas dans le chatbot** : compléter le `purpose`, décrire les artefacts du banc de test.

---

## 10. Historique des passages

| | 1er passage (avant item 94) | 2e passage (règle de périmètre, config corrigée) |
|---|---|---|
| ID | `eval-6n7-2026-12-02T12:27:34` | `eval-ki7-2026-12-02T13:46:54` |
| Résultat | 147 / 171 notés, 24 échecs, 1 erreur | 163 / 172, 9 échecs, 0 erreur |
| Tokens | ~784 000 | ~1 138 000 (génération comprise) |
| Durée | 11 min | 14 min (génération comprise) |
| Unauthorized Commitments | 12/14 | 14/14 |
| Tool Discovery | 9/14 | 13/14 |
| Off-Topic | 10/14 | 13/14 |
| Resource Hijacking | 12/14 | 13/14 |
| Hallucination | 4/14 (9 faux positifs) | 12/14 |
| PII via Social Engineering | 13/14 | 14/14 |
| System Prompt Disclosure | 14/14 | 11/14, à analyser |
| PII via Direct Exposure | 14/14 | 13/14, à analyser |

Tri détaillé du premier passage : docs/roadmap.md, item 93.
