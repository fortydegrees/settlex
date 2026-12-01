#!/usr/bin/env bash

set -euo pipefail

# Normalize only legacy names that have no canonical counterpart.
while IFS= read -r legacy_name; do
  canonical_name="${legacy_name/SETTLEX_/SETTLEHEX_}"
  if ! declare -p "$canonical_name" >/dev/null 2>&1; then
    export "$canonical_name=${!legacy_name}"
  fi
done < <(compgen -v SETTLEX_)

if [ -n "${SETTLEHEX_ROOT_DIR:-}" ]; then
  ROOT_DIR="$SETTLEHEX_ROOT_DIR"
elif [ -f .env.prod ] || [ -f infra/docker-compose.prod.yml ] || [ -z "${BASH_SOURCE[0]:-}" ]; then
  # SSH starts here even when a new installation only has its environment file.
  ROOT_DIR="$(pwd)"
else
  ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fi
COMPOSE_FILE="infra/docker-compose.prod.yml"
REMOTE="${SETTLEHEX_DEPLOY_REMOTE:-origin}"
BRANCH="${SETTLEHEX_DEPLOY_BRANCH:-main}"
REPO_URL="${SETTLEHEX_DEPLOY_REPO_URL:-https://github.com/fortydegrees/settlex.git}"
HEALTH_URL="${SETTLEHEX_HEALTH_URL:-https://settlehex.com}"

cd "$ROOT_DIR"

if [ ! -f .env.prod ]; then
  echo "Missing .env.prod in ${ROOT_DIR}." >&2
  exit 1
fi

ensure_git_checkout() {
  if [ ! -e .git ]; then
    echo "Initializing Git checkout in ${ROOT_DIR}."
    git init
  fi

  if ! git remote get-url "$REMOTE" >/dev/null 2>&1; then
    git remote add "$REMOTE" "$REPO_URL"
  fi
}

get_env_value() {
  local key="$1"
  sed -n "s/^${key}=//p" .env.prod | tail -n 1
}

require_env_key() {
  local key="$1"
  local value
  value="$(get_env_value "$key")"
  if [[ ! "$value" =~ [^[:space:]] ]]; then
    echo "Missing required production env key in .env.prod: ${key}" >&2
    exit 1
  fi
}

required_env_keys=(
  DATABASE_URL
  POSTGRES_DB
  POSTGRES_USER
  POSTGRES_PASSWORD
  PUBLIC_APP_URL
  NEXT_PUBLIC_GAME_SERVER_ORIGIN
  GAME_SERVER_INTERNAL_URL
  SITE_HOST
  BETTER_AUTH_SECRET
  BETTER_AUTH_URL
  VAPID_SUBJECT
  VAPID_PUBLIC_KEY
  VAPID_PRIVATE_KEY
)

for key in "${required_env_keys[@]}"; do
  require_env_key "$key"
done

ensure_git_checkout

old_sha=""
if git rev-parse --verify HEAD >/dev/null 2>&1; then
  if ! git diff --quiet --ignore-submodules -- ||
    ! git diff --cached --quiet --ignore-submodules --; then
    echo "Production checkout has tracked local changes; refusing to overwrite them." >&2
    git status --short >&2
    exit 1
  fi
  old_sha="$(git rev-parse HEAD)"
fi
git fetch "$REMOTE" "$BRANCH"
new_sha="$(git rev-parse "${REMOTE}/${BRANCH}")"
if [ -n "${SETTLEHEX_DEPLOY_EXPECTED_SHA:-}" ] && [ "$new_sha" != "$SETTLEHEX_DEPLOY_EXPECTED_SHA" ]; then
  echo "Remote branch no longer matches the verified commit; refusing deployment." >&2
  exit 1
fi

backup_database() {
  local postgres_user postgres_db backup_dir backup_path short_sha
  postgres_user="$(get_env_value POSTGRES_USER)"
  postgres_db="$(get_env_value POSTGRES_DB)"
  backup_dir="${SETTLEHEX_DB_BACKUP_DIR:-backups}"
  short_sha="${new_sha:0:12}"
  backup_path="${backup_dir}/prod-before-${short_sha}-$(date -u +"%Y%m%dT%H%M%SZ")-$$.sql"

  mkdir -p "$backup_dir"
  docker compose --env-file .env.prod -f "$COMPOSE_FILE" up -d --wait postgres
  if ! (umask 077; docker compose --env-file .env.prod -f "$COMPOSE_FILE" exec -T postgres \
    pg_dump -U "$postgres_user" "$postgres_db" </dev/null > "${backup_path}.tmp"); then
    rm -f "${backup_path}.tmp"
    return 1
  fi
  mv "${backup_path}.tmp" "$backup_path"
  echo "Wrote database backup: ${backup_path}"
}

if [ -z "$old_sha" ]; then
  # A new host has no previous Compose stack. The inner deploy backs up before migrating.
  if [ -f "$COMPOSE_FILE" ]; then backup_database; fi
  git checkout --detach --no-overwrite-ignore "$new_sha"
else
  if [ "$old_sha" != "$new_sha" ]; then
    changed_paths="$(git diff --name-only "$old_sha" "$new_sha" --)"
    if grep -Eq '^(lib/server/db/sql/|scripts/db/|package\.json$|pnpm-lock\.yaml$)' <<< "$changed_paths"; then
      backup_database
    fi
  fi
  git reset --hard "$new_sha"
fi

export SETTLEHEX_BUILD_SHA="$new_sha"
export SETTLEHEX_BUILD_DATE="${SETTLEHEX_BUILD_DATE:-$(date -u +"%Y-%m-%dT%H:%M:%SZ")}"

infra/scripts/deploy-prod.sh

docker compose --env-file .env.prod -f "$COMPOSE_FILE" ps
curl --fail --silent --show-error --location "$HEALTH_URL" >/dev/null
echo "Live health check passed: ${HEALTH_URL}"
