#!/bin/sh
# EightMax 5.37 package T (m66-design section 8.1): the commands of the T evidence (Linux, the development machine:
# 4 CPUs shared with other work, solver runs at most 2 threads, at most 4096 MiB a process, no step over 20 minutes).
# Run from the source root (<em537>/src) after the build (BUILD-5.36.md's three commands). WORK is a scratch folder
# outside the tree. OLD is the 5.36 release program (validation/5.36/linux-bin/mwcli, build 7f8469d8a33cab7f).
# usage: sh validation/5.37/T/rerun-evidence.sh WORK [compat|ev-identity|hu-identity|threads|checkpoint|gpu|all]
set -u
WORK=${1:?scratch folder}; WHAT=${2:-all}
M=$PWD/build/linux/mwcli; E=$PWD/build/linux/eightmax; OLD=$PWD/validation/5.36/linux-bin/mwcli; O=validation/5.37/T
mkdir -p "$WORK"
step() { [ "$WHAT" = all ] || [ "$WHAT" = "$1" ]; }
hide() { sed -i -e "s#$(dirname "$PWD")#<em537>#g" -e "s#$WORK#<scratch>#g" -e "s#${TMPDIR:-/tmp}/#<tmp>/#g" -e "s#$HOME/#<home>/#g" "$@"; }
if step compat; then       # resultCompatibleWith (design 0.4): the 5.36 compatibility suite, 70 checks, with --ranges
  node source/tests/compat/run-compat.cjs $M --ranges --out $O/compat-linux-T.json --work "$WORK/compat" > $O/compat-linux-T.log 2>&1; echo "compat exit=$?"
  hide $O/compat-linux-T.json $O/compat-linux-T.log
fi
if step ev-identity; then  # the S2 identity tool: --ev of this build vs the 5.36 release program
  mkdir -p "$WORK/evid"; node validation/5.37/S2/ev-identity-537.cjs --new $M --old $OLD --out $O/ev-identity-T.json --work "$WORK/evid" > $O/ev-identity-T.log 2>&1; echo "ev-identity exit=$?"
  hide $O/ev-identity-T.json $O/ev-identity-T.log
fi
if step hu-identity; then  # the S3 identity tool: heads-up DCFR of this build vs the 5.36 release program
  node validation/5.37/S3/hu-identity-537.cjs --new $M --old $OLD --out $O/hu-identity-T.json --work "$WORK/huid" > $O/hu-identity-T.log 2>&1; echo "hu-identity exit=$?"
  hide $O/hu-identity-T.json $O/hu-identity-T.log
fi
if step threads; then      # 8.1 item 1, local part: 1 and 2 threads only (scale "local")
  node $O/threads-537.cjs --mwcli $M --threads 1,2 --scale local --out $O/threads-linux-local.json --work "$WORK/threads" > $O/threads-linux-local.log 2>&1; echo "threads exit=$?"
  hide $O/threads-linux-local.json $O/threads-linux-local.log
fi
if step checkpoint; then   # 8.1 item 2: save at N + resume = uninterrupted (MCCFR EMMW4 and HU DCFR EM8SOL4), 1 and 2 threads
  node $O/checkpoint-537.cjs --mwcli $M --scale local --out $O/checkpoint-linux-local.json --work "$WORK/ckpt" > $O/checkpoint-linux-local.log 2>&1; echo "checkpoint exit=$?"
  hide $O/checkpoint-linux-local.json $O/checkpoint-linux-local.log
fi
if step gpu; then          # 8.1 item 3: the GPU self-tests (no GPU here: BLOCKED)
  node $O/gpu-537.cjs --mwcli $M --eightmax $E --out $O/gpu-linux-local.json --work "$WORK/gpu" > $O/gpu-linux-local.log 2>&1; echo "gpu exit=$?"
  hide $O/gpu-linux-local.json $O/gpu-linux-local.log
fi
