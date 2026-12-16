#!/bin/sh
# S2 final runs (Linux): the five mwcli self-tests of the CI request and the regression tests touched by S2 plus every test
# that calls --ev / action EV. Output next to this script. Threads: node --test-concurrency=2.
SRC=<em537>; M=$SRC/build/linux/mwcli; O=$SRC/validation/5.37/S2/linux-tests
S1=<scratch>/S1
MODE=$1   # "touched": the self-tests and the three touched test files only
mkdir -p $O/selftest; : > $O/selftest/exits.txt
cd $SRC
for t in "47 validation/4.7/fixtures" "48 validation/4.8/fixtures" "49 validation/4.9/fixtures" "57 validation/5.7/fixtures" "571 source/studies"; do
  set -- $t; n=$1; d=$2; out=$O/selftest/selftest$n.json; extra=; [ $n = 571 ] && extra=all
  t0=$(date +%s); timeout 2400 $M --selftest$n $d $out $extra > $O/selftest/selftest$n.stdout 2> $O/selftest/selftest$n.stderr
  echo "--selftest$n exit=$? seconds=$(( $(date +%s) - t0 ))" >> $O/selftest/exits.txt
done
cd $SRC/source || exit 2
export EM_TEST_MWCLI=$M
export EM_TEST_MWCLI_535=<work>/scratch-solver-native/source/build/linux/mwcli
unset EM_TEST_HOST
B=$S1/oldbin; export EM_TEST_MWCLI_513=$B/mwcli-5.13 EM_TEST_MWCLI_514=$B/mwcli-5.14 EM_TEST_MWCLI_515=$B/mwcli-5.15
run() { n=$1; shift; t0=$(date +%s); echo "start $(date -u +%FT%TZ) build $($M --build-id) load $(cut -d' ' -f1-3 /proc/loadavg) files $*" > $O/regress-$n.exit
  timeout 3000 /opt/node22/bin/node --test --test-concurrency=2 --test-reporter=tap "$@" > $O/regress-$n.tap 2> $O/regress-$n.stderr
  echo "exit=$? seconds=$(( $(date +%s) - t0 )) end $(date -u +%FT%TZ)" >> $O/regress-$n.exit; }
[ "$MODE" = touched ] || run S2-touched tests/v537_ev.test.js tests/v536.test.js
[ "$MODE" = touched ] && { run S2-touched2 tests/v537_ev.test.js tests/v536.test.js tests/v41.test.js; exit 0; }
run S2-ev tests/v39.test.js tests/v40.test.js tests/v41.test.js tests/v42.test.js tests/v43.test.js tests/v44.test.js tests/v44_postflop.test.js tests/v45.test.js tests/v46.test.js tests/v48.test.js tests/v513.test.js tests/v518.test.js tests/v52.test.js tests/v520_native.test.js tests/v55.test.js tests/v57.test.js
