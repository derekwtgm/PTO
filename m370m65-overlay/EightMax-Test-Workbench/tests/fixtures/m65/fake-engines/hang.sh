#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/engine-manager-0370m65.test.cjs).
# Hangs: never answers; starts a child (sleep) and waits. Writes its own and the child's pid to $M65_FAKE_PIDFILE when set (expected: killed by the timeout with its child, engine-not-runnable).
if [ -n "$M65_FAKE_PIDFILE" ]; then echo $$ >> "$M65_FAKE_PIDFILE"; fi
sleep 300 &
if [ -n "$M65_FAKE_PIDFILE" ]; then echo $! >> "$M65_FAKE_PIDFILE"; fi
wait
