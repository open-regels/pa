#!/usr/bin/env bash
#
# deploy-dmn-local.sh: validate the decisions in dmn/ with the Linked Data Explorer, then deploy
# them to the LOCAL Operaton only.
#
# What it changes: creates (or, when a file changed, versions) the deployment "pa-dmn" on the
# local Operaton. Nothing else. Re-running it with unchanged files deploys nothing new: with
# deploy-changed-only=true and enable-duplicate-filtering=true, Operaton creates a new version
# only when a file changed since the last "pa-dmn" deployment.
#
# --force deploys a new version of every decision even when nothing changed since the last
# "pa-dmn" deployment (deploy-changed-only=false). Use it when another deployment made a newer
# version of a key, so that the newest version, which the API and the dev server evaluate, is
# the validated model from "pa-dmn" again. Since the Part 4 final review (I2) the DMN tests
# deploy under their own keys (`<id>_dmntest`, `<id>_test`), so that should not happen any more.
#
# After deploying, the script prints which deployment the newest pa_prognose_2026 comes from and
# warns when that is not "pa-dmn".
#
# Deploying to operaton.open-regels.nl is the owner's decision, made outside the builder's
# workflow (scripts/deploy-dmn-public.sh), so this script refuses any engine other than
# localhost:8081. There is no flag to skip the validation: when it fails, nothing is deployed.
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
DMN_DIR="$SCRIPT_DIR/../dmn"
DMN_DIR="$(cd "$DMN_DIR" && pwd)"
shopt -s nullglob
files=("$DMN_DIR"/*.dmn)
if [ "${#files[@]}" -eq 0 ]; then
  echo "deploy-dmn-local: no .dmn files in $DMN_DIR." >&2
  exit 1
fi

# Validate first. On a non-zero exit nothing is deployed (set -e stops the script).
bash "$SCRIPT_DIR/validate-dmn.sh" "${files[@]}"

args=(--form-string "deployment-name=$DEPLOYMENT_NAME" --form-string "deploy-changed-only=$CHANGED_ONLY")
if [ "$CHANGED_ONLY" = "true" ]; then
  args+=(--form-string "enable-duplicate-filtering=true")
fi
for file in "${files[@]}"; do
  args+=(-F "data-$(basename "$file")=@$file")
done

if [ "$CHANGED_ONLY" = "true" ]; then
  echo "Deploying ${#files[@]} file(s) to $BASE_URL"
else
  echo "Deploying ${#files[@]} file(s) to $BASE_URL (--force: a new version even when unchanged)"
fi
response=$(curl -sS --fail-with-body -u "$USER_NAME:$PASSWORD" "${args[@]}" \
  "$BASE_URL/deployment/create") || {
  echo "deploy-dmn-local: deployment failed:" >&2
  echo "$response" >&2
  exit 1
}

# Print the deployment id and, per decision, the version now active.
echo "$response" | node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const d = JSON.parse(s);
    const decisions = Object.values(d.deployedDecisionDefinitions ?? {});
    console.log(`Deployment ${d.id}`);
    if (decisions.length === 0) console.log("No changes: nothing new was deployed.");
    for (const def of decisions) console.log(`  ${def.key} version ${def.version}`);
  });
'

# The newest version of the entry decision, which the API evaluates, and its deployment.
definition=$(curl -sS --fail-with-body -u "$USER_NAME:$PASSWORD" \
  "$BASE_URL/decision-definition?key=$DECISION_KEY&latestVersion=true") || {
  echo "deploy-dmn-local: reading $DECISION_KEY failed:" >&2
  echo "$definition" >&2
  exit 1
}
deployment_id=$(echo "$definition" | node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const [def] = JSON.parse(s);
    if (def) process.stdout.write(def.deploymentId);
  });
')
if [ -z "$deployment_id" ]; then
  echo "deploy-dmn-local: $DECISION_KEY is not on the engine." >&2
  exit 1
fi
deployment=$(curl -sS --fail-with-body -u "$USER_NAME:$PASSWORD" \
  "$BASE_URL/deployment/$deployment_id") || {
  echo "deploy-dmn-local: reading deployment $deployment_id failed:" >&2
  echo "$deployment" >&2
  exit 1
}
echo "$definition" | DEPLOYMENT="$deployment" DEPLOYMENT_NAME="$DEPLOYMENT_NAME" node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const [def] = JSON.parse(s);
    const { name } = JSON.parse(process.env.DEPLOYMENT);
    console.log(`Active: ${def.key} version ${def.version}, definition id ${def.id}, deployment ${name}`);
    if (name !== process.env.DEPLOYMENT_NAME) {
      console.warn(
        `deploy-dmn-local: WARNING the newest ${def.key} comes from deployment ${name}, not ` +
          `${process.env.DEPLOYMENT_NAME}. Run bash scripts/deploy-dmn-local.sh --force.`
      );
    }
  });
'
