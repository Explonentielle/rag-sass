#!/usr/bin/env bash
# Mise en service guidée des sauvegardes sur le VPS (roadmap V2 P6.17, docs/deployment.md section 14) ; relançable sans risque.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=.env.prod
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

fail() { echo; echo "Arrêt : $1" >&2; exit 1; }
has() { grep -qE "^$1=.+" "$ENV_FILE"; }
encode() {
  local LC_ALL=C text=$1 out='' c i
  for ((i = 0; i < ${#text}; i++)); do
    c=${text:i:1}
    case $c in [a-zA-Z0-9._~-]) out+=$c ;; *) printf -v c '%%%02X' "'$c"; out+=${c/FFFFFFFFFFFFFF/} ;; esac
  done
  printf '%s' "$out"
}
# Une ligne vide du même nom est retirée ; les autres variables ne sont jamais touchées.
save() {
  [[ $2 != *"'"* ]] || fail "la valeur de $1 contient une apostrophe, choisissez-en une autre."
  sed -i "/^$1=\s*$/d" "$ENV_FILE"
  [[ -z $(tail -c1 "$ENV_FILE") ]] || echo >> "$ENV_FILE"
  printf "%s='%s'\n" "$1" "$2" >> "$ENV_FILE"
}
ask() { local v; read -rp "$1 : " v; printf '%s' "${v//[[:space:]]/}"; }
ask_hidden() { local v; read -rsp "$1 (rien ne s'affiche) : " v; echo >&2; printf '%s' "$v"; }

[[ -f $ENV_FILE ]] || fail "$ENV_FILE introuvable : lancez ce script avec le compte qui gère la production."
docker info >/dev/null 2>&1 || fail "ce compte n'a pas accès à Docker."
"${COMPOSE[@]}" ps --services --status running | grep -qx elasticsearch || fail "l'Elasticsearch de production ne tourne pas pour ce compte."

# Valeur mal saisie : --ressaisir redemande la base et le stockage, mais garde la phrase de chiffrement déjà utilisée.
if [[ ${1:-} == --ressaisir ]]; then
  sed -i -E '/^(SUPABASE_DB_URL|BACKUP_S3_(ENDPOINT|REGION|BUCKET|ACCESS_KEY_ID|SECRET_ACCESS_KEY))=/d' "$ENV_FILE"
fi

if has SUPABASE_DB_URL; then
  echo "1. Base Supabase : déjà renseignée."
else
  echo "1. Base Supabase. Dans Supabase : bouton Connect, puis « Session pooler », copiez la chaîne telle quelle."
  url=$(ask "Chaîne de connexion")
  [[ $url =~ ^postgres(ql)?://([^:@/]+)(:[^@]*)?@([^/@]+:5432)/(.+)$ ]] || fail "chaîne non reconnue : il faut celle du « Session pooler », port 5432."
  user=${BASH_REMATCH[2]} host=${BASH_REMATCH[4]} db=${BASH_REMATCH[5]}
  password=$(ask_hidden "Mot de passe de la base")
  [[ -n $password ]] || fail "mot de passe vide."
  save SUPABASE_DB_URL "postgresql://$user:$(encode "$password")@$host/$db"
fi

if has BACKUP_S3_BUCKET; then
  echo "2. Copie hors du VPS : déjà renseignée."
else
  echo "2. Copie hors du VPS (stockage S3 en France). Entrée pour passer : vous pourrez relancer ce script plus tard."
  endpoint=$(ask "Adresse du stockage (https://...)")
  if [[ -n $endpoint ]]; then
    [[ $endpoint == https://* ]] || fail "l'adresse doit commencer par https://"
    region=$(ask "Région (ex. gra, fr-par)")
    bucket=$(ask "Nom du compartiment")
    key=$(ask "Identifiant de la clé d'accès")
    secret=$(ask_hidden "Clé secrète")
    [[ -n $bucket && -n $key && -n $secret ]] || fail "il manque une valeur, rien n'a été enregistré pour le stockage."
    if ! has BACKUP_ENCRYPTION_PASSWORD; then
      phrase=$(openssl rand -hex 24)
      echo; echo "Phrase de chiffrement, à ranger MAINTENANT dans votre gestionnaire de mots de passe :"; echo "  $phrase"
      echo "Sans elle, la copie hors du VPS est illisible, y compris pour vous."
      read -rp "Tapez OUI quand c'est fait : " ok; [[ ${ok^^} == OUI ]] || fail "phrase non enregistrée, rien n'a été modifié pour le stockage."
      save BACKUP_ENCRYPTION_PASSWORD "$phrase"
    fi
    save BACKUP_S3_ENDPOINT "$endpoint"
    [[ -z $region ]] || save BACKUP_S3_REGION "$region"
    save BACKUP_S3_ACCESS_KEY_ID "$key"
    save BACKUP_S3_SECRET_ACCESS_KEY "$secret"
    save BACKUP_S3_BUCKET "$bucket"
  fi
fi

echo "3. Construction de l'image de sauvegarde (quelques minutes)..."
"${COMPOSE[@]}" build -q backup
echo "4. Elasticsearch prend sa nouvelle configuration (recherche coupée une minute au plus, aucune donnée perdue)..."
"${COMPOSE[@]}" up -d --wait --wait-timeout 180 elasticsearch || fail "Elasticsearch n'est pas revenu en 3 minutes : docker logs rag-saas-es-prod"
echo "5. Première sauvegarde..."
if ! "${COMPOSE[@]}" run --rm backup once; then
  fail "la première sauvegarde a échoué, la raison est dans la ligne « backup.step_failed » ci-dessus. Le service quotidien n'est pas lancé. Valeur mal saisie : bash scripts/setup-backup.sh --ressaisir"
fi
"${COMPOSE[@]}" run --rm backup verify
"${COMPOSE[@]}" up -d backup
echo; echo "Terminé : une sauvegarde passera chaque nuit."
has BACKUP_S3_BUCKET || echo "Attention : sans copie hors du VPS, perdre le VPS ferait perdre l'index et ces sauvegardes. Relancez ce script une fois le stockage créé."
