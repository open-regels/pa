#!/usr/bin/env bash
#
# set-feedback-settings.sh: set the application settings of the feedback feature on the two Azure
# Static Web Apps of PA (subscription "PDR - C1380", resource group RONL-Preproduction).
#
# This script is the owner's: the builder never runs it without --dry-run.
#
# What it changes (plain run only), with one `az staticwebapp appsettings set` call per app:
#   pa-acc     PA_OMGEVING=acc, GITLAB_TOKEN, GITLAB_PROJECT_PATH=showcases/pa and, only when the
#              app has none yet, ALTCHA_HMAC_KEY (a new random secret, `openssl rand -hex 32`).
#              They all go in one call, so the token never goes live without the ALTCHA key.
#   pa-stable  PA_OMGEVING=stable. Nothing else: the script never adds GitLab or ALTCHA settings
#              to stable. When stable already has any GITLAB_* or ALTCHA_* setting, the script
#              warns, naming them (names only), and deletes nothing.
# Settings it does not name are left as they are. Idempotent: a rerun sets the same values and
# keeps the existing ALTCHA_HMAC_KEY (it is left out of the call, so its value is never read).
#
# The token: GITLAB_TOKEN is the project access token on showcases/pa. A plain run reads it from
# the terminal with `read -rs` (nothing is shown). It is never taken from an argument, an
# environment variable or a file, is never printed, and the script never runs with `set -x`.
# Leading and trailing whitespace is trimmed; an empty token, or one that still contains
# whitespace or a control character, exits 2 before anything changes. The output of `az ... set`
# is discarded because older az versions echo the values; current ones redact them and print a
# warning on stderr, which is shown. One residual risk: az has no stdin form for settings, so the
# token is part of az's argument list, visible in this machine's process list for the duration of
# the call. That is acceptable on your own machine; do not run this on a shared host.
#
# Afterwards the script prints the setting NAMES per app (never values). The settings apply to new
# function instances; `az staticwebapp` has no restart command. Checking them, and making the app
# pick them up, is in docs/runbook.md, section "Feedback on acc: app settings".
#
# Usage:
#   bash scripts/set-feedback-settings.sh              ask for the token, set the settings on both apps
#   bash scripts/set-feedback-settings.sh --dry-run    print what would be set (names only); reads the
#                                                      existing setting names with az (read-only),
#                                                      asks for nothing, changes nothing
#   bash scripts/set-feedback-settings.sh -h|--help    print this text
#
# Exit codes: 0 ok; 1 an az call or openssl failed, or the generated key is malformed; 2 usage,
# no terminal for the token, or a token that is empty or contains whitespace or a control
# character.
#
# Needs: az (logged in to the ICTU tenant; on AADSTS90072 run
# `az login --tenant 6b1d3da2-3751-4e3d-b3c9-e6784c8bad70`) and, for a new key, openssl.

set -euo pipefail

SUBSCRIPTION="PDR - C1380"
RESOURCE_GROUP="RONL-Preproduction"
APP_ACC="pa-acc"
APP_STABLE="pa-stable"
GITLAB_PROJECT_PATH="showcases/pa"

usage() {
  echo "usage: bash scripts/set-feedback-settings.sh [--dry-run | -h | --help]" >&2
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

acc_names=$(setting_names "$APP_ACC") || {
  echo "set-feedback-settings: could not read the settings of $APP_ACC (is az logged in?)." >&2
  exit 1
}
stable_names=$(setting_names "$APP_STABLE") || {
  echo "set-feedback-settings: could not read the settings of $APP_STABLE (is az logged in?)." >&2
  exit 1
}

has_key=no
if printf '%s\n' "$acc_names" | grep -qx 'ALTCHA_HMAC_KEY'; then
  has_key=yes
fi

# Stable must not carry GitLab or ALTCHA settings; report any (names only) and leave them alone.
stray=$(printf '%s\n' "$stable_names" | grep -E '^(GITLAB_|ALTCHA_)' || true)
if [ -n "$stray" ]; then
  echo "WARNING: $APP_STABLE has GitLab or ALTCHA settings it should not have (names only, nothing is deleted):" >&2
  printf '%s\n' "$stray" | sed 's/^/  /' >&2
fi

print_plan() {
  echo "$APP_ACC (subscription $SUBSCRIPTION, resource group $RESOURCE_GROUP), one call:"
  echo "  PA_OMGEVING=acc"
  echo "  GITLAB_TOKEN=<read from the terminal, never shown>"
  echo "  GITLAB_PROJECT_PATH=$GITLAB_PROJECT_PATH"
  if [ "$has_key" = yes ]; then
    echo "  ALTCHA_HMAC_KEY: exists, kept (not part of the call)"
  else
    echo "  ALTCHA_HMAC_KEY=<new random secret, openssl rand -hex 32>"
  fi
  echo "$APP_STABLE, one call:"
  echo "  PA_OMGEVING=stable"
}

if [ "$mode" = "dry-run" ]; then
  echo "Dry run: nothing is changed and no token is asked for. A plain run would set:"
  print_plan
  exit 0
fi

# The token comes from the terminal only. Refuse an empty one before anything changes.
if ! { : </dev/tty; } 2>/dev/null; then
  echo "set-feedback-settings: no terminal to read the token from. Nothing was changed." >&2
  exit 2
fi
printf 'GitLab project access token for %s (input is hidden): ' "$GITLAB_PROJECT_PATH" >/dev/tty
IFS= read -rs token </dev/tty || true
printf '\n' >/dev/tty
# A copied token often carries a space or a line end; trim both ends.
token="${token#"${token%%[![:space:]]*}"}"
token="${token%"${token##*[![:space:]]}"}"
if [ -z "$token" ]; then
  echo "set-feedback-settings: the token is empty. Nothing was changed." >&2
  exit 2
fi
# az takes KEY=VALUE arguments: a control character would corrupt the call.
case "$token" in
  *[[:cntrl:]]*)
    echo "set-feedback-settings: the token contains a control character. Nothing was changed." >&2
    exit 2
    ;;
  *[[:space:]]*)
    echo "set-feedback-settings: the token contains whitespace. Nothing was changed." >&2
    exit 2
    ;;
esac

print_plan
echo

acc_settings=("PA_OMGEVING=acc" "GITLAB_TOKEN=$token" "GITLAB_PROJECT_PATH=$GITLAB_PROJECT_PATH")
if [ "$has_key" = no ]; then
  hmac=$(openssl rand -hex 32) || {
    echo "set-feedback-settings: openssl could not generate the ALTCHA key. Nothing was changed." >&2
    exit 1
  }
  if ! [[ $hmac =~ ^[0-9a-f]{64}$ ]]; then
    echo "set-feedback-settings: openssl gave a malformed ALTCHA key. Nothing was changed." >&2
    exit 1
  fi
  acc_settings+=("ALTCHA_HMAC_KEY=$hmac")
  unset hmac
fi

# Output goes to /dev/null: older az versions echo the values; current ones redact them and
# print a warning on stderr, which is left visible.
echo "Setting $APP_ACC ..."
az staticwebapp appsettings set -n "$APP_ACC" -g "$RESOURCE_GROUP" --subscription "$SUBSCRIPTION" \
  --setting-names "${acc_settings[@]}" >/dev/null
unset token acc_settings

echo "Setting $APP_STABLE ..."
az staticwebapp appsettings set -n "$APP_STABLE" -g "$RESOURCE_GROUP" --subscription "$SUBSCRIPTION" \
  --setting-names "PA_OMGEVING=stable" >/dev/null

echo
echo "Setting names now present (names only):"
for app in "$APP_ACC" "$APP_STABLE"; do
  echo "$app:"
  if names=$(setting_names "$app"); then
    printf '%s\n' "$names" | sed 's/^/  /'
  else
    echo "  The settings were applied, but they could not be listed."
  fi
done
echo
echo "A warning from az on stderr that values are redacted is expected."
echo "The settings apply to new function instances; az staticwebapp has no restart. Check the"
echo "names and whether the API picked them up as docs/runbook.md describes, section"
echo "\"Feedback on acc: app settings\"."
