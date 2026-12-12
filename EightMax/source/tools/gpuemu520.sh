#!/bin/sh
# EightMax 5.20, plan rule B0(d): the output of test_gpu.c with the GPU emulator, reproducibly.
#   sh gpuemu520.sh <source dir> <out dir> [spots]   (default: every spot; 5.20 records the turn spots: turn turn_icm turn_c16)
# Builds test_gpu from <source dir>/native as the 5.19 recording was built (gcc -O2 -march=x86-64; test_gpu.c solver.c
# gpu.c json.c cfg.c; gpu_cl_src.h from gen_cl.py; a build_info.h), but from a copy of test_gpu.c with one solver thread
# (VT->init(1) for VT->init(2), the only change): with two threads the per-thread partial sums depend on the
# scheduling, so two runs of one binary differ. Runs every spot for 30 iterations with EIGHTMAX_GPU=emu:64x8, strips
# what depends on the clock (the seconds and gpuShare, the GPU's share of the time) and writes <out dir>/test_gpu.txt
# (and the time and the exit status of each spot in <out dir>/seconds.txt: "<spot> <seconds> exit <status>"). Two
# source trees with the same solver and GPU path give the same test_gpu.txt; compare them with cmp. Exits 1 when a run
# of test_gpu does not exit 0 (an unknown spot, a game that cannot be built, FAIL, the time limit), after writing
# test_gpu.txt and printing its SHA-256; a failed build of test_gpu ends the script with its exit status. The emulator
# runs 512 threads with barriers: on a busy 4-processor machine a flop spot takes about an hour (each spot may take up
# to 6 hours).
set -eu
[ $# -eq 2 ] || [ $# -eq 3 ] || { echo 'usage: sh gpuemu520.sh <source dir> <out dir> [spots]' >&2; exit 2; }
spots=${3:-"turn turn_icm flop flop_iso flop_icm turn_c16 flop_c16"}
N=$(CDPATH= cd -- "$1/native" && pwd)
mkdir -p "$2"; out=$(CDPATH= cd -- "$2" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT; trap 'exit 130' INT TERM
printf '#define EM_VERSION "%s"\n#define EM_BUILD_ID "%s"\n' gpuemu520 x > "$work/build_info.h"
python3 "$N/gen_cl.py" "$N/gpu_kernels.cl" "$work/gpu_cl_src.h"
sed 's/^  VT->init(2);$/  VT->init(1);/' "$N/test_gpu.c" > "$work/test_gpu.c"
# exactly one line changed, and it is the thread count
[ "$(diff "$N/test_gpu.c" "$work/test_gpu.c" | grep -c '^[<>]')" = 2 ] && grep -q '^  VT->init(1);$' "$work/test_gpu.c" || { echo 'test_gpu.c: expected one line "  VT->init(2);"' >&2; exit 1; }
(cd "$N" && gcc -O2 -march=x86-64 -I"$N" -I"$work" -include "$work/build_info.h" "$work/test_gpu.c" solver.c gpu.c json.c cfg.c -lm -lpthread -ldl -o "$work/test_gpu")
: > "$out/seconds.txt"
for s in $spots; do
  echo "== $s"
  t0=$(date +%s.%N); rc=0
  # the output goes to a file first (not a pipe), so that the exit status is test_gpu's (or timeout's: 124)
  EIGHTMAX_GPU=emu:64x8 timeout 21600 "$work/test_gpu" $s 30 > "$work/run.txt" 2>&1 || rc=$?
  sed -E 's/ +[0-9.]+s  gpu/  gpu/; s/[0-9.]+ s\b/_ s/g; s/,"gpuShare":[-+0-9.eE]+//' "$work/run.txt"
  echo "$s $(awk -v a="$t0" -v b="$(date +%s.%N)" 'BEGIN { printf "%.1f", b - a }') exit $rc" >> "$out/seconds.txt"
done > "$out/test_gpu.txt" 2>&1
sha256sum "$out/test_gpu.txt" | cut -c1-64
# every spot ran and exited 0
[ "$(grep -c ' exit 0$' "$out/seconds.txt")" -eq "$(echo $spots | wc -w)" ] || { echo "gpuemu520.sh: a run of test_gpu did not exit 0: $(grep -v ' exit 0$' "$out/seconds.txt" | tr '\n' ';')" >&2; exit 1; }
