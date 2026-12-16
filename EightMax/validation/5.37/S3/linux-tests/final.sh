#!/bin/sh
# S3 final runs (Linux): the five mwcli self-tests of the CI request, the heads-up test files (v520_hu, v521, v536_hu,
# v537_hu) and the files S3 touched (v536, v537_ev). Output next to this script. Threads: node --test-concurrency=2.
# Paths: SRC = <em537>/src; the earlier-program variables as in validation/5.37/S2/linux-tests/final.sh.
SRC=${SRC:?set SRC to <em537>/src}; M=$SRC/build/linux/mwcli; O=$SRC/validation/5.37/S3/linux-tests
S1=${S1:?set S1 to the S1 scratch folder (oldbin/ holds mwcli-5.13..5.15)}
mkdir -p $O/selftest; : > $O/selftest/exits.txt
cd $SRC
for t in "47 validation/4.7/fixtures" "48 validation/4.8/fixtures" "49 validation/4.9/fixtures" "57 validation/5.7/fixtures" "571 source/studies"; do
  set -- $t; n=$1; d=$2; out=$O/selftest/selftest$n.json; extra=; [ $n = 571 ] && extra=all
  t0=$(date +%s); timeout 2400 $M --selftest$n $d $out $extra > $O/selftest/selftest$n.stdout 2> $O/selftest/selftest$n.stderr
  echo "--selftest$n exit=$? seconds=$(( $(date +%s) - t0 ))" >> $O/selftest/exits.txt
done
cd $SRC/source || exit 2
export EM_TEST_MWCLI=$M
export EM_TEST_MWCLI_535=${EM_TEST_MWCLI_535:?the 5.35 mwcli (<work>/scratch-solver-native/source/build/linux/mwcli)}
unset EM_TEST_HOST
B=$S1/oldbin; export EM_TEST_MWCLI_513=$B/mwcli-5.13 EM_TEST_MWCLI_514=$B/mwcli-5.14 EM_TEST_MWCLI_515=$B/mwcli-5.15
run() { n=$1; shift; t0=$(date +%s); echo "start $(date -u +%FT%TZ) build $($M --build-id) load $(cut -d' ' -f1-3 /proc/loadavg) files $*" > $O/regress-$n.exit
  timeout 3000 /opt/node22/bin/node --test --test-concurrency=2 --test-reporter=tap "$@" > $O/regress-$n.tap 2> $O/regress-$n.stderr
  echo "exit=$? seconds=$(( $(date +%s) - t0 )) end $(date -u +%FT%TZ)" >> $O/regress-$n.exit; }
run S3-hu tests/v537_hu.test.js tests/v536_hu.test.js tests/v520_hu.test.js tests/v521.test.js
run S3-touched tests/v536.test.js tests/v537_ev.test.js
