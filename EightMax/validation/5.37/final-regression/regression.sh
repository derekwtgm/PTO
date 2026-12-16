#!/bin/sh
# 5.37 final regression (main thread): the 5.36 S4 regression.sh run on the release build 7f6da16c6019e6a4.
# The full suite (source/tests/*.test.js), one test file at a time (node --test --test-concurrency=1), with the release
# Linux mwcli (build/linux/mwcli, f2ba4d20...), EM_TEST_MWCLI_535 and the archived 5.13-5.15 programs set; the 5.36
# reference program for v537_hu is validation/5.36/linux-bin/mwcli (66869303...). Then v520_js with EM_TEST_HOST = the
# host the suite built from this source. Linux only: the Windows regression of this build is CI round 4 (c1d520 OPEN).
R=<em537>
cd $R/source || exit 2
export EM_TEST_MWCLI=$R/build/linux/mwcli
export EM_TEST_MWCLI_535=<work>/scratch-solver-native/source/build/linux/mwcli
unset EM_TEST_HOST
B=<scratch>/S/oldbin
export EM_TEST_MWCLI_513=$B/mwcli-5.13 EM_TEST_MWCLI_514=$B/mwcli-5.14 EM_TEST_MWCLI_515=$B/mwcli-5.15
O=$R/validation/5.37/final-regression; mkdir -p $O
BID=$($EM_TEST_MWCLI --build-id | sed 's/.*=//')
t0=$(date +%s); echo "start $(date -u +%FT%TZ) build $BID load $(cut -d' ' -f1-3 /proc/loadavg)" > "$O/regression.exit"
timeout 14400 /opt/node22/bin/node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js > "$O/regression-5.37.tap" 2> "$O/regression-5.37.stderr"
echo "exit=$? seconds=$(( $(date +%s) - t0 )) end $(date -u +%FT%TZ) load $(cut -d' ' -f1-3 /proc/loadavg)" >> "$O/regression.exit"
H=<tmp>/eightmax-host-$BID/linux/eightmax
echo "suite host $(sha256sum $H 2>&1 | sed 's| .*/| |')" >> "$O/regression.exit"; echo "build host $(sha256sum $R/build/linux/eightmax | cut -d' ' -f1)" >> "$O/regression.exit"
EM_TEST_HOST=$H timeout 3600 /opt/node22/bin/node --test --test-concurrency=1 --test-reporter=tap tests/v520_js.test.js > $O/v520_js-host-5.37.tap 2>&1; echo "v520_js exit=$?" >> "$O/regression.exit"
