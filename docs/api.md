# API publique (lecture)

Pour interroger ses corpus depuis son propre programme, sans passer par un outil IA (roadmap V2 G12). Incluse à partir
du palier **Solo**. Pour brancher Claude, Cursor ou n8n, voir plutôt `docs/mcp.md`.

- **Adresse** : `https://<domaine de l'application>/api/v1`
- **Authentification** : en-tête `Authorization: Bearer corpus_…`, avec une clé créée dans **Connecteurs** > **Vos corpus
  dans vos assistants IA**. Une clé en lecture seule suffit ; elle n'ouvre que les corpus choisis à sa création.
- **La clé reste sur votre serveur**, jamais dans une page web ou une application mobile : qui la lit dépense vos crédits
  et lit vos documents. L'API ne répond pas aux appels d'un navigateur depuis un autre site.
- Requêtes et réponses en JSON. Débit : 300 questions par minute et par clé, partagé avec le serveur MCP.
- Une recherche ou une réponse consomme des crédits comme une question. La liste des corpus est gratuite.

## GET /corpora

```bash
curl https://<domaine>/api/v1/corpora -H "Authorization: Bearer corpus_…"
```

```json
{ "corpora": [{ "id": "…", "name": "Catalogue", "type": "catalogue", "visibility": "public" }] }
```

## POST /search

Les extraits de documents les plus pertinents, sans réponse rédigée.

| Champ | |
|---|---|
| `query` | Question ou sujet, 2 000 caractères au plus |
| `corpus_id` | Facultatif si la clé n'ouvre qu'un corpus |

```bash
curl https://<domaine>/api/v1/search -H "Authorization: Bearer corpus_…" -H "Content-Type: application/json" \
  -d '{"corpus_id":"…","query":"tuile pour toit à faible pente"}'
```

```json
{ "corpus_id": "…", "results": [{ "document_id": "…", "document_name": "tuiles.pdf", "content": "…" }] }
```

## POST /answer

La réponse rédigée par le bot du corpus, avec son comportement. Aucune action n'est faite (courriel, rendez-vous) et la
conversation n'est pas enregistrée : renvoyez les échanges précédents dans `history`.

| Champ | |
|---|---|
| `question` | 4 000 caractères au plus |
| `corpus_id` | Facultatif si la clé n'ouvre qu'un corpus |
| `history` | Facultatif, 20 messages au plus : `{"role":"user" ou "assistant","content":"…"}` |

```json
{ "corpus_id": "…", "answer": "…", "sources": ["tuiles.pdf"], "truncated": false, "credits": 1 }
```

`truncated` vaut `true` si la réponse a atteint la longueur maximale. Comptez plusieurs secondes par réponse.

## Erreurs

Toujours `{ "error": { "code": "…", "message": "…" } }`. Appuyez-vous sur `code`, le message peut changer.

| Statut | `code` | |
|---|---|---|
| 400 | `invalid_request` | Champ absent ou invalide, ou `corpus_id` à préciser |
| 401 | `unauthorized` | Clé absente, inconnue ou révoquée |
| 402 | `quota_exceeded` | Crédits du mois épuisés |
| 403 | `plan_required` | Palier sans API |
| 404 | `corpus_not_found` | Corpus inconnu, ou non ouvert à la clé |
| 429 | `rate_limited` | Trop de requêtes : attendre le délai de l'en-tête `Retry-After` |
| 500 | `internal_error` | Réessayer plus tard |
