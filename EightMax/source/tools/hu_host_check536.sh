#!/bin/sh
# EightMax 5.36 (package S2): proves that the desktop host's heads-up solve is unchanged by 5.36 without starting the
# HTTP host. Builds tools/hu_host_check536.c against (OLD) the 5.35 server.c schedule text and solver.c, and (NEW) the
# 5.36 server.c schedule text, hu_run536.h and solver.c, for each core (gen, sse, avx2: the flags of build.sh), runs
# both on the given cfgs with a fake clock, and compares every printed line (the iteration of each check and its
# exploitability, the final figures, check64), the saved solution file and the node JSON (root and path [0]).
# usage: sh hu_host_check536.sh old-native-dir new-native-dir work-dir "cfg threads target maxIter" ...
set -eu
old=$1; new=$2; work=$3; shift 3
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
mkdir -p "$work"
# the host's own text: from the comment before next_check / run_iterations to allocate_for_job (exclusive)
awk '/^\/\/ iterate g until target\/maxIter\/stop/{p=1} /^static int allocate_for_job/{p=0} p' "$old/server.c" > "$work/old_sched.inc"
awk '/^\/\/ iterate g until target\/maxIter\/stop/{p=1} /^static int allocate_for_job/{p=0} p' "$new/server.c" > "$work/new_sched.inc"
grep -q 'static int run_iterations' "$work/old_sched.inc" && grep -q 'static int next_check' "$work/old_sched.inc"
grep -q 'static int run_iterations' "$work/new_sched.inc" && grep -q 'em_hu_run_iterations' "$work/new_sched.inc"
for side in old new; do
  dir=$old; [ $side = new ] && dir=$new
  o="$work/$side"; mkdir -p "$o"
  gcc -O3 -march=x86-64 -DSFX=gen -c "$dir/solver.c" -o "$o/gen.o"
  gcc -O3 -march=x86-64 -DSFX=sse -c "$dir/solver.c" -o "$o/sse.o"
  gcc -O3 -march=x86-64 -mavx2 -mfma -DSFX=avx2 -c "$dir/solver.c" -o "$o/avx2.o"
  gcc -O2 -c "$dir/cfg.c" -o "$o/cfg.o"; gcc -O2 -c "$dir/json.c" -o "$o/json.o"
  gcc -O2 -c "$new/hu_gpu_none536.c" -I"$dir" -o "$o/gpu.o"
  def=""; [ $side = old ] && def="-DOLD535"
  gcc -O2 $def -DSCHED_INC="\"$work/${side}_sched.inc\"" -I"$dir" "$here/hu_host_check536.c" "$o/gen.o" "$o/sse.o" "$o/avx2.o" "$o/cfg.o" "$o/json.o" "$o/gpu.o" -lpthread -lm -o "$o/check"
done
fail=0; n=0
for spec in "$@"; do
  set -- $spec; cfg=$1; th=$2; tg=$3; mi=$4; name=$(basename "$cfg" .cfg.json)
  for core in gen sse avx2; do
    for side in old new; do
      r="$work/$side-$name-$core-t$th"
      timeout 1800 "$work/$side/check" "$cfg" $core $th $tg $mi "$r.husol" "$r.root.json" "$r.p0.json" > "$r.log"
      sha256sum "$r.husol" "$r.root.json" "$r.p0.json" | sed "s#$work/$side-##" > "$r.sha"; rm -f "$r.husol"
    done
    a="$work/old-$name-$core-t$th"; b="$work/new-$name-$core-t$th"; n=$((n+1))
    if cmp -s "$a.log" "$b.log" && cmp -s "$a.sha" "$b.sha"; then
      echo "SAME $name core=$core threads=$th checks=$(grep -c '^check it' "$a.log") $(grep '^result' "$a.log") solution=$(head -c 16 "$a.sha")"
    else echo "DIFFERENT $name core=$core threads=$th"; diff "$a.log" "$b.log" | head -5; diff "$a.sha" "$b.sha" | head -5; fail=$((fail+1)); fi
  done
done
echo "compared=$n different=$fail"
[ $fail = 0 ]
