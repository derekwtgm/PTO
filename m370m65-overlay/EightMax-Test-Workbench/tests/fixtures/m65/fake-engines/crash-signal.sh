#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/engine-manager-0370m65.test.cjs).
# Crashes: ends by SIGSEGV on --capabilities after a correct --build-id (expected: engine-not-runnable).
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000001' ;;
  --capabilities) kill -SEGV $$ ;;
  *) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
esac
