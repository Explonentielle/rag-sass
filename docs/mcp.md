# Serveur MCP : brancher ses corpus sur ses outils IA

Corpus.ai expose un serveur [MCP](https://modelcontextprotocol.io)
(Model Context Protocol) en **lecture seule**. Un outil IA compatible
(Claude Code, Claude Desktop, Cursor, n8n…) peut alors chercher dans les
corpus d'une organisation et lire ses documents, puis rédiger lui-même la
réponse. Disponible à partir du palier **Solo** (docs/roadmap.md item 97).

## 1. Créer une clé

**Connecteurs** > section **Vos corpus dans vos assistants IA**
(propriétaires et administrateurs). Les réglages de chaque corpus y mènent
aussi (« Brancher un assistant IA »).

1. Donner un nom à la clé, celui de l'outil qui l'utilisera (« Claude
   Desktop de Marie »).
2. Choisir les corpus accessibles dans le menu : tous (y compris ceux créés
   plus tard), ou une sélection. Une clé ne voit jamais rien d'autre.
3. Générer la clé, puis la copier (`corpus_…`) : elle n'est **affichée
   qu'une fois**, avec la configuration prête à copier pour Claude Code,
   Cursor et Claude Desktop. La base n'en garde qu'un hachage.

Une clé se révoque en un clic dans la même section (« Révoquer l'accès ») :
l'accès est coupé à la requête suivante.

## 2. Brancher l'outil

- **Adresse** : `https://<domaine de l'application>/api/mcp`
- **Transport** : HTTP « streamable » (sans état)
- **Authentification** : en-tête `Authorization: Bearer corpus_…`

**Claude Code**

```bash
claude mcp add --transport http corpus-ai https://<domaine>/api/mcp --header "Authorization: Bearer corpus_…"
```

**Cursor** (`.cursor/mcp.json` ou `~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "corpus-ai": {
      "url": "https://<domaine>/api/mcp",
      "headers": { "Authorization": "Bearer corpus_…" }
    }
  }
}
```

**Claude Desktop** : le plus simple est le relais `mcp-remote`, déclaré
dans `claude_desktop_config.json` (il transmet l'en-tête au serveur). Forme
reprise du README de `mcp-remote` (relu le 2026-12-07) :
- l'en-tête passe par une variable d'environnement : Claude Desktop sous
  Windows n'échappe pas les espaces des arguments quand il lance `npx` ;
- `--no-oauth` : sans lui, une clé refusée (401) déclenche une connexion
  OAuth dans le navigateur, que ce serveur ne propose pas ; avec lui, le
  démarrage s'arrête sur une erreur claire ;
- Node.js 18 ou plus : Claude Desktop utilise la version de Node du système.

```json
{
  "mcpServers": {
    "corpus-ai": {
      "command": "npx",
      "args": ["mcp-remote", "https://<domaine>/api/mcp", "--header", "Authorization:${AUTH_HEADER}", "--no-oauth"],
      "env": { "AUTH_HEADER": "Bearer corpus_…" }
    }
  }
}
```

**n8n** et autres clients : même adresse, transport HTTP streamable,
authentification par en-tête (`Authorization`, valeur `Bearer corpus_…`).
Les noms des réglages varient selon l'outil et sa version.

ChatGPT et claude.ai (web) exigent OAuth : pas encore pris en charge.

## 3. Outils exposés

| Outil | Rôle | Crédits |
|---|---|---|
| `list_corpora` | Corpus ouverts à la clé (identifiant, nom, type) | Non |
| `list_documents` | Documents indexés d'un corpus, filtre facultatif sur le nom | Non |
| `search_corpus` | Extraits les plus pertinents pour une question : même recherche que le chat (reformulation, recherche hybride, tri par pertinence), sans rédaction | Oui, comme une question |
| `get_document` | Texte indexé d'un document, coupé au-delà de 100 000 caractères | Non |

`corpus_id` est facultatif quand la clé n'ouvre qu'un corpus. Les recherches
sont limitées à 20 par minute et par clé, et s'arrêtent au quota mensuel de
l'organisation (sauf débit automatique activé).

## 4. Sécurité

- Lecture seule : aucun outil n'écrit, n'envoie ni ne supprime quoi que ce
  soit.
- Chaque requête vérifie la clé (hachage SHA-256, non révoquée, palier qui
  inclut le MCP), puis filtre sur l'organisation de la clé et sur ses corpus
  (Postgres et Elasticsearch).
- Les extraits renvoyés sont encadrés comme des **données, jamais des
  instructions**, et les fausses balises de source sont neutralisées
  (défense contre l'injection indirecte, item 89) : un document piégé ne
  doit pas piloter l'outil du client.
- Les journaux ne contiennent ni question ni extrait : longueurs, nombres
  et identifiants seulement.
- RGPD : les extraits partent vers l'outil IA choisi par le client, sous sa
  responsabilité (voir `docs/rgpd-conformite.md`).

## 5. Côté code

- `app/api/mcp/route.ts` : vérification de la clé, puis `createMcpHandler`
  du SDK officiel `@modelcontextprotocol/server` (v2), une instance par
  requête. Sert le protocole 2026-07-28 et, en repli sans état, les clients
  de 2025.
- `lib/mcp/server.ts` : les quatre outils. `lib/mcp/apiKeys.ts` : création,
  hachage et vérification des clés.
- `app/api/organizations/[id]/api-keys` : liste, création, révocation.
  `components/McpAccessKeys.tsx` : la section de la page Connecteurs
  (`app/dashboard/connecteurs/page.tsx`).
- Migration `0046_api_keys.sql` : table `api_keys`, règles RLS réservées
  aux propriétaires et administrateurs.
