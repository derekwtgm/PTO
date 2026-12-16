# EightMax Solver API 1.0.0 (1.1.0 and 1.2.0 since 5.37)

The contract between the EightMax solver program `mwcli` (`mwcli.exe` on Windows) and any program that drives it, such
as the EightMax Test Workbench. First implemented by EightMax 5.36. The formats of specs, states and results are those of
`source/native/MW-PROTOCOL.md`; this file says which verbs exist, what they read and print, how they fail, what is
deterministic and how the API version changes.

## 1. Identity

| Query | Output (one line on stdout, exit 0) |
|---|---|
| `mwcli --build-id` | `EightMaxBuild=<16 hex>` (unchanged since 4.x) |
| `mwcli --capabilities` | `{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0",...}` (section 3.5) |

The build id is the source fingerprint (`source/tools/fingerprint.js`: `.github/workflows/windows.yml`, `VERSION`,
`native`, `web`, `tools`, `tests`). The same source gives the same id on Linux and Windows. A program without
`--capabilities` (5.35 and earlier) prints a usage error and exits 2; the caller identifies it by its build id
(5.35: `2e68f567199245a4`).

## 2. Verbs unchanged from 5.35

Every verb of 5.35 keeps its arguments, output bytes and exit codes. The four the Workbench uses:

| Verb | Arguments | Output |
|---|---|---|
| train | `mwcli spec.json DEALS THREADS out.state [memoryMiB] [in.state]` | writes `out.state` atomically; one JSON line of training facts (`iterations`, `trainingDeals`, `rows`, `tableMiB`, `limitReached`, ...; 5.36 adds `reservedTables`) |
| `--node` | `mwcli --node spec.json state request.json [memoryMiB]` | `{"node":{...},"hands":{"items":[{"i","reach","reachUsesUniform","blocked",...}]},...}` |
| `--ev` | `mwcli --ev spec.json state request.json [memoryMiB]` | action EVs; `status` is `completed` or `partial` |
| `--gain` | `mwcli --gain spec.json state request.json [memoryMiB]` | response gains (methods `exact`, `sampled`, `restricted`, `exact-hu`) |

Request fields (unknown fields are refused with 400):

* `--node`: `path`, `board`, `rangeSeat`, `offset`, `limit`, `studyId`, `stateId`.
* `--ev`: `path`, `board`, `hands`, `range`, `policy`, `missing`, `method` (`auto|exact|sampled`), `futureActions`,
  `samples`, `seed`, `maxVisits`, `timeLimitMs`, `minSamples`, `threads`, `memoryMiB`, `coverageMiB`, `utility`
  (`study|chip|icm`), `studyId`, `stateId` and the GPU and fallback fields of MW-PROTOCOL.md.
* `--gain`: `method`, `seats`, `path`, `board`, `policy`, `missing`, `samples`, `selectionSamples`, `reachSamples`,
  `seed`, `maxVisits`, `timeLimitMs`, `futureActions`, `selection`, `maxNodes`, `threads`, `studyId` and the device
  fields of MW-PROTOCOL.md.

The other verbs (`--session`, `--equity`, `--state-info`, `--verify`, `--compare`, `--monitor`, `--compress`,
`--decompress`, `--restore`, `--translate`, `--offtree`, `--response`, the self-tests, ...) are listed by
`--capabilities` and described in MW-PROTOCOL.md.

## 3. New in 1.0 (5.36)

### 3.1 `mwcli --ranges spec.json state request.json [memoryMiB]`
The reach of every hand of several seats at one node, from one state load (5.35 needs one `--node` call per seat).

Request: `{"path":[...],"board":[...],"seats":[...],"studyId":"...","stateId":N}`. `path` and `board` as `--node`;
`seats` optional (omitted: every seat, 0..n-1, in order; otherwise the listed seats in the listed order, at most 8).

Response (one line):
```
{"format":"eightmax-ranges","node":{...},"seats":[{"seat":s,"total":N,"mass":m,"uniformMass":u,"blockedCount":b,
 "reach":[N numbers],"usesUniform":[hand indices]}]}
```
* `node` is byte for byte the `node` object `--node` prints for the same path and board.
* `reach[i]` is `--node`'s `hands.items[i].reach` for `rangeSeat` = s, the same double printed the same way (`%.17g`):
  the combo weight times the product of seat s's own average-strategy probabilities on the path, the uniform
  distribution where a row has no average yet, 0 for a hand blocked by the board. Both verbs call the same function
  (`es::seatReach`, `source/native/explorer.hpp`).
* `usesUniform` lists the hands whose `reachUsesUniform` is true; `blockedCount` counts board-blocked hands; `mass`
  and `uniformMass` are the sums of `reach` (all hands, and the hands of `usesUniform`) in range order.

Refused with 400: an empty `seats`, a seat listed twice, a seat outside 0..n-1, an unknown field, a bad path or board.

### 3.2 `mwcli --hardware`
```
{"format":"eightmax-hardware","logicalProcessors":L,"physicalMemoryMiB":M,"availableMemoryMiB":A,
 "recommended":{"threadsShared":1,"threadsDeal":T,"batchDeals":8,"memoryMiB":X},"basis":"..."}
```
Measured at the call (Linux: `sysconf(_SC_NPROCESSORS_ONLN)`, `/proc/meminfo` MemTotal and MemAvailable; Windows:
`GetActiveProcessorCount(ALL_PROCESSOR_GROUPS)`, `GlobalMemoryStatusEx`). Exit 1 when the numbers cannot be read. The
keys and their order are those of the first 5.36 builds; only `threadsDeal` and the `basis` text changed (package S3).

The measured hardware rule v2 (review finding S-R4; EightMax Test Workbench 0.37.0 M6.5 package M,
`analysis/hardware-rule-0370m65.cjs` and `docs/PERFORMANCE-0.37.0-M6.5.md` section 4 there):

* `threadsShared` 1: an `actionStreams:"shared"` study trains on one traversal thread whatever the thread argument says
  (measured).
* `threadsDeal` = min(2, L): among the thread counts that shorten the longest per-thread share of a batch of 8 deals
  (1, 2, 3, 4, 8) the rule takes the one with the highest MEASURED deal-stream speed-up S(T) with S(T) / T >= 0.5 (a
  larger count only when at least 3 % faster; a count never measured is never recommended; several measurements of one
  count: the lowest counts). The only measured count is 2 threads: 1.641x on the i7-13700F PC (24 logical, Windows,
  EightMax 5.35, 500,000 deals, one run per count, no load evidence: Windows gives no load average and the tool took
  no busy-CPU sample) and 1.523x on the Linux development machine (4 logical, EightMax 5.36, 200,000 deals, two clean
  runs per count). A request for 4 threads there ran about 99.6 % of the batches on 2 threads under the engine's
  automatic thread choice, so no 4-thread point exists.
* `batchDeals` 8 (larger batches are another strategy sample and were not measured to converge better per deal).
* `memoryMiB` = floor(min(A * 0.5, 16384)).

`basis` begins with the rule's exact text (`ruleText(RULE)` of the Workbench module), which names the rule, its measured
points (machine, engine, deals, runs, load evidence) and that it is provisional until the PC thread sweep
(`RUN-0370-MILESTONE6.5-TESTS.cmd` choice T) confirms it, followed by `Measured from <source> at the time of the call.
The Workbench decides the budgets it uses.` This is advice: the engine never applies it, and the caller decides its
budgets. A later release that adopts a rule confirmed by the PC sweep changes `threadsDeal` and the `basis` text only
(the field names stay).

Earlier 5.36 builds (`ef359583d4288fdc` to `4ad76a7d1c929d0c`) printed a provisional heuristic, `threadsDeal` =
min(L, 8), with a `basis` beginning "Heuristic only, never applied by the engine" (an open deviation from design m65
2.2.3, closed by this rule).

### 3.3 Reserved tables
The growable tables of the external-sampling engine reserve address space once and commit it on demand, so growing a
table no longer needs the old and the new copy at once. A table never charges the memory budget more than the 5.35
vector would hold after the same calls, so every training 5.35 completes also completes, with the same bytes (section
5). A study that 5.35 stopped at its memory limit can train further with the same budget (more deals, or
`limitReached:false` where 5.35 printed `true`); that is the only difference from 5.35, and the state it stops with is
the state of an unstopped run of the deals it reached. Environment variable `EIGHTMAX_RESERVED_TABLES=0` selects the
5.35 behaviour (for comparisons). The training line adds `"reservedTables":{"mode","reserved","fallback",
"reservedBytes","committedBytes","chargedBytes","processFallbacks","processRelocations","processRollbacks"}`.

### 3.4 Version
`source/VERSION` is `5.36`; the build id is the fingerprint of the 5.36 source. The 5.36 release build is
`7f8469d8a33cab7f` (package S4, BUILD-5.36.md): it differs from the S3 release-candidate build `d8f1e24abf9235f4` only
in the test `tests/v510.test.js`, and its programs differ from those of `d8f1e24abf9235f4` only in the embedded build
id (and the Linux GNU build-id note and the Windows PE checksum that follow from it). Package S4 compared it with
`d8f1e24abf9235f4` on the outputs listed below for package S3 (the same scripts; RELEASE-5.36.md, "Package S4"): all
identical apart from the build id (`--build-id`, the `build` field of `--capabilities` and of the `--hu-solve` lines)
and the timing, memory-peak and timing-driven counter fields named below; `--hardware` is identical byte for byte.
The builds `d8f1e24abf9235f4` (package S3 and its review fix pass, the release candidate; superseded because
package S4 changed the test `tests/v510.test.js`, which is inside the fingerprint, so the build id changed; no program
source changed), `4ad76a7d1c929d0c` (package S2 after its review
fix pass), `5a3e3ca9760c913f` (S2), `ef359583d4288fdc` (package S), `683c99a5df15e7a1` (package S before its review)
and `87daa00fc7c7fc34` (package S, first build) are superseded (reasons: BUILD-5.36.md, "Superseded development
builds"). Package S3 compared `d8f1e24abf9235f4` with `4ad76a7d1c929d0c` on these outputs only (RELEASE-5.36.md,
"Package S3"): the compatibility suite's 10 trained states, its 21 `--node` outputs, the status and `evBits` of its 11
`--ev` and the `gainBits` of its 11 `--gain` requests (Linux, and Wine as functional evidence); the heads-up solution
files, `--hu-node` (root, [1] and [0,0], both precisions) and `--hu-check64` outputs of four Linux and three Wine solves;
the states, `--node` outputs and `--ev` status and `evBits` of two trainings, and the `--gain` values of one. Those are
identical.
`--hardware` and `--capabilities` were compared too. What differs: the build id (`--build-id`, the `build` field of
`--capabilities` and of the `--hu-solve` lines), `--hardware` `recommended.threadsDeal` and `basis` (section 3.2), and
timing, memory-peak and timing-driven counter fields (`--hu-solve` `seconds*`, `checks[].*Seconds`,
`processPeakRssMiB`; the training lines' timings, `processPeakRssMiB`, batch-stage and thread-choice counters; `--ev`
`elapsedMs`, `deadline.*`, `work.treeVisits`, `execution.coverageMemory`; the `--gain` elapsed times and `deadline.*`; the `--ev` fields were shown to vary between
runs of one program, 20 runs of each: `validation/5.36/S3/fix/repeat2.txt`). The other verbs (for example
`--hu-estimate`, `--equity`, `--study`, `--response`, `--verify` and the `--selftest*` suites) were not compared old vs
new (the self-test suites were run on each build and counted, 247 of 247 passed on each, `7f8469d8a33cab7f` included; their outputs
were not compared byte for byte).

### 3.5 `mwcli --capabilities`
One line:
```
{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0","engine":"EightMax","version":"5.36","build":"<16 hex>",
 "platform":"windows-x64|linux-x64","resultCompatibleWith":["2e68f567199245a4"],"protocols":{"spec":[1,3,4,5]},
 "verbs":["train","--node","--ev","--gain","--ranges","--hardware","--capabilities","--build-id",...],
 "features":{"preflopRoot":true,"postflopRoot":true,"weightedRanges":true,"maxSeats":8,"actionStreams":["shared","deal"],
   "trainingStreams":["default","philox64"],"abstractions":["exact","compact","detailed","ranked"],
   "gainMethods":["exact","sampled","restricted","exact-hu"],"evMethods":["auto","exact","sampled"],"reservedTables":true,
   "rangesVerb":true,"hardwareVerb":true,"icmMaxPlayers":16,"cash":{"model":"cash-5.20-v1","straddleBB":[2]},
   "gpu":{"cuda":"equity-and-best-response","opencl":"equity-and-best-response","training":false}},
 "limits":{"maxSizesPerList":5,"maxCap":8,"maxActionsPerNode":8,"maxDealsDefaultStream":10000000,"memoryMiBMax":65536}}
```
(The example is the 5.36 line. 5.37 prints `"resultCompatibleWith":["7f8469d8a33cab7f","2e68f567199245a4"]`.)
* `verbs` is every verb `main()` dispatches (checked by `tests/v536.test.js` against the source); `train` is the
  positional form.
* `resultCompatibleWith`: builds whose results are byte for byte this build's for the same input, where the input
  is a training that build completes (and every query on such a state). 5.36 lists the 5.35 build because the
  compatibility suite (`source/tests/compat/`, run by `tests/v536.test.js`) reproduced every 5.35 state, node output,
  EV and gain byte for byte, and the small-budget tests of `tests/v536.test.js` show that 5.36 completes every training
  of their sweeps that the 5.35 vectors complete, with the same state. A state that 5.35 stopped at its memory limit
  is not reproduced by 5.36 with the same budget (5.36 trains further); a caller that stores results keys them by the
  deals actually trained.
  5.37 (package T) lists the 5.36 release build `7f8469d8a33cab7f` first, then `2e68f567199245a4`: the same suite
  passed 70 of 70 on build `7f6da16c6019e6a4` (`validation/5.37/T/compat-linux-T.json`), and `--ev` and the heads-up
  outputs were compared with the 5.36 release program (`ev-identity-T.json`, `hu-identity-T.json`, 0 differences).

### 3.6 Heads-up DCFR verbs: `--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64`
The desktop host's heads-up postflop solver (`native/solver.c`, the `SolverVT` of `solver.h`) in mwcli. Full
description: MW-PROTOCOL.md "Heads-up DCFR verbs". Options are `key=value` words after the files; an unknown or
repeated option is a usage error (exit 2).
```
mwcli --hu-estimate cfg.json [threads=N] [core=auto|gen|sse|avx2] [memMiB=N]
mwcli --hu-solve cfg.json out.husol [target=PCT] [maxIter=1..49000] [threads=N] [core=...] [memMiB=N] [checkEvery=K] [det=0|1]
mwcli --hu-node out.husol request.json [precision=host|full] [threads=N] [core=...] [memMiB=N] [det=0|1]
mwcli --hu-check64 out.husol [threads=N] [core=...] [memMiB=N]
```
* `cfg.json` is the host's `/api/build` body (board, pot, stack, `ranges` = [OOP, IP] x 1326 weights, `sizes`,
  `maxBets`, `rake`, `icm`). `out.husol` is the host's saved solution (EM8SOL2, EM8SOL3 when raked).
* `--hu-solve` runs the host's own loop and check schedule (`native/hu_run536.h`, shared with `server.c`): it stops at
  the first check with exploitability <= `target` % of the pot (default 0.5) at 10 or more iterations, or at
  `maxIter` (default 1000). It is never stopped by the clock. One line `eightmax-hu-solve` with `iterations`,
  `exploitabilityPct`, `targetReached`, the seconds (total, checking, iterating, per iteration), `memMB` (estimate),
  `processPeakRssMiB` (measured), `core`, `threads` (the pool's), `threadsRequested`, `det`, every check, and the
  solution's size and SHA-256.
* `threads=N` (1..256) is clamped to the logical processor count (`--hardware` `logicalProcessors`), as the host
  clamps `EIGHTMAX_THREADS`; `--hu-estimate` and `--hu-solve` print the clamped `threads` and `threadsRequested`.
* `--hu-node` prints the bytes of the host's `/api/node` for that solution and request (`{"path":[...]}`);
  `precision=full` prints every per-combo number as `%.9g` (the float32 exactly). `--hu-check64` prints the host's
  `/api/check64` (the stored strategy scored in double precision).
* `memMiB=N` refuses a solve whose estimate (`--hu-estimate` `stats.memMB`) is above N before the solver tables are
  allocated (exit 1, `error: memory: this solve needs an estimated X MiB (--hu-estimate stats.memMB), above memMiB=N;
  nothing was allocated`; the tree itself is built first, it is what the estimate is computed from). Measured (RELEASE-5.36.md,
  "Heads-up DCFR solver in mwcli"): the process peak RSS is the estimate plus 7 to 16 MiB (flop 2568.7 MiB estimate, 2584.4 MiB
  peak; weighted flop 2055.3 / 2065.6; turn 16.0 / 22.7; river 0.4 / 7.3), so a caller should leave about 32 MiB above it.
  For `--hu-node` and `--hu-check64`, `memMiB=N` refuses (exit 1, `error: memory: loading this solution needs an
  estimated X MiB (16-bit strategy, tree and thread buffers), above memMiB=N; the solution was not loaded`; for
  `--hu-check64` "loading and checking", with check64's double buffers) when the load estimate is above N. The load
  estimate is what `VT->load` allocates: the 16-bit average strategy (2 bytes per float, no regrets), the tree, the
  per-thread buffers and the iteration history, plus check64's double buffers; it is not `--hu-estimate`'s `memMB`
  (that counts the solve's regrets and strategy). The solver's own `EIGHTMAX_MEMORY_MIB` guard on loading (5.35 code,
  unchanged) still uses the compressed solve estimate (4 bytes per float). Measured figures: RELEASE-5.36.md.
* `core`: `auto` is the host's choice (EightMax.exe and mwcli.exe: `avx2` when the processor has AVX2 and FMA, else
  `sse`; Linux `gen`). Linux mwcli has `gen`, `sse`, `avx2`; mwcli.exe has `avx2`, `sse`. `avx2` is refused (exit 1)
  on a processor without AVX2 and FMA. No GPU.
* `--capabilities` gains `huSolver` (verbs, cores, `autoCore`, `maxIter`, `nodePrecision`, `fixedOrderSums`,
  `schedules`, `solutionFormats`) after `limits`; `verbs` lists the four verbs.

## 3A. New in 1.1.0 (5.37, package S2): `--ev` policy `averageThenCurrent`, `samples` up to 64,000,000

A MINOR version (section 6): additions only. `apiVersion` is `1.1.0`; every request 5.36 completes gives the same
bytes as on 5.36 (the 70 checks of the compatibility suite pass; `validation/5.37/S2/ev-identity-537.json` compares 15
`--ev` requests of the new program with the 5.36 release program `7f8469d8a33cab7f`: no difference outside timing and
memory fields). Requests 5.36 refuses can change: `--ev` `samples` / `minSamples` 2,000,001..64,000,000 are accepted,
and the out-of-range message names the new bound ("samples must be from 16 to 64000000").

* `--ev` `samples`: 16..64,000,000 (1.0: 16..2,000,000); `minSamples` the same range, same meaning. `--gain` keeps
  64..2,000,000. The sampled method keeps the block-seeded determinism (results do not depend on `threads`); its
  accumulators are merged in block order as blocks finish, so memory does not grow with `samples` (measured:
  `validation/5.37/S2/memory-64M.txt`).
* `--ev` `policy`: `average` (default) | `current` | `averageThenCurrent` (new). With `averageThenCurrent` every
  information set uses the normalized average strategy where its sums are positive, else the regret-matching current
  strategy of the row where the row exists (uniform where all its regrets are <= 0, the training rule, including a
  row whose regrets are all exactly 0), else (no row) the fallback policy. Justification (a heuristic, not a theorem):
  below an action a seat never takes, its own reach is 0 and the average strategy there is 0/0 (undefined), while
  external sampling still updates that seat's regrets there with the opponents' reach as weight, so the current
  strategy is what training produced there; no-regret guarantees cover the average, not the current strategy. The
  measured errors against exact references decide its use (`MATHEMATICAL-VALIDATION-5.37.md` section 4).
  The output adds per hand and in the range aggregate `averageShare[]` and `currentShare[]` (with `fallbackShare[]`
  they split each action's terminal probability mass by the most substituted policy on its path, fallback before
  current before average), and in `coverage` `currentLookups`, `averageLookups`, `maxActionCurrentShare`,
  `opponentReachCurrentShare[]` and `policyShares`. With this policy `storedLookups` and `rowCoverage` include the
  current-strategy lookups; the average coverage is `averageLookups` / `policyLookups`. `fallbackShare`, `maxActionFallbackShare` and the coverage influence count only the true
  fallback, as in 1.0. Full text: MW-PROTOCOL.md section "5.37".
* `--capabilities` `features` gains `"evPolicies":["average","current","averageThenCurrent"]` and
  `"evMaxSamples":64000000` (after `evMethods`). A caller uses `averageThenCurrent` only when `evPolicies` lists it,
  and caps `samples` by `evMaxSamples` (absent: 2,000,000).
* Validation on reference games (AKQ and two small river trees solved exactly by linear programming): the EV of
  actions an average strategy never takes, under `averageThenCurrent`, against the best-response continuation and the
  range of equilibrium continuations: `MATHEMATICAL-VALIDATION-5.37.md`.

## 3B. New in 1.2.0 (5.37, package S3): heads-up storage layout, memory model, 8-bit sums (disabled), checkpoints

A MINOR version (section 6): additions only. `apiVersion` is `1.2.0`. A heads-up request without a 5.37 option
(`layout=`, `sums8=`, `checkpoint=`, `checkpointEvery=`, `resume=`) prints the 5.36 fields only and gives the 5.36
bits: `validation/5.37/S3/hu-identity-537.json` compares the new program with the 5.36 release program
`7f8469d8a33cab7f` on 10 river, turn and flop trees, cores gen and avx2, 1 and 2 threads (solution file, every check,
`--hu-node precision=full` at up to 8 paths, `--hu-check64`): identical, also with `layout=full` and `layout=compact`.

* `--hu-estimate` and `--hu-solve` accept `layout=full|compact` (default full) and `sums8=0|1` (default 0).
  `layout=compact` stores the strategy sums, and in float32 storage also the regrets, only for the hands no card dealt
  below the root (turn, river) blocks; the bits are those of `layout=full` per iteration, and the solution is identical
  under a fixed check schedule (`checkEvery` > 0) or `target=0` (MATHEMATICAL-VALIDATION-5.37.md section 8). With the
  default host schedule (`checkEvery` 0) the checks are placed by measured time and compact float32 is slower, so with
  a target above 0 the solve can stop at another iteration and give another solution.
  16-bit regrets stay in the full layout. The saving is that of the blocked hands minus the hand maps and 12 bytes a
  node: 3 to 7 % on the measured flop trees from 89 MiB up; on small trees (all-in runouts, isomorphic 16-bit flops
  below about 20 MiB) compact can need more memory than full, and the estimate says so. Float32 compact iterations
  are slower (measured +20 to +25 %; 16-bit +2 to +3 %): RELEASE-5.37.md S3.
* With any 5.37 option the output adds `storage` {`layout`, `sums8`, `regretBits`, `sumBits`, `fullSlots`,
  `regretSlots`, `sumSlots`, `mapBytes`, `dataMiB`, `fullLayoutDataMiB`} and `predictedPeakRssMiB` (the 5.37 memory
  model of the peak resident memory of `--hu-solve`; `validation/5.37/S3/rss-537.json` gives a verdict per size band
  of the 5.36 estimate: PASS (within 5 % on every run) for the medium (10 to 100 MiB) and large (from 100 MiB) bands,
  FAIL for the small band (below 10 MiB, where the process base dominates); measured at 2 threads only).
  `--hu-solve` also adds `layout` and `sums8`. `stats.memMB` is the 5.36 estimate unless `layout=compact` or `sums8=1`.
* `sums8=1` (8-bit strategy sums, stochastic rounding, 16-bit regrets required): FAILED its numerical validation
  (`validation/5.37/S3/precision-537.json`), so it is disabled: `sums8=1` exits 1 ("sums8=1 is disabled in this build: it
  failed its numerical validation ...") unless the environment has `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1`, which exists
  only to re-run that validation; such a result carries `precisionLabel`
  ("reduced precision: 8-bit strategy sums ...; validated: false; experimental run ..."). A float32 cfg (`compress: 0`)
  with `sums8=1` exits 1.
* `--hu-solve ... checkpoint=FILE [checkpointEvery=K]` writes an EM8SOL4 checkpoint (regrets, sums, scales, iteration,
  and the run: build id, det and checkEvery; MW-PROTOCOL.md section "5.37 heads-up") at the first check at or after
  each multiple of K and at the end, through a temporary file and a rename. `checkpoint=` and `resume=` need a fixed
  check schedule, `checkEvery=K` with K > 0, and `det=1` (exit 2 otherwise): with the host schedule the checks, and so
  the stop of a solve with a target, depend on measured time. `resume=FILE` continues a solve from a checkpoint: the
  cfg file, core, build, det, checkEvery, layout and sums8 must be those of the solve that wrote it (the thread count
  may differ: `validation/5.37/S3/resume-537.json`), and `maxIter` must be above its iteration. The resumed solve gives
  the uninterrupted solve's bits (the iteration where it stops, solution file, exploitability, the checks after the
  resume point), also after the process was killed and when a target stops it (`source/tests/v537_hu.test.js`). Output: `checkpoint` {`file`, `every`, `written`,
  `lastIteration`, `seconds`, `bytes`, `sha256`} (or `error`) and `resumedFrom` {`iterations`, `sha256`}.
* Errors: `checkpointEvery` without `checkpoint`, `checkpoint=` or `resume=` without `checkEvery` > 0 or with
  `det=0`, an empty file name or an unknown layout: exit 2 (usage); a checkpoint that is missing, not EM8SOL4,
  truncated, damaged (checksum), from another cfg, core, build, det, checkEvery, layout or sums8:
  exit 3; `maxIter` not above the checkpoint's iteration: exit 2; a checkpoint that cannot be written: the solution
  is saved and printed, then exit 4.
* `--capabilities` `huSolver` gains `"layouts":["full","compact"]`, `"sums8":{"default":false,"enabled":false,
  "validated":false,"experimentalEnv":"EIGHTMAX_HU_SUMS8_EXPERIMENTAL"}`, `"rssModel":"5.37"` and
  `"checkpoint":{"format":"EM8SOL4","resume":"bit-identical","requires":["checkEvery>0","det=1","same build",
  "same core","same cfg bytes","same layout and sums8"]}`. A caller uses these options only when listed.

## 4. Exit codes and errors

| Exit | Meaning |
|---|---|
| 0 | success; the result is the one JSON line on stdout |
| 1 | the study or state could not be opened (`error: <reason>` on stderr), or a query was refused (`error <status>: <message>`), or training failed (nothing written) |
| 2 | usage: wrong arguments, bad number, bad memoryMiB, unreadable spec, too many deals for the stream |
| 3 | training: the input checkpoint is missing or unreadable |
| 4 | training: the output state could not be written (the previous file is unchanged) |

The heads-up verbs (3.6) use the same numbers: 0 ok; 1 refused (bad cfg, `memMiB` or the solver's memory guard, a
node request the solver refuses: `error 400: <message>`, an unavailable core); 2 usage; 3 the solution file cannot be
read; 4 the solution file cannot be written (written under a temporary name and renamed; the previous file stays).

Query statuses on stderr: 400 bad request; 408 time limit reached before an exact result (none is printed); 409
cancelled, or `studyId`/`stateId` does not match; 413 request above 64 KiB; 422 the request cannot be answered as
asked (for example exact EV above `maxVisits`); 503 out of memory. A refused query prints nothing on stdout.

A caller must treat a sampled `--ev` result whose `status` is not `completed` as no result, and must not read
anything from stdout of a non-zero exit.

## 5. Determinism

* Training is a pure function of the spec bytes, the number of deals and the input state: thread count, batch size
  and device do not change a bit (MW-PROTOCOL.md "Results never depend on the thread count"). Training is never
  time-limited.
* `--node` and `--ranges` are pure functions of spec, state and request.
* `--ev` and `--gain` with `method:"exact"` are pure functions of their inputs; sampled methods are pure functions of
  their inputs and `seed` when they end `status:"completed"`.
* 5.36 and 5.35 (`2e68f567199245a4`) print the same bytes for the same input for every training 5.35 completes
  (states, node outputs, EV bits, gain bits) and for every query on the same state; the only difference is a training
  5.35 stopped at its memory limit, which 5.36 may continue further with the same budget (its state is then that of an
  unstopped run of the deals 5.36 reached, `iterations` in the training line).
* Heads-up verbs (3.6), fixed core and `det=1` (the default): with `checkEvery=K` every run at any thread count
  writes the same solution bytes and prints the same check iterations and check figures (`it`, `ex`, `chips`); with
  the host schedule (`checkEvery=0`, the default) a run that ends at `maxIter` writes the same solution bytes (the
  iterations are the same; the checks do not change the strategy), but the iterations at which the checks fall depend
  on the measured cost of an iteration and of a check, so the printed checks differ, and two runs to a target can
  stop at different iteration counts (then the bytes differ too); the iteration count and the solution SHA-256 are in
  the output line. The timing fields (`seconds...`, and each check's `atSeconds`, `checkSeconds`, `iterSeconds`) and
  `processPeakRssMiB` differ on every run. `--hu-node`, `--hu-check64` are pure functions of the solution, the
  request and the core. `avx2` gives other bytes than `gen`/`sse` (FMA), the same on every run. On Linux `gen` and
  `sse` are the same source compiled with the same flags (`build.sh`), identical by construction; on Windows `sse` and
  `avx2` are the host's two objects. `det=0` (the
  desktop host's arithmetic) is not repeatable at 2 or more threads on a tree with chance nodes. Linux and Windows
  give the same solution bytes for the same core; with `precision=full` the Windows `avx2` core may print a few EV
  numbers one float32 step apart from Linux (RELEASE-5.36.md).
* Line ends: Linux programs print LF; Windows programs print through the C runtime in text mode, which may turn LF into
  CRLF. Compare outputs after CRLF -> LF; the state files are binary and identical.

## 6. Version rules (semantic versioning)

* `apiVersion` is `MAJOR.MINOR.PATCH`. A caller accepts any `1.x.y`.
* PATCH: corrections that change no output byte of a valid request (messages on stderr may change).
* MINOR: additions only: a new verb, a new optional request field, a new field appended to an output object, a new
  feature flag. Existing bytes for existing requests stay the same; callers ignore unknown fields.
* MAJOR: anything else (a removed verb or field, a changed output byte, a changed exit code, a changed state format).
* `resultCompatibleWith` may list only builds proved byte-identical by the compatibility suite; a build that changes
  any result lists none of the earlier builds.
* A program without `--capabilities` is "API none" and is used only through a built-in profile of its known build.
