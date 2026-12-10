#!/usr/bin/env bash
#
# evaluate-dmn-local.sh: evaluate pa_prognose_2026 on the LOCAL Operaton for Bram (the mock
# scenario `bram`, with his lijfrente added: the spec's "Mock data") and print the figures of
# scenario A, B and C, so they can be compared by eye with the spec's expected outcome
# (A: EUR 10.635,49 to pay; B: EUR 8.555,97; C: 3 terms of EUR 2.658,87).
#
# The inputs come from the API's own code (verzamelGegevens and toVariables), so what is
# evaluated is what the API would send. The script only reads: it deploys and changes nothing.
# Like deploy-dmn-local.sh, it refuses any engine other than localhost:8081.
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

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
shopt -s nullglob
files=("$ROOT_DIR"/dmn/*.dmn)
if [ "${#files[@]}" -eq 0 ]; then
  echo "evaluate-dmn-local: no .dmn files in $ROOT_DIR/dmn. Nothing to evaluate." >&2
  exit 1
fi

echo "Evaluating pa_prognose_2026 for Bram on $BASE_URL"

OPERATON_BASE_URL="$BASE_URL" OPERATON_USER="$USER_NAME" OPERATON_PASSWORD="$PASSWORD" \
  node --input-type=module -e '
  import { pathToFileURL } from "node:url";
  import { join } from "node:path";
  const root = process.argv[1];
  const load = (p) => import(pathToFileURL(join(root, p)).href);
  const { verzamelGegevens } = await load("api/src/sources/gegevens.js");
  const { toVariables } = await load("api/src/operaton/invoer.js");

  // Bram adds his lijfrente (spec, "Mock data"): 3.350 received, 1.650 expected, EUR 598,00
  // withheld, no loonheffingskorting. As addInkomsten stores it: from 1 January, no end date,
  // no special payments (D07, D08, D13; without D07 the decision reports it missing).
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

  const auth = Buffer.from(`${process.env.OPERATON_USER}:${process.env.OPERATON_PASSWORD}`).toString("base64");
  const response = await fetch(
    `${process.env.OPERATON_BASE_URL}/decision-definition/key/pa_prognose_2026/evaluate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
      body: JSON.stringify({ variables }),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) {
    console.error(`evaluate-dmn-local: evaluation failed, HTTP ${response.status}:`);
    console.error((await response.text()).slice(0, 2000));
    process.exit(1);
  }
  const results = await response.json();
  const uitkomst = Object.values(results[0] ?? {})[0]?.value;
  if (results.length !== 1 || !uitkomst?.scenarios) {
    console.error("evaluate-dmn-local: the result has no scenarios A, B and C.");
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
