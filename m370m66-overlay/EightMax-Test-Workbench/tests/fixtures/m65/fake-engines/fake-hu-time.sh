#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, not a solver (tests/hu-limits-0370m66.test.cjs, package H).
# fake-hu.sh (the recorded heads-up river of tests/fixtures/m65/hu-fake) with two hooks for the resource-aware DCFR time limit:
#   FAKE_HU_FLOATS (env): --hu-estimate prints this stats.floats (the tree size the time model reads) and FAKE_HU_COMPRESSED (0/1) as
#                         stats.compressed; the rest of the recorded estimate is unchanged
#   FAKE_HU_SLEEP (env):  --hu-solve sleeps this many seconds before answering (a slow solve, for the time limit and the deadline rule)
# It sits with the 6.5 fake engines (the isolation tests accept POSIX shell fakes only in this folder).
H=$(dirname "$0")
case "$1" in
  --hu-estimate)
    if [ -n "$FAKE_HU_FLOATS" ]; then
      cmp -s "$2" "$H/../hu-fake/cfg.json" || { echo "fake-hu-time: not the recorded cfg" >&2; exit 1; }
      C=false; [ "${FAKE_HU_COMPRESSED:-0}" = "1" ] && C=true
      sed -e "s/\"floats\":[0-9]*/\"floats\":$FAKE_HU_FLOATS/" -e "s/\"compressed\":[a-z]*/\"compressed\":$C/" "$H/../hu-fake/hu-estimate.out"
    else exec "$H/fake-hu.sh" "$@"; fi ;;
  --hu-solve) [ -n "$FAKE_HU_SLEEP" ] && sleep "$FAKE_HU_SLEEP"; exec "$H/fake-hu.sh" "$@" ;;
  *) exec "$H/fake-hu.sh" "$@" ;;
esac
