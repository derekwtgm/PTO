#!/bin/sh
# S2 review fixes: the evidence of the final build (Linux), in this order: compatibility suite (with --ranges), ev-identity vs 5.36,
# off-path validation ("skipoffpath" skips it). Memory: memory-64M.txt (commands in that file). Solver runs use at most 2 threads.
SRC=<em537>; M=$SRC/build/linux/mwcli; O=$SRC/validation/5.37/S2; W=${W:-<scratch>/ev2}
[ "$1" = skipoffpath ] && SKIP=1
rm -rf $W; mkdir -p $W/evid
cd $W && node $SRC/source/tests/compat/run-compat.cjs $M --ranges --out $O/compat-linux-S2.json --work $W/compat > $O/compat-linux-S2.log 2>&1; echo "compat exit $?"
node $O/ev-identity-537.cjs --new $M --old $SRC/validation/5.36/linux-bin/mwcli --out $O/ev-identity-537.json --work $W/evid > $O/ev-identity-537.log 2>&1; echo "evid exit $?"
if [ -z "$SKIP" ]; then node $O/offpath-ev-537.cjs --mwcli $M --out $W/op --budgets 100,300,1000,10000,100000,1000000 --seeds 1,2,3,4,5 --games akq,ladder,deep --threads 2 > $O/offpath-ev-537.log 2>&1; echo "offpath exit $?"; cp $W/op/offpath-ev-537.json $O/; fi
