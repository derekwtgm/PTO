#!/bin/sh
# S1: the Linux regression subset of the touched tests, 5.37 build. Usage: regress.sh <name> <test files...>
cd <em537>/source || exit 2
export EM_TEST_MWCLI=<em537>/build/linux/mwcli
export EM_TEST_MWCLI_535=<work>/scratch-solver-native/source/build/linux/mwcli
unset EM_TEST_HOST
B=<scratch>/S1/oldbin   # the archived 5.13-5.15 Linux programs with the execute bit (as 5.36 S4)
export EM_TEST_MWCLI_513=$B/mwcli-5.13 EM_TEST_MWCLI_514=$B/mwcli-5.14 EM_TEST_MWCLI_515=$B/mwcli-5.15
O=<scratch>/S1; n=$1; shift
t0=$(date +%s); echo "start $(date -u +%FT%TZ) build $($EM_TEST_MWCLI --build-id) load $(cut -d' ' -f1-3 /proc/loadavg) files $*" > $O/regress-$n.exit
timeout 3000 /opt/node22/bin/node --test --test-concurrency=2 --test-reporter=tap "$@" > $O/regress-$n.tap 2> $O/regress-$n.stderr
echo "exit=$? seconds=$(( $(date +%s) - t0 )) end $(date -u +%FT%TZ)" >> $O/regress-$n.exit
