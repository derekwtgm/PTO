EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE (package T): recorded outputs for the fake heads-up engine
tests/fixtures/m65/fake-engines/fake-hu.sh (used by tests/linked-analysis-0370m65.test.cjs). NOT the S2 verbs of mwcli 5.36.

Decision: scenario bb-vs-co-2.5 of tests/fixtures/m64/translate/scenarios.json (tools/record-hands-0370m64.cjs runScenario), action 12
(river), linked analysis with rootStreet 'river', rootRanges 'uniform', hu {maxIter 200, targetPct 0.5}, threads 2.

cfg.json            the cfg the bridge wrote for --hu-solve (JSON.stringify of src/solver-translate-536.js translate536(...).cfg)
req.json            the --hu-node request the bridge wrote ({path: []}, the hero node is the river root)
hu-estimate.out     stdout of --hu-estimate cfg.json
hu-solve.out        stdout of --hu-solve cfg.json solution.husol target=0.5 maxIter=200 threads=2 core=auto checkEvery=10
hu-check64.out      stdout of --hu-check64 solution.husol
hu-node.out         stdout of --hu-node solution.husol req.json (node_info full: strategy, evActions, reach, line)

Provenance: produced on Linux by a SCRATCH harness (tests/fixtures/m65/dcfr-tree/husolve.c, kept here for review; not shipped, not
built by the package) that links solver.c / cfg.c / json.c of the EightMax 5.36 source tree (em536 src, source/native; gcc -O2,
-DSFX=gen) and exposes the design 7.1 interface. The numbers are the real DCFR output of that build for this cfg (60 iterations,
exploitability 0.383619 % of the pot), but the solution file the fake writes is a placeholder: the fake only replays these outputs.
