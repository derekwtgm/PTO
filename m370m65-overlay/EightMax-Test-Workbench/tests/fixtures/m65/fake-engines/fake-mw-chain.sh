#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/linked-quality-0370m65.test.cjs, package C
# fix pass C-R10). Replays a LINKED multiway chain recorded in tests/fixtures/m65/mw-chain/ (see its README): training, --ranges, --node and
# --ev of the real 5.36 Linux mwcli. Each answer is looked up by the SHA-256 of the exact input files the bridge wrote; an input that was not
# recorded is refused (exit 1). State files are placeholders that carry only their key. FIX_DIR (env) overrides the fixture directory.
D=${FIX_DIR:-$(dirname "$0")/../mw-chain}
k() { sha256sum "$1" | cut -c1-16; }
out() { [ -f "$D/$1.out" ] || { echo "fake-mw-chain: no recorded output for $1" >&2; exit 1; }; cat "$D/$1.out"; }
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000003' ;;
  --capabilities) cat "$D/capabilities.json" ;;
  --ranges) out "rng-$(k "$2")-$(k "$4")" ;;
  --node) out "nod-$(k "$2")-$(k "$4")" ;;
  --ev) out "evo-$(k "$2")-$(k "$4")" ;;
  --*) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
  *) [ $# -ge 4 ] || { echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2; }
     t="trn-$(k "$1")-$2"; out "$t" && printf 'FAKE-STATE %s\n' "$t" > "$4" ;;
esac
