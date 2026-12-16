#!/bin/sh
# EightMax 5.37 package S3: the commands of the S3 evidence (Linux, the development machine: 4 CPUs, solver runs at
# most 2 threads, at most 4096 MiB a process). Run from the source root (<em537>/src) after the build of
# BUILD-5.36.md's three commands. WORK is a scratch folder outside the tree. OLD is the 5.36 release program
# (validation/5.36/linux-bin/mwcli, build 7f8469d8a33cab7f).
# usage: sh validation/5.37/S3/rerun-evidence.sh WORK [identity|compat|rss|rss-a|rss-b|rss-merge|rss-large|cells|resume|precision|all]
# (all runs every step one after the other; on this machine run the steps one by one: each stays under 20 minutes)
set -u
WORK=${1:?scratch folder}; WHAT=${2:-all}
M=$PWD/build/linux/mwcli; OLD=$PWD/validation/5.36/linux-bin/mwcli; O=validation/5.37/S3
mkdir -p "$WORK"
step() { [ "$WHAT" = all ] || [ "$WHAT" = "$1" ]; }
if step identity; then   # item 1: new vs 5.36, 10 trees x gen/avx2 x 1/2 threads x (default, layout=full, layout=compact)
  node $O/hu-identity-537.cjs --new $M --old $OLD --out $O/hu-identity-537.json --work "$WORK/id" > $O/hu-identity-537.log 2>&1; echo "identity exit=$?"
fi
if step compat; then     # item 1: the 5.36 compatibility suite (as validation/5.37/S2)
  node source/tests/compat/run-compat.cjs $M --ranges --out $O/compat-linux-S3.json --work "$WORK/compat" > $O/compat-linux-S3.log 2>&1; echo "compat exit=$?"
  sed -i "s#$(dirname "$PWD")#<em537>#g" $O/compat-linux-S3.json   # no local absolute path in the evidence
fi
# item 2: predicted vs measured peak RSS (9 trees up to the 2568.7 MiB m-e), compact saving; split in two parts so that
# no step runs over 20 minutes on this machine (S3 review MINOR-10), then merged into rss-537.json (one summary)
if step rss || step rss-a; then
  node $O/rss-537.cjs --new $M --old $OLD --out $O/rss-537-a.json --work "$WORK/rss" --threads 2 --trees river-f32,turn-16,flop-allin,flop-f32,m-a,m-b > $O/rss-537-a.log 2>&1; echo "rss-a exit=$?"
fi
if step rss || step rss-b; then
  node $O/rss-537.cjs --new $M --old $OLD --out $O/rss-537-b.json --work "$WORK/rss" --threads 2 --trees m-d,m-c,m-e > $O/rss-537-b.log 2>&1; echo "rss-b exit=$?"
fi
if step rss || step rss-merge; then
  node $O/rss-537.cjs --merge $O/rss-537-a.json,$O/rss-537-b.json --out $O/rss-537.json > $O/rss-537.log 2>&1; echo "rss merge exit=$?"
fi
if step rss || step rss-large; then
  # estimates only of the trees above 4096 MiB (m-f, m-g): their solves are CI's (.github/workflows/hu-memory-537.yml)
  node $O/rss-537.cjs --new $M --old $OLD --out $O/rss-537-estimates-large.json --work "$WORK/rssE" --trees m-e,m-f,m-g --estimate-only --threads 2 > $O/rss-537-estimates-large.log 2>&1; echo "rss estimates exit=$?"
fi
if step cells; then      # the 16 refused cells: before (B0) and a projection after; exact figures BLOCKED (ci-cells-537.cjs)
  node $O/ci-cells-537.cjs --est $O/rss-537-estimates-large.json --out $O/ci-cells-537.json; echo "cells exit=$?"
fi
if step resume; then     # item 5 after the review (MAJOR-1): refusals without a fixed schedule; resume with a target
  node $O/resume-537.cjs --mwcli $M --out $O/resume-537.json --work "$WORK/resume" > $O/resume-537.log 2>&1; echo "resume exit=$?"
fi
if step precision; then  # item 3: sums8 vs 16-bit and float32 (11 trees; rule fixed in the tool before the run)
  node $O/precision-537.cjs --mwcli $M --out $O/precision-537.json --work "$WORK/prec" --threads 2 > $O/precision-537.log 2>&1; echo "precision exit=$?"
fi
