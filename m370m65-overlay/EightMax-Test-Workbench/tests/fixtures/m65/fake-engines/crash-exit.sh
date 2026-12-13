#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/engine-manager-0370m65.test.cjs).
# Crashes: non-zero exit 139 on every verb (expected: engine-not-runnable).
echo 'simulated crash' >&2
exit 139
