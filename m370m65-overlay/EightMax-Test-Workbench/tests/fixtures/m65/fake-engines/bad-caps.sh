#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/engine-manager-0370m65.test.cjs).
# Malformed capabilities JSON (cut off; expected: engine-api-incompatible).
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000001' ;;
  --capabilities) echo '{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0","engine":"EightMax","verbs":["--build-id"' ;;
  *) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
esac
