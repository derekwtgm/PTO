#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, not a solver (tests/ev-two-stage-0370m66.test.cjs, package Q).
# It sits with the 6.5 fake engines (the isolation tests accept POSIX shell fakes only here); the logic is in
# tests/fixtures/m66/fake-engines/fake-ev-537.cjs (FAKE_EV_NODE = the node binary; the tests set it to process.execPath).
exec "${FAKE_EV_NODE:-node}" "$(dirname "$0")/../../m66/fake-engines/fake-ev-537.cjs" "$@"
