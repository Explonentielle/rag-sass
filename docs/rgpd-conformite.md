# Conformité RGPD — items 20-E et 20-F (roadmap)

Les parties A-D de l'item 20 (rétention/purge, suppression à la demande,
chiffrement, logs) sont implémentées côté code — voir `docs/roadmap.md`
item 20. Ce document couvre les deux parties "hors code" qui restaient
ouvertes : E (sous-traitants) et F (documentation/gabarits).

**Ceci n'est pas un avis juridique.** C'est un brouillon de travail pour
aller vite sur un pilote — à faire relire par un professionnel du droit
avant tout usage avec de vrais clients payants, en particulier si leurs
visiteurs sont des particuliers (RGPD art. 28 pour la relation
sous-traitant/responsable de traitement).

---

## E. Sous-traitants tiers

Corpus.ai (le produit) agit comme **sous-traitant** pour le compte de
chaque client pilote (le **responsable de traitement** pour les données
de ses propres visiteurs/clients). Corpus.ai fait lui-même appel à des
sous-traitants ultérieurs :

| Sous-traitant | Rôle | Données concernées | Localisation |
|---|---|---|---|
| **Supabase** | Base de données, authentification, stockage de fichiers | Comptes utilisateurs, documents uploadés, conversations (chiffrées) | UE : Paris (`eu-west-3`) |
| **OpenAI** | Génération d'embeddings et de réponses de chat | Contenu des questions/réponses et extraits de documents, envoyés à l'API à chaque requête | Hors UE (US) — OpenAI n'entraîne pas ses modèles sur les données envoyées via l'API par défaut, mais le **transfert** des données hors UE doit être documenté et couvert par les clauses contractuelles types (CCT) d'OpenAI (disponibles dans leur Data Processing Addendum) |
| **OVH** (VPS) | Hébergement d'Elasticsearch (index de recherche : segments de texte et vecteurs), du service OCR et du travailleur d'import de catalogue, auto-hébergés par Corpus.ai (voir `docs/deployment.md`) | Contenu des documents indexés, fichiers passés à l'OCR (non conservés), fichiers de catalogue lus pendant l'import (gardés dans Supabase Storage) | Canada (hors UE). Déplacement vers la France décidé le 2026-12-14, avant le lancement (`docs/roadmap-v2.md` P0.5) |
| **Vercel** | Hébergement de l'application | Aucune donnée persistée côté Vercel (stateless, les données vivent dans Supabase et Elasticsearch), journaux d'infrastructure possibles | Fonctions exécutées à Paris (`cdg1`, `vercel.json`) ; société américaine |
| **Resend** | Envoi des emails : invitations et changement d'email (SMTP de Supabase), notifications au propriétaire d'un corpus, rappels de tâches, alertes de quota (`lib/email.ts`) | Adresses des destinataires ; dans les notifications, résumé et coordonnées des prospects et fichiers joints par les visiteurs | À vérifier (région du compte Resend) |
| **Google, Microsoft, Notion, Dropbox** (connecteurs) | Seulement pour une organisation qui connecte un compte (page Connecteurs, `lib/connectors/oauthProviders.ts`) : import de fichiers, enregistrement de documents, agenda | Fichiers choisis par l'utilisateur, jetons d'accès (chiffrés), rendez-vous créés | Selon le fournisseur, à documenter avant d'ouvrir les connecteurs à des clients |
| **Stockage S3 des sauvegardes** (au choix du fondateur : OVH Object Storage ou Scaleway recommandés) | Copie hors du VPS des sauvegardes quotidiennes (roadmap V2 P6.17) | Tout ce que contiennent la base (comptes, documents, conversations et prospects chiffrés), les fichiers de Storage et l'index de recherche ; chiffré avant l'envoi par `rclone crypt` si `BACKUP_ENCRYPTION_PASSWORD` est posée (le fournisseur ne voit alors ni contenu ni nom de fichier) | À choisir en France (région UE au minimum) ; à préciser ici une fois le compte ouvert |
| **Stripe** | Paiement et gestion des abonnements (item 53/55) | Identité du client payeur, moyen de paiement (jamais stocké côté Corpus.ai, géré entièrement par Stripe) | UE/US selon traitement, couvert par les clauses contractuelles types de Stripe |

**Lecture des fichiers par l'IA (item 63)** : quand le propriétaire d'un chatbot
active la lecture des fichiers envoyés par ses visiteurs, le texte de ces
fichiers (factures, devis, scans, pouvant contenir des données personnelles)
est envoyé à OpenAI à chaque question de la conversation, et stocké chiffré
dans Supabase avec la conversation (supprimé avec elle, rétention de 90 jours
comprise). Le propriétaire doit en informer ses visiteurs dans sa mention.

**Sauvegardes (roadmap V2 P6.17, `docs/deployment.md` section 14)** : une
sauvegarde par nuit de la base Supabase (`pg_dump`), des fichiers de Storage
et de l'index Elasticsearch, d'abord sur le disque du VPS (dossier
`backups/`, accès SSH du fondateur seulement), puis recopiée chez le
fournisseur S3 ci-dessus. Les messages et prospects y restent chiffrés comme
dans la base (la clé `CONVERSATION_ENCRYPTION_KEY` n'est pas dans les
sauvegardes). Durées de conservation, à reprendre dans le registre (F.1) et
la politique de confidentialité :
- base et index : 7 copies quotidiennes et 4 hebdomadaires, donc une donnée
  supprimée dans l'application reste au plus **environ 4 semaines** dans les
  copies du VPS ;
- fichiers de Storage : un fichier supprimé dans l'application reste
  **30 jours** dans la copie du VPS ;
- copie S3 : même contenu que le VPS ; un fichier qui en sort (rétention
  ci-dessus) est encore gardé **14 jours** dans un dossier `deleted/`, soit au
  plus environ 6 semaines pour la base et l'index, 44 jours pour un fichier.

Une demande d'effacement est donc appliquée tout de suite en production et
disparaît des sauvegardes au terme de ces durées, sans action manuelle ; en
cas de restauration d'une copie antérieure, refaire les effacements demandés
depuis sa date.

**Accès MCP (item 97)** : quand un client crée une clé d'API et branche un
outil IA (Claude, Cursor, n8n…), les extraits et documents demandés par cet
outil lui sont envoyés. Cet outil est choisi et contrôlé par le client, sous
sa responsabilité : ce n'est pas un sous-traitant de Corpus.ai. La clé peut
être limitée à certains corpus et révoquée à tout moment ; les journaux ne
gardent ni question ni extrait. Une clé en écriture (item 99) peut aussi
ajouter des documents à tout corpus sauf une Analyse de documents (Documents
internes, Site et FAQ, Catalogue produits) : ce sont des données que le
client choisit de confier à Corpus.ai, traitées comme un envoi de fichier ;
chaque document ajouté ainsi garde la clé qui l'a ajouté.

**À faire avant le premier client pilote réel** :
- Région Supabase : confirmée, Paris (`eu-west-3`).
- Télécharger le Data Processing Addendum d'OpenAI (disponible sur leur
  site, signature électronique standard) — le conserver comme preuve de
  conformité pour le registre de traitement.
- VPS OVH (Elasticsearch, OCR, travailleur) : aujourd'hui au Canada, à
  déplacer en France avant le lancement (`docs/roadmap-v2.md` P0.5). Les
  sauvegardes locales (dossier `backups/` du VPS) sont au même endroit que
  lui, donc au Canada jusqu'au déménagement.
- Fournisseur S3 des sauvegardes : en choisir un en France, chiffrement
  activé (`BACKUP_ENCRYPTION_PASSWORD`), et l'ajouter au registre.

---

## F. Documentation à produire

### F.1 — Registre de traitement minimal

Un tableau simple à tenir à jour (ex. dans ce fichier, ou un tableur) :

| Traitement | Finalité | Données | Base légale | Durée de conservation | Qui y a accès |
|---|---|---|---|---|---|
| Compte utilisateur Corpus.ai | Fournir le service aux clients pilotes | Email, mot de passe (géré par Supabase Auth) | Exécution du contrat | Durée du compte | Équipe Corpus.ai (admin technique) |
| Conversations du chatbot | Fournir des réponses pertinentes au visiteur du client | Questions posées, réponses générées, extraits de documents cités | Intérêt légitime du client (support/vente) | 90 jours (purge automatique, voir item 20-A) | Le client (son équipe), Corpus.ai (support technique) |
| Documents uploadés | Alimenter la base de connaissance du chatbot | Contenu des documents fournis par le client | Exécution du contrat | Durée du chatbot actif | Le client, Corpus.ai (support technique) |
| Corbeilles (conversations et documents) | Permettre de revenir sur une suppression | Conversations et documents mis à la corbeille depuis le tableau de bord | Exécution du contrat | 30 jours, puis purge automatique (`lib/retentionPurge.ts`, `lib/documents/documentTrash.ts`) ; suppression définitive immédiate possible pour une conversation (demande RGPD) | Le client, Corpus.ai (support technique) |
| Journal des écritures MCP | Savoir quelle clé a changé quoi, restaurer une valeur | Clé, outil, corpus, résumé (titres, noms de réglages, jamais de contenu de visiteur), ancienne valeur des réglages | Intérêt légitime du client (traçabilité) | 90 jours, puis purge automatique (`lib/mcp/writeJournal.ts`) | Propriétaires et administrateurs de l'organisation |
| Fichiers d'import de catalogue | Créer les fiches produit | Fichier de catalogue envoyé | Exécution du contrat | Supprimé à la fin de l'import ; import annulé ou abandonné (7 jours sans fichier ni confirmation) : purge quotidienne (`lib/catalog/importFiles.ts`) | Le client, Corpus.ai (support technique) |
| Envois de fichiers MCP abandonnés | Indexer un fichier envoyé par un outil IA | Fichier déposé avec `get_upload_url` sans `finish_upload` | Exécution du contrat | Supprimé après 2 jours (`lib/documents/abandonedUploads.ts`) | Le client |

### F.2 — Mention à afficher aux visiteurs du widget public

Gabarit fourni par Corpus.ai, à adapter et afficher par **le client** sur
son propre site (à proximité du widget, ou dans sa politique de
confidentialité) :

> *Ce site utilise un assistant conversationnel propulsé par Corpus.ai.
> Les questions que vous posez et les réponses générées sont traitées
> pour vous fournir une réponse pertinente, et conservées pendant 90 jours
> maximum. Elles peuvent être transmises à des prestataires techniques
> (hébergement, génération de réponse par intelligence artificielle) dans
> le cadre strict de ce traitement. Vous pouvez demander la suppression
> de votre historique de conversation en contactant [CLIENT — à
> compléter].*

### F.3 — Gabarit de DPA (Data Processing Agreement) client

Points clés à couvrir dans le DPA signé avec chaque client pilote
(Corpus.ai = sous-traitant, client = responsable de traitement) —
squelette, pas un contrat prêt à signer :

1. **Objet** : traitement de données à caractère personnel des visiteurs
   du client dans le cadre du service de chatbot Corpus.ai.
2. **Durée** : alignée sur la durée du contrat commercial.
3. **Nature et finalité du traitement** : hébergement et traitement des
   conversations/documents pour fournir le service de chatbot.
4. **Catégories de données** : contenu des questions/réponses, documents
   fournis par le client, métadonnées techniques (horodatage, identifiant
   visiteur anonyme).
5. **Sous-traitants ultérieurs** : lister Supabase, OpenAI, OVH (VPS
   d'Elasticsearch, de l'OCR et du travailleur d'import), Vercel, Stripe,
   Resend, et les fournisseurs des connecteurs activés par le client
   (Google, Microsoft, Notion, Dropbox) (voir tableau E ci-dessus), avec
   obligation d'information préalable en cas de changement.
6. **Sécurité** : chiffrement applicatif des messages (AES-256-GCM),
   isolation multi-tenant par organisation (RLS Postgres + filtre
   applicatif Elasticsearch), purge automatique après 90 jours.
7. **Droits des personnes concernées** : procédure de suppression à la
   demande (voir item 20-B, panneau de gestion des conversations côté
   client).
8. **Notification de violation de données** : délai d'information du
   client en cas d'incident (généralement 48-72h, à négocier).
9. **Sort des données en fin de contrat** : suppression ou restitution,
   délai.

**À faire avant le premier client pilote payant** : faire relire ce
squelette par un professionnel du droit, et le transformer en document
signable (ex. via une signature électronique simple).
