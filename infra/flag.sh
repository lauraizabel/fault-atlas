#!/usr/bin/env bash
# Read and change demo feature flags. EXPERIMENT-CONTROL ONLY: never expose to the agent.
#
# Usage: infra/flag.sh <command>
#   get <flag>              file defaultVariant + what flagd actually evaluates
#   set <flag> <variant>    change defaultVariant in the bind-mounted file, wait for flagd
#   restore [flag]          git-restore the flag file to the pinned revision, wait for flagd
#
# The flag file is bind-mounted into flagd, which watches it. Evaluation is checked over
# OFREP from inside the Compose network (via the load-generator container), the same
# path the demo's own clients use; no flagd port is published on the host.
set -euo pipefail

INFRA_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEMO_DIR="${FAULT_ATLAS_DEMO_DIR:-$HOME/src/opentelemetry-demo}"
REL_FLAG_FILE=src/flagd/demo.flagd.json
FLAG_FILE="$DEMO_DIR/$REL_FLAG_FILE"
export DOCKER_CONTEXT="${DOCKER_CONTEXT:-default}"
WAIT_SECONDS=30

die() { echo "error: $*" >&2; exit 1; }

# Prints the variant flagd currently evaluates for <flag> with an empty context.
evaluated_variant() {
  docker exec -i load-generator python3 -I - "$1" <<'EOF'
import json, sys, urllib.request
key = sys.argv[1]
req = urllib.request.Request(
    f"http://flagd:8016/ofrep/v1/evaluate/flags/{key}",
    data=b'{"context":{}}',
    headers={"Content-Type": "application/json"},
    method="POST",
)
print(json.loads(urllib.request.urlopen(req, timeout=5).read()).get("variant", ""))
EOF
}

file_variant() { jq -er --arg f "$1" '.flags[$f].defaultVariant' "$FLAG_FILE"; }

wait_for_variant() {
  local flag=$1 want=$2 got="" i
  for ((i = 0; i < WAIT_SECONDS; i++)); do
    got="$(evaluated_variant "$flag" 2>/dev/null || true)"
    [[ "$got" == "$want" ]] && { echo "ok: flagd evaluates $flag=$got"; return 0; }
    sleep 1
  done
  die "flagd still evaluates $flag='$got' after ${WAIT_SECONDS}s (wanted '$want')"
}

cmd_get() {
  local flag=${1:?flag name required}
  echo "file:    $flag=$(file_variant "$flag")"
  echo "flagd:   $flag=$(evaluated_variant "$flag")"
}

cmd_set() {
  local flag=${1:?flag name required} variant=${2:?variant required} tmp
  jq -e --arg f "$flag" --arg v "$variant" '.flags[$f].variants | has($v)' "$FLAG_FILE" >/dev/null \
    || die "flag '$flag' has no variant '$variant'"
  tmp="$(mktemp)"
  jq --arg f "$flag" --arg v "$variant" '.flags[$f].defaultVariant = $v' "$FLAG_FILE" > "$tmp"
  # Overwrite in place (same inode) so the bind mount and flagd's file watch stay valid.
  cat "$tmp" > "$FLAG_FILE"
  rm -f "$tmp"
  wait_for_variant "$flag" "$variant"
}

cmd_restore() {
  git -C "$DEMO_DIR" checkout -- "$REL_FLAG_FILE"
  git -C "$DEMO_DIR" diff --quiet -- "$REL_FLAG_FILE" || die "flag file still differs after restore"
  if [[ -n "${1:-}" ]]; then
    wait_for_variant "$1" "$(file_variant "$1")"
  else
    echo "ok: flag file restored (no flag given to confirm against flagd)"
  fi
}

case "${1:-}" in
  get)     shift; cmd_get "$@" ;;
  set)     shift; cmd_set "$@" ;;
  restore) shift; cmd_restore "$@" ;;
  *)       sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
