#!/usr/bin/env bash
#
# validate-dmn.sh: validate DMN files with the Linked Data Explorer (LDE) before any deployment.
#
# Sends each file to POST ${LDE_BASE_URL}/dmns/validate with the body {"content": "<DMN XML>"}
# and prints, per file, OK or FOUT, then the issues per layer as
# "[severity] CODE message (line:column)", then a summary. Errors block; warnings and infos
# are printed and do not. The LDE runs on the owner's machine, and in CI as the service container
# `lde` of the deploy workflows; this script never starts it.
# It changes nothing: it only reads the files and sends them to the validator.
#
# Usage:
#   bash scripts/validate-dmn.sh [file...]     # default: every dmn/*.dmn and publications/*/*.dmn
#
# Environment:
#   LDE_BASE_URL    default http://localhost:3001/v1
#   GITHUB_ACTIONS  set by GitHub; when `true`, a failing LDE is reported for a reader of the run
#
# Exit codes:
#   0  every file is valid
#   1  a file is not valid (an error issue or a parse error)
#   2  the LDE could not be reached or answered other than 200, or there is nothing to validate

set -euo pipefail

BASE_URL="${LDE_BASE_URL:-http://localhost:3001/v1}"
BASE_URL="${BASE_URL%/}"

if [ "$#" -gt 0 ]; then
  files=("$@")
else
  ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  shopt -s nullglob
  files=("$ROOT_DIR"/dmn/*.dmn "$ROOT_DIR"/publications/*/*.dmn)
  if [ "${#files[@]}" -eq 0 ]; then
    echo "validate-dmn: no .dmn files in $ROOT_DIR/dmn and $ROOT_DIR/publications." >&2
    exit 2
  fi
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT
BODY_FILE="$WORK_DIR/body.json"
RESPONSE_FILE="$WORK_DIR/response.json"

unreachable() {
  if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
    echo "::error::The Linked Data Explorer gave no validation result, so nothing is deployed. It is the service container 'lde' of this job; its log is in the step 'Stop containers'." >&2
    exit 2
  fi
  echo "Start de Linked Data Explorer op localhost:3001 en probeer het opnieuw." >&2
  exit 2
}

status=0
for file in "${files[@]}"; do
  if [ ! -f "$file" ]; then
    echo "validate-dmn: $file does not exist." >&2
    exit 2
  fi

  node -e '
    const fs = require("node:fs");
    const [file, out] = process.argv.slice(1);
    fs.writeFileSync(out, JSON.stringify({ content: fs.readFileSync(file, "utf8") }));
  ' "$file" "$BODY_FILE"

  http_code=$(curl -sS -m 30 -o "$RESPONSE_FILE" -w '%{http_code}' \
    -H 'Content-Type: application/json' --data-binary "@$BODY_FILE" \
    "$BASE_URL/dmns/validate") || unreachable

  if [ "$http_code" != "200" ]; then
    echo "validate-dmn: the validator answered HTTP $http_code for $file:" >&2
    head -c 2000 "$RESPONSE_FILE" >&2
    echo >&2
    unreachable
  fi

  # Exit 0 when valid, 1 when not, 2 when the answer is not a validation result.
  rc=0
  node -e '
    const fs = require("node:fs");
    const [file, responseFile] = process.argv.slice(1);
    let data;
    try {
      ({ data } = JSON.parse(fs.readFileSync(responseFile, "utf8")));
    } catch {
      data = undefined;
    }
    if (!data || typeof data.valid !== "boolean") {
      console.error("validate-dmn: the answer is not a validation result.");
      process.exit(2);
    }
    console.log(`${data.valid ? "OK" : "FOUT"} ${file}`);
    if (data.parseError) console.log(`  parse error: ${data.parseError}`);
    for (const layer of Object.values(data.layers ?? {})) {
      if (!layer.issues || layer.issues.length === 0) continue;
      console.log(`  ${layer.label}`);
      for (const i of layer.issues) {
        const at = i.line == null ? "" : ` (${i.line}:${i.column ?? "?"})`;
        console.log(`    [${i.severity}] ${i.code} ${i.message}${at}`);
      }
    }
    const s = data.summary ?? { errors: 0, warnings: 0, infos: 0 };
    console.log(`  summary: ${s.errors} errors, ${s.warnings} warnings, ${s.infos} infos`);
    process.exit(data.valid ? 0 : 1);
  ' "$file" "$RESPONSE_FILE" || rc=$?
  if [ "$rc" -eq 2 ]; then unreachable; fi
  if [ "$rc" -ne 0 ]; then status=1; fi
done

exit "$status"
