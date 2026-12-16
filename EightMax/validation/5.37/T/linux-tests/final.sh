#!/bin/sh
# T final runs (Linux, build after the resultCompatibleWith change): the five mwcli self-tests of the CI request, the
# test file whose expectation T changed (v536: resultCompatibleWith) and the other files that read --capabilities or
# compare with 5.36 (v537_ev, v537_hu, v536_hu). Output next to this script. node --test-concurrency=2.
# SRC = <em537>/src; M535 = an executable copy of validation/5.35/linux-bin/mwcli (the tree keeps it without the x bit).
SRC=${SRC:?set SRC to <em537>/src}; M=$SRC/build/linux/mwcli; O=$SRC/validation/5.37/T/linux-tests
M535=${M535:?set M535 to an executable copy of validation/5.35/linux-bin/mwcli}
mkdir -p $O/selftest; : > $O/selftest/exits.txt
cd $SRC
for t in "47 validation/4.7/fixtures" "48 validation/4.8/fixtures" "49 validation/4.9/fixtures" "57 validation/5.7/fixtures" "571 source/studies"; do
  set -- $t; n=$1; d=$2; out=$O/selftest/selftest$n.json; extra=; [ $n = 571 ] && extra=all
  t0=$(date +%s); timeout 2400 $M --selftest$n $d $out $extra > $O/selftest/selftest$n.stdout 2> $O/selftest/selftest$n.stderr
  echo "--selftest$n exit=$? seconds=$(( $(date +%s) - t0 ))" >> $O/selftest/exits.txt
done
cd $SRC/source || exit 2
export EM_TEST_MWCLI=$M EM_TEST_MWCLI_535=$M535
unset EM_TEST_HOST
run() { n=$1; shift; t0=$(date +%s); echo "start $(date -u +%FT%TZ) build $($M --build-id) load $(cut -d' ' -f1-3 /proc/loadavg) files $*" > $O/regress-$n.exit
  timeout 3000 /opt/node22/bin/node --test --test-concurrency=2 --test-reporter=tap "$@" > $O/regress-$n.tap 2> $O/regress-$n.stderr
  echo "exit=$? seconds=$(( $(date +%s) - t0 )) end $(date -u +%FT%TZ)" >> $O/regress-$n.exit; }
run T-touched tests/v536.test.js tests/v537_ev.test.js
run T-hu tests/v537_hu.test.js tests/v536_hu.test.js
