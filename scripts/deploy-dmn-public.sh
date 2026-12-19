#!/usr/bin/env bash
#
# deploy-dmn-public.sh: validate the decisions in dmn/ with the Linked Data Explorer, then deploy
# them to the PUBLIC Operaton at https://operaton.open-regels.nl/engine-rest.
#
# PA does not use what this script deploys. PA calculates with the version that is published in
# TriplyDB, in the deployment that publication names, and only the TTL App makes both. Use this
# script to try a model on the public engine.
#
# This script is the owner's: the builder never runs it without --dry-run or --evaluate.
#
# What it changes (plain run only): creates (or, when a file changed, versions) the deployment
# "pa-dmn" on the public Operaton. Nothing else. With deploy-changed-only=true and
# enable-duplicate-filtering=true, re-running it with unchanged files deploys nothing new.
#
# Credentials: a plain run needs OPERATON_PUBLIC_USERNAME and OPERATON_PUBLIC_PASSWORD in your
# environment and stops (exit 2) before validating when either is missing or empty. These names
# are the public engine's only: the local engine's OPERATON_USER and OPERATON_PASSWORD (read by
# the API, the dev server, test:dmn and the local scripts) never carry the public secret (Part 4
# final review I4). They are sent only to https://operaton.open-regels.nl (exact origin check)
# and only for POST /deployment/create and GET /version. They are handed to curl as a config on
# stdin (curl --config -), so they are never in the process list, a URL or a file, and are never
# printed. A control character in either value, or a colon in the user name, is refused (exit 2)
# before anything runs. curl runs with -q (no ~/.curlrc) and --proto =https. --dry-run and
# --evaluate need none: the evaluation and the reads of decisions are anonymous.
#
# There is no flag to skip the validation: when it fails, nothing is deployed. The target is fixed;
# there is no environment variable to point the script at another engine (use deploy-dmn-local.sh
# for localhost).
#
# Usage:
#   bash scripts/deploy-dmn-public.sh              validate, deploy, print version and definition id
#   bash scripts/deploy-dmn-public.sh --dry-run    validate, print what would be deployed, deploy nothing
#   bash scripts/deploy-dmn-public.sh --evaluate   deploy nothing; evaluate Bram on the deployed
#                                                  pa_prognose_2026, print the figures of A, B, C
#                                                  and check them against the spec
#
# Exit codes: 0 ok; 1 validation, deployment or evaluation failed, or --evaluate's figures differ
# from the spec; 2 usage, missing or refused credentials, or the LDE unreachable (from
# validate-dmn.sh).
#
# Environment:
#   OPERATON_PUBLIC_USERNAME  required for a plain run (never printed)
#   OPERATON_PUBLIC_PASSWORD  required for a plain run (never printed)
#   LDE_BASE_URL              default http://localhost:3001/v1 (see validate-dmn.sh); the LDE
#                             must be running
#
# Expected figures for --evaluate (the spec; scripts/evaluate-bram.mjs, shared with
# evaluate-dmn-local.sh): A: EUR 10.635,49 to pay; B: EUR 519,88 more a month, EUR 8.555,97 to
# pay; C: 4 terms: 3 x EUR 2.658,87 and EUR 2.658,88, nothing left to pay.

set -euo pipefail

BASE_URL="https://operaton.open-regels.nl/engine-rest"
DEPLOYMENT_NAME="pa-dmn"
DECISION_KEY="pa_prognose_2026"

mode="deploy"
case "${1:-}" in
  "") ;;
  --dry-run) mode="dry-run" ;;
  --evaluate) mode="evaluate" ;;
  *)
    echo "usage: bash scripts/deploy-dmn-public.sh [--dry-run | --evaluate]" >&2
    exit 2
    ;;
esac
if [ "$#" -gt 1 ]; then
  echo "usage: bash scripts/deploy-dmn-public.sh [--dry-run | --evaluate]" >&2
  exit 2
fi

# A plain run needs the owner's credentials: stop before any validation or network call.
if [ "$mode" = "deploy" ]; then
  if [ -z "${OPERATON_PUBLIC_USERNAME:-}" ] || [ -z "${OPERATON_PUBLIC_PASSWORD:-}" ]; then
    echo "deploy-dmn-public: OPERATON_PUBLIC_USERNAME and OPERATON_PUBLIC_PASSWORD must both be set (and not empty)" >&2
    echo "to deploy to $BASE_URL. Nothing was validated or deployed." >&2
    exit 2
  fi
  # curl reads its config line by line: a control character (a newline above all) in a value could
  # add a directive of its own, and a colon in the user name would shift the basic-auth split.
  # The values are never echoed.
  case "$OPERATON_PUBLIC_USERNAME" in
    *[[:cntrl:]]*)
      echo "deploy-dmn-public: OPERATON_PUBLIC_USERNAME contains a control character. Nothing was validated or deployed." >&2
      exit 2
      ;;
    *:*)
      echo "deploy-dmn-public: OPERATON_PUBLIC_USERNAME contains a colon. Nothing was validated or deployed." >&2
      exit 2
      ;;
  esac
  case "$OPERATON_PUBLIC_PASSWORD" in
    *[[:cntrl:]]*)
      echo "deploy-dmn-public: OPERATON_PUBLIC_PASSWORD contains a control character. Nothing was validated or deployed." >&2
      exit 2
      ;;
  esac
fi

# curl with the credentials, for the engine origin only. The user line goes to curl on stdin
# (--config -): not in the process list, not in a file, not in a URL, never printed.
curl_auth() {
  # The URL actually requested is the last argument: it must be on the engine origin.
  case "${!#}" in
    https://operaton.open-regels.nl/engine-rest/*) ;;
    *)
      echo "deploy-dmn-public: refusing to send credentials to ${!#}." >&2
      return 1
      ;;
  esac
  local user="${OPERATON_PUBLIC_USERNAME//\\/\\\\}" pass="${OPERATON_PUBLIC_PASSWORD//\\/\\\\}"
  user="${user//\"/\\\"}"
  pass="${pass//\"/\\\"}"
  printf 'user = "%s:%s"\n' "$user" "$pass" | curl -q --proto "=https" --config - "$@"
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DMN_DIR="$ROOT_DIR/dmn"
shopt -s nullglob
files=("$DMN_DIR"/*.dmn)
if [ "${#files[@]}" -eq 0 ]; then
  echo "deploy-dmn-public: no .dmn files in $DMN_DIR." >&2
  exit 1
fi

# --evaluate only reads the engine: the validation is about what is deployed, so it is skipped.
if [ "$mode" != "evaluate" ]; then
  # Validate first. On a non-zero exit nothing is deployed (set -e stops the script).
  bash "$SCRIPT_DIR/validate-dmn.sh" "${files[@]}"
fi

if [ "$mode" = "dry-run" ]; then
  echo
  echo "Dry run: nothing is deployed. A plain run would deploy ${#files[@]} file(s):"
  for file in "${files[@]}"; do
    echo "  $(basename "$file")"
  done
  echo "  deployment name:     $DEPLOYMENT_NAME (deploy-changed-only=true, enable-duplicate-filtering=true)"
  echo "  target:              $BASE_URL"
  echo "  credentials:         a plain run needs OPERATON_PUBLIC_USERNAME and OPERATON_PUBLIC_PASSWORD in the"
  echo "                       environment (used only for the deployment and GET /version)"
  echo "  then reads:          the engine version, and $DECISION_KEY (latest version, definition id)"
  exit 0
fi

if [ "$mode" = "evaluate" ]; then
  echo "Evaluating $DECISION_KEY for Bram on $BASE_URL (read-only, nothing is deployed)"

  # No credentials: the public engine evaluates anonymously.
  node "$SCRIPT_DIR/evaluate-bram.mjs" "$BASE_URL"
  exit 0
fi

args=(--form-string "deployment-name=$DEPLOYMENT_NAME" --form-string "deploy-changed-only=true" --form-string "enable-duplicate-filtering=true")
for file in "${files[@]}"; do
  args+=(-F "data-$(basename "$file")=@$file")
done

echo "Deploying ${#files[@]} file(s) to $BASE_URL"
response=$(curl_auth -sS --fail-with-body "${args[@]}" "$BASE_URL/deployment/create") || {
  echo "deploy-dmn-public: deployment failed:" >&2
  echo "$response" >&2
  exit 1
}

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

# The version and definition id now active for the decision (also when nothing new was deployed).
definition=$(curl -sS --fail-with-body \
  "$BASE_URL/decision-definition?key=$DECISION_KEY&latestVersion=true") || {
  echo "deploy-dmn-public: reading $DECISION_KEY failed:" >&2
  echo "$definition" >&2
  exit 1
}
echo "$definition" | DECISION_KEY="$DECISION_KEY" node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const [def] = JSON.parse(s);
    if (!def) {
      console.error(`deploy-dmn-public: ${process.env.DECISION_KEY} is not on the engine.`);
      process.exit(1);
    }
    console.log(`Newest: ${def.key} version ${def.version}, definition id ${def.id}`);
    console.log("PA uses this only after publication in the TTL App.");
  });
'

# The engine version (the plan's Step 2); the deployment is already done, so a failure only warns.
version=$(curl_auth -sS --fail-with-body "$BASE_URL/version") || version=""
echo "$version" | node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d)).on("end", () => {
    try {
      console.log(`Engine version: ${JSON.parse(s).version}`);
    } catch {
      console.log("Engine version: could not be read");
    }
  });
'
