EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE (package T, review finding T-1): a recorded LINKED heads-up chain for the fake
engine tests/fixtures/m65/fake-engines/fake-hu-chain.sh (used by tests/linked-analysis-0370m65.test.cjs). NOT the S2 verbs of mwcli 5.36.

Decision: scenario multiway-flop-raise of tests/fixtures/m64/translate/scenarios.json (tools/record-hands-0370m64.cjs runScenario), action
15 (river, HJ). Linked analysis (analysis/linked-analyzer.cjs analyzeLinked) with rootStreet auto (river), rootRanges linked, options
  budgets {preflop 200000, flop 50000, turn 20000, river 20000}, hu {maxIter 200, targetPct 0.5} (checkEvery 10, core auto: defaults),
  limits {threads 2, memMiB 2048, evSamples 2000}.
Stages: 0 preflop MCCFR (train 200000 deals + --ranges at the flop), 1 flop MCCFR 3-way (train 50000 deals + --ranges at the turn),
2 turn heads-up DCFR (--hu-estimate, --hu-solve, --hu-check64, one --hu-node per recorded turn action + one at the river node after the
river card: the reach cross-check), 3 river heads-up DCFR with the propagated ranges (the final stage, --hu-node at the hero node).

Files (key = the first 16 hex digits of the SHA-256 of the input file the bridge wrote):
  capabilities.json         the --capabilities answer: the 5.36 Linux mwcli's (build 683c99a5df15e7a1) with build 536fa4e000000002 and a
                            huSolver block naming the scratch harness
  trn-<spec>-<iterations>.out   stdout of training (real EightMax 5.36 Linux mwcli, sha256 a535f742...7a7d, build 683c99a5df15e7a1)
  rng-<spec>-<request>.out      stdout of --ranges (same mwcli)
  hue-<cfg>.out / hus-<cfg>.out / huc-<cfg>.out   stdout of --hu-estimate / --hu-solve / --hu-check64 (scratch harness)
  hus-<cfg>.cfg.json            the cfg the bridge wrote (the test recomputes the propagation from it)
  hun-<cfg>-<request>.out / .req.json   stdout of --hu-node and the request the bridge wrote
The state and solution files the fake writes are placeholders (the real 5.36 states of stages 0 and 1 were 185 MB and 46 MB; deleted).

Provenance: produced on Linux on 2026-12-12 by hu-chain/record-engine.sh.txt (a /bin/sh script kept as text for review; not a shipped program, not run by the tests) with REC_MW = the 5.36
mwcli above and REC_HU = the scratch harness tests/fixtures/m65/dcfr-tree/husolve.c linked against solver.c / cfg.c / json.c / gpu.c of
the em536 source tree (gcc -O3 -march=x86-64 -DSFX=gen for solver.c, as source/native/build.sh does for Linux; harness sha256
773c4ee0...658b). The harness reproduces tests/fixtures/m65/hu-fake/hu-node.out byte for byte. Its --hu-solve ignores memoryMiB (it
does not limit memory) and supports only the generic core. Replaying the chain through fake-hu-chain.sh gives the recorded result
except for the program identity and the placeholder state / solution hashes (checked when the fixture was made).
