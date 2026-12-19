#!/usr/bin/env bash
#
# deploy-dmn-local.sh: validate the decisions with the Linked Data Explorer, then deploy them to
# the LOCAL Operaton only: the current rules in dmn/, and the earlier versions in publications/.
#
# What it changes: creates (or, when a file changed, versions) on the local Operaton the deployment
# "pa-dmn" for dmn/, and "pa-dmn-<number>" for each publications/<number>/pa_prognose_2026.dmn that
# differs from the one in dmn/. Nothing else. Re-running it with unchanged files deploys nothing
# new: with deploy-changed-only=true and enable-duplicate-filtering=true, Operaton creates a new
# version only when a file changed since the last deployment of that name.
#
# The API finds a version on the local engine by its version tag (the number), never by "the
# newest". So the order of the deployments does not matter to it; at the end the script prints,
# per number, the definition the API uses, and fails when one is missing.
#
# --force deploys a new version of every decision even when nothing changed
# (deploy-changed-only=false). Use it when another deployment made a newer definition with the
# same version tag, so that the validated model is the one the API evaluates again.
#
# Deploying to operaton.open-regels.nl is the owner's decision, made outside the builder's
# workflow (the TTL App, or scripts/deploy-dmn-public.sh), so this script refuses any engine other
# than localhost:8081. There is no flag to skip the validation: when it fails, nothing is deployed.
#
# Usage:
#   bash scripts/deploy-dmn-local.sh            validate, deploy what changed
#   bash scripts/deploy-dmn-local.sh --force    validate, deploy a new version even when unchanged
#
# Environment:
#   OPERATON_BASE_URL  default http://localhost:8081/engine-rest (must stay on localhost:8081)
#   OPERATON_USER      default demo
#   OPERATON_PASSWORD  default demo
#   LDE_BASE_URL       default http://localhost:3001/v1 (see validate-dmn.sh)

set -euo pipefail

CHANGED_ONLY="true"
case "${1:-}" in
  "") ;;
  --force) CHANGED_ONLY="false" ;;
  *)
    echo "usage: bash scripts/deploy-dmn-local.sh [--force]" >&2
    exit 2
    ;;
esac
if [ "$#" -gt 1 ]; then
  echo "usage: bash scripts/deploy-dmn-local.sh [--force]" >&2
  exit 2
fi

BASE_URL="${OPERATON_BASE_URL:-http://localhost:8081/engine-rest}"
BASE_URL="${BASE_URL%/}"
USER_NAME="${OPERATON_USER:-demo}"
PASSWORD="${OPERATON_PASSWORD:-demo}"
DEPLOYMENT_NAME="pa-dmn"
DECISION_KEY="pa_prognose_2026"

case "$BASE_URL" in
  http://localhost:8081 | http://localhost:8081/* | http://127.0.0.1:8081 | http://127.0.0.1:8081/*) ;;
  *)
    echo "deploy-dmn-local: refusing to deploy to $BASE_URL. Only localhost:8081 is allowed." >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
MODEL="$DECISION_KEY.dmn"
shopt -s nullglob
files=("$ROOT_DIR"/dmn/*.dmn)
if [ "${#files[@]}" -eq 0 ]; then
  echo "deploy-dmn-local: no .dmn files in $ROOT_DIR/dmn." >&2
  exit 1
fi
earlier=()
for file in "$ROOT_DIR"/publications/*/"$MODEL"; do
  if ! cmp -s "$file" "$ROOT_DIR/dmn/$MODEL"; then earlier+=("$file"); fi
done

# Validate first. On a non-zero exit nothing is deployed (set -e stops the script).
bash "$SCRIPT_DIR/validate-dmn.sh" "${files[@]}" ${earlier[@]+"${earlier[@]}"}

# deploy <deployment name> <file>...: one deployment, and what it changed on the engine.
deploy() {
  local name="$1" args file response
  shift
  args=(--form-string "deployment-name=$name" --form-string "deploy-changed-only=$CHANGED_ONLY")
  if [ "$CHANGED_ONLY" = "true" ]; then
    args+=(--form-string "enable-duplicate-filtering=true")
  fi
  for file in "$@"; do
    args+=(-F "data-$(basename "$file")=@$file")
  done
  response=$(curl -sS --fail-with-body -u "$USER_NAME:$PASSWORD" "${args[@]}" \
    "$BASE_URL/deployment/create") || {
    echo "deploy-dmn-local: deployment $name failed:" >&2
    echo "$response" >&2
    exit 1
  }
  echo "$response" | NAME="$name" node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const d = JSON.parse(s);
      const decisions = Object.values(d.deployedDecisionDefinitions ?? {});
      console.log(`Deployment ${process.env.NAME} (${d.id})`);
      if (decisions.length === 0) console.log("  No changes: nothing new was deployed.");
      for (const def of decisions) console.log(`  ${def.key} version ${def.version}`);
    });
  '
}

if [ "$CHANGED_ONLY" = "true" ]; then
  echo "Deploying to $BASE_URL"
else
  echo "Deploying to $BASE_URL (--force: a new version even when unchanged)"
fi
for file in ${earlier[@]+"${earlier[@]}"}; do
  deploy "$DEPLOYMENT_NAME-$(basename "$(dirname "$file")")" "$file"
done
deploy "$DEPLOYMENT_NAME" "${files[@]}"

# Per published number, the definition the API uses: the newest one with that version tag.
for map in "$ROOT_DIR"/publications/*/; do
  number="$(basename "$map")"
  definition=$(curl -sS --fail-with-body -u "$USER_NAME:$PASSWORD" \
    "$BASE_URL/decision-definition?key=$DECISION_KEY&versionTag=$number&sortBy=version&sortOrder=desc&maxResults=1") || {
    echo "deploy-dmn-local: reading version $number of $DECISION_KEY failed:" >&2
    echo "$definition" >&2
    exit 1
  }
  echo "$definition" | NUMBER="$number" node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const [def] = JSON.parse(s);
      if (!def) {
        console.error(`deploy-dmn-local: version ${process.env.NUMBER} is not on the engine.`);
        process.exit(1);
      }
      console.log(`Version ${process.env.NUMBER}: definition id ${def.id}`);
    });
  '
done
