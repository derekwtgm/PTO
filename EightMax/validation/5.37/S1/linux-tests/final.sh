#!/bin/sh
# S1 final runs with build c6576c5ce623c39e: the tests of the 18 failures, v520_js with the suite's host, the five
# mwcli self-tests of the CI request, and the compatibility suite.
S=<scratch>/S1; SRC=<em537>; M=$SRC/build/linux/mwcli
cd $SRC/source && $S/regress.sh F tests/v514.test.js tests/v517.test.js tests/v518.test.js tests/v53.test.js tests/v536_hu.test.js tests/v55.test.js tests/v52.test.js tests/v520_hu.test.js
H=<tmp>/eightmax-host-c6576c5ce623c39e/linux/eightmax
echo "suite host $(sha256sum $H) build host $(sha256sum $SRC/build/linux/eightmax)" > $S/v520_js-host-F.exit
cd $SRC/source && EM_TEST_HOST=$H EM_TEST_MWCLI=$M timeout 3000 node --test --test-concurrency=1 --test-reporter=tap tests/v520_js.test.js > $S/v520_js-host-F.tap 2>&1; echo "exit=$?" >> $S/v520_js-host-F.exit
mkdir -p $S/selftest; : > $S/selftest/exits.txt
cd $SRC
for t in "47 validation/4.7/fixtures" "48 validation/4.8/fixtures" "49 validation/4.9/fixtures" "57 validation/5.7/fixtures" "571 source/studies"; do
  set -- $t; n=$1; d=$2; out=$S/selftest/selftest$n.json; extra=; [ $n = 571 ] && extra=all
  t0=$(date +%s); timeout 2400 $M --selftest$n $d $out $extra > $S/selftest/selftest$n.stdout 2> $S/selftest/selftest$n.stderr
  echo "--selftest$n exit=$? seconds=$(( $(date +%s) - t0 ))" >> $S/selftest/exits.txt
done
rm -rf $S/compat-work-F; mkdir -p $S/compat-work-F
timeout 1500 node $SRC/source/tests/compat/run-compat.cjs $M --ranges --out $S/compat-linux-F.json --work $S/compat-work-F > $S/compat-linux-F.log 2>&1; echo "compat exit=$?" >> $S/compat-linux-F.log
rm -rf $S/compat-work-F $S/compat-work
