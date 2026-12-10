#!/usr/bin/env bash
#
# deploy-dmn-public.sh: validate the decisions in dmn/ with the Linked Data Explorer, then deploy
# them to the PUBLIC Operaton at https://operaton.open-regels.nl/engine-rest.
#
# This script is the owner's: the builder never runs it without --dry-run or --evaluate.
#
# What it changes (plain run only): creates (or, when a file changed, versions) the deployment
# "pa-dmn" on the public Operaton. Nothing else. With deploy-changed-only=true and enable-duplicate-filtering=true, re-running it with
# unchanged files deploys nothing new.
#
# Credentials: a plain run needs OPERATON_USERNAME and OPERATON_PASSWORD in your environment and
# stops (exit 2) before validating when either is missing or empty. They are sent only to
# https://operaton.open-regels.nl (exact origin check) and only for POST /deployment/create and
# GET /version. They are handed to curl as a config on stdin (curl --config -), so they are never
# in the process list, a URL or a file, and are never printed. A control character in either value,
# or a colon in the user name, is refused (exit 2) before anything runs. curl runs with -q (no
# ~/.curlrc) and --proto =https. --dry-run and --evaluate need
# none: the evaluation and the reads of decisions are anonymous.
#
# There is no flag to skip the validation: when it fails, nothing is deployed. The target is fixed;
# there is no environment variable to point the script at another engine (use deploy-dmn-local.sh
# for localhost).
#
# Usage:
#   bash scripts/deploy-dmn-public.sh              validate, deploy, print version and definition id
#   bash scripts/deploy-dmn-public.sh --dry-run    validate, print what would be deployed, deploy nothing
#   bash scripts/deploy-dmn-public.sh --evaluate   deploy nothing; evaluate Bram on the deployed
#                                                  pa_prognose_2026 and print the figures of A, B, C
#
# Exit codes: 0 ok; 1 validation, deployment or evaluation failed; 2 usage, missing or refused
# credentials, or the LDE unreachable (from validate-dmn.sh).
#
# Environment:
#   OPERATON_USERNAME  required for a plain run (never printed)
#   OPERATON_PASSWORD  required for a plain run (never printed)
#   LDE_BASE_URL       default http://localhost:3001/v1 (see validate-dmn.sh); the LDE must be running
#
# Expected figures for --evaluate (the spec): A: EUR 10.635,49 to pay; B: EUR 8.555,97;
# C: 3 terms of EUR 2.658,87.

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
  if [ -z "${OPERATON_USERNAME:-}" ] || [ -z "${OPERATON_PASSWORD:-}" ]; then
    echo "deploy-dmn-public: OPERATON_USERNAME and OPERATON_PASSWORD must both be set (and not empty)" >&2
    echo "to deploy to $BASE_URL. Nothing was validated or deployed." >&2
    exit 2
  fi
  # curl reads its config line by line: a control character (a newline above all) in a value could
  # add a directive of its own, and a colon in the user name would shift the basic-auth split.
  # The values are never echoed.
  case "$OPERATON_USERNAME" in
    *[[:cntrl:]]*)
      echo "deploy-dmn-public: OPERATON_USERNAME contains a control character. Nothing was validated or deployed." >&2
      exit 2
      ;;
    *:*)
      echo "deploy-dmn-public: OPERATON_USERNAME contains a colon. Nothing was validated or deployed." >&2
      exit 2
      ;;
  esac
  case "$OPERATON_PASSWORD" in
    *[[:cntrl:]]*)
      echo "deploy-dmn-public: OPERATON_PASSWORD contains a control character. Nothing was validated or deployed." >&2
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
  local user="${OPERATON_USERNAME//\\/\\\\}" pass="${OPERATON_PASSWORD//\\/\\\\}"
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
  echo "  credentials:         a plain run needs OPERATON_USERNAME and OPERATON_PASSWORD in the"
  echo "                       environment (used only for the deployment and GET /version)"
  echo "  then reads:          the engine version, and $DECISION_KEY (latest version, definition id)"
  exit 0
fi

if [ "$mode" = "evaluate" ]; then
  echo "Evaluating $DECISION_KEY for Bram on $BASE_URL (read-only, nothing is deployed)"

  OPERATON_BASE_URL="$BASE_URL" DECISION_KEY="$DECISION_KEY" \
    node --input-type=module -e '
    import { pathToFileURL } from "node:url";
    import { join } from "node:path";
    const root = process.argv[1];
    const load = (p) => import(pathToFileURL(join(root, p)).href);
    const { verzamelGegevens } = await load("api/src/sources/gegevens.js");
    const { toVariables } = await load("api/src/operaton/invoer.js");

    // Bram adds his lijfrente (spec, "Mock data"), exactly as evaluate-dmn-local.sh does.
    const sandbox = {
      lijfrentes: [{
        bronId: "b-9fwd",
        naam: "Lijfrente",
        uitvoerder: "Verzekeraar",
        type: "LIJFRENTE",
        lhkStatus: "NEE",
        ingangsdatum: "2026-01-01",
        einddatum: null,
        bijzondereUitkeringen: 0,
        brutoGerealiseerd: 3350,
        brutoVerwacht: 1650,
        ingehoudenLh: 598,
        ingehoudenZvw: 162.48,
      }],
      compleetBevestigd: true,
      lhkAntwoorden: {},
    };
    const variables = toVariables(await verzamelGegevens("bram", sandbox));

    // No Authorization header: the public engine takes no credentials.
    const response = await fetch(
      `${process.env.OPERATON_BASE_URL}/decision-definition/key/${process.env.DECISION_KEY}/evaluate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variables }),
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) {
      console.error(`deploy-dmn-public: evaluation failed, HTTP ${response.status}:`);
      console.error((await response.text()).slice(0, 2000));
      process.exit(1);
    }
    const results = await response.json();
    const uitkomst = Object.values(results[0] ?? {})[0]?.value;
    if (results.length !== 1 || !uitkomst?.scenarios) {
      console.error("deploy-dmn-public: the result has no scenarios A, B and C.");
      process.exit(1);
    }
    const show = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : String(v));
    for (const naam of ["A", "B", "C"]) {
      console.log(`Scenario ${naam}`);
      for (const [veld, waarde] of Object.entries(uitkomst.scenarios[naam] ?? {})) {
        console.log(`  ${veld.padEnd(24)} ${show(waarde)}`);
      }
    }
    console.log(`F12 status: ${uitkomst.F12?.status}`);
  ' "$ROOT_DIR"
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
    console.log(`Active: ${def.key} version ${def.version}, definition id ${def.id}`);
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
