#!/usr/bin/env bash
#
# set-regelversies-setting.sh: tell the two Azure Static Web Apps of PA where to read the
# published versions of the rules (subscription "PDR - C1380", resource group RONL-Preproduction).
#
# This script is the owner's: the builder never runs it without --dry-run.
#
# What it changes (plain run only), one `az staticwebapp appsettings set` call per app:
#   pa-acc     REGELVERSIES_SPARQL_URL
#   pa-stable  REGELVERSIES_SPARQL_URL, the same address
# The address is the SPARQL service of the dataset RONL, where the TTL App publishes. It answers
# without a login and is no secret. Every other setting is left as it is. Idempotent: a rerun
# sets the same value.
#
# Run it BEFORE the version of PA that reads the publication is deployed: without this setting
# that version gives no forecast (503, "De berekening is nu niet beschikbaar"). Versions from
# before it ignore the setting, so setting it early does no harm.
#
# Afterwards the script checks that the address answers, and prints the setting NAMES per app
# (never values). The setting applies to new function instances; `az staticwebapp` has no restart
# command. A deploy makes new ones.
#
# Usage:
#   bash scripts/set-regelversies-setting.sh              set the setting on both apps
#   bash scripts/set-regelversies-setting.sh --dry-run    print what would be set; reads the setting
#                                                         names with az (read-only), changes nothing
#   bash scripts/set-regelversies-setting.sh -h|--help    print this text
#
# Exit codes: 0 ok; 1 the address does not answer, or an az call failed; 2 usage.
#
# Needs: curl and az (logged in to the ICTU tenant; on AADSTS90072 run
# `az login --tenant 6b1d3da2-3751-4e3d-b3c9-e6784c8bad70`).

set -euo pipefail

SUBSCRIPTION="PDR - C1380"
RESOURCE_GROUP="RONL-Preproduction"
APPS=("pa-acc" "pa-stable")
SETTING="REGELVERSIES_SPARQL_URL"
ADDRESS="https://api.open-regels.triply.cc/datasets/stevengort/RONL/sparql"
VERSIONS="<https://regels.overheid.nl/services/pa-prognose-2026> <http://www.w3.org/ns/dcat#hasCurrentVersion> ?v"

usage() {
  echo "usage: bash scripts/set-regelversies-setting.sh [--dry-run | -h | --help]" >&2
}

mode="set"
case "${1:-}" in
  "") ;;
  --dry-run) mode="dry-run" ;;
  -h | --help)
    sed -n '2,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//; s/^#$//'
    exit 0
    ;;
  *)
    usage
    exit 2
    ;;
esac
if [ "$#" -gt 1 ]; then
  usage
  exit 2
fi

# The names of the settings an app has (names only, one per line). Read-only.
setting_names() {
  az staticwebapp appsettings list -n "$1" -g "$RESOURCE_GROUP" --subscription "$SUBSCRIPTION" \
    --query "keys(properties)" -o tsv | tr -d '\r'
}

# An address that gives no current version would leave both sites without a forecast.
answer=$(curl -sS --fail --max-time 15 -H 'Content-Type: application/sparql-query' \
  -H 'Accept: application/sparql-results+json' --data "SELECT ?v WHERE { $VERSIONS }" "$ADDRESS") || {
  echo "set-regelversies-setting: $ADDRESS does not answer. Nothing was changed." >&2
  exit 1
}
case "$answer" in
  *"/versions/"*) ;;
  *)
    echo "set-regelversies-setting: $ADDRESS has no current version of the PA rules. Nothing was changed." >&2
    exit 1
    ;;
esac

for app in "${APPS[@]}"; do
  names=$(setting_names "$app") || {
    echo "set-regelversies-setting: could not read the settings of $app (is az logged in?). Nothing was changed." >&2
    exit 1
  }
  state="new"
  if printf '%s\n' "$names" | grep -qx "$SETTING"; then
    state="exists, set again"
  fi
  echo "$app (subscription $SUBSCRIPTION, resource group $RESOURCE_GROUP): $SETTING ($state)"
done
echo "  $SETTING=$ADDRESS"

if [ "$mode" = "dry-run" ]; then
  echo "Dry run: nothing is changed."
  exit 0
fi

# Output goes to /dev/null: older az versions echo the values of every setting, secrets included.
for app in "${APPS[@]}"; do
  echo "Setting $app ..."
  az staticwebapp appsettings set -n "$app" -g "$RESOURCE_GROUP" --subscription "$SUBSCRIPTION" \
    --setting-names "$SETTING=$ADDRESS" >/dev/null
done

echo
echo "Setting names now present (names only):"
for app in "${APPS[@]}"; do
  echo "$app:"
  if names=$(setting_names "$app"); then
    printf '%s\n' "$names" | sed 's/^/  /'
  else
    echo "  The setting was applied, but the names could not be listed."
  fi
done
