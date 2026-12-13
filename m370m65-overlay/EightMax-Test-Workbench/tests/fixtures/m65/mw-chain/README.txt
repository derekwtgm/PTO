EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE (package C fix pass, review finding C-R10): a recorded LINKED multiway chain for
the fake engine tests/fixtures/m65/fake-engines/fake-mw-chain.sh (used by tests/linked-quality-0370m65.test.cjs: qualityGate 'enforce' and
'record' on the mw-mccfr-postflop route). NOT a solver.

Decision: scenario first-in-CO of tests/fixtures/m64/translate/scenarios.json (tools/record-hands-0370m64.cjs runScenario), action 8
(flop, 3 live seats). Linked analysis (analysis/linked-analyzer.cjs analyzeLinked), rootStreet auto (flop), rootRanges linked, options
  budgets {preflop 20000, flop 20000, turn 20000, river 20000}, limits {threads 1, memMiB 1024, evSamples 2000, evSeed 7}.
Stages: 0 preflop MCCFR (train 20000 deals + --ranges at the flop), 1 flop MCCFR 3-way, the final stage (train 20000 deals, --node at the
hero node, --ev sampled 2000 samples seed 7).

Files (key = the first 16 hex digits of the SHA-256 of the input file the bridge wrote):
  capabilities.json            the --capabilities answer of the 5.36 Linux mwcli build ef359583d4288fdc with build 536fa4e000000003
  trn-<spec>-<deals>.out       stdout of training
  rng-<spec>-<request>.out     stdout of --ranges
  nod-<spec>-<request>.out     stdout of --node
  evo-<spec>-<request>.out     stdout of --ev
The state files the fake writes are placeholders (the real states were deleted after recording).

Provenance: produced on Linux on 2026-12-13 by record-engine.sh.txt (a /bin/sh script kept as text for review; not a shipped program,
not run by the tests) with REC_MW = the EightMax 5.36 Linux mwcli build ef359583d4288fdc (sha256 8f45f9d3...46e8c, the package C scratch
copy). Measured on the recording run (qualityGate record): result class approximate, quality class insufficiently-trained, ev-ci95 FAIL
(half width 1.001128 bb vs the threshold 0.166 bb = 2 % of the 8.3 bb pot), every other check that ran PASS. Replaying through
fake-mw-chain.sh gives the same checks.
