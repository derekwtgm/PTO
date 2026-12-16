#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, not a solver (tests/abstraction-0370m66.test.cjs, package H).
# It sits with the 6.5 fake engines (the isolation tests accept POSIX shell fakes only here); the logic is in
# tests/fixtures/m66/fake-engines/fake-hu-abs.cjs (FAKE_ABS_NODE = the node binary; the tests set it to process.execPath). Exit 99 from it
# means "not a turn heads-up cfg": the recorded chain (fake-hu-chain.sh) answers.
H=$(dirname "$0")
case "$1" in
  --hu-estimate|--hu-solve) "${FAKE_ABS_NODE:-node}" "$H/../../m66/fake-engines/fake-hu-abs.cjs" "$@"; s=$?; [ "$s" -eq 99 ] || exit "$s" ;;
esac
exec "$H/fake-hu-chain.sh" "$@"
