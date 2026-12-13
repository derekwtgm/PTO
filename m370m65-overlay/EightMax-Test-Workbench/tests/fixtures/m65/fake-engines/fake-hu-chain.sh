#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/linked-analysis-0370m65.test.cjs).
# Replays a LINKED chain recorded in tests/fixtures/m65/hu-chain/ (see its README): mwcli training / --ranges of the real 5.36 Linux
# mwcli and the heads-up verbs of the scratch DCFR harness. Each answer is looked up by the SHA-256 of the exact input files the bridge
# wrote (spec, request, cfg); an input that was not recorded is refused (exit 1). State and solution files are placeholders that carry
# only their key. FIX_DIR (env) overrides the fixture directory (tests use a tampered copy).
D=${FIX_DIR:-$(dirname "$0")/../hu-chain}
k() { sha256sum "$1" | cut -c1-16; }
out() { [ -f "$D/$1.out" ] || { echo "fake-hu-chain: no recorded output for $1" >&2; exit 1; }; cat "$D/$1.out"; }
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000002' ;;
  --capabilities) cat "$D/capabilities.json" ;;
  --ranges) out "rng-$(k "$2")-$(k "$4")" ;;
  --node) out "nod-$(k "$2")-$(k "$4")" ;;
  --hu-estimate) out "hue-$(k "$2")" ;;
  --hu-solve) c=$(k "$2"); out "hus-$c" && printf 'FAKE-HUSOL cfg=%s\n' "$c" > "$3" ;;
  --hu-node) c=$(sed -n 's/^FAKE-HUSOL cfg=//p' "$2"); out "hun-$c-$(k "$3")" ;;
  --hu-check64) c=$(sed -n 's/^FAKE-HUSOL cfg=//p' "$2"); out "huc-$c" ;;
  --*) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
  *) [ $# -ge 4 ] || { echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2; }
     t="trn-$(k "$1")-$2"; out "$t" && printf 'FAKE-STATE %s\n' "$t" > "$4" ;;
esac
