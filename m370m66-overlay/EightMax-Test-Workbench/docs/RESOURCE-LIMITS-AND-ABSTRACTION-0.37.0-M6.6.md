# Resource-aware DCFR time limit and labelled abstraction - EightMax Test Workbench 0.37.0 Milestone 6.6 (package H)

Design section 4, items 6 and 4. OFFLINE analysis only. No GTO percentage; every result keeps `gtoClaim: false` and
`accuracyVerified: false`. Every number below is from a file of this tree (named next to it).

## 1. The heads-up DCFR time limit (design 4 item 6)

### What changed

Milestone 6.5 stopped every heads-up DCFR solve after a fixed 3,600 s (`analysis/mwcli-bridge.cjs` `HU_DEFAULTS.timeoutMs.huSolve`),
and that time was also charged to the analysis limit `limits.timeoutMs` (the solve got `min(remaining analysis time, 3,600 s)`). In
6.6 the linked analyzer computes the limit of every solve from its tree size with a MEASURED time model:

    predicted = fixedSeconds + maxIter x s/it + ceil(maxIter / checkEvery) x checkCostIterations x s/it
    s/it      = floats x nsPerFloatIteration[storage] x 1e-9 / speedup(threads)
    limit     = min(ceiling, max(floor, safety x predicted))        safety 1.5, floor 3,600 s, ceiling 14,400 s (4 h)

`floats` and `storage` (`compressed` = 16-bit storage) come from the `--hu-estimate` of the very tree that is solved (the analyzer
already runs it before every solve). Without an estimate (or without a usable model) the limit is the floor, labelled. The code is
`analysis/hu-time-limit-0370m66.cjs` (pure); the model is `analysis/hu-time-model-0370m66.json`.

**The analysis time limit still bounds every solve by default** (`analysisDeadline: 'cap'`, the 6.5 rule): the solve gets
`min(limit above, remaining analysis time limits.timeoutMs)`. So a caller's `limits.timeoutMs`, the service default (1,800,000 ms)
and the service operator maximum (`max.timeoutMs`) keep bounding the whole analysis, and the per-cell budgets of the coverage tools
(`--timeout-s`) keep bounding `--run-hu` cells, so shard and job times planned on them stay valid. Because `limits.timeoutMs` is at most
7,200,000 ms, the 4 h ceiling is reachable only with the LABELLED opt-in `analysisDeadline: 'exempt'` (the solve is then bounded by the
limit above alone and its time is not charged to `limits.timeoutMs`); the coverage tools set it only with `--hu-time-exempt`, and every
row records `huTimeDeadline`. The first version of package H defaulted to `exempt`; the adversarial review (finding 1) showed that this
silently lifted a user- and operator-facing limit, so the default is `cap`. This is an implementation decision recorded here for the
design owner's sign-off (it is not a design sign-off).

The warning `hu-time-limit` (part of the stable form of a result) names the COMPUTED limit and the rule, never a wall-clock value; the
applied timeout (after the cut to the remaining analysis time) is only in `measurements.timeLimitApplied`.

### Settings (`opts.huTimeLimit` of the linked analyzer)

| key | default | meaning |
|---|---|---|
| `mode` | `resource` | `resource`: the rule above; `fixed`: `fixedSeconds` for every solve (`fixedSeconds: 3600` is the 6.5 limit) |
| `safety` | 1.5 | factor on the prediction (1..10) |
| `floorSeconds` | 3,600 | lower bound (60..14,400) |
| `ceilingSeconds` | 14,400 | upper bound (60..14,400; the bridge refuses a `--hu-solve` timeout above 14,400,000 ms) |
| `fixedSeconds` | 3,600 | the limit in `fixed` mode |
| `analysisDeadline` | `cap` | `cap` (default, the 6.5 rule): the solve gets at most the remaining analysis time `limits.timeoutMs`; `exempt` (labelled opt-in, benchmark / CI: `--hu-time-exempt`): the solve time is not charged to `limits.timeoutMs` (the analysis deadline moves by the solve time) |
| `model` | the committed model | a model object of the same format (tests, a machine with its own measurement) |

Each heads-up stage records the limit in `linked.stages[i].timeLimit` (mode, safety, floor, ceiling, the prediction with every term,
the raw and the clamped value, which bound applied, the model reference and a one-line `basis`) and
`linked.stages[i].measurements.timeLimitApplied` (the timeout passed to the bridge, what cut it, whether it was charged to the analysis
limit). The warning `hu-time-limit` states it in words; a stop by the limit is the refusal `solver-timeout` with the limit in its
detail. The report and the panel show a "Heads-up DCFR time limit" table (`src/solver-analysis-report-0370m65.js` `timeLimitRows`).

The bridge (`analysis/mwcli-bridge.cjs`) accepts a `--hu-solve` timeout up to `HU_DEFAULTS.solveTimeoutMaxMs` = 14,400,000 ms; every
other verb keeps the 6.4 maximum `LIMITS.timeoutMs.max` = 7,200,000 ms (pinned by `tests/mwcli-bridge-0370m64.test.cjs`).

### The measurement and the model

Tool: `tools/hu-time-model-0370m66.cjs` (`measure`, `estimate`, `import-sweep`, `fit`; engines through the engine manager and the
bridge, at most 2 threads, `--hu-mem` at most 3,072 MiB unless `--dedicated`). Evidence: `evidence/0.37.0-m66/hu-time-model/`.

- `measure-local.json`: this development machine (Intel Xeon, 4 logical CPUs, 16 GiB, Linux), the FINAL 5.37 Linux mwcli build
  `7f6da16c6019e6a4` (SHA-256 `f2ba4d20...6ec3`, a scratch copy; package I, 2026-12-16), threads 1 and 2, every configuration twice:
  20 runs (`measure-local.log`: the tool's progress lines). The plan and the cfgs are in `plan/` (`plan.json`: turnroot 120 it,
  turnroot_deep 60 it, noriver 8 it, noriver16 8 it, flop-uniform 4 it), unchanged since package H.
- `runs-ci-sweep-a2.json`: the 27 runs of the Milestone 6.5 CI thread sweep (`evidence/0.37.0-m65/m2-study/a2/thread-sweep/thread-sweep-1.json`,
  5.36 build `4ad76a7d1c929d0c`, INTEL XEON PLATINUM 8573C, 4 CPUs, threads 1, 2, 4), matched to their tree sizes by the estimates of
  the same cfgs in `estimates-sweep-cfgs.json` (made here with the final 5.37 build; the tree builder is the same `cfg.c` tree for these
  cfgs; the 27 imported runs are byte-identical to package H's import except `statsFrom.engine`).
- `model.json` / `model.md`: the fit (`--id m66-i-1`), copied unchanged to `analysis/hu-time-model-0370m66.json`.
- `earlier-build-94e4ca4f56a7eba9/`: package H's files of the same names (build `94e4ca4f56a7eba9`, model `m66-h-1`), kept as the record
  of that run; they are NOT of the final build and the Workbench does not use them (their `evidence` paths name the files before the move).

Fit rules (conservative): ns per float and iteration = the MAXIMUM over all one-thread runs of a storage; the speed-up of T threads =
the LOWEST measured (per source and cfg, best one-thread over best T-thread s/it); a thread count that was not measured uses the
largest measured count below it (1 thread if none); check cost and fixed time = the maximum over the runs.

| quantity | `m66-i-1` (final build, package I) | `m66-h-1` (build 94e4ca4f56a7eba9, package H) | from (`m66-i-1`) |
|---|---:|---:|---|
| float32 ns per float and iteration (1 thread) | 14.946 | 14.658896 | local noriver (112,764,288 floats) |
| compressed16 ns per float and iteration (1 thread) | 18.052065 | 18.052065 | CI sweep flop-weighted (527,657,088 floats; 5.36, unchanged input) |
| check cost | 1.109662 iterations | 1.124319 iterations | max over 47 runs |
| fixed time (build + allocation + save) | 0.946 s | 0.888 s | max over the runs |
| speed-up 2 threads (lowest) | 1.512927 | 1.545051 | local flop-uniform (660,422,784 floats, compressed) |
| speed-up 4 threads (lowest) | 2.195349 | 2.195349 | CI sweep turn-2c (5.36, unchanged input) |

IN-SAMPLE, every FITTED run is at or below the model: predicted / measured seconds per iteration is 1.000 to 1.921 over the 47 fitted
runs (table in `model.md`; checked by `tests/hu-limits-0370m66.test.cjs`). This holds by construction of the max rules and is NOT a
bound for other runs: a re-measurement of a fitted configuration on the same machine and build can be slower than its fitted run. Examples with the defaults (maxIter 1,000, checkEvery 10), computed by
`limitFor` from this model:

| tree | threads | predicted | 1.5 x predicted | limit |
|---|---:|---:|---:|---|
| flop uniform, 660,422,784 floats, compressed | 2 | 8,755.5 s | 13,133.2 s | 13,133 s (`m66-h-1`: 12,877 s) |
| flop weighted, 527,657,088 floats, compressed | 2 | 6,995.5 s | 10,493.3 s | 10,493 s (`m66-h-1`: 10,289 s) |
| flop uniform, 660,422,784 floats, compressed | 1 | 13,245.9 s | 19,868.8 s | 14,400 s (ceiling: the solve may stop by time) |
| no-river tree, 112,764,288 floats | 2 | 1,238.5 s | 1,857.8 s | 3,600 s (floor) |
| turn root, 3,271,200 floats | 2 | 36.8 s | 55.3 s | 3,600 s (floor) |

Re-measurement on the final build (package I, release blocker of section 4). The same plan, cfgs, tool, settings (threads 1 and 2,
repeat 2, `--hu-mem` 3,072, core `gen`, target 0.001 %) and fit rules as package H; no rule was changed. Engine code: the native
sources DID change between the builds (`git diff 5181bd9 0ec2342 -- source/native` in em537: `solver.c` +340 lines, `solver.h`,
`mwcli_hu536.hpp`, `hu_run536.h`, `hu_check521.h`, `mwcli.cpp`: package S3's compact heads-up layout and checkpoints, package T's
`resultCompatibleWith`); `5181bd9` has the build id `94e4ca4f56a7eba9` and `0ec2342` (= PTO eightmax-5.37 `fe4726e7`) `7f6da16c6019e6a4`
(`source/tools/fingerprint.js` run on both commits). Observed: for all 20 runs the solution SHA-256, the `--hu-estimate` stats and the
peak RSS (within 0.5 MiB) equal package H's runs of the same cfg and thread count; seconds per iteration are 0.94 to 1.03 times H's.
The 1-thread float32 cost rose 2.0 % (noriver 1.6854 s/it in run 1), the lowest 2-thread speed-up fell from 1.545 to 1.513
(flop-uniform); both make the limit LONGER (more conservative). Load: the runs recorded load averages of 1.06 to 1.29 for turnroot,
turnroot_deep and noriver, and 1.29 to 4.84 for noriver16 and flop-uniform (another agent's processes ran on the shared machine at the
time; `loadAvgStart` / `loadAvgEnd` per run). The flop-uniform 2-thread speed-up may therefore be lowered by that load; the model keeps it
as measured (the conservative direction).
NOT re-measured on the final build: the two CI-sweep terms (compressed16 ns per float 18.052065 and the 4-thread speed-up
2.195349) are still the 5.36 inputs of the Milestone 6.5 CI sweep; the final build's cost on the CI machine is unmeasured (section 4).

### Limits of the model (stated, not hidden)

- Measured on two machines only (this 4-CPU development VM with 5.37, and a 4-CPU CI runner with 5.36). A slower PC, a busy PC or a
  thermally limited laptop can need more than the prediction; the safety factor 1.5 and the floor cover part of that, nothing proves it
  covers every machine. A stop by the limit is a labelled `solver-timeout`, never a silent partial result. A user can raise the limit
  (`safety`, `floorSeconds`) or use `mode: 'fixed'`.
- Thread counts above 4 were not measured; they use the 4-thread speed-up (conservative: more threads are assumed no faster).
- The 5.36 runs of the CI sweep are matched to 5.37 tree estimates of the same cfgs; the solver iteration code of 5.37 was not
  compared with 5.36 here.
- A later engine (for example one with different storage, package S3) changes floats per tree and possibly the time per float; the
  model must then be measured again with the tool (`measure` + `fit`); `tests/hu-limits-0370m66.test.cjs` only checks that the committed
  model is the fit of the committed evidence.
- The long flop solves of the examples above (hours) were NOT run end to end; the limit for them is an extrapolation of measured
  seconds per iteration (4 iterations per local flop run), stated as such.
- Tree size is extrapolated: the measured cost per float rises with the tree (model `m66-i-1`, float32: turnroot, 3,271,200 floats,
  0.03245 s/it at 1 thread = about 9.9 ns per float; noriver, 112,764,288 floats, 14.946 ns; package H's `m66-h-1` had 0.033042 s/it,
  about 10.1 ns, and 14.66 ns), float32 was measured only up to 112,764,288 floats and
  compressed16 only up to 660,422,784 floats, while the analyzer accepts estimates up to 8,192 MiB; the fixed time (0.946 s; `m66-h-1`: 0.888 s) comes from
  the measured trees only. For larger trees the constant ns per float may under-predict; the safety factor, the floor and the labelled
  `solver-timeout` are the mitigation. OPEN (not run, a CI job on a dedicated runner; planned in the header of
  `tools/hu-time-model-0370m66.cjs`): measure trees of 2 to 8 GB in both storages, then decide whether ns per float should be a
  function of the float count.

## 2. Labelled abstraction (design 4 item 4)

### Settings (both OFF in the product)

| setting | default | effect |
|---|---|---|
| `abstractUpstreamWhenOverMemory` | false | an INTERMEDIATE heads-up DCFR stage (it only propagates ranges to the next street, e.g. the turn stage of a river decision) whose `--hu-estimate` is above `min(memory argument, 8,192 MiB guard maximum)` is solved on an explicitly abstracted tree |
| `abstractLaterStreetsWhenOverMemory` | false | the FINAL stage (the decision's own street): only the streets AFTER the decision street are abstracted; the decision street keeps its exact menu and raise cap |

The benchmark configuration of package B turns `abstractUpstreamWhenOverMemory` on, labelled
(`analysis/abstraction-0370m66.cjs` `BENCHMARK_SETTINGS`); `tools/solver-coverage-0370m65.cjs` and `tools/decisions62-0370m65.cjs` do
it only with `--abstract-upstream`. The product (panel, service, analyze-hand) never turns it on by itself.

### Levels (`analysis/abstraction-0370m66.cjs` `ladder`; cumulative, tried in order, the first that fits is used)

Intermediate stage (scope `upstream`), rooted at street S:

| level | change |
|---|---|
| U1 | the streets after S: raises all-in only |
| U2 | U1 + raise cap 2 bets per street (raised again where the recorded line needs it) |
| U3 | U2 + street S: one bet size + all-in, raises all-in only (the recorded sizes stay in the tree) |
| U4 | U3 + the streets after S: bets all-in only |
| U5 | U4 + river: no bets (check down) - only when the river is after S |
| U6 | U5 + raise cap 1 bet per street (raised again where the recorded line needs it) |

Final stage (scope `later-streets`), decision on street S: F1 later streets raises all-in only; F2 + later streets one bet size + all-in;
F3 + later streets bets all-in only; F4 + river no bets. A level equal to the one before is dropped (with the default menus the turn and
river already have one size + all-in, so F2 never appears and U3 only changes the raises of a turn or river stage). A river decision has
no later street: nothing to abstract.

The translator (`src/solver-translate-536.js`, unchanged) re-adds every recorded size and raises the cap when the recorded line needs
it, so every recorded action stays in the abstracted tree at its exact amount; the analyzer checks that
(`mappings.allRecordedActionsExact`) and refuses `abstraction-mapping-failed` otherwise.

### Labelling (never silent)

- Result class `approximate-abstracted` (`src/solver-analysis-result.js`): a native result is `approximate-abstracted` if and only if
  `linked.abstraction.applied`; the validator refuses `approximate` for it, and refuses an abstracted result that does not list its
  stages and every mapping.
- Warning `abstracted-tree` (with the level, the exact and abstracted estimates and the memory limit); the source label of the result
  ends with `/ stage N ABSTRACTED ... (approximate-abstracted)`.
- `linked.stages[i].abstraction` lists EVERY mapping: per street, side and bet / raise list the exact and the abstracted sizes, the
  sizes removed (`mappedTo: null`: such an action does not exist in the abstracted tree; no recorded action uses it), the sizes added,
  the raise cap exact -> abstracted, every recorded action with its slot and engine amount in both trees, the translator's changes, every
  attempt (level, estimate, fits), the exact cfg SHA-256 and estimate, the memory argument and its source. `linked.abstraction`
  summarises the settings, the abstracted stages and the stages where nothing fitted.
- If no level fits, nothing is substituted: the exact tree is sent, the engine refuses it, and the result is `hu-memory-refused` with
  every attempt listed in its message and detail.
- The quality checks (`analysis/quality.cjs`) are computed exactly as for any result; thresholds unchanged.
- Coverage tables count these results SEPARATELY: `tools/solver-coverage-0370m65.cjs` (`usableAbstracted` per row, `P.abstracted`,
  a separate column "usable on an ABSTRACTED tree" and a paragraph per profile; `usable` never includes them) and
  `tools/decisions62-0370m65.cjs` (`usableAbstracted`, `tallyAbstracted`, its own report section; `tally` never includes them). The
  static coverage matrix (`tools/coverage-matrix-0370m65.cjs`) classifies support before any training and has no memory step, so it has
  no abstracted column. The report and the panel show a "Tree abstraction" section with every changed list and every attempt
  (`abstractionRows`), and the stage table names an abstracted stage.

### What was tested and what was not

- `tests/abstraction-0370m66.test.cjs` with a STUB engine whose turn-tree estimate the test controls: off -> `hu-memory-refused`
  (6.5 behaviour); on -> estimates 78 (exact), 72 (U1), 48 MiB (U2) against 64 MiB, U2 sent with raise cap 2 and river raises all-in;
  nothing fitting -> the exact tree sent and refused with every attempt listed; a level that fits the Workbench limit but is refused by
  a lower engine guard (fake guard 40 MiB) -> `hu-memory-refused` whose message names the level SENT (not "no level fits"); the
  SUCCESS path (`FAKE_ABS_SOLVE_AS`: the fake answers the abstracted tree with the RECORDED solve of the exact turn tree - not a solve
  of the abstracted tree, a regression guard of the analyzer path): class `approximate-abstracted`, the result validates, the label,
  the warning, range propagation into the later exact stage, and exit code 4 of the hand CLI.
- A REAL 5.37 run, gated on `EIGHTMAX_M66_MWCLI_537` (skipped without it): `river-bet` decision 13, `hu.memMiB` 200, 2 threads ->
  `approximate-abstracted`, flop stage on the first fitting level, every recorded action exact, the later stages exact. Run here with
  the builds `94e4ca4f56a7eba9` and `9b2a6872974ce265` (both: flop exact 4,090.3 MiB, U1 3,166.6, U2 3,056.4, U3 2,281, U4 669.3, U5
  189.6 MiB = the level used; turn 48 MiB and river 0.6 MiB exact; 44.7 s and 42.1 s; evidence
  `evidence/0.37.0-m66/abstraction-real/river-bet-13.json`).
  Package I ran the same test with the FINAL build `7f6da16c6019e6a4`: pass (`evidence/0.37.0-m66/integration-537/`; the evidence file
  above stays the record of the two earlier builds).
- Not covered by a test: the refusal `abstraction-mapping-failed` through the analyzer (the translator always keeps the recorded
  amounts, so no input reaches it; `AB.mappings` detecting a changed amount is unit-tested).
- NOT RUN: the effect of abstraction on the downstream ranges and on the decision's strategy (a benchmark question for package B, on
  CI; such results are labelled and counted apart, and no accuracy is claimed for them).

## 3. P1 leftovers

- `tools/engine-manifest-0370m65.cjs --workbench 0.37.0-m6.6` builds the 5.37 manifest: made (package I) from TEMPORARY copies of the
  FINAL 5.37 build `7f6da16c6019e6a4` (`<em537>/src/build/linux/mwcli`, SHA-256 `f2ba4d20...6ec3`, run here for `--build-id` and
  `--capabilities`; `<em537>/src/build/windows/mwcli.exe`, SHA-256 `15082670...8f96`, not started, with `--build`, `--api-version 1.2.0`
  and the `--capabilities` list `7f8469d8a33cab7f, 2e68f567199245a4` read from the Linux program of the same build). Package H made
  them from the earlier build `94e4ca4f56a7eba9` (API 1.1.0, list `2e68f567199245a4`); those bytes are replaced. No binary is
  committed; the manifests are `evidence/0.37.0-m66/engine-manifest-537/`. `tests/engine-manifest-537-0370m66.test.cjs` checks them and
  regenerates the Linux one byte for byte when `EIGHTMAX_M66_MWCLI_537` names that program. The default of the tool stays
  `0.37.0-m6.5` (it regenerates the three bundled 6.5 manifests byte for byte).
  The Windows build id is also checked STATICALLY (review finding 8): the tool's opt-in `--check-embedded-build` scans a program that it
  does not start for the string `EightMaxBuild=<hex16>` the engine embeds; `mwcli.exe` of the evidence (SHA-256 `15082670...8f96`)
  embeds exactly `EightMaxBuild=7f6da16c6019e6a4`, recorded in `source.buildEmbeddedCheck` of the Windows manifest (package H: the
  earlier `mwcli.exe`, SHA-256 `7cddcf50...`, embedded `EightMaxBuild=94e4ca4f56a7eba9`). The API version of the
  Windows program cannot be read statically; it is still taken from the Linux program of the same build (stated in `source.note`).
- Current-version stamps: `createdBy.workbench` and the report titles of `tools/solver-coverage-0370m65.cjs`,
  `tools/decisions62-0370m65.cjs`, `tools/hu-budgets-0370m65.cjs`, `tools/coverage-matrix-0370m65.cjs`, `tools/ev-samples-0370m65.cjs`,
  `tools/gpu-bench-0370m65.cjs`, `tools/thread-sweep-0370m65.cjs` and `tools/memory-bench-0370m65.cjs` now name the running Workbench
  (`R.WORKBENCH_CURRENT`, `0.37.0-m6.6`) instead of the literal `0.37.0-m6.5`. Left as they are, because they are records of
  Milestone 6.5 itself: the 6.5 test launcher and runner (`RUN-0370-MILESTONE6.5-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt`,
  `tools/m65-0370-tests.cjs`), the 6.5 release builder `tools/make-release-0370m65.py` (its `release` fields describe the 6.5 ZIP; the
  6.6 release tool is package R), `WORKBENCH_65` in the result module (the version of saved 6.5 results), the engine-manifest default
  above, and the "0.37.0 Milestone 6.5 (package X)" header comments that date a file.

## 4. Release blockers and notes (review of package H)

- RESOLVED by package I for the manifests and the LOCAL model terms (was: RELEASE BLOCKER, finding 7): the manifests and the local
  runs were made again on the final 5.37 build `7f6da16c6019e6a4` (section 1 "Re-measurement on the final build" and section 3). NOT
  measured on the final build: the CI-sweep terms of the model, i.e. the compressed16 ns per float (18.052065, which sets every
  flop-tree limit) and the 4-thread speed-up (2.195349); both remain inputs from the Milestone 6.5 CI sweep of 5.36 build
  `4ad76a7d1c929d0c` (INTEL XEON PLATINUM 8573C), as in package H's procedure. The local compressed16 one-thread runs on the final build
  cost less per float than that input (noriver16 about 16.7 ns, flop-uniform about 10.6 ns per float and iteration; `model.md`), which points in the conservative direction but is
  not a CI measurement. OPEN: repeat the CI thread sweep with the final 5.37 build. The text of the finding as written by package H: the 5.37 manifests (`evidence/0.37.0-m66/engine-manifest-537/`) and the time model
  (`analysis/hu-time-model-0370m66.json`, local runs) pin the 5.37 build `94e4ca4f56a7eba9`. The 5.37 tree has since been rebuilt
  (`9b2a6872974ce265`, package S3: compact heads-up DCFR layout). Before the release both must be made again on the FINAL 5.37 build:
  the manifests with `tools/engine-manifest-0370m65.cjs --workbench 0.37.0-m6.6` (Windows with `--check-embedded-build`), the local
  model runs with `tools/hu-time-model-0370m66.cjs measure` + `fit`. The byte-for-byte manifest test skips (with a message naming the
  pinned SHA-256) for any other binary, so it does not detect this by itself. Observed here: the `--hu-estimate` sizes of the
  `river-bet` trees were the same with both builds (`evidence/0.37.0-m66/abstraction-real/river-bet-13.json`); the solve time per
  iteration of the new layout was not measured.
- OPEN (finding 2): the CI measurement of 2 to 8 GB trees (section 1, "Limits of the model").
- Test fixtures (nit 9): the stub engines `tests/fixtures/m65/fake-engines/fake-hu-abs.sh` and `fake-hu-time.sh` are NEW 6.6 files in
  the 6.5 fixture folder, because the isolation test accepts POSIX shell fakes only there; their logic for abstraction is in
  `tests/fixtures/m66/fake-engines/fake-hu-abs.cjs`. No 6.5 fixture file was changed.
- The hand CLI `tools/analyze-hand-0370m65.cjs` exits 4 for `approximate-abstracted` (finding 6; was 1, the error code) and names
  the class on stderr.
