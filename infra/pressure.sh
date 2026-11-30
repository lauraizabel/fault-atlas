#!/usr/bin/env bash
# Memory-pressure audit for the demo containers (cgroup v2, host-side read-only).
#
# Usage: infra/pressure.sh [--fail-psi PCT]
#   Prints, per container: memory current/max (MiB), how many times the cgroup hit its
#   limit since the container started (memory.events "max"), memory PSI "full" avg10,
#   and OOM kills. With --fail-psi, exits 1 if any container's PSI full avg10 exceeds PCT.
#
# Why: Docker hides cgroup reclaim. A container pinned at its limit evicts its own
# file pages (e.g. its binary) and thrashes; latency rises inside the process while its
# dependencies look healthy. `docker inspect` OOMKilled is reset on restart; use
# `journalctl -k | grep "Memory cgroup out of memory"` for history.
set -euo pipefail
export DOCKER_CONTEXT="${DOCKER_CONTEXT:-default}"
PROJECT=fault-atlas-demo
FAIL_PSI=""
[[ "${1:-}" == "--fail-psi" ]] && FAIL_PSI=${2:?percent required}

worst=0
printf '%-16s %10s %9s %7s %5s\n' container cur/maxMiB max_hits psi10 oomk
while read -r name id; do
  d=/sys/fs/cgroup/system.slice/docker-$id.scope
  [[ -r $d/memory.current ]] || continue
  cur=$(( $(cat "$d/memory.current") / 1048576 ))
  max=$(cat "$d/memory.max"); [[ $max == max ]] || max=$(( max / 1048576 ))
  hits=$(awk '$1=="max"{print $2}' "$d/memory.events")
  oomk=$(awk '$1=="oom_kill"{print $2}' "$d/memory.events")
  psi=$(awk '/^full/{split($2,a,"="); print a[2]}' "$d/memory.pressure")
  printf '%-16s %10s %9s %7s %5s\n' "$name" "$cur/$max" "$hits" "$psi" "$oomk"
  if [[ -n $FAIL_PSI ]] && awk -v p="$psi" -v f="$FAIL_PSI" 'BEGIN{exit !(p>f)}'; then worst=1; fi
done < <(docker ps --filter "label=com.docker.compose.project=$PROJECT" \
           --format '{{.Names}} {{.ID}}' \
         | while read -r n short; do echo "$n $(docker inspect -f '{{.Id}}' "$short")"; done) \
  | sort -k3 -nr
exit $worst
