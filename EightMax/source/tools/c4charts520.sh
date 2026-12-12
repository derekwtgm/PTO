#!/bin/sh
# EightMax 5.20, plan rule C4: the cash-model charts (5.18 rules, 6 and 8 seats) that tools/c4_520.js report compares.
#   sh c4charts520.sh <out dir> <growth.json|none> <phase>
# phase unraked: every chart of C4 without rake (growth: none);  phase raked: every raked chart, rake 5% capped at 3 bb with
# the growth table given (a JSON file {"table": {...}} as tools/pf520.js growth writes it, plan C5(b)).
# Chart files: <out dir>/c4-<n>-<S>-<ante>-<rake>[-straddle][-x2].json (ante none or ante01 = classic 0.1 bb, rake norake or
# rake5cap3), each written by tools/gen_deep520.js chart with the library's stop rule (packed exploitability <= 0.002 bb);
# -x2 is the same configuration with --iterations 2N, N the iterations of the chart without -x2. Each chart's output goes
# to <name>.log. A chart that is there is kept (the script can be run again after a stop; a kept raked chart must have the
# growth table given); at most 2 processes at once (the machine is shared). The charts without -x2 come first.
set -eu
T=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
usage() { echo 'usage: sh c4charts520.sh <out dir> <growth.json|none> unraked|raked' >&2; exit 2; }
js() { s=$1; shift; node -e "$s" "$@"; }

if [ "${1:-}" = --one ]; then
  # one chart (run by the phases below): --one <out dir> <growth.json|none> <name>
  out=$2 growth=$3 name=$4 f="$2/$4.json"
  base=${name%-x2}
  IFS=- read -r c4 n S ante rake rest <<EOF
$base
EOF
  set -- --seats "$n" --depth "$S"
  case $ante in none) ;; ante01) set -- "$@" --ante classic:0.1 ;; *) echo "$name: unknown ante $ante" >&2; exit 2 ;; esac
  case $rake in norake) ;; rake5cap3) set -- "$@" --rate 0.05 --cap 3 --growth "$growth" ;; *) echo "$name: unknown rake $rake" >&2; exit 2 ;; esac
  case ${rest:-} in '') ;; straddle) set -- "$@" --straddle ;; *) echo "$name: unknown option $rest" >&2; exit 2 ;; esac
  if [ -f "$f" ]; then
    if [ "$rake" = rake5cap3 ]; then
      js 'const fs = require("fs"), [c, g] = process.argv.slice(1).map(f => JSON.parse(fs.readFileSync(f, "utf8"))); if (JSON.stringify(c.cfg.rake.growth) !== JSON.stringify(g.table)) { console.error(process.argv[1] + " was solved with the growth " + JSON.stringify(c.cfg.rake.growth) + ", not " + JSON.stringify(g.table) + ": remove it"); process.exit(1); }' "$f" "$growth"
    fi
    echo "kept $name"; exit 0
  fi
  if [ "$name" != "$base" ]; then
    [ -f "$out/$base.json" ] || { echo "$name: $base.json is not there" >&2; exit 1; }
    N=$(js 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).iterations)' "$out/$base.json")
    set -- "$@" --iterations $((2 * N))
  fi
  echo "start $name: $*"
  if node "$T/gen_deep520.js" chart --out "$f.tmp" "$@" > "$out/$name.log" 2>&1; then mv "$f.tmp" "$f"; echo "done $name: $(tail -n 1 "$out/$name.log")"
  else rm -f "$f.tmp"; echo "FAILED $name (see $out/$name.log)" >&2; exit 1; fi
  exit 0
fi

[ $# -eq 3 ] || usage
out=$1 growth=$2 phase=$3
case $phase in
  unraked) [ "$growth" = none ] || { echo 'phase unraked solves no raked chart: give the growth as none' >&2; exit 2; }
           charts='100-none-norake 100-ante01-norake 200-none-norake' twice='100-none-norake' ;;
  raked)   [ "$growth" != none ] && [ -f "$growth" ] || { echo 'phase raked needs the growth table of plan C5(b) (a JSON file {"table": {...}})' >&2; exit 2; }
           js 'const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (!j.table || typeof j.table !== "object") { console.error(process.argv[1] + " has no growth table"); process.exit(1); }' "$growth"
           growth=$(CDPATH= cd -- "$(dirname -- "$growth")" && pwd)/$(basename -- "$growth")
           charts='100-none-rake5cap3 150-none-rake5cap3 200-none-rake5cap3 250-none-rake5cap3 100-none-rake5cap3-straddle'
           twice='100-none-rake5cap3 200-none-rake5cap3 100-none-rake5cap3-straddle' ;;
  *) usage ;;
esac
mkdir -p "$out"; out=$(CDPATH= cd -- "$out" && pwd)
first= second=
for n in 8 6; do for c in $charts; do first="$first c4-$n-$c"; done; for c in $twice; do second="$second c4-$n-$c-x2"; done; done
status=0
printf '%s\n' $first | xargs -n 1 -P 2 sh "$0" --one "$out" "$growth" || status=1
printf '%s\n' $second | xargs -n 1 -P 2 sh "$0" --one "$out" "$growth" || status=1
[ $status = 0 ] && echo "phase $phase: every chart is in $out" || { echo "phase $phase: some charts failed" >&2; exit 1; }
