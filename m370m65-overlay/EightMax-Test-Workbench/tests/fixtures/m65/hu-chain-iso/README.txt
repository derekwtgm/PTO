EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE (package T, review findings T-2 / T-7): a second recorded LINKED heads-up
chain for the fake engine tests/fixtures/m65/fake-engines/fake-hu-chain.sh (FIX_DIR = this directory; used by
tests/linked-analysis-0370m65.test.cjs). NOT the S2 verbs of mwcli 5.36. Same file layout and key rule as ../hu-chain/README.txt.

Decision: scenario bb-vs-co-2.5 of tests/fixtures/m64/translate/scenarios.json (tools/record-hands-0370m64.cjs runScenario), action 12
(river, BB to act first). Linked analysis (analysis/linked-analyzer.cjs analyzeLinked), rootStreet auto (river), rootRanges linked, options
  budgets {preflop 200000, flop 20000, turn 20000, river 20000}, hu {maxIter 100, targetPct 0.5, checkEvery 10, core auto},
  limits {threads 2, memMiB 2048, evSamples 2000, timeoutMs 3000000}.
Stages: 0 preflop MCCFR (train 200000 deals + --ranges at the flop), 1 flop heads-up DCFR, 2 turn heads-up DCFR, 3 river heads-up DCFR
(the final stage). The board is 8c Jc 4h As 2h: with both flop ranges symmetric in diamonds <-> spades, the turn card As (51) is NOT
canonical under the solver.c suit isomorphism (its twin is Ad, 49); the engine prints each hand's turn reach as that of its suit twin.
This is the case the cross-check has to handle (it failed range-propagation-mismatch before the fix: identity ratio 2.03).

Recorded on Linux on 2026-12-12 by ../hu-chain/record-engine.sh.txt (copied to a .sh file) with REC_MW = the EightMax 5.36 Linux mwcli
(sha256 a535f742...7a7d, build 683c99a5df15e7a1) and REC_HU = the scratch harness (sha256 773c4ee0...658b, see ../hu-chain/README.txt),
the harness calls timed by a wrapper that sampled VmHWM. Measured in that run (wrapper log, not part of the fixture): flop --hu-solve
100 iterations, 0.447149 % of the pot, 578.65 s (engine), peak RSS 2289144 KiB with memoryMiB 2048 passed (the harness ignores it);
--hu-check64 18.9 s, 1165076 KiB; whole analysis 631.0 s wall. The machine was shared with another job (load average about 3 to 5).
An earlier run with the same options and the same flop cfg (same key 3d6c1a18f0f44ffd) gave 0.443211 % after 100 iterations
(544.7 s): 2-thread DCFR solves with chance nodes are not bit-for-bit repeatable (see docs/POSTFLOP-0.37.0-M6.5.md).
The state and solution files the fake writes are placeholders.
