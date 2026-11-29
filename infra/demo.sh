#!/usr/bin/env bash
# Manage the isolated OpenTelemetry Demo used by Fault Atlas (minimal mode).
#
# Usage: infra/demo.sh <command>
#   fetch        clone the pinned upstream tag into $FAULT_ATLAS_DEMO_DIR
#   verify       check the checkout is the pinned commit and the flag file is pristine
#   config       print the fully rendered Compose config (no containers touched)
#   check-ports  fail if any port would be published on a non-loopback address
#   pull         pull the pinned images (no local builds)
#   up           verify + check-ports, then start the stack detached
#   ps           show container status for this project only
#   recreate S…  recreate only the named services (no deps), after verify + check-ports
#   stop         stop containers, keep volumes (telemetry data survives)
#   down         remove this project's containers, network AND volumes
#
# Environment:
#   FAULT_ATLAS_DEMO_DIR  upstream checkout (default: ~/src/opentelemetry-demo)
#   DOCKER_CONTEXT        Docker context (default: "default" = native engine)
set -euo pipefail

INFRA_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=upstream.env
source "$INFRA_DIR/upstream.env"

DEMO_DIR="${FAULT_ATLAS_DEMO_DIR:-$HOME/src/opentelemetry-demo}"
PROJECT=fault-atlas-demo
FLAG_FILE=src/flagd/demo.flagd.json
export DOCKER_CONTEXT="${DOCKER_CONTEXT:-default}"

die() { echo "error: $*" >&2; exit 1; }

dc() {
  [[ -d "$DEMO_DIR" ]] || die "no upstream checkout at $DEMO_DIR (run: $0 fetch)"
  docker compose \
    -p "$PROJECT" \
    --project-directory "$DEMO_DIR" \
    --env-file "$DEMO_DIR/.env" \
    --env-file "$DEMO_DIR/.env.override" \
    --env-file "$INFRA_DIR/demo.env" \
    -f "$DEMO_DIR/compose.yaml" \
    -f "$DEMO_DIR/compose.observability.yaml" \
    -f "$DEMO_DIR/compose.extras.yaml" \
    -f "$INFRA_DIR/compose.fault-atlas.yaml" \
    "$@"
}

cmd_fetch() {
  [[ -e "$DEMO_DIR" ]] && die "$DEMO_DIR already exists; refusing to overwrite"
  mkdir -p "$(dirname "$DEMO_DIR")"
  git -c advice.detachedHead=false clone --depth 1 --branch "$UPSTREAM_TAG" \
    "$UPSTREAM_REPO" "$DEMO_DIR"
  cmd_verify
}

cmd_verify() {
  local head
  head="$(git -C "$DEMO_DIR" rev-parse HEAD)"
  [[ "$head" == "$UPSTREAM_COMMIT" ]] \
    || die "checkout is at $head, expected $UPSTREAM_COMMIT ($UPSTREAM_TAG)"
  # The flag file is bind-mounted into flagd; a diff means a fault may still be active.
  git -C "$DEMO_DIR" diff --quiet -- "$FLAG_FILE" \
    || die "$FLAG_FILE differs from the pinned revision (a flag may be on). Inspect: git -C $DEMO_DIR diff -- $FLAG_FILE"
  local dirty
  dirty="$(git -C "$DEMO_DIR" status --porcelain)"
  if [[ -n "$dirty" ]]; then
    echo "warning: upstream checkout has local changes:" >&2
    echo "$dirty" >&2
  fi
  echo "ok: $UPSTREAM_TAG @ $head, flag file pristine, docker context=$DOCKER_CONTEXT"
}

cmd_check_ports() {
  local bad
  bad="$(dc config --format json | jq -r '
    .services | to_entries[] | .key as $svc
    | (.value.ports // [])[]
    | select((.host_ip // "") != "127.0.0.1")
    | "\($svc): host_ip=\(.host_ip // "<all interfaces>") published=\(.published // "<ephemeral>") target=\(.target)"')"
  if [[ -n "$bad" ]]; then
    echo "$bad" >&2
    die "ports would be published on non-loopback addresses"
  fi
  echo "ok: published ports (all loopback):"
  dc config --format json | jq -r '
    .services | to_entries[] | .key as $svc
    | (.value.ports // [])[] | "  \($svc): \(.host_ip):\(.published) -> \(.target)"'
}

cmd_up() {
  cmd_verify
  cmd_check_ports
  # --no-build: never fall back to building images locally; use pinned registry images.
  dc up --detach --no-build --remove-orphans
  dc ps
}

case "${1:-}" in
  fetch)        cmd_fetch ;;
  verify)       cmd_verify ;;
  config)       dc config ;;
  check-ports)  cmd_check_ports ;;
  pull)         dc pull ;;
  up)           cmd_up ;;
  ps)           dc ps ;;
  recreate)     shift; [[ $# -gt 0 ]] || die "usage: $0 recreate <service>..."
                cmd_verify; cmd_check_ports
                dc up --detach --no-build --no-deps --force-recreate "$@" ;;
  stop)         dc stop ;;
  down)         dc down --remove-orphans --volumes ;;
  *)            sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
