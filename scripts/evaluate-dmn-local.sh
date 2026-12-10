#!/usr/bin/env bash
#
# evaluate-dmn-local.sh: evaluate pa_prognose_2026 on the LOCAL Operaton for Bram (the mock
# scenario `bram`, with his lijfrente added and the list confirmed: the spec's "Mock data"),
# print the figures of scenario A, B and C, and check them against the spec's expected outcome:
# A: EUR 10.635,49 to pay; B: EUR 519,88 more a month, EUR 8.555,97 to pay; C: 4 terms:
# 3 x EUR 2.658,87 and EUR 2.658,88, nothing left to pay. Exits 1 when a figure differs.
#
# The evaluation is scripts/evaluate-bram.mjs, shared with deploy-dmn-public.sh --evaluate. The
# inputs come from the API's own code (verzamelGegevens and toVariables), so what is evaluated
# is what the API would send. The script only reads: it deploys and changes nothing. Like
# deploy-dmn-local.sh, it refuses any engine other than localhost:8081.
#
# Usage:
#   bash scripts/evaluate-dmn-local.sh
#
# Environment:
#   OPERATON_BASE_URL  default http://localhost:8081/engine-rest (must stay on localhost:8081)
#   OPERATON_USER      default demo
#   OPERATON_PASSWORD  default demo

set -euo pipefail

BASE_URL="${OPERATON_BASE_URL:-http://localhost:8081/engine-rest}"
BASE_URL="${BASE_URL%/}"
USER_NAME="${OPERATON_USER:-demo}"
PASSWORD="${OPERATON_PASSWORD:-demo}"

case "$BASE_URL" in
  http://localhost:8081 | http://localhost:8081/* | http://127.0.0.1:8081 | http://127.0.0.1:8081/*) ;;
  *)
    echo "evaluate-dmn-local: refusing to evaluate on $BASE_URL. Only localhost:8081 is allowed." >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
shopt -s nullglob
files=("$ROOT_DIR"/dmn/*.dmn)
if [ "${#files[@]}" -eq 0 ]; then
  echo "evaluate-dmn-local: no .dmn files in $ROOT_DIR/dmn. Nothing to evaluate." >&2
  exit 1
fi

echo "Evaluating pa_prognose_2026 for Bram on $BASE_URL"

OPERATON_USER="$USER_NAME" OPERATON_PASSWORD="$PASSWORD" \
  node "$SCRIPT_DIR/evaluate-bram.mjs" "$BASE_URL" --with-credentials
