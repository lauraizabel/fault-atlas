#!/usr/bin/env bash
# Experiment 001 controller: baseline -> paymentUnreachable=on -> restore -> recovery.
#
# EXPERIMENT-CONTROL ONLY. This script knows the injected fault. Its outputs
# (ground_truth.jsonl, manifest.json) are private and must never be given to the agent.
#
# Usage: experiments/run-001.sh --yes [--baseline-min N] [--fault-min N] [--recovery-min N]
#        experiments/run-001.sh --dry-run   # preflight + capture of the last 5 min, no flag change
#
# The flag is restored by an EXIT trap on success, error or Ctrl-C.
#
# Output in captures/runs/<run-id>/ (gitignored):
#   manifest.json, ground_truth.jsonl, controller.log  PRIVATE: never shown to the agent
#   capture/    raw evidence from the three backends   PRIVATE, unsanitized
#   snapshot/   what the agent's SnapshotBackend reads (metrics only for now)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT/infra/upstream.env"
FLAG=paymentUnreachable
FAULT_VARIANT=on
BASELINE_MIN=10 FAULT_MIN=10 RECOVERY_MIN=10
CONFIRMED=0 DRY_RUN=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes) CONFIRMED=1 ;;
    --dry-run) DRY_RUN=1 ;;
    --baseline-min) BASELINE_MIN=$2; shift ;;
    --fault-min) FAULT_MIN=$2; shift ;;
    --recovery-min) RECOVERY_MIN=$2; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done
[[ $CONFIRMED == 1 || $DRY_RUN == 1 ]] || { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
# Neutral ID: time + random suffix, no reference to the fault.
RUN_ID="run-$(date -u +%Y%m%dT%H%M%SZ)-$(od -An -N3 -tx1 /dev/urandom | tr -d ' \n')"
OUT="$ROOT/captures/runs/$RUN_ID"
mkdir -p "$OUT"

log() { echo "$(now) $*" | tee -a "$OUT/controller.log"; }
truth() { jq -nc --arg ts "$(now)" --arg event "$1" --arg detail "${2:-}" \
  '{ts: $ts, event: $event, detail: $detail}' >> "$OUT/ground_truth.jsonl"; }
pause_min() { log "waiting $1 min ($2)"; sleep $(( $1 * 60 )); }

# Record the agent-facing snapshot through the investigator's LiveBackend, so it holds
# exactly what the live tool would have seen. A failure here does not fail the run:
# capture/ already holds the raw evidence, and the snapshot can be recorded later with
#   investigator/.venv/bin/python -m fault_atlas.backends.snapshot record ...
# while Prometheus still retains the window.
record_snapshot() {
  local python="$ROOT/investigator/.venv/bin/python"
  if [[ ! -x $python ]]; then
    log "snapshot skipped: investigator/.venv missing (see investigator/README.md)"
    return 0
  fi
  "$python" -m fault_atlas.backends.snapshot record \
      --start "$1" --end "$2" --out "$OUT/snapshot" | tee -a "$OUT/controller.log" \
    || log "snapshot FAILED; capture/ is complete, record it manually"
}

FAULT_ACTIVE=0
cleanup() {
  local rc=$?
  if [[ $FAULT_ACTIVE == 1 ]]; then
    log "restoring $FLAG (exit code $rc)"
    if "$ROOT/infra/flag.sh" restore "$FLAG" | tee -a "$OUT/controller.log"; then
      truth fault_restored "trap, exit=$rc"
    else
      log "RESTORE FAILED: run 'infra/flag.sh restore $FLAG' manually"
    fi
  fi
  log "end of run $RUN_ID (exit $rc)"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

log "run $RUN_ID starting; output in $OUT"
"$ROOT/infra/demo.sh" verify | tee -a "$OUT/controller.log"
# Refuse to start on a thrashing lab (see experiment 001 §5): memory PSI full avg10 > 1%.
"$ROOT/infra/pressure.sh" --fail-psi 1.0 | tee -a "$OUT/controller.log" \
  || { log "preflight failed: container memory pressure above 1%"; exit 1; }
"$ROOT/infra/flag.sh" get "$FLAG" | tee -a "$OUT/controller.log"
[[ "$("$ROOT/infra/flag.sh" get "$FLAG" | awk '/^flagd:/{print $2}')" == "$FLAG=off" ]] \
  || { log "preflight failed: $FLAG is not off"; exit 1; }

jq -n --arg run "$RUN_ID" --arg tag "$UPSTREAM_TAG" --arg commit "$UPSTREAM_COMMIT" \
  --arg flag "$FLAG" --arg variant "$FAULT_VARIANT" \
  --argjson b "$BASELINE_MIN" --argjson f "$FAULT_MIN" --argjson r "$RECOVERY_MIN" \
  --argjson dry "$DRY_RUN" '{
    run_id: $run, dry_run: ($dry == 1),
    upstream: {tag: $tag, commit: $commit, mode: "minimal"},
    deviations: ["memory limits and product-catalog GOMEMLIMIT: see infra/compose.fault-atlas.yaml"],
    load: {generator: "upstream locust, 5 users, autostart"},
    fault: {flag: $flag, variant: $variant},
    planned_minutes: {baseline: $b, fault: $f, recovery: $r}
  }' > "$OUT/manifest.json"

if [[ $DRY_RUN == 1 ]]; then
  start=$(date -u -d '-5 min' +%Y-%m-%dT%H:%M:%SZ); end=$(now)
  "$ROOT/experiments/capture.sh" "$OUT/capture" "$start" "$end" | tee -a "$OUT/controller.log"
  record_snapshot "$start" "$end"
  log "dry run complete; flag untouched"
  exit 0
fi

T0=$(now); truth baseline_start
pause_min "$BASELINE_MIN" baseline

FAULT_ACTIVE=1
truth fault_on_requested "$FLAG=$FAULT_VARIANT"
"$ROOT/infra/flag.sh" set "$FLAG" "$FAULT_VARIANT" | tee -a "$OUT/controller.log"
truth fault_on_confirmed "$FLAG=$FAULT_VARIANT"
pause_min "$FAULT_MIN" fault

"$ROOT/infra/flag.sh" restore "$FLAG" | tee -a "$OUT/controller.log"
FAULT_ACTIVE=0
truth fault_restored "normal"
pause_min "$RECOVERY_MIN" recovery
truth recovery_end

T_END=$(now)
"$ROOT/experiments/capture.sh" "$OUT/capture" "$T0" "$T_END" | tee -a "$OUT/controller.log"
record_snapshot "$T0" "$T_END"
"$ROOT/infra/demo.sh" verify | tee -a "$OUT/controller.log"
log "run complete"
