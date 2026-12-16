#!/bin/sh
# S1 review: v520_js with the suite host, the five self-tests, compat suite; build bb17b5fe2b7fc0b3
S=<scratch>/S1; SRC=<em537>; M=<em537>/build/linux/mwcli; H=<tmp>/eightmax-host-bb17b5fe2b7fc0b3/linux/eightmax
echo "suite host $(sha256sum $H) build host $(sha256sum $SRC/build/linux/eightmax)" > $S/v520_js-host-R.exit
cd $SRC/source && EM_TEST_HOST=$H EM_TEST_MWCLI=$M timeout 3000 node --test --test-concurrency=1 --test-reporter=tap tests/v520_js.test.js > $S/v520_js-host-R.tap 2>&1; echo "exit=$?" >> $S/v520_js-host-R.exit
mkdir -p $S/selftest-R; : > $S/selftest-R/exits.txt
cd $SRC
for t in "47 validation/4.7/fixtures" "48 validation/4.8/fixtures" "49 validation/4.9/fixtures" "57 validation/5.7/fixtures" "571 source/studies"; do
  set -- $t; n=$1; d=$2; out=$S/selftest-R/selftest$n.json; extra=; [ $n = 571 ] && extra=all
  t0=$(date +%s); timeout 2400 $M --selftest$n $d $out $extra > $S/selftest-R/selftest$n.stdout 2> $S/selftest-R/selftest$n.stderr
  echo "--selftest$n exit=$? seconds=$(( $(date +%s) - t0 ))" >> $S/selftest-R/exits.txt
done
rm -rf $S/compat-work-R; mkdir -p $S/compat-work-R
timeout 1500 node $SRC/source/tests/compat/run-compat.cjs $M --ranges --out $S/compat-linux-R.json --work $S/compat-work-R > $S/compat-linux-R.log 2>&1; echo "compat exit=$?" >> $S/compat-linux-R.log
rm -rf $S/compat-work-R
