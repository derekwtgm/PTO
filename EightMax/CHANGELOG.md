# EightMax 5.37

Release notes: RELEASE-5.37.md (packages S1, S2, S3, T and the release state). Build `7f6da16c6019e6a4`
(BUILD-IDENTITY-5.37.md: program SHA-256s, toolchain, resultCompatibleWith evidence). Solver API `1.2.0`
(API-COMPATIBILITY-5.37.md). Superseded development builds: `e8192df0b53af998` (S3), `94e4ca4f56a7eba9` (S2),
`bb17b5fe2b7fc0b3` (S1), the first T build `247e956fd84faaab` (RELEASE-5.37.md).

- **Package S1:** Windows test fixes for 17 of the 18 regression failures of 5.36; host setting
  `EIGHTMAX_HU_CORE=gen|avx2|auto`; Windows `mwcli.exe` gains the `gen` core.
- **Package S2 (API 1.1.0):** `--ev` `samples`/`minSamples` up to 64,000,000; `policy: "averageThenCurrent"` (opt-in);
  capabilities `features.evPolicies`, `features.evMaxSamples`.
- **Package S3 (API 1.2.0):** heads-up `layout=compact` (opt-in), the 5.37 memory model (`predictedPeakRssMiB`),
  `sums8=1` (failed its validation; disabled), EM8SOL4 checkpoints `checkpoint=`/`checkpointEvery=`/`resume=`.
- **Package T:** `resultCompatibleWith` `["7f8469d8a33cab7f", "2e68f567199245a4"]`; thread, checkpoint and GPU tools
  (`validation/5.37/T/`), the PC launcher "Run 5.37 thread and GPU checks on this PC.bat" (PC-TESTS-5.37.md).
- **Release preparation (package R-S):** `validation/5.37/release537.py` takes the programs from the build folder and
  refuses other bytes, writes the build identities into the identity record, writes nothing into the tree, and has
  `--self-check` and `--help`; the CI records are in this folder (seven: WINDOWS-CI-5.37-ROUND-3.md and -4.md,
  T-CI-5.37-ROUND-1.md to -3.md, HU-CELLS-5.37-ROUND-1.md and -2.md); BUILD-IDENTITY-5.37.md/.json and
  API-COMPATIBILITY-5.37.md are new.
- **Full regression on Linux with the release build** (validation/5.37/final-regression/): 1047 tests, 1008 PASS,
  0 FAIL, 39 SKIPPED; host suite v520_js 29 PASS, 0 FAIL, 3 SKIPPED. The release archive is made from this record (as
  5.36 was); it does not cover the Windows c1d520 FAIL, so 5.37 is not fully accepted.
- **CI results** (WINDOWS-CI-5.37-ROUND-4.md, T-CI-5.37-ROUND-2.md, T-CI-5.37-ROUND-3.md, HU-CELLS-5.37-ROUND-1.md and
  -2.md): Windows regression 933 passed, 1 failed, 113 skipped, 0 timed out; the failure c1d520 (automatic AVX2 core)
  is OPEN; compatibility suite 70/70 on Linux (shipped `mwcli`) and Windows (MSYS2 runner build, not the shipped
  `mwcli.exe`, which has round 4 compat exit 0); `--ev` identity PASS (Linux); threads and checkpoints PASS (Windows:
  MSYS2 runner build, pc-537.ps1 included); Windows heads-up identity NOT RUN; GPU BLOCKED (no GPU); heads-up identity FAIL with the
  runner's gcc 15.2 build, identical with gcc 13.3 (probe run 49843117542): the identity holds for the pinned
  toolchain only; T round 3 (run 49849110349) with the pinned gcc-13: PASS 21, BLOCKED 9 (GPU), FAIL 0, heads-up
  identity with 5.36 PASS (40 cases, 120 comparisons, Linux), `--ev` identity PASS, compat 70/70 Linux and Windows
  (Windows: MSYS2 runner build), checkpoints and threads PASS; heads-up identity of the shipped `mwcli.exe` NOT RUN.
  Heads-up cells B0 refused (16): 2 measured (compact layout saves 245.9 MiB; one cell solved only by the 5.37 compact
  layout, peak 8086.1 MiB), 14 NOT RUN above 8192 MiB. Thread defaults unchanged and provisional.

# EightMax 5.36

Release notes: RELEASE-5.36.md. Release archive: `EightMax-Windows-5.36.zip` with `EightMax-5.36-evidence-beside.zip` beside it, made by `validation/5.36/release536.py` (RELEASE-5.36.md, "Release archive"). Contract: SOLVER-API-1.0.md (EightMax Solver API 1.0.0). Build: BUILD-5.36.md. Release build `7f8469d8a33cab7f` (package S4); superseded builds `d8f1e24abf9235f4` (package S3, the release candidate), `4ad76a7d1c929d0c`, `5a3e3ca9760c913f`, `ef359583d4288fdc`, `683c99a5df15e7a1`, `87daa00fc7c7fc34` (BUILD-5.36.md, "Superseded development builds"). Development records: `validation/5.36/`.

- **Reserved tables** (`source/native/es_reserved.hpp`): the six growable tables of the multiway engine reserve address space once and commit pages on demand (Linux `mmap PROT_NONE` + `MAP_NORESERVE`, Windows `VirtualAlloc MEM_RESERVE`/`MEM_COMMIT`), charged to the memory budget for at most the bytes the 5.35 vector would hold after the same calls, so every training 5.35 completes also completes with the same state; the 5.35 vector growth is the fallback (`EIGHTMAX_RESERVED_TABLES=0`). First-integration default tree, 2048 MiB, 2 threads: 5.36 completes 1,000,000 deals (5.35 stopped at 731,132) with the state of 5.35 at 4096 MiB, and reaches 1,178,385 deals before the unchanged logical hash rule stops it.
- **New verbs:** `mwcli --capabilities` (the API 1.0 document), `mwcli --ranges` (every seat's reach at one node from one state load, equal to `--node` reach bit for bit), `mwcli --hardware` (advice, never applied: the measured hardware rule v2, threadsDeal min(2, processors), see package S3).
- **Byte compatibility:** every state, node output, EV and gain of the compatibility suite (`source/tests/compat/`, 10 specs, 43 requests) is the 5.35 Linux build's, byte for byte, on 5.36 Linux and (after CRLF -> LF for text output) on 5.36 Windows under Wine; `resultCompatibleWith` lists `2e68f567199245a4`.
- **Tests:** `tests/v536.test.js` (12 tests, including a small-budget sweep down to the smallest budget at which the 5.35 vectors complete, and the compatibility suite); 20 older tests accept version 5.36; `v523` checks memory-limited stops against unstopped runs (TEST-EXPECTATION-CHANGES-5.36.md).
- **Heads-up DCFR verbs (package S2, build `4ad76a7d1c929d0c` after the review fix pass; first delivered as `5a3e3ca9760c913f`):** `mwcli --hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64` run the desktop host's heads-up postflop solver (`solver.c`) with the host's core choice (Linux `gen`/`sse`/`avx2`, Windows `avx2`/`sse`, `core=`), the host's solve loop and check schedule (moved unchanged to `native/hu_run536.h`, which `server.c` now calls; proved unchanged by `tools/hu_host_check536.sh`, 9 of 9 identical), `memMiB=` refusal before allocation (exit 1), fixed-order sums `det=1` (default: multi-thread solves repeatable bit for bit; the host keeps its arithmetic), `precision=full` node output (`%.9g`; the host's `/api/node` bytes unchanged). `--capabilities` gains `huSolver`. Tests: `tests/v536_hu.test.js`. Measured flop/turn/river costs: RELEASE-5.36.md.
- **S2 review fix pass (findings S2-R1 to S2-R7):** `memMiB` of `--hu-node`/`--hu-check64` checks what loading allocates (`SolverVT.load_mem_mb`; the uniform flop solution now loads at 2048 MiB: estimate 1308.4 MiB, peak 1311.9 MiB); `threads=` is clamped to the logical processors and `threadsRequested` is printed; the determinism wording (host schedule at `maxIter`: same solution, other checks; flop measured at 1 and 2 threads; Linux `gen` = `sse` by construction); tests for a raked and an ICM-table cfg, the pool's thread count, the host schedule at `maxIter`, the load estimate and the clamp; test folders removed on failure.
- **Package S3 (release-candidate build `d8f1e24abf9235f4`, superseded by `7f8469d8a33cab7f`):** `--hardware` prints the measured hardware rule v2 of the Workbench's package M (review finding S-R4): threadsShared 1, threadsDeal = min(2, logical processors) (2 threads is the only measured useful count: 1.641x on the i7-13700F PC, 1.523x on the Linux development machine), batchDeals 8, memoryMiB min(available x 0.5, 16384); `basis` states the rule, its measured points and that it is provisional until the PC thread sweep; keys unchanged. The compatibility tools carry no development-machine paths. Proof that nothing else changed (`validation/5.36/S3/`, RELEASE-5.36.md "Package S3"): compatibility suite 70 of 70 on Linux and under Wine (functional evidence only) with the states, node outputs, EV and gain bits of `4ad76a7d1c929d0c`; heads-up solution files, `--hu-node` (root, [1], [0,0] in every solve) and `--hu-check64` bytes and two trainings' states, nodes and EV bits identical to `4ad76a7d1c929d0c` (only these outputs were compared; SOLVER-API-1.0.md 3.4); host check 9 of 9; self-tests 247 of 247; `v536_hu` 6 of 6, `v536` 12 of 12; full regression suite with the host tests 1033 tests, PASS 995, FAIL 0, SKIPPED 38, every class as for `4ad76a7d1c929d0c`; three builds byte-identical. The S2/S development records are in the release tree as `validation/5.36/`.
- **Package S4 (release build `7f8469d8a33cab7f`):** `tests/v510.test.js`, the processing-modes test with rbes and the CUDA test double, checks each trainer's measured Hybrid / GPU-Preferred decision against the scheduler's rule for its own measured values instead of requiring two separate processes to measure the same (the intermittent FAIL of the S3 fix pass; diagnosis, rates with 5.35 and 5.36, mutant check: `validation/5.36/S4/v510/`, TEST-EXPECTATION-CHANGES-5.36.md); no program source changed, and every program differs from its `d8f1e24abf9235f4` counterpart only in the embedded build id (with the GNU build-id note and the PE checksum that follow from it). Proof against `d8f1e24abf9235f4` (`validation/5.36/S4/`, RELEASE-5.36.md "Package S4"): three builds byte-identical; `--hardware` identical; compatibility suite 70 of 70 on Linux and under Wine (functional evidence only) with 0 state or result differences; heads-up solutions, 42 `--hu-node` and 7 `--hu-check64` outputs identical; MCCFR states, nodes and EV bits identical; self-tests 247 of 247; host check 9 of 9; `v536_hu` 6 of 6, `v536` 12 of 12; full regression suite with the host tests 1033 tests, PASS 995, FAIL 0, SKIPPED 38 (the v510 test PASS; every other class and skip reason as in S3); the v510 test alone 30 of 30. The tree root holds the 5.36 programs (`verify_build.js` on the root passes; the 5.35 programs stay in the 5.35 archive and the repository history) and `SHA256SUMS.txt` lists them. Not done: the release ZIP (BUILD-5.36.md, "The tree root").
- **Not changed:** every spec, state and result format, the interface page, eqtime, gpustress, every chart library and kit. The hosts' heads-up solve gives the 5.35 results (its schedule code moved to a shared header).

# EightMax 5.32

Release notes: RELEASE-5.32.md. What to run on your PC: WINDOWS-TESTS-5.32.md, "Run 5.11 to 5.32 validation.bat", then "Run 5.32 Stage A on this PC.bat" and, after it, "Run 5.32 three-way test on this PC.bat". Reports: FINAL-REPORT-5.32.md, CONVERGENCE-5.32.md, VALIDATION-5.32.md, BUILD-5.32.md.

- **flopset-5.32-v1** (`source/tools/pf532.js`, `source/tools/kit532/flopset.json`): the k-medoids of 5.30 inside texture by high-card-group strata (A, K, QJ, T9), each stratum at its exact weight share; two disjoint sets of 64 flops, none of the 164 reference flops. Item 10 at 64: E 0.656 and 0.620 (5.31: 1.114 and 1.080); S10 not met. Generality mean E 0.694 and 0.614 (5.31: 1.239 and 1.320). Item 11: PASS.
- **Decision D532:** flopset-5.32-v1 replaces flopset-5.31-v1 (item 11 passed; benchmark E and generality mean E lower, set by set).
- **Stage A kit** (`Run 5.32 Stage A on this PC.bat`, `source/tools/kit532a`, `source/tools/pf532a.js`, `source/tools/pc532a.js`): 7 heads-up pots × 292 flop solves on flopset-5.32-v1 and the 164 reference flops; F1 per pot; stop if fewer than three pass. Resumable, at most 6 solves at a time, results zip whenever it stops. Estimate about 8.5 hours on the user's PC (not measured there).
- **pf-5.32-3r-v1** (`source/tools/pf532t.js`): the 5.18 three-way estimate with one value per role (SB cold-caller; BB behind an in-position caller), per depth (shape b by leave one pot out), fitted on the user's 5.29 results; at 0 it is the 5.18 estimate (P532). Not in the trainer: no chart uses it.
- **Three-way test kit** (`Run 5.32 three-way test on this PC.bat`, `source/tools/kit532t`, `source/tools/pc532t.js`): 8 new pots, 32 new flops, rule H532. Estimate about 16 hours.
- **Lock** (`source/tools/pclock532.ps1`): the two 5.32 PC launchers refuse to run at the same time.
- **Windows validation:** `validate_windows532.ps1` (every section of 5.31 plus "5.32") and "Run 5.11 to 5.32 validation.bat" (`launchers/make_script532.py`). The 5.23 and 5.25 kits accept a 5.32 build.
- **Not changed:** the engine, the host, mwcli, eqtime, the page, every training rule and format, every chart library and chart model, flopset-5.30-v1, flopset-5.31-v1, `tools/pf530.js`, `tools/pf531.js` and the 5.29 three-way kit (B0).

# EightMax 5.31

Release notes: RELEASE-5.31.md. What to run on your PC: WINDOWS-TESTS-5.31.md, then "Run 5.11 to 5.31 validation.bat" (the 5.29 three-way kit, running on your PC, is shipped byte for byte). Reports: FINAL-REPORT-5.31.md, CONVERGENCE-5.31.md, VALIDATION-5.31.md, BUILD-5.31.md, WINDOWS-CI-5.30.md.

- **flopset-5.31-v1** (`source/tools/pf531.js`, `source/tools/kit531/flopset.json`): the k-medoids of flopset-5.30-v1 run inside four texture strata (paired, monotone, two-tone, rainbow), each stratum keeping its exact share of the 22,100 raw flops; two disjoint sets of 64 flops (11, 3, 30 and 20 by stratum), none of the 164 reference flops. Item 10 again on the stored exact equities of 5.30 (spot-checked bit for bit): P10 PASS; S10 NOT MET at any size, K* = 64; E 1.114 and 1.080 at 64 (5.30: 1.263 and 1.350); correlation of the two sets' errors 0.83 (5.30: 0.92).
- **Item 11 again on it:** P11 PASS, V11 PASS (MSE 9.70 and 9.92 against 28.45 points² for the estimate), A11 PASS (4.00 against 32.38 and 27.57): PASS.
- **Decision D531:** flopset-5.31-v1 replaces flopset-5.30-v1 for later work (item 4 passed; exact E lower set by set). The proposal's solve counts and runtime are unchanged (K* = 64; mean solve 90.7 s). Stage A is not started. Values only: no chart model, library or correction table.
- **Windows validation:** `validate_windows531.ps1` (every section of 5.30 plus "5.31") and "Run 5.11 to 5.31 validation.bat" (`launchers/make_script531.py`). The 5.23 and 5.25 kits accept a 5.31 build.
- **Not changed:** the engine, the host, mwcli, eqtime, the page, every training rule and format, every chart library and chart model of 5.18 to 5.29, flopset-5.30-v1 and `tools/pf530.js`, the 5.29 three-way kit (B0).

# EightMax 5.30

Release notes: RELEASE-5.30.md. What to run on your PC: WINDOWS-TESTS-5.30.md, then "Run 5.11 to 5.30 validation.bat" (the 5.29 three-way kit is still open). Reports: FINAL-REPORT-5.30.md, CONVERGENCE-5.30.md, EXTENSION-PROPOSAL-5.30.md, VALIDATION-5.30.md, BUILD-5.30.md, PC-RESULTS-CHECK-5.30.md.

- **flopset-5.30-v1** (`source/tools/pf530.js`, `source/tools/kit530/flopset.json`): two disjoint sets of 64 flops with whole weights adding up to 22,100, from a weighted k-medoids over all 1,755 flop classes on their exact equity against a random hand; none of the 164 reference flops of 5.26. Checked on exact range-against-range equity by class (every turn, river and opponent combo): P10 PASS (the all-flop average is the preflop tables, 1.97e-6); S10 NOT MET at any size of 16 to 64 flops (best E 0.72 points at 32; 1.26 and 1.35 at 64), so K* = 64 by the rule.
- **set-5.30-v1** (`source/tools/pf530.js`): the values of a heads-up pot from flop solves on a weighted set (flopJob of 5.19 unchanged, num and den summed with the flop weights). Benchmark six-max 25 bb BTN open, BB call: P11 PASS, V11 PASS (MSE 13.7 and 12.6 against 28.5 points² for the estimate, against 164 random reference flops), A11 PASS (3.3 against 35.1 and 38.0): item 11 PASS. Values only: no chart model, library or correction table.
- **Item 12:** `EXTENSION-PROPOSAL-5.30.md`, a proposal only (pots, set, budget, chart model identifier, rules before a chart is shown first).
- **Windows validation:** `validate_windows530.ps1` (every section of 5.29 plus "5.30") and "Run 5.11 to 5.30 validation.bat" (`launchers/make_script530.py`). The 5.23 and 5.25 kits accept a 5.30 build.
- **Not changed:** the engine, the host, mwcli, eqtime, the page, every training rule and format, every chart library and chart model of 5.18 to 5.29, the 5.29 three-way kit (B0).

# EightMax 5.29

Release notes: RELEASE-5.29.md. What to run on your PC: WINDOWS-TESTS-5.29.md, "Run 5.11 to 5.29 validation.bat", then "Run 5.29 three-way check on this PC.bat". Reports: FINAL-REPORT-5.29.md, CONVERGENCE-5.29.md, VALIDATION-5.29.md, BUILD-5.29.md, PC-RESULTS-CHECK-5.29.md.

- **three-5.29-v1** (`source/tools/pf529.js`): the range-mean bias of the first seat to act in eight three-way pots of the shipped 5.18 charts (six and eight seats, 25 and 40 bb, SB caller and caller in position; four fit pots, four held-out), 32 flops each from the 64 drawn by the plan; rules C7, F8, H8 and S9 of plan-5.29.json. Amendment 1 (after the one-flop pipeline check, before any solve of the 32 flops): 100M sampled deals per flop with a half at 50M (16M and 8M before) and per-deal action streams, so a solve trains on its threads with a thread-count-independent result.
- **pf-5.29-3w-v1** (`web/lib_deep.js`): the 5.18 chart model with one correction in three-way pots (`cfg.first3`, the logit of every pairwise share of the first seat to act lowered by lambda); refuses ICM; `first3` needs the model. At first3 = 0 it is the 5.18 model (P29: estShare3 identical, the shipped 25 and 40 bb charts rebuilt byte for byte). No library of it is shipped: 5.18 stays first until the PC results return.
- **PC kit** (`Run 5.29 three-way check on this PC.bat`, `source/tools/kit529`, `source/tools/pc529.js`): 256 flop solves (about 10 to 20 hours), at most six at a time with floor(N/J) threads each inside the thread limit, resumable, a runtime estimate before and after every flop; Node.js pinned by SHA-256; sends back `EightMax-5.29-pc-results.zip`.
- **Windows validation:** `validate_windows529.ps1` (every section of 5.28 plus "5.29") and "Run 5.11 to 5.29 validation.bat" (`launchers/make_script529.py`). The 5.23 and 5.25 kits accept a 5.29 build.
- **Not changed:** the engine, the host, mwcli, eqtime, every training rule and format, every chart library of 5.18 to 5.28 (B0).

# EightMax 5.28

Release notes: RELEASE-5.28.md. What to run on your PC: WINDOWS-TESTS-5.28.md, then "Run 5.11 to 5.28 validation.bat". Reports: FINAL-REPORT-5.28.md, CONVERGENCE-5.28.md, VALIDATION-5.28.md, BUILD-5.28.md, PC-RESULTS-CHECK-5.28.md.

- **trainer-rule-5.28-v1** (`web/lib_wide.js`, `web/lib_river.js`, `web/lib_river_ui.js`): Automatic chooses rbes for a raked heads-up flop study with Exact cards, native engine, external sampling, at least 10 hands a seat and at most 2,048 MiB; the reason is shown in the form and in results, and the rule identifier is recorded on cash studies. An explicit rbes is accepted with a rake (marked not validated outside that scope); a straddle still refuses it. Saved studies keep their trainer.
- **cash-5.28-pt-v1** (`web/lib_deep.js`) and **library 5.28** (`web/lib_deeplib528.js`, `tools/gen_deep528.js`): the postflop rake growth per pot type (limped 2.4, single-raised 2.4, 3-bet 1.856, 4-bet and more 2.4); refuses a straddle. Shown first by rule R3_first (held-out 3-bet pot H3: 1.855 [1.817, 1.897]). With every factor 2.4 it trains to the bytes of cash-5.20-v1. The page has a Library choice (5.28 / 5.20).
- **Thread limit** (`tools/threadlimit-lib.ps1`, `tools/threadlimit.ps1`, the kits of 5.23 to 5.27, `tools/pc527.js`, `tools/pf526.js`, every long launcher): -Threads N, EIGHTMAX_THREADS, threads.txt, default half of the logical processors; applied as a processor affinity inherited by every program started.
- **Removed:** `.github/workflows/windows.yml` of release 2.9 at the repository root (Linux test host built on the Windows runner; MinGW lost -ldl).
- **Windows validation:** `validate_windows528.ps1` (every section of 5.27 plus "5.28") and "Run 5.11 to 5.28 validation.bat" (`launchers/make_script528.py`), which runs inside the thread limit.
- **Not changed:** the engine, the host, mwcli, eqtime, every training rule other than the automatic choice for raked flop studies, every format, the 5.18, 5.19 and 5.20 chart libraries, the straddled charts (B0).

# EightMax 5.27

Release notes: RELEASE-5.27.md. What to run on your PC: WINDOWS-TESTS-5.27.md, "Run 5.11 to 5.27 validation.bat", then "Run 5.27 cash checks on this PC.bat". Reports: FINAL-REPORT-5.27.md, CONVERGENCE-5.27.md, VALIDATION-5.27.md, BUILD-5.27.md.

- **Item 16, pot check** (`native/cash520.hpp`, `native/cash520_check.hpp`, `web/lib_wide.js`): a postflop cash spec of base protocol 1 or 3 with unequal earlier contributions carries them (`potInputs`, outside the studyId); the loader rebuilds every terminal's pots from them and refuses a mismatch. Such a spec written before 5.27 is refused with a reason. Training bytes unchanged (B0 (j)).
- **`cash-5.27-sl-v1`** (`web/lib_deep.js`, measurement only): a straddled chart where the blinds may limp. `cash-5.20-v1` and the chart libraries keep their bytes.
- **Measurements** (`source/tools/pf527.js`, `source/tools/hu527.js`): item 11 growth factor per pot (R11), item 12 cash fit (P0; R12_1 on the PC), item 13 straddled charts (R13a, R13b), item 14 raked flop convergence (G14, R14_1 to R14_3), item 15 raked full-precision agreement (A1r, A2 to A4).
- **PC kit** (`Run 5.27 cash checks on this PC.bat`, `source/tools/kit527`, `source/tools/pc527.js`): item 12 (164 flops), item 14 rbes to 440M deals, the limped pot of item 11; resumable, at most six flop solves at a time; Node.js pinned by SHA-256.
- **Windows validation:** `validate_windows527.ps1` (every section of 5.26 plus "5.27") and "Run 5.11 to 5.27 validation.bat" (`launchers/make_script527.py`). The 5.23 and 5.25 kits accept a 5.27 build.
- **Not changed:** the engine apart from the load check, the host, eqtime, every training rule and format, the 5.18, 5.19 and 5.20 chart libraries (B0).

# EightMax 5.26

Release notes: RELEASE-5.26.md. What to run on your PC: WINDOWS-TESTS-5.26.md, "Run 5.11 to 5.26 validation.bat", then "Run 5.26 preflop fit on this PC.bat". Reports: FINAL-REPORT-5.26.md, CONVERGENCE-5.26.md, VALIDATION-5.26.md, BUILD-5.26.md.

- **fit-5.26-v1** (`source/tools/pf526.js`): 12 parameters of the estimate fitted per heads-up pot to its flop solves, entering the unchanged chart model pf-5.19-v1 through its "solved" table. At the 5.18 parameters it is the 5.18 estimate (rule P0).
- **Benchmark (six-max 25 bb, BTN open, BB call): FAIL** by rule R8_1 on 64 held-out flops; the range change is not larger than fit-to-fit (R8_2). The extension (item 9) does not run; the 5.18 charts stay first, their library files byte for byte.
- **`estShare3`** (`web/lib_deep.js`, read-only): the estimate's three-way main-pot share, equal to what training uses.
- **PC kit for item 10** (`Run 5.26 preflop fit on this PC.bat`, `source/tools/kit526`, `source/tools/pc526.js`): a three-way pot on 24 flops, resumable, at most six solves at a time; Node.js pinned by SHA-256.
- **Windows validation:** `validate_windows526.ps1` (every section of 5.25 plus "5.26") and "Run 5.11 to 5.26 validation.bat" (`launchers/make_script526.py`). The 5.23 and 5.25 kits accept a 5.26 build.
- **Not changed:** the engine, the host, mwcli, eqtime, every training rule and format, the 5.18, 5.19 and 5.20 chart libraries (B0).

# EightMax 5.24

Release notes: RELEASE-5.24.md. What to run on your PC: WINDOWS-TESTS-5.24.md, "Allow EightMax programs in Defender.bat" if Defender removed or blocks a program, then "Run 5.11 to 5.24 validation.bat". Reports: FINAL-REPORT-5.24.md, VALIDATION-5.24.md, BUILD-5.24.md.

- **The automatic choice of rbes reaches 2,048 MiB** (`web/lib_wide.js`, `EM.RBES_AUTO_MAX_BUDGET_MIB` 1,536 to 2,048): decided by 5.23 measurement B on the user's PC (plan-5.23.json, the cap rule). The spec of a study does not contain the budget, so the engine receives the 5.23 rbes spec byte for byte. Saved studies keep the trainer they stored.
- **rbes stays automatic:** 5.23 measurement A (rule W1024) did not withdraw it.
- **`source/tools/allow_defender524.ps1`** and "Allow EightMax programs in Defender.bat": one Defender exclusion per program of the release folder, restore from quarantine, and the SHA-256 against SHA256SUMS.txt (a file that does not match loses its exclusion). `-CheckOnly` changes nothing.
- **Windows validation:** `validate_windows524.ps1` (every section of 5.23 plus "5.24") and "Run 5.11 to 5.24 validation.bat" (`launchers/make_script524.py`). The 5.23 measurement kit accepts a 5.24 build.
- **Not changed:** the engine (mw.cpp and everything it includes), eqtime, the host, every training rule other than the cap, every format (B0: every source file outside the listed changes is the 5.23 file byte for byte).

# EightMax 5.23

Release notes: RELEASE-5.23.md. What to run on your PC: WINDOWS-TESTS-5.23.md, "Run 5.11 to 5.23 validation.bat", then "Run 5.23 rbes 1024 s comparison.bat" and "Run 5.23 memory measurement.bat". Reports: FINAL-REPORT-5.23.md, VALIDATION-5.23.md, BUILD-5.23.md.

- **`mwcli --memory523`** (`native/mwcli_memory523.hpp`): the engine on the path of the desktop application. It creates the engine with its table budget, trains in segments without exporting, stops at the table limit, the update bound or the time limit, then exports the state once (`save=` writes it). It reports the operating system's peak of the process after training and after the export. Its state is the final checkpoint of `--monitor` byte for byte (G1).
- **The two measurements of plan-5.23.json ship with the release** (`source/tools/kit523`, three launchers): rbes against the default trainer at 1,024 s on rg-turn4 and rg-river3 (rule W1024), and the peak memory of both trainers at 1,024, 1,536 and 2,048 MiB on the eight-player Turn and River examples (M1a, M1b, the cap rule; amendments 1 to 3). The scripts check that each program names the build of BUILD-INFO.json.
- **Correction:** the 5.23 kit (never run on the user's PC) reported 4.4 to 9.5 GB peaks as the engine's. They were `mwcli --monitor`'s, which parses every checkpoint into an analysis copy and keeps the previous one. The finding is withdrawn; `--monitor` is unchanged and documented.
- **Windows validation:** `validate_windows523.ps1` (every section of 5.22 plus "5.23") and "Run 5.11 to 5.23 validation.bat" (`launchers/make_script523.py`).
- **Not changed:** the engine (mw.cpp and everything it includes), the interface, eqtime, the host, every training rule and format (B0: every source file outside the listed changes is the 5.22 file byte for byte).

# EightMax 5.22

Release notes: RELEASE-5.22.md. What to run on your PC: WINDOWS-TESTS-5.22.md, "Run 5.11 to 5.22 validation.bat", then "Run 5.22 rbes long comparison.bat". Reports: FINAL-REPORT-5.22.md, CONVERGENCE-5.22.md, VALIDATION-5.22.md, BUILD-5.22.md.

- **rbes is the automatic trainer for new Multiway studies** where a seat holds at least 10 hands and the 5.13 equal-time result applies (native engine, sampled deals with external sampling, Exact cards, turn or river start, chip EV or ICM, rbes-compatible options, budget at most 1,536 MiB); the default trainer otherwise. The Trainer setting (Automatic, Default trainer, rbes) overrides it. The form, the progress line, every result, the saved configuration and the Quality dashboard name the trainer and why. Legacy studies, fixtures and files keep the default trainer and their bytes. (`web/lib_wide.js` EM.chooseTrainer, `web/lib_river.js`, `web/lib_river_ui.js`, `web/worker.js`, `web/lib_dashboard.js`.)
- **rbes studies and the desktop host:** the page accepts the host's derived identifier of an rbes study and hands states over under it; a state continues only under its own trainer.
- **Long-run equal-time kit:** `eqtime rbes-long` (64 s and 256 s, six WIDE games, seeds 5131-5150, resumable, `--only64`, `--quick`; self-check L1 against the 5.13 Linux values) and three launchers. Rule and withdrawal rule written before any run.
- **Six-max position names:** one table (`EM.positionNames`, mirrored in `native/analytics.hpp`); six seats read UTG, HJ, CO, BTN, SB, BB; other table sizes unchanged; stored names keep their bytes and a six-seat MP is shown as UTG.
- **Windows validation:** `validate_windows522.ps1` (every section of 5.21 plus "5.22") and the one launcher "Run 5.11 to 5.22 validation.bat" (`launchers/make_script522.py`).
- **Not changed:** every training rule, the default trainer, rbes itself, grouping, evaluators, checkpoint and solution formats, the cash model and its library.

# EightMax 5.21

Release notes: RELEASE-5.21.md. What to run on your PC (once, covering 5.11 to 5.21): WINDOWS-TESTS-5.21.md, "Run 5.11 to 5.21 validation.bat". Reports: FINAL-REPORT-5.21.md, CONVERGENCE-5.21.md, VALIDATION-5.21.md, BUILD-5.21.md.

- **Four fixes, no new feature; without the fixes' options every program writes the bytes of 5.20** (VALIDATION-5.21.md, section 2). No new format or rule identifier; every file of 5.20 loads as before.
- **Fix 1:** a bounty, future-hands (tour-5.15-v1) or satellite-field (satfield-5.13-v1) study trained from the Multiway tab with the desktop host no longer stops with "Native state belongs to a different study" (the page accepts the host's derived identifier, `EM.hostStudyId`, and writes host-bound states with it, `exportForHost`). Page only; the page's own saves keep their bytes.
- **Fix 2:** the bubble4 bounty pairs that failed 5.15's rule converge, slowly; three of the four converge at the plain game's rate from further away, so the rule's ratio could never be met; one seed of progressive knockout jumped near the end of training with the 5.10 streams, not with philox64 (cause not established). No trainer changed.
- **Fix 3:** the Multiway form warns when Compact is chosen; the Fast preset uses Detailed (it was Compact). Fixtures and saved studies unchanged. Detailed costs 4.6 to 27 times the memory and trains at 0.14 to 0.59 times the speed.
- **Fix 4:** the heads-up cores disagree because regret matching is discontinuous at exact ties, which rounding noise breaks differently in each core after a chance node; they agree by the new rule (A1-A3); `/api/check64`, the native solver's full-precision check; the JavaScript core's figure is the one to trust.
- **Small:** the stale header comment of `validate_windows520.ps1`; the 5.3 test with a 0.15-second limit no longer depends on the speed of the machine.
- **One launcher** for everything 5.11 to 5.21 changed: `Run 5.11 to 5.21 validation.bat`; it packs its reports into `EightMax-5.21-results.zip`.

# EightMax 5.20

Release notes: RELEASE-5.20.md. What to run on your PC: WINDOWS-TESTS-5.20.md. Reports: FINAL-REPORT-5.20.md, CONVERGENCE-5.20.md, MATHEMATICAL-VALIDATION-5.20.md, VALIDATION-5.20.md, BUILD-5.20.md. Phase 10 of the plan in ROADMAP.md: cash games.

- **Without the new options every program writes the bytes of 5.19 in every integrated check** (B0; final chain B0(a) identity against 5.19 (225 configurations) exit 0; B0(a) identity against 5.19 (every fixture, default and rbes, both stream kinds, one deal and frozen batches) exit 0 (224 of 224 identical); B0(c) chart model without a model and with pf-5.19-v1 against 5.19 exit 0 (54 of 54 comparisons identical (98 s)); B0(d) heads-up solver without rake, JavaScript, wasm-simd, wasm-scalar and native: all 12 spots identical to the 5.19 recording for each (exit 0); B0(d) test_gpu.c emulator, turn spots (turn, turn_icm, turn_c16): 5.19 twice and 5.20 identical (f68b52c57aa28999) exit 0; its flop spots not run; B0(e) fixture generator --check exit 0 (26 identical); B0(f), B0(i) JavaScript engine against 5.19 exit 0 (119 of 119 spots identical (200 JavaScript iterations each)); B0(g), B0(i) training continued across versions exit 0 (counts {"configurations": 25, "compared": 24, "identical": 24, "stopped": 1, "notApplicable": 0, "protocols13": 4, "protocols13Identical": 4} ok True); B0(h) gameHash of every fixture spec against 5.19 exit 0 (82 of 82 specs of 26 fixtures identical), identity57 225 of 225 configurations of tools/identity57.py identical to 5.19; every fixture (default and rbes, both stream kinds, one deal and frozen batches): 224 of 224 identical); the GPU emulator's flop spots were not run. Plain states, checkpoints and solutions keep their formats.
- **The rake, rule `cash-5.20-v1`**: a rate up to 25% and an optional cap; every pot layer raked except the uncalled excess; no flop no drop (a preflop fold-out is not raked, a preflop all-in is); every winner pays in proportion; one cap per hand; exactly rate × T. In the multiway trainer, the exact evaluators, the JavaScript engine and the heads-up postflop solver (JavaScript, both WebAssembly cores, native; the GPU path refuses rake and solves on the processor). Refused with tournament payoffs, ICM requests and shove mode.
- **The straddle**: 2 bb by seat 0 (UTG; three-handed the button), preflop studies of three or more seats.
- **Formats**: specs of protocol 5 (`baseProtocol` 1, 3 or 4, and a `cash` object); state magics `EMMC4`, `EMMC1`, `EMMC3`, `EMMCG`; headers with `payoffModel` `cash-5.20-v1` and `payoffKey`; JavaScript checkpoints of engine `multiway-cash-5.20-v1`; raked heads-up solutions `EM8SOL3`. Programs 5.10 to 5.19 refuse every one (430 of 430 runs).
- **Reports in a raked game**: NashConv and per-seat gains; `"exploitability": null` with "raked game: not constant-sum"; the heads-up solver shows the average gain from deviating. `mwcli --translate` carries a strategy between studies that differ only in rake.
- **Cash charts, chart model option `cash-5.20-v1`** (`web/lib_deep.js`): the 5.18 tree rules, no ante, cash sizes (open 2.5, SB 3, iso 4, 3-bet 3x / 4x, 4-bet 2.3x, 5-bet 2.2x and all-in), stacks 5 to 250 bb, an optional straddle, rake at flop pots with a growth factor (2.4, measured on one pot at 100 and 200 bb). Library `web/lib_deeplib520.js`: 6 and 8 seats, 100 to 250 bb, rake 5% capped at 3 bb.
- **Interface**: Preflop source "Cash 100–250bb" with a custom cash form; Multiway "Cash game" box (rake, cap, straddle; no ante for a new cash spot); Postflop "Rake %" and "Cap (bb)" fields and the "Cash deep" tree preset. Fixed: a custom 15–100bb solve made the Preflop tab throw (5.19).
- **Tools**: `mwcli --selftest520`; `tools/gen_deep520.js`; `tools/pf520.js`; `tools/games520.js`; the independent best response `tools/independent_br48.py` with its own rake.
- **The measurement** (`validation/5.20`): the rake costs no measurable time per deal; on the river game with exact cards, training with the rake beats training without it in the raked game for both rakes (C2a holds), and ignoring the rake costs 0.30 points of the pot (5% capped at 1 bb, small) and 1.0 point (10% uncapped, large). On the grouped flop game with the capped rake C2a fails (reported). C1(d), the heads-up cores against each other, failed as written on 2 of 4 boards. How the charts change with ante, rake, straddle and depth is reported.
- **Not changed, a 5.19 defect found in review**: a tour-5.15 or satellite study trained from the page on the desktop host cannot import the host's state.
- **Not pot-checked**: base-1 cash trees whose earlier contributions are unequal are trusted as written (by the page's JavaScript, untested; a spec written by hand too).

# EightMax 5.19

Release notes: RELEASE-5.19.md. What to run on your PC: WINDOWS-TESTS-5.19.md. Reports: FINAL-REPORT-5.19.md, CONVERGENCE-5.19.md, MATHEMATICAL-VALIDATION-5.19.md, VALIDATION-5.19.md, BUILD-5.19.md.

- **No native source file changed.** No trainer, grouping, evaluator or checkpoint changed; every study trains to the states of 5.18.
- **Preflop chart model, option `pf-5.19-v1`** (`web/lib_deep.js`): up to four players in a pot; a player who has not entered may call or 4-bet a 3-bet; four-way values built from pairs of ranges; solved values for listed heads-up pots (`solved`). Without the option: the model of 5.18, byte for byte.
- **New charts** at 25 and 100 bb, eight seats (`web/lib_deeplib519.js`): "5.19 rules" (the estimate) and "5.19 rules + flop solves" (experimental). A row "Chart" in the Preflop tab chooses; the 5.18 chart is shown first.
- **`tools/pf519.js`**: pot selection, flop solves in rounds, held-out flops, range tables, the library file. `EM.PostflopGame(...).evalRoot` is new.
- **The measurement** (`validation/5.19`): the solved values failed the held-out rule written beforehand (the estimate nearer on 18 of 18 pots with eight flops a pot); the rounds did not converge; the estimate is not replaced. How the ranges change under the new rules is reported.
- **Archive:** 32 screenshots of earlier releases moved to `EightMax-5.19-screenshots-5.9-to-5.18.zip`; five duplicate copies of the 5.12 page removed.

# EightMax 5.18

Release notes: RELEASE-5.18.md. What to run on your PC: WINDOWS-TESTS-5.18.md. Reports: FINAL-REPORT-5.18.md, CONVERGENCE-5.18.md, MATHEMATICAL-VALIDATION-5.18.md, VALIDATION-5.18.md, BUILD-5.18.md. Phase 8 of the plan in ROADMAP.md: bet sizes outside the tree.

- **No trainer, grouping, evaluator or default of a study changed.** Every study trains to the states of 5.17.
- **The rule `map-5.18-v1`** (`native/map518.hpp`, `EM.offTree`): a bet or raise the tree does not have, as a fraction of the pot, onto the tree's sizes. Three variants: `nearest`, `harmonic` (the pseudo-harmonic threshold), `blend` (both neighbours, with the pseudo-harmonic weights). Default: `blend`, chosen by a rule written before measuring.
- **`mwcli --offtree <spec> <request>`**: a line of real actions with real amounts, mapped step by step onto the tree; the tree paths and their weights.
- **`mwcli --translate <spec A> <state A> <spec B> <out> [rule]`**: the strategy of a trained study as a state of the same game with other bet sizes, so the exact evaluators can score it there.
- **The strategy explorer** (desktop program): a field for a size the tree does not have; the tree sizes it is taken as appear as buttons, with weights.
- **Checkpoints:** a translated state is an EMMW4 file with `"translated":"map-5.18-v1"`, `"mapping"`, `"translatedFrom"` and a study identifier of its own. 5.18 evaluates it and refuses to train it; the programs of 5.10 to 5.17 refuse it. Trained states are unchanged.
- **The measurement** (`validation/5.18`): twelve added sizes on three heads-up games, five seeds, three budgets, exact NashConv in the tree with the size. A strategy solved without a size loses to it, under every rule when the size lies outside the tree's sizes; between two sizes `blend` loses far less than the threshold rules. Solving with the size, for the same time, is better. CONVERGENCE-5.18.md.
- **Tools:** `mwcli --selftest518` (8 checks); `tools/games518.js`; `tools/offtree_ui518.js`.
- **Not done:** the cost for three or more seats, preflop and tournament payoffs (no exact measure there; the tools run); the randomised mapping that draws a size once; mapping a small bet to a check; adding sizes to a solved study without solving again.
- **Still open from Phase 4:** `rbes` as automatic trainer (the 5.13 kit on the target PC); pruning and threads on the target processor (the 5.14 equal-time launcher). **From Phase 7:** method exact-hu on the graphics card.

# EightMax 5.17

Release notes: RELEASE-5.17.md. What to run on your PC: WINDOWS-TESTS-5.17.md. Reports: FINAL-REPORT-5.17.md, CONVERGENCE-5.17.md, MATHEMATICAL-VALIDATION-5.17.md, VALIDATION-5.17.md, BUILD-5.17.md. Phase 7 of the plan in ROADMAP.md: exact exploitability on the GPU.

- **No trainer, grouping or default changed.** Every study trains to the states of 5.16. Methods `exact`, `restricted` and `sampled` are unchanged.
- **Method `exact-hu`, algorithm `brhu-5.17-v1`** (`mwcli --gain`, request `{"method":"exact-hu"}`): the exact best response of both seats for heads-up postflop studies, with every own hand carried through the tree at once. Whole ranges on a river, turn or flop take seconds on one CPU thread; method `exact` refuses the whole-range flops.
- **One source for CPU and GPU** (`native/brhu_kernel.h`): compiled into the program for the CPU and handed as text to the OpenCL driver for a graphics card. Request field `brDevice` (`cpu`, `gpu`, `both`). A card is used only after an arithmetic probe gives the bits of the CPU, and part of its work (`verifyEvery`, default every 16th item; all with `both`) is repeated on the CPU; one differing bit fails the request.
- **Agreement:** with method `exact` to rounding (1e-9 relative required; about 1e-14 seen) wherever `exact` finishes; identical bits across threads, batch sizes and the device path on an OpenCL CPU implementation. **No graphics card has run it.**
- **Tools:** `mwcli --selftest517` (7 CPU checks, 6 device checks, skipped without a usable device); `mwcli --opencl-info`; `tools/games517.js`; `tools/independent_brhu517.py`.
- **Not done:** more than two seats, preflop starts, tournament payoffs (refused); a button in the interface; a CUDA version (OpenCL is used: the NVIDIA compiler could not be run on the development machine); a whole-range measurement of grouping error (now possible).
- **Still open from Phase 4:** `rbes` as automatic trainer (the 5.13 kit on the target PC); pruning and threads on the target processor (the 5.14 equal-time launcher).

# EightMax 5.16

Release notes: RELEASE-5.16.md. What to run on your PC: WINDOWS-TESTS-5.16.md. Reports: FINAL-REPORT-5.16.md, CONVERGENCE-5.16.md, MATHEMATICAL-VALIDATION-5.16.md, VALIDATION-5.16.md, BUILD-5.16.md. Phase 6 of the plan in ROADMAP.md: card-grouping error.

- **No trainer and no default changed.** Compact, Detailed and Exact cards write the states of 5.15.
- **The measurement** (`validation/5.16`): eight small range games under each grouping, five seeds, 200,000 to 10,000,000 deals, scored by the exact NashConv in the game with exact cards. By the rule written beforehand Compact's error is large; Detailed's is not.
- **Hand grouping `ranked-5.16-v1`** ("Ranked (5.16)" in the Multiway form; flop, turn and river starts): a hand's rank inside the range of its own seat (16 levels), a class of each new board card, the two draws of Compact. Better than Compact on all eight games and two held-out games; clearly worse than Detailed; about a fifth of Detailed's rows on `flop3-kings`.
- **Checkpoints:** a Ranked state carries `"grouping":"ranked-5.16-v1"` and the row format `"rowKeys":2` in its header (the second is what makes the programs of 5.10 to 5.15 refuse it; found by the final checks, see RELEASE-5.16.md) and continues only under a Ranked study; earlier programs refuse the spec and the state.
- **Tools:** `mwcli --selftest516` (6 checks); `tools/games516.js` (the games of the measurement); `tools/grouped516.js` (JavaScript against native); `tools/grouping_ui516.js`.
- **Corrected:** MATHEMATICAL-VALIDATION-5.8.md said the exact best response stays inside the hand groups. It does not: it sees physical cards (MATHEMATICAL-VALIDATION-5.16.md, section 2).
- **Not done:** the error of a grouping in games with hundreds of hands a seat or in preflop studies (no exact best response exists there); Ranked for preflop studies; moving any fixture to another grouping.
- **Still open from Phase 4:** `rbes` as automatic trainer (the 5.13 kit on the target PC); pruning and threads on the target processor (the 5.14 equal-time launcher).

# EightMax 5.15

Release notes: RELEASE-5.15.md. What to run on your PC: WINDOWS-TESTS-5.15.md. Reports: FINAL-REPORT-5.15.md, CONVERGENCE-5.15.md, MATHEMATICAL-VALIDATION-5.15.md, VALIDATION-5.15.md, BUILD-5.15.md. Phase 5 of the ten-phase plan in ROADMAP.md.

- **No trainer and no default changed.** Every study of 5.14 trains to the same bytes.
- **Payoff model `tour-5.15-v1`** (`native/tour515.hpp`, `web/lib_tour515.js`), off unless a study asks for it: knockout and progressive-knockout bounties, and the simulation of future hands. Spec: `"icm":{"model":"tour-5.15","start":[..],"others":[..],"prizes":[..],"bounty":{"share":k,"heads":[..]},"fgs":{"depth":d,"table":[..],"smallBlind":..,"bigBlind":..,"ante":..,"anteType":".."}}`.
- **Bounties:** a busted player pays share `k` of the bounty on him (1 knockout, 0.5 progressive) to the winner(s) of the last pot he was in; the rest joins the winners' own bounties. After the hand every bounty in play counts for each player at the chip share (the pool rule). A model; exact heads-up inside the model.
- **Future hands:** the next 1 to 5 hands at the table as push/fold games (the calculator's solver, ported to C++), button moving, same blinds. Up to 5 hands heads-up, 4 at three players, 3 at four or five, 2 at six to eight (at most 2,000 future-hand solutions for one outcome of the studied hand). Slow at the start of a study. Not shown to be more accurate with more hands.
- **Push/fold calculator:** uses the model. Bounties follow the pool rule (**results with bounties differ from 5.14**, which counted only a player's own bounty); a bounty field for players at other tables; future hands up to 4 by table size (was 2, four players at most); "Solve with overcalls" carries both into the study. The heads-up postflop bounty option follows the pool rule too.
- **Multiway form:** *Bounties*, *Bounty on each player*, *Future hands simulated* (preflop studies) under Tournament ICM. The browser engine trains with bounties.
- **Fixtures:** `pko6-bb-call`, `pko6-bb-call-small`, `fgs4-bubble-bb-call`, `fgs4-bubble-bb-call-small` (26 in all; a fourth group in the Study list).
- **Checkpoints:** a state of the model carries `payoffModel` and `payoffKey` in its header and a derived study identifier; it continues only under the same model and parameters; the plain ICM study and the programs of 5.10 to 5.14 refuse it, and those programs refuse the model's spec. No format change.
- **Tools:** `mwcli --tour515 <request.json>` (values with 17 digits and bits); `mwcli --selftest515 <studies> <work> [all|model|training|checkpoint]` (12 checks); `tools/independent_tour515.py` (an implementation from the definitions, no shared code); `tools/gen_pf515.js`; `tools/tour_ui515.js`; `validate_windows515.ps1` (the 5.14 script plus "self-test 5.15" and "tournament 5.15"); `tests/v515.test.js` (7 tests).
- **Not done:** future hands richer than push/fold; a store of solved future hands between runs; future hands for postflop studies through the form; bounties with the satellite-field model.
- **Still open from Phase 4:** `rbes` as automatic trainer (the 5.13 kit on the target PC); pruning and threads on the target processor (the 5.14 equal-time launcher).

# EightMax 5.14

Release notes: RELEASE-5.14.md. What to run on your PC: WINDOWS-TESTS-5.14.md. Reports: FINAL-REPORT-5.14.md, CONVERGENCE-5.14.md, MATHEMATICAL-VALIDATION-5.14.md, VALIDATION-5.14.md, BUILD-5.14.md. Phase 4 of the ten-phase plan in ROADMAP.md.

- **No default changed.** The default trainer and `rbes` write the states of 5.13 byte for byte; no trainer, batch size or thread count is chosen differently.
- **Experimental pruning, opt-in:** spec key `"pruning"`: `"nrp-5.14-v1"` (a zero-probability action with clearly negative regret, followed by a decision, in a row with evidence, is skipped with probability 0.95; nothing corrected; biased) or `"nrpc-5.14-v1"` (the same skip with the importance correction; unbiased, proven in MATHEMATICAL-VALIDATION-5.14.md; higher variance). Settings `pruneThreshold` (0.02), `pruneEvidence` (50), `pruneSkip` (0.95). `mwcli --study ... pruning=<id>`. Not in the interface.
- **Measured at equal time on Linux** (20 games, 20 paired seeds, 1 s and 4 s, exact NashConv, rules written first): `nrp` better on 0 of 20 and worse on none (experimental, no resolved benefit); `nrpc` worse on 3 of 20 at 4 s (not recommended). CONVERGENCE-5.14.md.
- **Refused with pruning:** `rbes`, own-hand and opponent enumeration, DCFR, regret matching+, a batch schedule, representative groups on turn or river, stratified or Latin deals.
- **Checkpoints:** a pruned state carries the algorithm and its settings in `estimator` and a derived study identifier; it continues only under the same algorithm and settings; the default trainer, `rbes` and 5.13 refuse it. No format change. (A 5.13 program given a *spec* with `"pruning"` ignores the key and trains the default: documented, not repairable.)
- **Merge of frozen batches restructured** (each deal's increments are grouped by the merging thread that owns their row): the same bytes for every thread count; the merge stage about 20% shorter on the development machine.
- **Threads at equal time on Linux** (4 processors, `rbes`, 6 wide games, 12 seeds, 4 s): batch 4 on 4 threads worse on one game (not recommended there); batch 16 on 4 threads better on one, unresolved on five. Deals per second on two fixtures: 1.6 to 3.1 times with 4 threads.
- **`eqtime` / `eqtime.exe`** (`tools/eqtime514.cpp`): the equal-time experiments as a program (`pruning`, `threads`, `scaling`, `all`, `analyze`, `--quick`), with the rule printed first, an equal-deals check against recorded values, resumable units. Launchers `Run 5.14 equal-time comparison.bat` and `Run 5.14 equal-time quick trial.bat`.
- **Self-test and Windows:** `mwcli --selftest514 <studies> <work> [all|pruning|merge]` (7 checks, 40 recorded states); `validate_windows514.ps1` (the 5.13 script plus "self-test 5.14" and "equal time 5.14"); `tests/v514.test.js` (8 tests); `tests/prune514.cpp` (frozen-table comparison of the estimators).
- **Still open from Phase 4:** whether `rbes` becomes the automatic trainer for games with wide ranges. It is decided by the user's run of the 5.13 rbes kit on the target PC; no `estimator=auto` exists.
- **Not done:** pruning on trees with many bet sizes (no exact measure exists for them yet); threads inside one traversal; a lock-free merge.

# EightMax 5.13

Release notes: RELEASE-5.13.md. What to run on your PC: WINDOWS-TESTS-5.13.md. Reports: FINAL-REPORT-5.13.md, MATHEMATICAL-VALIDATION-5.13.md, VALIDATION-5.13.md, BUILD-5.13.md. Phase 3 of the ten-phase plan in ROADMAP.md.

- **Satellites with up to 16 players:** `satellite N` (or `N seats`) wherever payouts are typed means N equal prizes of 1 under the existing exact ICM (`EM.parsePayouts`). No engine change; the unchanged 5.12 program trains these studies to the same bytes.
- **Large fields: payoff model `satfield-5.13-v1`** (`native/satfield513.hpp`, mirrored in `web/lib_icm.js`): the Malmuth-Harville probability of finishing in the top N of a field of up to 5,000 players and 2,000 seats, by a fixed quadrature of the exponential-race integral (formula proven in MATHEMATICAL-VALIDATION-5.13.md). Spec: `"icm":{"model":"satellite-field","seats":N,"start":[...],"field":[[stack,count],...]}` (protocol 4). No library exponential: the same bits on every platform.
- **Its numbers:** within 2e-14 of exact rational values on small fields; within 1e-8 of an independent integration on fields up to 5,000 players; all values add up to N; the same action values as the ordinary ICM where both apply (4e-16).
- **What is approximate:** the stacks at other tables. "Count x average" moved a seat probability by up to 35 points (median 1.3) in 36 synthetic fields; three groups by up to 11 (median 0.3). Said beside the input.
- **Interface:** payout shorthand; ICM tab card "Satellite, large field" (with the exact recursion beside it for 16 players or fewer); Multiway payoff "Satellite, large field"; Study group "Satellites".
- **Six fixtures** (`tools/fixtures513.js`): `sat5-bubble-bb-call`, `satfield-bb-call` (each with `-small`), `sat3-fold-aces` (closed form: fold 0.9408 against call 0.8092), `known-sat-akq-river` (closed form: the kings call 0.3258).
- **Checkpoints:** a satellite-field state carries `payoffModel`, `satelliteSeats`, `satelliteFieldPlayers`, `satelliteFieldChips` and a derived study identifier; it continues only under the same model, seats and field; 5.12 and earlier refuse the spec. No format change.
- **Self-test and tools:** `mwcli --selftest513 <studies> <work> [all|model|fixtures|training|closed|checkpoint]` (14 checks); `mwcli --satfield request.json`; `tools/independent_satfield513.py` (exact rational brute force, another quadrature, sampled finishing orders; field summaries); `tools/sat_ui513.js`; `tests/v513.test.js` (11 tests).
- **Windows:** `validate_windows513.ps1` (the 5.12 script plus "self-test 5.13" and "satellite 5.13"), `Run 5.13 focused validation.bat` (runs the checks of 5.11, 5.12 and 5.13), `Run 5.13 Windows validation.bat`.
- **Repaired:** the manifest check of the 5.12 script required more than 3,000 entries while the 5.12 archive has 1,949, so the 5.12 launchers return 1 on every PC although every file matches; the floor is now 1,000. Also: the Study card no longer assumes that a tournament fixture lists payout places.
- **Not changed:** the trainers, both kinds of training streams, chip EV, the ordinary ICM, the libraries, file formats.
- **Not done:** satellites that pay cash to the bubble; postflop satellite fixtures; anything beyond the Malmuth-Harville model.

# EightMax 5.12

Release notes: RELEASE-5.12.md. What to run on your PC: WINDOWS-TESTS-5.12.md. Reports: FINAL-REPORT-5.12.md, LIBRARY-5.12.md, VALIDATION-5.12.md, BUILD-5.12.md. Phase 2 of the ten-phase plan in ROADMAP.md.

- **6-max preflop library** (`web/lib_charts6.js` / `EM.CHARTS6`: push/fold, 3 to 25 BB; `web/lib_deeplib6.js` / `EM.DEEP_LIB6`: nine depths from 15 to 100 BB). The 8-max library's game with six seats (0.1 BB ante per dealt seat, 2.1 BB before voluntary action), written by the 8-max generators with the number of seats as their only new parameter (`tools/gen_charts.js [8|6]`, `tools/gen_deep.js solve <depths> [8|6]`, `merge [8|6]`). With eight seats the changed generators rewrite both shipped 8-max files byte for byte.
- **Acceptance rules written first** (`validation/5.12/plan.json`): push/fold exploitability at most 5e-6 BB inside the push/fold game (largest of 23: 1.98e-6), model exploitability of the 15-100 BB charts at most 0.002 BB (largest of 9: 0.00170), two runs byte-identical. All 32 charts accepted, none re-solved.
- **What the charts are not** (`LIBRARY-5.12.md`, `tools/chart_validation512.js`; information, no chart changed): against the linked preflop-to-river solver the 15-100 BB charts' first-in raises differ by 11 to 18 points (unresolved, as for 8-max since 2.9); against the native engine with real cards for all six seats the push/fold charts agree within 2.3 points for MP to BTN and are 6.3 (8 BB) and 3.9 (15 BB) points wider for the small blind, a difference that disappears when the folded seats hold no cards.
- **Table-size switch** (`8-max | 6-max` in the header; `store` key `table.n`; `EM.TABLE_SEATS`): chooses the library of the Preflop tab and the Trainer, the defaults of the custom forms and of the ICM calculator, the antes of the sample pots, the dealt seats of the Multiway example, and the order of the Study list. With 8-max the page is the page of 5.11.
- **Six 6-max study fixtures** (`tools/fixtures512.js`, built by `tools/fixtures52.js`): `btn25-open-6max`, `flop3-queens-6max`, `icm6-bb-call`, each with a `-small` exact companion. The ten fixtures of 5.11 are unchanged byte for byte.
- **Self-test.** `mwcli --selftest512 <studies> <work> [all|fixtures|training|study]`: 8 checks (six-handed tables and decisions of 20 variants, 24 recorded states with both kinds of streams, thread counts, stop and continue, exact NashConv of two companions, complete and repeatable studies).
- **Windows.** `validate_windows512.ps1` (the 5.11 script plus "self-test 5.12" and "table 5.12": the library and the switch in the delivered page and in the page EightMax.exe serves, two six-handed studies with every thread count and processing mode against the state of the Linux build, deals per second), `Run 5.12 focused validation.bat` (also runs the 5.11 trainer checks), `Run 5.12 Windows validation.bat`.
- **Tests.** `v512.test.js` (14 tests), `table_ui512.js` (the switch in Chromium, 21 checks), `library512.js`, `chart_validation512.js`.
- **Not changed:** every file of the training engine, both trainers, both kinds of training streams, the evaluators, the response measure, CUDA kernels and scheduling, hand grouping, file formats, the 8-max library. No new algorithm identifier and no new checkpoint header, because nothing they describe changed. The unchanged 5.11 program and 5.12 train every fixture to the same bytes.
- **Archive.** Evidence of releases 2.3 to 5.8 that nothing in 5.12 reads moves to `EightMax-5.12-evidence-2.3-to-5.8.zip`, delivered beside the release ZIP (`validation/5.12/evidence-moved.txt`).
- **Repaired:** two wrong lines in the introduction printed by the 5.11 focused launcher (the 5.12 launcher's text was written anew).
- **Not done in this phase:** six-handed sample postflop ranges (only the pots follow the table); table sizes other than 8 and 6 in the switch; a push/fold library that accounts for the folded players' cards.
- **Compatibility:** states, study checkpoints, specs and fixture files as 5.11. Settings saved by 5.11 are read; the page opens on 8-max until 6-max is chosen.

# EightMax 5.11

Release notes: RELEASE-5.11.md. What to run on your PC: WINDOWS-TESTS-5.11.md. Reports: FINAL-REPORT-5.11.md, MATHEMATICAL-VALIDATION-5.11.md, CONVERGENCE-5.11.md, PERFORMANCE-5.11.md, VALIDATION-5.11.md, BUILD-5.11.md. Phase 1 of the ten-phase plan in ROADMAP.md.

- **Counter-based 64-bit training streams** (`"trainingStreams":"philox64"`, algorithm `streams-5.11-philox4x64-v1`; `native/streams511.hpp`): every random number of a training is `Philox4x64-10(counter = (position, update, deal, purpose), key = (seed, domain))`. Proven: within a state no two numbers share a generator input, for any number of updates, threads, stops and continuations. 53 bits per number; optional 64-bit `"trainingSeed"`. A state stores no generator state.
- **The 10,000,000-update limit does not apply to such states** (bound: 140,737,488,355,327 updates; 10,000,000 with DCFR). Studies accept up to 2,000,000,000 deals per seed at one deal per update. States of the 5.10 streams keep their limit.
- **The 5.10 streams, counted** (`tools/streams511_overlap.c`): all 32-bit streams are segments of one cycle of 2^32 states; with frozen batches 34 of 640,000 per-deal action streams repeat an earlier one exactly after 10,000 updates (seed 101), 412,458 of 64,000,000 after 1,000,000; the deal stream repeats after 2^32 draws.
- **Convergence, rule written first** (`validation/5.11/convergence/`): 17 reference games with exact NashConv, 32 seeds, the unchanged 5.10 program against 5.11 with philox64. Equal deals (500,000): NashConv 0.957 of 5.10's (0.921 to 0.995). Equal time (2 s): 1.030 (0.985 to 1.078), inside the 10% margin. No cell worse. Frozen batches: 1.008 (0.977 to 1.039).
- **Cost:** about 2 to 3% more time per deal on the study fixtures, 5 to 15% on small reference games (build machine).
- **New studies train with philox64**; `trainingStreams=5.10` selects the 5.10 streams and reproduces the measurements of 5.10 and earlier number for number. A spec without the key (every spec of 5.10 or earlier) trains with the 5.10 streams and writes the 5.10 states. The interactive multiway panel keeps the 5.10 streams.
- **Checkpoints.** A philox64 state names its streams and seed in the header, carries no `rng` / `actionRng`, and has its own study identifier; it continues only under its own streams and seed; the unchanged 5.10 program refuses it. No format change. A study checkpoint of another build is refused with that reason before its plan is compared.
- **Self-test.** `mwcli --selftest511 <studies> <work> [all|streams|training|checkpoint|limits]`: 26 checks (reference vectors, inverse, address rule, a counter audit of seven real trainings, 14 states of the 5.10 streams and 17 philox64 states, thread counts, stop and continue, a state trained to 10,000,200 updates, update indices above 2^32, refusals).
- **Windows.** `validate_windows511.ps1` (the 5.10 script plus "self-test 5.11" and "streams 5.11": one philox64 state for every thread count and processing mode, the state of the Linux build, deals per second with both kinds of streams), `Run 5.11 focused validation.bat`, `Run 5.11 Windows validation.bat`. Both launchers ran on a hosted Windows runner (no GPU) before release.
- **Tests.** `v511.test.js` (12 tests), `independent_streams511.py` (the generator and the address rule in Python integers), `streams511_overlap.c`, `convergence511.py` (the experiment runner, resumable), `bench511.py`.
- **Tests changed because the default of a study changed:** eight requests in `v52`, `v57`, `v571`, `v58`, `mwcli --selftest58` (limits L1 to L3) and `host_refusal59.js` now name the 5.10 streams, whose limit or whose numbers they test.
- **Not changed:** the training algorithm and every training option, `rbes`, the evaluators and their statistics, the response measure, CUDA kernels and scheduling, hand grouping, file formats, the interface, the charts.
- **Not done in this phase:** the interactive panel and the JavaScript engine still use the 32-bit generator; the generator was not made cheaper.
- **Compatibility:** states and checkpoints of 5.10 and earlier continue to the same bytes under their own rules; philox64 states cannot be opened by 5.10 or earlier.

# EightMax 5.10

Release notes: RELEASE-5.10.md. What to run on your PC: WINDOWS-TESTS-5.10.md. Reports: FINAL-REPORT-5.10.md, TRAINING-ENGINE-5.10.md, MATHEMATICAL-VALIDATION-5.10.md, CONVERGENCE-5.10.md, PERFORMANCE-5.10.md, VALIDATION-5.10.md, BUILD-5.10.md.

- **Experimental estimator `rbes`** (Rao-Blackwellised external sampling, `rbes-5.10-v1`; `native/es_rbes510.hpp`, `es_rbes510_walk.hpp`): one traversal updates every hand of the updating seat that is compatible with the sampled board and the opponents' sampled hands, weighted by its conditional probability, and takes an opponent's terminal children in expectation. Same expected regret and average-strategy increments as the default trainer, smaller variance. Opt-in: `"estimator":"rbes"` in a spec, `estimator=rbes` for `mwcli --study`. Two to eight seats, every start street, chip EV and ICM, exact cards and Compact / Detailed hand groups, frozen batches and threads. Refused with DCFR, regret matching+, batch schedules, Latin and stratified deals, representative turn / river groups, zero opponent exploration and the older experimental estimators.
- **Its mathematics is checked exactly.** `mwcli --estimator-check spec updates deals` and `tests/rbes510.cpp`: the expectation of the estimator's increments over EVERY outcome of its sampling against a brute-force walk of the whole betting tree; an independent Python implementation of the targets (`tools/independent_rbes510.py`); the sampler's frequencies; a Monte Carlo comparison with the default estimator; the 4.7 own-hand estimator as a second implementation. MATHEMATICAL-VALIDATION-5.10.md.
- **Convergence experiment, plan written first** (`validation/5.10/convergence/`): the unchanged 5.9 program, the 5.10 default trainer and `rbes` on 20 reference games with exact NashConv, 20 paired seeds, equal deals and equal time. Equal training time (4 s): `rbes` has the lower exact NashConv on 11 of 20 games (ratio 0.30 to 0.92), no resolved difference on 9, a higher one on none; equal deals: lower on 82 of 100 cells, higher on none. Unresolved at equal time: both small six-player flop games, both eight-handed push-or-fold games, the bubble games. On the shipped six-player flop fixture (lower bounds only, exploratory) a response trained by `rbes` certifies 0.15 to 0.25 BB against `rbes` and 0.73 to 1.06 BB against the default trainer after 30 s. By the rule fixed before the run `rbes` is recommended, opt-in, for games with ranges and tournament-stage games, and **the default trainer is not replaced**. CONVERGENCE-5.10.md.
- **Default trainer: the states of 5.9, byte for byte**, for every thread count. Detailed hand groups: identifiers of group keys are cached per (seat, street, public cards) (`native/es_groups.hpp`), 4% to 11% less time per deal on the Detailed fixture; nothing else in the default path changed speed.
- **Checkpoints.** A state of `rbes` names its algorithm in the header and has its own study identifier; the default trainer and earlier versions refuse it, and `rbes` refuses theirs. No format change.
- **Trained response.** `"responseEstimator":"rbes"` trains the response with the new estimator (opt-in; the measure and its statistics are unchanged). It is a much stronger search: 92 to 99% of exact NashConv found on three small fixtures against 70 to 92%, and 2.29 BB certified on the six-player flop fixture where the default response certifies 0.02 BB. The default response is the 5.9 response, bit for bit.
- **Self-test.** `mwcli --selftest510 <studies> <work> [all|estimator|training|checkpoint|limits]`: 21 checks (exact estimator checks on eight game and variant combinations, 14 states of the 5.9 program and 12 `rbes` states, thread counts, stop and continue, exact NashConv references of both trainers, checkpoint rules, refused configurations, the table limit).
- **Windows.** `validate_windows510.ps1` (the 5.9 script plus "self-test 5.10" and "estimator 5.10": one `rbes` state for every thread count and every processing mode, the state of the Linux build, the exact check on this PC, throughput of both trainers), `Run 5.10 focused validation.bat`, `Run 5.10 Windows validation.bat`.
- **Tests.** `v510.test.js` (19 tests), `rbes510.cpp` (exact, independent, sampler and Monte Carlo harness), `games510.js` (nine reference games with ranges), `convergence510.py` (the experiment runner; an interrupted run is resumed without analysing anything in between).
- **Investigated, not adopted.** A cache of Compact group identifiers in the default trainer (no gain); a 12-byte hash record for the row table (would touch every reader of the table for an estimated 5%); more opponent exploration and uniform weighting (worse in the pilot); control variates at opponent decisions (smaller gain than the hand, a second table). TRAINING-ENGINE-5.10.md, sections 3 and 5.
- **Not changed:** the default trainer's algorithm and states, every earlier training option, the exact evaluators, the response measure and its statistics, CUDA kernels and scheduling, file formats, the interface.
- **Compatibility:** states of the default trainer are interchangeable with 5.9 in both directions; saved studies of earlier builds are refused with the reason (existing policy).

# EightMax 5.9

Release notes: RELEASE-5.9.md. What to run on your PC: WINDOWS-TESTS-5.9.md. Reports: FINAL-REPORT-5.9.md, STATISTICAL-CHANGES-5.9.md, MATHEMATICAL-VALIDATION-5.9.md, CONVERGENCE-5.9.md, PERFORMANCE-5.9.md, VALIDATION-5.9.md, BUILD-5.9.md.

- **Confidence statements for the trained response.** `mwcli --response` prints `summary.simultaneous` (`native/response_stats59.hpp`): a lower bound of the sum of response gains and of NashConv that holds for all seats at once at the requested confidence, from one-sided distribution-free (empirical-Bernstein) bounds per seat with an error budget of alpha / seats each, combined by the union bound; no normal approximation and no independence between seats. `summary.pooledIndependent`: a tighter bound for several seats (Bernstein over independent seats with bounded variances, simultaneous over all subsets of seats). Per seat: `sampled.lowerBound`, `sampled.statistics`. New request fields `confidence`, `analyses`, `evaluationSeed`. Incomplete evaluations, subsets of seats, negative gains, chip EV and ICM units are handled explicitly.
- **The 5.8 sum of per-seat bounds.** `summary.sumOfSeatLowerBounds95` keeps its value and meaning, is also written as `sumOfNormalApproximationLowerBounds95`, and is deprecated (`summary.deprecated`): it adds normal-approximation bounds and is not a confidence statement about the sum. No 5.8 field changed its meaning.
- **Evaluation random streams.** Counter-based Philox4x64-10 streams addressed by (seed, seat, block, purpose, position) (`native/response59.hpp`): for one seed no two addresses receive the same number (the generator is a bijection of its counter; the inverse is executed by the self-test), so streams cannot overlap at any budget. `"randomStreams": "5.8"` draws the 5.8 streams and reproduces 5.8 bit for bit. `mwcli --streams59` prints a stream for independent implementations.
- **Evaluation speed.** The evaluation walk of the trained response looks a table row up once per decision, computes strategy keys once per deal and reads values through a per-call offset index (one 32-bit offset per hash slot, charged to the evaluation memory): the same nodes, random numbers and arithmetic, the same bits, 1.1 to 2.4 times the speed on the study fixtures. Without `threads` the evaluation uses every logical processor. The state file is loaded once less.
- **Desktop host.** A study that the engine refuses no longer leaves a folder: the host creates the folder only after its own checks and, on a refusal, removes what that request created and nothing else (never a folder that existed before, never anything beside a manifest, never recursively). `/api/study/status` reports `refusedStudyFolder`.
- **Self-test.** `mwcli --selftest59 <studies> <work> [all|engine|statistics|response]`: 32 checks (generator known answers and inversion, bounds against an independent implementation and against exact binomial coverage, the response summary against exact values on four fixtures, thread / parallel-seat / walk independence, the 5.8 streams against bits recorded from 5.8, an evaluation that cannot finish, malformed requests).
- **Windows.** `validate_windows59.ps1` (the 5.8 script plus "self-test 5.9", the 5.9 and 5.8 reference responses and "refused study"), `Run 5.9 focused validation.bat`, `Run 5.9 Windows validation.bat`, `Run 5.9 response example.bat`. The script was parsed and executed with PowerShell 7.4 on Linux against the Linux programs; it was not executed on Windows.
- **Tests.** `v59.test.js` (16 tests), `independent_stats59.py` (Philox, the bounds and exact coverage in Python), `host_refusal59.js` (nine checks of the host's undo), prespecified experiments under `validation/5.9/statistics` (the 5.8 normal-interval failure reproduced with the 5.8 program: 193 of 960; 0 of 15,920 distribution-free seat bounds above the exact value) and `validation/5.9/convergence`.
- **Investigated, not adopted.** A prefetch in the trainer's strategy lookup (no measurable gain: `validation/5.9/experiments`). Promotion of an optional trainer: discounted CFR and regret matching+ are worse than the default with external sampling, the terminal-baseline estimator is not distinguishable from it and slower per deal (CONVERGENCE-5.9.md).
- **Not changed:** the default trainer and every training option, the response training, the exact evaluators, the study statistics, CUDA kernels and scheduling, file formats, the interface. Training states equal those of the 5.8 binary; six-player flop convergence is as in 5.8.
- **Compatibility:** solver states of 5.8 continue to the same bytes; saved studies of earlier builds are refused with the reason (existing policy). A default `--response` request draws other evaluation deals than 5.8 did; `"randomStreams": "5.8"` restores them.

# EightMax 5.8

Release notes: RELEASE-5.8.md. What to run on your PC: WINDOWS-TESTS-5.8.md. Reports: FINAL-REPORT-5.8.md, CONVERGENCE-5.8.md, PERFORMANCE-5.8.md, MATHEMATICAL-VALIDATION-5.8.md, VALIDATION-5.8.md, BUILD-5.8.md. New functions: USER-GUIDE-5.8.md.

- **Quality measure for large games.** `mwcli --response spec state request` (engine: `mw_response_begin`, `mw_train`, `mw_response_end`, `mw_response_value`; `native/response58.hpp`): for every seat a response strategy is trained against the other seats frozen at their trained strategies (the default trainer with one seat learning), and its gain is measured on deals independent of its training, or exactly on small games. The gain is a lower bound of the seat's best-response gain, the sum a lower bound of NashConv inside the betting abstraction; never an upper bound, never "exploitability" for more than two seats or ICM. One state holds both profiles (policy "average": response against the frozen others; policy "current": the trained strategy), so the existing exact evaluators apply to it. Results do not depend on threads or on `parallelSeats`.
- **Reference games.** `tools/games58.js`: the ten games of 4.8 and five tournament-stage games with exact answers (early stage with deep stacks and three streets of betting, medium stacks on the turn, eight-handed short stacks, five-player ICM bubble, three-player side pots with ICM), each with its stage and its abstraction stated.
- **Large studies.** A study whose largest budget needs more than 10,000,000 updates of one engine state is refused when it is configured (status 400, exit 1, the largest supported budget in the message). Through 5.7.1 it trained to the limit and then failed. The limit itself is kept: the deal and action streams are 32-bit generators (MATHEMATICAL-VALIDATION-5.8.md, section 5).
- **ICM.** The exact prize-equity cache is four-way set-associative instead of direct-mapped (same entries, same memory): most misses on eight-handed final tables were two stack vectors alternating in one slot. Every returned value has the bits it had before; trained states are those of 5.7.1.
- **Desktop host.** The checkpoint lock is released before the answer is sent. Until now a client that sent its next checkpoint request the moment it read the answer could be refused (409 or 503) by a host that had finished; this was the cause of the checkpoint tests that failed under load in the 5.6, 5.7 and 5.7.1 validation runs (`validation/5.8/host-lock`).
- **Self-test.** `mwcli --selftest58 <studies> <work> [all|engine|response|limits]`: 33 checks (the response measure against exact values on four shipped fixtures, the limit, the ICM cache, the evaluation random numbers), statuses passed / failed / untested.
- **Windows.** `validate_windows58.ps1` (the 5.7.1 script plus the 5.8 self-test and seven reference responses that must match the Linux build bit for bit), `Run 5.8 focused validation.bat`, `Run 5.8 Windows validation.bat`, `Run 5.8 response example.bat`. The PowerShell script could not be executed in development, and the CI workflow could not be started.
- **Tests.** `v58.test.js` (15 tests), `independent_response58.py` (an independent Python check of the measure), `mutation58.py` (the self-test run by engines with one 5.8 behaviour broken), prespecified experiments under `validation/5.8/convergence`.
- **Reading the estimate.** With sampled opponent actions (every large study) the normal-approximation interval of the trained-response estimate can be far too narrow when strategies contain rare actions (measured on an eight-handed ICM game: up to 1,183 reported standard errors from the exact value; the estimator itself is unbiased). Use the distribution-free bound `bounded95`; the documents and the user guide say so.
- **Launchers.** `Run 5.8 focused validation.bat` and `Run 5.8 Windows validation.bat` delete earlier report files first and return status 2 when the script wrote no report (found by running them under Wine's command interpreter, whose PowerShell stub ends with status 0 without doing anything).
- **Known, not changed.** In the desktop application a refused study leaves an unlisted folder holding only `request.json` (since 5.5). With 64-deal batches the deal stream repeats after 187 to 470 million deals on six of the ten fixtures (since 5.6).
- **Investigated, not adopted.** A compact copy of the row offsets in the strategy table (no measurable gain on an idle machine: `validation/5.8/experiments`). Raising the update limit (needs another random-number generator and with it other training states).
- **Not changed:** the default trainer and every training option, the action-EV and best-response evaluators, the statistics, CUDA kernels and scheduling, file formats, the interface. Training states equal those of the 5.7.1 binary.
- **Compatibility:** solver states of 5.7.1 continue to the same bytes; saved studies of earlier builds are refused with the reason (existing policy).

# EightMax 5.7.1

A reliability patch. What changed and what did not: PATCH-NOTES-5.7.1.md. Physical tests for your PC: WINDOWS-TESTS-5.7.1.md. Reports: FINAL-REPORT-5.7.1.md, VALIDATION-5.7.1.md.

- **Validation, checkpoints.** `recovery / damaged manifest refused` of `validate_windows57.ps1` changed white space only and expected a refusal; the manifest checksum covers the canonical form of the body, so the engine was right to resume and the check failed on Windows for the wrong reason. Replaced by 14 checks of `mwcli --selftest571` that damage copies of a checkpoint for real (altered data, altered checksum, flipped and truncated states, destroyed and missing manifests) and require the documented reaction to each, including that white space is accepted.
- **Validation, memory.** `memory / a too-small process budget ...` gave `flop3-kings-small` (0.07 MiB of tables) a 24 MiB budget, never reached it, and passed on "stopped or complete". Replaced by 6 checks on `flop3-kings-detailed` (about 96 MiB of tables per seed, 48 MiB budget): the stop must happen, the checkpoint must verify and hold the training done, the resume must equal an uninterrupted control. A completed study is a separate control and can never count as a stop.
- **Engine repair.** After a recovery from `manifest.prev.json`, the first commit copied the damaged `manifest.json` over it before the new manifest existed; a kill or a failed write in between left no usable manifest. The current manifest is now copied only when it verifies. Present since 5.5; format unchanged.
- **Self-test.** `mwcli --selftest571 <studies> <work> [all|checkpoint|memory]`: 24 checks with evidence (corruption method, checksums, exit status, manifest generation used), statuses passed / failed / untested, and 4 controls that apply the verdicts to observations they must reject.
- **Windows.** `validate_windows571.ps1` (`-Focused` for the two repairs only), `Run 5.7.1 focused validation.bat`, `Run 5.7.1 Windows validation.bat`. Failed checks keep exit status, standard output and standard error. The PowerShell script could not be executed in development.
- **Tests.** `v571.test.js` (14 tests), `mutation571.py` (the self-test run by engines with one verified behaviour broken), `continuation571.py` (states of 5.7 continued by 5.7.1 and back), `ps_lint571.py` (static checks of the script).
- **Not changed:** training, evaluation, statistics, CUDA, file formats, the interface. Study measurements and training states equal those of the 5.7 binary.
- **Compatibility:** solver states of 5.7 continue to the same bytes; saved studies of 5.7 are refused with the reason (existing policy: a study checkpoint is tied to its build).
- Not done, and limits: FINAL-REPORT-5.7.1.md sections 9 and 10. The 5.7.1 programs have not run on Windows hardware or an NVIDIA GPU.

# EightMax 5.7

Current release: RELEASE-5.7.md. Physical tests for your PC: WINDOWS-TESTS-5.7.md. User instructions: USER-GUIDE-5.6.md (unchanged).

- **Parallel training.** Frozen-batch updates (several deals per update, per-deal action streams) now prepare, traverse and merge on several threads: a worker pool that stays runnable between the stages of consecutive updates, a contiguous share of the deals per thread, showdown scores and hand-group keys computed in parallel with only new keys interned in deal order, new states and rows created in deal order, and the increments added by table-row partition so that every row receives its additions in the 5.6 order. The number of threads, and whether the short stages are spread, are chosen from measurements of the running workload. The saved state is byte-identical to 5.6 for every thread count.
- **Evaluation.** Each evaluator keeps the betting states and terminal pot layouts it has built (a bounded, private path tree) instead of rebuilding them on every visit; the card code of a board no longer sorts. Sampled and exact results are bit-identical to 5.6.
- **Desktop host.** `/api/mw/status` reports the elapsed training time in microseconds; with milliseconds a short training segment had no throughput in the dashboard.
- **Self-test.** `mwcli --selftest57` checks the new parts inside the shipped program and against states and values written by the 5.6 binary.
- **Windows.** `Run 5.7 Windows validation.bat` and `validate_windows57.ps1` (statuses passed / failed / skipped / untested, classes gate / environment / hardware / information, a thread check that really uses the threads, CPU-only and invalid-configuration checks). The CI workflow has no `continue-on-error` step; listed load-sensitive host tests are retried once, alone, and reported. Neither the script nor the workflow has been executed.
- **Tests.** `v57.test.js` (9 tests), `identity57.py` (thread counts, trainer options, hand groups, table limits against the 5.6 binary), `research57.py` (fixed-plan convergence), benchmarks `threads57.py`, `evalbench57.py`, `studybench57.py`. One 5.6 test whose resume loop had a fixed bound now bounds it by its own reference run.
- **Not changed:** the default trainer, the experimental estimators, the statistics, the checkpoint formats, every CUDA path.
- **Found, not repaired:** a study budget above 10,000,000 deals per seed fails when a seed reaches the engine's limit of 10 million updates (also in 5.6).
- Not done, and limits: FINAL-REPORT-5.7.md sections 12 and 13. Native Windows and NVIDIA GPU execution were not physically tested.

# EightMax 5.6

Current release: RELEASE-5.6.md. User instructions: USER-GUIDE-5.6.md. Physical tests for your PC: WINDOWS-TESTS-5.6.md.

- **Training.** The default trainer writes the same state bytes as 5.5 and needs less work per sampled deal: direct child links and terminal records for stored betting states, the table row carried from the strategy read to the merge, one undo journal per training call, sampled stage timing, one flop code per deal, number lookup for Compact hand-group keys. In a fixed-plan comparison (60 paired seeds, seven games with exact NashConv) it was closer to equilibrium than 5.5 at equal wall-clock time on six games and unresolved on one. See CONVERGENCE-5.6.md and PERFORMANCE-5.6.md.
- **Experimental estimators.** `opponentEnumeration=river-shared` and `river-cross` walk the enumerated final street once for all seats. Their expected increments match an independently computed exact CFR update. The candidate beat the faster default at equal time on one of the four games it changes, lost on one and was unresolved on two, so the default is unchanged and both stay opt-in.
- **Exact evaluation.** Showdown tables release their per-board scores once their histogram is built (a resident table is kilobytes instead of megabytes), and a runout in which nobody can act is evaluated through the table instead of card by card. Values agree with 5.5 to at least nine digits; an eight-handed ICM best response that 5.5 could not finish in thirty minutes takes seconds.
- **Statistics.** New calculation `study-5.6-replication-v1`: per-training certificates, an exact sign test for the typical training, the minimum number of trainings, the share of trainings that could fail unseen, and explicit warnings. A best action is declared only when the 5.5 verdict for the measured strategies and the across-trainings verdict both support it. The 5.5 intervals are unchanged. See STATISTICAL-VALIDATION-5.6.md.
- **Recovery.** A study checkpoint directory is held by an operating-system lock while a study runs; a second process is refused and changes nothing. `seeds=N` may exceed the fixture's seed list.
- **Windows.** `Run 5.6 Windows validation.bat` repeats the release validation on a physical PC and writes a report. The CI workflow gained that script and a full regression run on Windows; neither has been executed.
- Not done, and limits: FINAL-REPORT-5.6.md sections 11 and 12. Native Windows and NVIDIA GPU execution were not physically tested.

# EightMax 5.5

Current release: RELEASE-5.5.md. User instructions: USER-GUIDE-5.5.md.

- **Statistics.** Rankings now rest on calibrated bounded-payoff (empirical Bernstein) intervals for the measured strategies, with payoff bounds derived from the betting rules and checked on every evaluation sample. The 5.4 rare-tail undercoverage is explained and reproduced; where the new interval's assumptions cannot be established (older documents, sampled quality) no ranking is stated. The interval across trainings remains model-based and is labelled so. See STATISTICAL-VALIDATION-5.5.md.
- **Recovery.** Decision studies are checkpointed automatically and resume after Stop, a time or memory limit, closing the application or a process kill, with the same result as an uninterrupted run. The desktop lists saved studies with Resume and Discard. See CHECKPOINT-RECOVERY-5.5.md.
- **Study execution.** Seeds train and evaluate side by side within a process memory budget; the evaluator cache is sized from that budget. Results are unchanged; complete studies finish sooner. See PERFORMANCE-5.5.md.
- **Training.** One experimental estimator, river opponent enumeration, is available as an opt-in. It converges better per sampled deal on the tested river games and not reliably better per second, so the default trainer is unchanged. The ICM comparisons 5.4 left unfinished are complete. See CONVERGENCE-5.5.md.
- **Interface.** A Study accuracy and recovery panel shows live counts, checkpoint and memory status, calibration and completion flags, and warnings.
- Not done, and limits: validation/5.5/NOT-IMPLEMENTED.md. Native Windows and NVIDIA GPU execution were not physically tested.

# EightMax 5.4

Current release: RELEASE-5.4.md. User instructions: USER-GUIDE-5.4.md. Measured accuracy, convergence, performance and limitations are in the 5.4 reports. Default trainer and checkpoint formats are unchanged.

# EightMax Windows 5.3

- Reproducible evaluation streams separated by training seed, variant, budget and purpose; within-evaluation action draws remain paired. Exported derivation, seeds and stream relationships.
- Evaluation-error floors on across-training intervals; separate conditional evaluation intervals; all-pair, study-wide Bonferroni adjustment and ranking against every competitor. Shared/unknown evaluation streams cannot claim an across-training interval. Missing uncertainty remains unavailable. Quality thresholds require an upper interval bound.
- Every requested seed and budget has a completion/status record. Time, cancellation, memory limits, missing quality and failed evaluation cannot falsely satisfy tolerance. Valid earlier completed budgets remain visible when later work is incomplete. CLI, UI, JSON and CSV share completion flags.
- Legacy 5.2 documents preserve all measurements and original confidence fields, with explicit recalculation provenance and fresh-evaluation warnings for unsupported confidence. Exact intervals can be recomputed from stored observations.
- Added statistical simulations, deterministic interruption regressions, 5.2 raw/EMZ1 checkpoint continuation fixtures, and explicit 1 BB postflop/FGS fallback guards. Test sources now participate in the build fingerprint.
- Training algorithms, tournament defaults, CUDA kernels, processing modes, checkpoint formats and opt-in experimental settings are preserved. No new trainer is promoted.

# EightMax Windows 5.2

- **Decision studies.** New Study tab, `mwcli --study` and host routes `/api/study/start|status|result|stop` (one implementation, `native/study52.hpp`). For a hero hand at one decision a study trains several independently seeded strategies through increasing sampled-deal budgets and reports every legal action's average-strategy frequency and EV, the EV gap between the two leading actions with a 95% interval over trained strategies, the evaluation sampling error and the between-training spread separately, the quality metric with its unit and kind (exact / sampled lower bound), training and evaluation seconds, peak RAM, the share of evaluation samples that reached untrained information sets, and the first budget that meets the fixture's declared tolerance (or the last measured gap and budget if none does). Verdicts: ranked, nearTie (a mix is consistent), smallEdge, unresolved. Export JSON / CSV; the Quality tab's analytics export carries the latest study.
- **Study fixtures** (`studies/*.emfix.json`, also built into the page): 25 BB button open (eight-handed, weighted blind ranges, linked postflop), three-way flop K-8-5, six-way flop J-8-4, eight-handed final-table ICM call with a chip-EV variant; each with a wider-range and an added-size variant (one input changed), a small companion, plus an over-limit Detailed-groups version of the three-way flop and a known small game with a closed-form mixed equilibrium. Generated through the application's own form -> game -> native specification path; the Study tab opens a fixture in the Multiway tab.
- **Sensitivity.** Variants are trained with the same seeds and compared by seed: how often the leading action changes, frequency changes of common actions, the EV gap inside each model, and an added action's EV against the best original action.
- **Six-player schedule: negative result.** Pre-registered confirmation at 10 s, 60 s and 300 s on 12 fresh seeds (three workers): warm-4-256 was worse than the default on flop6 at 10 s (2.11x NashConv), not different on flop6w (1.03x at 10 s, 0.84x [0.48, 1.44] at 60 s) and not better on the realistic six-way fixture at 60 s. No preset is exposed; `batchSchedule` stays opt-in; default unchanged. Finding: the engine's 10,000,000-update limit stops the default trainer after about 50-75 s on the small six-player games.
- **Deadline telemetry.** The evaluator reports the slowest worker to notice a stop (delay, stage, previous stage, gap) and when workers ended and were joined (`EM_QUERY_TIMING`). `tools/deadline52.js` reports median / p95 / p99 / maximum and sample counts.
- **Release identity.** `tools/release52.py` builds the one release ZIP, hashes it, extracts that file into an empty directory, verifies the manifest there, smoke-tests the executables and writes `EightMax-Windows-5.2.identity.json`. The 5.1 count difference (1,228 vs 1,237) is explained in `validation/5.2/release/README.md`.
- Tests: `tests/v52.test.js` (17), `tools/study_ui52.js` (browser-driven, Linux host and EightMax.exe under Wine), `tools/sanitize52.sh`. Unchanged: training code and every existing option's state bytes (5.1 checkpoints, raw and EMZ1, including adaptive-schedule states, continue to the 5.1 uninterrupted states), tournament rules, checkpoint formats, CUDA kernels and scheduling, response evaluation.

# EightMax Windows 5.1

- **CUDA route reuse in GPU Preferred and Hybrid.** A route measurement now covers nearby batch sizes. The window is set by the measured CPU/device ratio, with a 1.5× safety factor around the 0.90 crossover. Measurements are keyed by mode and GPU budget, stored per engine, and expire after 256 uses. A failure falls back to the CPU and clears them. Previously only the exact size, or the last CPU size, was reused. On the original 2,400-deal turn with the CUDA test double this cuts calibrations from 96 to 1, with identical strategy bytes and RNG. Explicit-mode probing, measured CPU fallback and the Automatic shortcut are unchanged. `EM_ROUTE_REUSE=0` restores exact-size reuse.
- Device report: per-call batches scored, batch size range, calibrations, reuses, recalibration reasons, driver initialisation seconds, scoring seconds, device transfer+kernel seconds, measurements held and the reuse rule. `test_devices.ps1 -Repeats N` rotates the mode order and reports medians; `Compare processing modes.bat` runs 5 rounds. New `tools/devices51.js` benchmark.
- CUDA test double: controllable launch and per-lane costs (`EM_FIXTURE_LAUNCH_US`, `EM_FIXTURE_LANE_NS`). New test-only CPU cost switch `EM_TEST_CPU_SCORE_NS` and route trace `EM_TEST_ROUTE_TRACE`.
- **Experimental, opt-in `batchSchedule: {start, doubleEvery}`** for external sampling with per-deal action streams. Batches grow from `start` to `batchDeals`, weighted by deals. A schedule that starts at batchDeals is byte-identical to the fixed batch. Checkpoints are consistency-checked (`trainingDeals == dealsBefore(iterations)`), and a mismatched schedule is refused.
- Six-player study: development seeds 601–610 and a pre-registered confirmation on 40 fresh seeds (701–740). `warm-4-256` was better than the default at equal time on flop6 (0.69× at 1 s) and flop6w (0.61×). The river3 control failed the 1.15 non-inferiority margin at 0.01–0.1 s. **Default unchanged.** Diagnosis of parallel64: about 1.9× of its speed is from threads and 12–30 % from fewer merges; its cost is 64× fewer committed updates; river3 batches never run in parallel. Tools `convergence51.js`, `decide51.js`, `diagnose51.js`.
- v40 deadline investigation: 240 repeated trials, idle and under contention, plus 3,000 isolated runs, with an independent stall detector. One failure, with the stop observed on time and one worker going 211 ms without a check. Not attributable from a single event. Evaluator telemetry (`EM_QUERY_TIMING`: stop observed, longest check gap, its site and time) now appears in v40 failure messages. `tools/run_tests.js` prints assertion details for failures. With those details, Windows CI (run 60) showed a second failure mode of the same test: push8 exact (about 1.4 s unlimited) completed inside 250/600 ms on a fast runner, and the test wrongly required a timeout. Timeouts are still required where the work cannot finish. The tolerance is unchanged.
- Tests: `tests/v51.test.js` (13), `tests/route51.cpp`, `tests/stall51.c`. Tool: `sanitize51.sh`. Unchanged: tournament rules, every existing training option's state bytes (golden hash), checkpoint formats, CUDA kernels, response evaluation (identical bits).

# EightMax Windows 5.0

- **Automatic small-job rule on every training path.** The 4.9 rule was in `ScoreSchedule::run` and needed `plannedUpdates > 0`, which only external sampling set. Sampled-deal training (simultaneous, alternating, enumerated; for example "Compare processing modes", 2,400-deal turn) opened CUDA, calibrated and then fell back to the CPU. The new `beginScoringCall` initialises the per-call scheduling state on both paths: planned updates, decision and reason, calibrations, calibration seconds, peak GPU bytes and whether CUDA was opened. Automatic now never loads the driver on that workload. The threshold is still `EM_AUTO_MIN_SCORE_SECONDS`. GPU Preferred and Hybrid are unchanged. Strategy bytes are identical to CPU Only.
- Device report: a `scheduling` block in `mw_info`, `test_devices.ps1` and `validate_hardware.ps1`. `tools/devices50.js` gives 4.9 vs 5.0 medians and IQR over interleaved rounds.
- CUDA driver test double: a `cuInitCalls` counter, and a Windows DLL loaded only via the test variable `EM_TEST_CUDA_LIBRARY` (absolute path). Normal loading is still System32 `nvcuda.dll` only.
- Windows CI: the release toolchain is identified (`windows-toolchain.json`), and `EM_TEST_CXX`/`EM_TEST_CC` are exported so compiler tests run on Windows. A new GCC/Clang `compilers` job is added. Every skip is named in the log. The v43/v44 unit programs now run on Windows.
- Convergence tool: corrected equal-time comparison (both curves interpolated at the earlier arm's time; 4.9 clamped the faster arm). New `parallel16`/`parallel64` variants and `--threads`/`--eval-threads` options.
- Six-player study (`parallel64`, seeds 501-510, 6 games, 64 Holm comparisons): 0 better and 4 worse (first checkpoint, small games). **Default unchanged.**
- Tests: `tests/v50.test.js` (7), `tests/sched50.cpp`. Tools: `devices50.js`, `sanitize50.sh`. Unchanged: tournament rules, training code and state bytes (golden hash), checkpoint formats, CUDA kernels, response evaluation (identical bits, equal time).

# EightMax Windows 4.9

- **Windows compressed-checkpoint restoration repaired** (release blocker from the 4.8 field report: "150 + 150 resumed from EMZ1" failed with "cannot create a temporary file for decompression"). Cause: `std::tmpfile()` of msvcrt (MinGW) creates its file in the root of the drive, which a standard account may not write; CI ran elevated. New `native/temp_file.hpp`: exclusive creation (CREATE_NEW / mkstemp), unpredictable names (PID, counter, BCryptGenRandom), share mode 0, FILE_FLAG_DELETE_ON_CLOSE (unlink on POSIX), UTF-16 directories, `\\?\` long paths; candidates EM_TEMP_DIR, system temp (GetTempPathW / TMPDIR), the checkpoint folder; every failed attempt is named in the error. Total decompressed size limited (16 GiB, EM_EMZ_MAX_MIB). `mwcli --selftest49` + `Run 4.9 checks.bat` (15 checks); CI step with a write-denied TMP/TEMP folder.
- Clang: `leave{T, {}}` copy-list-initialised a FlatHist through its explicit constructor; now `FlatHist()` (same 64-slot histogram). mw.cpp and mwcli.cpp compile with Clang 18 and GCC 13 (C++20, -Wall -Wextra), tested.
- Automatic device mode no longer opens CUDA for training calls whose projected scoring work is below 0.5 s (EM_AUTO_MIN_SCORE_SECONDS); GPU Preferred and Hybrid unchanged (open, measure, may fall back to the CPU). Same strategy bytes in every mode. `automaticDeviceSkipped`, `automaticProjectedScoreSeconds` in the training report.
- Exact best response: the private small-table cache is sized to the opponent-tuple working set (tuples + 16, 64-4096) instead of 1,024: weighted six-player flop 64.7 -> 28.9 MiB peak RSS, same table builds, time and result bits.
- Dashboard: an empty chart shows its note (chart 7 explains that it needs a second, imported run).
- Ten-seed convergence study (7 games, 8 trainer variants, 518 Holm-adjusted comparisons): no variant is supported as better on the six-player flop at equal time; DCFR and RM+ worse under sampling; opponent exploration 0.4 worse; own hands + baseline better at equal deals in small games only. **Default trainer unchanged.**
- EMZ1 level study: default level 6 kept.
- Tests: `tests/v49.test.js` (8). Unchanged: tournament rules, training code and state bytes (golden hash), checkpoint formats, CUDA kernels.

# EightMax Windows 4.8

- Windows test harness: `End-Section([string]$errorText)` turned `$null` into `''`, so every completed section was recorded as failed (all 4.7 Windows CI runs; `Run self-tests.bat` on a PC). Fixed; real Windows runner now 126 passed, 0 failed, 8/8 sections. `validate_hardware.ps1` did not parse in Windows PowerShell 5.1 (piped `for` statement); fixed.
- Continuation suite: evaluation hand indices come from the spec's root actor (4.7 used indices of the 4.5 eight-player study; four-player bubble 24/25 -> 25/25); the 4.5 sequence is unchanged byte for byte; choices recorded in `evaluationHands`.
- Exact/restricted/sampled response evaluation: per-board rank cache, pot layout once per terminal, chip-only utility path, table-cache caps (1,024 small / 64 shared) with a key index; results bit-identical to 4.7 (switches `EM_EV_NO_RANK_CACHE`, `EM_BR_NO_HOIST`, `EM_EV_SMALL_TABLE_CAP=4`, `EM_EV_TABLE_CAP=0` restore the 4.7 path). Exact gains 0.18x time on the six-player flop, 0.15x weighted six-player flop, 0.22x five-player flop, 0.11x four-player bubble.
- Evaluation memory: table histograms reserved/checked against `memoryMiB` (16.0 MiB peak at a 16 MiB budget).
- `tools/independent_br48.py`: independent multi-street best response; agrees with the engine to <= 7.1e-15 up to the six-player flop.
- `--compare`: `qualityChange` classes (improvement / regression / no change / inconclusive / not comparable).
- Dashboard: charts 1b (quality vs time), 7 (algorithm comparison at equal time), 8 (efficiency); trainer labels.
- `mwcli --selftest48`, `Run 4.8 checks.bat`; CI runs selftest47/48 on Windows; CI time limit 180 min.
- Tests: `tests/v48.test.js` (21). Tools: games48, brbench48, convergence48, checkpoint48, sanitize48.
- Unchanged: tournament rules/defaults, training code and state bytes (golden hash), checkpoint formats, CUDA.
- Not done: ten-seed convergence study (no trainer change), training benchmarks, EMZ1 level study, sanitizer pass, physical Windows PC / GPU validation.

# EightMax Windows 4.7

- Mathematical audit: the external-sampling estimator (opponent importance ratios, chance sampling with card removal, stochastically weighted averaging, linear and DCFR weights, RM+, buffered and transactional merges) re-derived; no engine defect found. New independent reference suite `source/reference` (explicit trees, no shared code): Kuhn 2/3, Leduc, three-player push/fold with side pots in chip EV and ICM, weighted ranges; CFR, CFR+, LCFR, DCFR, ES-MCCFR; exact best responses; 28/28 self-checks (Kuhn -1/18, Leduc -0.0856, ICM closed form, side-pot and ICM properties) and z-tests of estimator unbiasedness. A buffering bug in the reference CFR during development was caught by its own known-value checks and fixed.
- Experimental trainer option `ownHandEnumeration` (protocol 4, native only, opt-in): enumerates the updating seat's compatible hands with conditional weights (Rao-Blackwellisation), with an optional vector form of the terminal baseline. Unbiased against the default (`tools/unbiased47.js`, 4,000 seeds, two games); regret variance 10-29% of the default's. Ten-seed study (`tools/convergence47.js`, seeds 201-210, 216 Holm comparisons): with the baseline 11 better / 0 worse at equal deals, 4 / 0 at equal time; alone 10 / 0 and 2 / 1 (slower per second on the fixed-hand final table). Default unchanged.
- CFR+/DCFR: reference studies show their full-width advantage does not carry over to sampling (RM+ 0/7 and DCFR 0/5 worse at equal time); no parameter change.
- `info.trainer` metadata (estimator, weighting, regret matching, exploration, estimators, experimental/validatedDefault).
- `mwcli --verify` (exact, restricted lower bound, sampled estimate of a lower bound, local action deviations; positions, stacks, relative gains, Bonferroni-simultaneous intervals, coverage), `--compare` (game identity, strategy hashes, row overlap, TV distances, per-seat gain differences; exit 3 for different games), `--monitor` (adaptive evaluations, stopping rules, `eightmax-analytics/1` JSON + CSV; final state = uninterrupted training), `--selftest47` and `Run 4.7 checks.bat`.
- `tools/independent_br47.py`: independent river best response (own rules, evaluator, side pots) agrees with the engine's exact gains to about 1e-15.
- Quality tab (`web/lib_dashboard.js`): live training with measured quality, 14 tiles, 7 charts with intervals, checkpoint history and comparison, CSV/JSON export/import; JS analytics equal the native ones bit for bit.
- EMZ1 lossless compressed checkpoints (`native/emz.hpp`, zlib): `--compress`/`--decompress`, every command reads EMZ1; 0.455 of the size on a 14.2 MiB study; CRC-32 per block + SHA-256; 300 fuzzed corruptions refused; resume = uninterrupted. Restore not faster.
- CPU: betting states referenced in the state store instead of copied; 42 studies byte-identical to 4.6; 0.805x and 0.785x time on two of five workloads (1 thread), no supported difference elsewhere.
- Host: `/api/memory` reports `peakResidentMiB`. Build: mwcli links zlib (Linux `-lz`, MinGW static); test build cache, v43 and the inherited sanitizer scripts link it too; CI installs the MSYS2 zlib package.
- Tests: `tests/v47.test.js` (13 tests); `tools/sanitize47.sh` (ASan+UBSan, TSan) clean; see RELEASE-4.7.md for full counts.
- Unchanged: tournament rules and defaults, default trainer and its state bytes (golden hash), EMMW4, CUDA kernels and scheduling, PowerShell harness.
- Not done: physical Windows/GPU validation; PowerShell execution; promotion of a new default trainer; cash-game engine (review only).

# EightMax Windows 4.6

- Windows checkpoint continuation (release blocker): the 4.5 self-test on the target PC stopped with "icm45b.state does not exist". The script had discarded mwcli's output, ignored its exit codes and hashed icm45a.state while errors were set to continue, so the native reason was lost (confirmed harness defect). The same sequence passes with the byte-identical 4.5 binaries under Wine, on Linux (also under ASan+UBSan) and on 4.5's hosted Windows CI; the native cause on the PC is still unknown and will now be recorded.
- mwcli: exit 3 (input checkpoint missing/unreadable, with path and OS reason), 1 (refused input, engine reason), 4 (save failed: stage create-temp/open-temp/write/flush/commit/close/replace and the Win32/errno code and text; previous file untouched). Windows replace retried up to ~3 s on access-denied/sharing/lock violations (reported as saveReplaceRetries). `--state-info`, `--continuation-suite` (25 checks, each segment a separate process, full per-process records). Test hooks: EM_TEST_SAVE_FAULT, EM_TRAIN_CANCEL_AFTER_MS.
- Windows self-test: Invoke-Native (command, folder, exit code, stdout, stderr, duration, timeout), existence checks before hashing, eight isolated sections, structured totals/timestamps/artifacts, evidence folder on failure, required-section check; wrapper validation/4.6/windows-release.ps1 never reads a stale report and records a missing one.
- Process-wide memory reservation ledger (native/em_ledger.h): tables, restore, synchronous evaluations, background jobs; refusals (503/413 or queue wait) leave state byte-identical; GET /api/mw/memory with OS resident/peak. Governs the large allocations only; exclusions documented; no hard RSS ceiling claimed.
- Automatic scheduling: no code change. The 4.5 "21% slower" finding came from 3 blocked samples (Automatic's best run beat every CPU run); cold Automatic does not touch the CUDA driver (tested). validate_hardware.ps1 section 11: interleaved modes, 9 rounds, bootstrap 95% interval, scheduling counters per run.
- Convergence: tools/convergence46.js, seeds 101-110, opponentExploration 0.05/0.075/0.15 vs 0.1, six games, 216 Holm-adjusted comparisons on log NashConv: 0 better, 0 worse. Default unchanged; no strategy-quality improvement claimed. 4.5 data re-analysed on the log scale.
- Tests: tests/v46.test.js (continuation suite, state-info, exit codes and save faults, cancellation, memory ledger x4, cold Automatic, multiway invariants on five games with 1-24 thread bit-identity, coverage budgets at 16/24 workers). tools/sanitize46.sh (ASan+UBSan, TSan incl. host stderr capture), tools/bench46.js, tools/ps_balance.py.
- Sanitizers found two undefined-behaviour sites in the vendored QuickJS (float-to-int cast of out-of-range doubles in JS_NewFloat64; memcpy from NULL with length 0) when a checkpoint is restored through the host: fixed (results unchanged). Further QuickJS-internal UB (signed shifts) is excluded from UBSan in sanitizer builds (ASan/TSan still apply). cppcheck: a defensive NULL guard for checkpoint uploads.
- Unchanged: tournament rules, training algorithm and state bytes (golden hash), checkpoint formats, CUDA kernels, Automatic rule, deadline tolerances.
- Not done: any run on Windows PowerShell or a physical GPU; CUDA acceleration of longer workloads; a better-converging trainer; cash-game support (architecture review only).

# EightMax Windows 4.5

- Coverage memory budget (release-blocking): the audited overrun is reproduced against the archived 4.4 table (`tests/coverage45.cpp`: 1 MiB allowance, 32,768 information sets, 1,425,408 bytes live, +35.9%) and repaired. Cause: the key limit was `coverageMiB / 32 bytes`, the largest table generation alone was sized to the whole allowance, and the retired generations (kept for lock-free readers), the three sketches, a replacement abandoned by a stop, and every worker's 512 KiB filter were not counted. 4.4's own figure for a 64 MiB budget is 89.5 MB of slots.
- `coverageMiB` is now a hard ceiling on LIVE bytes (`emcov::Budget`): every generation including retired ones, descriptors, sketches, the set object with its lock cells and all worker filters are reserved before they are allocated (overflow-checked compare-and-swap; a refusal allocates nothing). Generation sizes are planned to fit; the documented capacity `coverageMiB * 2^20 / 32` exact keys is kept inside the ceiling (the last generation may be filled to 3/4). Abandoned replacements are released at once. Exhaustion or a failed allocation never corrupts the set: `coverage.memory.status` = `keyLimitReached` / `budgetExhausted` / `allocationFailed`, counts become labelled exact lower bounds, EVs are unaffected.
- `coverage.memory` in every action-EV answer: budget, peak, live, table, retired-generation and worker-filter bytes, generations, refused reservations, `withinBudget`, `status`, `countsExact`. Per-seat response-gain tables and the `EM_EV_MERGED_COVERAGE` path draw slots and sketches from one pool (4.4: sketches outside; merged table had a second allowance).
- Process memory: background jobs are charged `memoryMiB + coverageMiB` against the evaluation pool (4.0-4.4: `memoryMiB` only, so two jobs with `coverageMiB` 4096 could hold 8 GiB unseen); `coverageMiB` is validated at submission; job status shows `coverageMiB` and `chargedMiB`.
- Windows numbers: `mwcli --ieee-sweep` (200,000 generated doubles, digest of all printed characters). It found that the MinGW-w64 runtime `strtod` (and `__mingw_strtod`) returns the neighbouring double for some values just below a power of two (|x| < 1e-150 or > 1e195; 41 of 600,000 swept values). JSON numbers and CLI arguments are now parsed with `std::from_chars` (correctly rounded, runtime-independent): 0 mismatches in the Windows build. Printing was already identical (same digest as Linux).
- 4.4 self-test defect found on real Windows: `[decimal]::Abs` does not exist in Windows PowerShell 5.1, so the 4.4 `Run self-tests.bat` stopped at its first one-ULP check. Fixed (`[math]::Abs`).
- ICM kernel: 45% of eight-player ICM training instructions were in the finishing-set recursion, bound by divisions. Five or more live players now use a two-lane SSE2 kernel performing the same IEEE operations (bit-identical: `tests/icm45.cpp`, 240,000 evaluations against the archived 4.4 routine; trained states byte-identical). Kernel 1.4-1.5x for 6-8 players; eight-seat linked ICM training 1.13x (1 thread) to 1.19x (4 threads); chip-EV and fixed-hand push/fold training unchanged.
- Convergence (no improvement claimed): two new opt-in trainer options, `chanceSampling: "latin"` (Latin-hypercube private hands, exactly the default marginal distribution per deal) and `opponentExploration`. Ten seeds, six games, exact best responses, 288 Holm-adjusted comparisons: latin 0 better / 0 worse of 72, latin+baseline 0 / 0, exploration 0.05: 4 / 0, exploration 0: 0 / 1 (and stalls on several games). The default trainer is unchanged and writes the 4.4 state bytes (golden hash in the tests).
- Multiway postflop: `tools/stability45.js` (NashConv and root-strategy spread across seeds for board textures, stack depths, betting abstractions, 4-6 player flop/turn, bubble and final-table ICM at two budgets); property test of 16 generated 3-6 player all-in river games (side pots, weighted ranges, chip EV and ICM): seat values sum to the pot / prize pool.
- CUDA scheduling: no code change (nothing could be measured on a GPU). `Validate CUDA hardware.bat` section 11: small / medium / large evaluations per mode in cold processes, VRAM peak against `gpuMiB`, coverage peak against `coverageMiB`, bit-pattern agreement, cold Automatic against the best fixed mode.
- Tools: `tools/bench45.js`, `tools/icm_bench45.cpp`, `tools/stability45.js`, `tools/wine45.js`, `tools/sanitize45.sh`; `Run self-tests.bat` section v45 (sweep digest, coverage budgets, golden training hash, continuation after a capped evaluation, job-pool refusal).
- Tests: 434 passed, 0 failed, 0 skipped, 0 timed out on Linux from a clean build (424 inherited + 10 in tests/v45.test.js), plus tests/coverage45.cpp (46 checks) and tests/icm45.cpp; ASan+UBSan and ThreadSanitizer clean (`tools/sanitize45.sh`); 22 Wine checks pass; the repository's Windows workflow passes on a hosted Windows runner (real Windows and PowerShell 5.1, no GPU; 34 Linux-only tests skipped there). One inherited test (`4.2 coverage`) failed during development because the first 4.5 report put worker-count-dependent bytes into the `coverage` object; the report was changed, not the test.
- Unchanged: tournament rules (0.5/1 blinds, 0.1 bb individual antes, 2.3 bb eight-player pot, optional big-blind ante), default training algorithm, checkpoint formats, CUDA kernels, Automatic arm selection, deadline tolerances.
- Not done: physical RTX 4060 Ti validation; scheduling changes; a training method that improves strategy quality; thread scaling of small-batch linked training; browser checkpoint ceiling.

# EightMax Windows 4.4

- Windows numerical validation (release-blocking): the 4.3 self-test failure `15.670177585564112` vs `15.670177585564113` came from the test harness, not the solver. Windows PowerShell 5.1 reads a JSON fraction as System.Decimal and the test cast it to `[double]`; Decimal to Double rounds twice (integer above 2^53, then the division) and lands one ULP below. Shown by the report itself (the uncast field prints `...113`), by an exact-arithmetic model (`tools/ps_number_model.py`: of the ten reference values it changes exactly that one, by exactly one ULP) and by the Windows build under Wine printing the reference bits. Not yet re-run on Windows.
- IEEE 754 bit patterns: `evBits` beside `ev`, `gainBits` beside `gain`, `valueBits` in `mwcli --session`; `mwcli --ieee`, `mwcli --ieee-verify`, `GET /api/mw/ieee-probe` (26 probes: one-ULP neighbours, negative, subnormal, 1e+-300, above 2^53). `tools/test_windows.ps1` and `tools/validate_hardware.ps1` compare bit strings (equity: exact integer share units); no comparison of re-formatted numbers remains; a failed self-test check is recorded and later checks still run. No assertion removed, no tolerance added. Policy: `validation/4.4/NUMERIC-POLICY.md`.
- Sampled-EV deadline (release-blocking): after the stop 4.3 merged every worker's coverage table (measured 8 ms after a 100 ms limit on 1 thread, 98 ms after 600 ms on 4 threads). 4.4 fills one lock-free request-wide set while the workers run (`SharedCoverage`, `WorkerFilter`); nothing proportional to the work remains after the stop. See RELEASE-4.4.md section 2 for the interleaved 4.3/4.4 overrun distributions. Two further post-stop costs removed: the approximate-count sketches of a capped coverage set are back-filled when the key limit is reached (not after the stop) and updated lock-free; the per-worker key memo is a direct-mapped cache released in one call (4.3: up to 262,144 heap nodes per worker freed after the response). Tolerances unchanged (50 ms idle, 150 ms loaded). `deadline.phasesMs` reports where the time of a request went; `partialResult` reports completed and discarded-in-progress samples, weights and the residual limitation.
- Coverage: counts identical to the 4.3 merge and to the independent audit for every thread count; exactness now depends on the union of keys, not on the number of workers; lower memory. `EM_EV_MERGED_COVERAGE=1` keeps the 4.3 path. The set and the memo start small and grow with use; new tables are touched once by the thread that creates them; inserting threads share no lock word or per-key counter (two candidate builds that were slower than 4.3 on short requests and on a two-million-key four-thread request were rejected by the interleaved benchmark and corrected before release). A larger table is prepared while other threads keep inserting, and no promotion is started or continued while a stop is pending. `tests/coverage44.cpp` (55 checks, also under TSan and ASan+UBSan).
- Automatic device mode: your 4.3 hardware report shows warm Automatic staying on the CPU (48.4 ms at 1 thread) where GPU-preferred took 28.3 ms, and using only the slower pull split when it did use the device. Once the device is verified, 4.4 measures whole-table time for CPU, GPU pull and GPU preferred per (thread budget, table size) class and uses the fastest, re-measuring 2 of every 32 tables; warm-up estimate 0.1 s (measured start-up 0.064-0.098 s). `EM_GPU_AUTO_MODEL=4.3` restores the old rule. Validated by decision unit tests (`tests/auto44.cpp`) and the CUDA driver test double only: no GPU timing was measured and no GPU speed-up is claimed.
- Convergence: ten seeds, six games (heads-up river and heads-up turn with exact exploitability; three-player river; four-player ICM bubble with weighted ranges; six-player flop; eight-player final table), six variants, exact best responses, 360 Holm-adjusted comparisons, checkpoints to 1,000,000 deals where practical, plus four further candidate schedules. No variant is better on every game (DCFR(1,1,2): better only at equal time on the two ICM push/fold games, worse heads-up postflop; RM+ worse everywhere; variance-reduction options: no supported difference). The default trainer is unchanged and no improvement in strategy quality is claimed.
- Multiway postflop accuracy: `tests/v44_postflop.test.js` - rules walk of about 700 explorer nodes in ten trees against independently coded rules (chips, legal actions, minimum raises, all-ins, transitions, chance, blockers, strategy normalization), chip conservation, ICM prize-pool sums, agreement of the best-response and action-EV evaluators (1e-10), tables vs per-board enumeration (1e-12), sampling vs exact. No engine defect found.
- Shared showdown tables, tournament rules (individual 0.1 bb antes, 2.3 bb eight-player pot, optional big-blind ante), checkpoint formats, CUDA kernels and context handling: unchanged. Exact evaluations and training measure within noise of 4.3; 4.3 and 4.4 write byte-identical states.
- Tests: 424 passed, 0 failed, 0 skipped, 0 timed out (404 inherited + 15 in tests/v44.test.js + 5 in tests/v44_postflop.test.js); ASan+UBSan and ThreadSanitizer clean (`tools/sanitize44.sh`).
- Windows tools: `Run self-tests.bat` (section v44, continue after failure), `Validate CUDA hardware.bat` (bit-pattern comparisons; section 10: Automatic on a warm device against CPU-only, GPU-preferred and the 4.3 rule). Windows executables checked under Wine only. No physical Windows desktop, Windows PowerShell or NVIDIA GPU was available: nothing in 4.4 has been run on Windows or on a GPU.
- Not done: no CPU speed-up of exact evaluations (profile: scoring 82% of a one-thread request, already parallel), no persistent worker pool, no kernel or transfer changes, no new training algorithm, no 4.2 rebuild (sources not supplied).

# EightMax Windows 4.3

- Shared showdown tables: one table per request instead of one per worker and per response-gain seat (the RTX 4060 Ti report showed 753,984 boards scored for a 376,992-board exact EV on >= 2 threads and 3,015,936 for eight-seat gains). Tables are built cooperatively in 16,384-board chunks by the owner, helper threads within the request's thread budget and other workers that need them; the device pulls batches of chunks; CPU threads count rank patterns of device-scored chunks. Tables below one chunk stay per worker. Bit-identical EVs and gains (integer histograms; order-independent). `EM_EV_PRIVATE_TABLES=1` restores 4.2 behaviour.
- Fused full-seat rank patterns: branch-free dense rank (`fullPattern`, 5.8x faster than 4.2's per-board code), flat open-addressing histogram, board suit masks shared by all seats. Pattern counting on the eight-player fixture: 38 ms -> 6 ms per table (1 thread).
- Measured (4 CPUs, CPU only, 5 runs, identical numbers): exact eight-player ICM root EV 1.18x (1 thread), 1.65x (2), 2.76x (4); after two shoves 2.80x; two hands per seat range EV 22.3 s -> 10.2 s; exact eight-seat response gains 5.10x (1 thread) to 3.94x (4). Training states byte-identical; equity, sampled EVs and restricted gains unchanged within noise. Regression: sampled one-decision response gains about 5% slower (interleaved A/B).
- GPU lock contention: the 4.2 waits came from duplicate tables (a second worker waiting for the first worker's CUDA start-up and verification). Driver double, GPU-mode eight-seat gains: 2.48 s summed lock wait -> 0.
- CUDA lifecycle (4.2 context guard unchanged): one context, module and verification per process; Automatic opens the device on a background thread once its warm-up is spent and never stalls a table on start-up; `EM_GPU_PREWARM=1` (desktop host); idle release of pooled buffers after `EM_GPU_IDLE_RELEASE_S` (default 60 s); `GET /api/mw/gpu-status`; `mwcli --session` for cold/warm, sequential, concurrent, idle, cancelled and budget-refused runs in one process. Verification and the first device batch are reserved before CPU helpers start (GPU/hybrid always get a share).
- Automatic cost model (`autoChoice43`): CPU table time (measured ns per evaluation / building threads) against one measured device batch; device joins when > 1.25x; busy or opening device -> CPU without waiting.
- Coverage capacity: `coverageMiB` (default 64 MiB = 2,097,152 exact keys; 4.2: fixed 524,288), 16-byte slots, shared byte pool, `distinctCountKind` exact/lowerBound and labelled HyperLogLog `distinctEstimates` once capped. Verified to 2,000,000 information sets with 1-16 workers against sorted references (116 checks).
- Convergence study (10 seeds, 3 games, 6 variants, exact NashConv, equal samples and equal time, Holm over 160 comparisons): DCFR(1,1,2) better on eight-player push/fold but worse on the three-player river and four-player turn; RM+ worse everywhere; terminal baseline/expectation no supported difference. Default retained; training unchanged.
- Fixed during development: a ThreadSanitizer data race on the table cache's LRU clock; wait polls counted as table work; hybrid giving the device no share.
- Tests: 404 passed, 0 failed (389 inherited + 15 in tests/v43.test.js), plus tests/table43.cpp, tests/coverage43.cpp; ASan+UBSan and TSan builds clean. Two assertions describing replaced 4.2 Automatic behaviour amended (see RELEASE-4.3.md section 7).
- Windows tools: `Validate CUDA hardware.bat` section 9 (cold vs warm CUDA per mode and thread count, lifecycle scenarios); `Run self-tests.bat` 4.3 checks. No physical Windows desktop or NVIDIA GPU was available; CUDA timing on the RTX 4060 Ti is pending your validator run.
- Unchanged: CUDA kernels (score.cu / score_ptx.hpp), training, tournament rules, checkpoint formats.

# EightMax Windows 4.2

- Fixed strategy-coverage accounting (release-blocking reporting defect): the 4.1 table stored `key | 1` and re-inserted stored values on merge (probe start from a different hash), so an information set observed, merged and observed again counted twice (reproduced: 2 instead of 1); `key | 1` merged keys 2k and 2k+1 when their probes met; and the caller XOR-ed the seat into bits 62-63 of `rowKey`, whose state field uses bits 37-63. New `native/coverage.hpp`: unmodified 128-bit keys (row identity / synthetic key space), probe start from the original key, merge = set union, growable table (cap 524,288 keys, flagged), distinct sets with a stored row / with the fallback reported separately from lookups. Verified against a `std::set` reference (forced collisions, 1/2/4/8 workers, random merge orders, repeated merges, 300,000 keys; ASan/UBSan/TSan) and end to end against the new `EM_COVERAGE_AUDIT=1` reference for exact and sampled EVs and response gains (e.g. 8-player push/fold exact EV: 4.1 reported 318 distinct sets, 4.2 and the audit 319, identical for 1-8 threads). Regrets, strategies and EV arithmetic were not affected.
- Fixed the multithreaded CUDA EV-table failure (reproduced with a driver test double that enforces per-thread current contexts; not yet confirmed on physical hardware): 4.1 created its context with `cuCtxCreate` (current only on the creating thread) and called the driver from EV worker threads without a current context, so memory-info/allocation/launch failed with CUDA_ERROR_INVALID_CONTEXT and buffers could not be freed. The double reproduces the 4.1 hardware report exactly (message, 65,536 GPU boards = verification only, identical EVs) plus 2 MB of unreleased device memory. 4.2 retains the primary context (cuCtxCreate + pop as fallback) and makes it current through a balanced RAII push/pop for every call; verification now runs under the device lock (removing a two-worker race); device state is atomic; buffers are released on the owning context. With the double: 0 invalid-context calls, balanced pushes/pops, 0 bytes at exit, GPU-preferred mode scores 688,448 of 753,984 boards on the device (the rest is the CPU verification), identical EVs for 1-24 threads and every mode.
- CUDA diagnostics: every failure records driver call, result code, error name and description, host thread, context state, requested bytes, free/total VRAM, budget, reserve, launch geometry and whether the CPU took over (`execution.gpuErrors`). Budget, VRAM-reserve and out-of-memory refusals send one table to the CPU; other driver failures or a CPU mismatch disable the device for the process. Board counts are committed only after a range succeeds (no double counting, nothing omitted).
- GPU budget validation corrected: the 4.1 validator expected a 1 MiB budget to force CPU fallback, but the equity kernel requests 2,671 bytes. New `gpuBudgetBytes` (equity and EV requests) and `gpuRequestedBytes`; budgets are checked before any driver call; the validator tests request-1 (refused, identical CPU result, no allocation) and exactly the request (GPU, peak = request). VRAM protection (budget and max(1 GiB, 25%) reserve) unchanged.
- Exact EVs and exact/restricted best responses: rank-pattern histograms per seat subset are projected from one full-seat histogram per table instead of re-counting every board per subset (profiling: 96% of an eight-player seat's exact best response was pattern counting, 3% board scoring). Bit-identical results; `EM_EV_DIRECT_PATTERNS=1` keeps the 4.1 method. Eight-seat exact response gains 19.3 s -> 0.81 s (1 thread), 4.9 s -> 0.24 s (4 threads); eight-player exact root EV 1.26 s -> 0.08 s.
- Automatic device selection: CUDA is started only after the process has spent at least the expected start-up time (0.3 s, `EM_GPU_INIT_ESTIMATE_S`) on CPU table work; then verified bit for bit and used only when measured >= 10% faster than one CPU worker. GPU-preferred waits at most `gpuWaitMs` (default 2,000 ms, cancellable) for a busy device. Results report requested and observed device, CUDA state, a per-phase time profile and process device-memory peak.
- Tests: `tests/v42.test.js` (16 tests), `tests/coverage42.cpp`, `tests/cuda42.cpp`, `tools/gpu_stress42.cpp` (plain, TSan, ASan). The CUDA driver test double now enforces context rules and tracks allocations. v40/v41 tests whose workloads became faster than their deadlines run with the retained 4.1 pattern method (assertions unchanged); one v41 decision-accounting sum includes the new warm-up category.
- Hardware utilities: `Validate CUDA hardware.bat` re-runs the 4.1 failing configurations (requested vs observed device, CUDA errors, boards, time, VRAM), budget checks, response gains with 1-24 workers and `gpustress.exe`. `Run self-tests.bat` adds coverage-audit, thread-invariance and pattern-projection parity checks. No physical Windows desktop or NVIDIA GPU was available; see RELEASE-4.2.md for what is and is not verified.
- Unchanged: training (byte-identical states), tournament rules, CUDA kernels (score.cu / score_ptx.hpp), checkpoint formats.

# EightMax Windows 4.1

- Fixed unsafe numeric conversions (release-blocking): the background-job API converted JSON numbers such as `memoryMiB: 1e300` to 64-bit integers before validation (UBSan: `ev_jobs.h:153 ... outside the range of representable values`, host aborted). An audit with a sanitized desktop host found undefined behaviour in 10 of 16 probed input paths in 4.0 (job API, equity, build, solve, node path, report weights) plus further unchecked casts (float narrowing, legacy checkpoint fields, `--port`, `EIGHTMAX_GPU`, infinities accepted as integers, `(double)LLONG_MAX` bounds). New `native/num_safe.h` checks type, finiteness, integrality, representability and range before every conversion; requests are validated before anything is converted; invalid values return 400 with the field named (413 for memory above the pool), never a silent clamp or default. 4.1: 16/16 paths refused, 0 UBSan reports.
- Investigated the intermittent 4.0 Windows CI failure of "solve startup failure rolls back and supports concurrent retry/cancel": reproduced under load on Linux (1 of 12 runs); the test compared `/api/status` including the live `residentMiB` measurement. Test corrected (job state still compared exactly). Fixed two real job defects found in the audit: queued jobs had their queue time subtracted from `timeLimitMs` (the evaluation clock started at submission), and a cancel during requeue re-queued the job. New stress tests (concurrent starts, rapid create/cancel, shutdown with running jobs) pass under ThreadSanitizer with 0 reports; CI repeats them five times on Windows.
- Action-EV statistics: sampled comparisons now use simultaneous paired intervals for all action pairs (max-|t| from the estimated joint covariance of the common-random-number estimates) and Hsu MCB bounds against the best of the other actions, which account for picking the highest estimate; Holm-adjusted p-values as a cross-check. New classes `supportedBest` and `highestEstimate` (not established); equivalence only with a margin and inside the simultaneous interval. Simulated family-wise error 4.3-5.9% versus 20-50% for the 4.0 rule with 4-8 equal actions (tests/stats41.cpp). EV numbers unchanged.
- Work accounting: every EV and response-gain result reports tree visits, board runouts, board evaluations, tables, ICM evaluations, samples, rejected draws, best-response work, GPU batches and worker tasks. New `maxBoardEvaluations` budget (exact: 422 with no numbers; sampled: labelled partial).
- Response gains run seats in parallel with bit-identical results for every thread count (8-seat exact best response 19.1 s -> 4.7 s on 4 threads; six-player flop sampled gain 2.59 -> 0.87 s).
- Explorer: board-evaluation and memory limits, work summary, adjusted labels with simultaneous intervals, and a Strategy quality panel (background per-seat response gains with evaluator, interval, samples, seed, history).
- CPU/GPU: per-table scheduling decisions and peak VRAM reported; GPU verification no longer counted as a GPU table. CUDA kernels unchanged.
- Convergence study of DCFR(1,1,1)/(1,1,2)/(1,1,3)/(3,1,2) with exact NashConv, five seeds, Holm over 64 comparisons: none better than the default, some worse; training unchanged and byte-identical to 4.0.
- Measured regressions: single-threaded sampled EVs 2-22% slower; heavy exact traversal (linked preflop-to-river, 4 threads) about 2% slower; peak RSS +0.2-0.4 MiB.
- Hardware utilities: `Validate CUDA hardware.bat` adds complete-workload CPU/GPU/hybrid/auto timing, peak VRAM, GPU-time cancellation, parallel gains and `physicalNvidiaExecution` with Wine/VM indicators; `Run self-tests.bat` adds 4.1 checks. No physical Windows desktop or NVIDIA GPU was available. See RELEASE-4.1.md and validation/4.1.

# EightMax Windows 4.0

- Fixed the action-EV time-limit defect: an eight-player preflop ICM exact EV with fixed hands and a 100 ms limit ran 10.2 s in 3.9 (and returned an "exact" result after 8 s at another node). A shared monotonic deadline, cooperative cancellation and adaptive polling now cover every expensive loop (runouts, showdown tables, opponent and best-response tuples, chance cards, ICM terminals, rejection retries, subtree sizing, CUDA batches); measured 101-103 ms for a 100 ms limit on Linux, under Wine and on a GitHub Windows runner, cancellation in about 1-2 ms. Timed-out exact evaluations return HTTP 408 with no numbers; partial sampled results need at least minSamples samples and are labelled partial.
- Added background evaluation jobs to the desktop host (`/api/mw/jobs/...`): validation before queueing, bounded worker pool, FIFO queue with a memory pool, progress, results, cancel, release, configuration. Explorer queries and status keep working during evaluations; mutations of the study are refused while it is read; solver state is provably unchanged (byte-identical exports, deterministic continuation around jobs).
- Exact EVs: per-deal showdown tables reduced to integer rank-pattern histograms (CPU, CUDA, hybrid; GPU verified against the CPU before use), multithreaded work items with item-order reduction; sampled EVs in fixed per-seed blocks. Results are bit-identical for every thread count and device. 3.9 vs 4.0 exact EVs agree to <= 7e-13 relative. Eight-player push/fold root 24.5 s -> 2.0-2.4 s (1 thread, several measurements), 1.3 s with threads; linked preflop-to-river exact case finishes in 91 s with 4 threads (3.9: not finished in 300 s).
- Statistics: `equivalentToBest` no longer means "within 1.96 SE". Per-action classifications from paired differences (differenceSupported, differenceUncertain, practicallyEquivalent only with an explicit margin via two one-sided tests, insufficientSamples; exact: highest/exactTie/withinMargin/lower), difference intervals and plain-language interpretations.
- Coverage: policy lookups, stored/fallback rows, distinct untrained information sets, probability-weighted fallback shares (actions, opponent ranges, samples), warning levels with thresholds, selectable fallback policy and fallback sensitivity analysis.
- Response gains: new restricted best response (first street, backward induction; equals the exact best response on single-street studies to 1e-8), mode labels, per-seat timing and lookups.
- Explorer: evaluations run as jobs with status/progress/cancel; controls for method, utility (ICM or chip EV), time limit, visit budget, CPU/GPU/hybrid processing, equivalence margin and fallback; classification labels and coverage warnings.
- Investigated convergence (four games, five seeds, exact NashConv): no existing variant beats the default linear averaging at practical budgets; training unchanged and byte-identical to 3.9.
- Measured regressions: single-threaded sampled evaluation up to ~10-15% slower in three- and six-player spots; peak RSS +0.1-0.7 MiB.
- Tests: 17 new tests in tests/v40.test.js (all 341 earlier tests unchanged); TSan/ASan/UBSan and cppcheck pass; Windows runner: 349 passed, 0 failed, 9 skipped. Windows self-test and hardware validation scripts extended. No NVIDIA GPU was available: CUDA EV acceleration is untested on real hardware. See RELEASE-4.0.md and validation/4.0.

# EightMax Windows 3.9

- Fixed the explorer defect where numeric fields were silently coerced (`"rangeSeat":"nonsense"` read as "acting seat"; strings, booleans and null in `offset`/`limit` read as defaults). Explorer, action-EV and response-gain requests are validated against a strict schema: wrong JSON types, null, fractions, out-of-range or negative integers, unknown/duplicate fields, malformed arrays, unsupported action paths, duplicate or board-blocked cards, invalid hand indices, mismatched study/state identifiers and requests over 64 KiB return HTTP 400/409/413 with the offending field named. The desktop host and `mwcli --node` share the validator.
- Added native action-specific EVs (`native/action_ev.hpp`, `POST /api/mw/ev`, `mwcli --ev`): EV of every legal action, the stored mixed strategy and their differences, per exact hand and for the reach-weighted range, under a named continuation policy (average or current). Opponent ranges are conditioned on their own path strategy and card removal; future cards, later actions, side pots, unmatched-chip returns, eliminations and ICM are evaluated with the engine's own rules. Exact enumeration when the work fits a visit budget, otherwise Monte Carlo with exact-posterior rejection sampling, common random numbers, seeds, standard errors, 95% intervals, paired standard errors, time limits and cancellation. Missing strategy rows are either substituted uniformly with the affected probability share reported, or refused. Bounded results cache, cleared by training and imports.
- Added per-seat response gains (`POST /api/mw/response-gain`, `mwcli --gain`): exact best responses over exact private cards inside the betting abstraction (exact exploitability for heads-up chip EV; NashConv otherwise, without an exploitability claim), and for large multiway studies a sampled one-shot deviation gain per seat with independent selection and evaluation streams, reach probability and standard errors. Every seat is reported; the summary does not replace them.
- Explorer interface: EV tables with method, policy, samples, ± intervals, best/equivalent actions and fallback markers; matrix modes for strategy, EV of an action, EV minus mixed-strategy EV and EV standard error. Classes without computed EVs stay empty.
- Training code is unchanged: 3.9 produces byte-identical states to 3.8 in all ten benchmark scenarios. No CUDA code changed.
- Added 14 regression tests (341 total) including an independent JavaScript EV and best-response reference, a hand-built heads-up game, Compact/Detailed group-mapping parity against the JavaScript implementation, sampled-versus-exact coverage, host HTTP 400 checks and cache invalidation; ASan/UBSan runs; ten-scenario 3.8/3.9 benchmark; convergence measurements from 4,000 to 500,000 sampled deals. See RELEASE-3.9.md and validation/3.9.
- Rebuilt EightMax.exe, mwcli.exe and the offline interface (cross-compiled; tested under Wine, not on physical Windows or an NVIDIA GPU).

# EightMax Windows 3.8

- Profiled the 3.7 native external-sampling engine (instruction-level) on the ten benchmark studies. Repaired the measured hotspots without changing any result: ICM finishing-set sums and places are built incrementally (no per-mask rescan, no libgcc popcount call), terminal ICM results use a budget-scaled exact cache, betting transitions and terminal pot layouts are cached per worker, and the betting states of hot committed states are stored once. Every exported state is byte-identical to 3.7 for equal settings (240 paired runs, 1 and 4 threads, all estimators).
- Added a native-backed strategy explorer for open native studies (the interface control is in Native checkpoint recovery for desktop studies; the host API also serves an idle live native study): preflop, flop, turn and river decision points, validated action paths, chance-card selection, legal actions and bet sizes, pots, stacks, live/folded/all-in seats, 13x13 matrix, per-combo frequencies, range reach, aggregate frequencies, average versus current strategies, card blockers and coverage. The host returns one node per request (at most 1,326 hands). Unsolved branches are refused, never synthesized. EVs are not shown because the stored state does not contain them.
- Added a restoration memory estimate computed from the archive counts before the large allocations. Restores that cannot fit are refused immediately with the required and available MiB. The estimate matched the restored live tables exactly on five genuine trained states from 157 MiB to 1.55 GiB.
- Added 8 regression tests (327 total), an independent explorer reference checker, a genuine trained-state restoration series, an interleaved native timing harness, sanitizer runs and Windows self-test explorer checks. See RELEASE-3.8.md and validation/3.8.
- Rebuilt EightMax.exe, mwcli.exe and the offline interface. The executables were cross-compiled on Linux and were not executed on Windows or on an NVIDIA GPU for this release.

# EightMax Windows 3.7

- Added streamed reconstruction of a live C++ external-sampling study from a portable or stored generation. The prior state survives failed imports, and the resumed engine can train, expose per-hand root averages, stop and save again.
- Added spending limits for restore RAM and checkpoint storage, available-memory detection, conservative disk forecasting, progress, cancellation, and configurable retention of two or three validated generations.
- Added streamed CLI native import/export, preallocated row indexes, and lossless host-side export. Protected RNG, average tables, regrets, state identifiers and deterministic continuation.
- Reduced repeated work in native betting-state traversal and equal-contribution pots. Added an optional external-sampling fold control variate and corrected long-horizon DCFR discount arithmetic.
- Reduced repeated pilot calculations and exposed measured CPU scoring calibration data. CPU-only and CUDA-assisted routes share the same sampled deals.
- Rebuilt the Windows executables and offline interface. Added native restoration, memory pressure, deterministic continuation, mathematical comparisons and hardware validation procedures. See RELEASE-3.7.md and validation/3.7.

# EightMax Windows 3.6

- Replaced the desktop checkpoint request buffer with bounded streaming, incremental hashes, temporary-file verification, disk reserves, cancellation, timeouts and protected slot publication.
- Added EMCP36 v1 lossless native and JavaScript table archives. Updated large legacy base64 decoding, desktop file staging, offline import, adoption and recovery diagnostics.
- Added bounded public-edge reuse, allocation-free small bet sorting, traverser-specific chip utilities and optional conditional terminal evaluation. Existing tournament defaults and the JavaScript fallback are preserved.
- Added opt-in timed algorithm trials with response or exact finite-game measurements and retained manual selection.
- Added shared-board deal scoring, improved exact-equity enumeration, verified free-VRAM checks and CPU fallback on slower CUDA batches. Rebuilt the embedded sm_89 image.
- Rebuilt the unsigned Windows x64 binaries and offline app. Added 22 regression cases and reproducible size, fault, continuation, accuracy and performance utilities. See RELEASE-3.6.md for results and open hardware checks.

# EightMax Windows 3.5



The native host scans three autosave.N.em35 files. Each contains the original study envelope, a monotonic generation number, the save time and a SHA-256 seal over the generation fields and envelope. It validates the payload checksum, schema and restore semantics before admitting a candidate. Timestamps are for display. A checksummed index caches rotation order and retains the highest issued sequence when a slot disappears.

Saving writes to a same-directory temporary file, flushes and closes it, then replaces the unused or oldest safe slot. Slot publication commits the new generation. The host verifies the published bytes and rebuilt index before acknowledging success. A process killed after publication can leave a complete new generation even if the caller never received a reply. Check recovery details before retrying an unacknowledged write.

Open Multiway → Checkpoint recovery details to inspect index health, generation numbers and failed validation. Download generation returns a portable .emstudy. The old 3.4 .emstudy slots stay untouched. An intact legacy index supports automatic migration. When order is ambiguous, download candidates or choose Use this checkpoint to start the numbered store. For multiple damaged numbered files with incomplete history, export the survivors, close all hosts, archive the complete autosave file set together, then restart and load the chosen export.

Linux publication uses fsync on the file and parent directory. Windows uses _commit and a same-directory MoveFileExA replacement with MOVEFILE_WRITE_THROUGH. Power-loss behavior on a particular device, controller, network share or filesystem requires measurement there.

## Solver changes

Small grouped fixed-turn JavaScript studies reuse hand evaluations and history keys for identical seat, physical hand and river. Cache admission is bounded by the range sizes and configured strategy memory. A narrowly calibrated JavaScript automatic decision selects full traversal for small two-seat Detailed 60%-pot turn trees. Manual selection and checkpoint traversal are preserved.

Native Detailed grouping appends features directly to the destination string and counts suit blockers with rank masks. GPU scoring recalibrates when the actual batch length changes, avoids duplicate rounded partitions and checks the current VRAM cap even when device buffers already exist. All four processing modes remain available. The eight-seat opening pot is 2.3 BB with 0.1 BB individual antes.


# EightMax Windows 3.4

- Added server-side checkpoint integrity and restore validation, bounded verification memory, a flushed third slot and atomic publication of the generation index.
- Checked thread startup for solve, report and multiway training. Job-start failures preserve prior diagnostics and return a recoverable error.
- Added native grouped full traversal, sparse staged imports, and shared dictionary key storage. Added native/JavaScript parity tests over all starting streets.
- Extended automatic traversal to grouped studies and connected sufficiently large external-sampling batches to CPU/GPU scoring. Rebuilt CUDA images and both Windows x64 executables.
- Added 14 regression cases, fault-injection coverage, cross-version continuation checks and paired convergence measurements. Detailed implementation and reproduction instructions are in RELEASE-3.4.md.

# EightMax Windows 3.3

- **Fixed: negative individual antes were accepted.** The native spec field `anteOf` was not
  validated; a seat with a −0.1 BB ante trained successfully. All native, CLI, heads-up and
  JavaScript entry paths now refuse negative, non-finite, out-of-range and malformed values,
  and the native engine checks chip conservation (`pot0` = common pot + every contribution),
  blinds against stacks, integer counters, pot seats, duplicate hands and combo identifiers.
  `mwcli` refuses non-numeric arguments (3.2 read `abc` iterations as 0). Heads-up configs
  refuse negative weights (3.2 silently dropped them) and fractional card ids.
- **Fixed (JavaScript): a frozen batch could be partly applied** before a non-finite value
  threw, and that partial batch survived the rollback. The batch is now validated first.
- **Native external-sampling DCFR** (`weighting: 'dcfr'`, α/β/γ configurable) with per-row
  lazy discounting, bit-identical to the JavaScript reference for the standard exponents,
  equal to textbook eager DCFR within 1e-9, journaled, checkpointed and fault-injection tested.
  Measured: DCFR(1.5, 0, 2) converges *worse* than linear MCCFR under sampling; linear stays
  the default.
- **Native Compact and Detailed hand groups** for flop and preflop starts and large turns
  (previously JavaScript only): the engine computes the same keys as `seatKey()`; tables are
  bit-identical to JavaScript in 7 configurations, 8–10× faster in measured deals per second (validation/3.3/grouped-native.json).
- **Calibrated automatic traversal:** the cost-model ratio for ≤3-seat turn and river starts is
  refitted from exact equal-time measurements; on two turn trees 3.2 chose external sampling
  where full traversal gave significantly lower exact gain. Decisions are shown in diagnostics.
- **Diagnostics:** algorithm and weighting, traversal decision and reason, native hand groups,
  process peak RSS, a measured bound on GPU benefit for external sampling, and a separation
  of throughput from solution quality. UI: iteration-weighting selector.
- **Validation:** 34 new regression tests (248 total; 2 existing tests updated for lifted 3.2 limitations), sanitizers on all 3.3 paths, cppcheck
  enabled, 10 recovery scenarios byte-identical to 3.2, host stress, 3.2-vs-3.3 benchmarks.
  CUDA kernels unchanged; no physical GPU or physical Windows desktop was available.

See RELEASE-3.3.md and validation/3.3.

# EightMax Windows 3.2

- Made native external-sampling updates transactional and protected checkpoint import and continuation.
- Added aggregate scratch and persistent-capacity limits, host admission checks and committed-deal diagnostics.
- Added tree-cost selection, bounded native river/turn grouping and optional fixed-river batch stratification.
- Rebuilt the executables, offline interface and CUDA images. Added resumable benchmarks, allocation fault injection, cross-version comparisons and a Windows hardware report.

See RELEASE-3.2.md and validation/3.2 for source references, reproducible results and outstanding validation.

# EightMax Windows 3.1

Full details, measurements and limitations: RELEASE-3.1.md; raw results: validation/3.1/.

- **Native external-sampling MCCFR with native betting rules (spec protocol 4).** New
  `source/native/mw_es.hpp` / `mw_es_impl.hpp` generate betting states on demand from the
  study's rules (stacks, earlier and folded wagers, blinds and antes, per-street bet/raise
  abstraction, raise caps, minimum raises, all-ins, side pots, opening permissions) and train
  them with the external-sampling update of `lib_wide.js`. Studies that 3.0 sent to
  JavaScript (sampled betting, trees above the full-tree cap, all preflop studies) now train
  natively: preflop linked and shove/call, flop, turn and river, 2-8 seats, chip EV and ICM.
  Bit-identical to JavaScript in 12 tested configurations, under Linux and (Windows build)
  under Wine.
- **Per-deal action streams** (`actionStreams: 'deal'`, also in JavaScript): deals of a frozen
  batch traverse in parallel with thread-count-independent results. 8-seat linked preflop:
  about 8,900 deals/s on one thread and 16,400 on four (JavaScript: about 950).
- **EMMW4 training state**: parent-first state table plus rows, CRC32, study tag, and a full
  replay of every state through the betting rules before import. JS -> native -> native
  resume is identical to uninterrupted JavaScript training.
- **Automatic full-tree limit replaced**: the tree is counted without being kept; full traversal
  is used up to 20,000 states and native external sampling beyond. The 3.0 attempt allocated
  about 290 MiB of browser heap and 1.3 s before abandoning a 250,000-state tree. 3.0 checkpoints
  restore with the traversal they were trained with.
- **Accuracy per second**: on exactly evaluable benchmark games, native external sampling reaches
  2.2-2.5x lower exact response gain than the 3.0 JavaScript path at equal time (5 seeds,
  95% intervals in RELEASE-3.1.md). Full traversal is unchanged and remains the better choice for
  small trees; no tested variant (CFR+, DCFR, enumeration, stratification) beat the 3.0 default
  with non-overlapping intervals, so defaults are unchanged.
- **CUDA**: kernels rebuilt with NVRTC 12.9 and assembled to SASS for sm_75/80/86/89 (RTX 4060 Ti
  is sm_89), so a CUDA 12 driver suffices; PTX JIT is the fallback. Device probe (name, compute
  capability, VRAM, driver) in `/api/info` and `mwcli --cuda-info`; GPUs below 7.5 are refused.
  New exact multiway all-in equity kernel (integer share units) with CPU reference,
  `/api/equity` and `mwcli --equity`. River starts no longer send work to the GPU. Every GPU
  failure falls back to the CPU with the reason. Physical GPU execution remains unverified.
- **Hardware validation utility**: `Validate CUDA hardware.bat` / `source/tools/validate_hardware.ps1`.
- **Diagnostics**: training progress shows engine, algorithm, players, street, utility,
  device path, threads, native and browser memory, VRAM buffers, visited states, CUDA status and
  the JavaScript fallback reason. No completion percentage is shown for sampled training.
- **Tests**: 201 automated regressions (172 retained, 29 new in `tests/v31.test.js`), counted by
  `tools/run_tests.js` with per-file limits; timeouts and skips are reported separately. Native
  builds are shared across suites (`tests/native_build.js`). Two 2.9 assertions were updated for
  the intended 3.1 behaviour (see RELEASE-3.1.md).
- **Host**: `/api/mw/import` accepts states up to half the application budget (2 GiB maximum).
  Strategy budgets up to 2,048 MiB in the desktop app.

# EightMax Windows 3.0

- Embedded a source and build-configuration identifier in both executables and the offline interface. Packaging checks all three against a fresh fingerprint.
- Added exact native ICM terminal utility, weighted stratified river sampling and linked preflop full-tree training with complete public-card histories.
- Added optional integer CUDA hand scoring with CPU cross-checks, score-stage timing, adaptive device partitions and fallback. Kept CPU Only as the initial device.
- Added advance reservation for sparse immediate updates, frozen-batch RNG rollback on budget failure, native state integrity checks and atomic CLI state replacement.
- Included matched-deal, equal-training-time and worker-count measurements. See RELEASE-3.0.md for release scope and test limitations.

# EightMax changelog

## 2.9 (2026-11-07)

Full details, measurements and limitations: RELEASE-2.9.md; raw results: validation/2.9/.

- **Native C++20 multiway engine** (`source/native/mw.cpp`, protocol in `MW-PROTOCOL.md`)
  for sampled studies with Exact cards, chip EV and full betting trees, used
  automatically by the desktop app. JavaScript stays the reference, evaluator
  and fallback. Training state is bit-identical to JavaScript (tested across
  streets, update schemes, batch sizes, CFR+/uniform options and thread counts;
  the Windows build matches the Linux build byte for byte under Wine).
  7.5× (2-player river), 7.2× (3-player river) and 10.6× (8-player river) faster
  on one thread.
- **Multithreading** within frozen-policy updates (adaptive fan-out, parallel
  merge in deal order; results independent of thread count; ThreadSanitizer
  clean). 8-player river: 2.15× from 1 to 4 threads on this 4-core machine.
- **Accuracy per second:** 2.8's default sampler runs bit-identically and 6.1×
  faster (500k deals: 17.1 s → 2.8 s at 0.038 ± 0.004 bb). **Per sampled deal:**
  own-hand enumeration is the most accurate scheme measured (100k deals:
  0.055 ± 0.011 vs 0.081 ± 0.009 bb, 6 seeds) and is now selectable as
  *Update scheme*. DCFR was evaluated and rejected (worse at every budget).
- Bit-identical sparse ICM sweep (1.9× at 8 players, 18× at 16 players, 3 paid).
- Application-wide memory budget (native host + browser-reported memory,
  default half of RAM, max 8 GiB), pre-allocation refusal for native tables,
  `/api/memory`.
- Browser IndexedDB recovery tested in real Chromium (restart, worker kill,
  aborted and truncated writes, version mismatch, storage quota). Clearer
  recovery and incompatible-version messages.
- Eight-handed validation tests. The third position is now labelled MP.
  Chart validation report (charts unchanged).
- 2.8 → 2.9 JS throughput reproduced under controlled conditions: no
  regressions (all within ±5%, identical EVs).
- Not done: CUDA (no NVIDIA GPU or toolkit available), Windows hardware tests,
  code signing.


## 2.8

Sparse batched regret updates, optional stratified river sampling, accepted-deal counters, cheaper progress checks, durable automatic checkpoint recovery, native process monitoring, checked tree allocation growth and JSON parser/formatter repairs. All nine preflop charts regenerated identically. See RELEASE-2.8.md for measurements and limitations.


## 2.7 (2026-11-06)

Frozen-policy batched MCCFR with reusable, budgeted scratch storage; optional
experimental CFR+; explicit precision presets; periodic stability diagnostics;
expanded iteration limits; native allocation guard and thread-input validation;
safe baseline x64 and runtime AVX2/FMA builds without fast-math; native checkpoint
header validation. See RELEASE-2.7.md for scope and ACCURACY-SUMMARY.md for results.

This release does not claim CUDA, unrestricted eight-player equilibrium, new
chart calibration, or physical Windows hardware validation.


## 2.6 (2026-11-07)

Measured numbers below come from `validation/2.6/` in this package (Linux
x86-64 build machine, 4 cores). The Windows executable was **not run on
Windows** for this release; see "Validation scope".

### Priority 1 – Seven- and eight-player postflop presets
- **Bug:** `multiwayExample()` set `privateMode: n===6 ? 'sampled' : 'exact'`,
  so the 7- and 8-player Flop/Turn/River presets asked for exact deal
  enumeration and all six failed with *"This betting tree exceeds the desktop
  budget"*. (2–5 players used exact; 6 used sampled.)
- **New `privateMode: 'auto'`** (now the default for every postflop preset,
  shown as *Automatic · exact when it fits*). `planMultiwayMode()` runs the
  exact solver's own checks without allocating strategies: betting-tree size,
  joint-deal enumeration with card removal (≤ 4,096 deals, ≤ 2 M search
  steps), public states across the board runouts, state×deal pairs, the
  150 MiB storage estimate, and an estimated per-iteration cost (≤ 2.5 M
  deal-node visits, about a minute for 500 iterations). It picks exact
  enumeration if all of these fit, otherwise sampled deals, and says which
  limit decided it. Preflop studies always use sampled deals.
- Exact enumeration is still used where it is practical: in the shipped
  presets that means 2–5 players at the turn and river and 2–5 players at the
  flop (the flop presets still sample runout cards). 6–8 players use sampled deals.
- The result card shows the chosen mode and why. Checkpoints store the
  resolved mode, so they reload exactly. Auto runs with exact enumeration are
  capped at 5,000 iterations and stop at the target gain.
- Explicitly choosing *Enumerate compatible deals* for a spot that is too big
  still gives the clear budget error (tested).
- Regression tests: every preset, 2–8 players × Flop/Turn/River, builds, trains,
  conserves chips and has normalized strategies (`tests/v26.test.js`).

### Priority 2 – Native Windows engine rebuilt from source
- **Audit:** the 2.5 `EightMax.exe` was the 2.3 host binary with the 2.5 HTML
  patched in by `tools/package_windows.py`. It lacked the 2.5 native fixes:
  messages such as *"Solve the spot before saving it"*, the reserved
  Windows-name check text and *"Averaging exponent must be between 0 and 10"*
  are in `source/native` but not in the old binary.
- `EightMax.exe` is now compiled from `source/native` with MinGW-w64 GCC 13
  (x86-64, static, AVX2 + SSE4.2 engines, CPU picked at start-up). Two builds
  from the same source are byte-identical (`-Wl,--no-insert-timestamp`,
  stripped). `release.sh` checks this every time.
- `source/VERSION` (2.6) is the single version source. `build.js` computes a
  build id (SHA-256 over the engine and interface sources) and puts it in
  both HTML files and `BUILD-INFO.json`. `native/build.sh` compiles the same
  id into the host and will not build if the HTML and build info disagree.
  `/api/info` reports `version` and `build`, and the interface shows a warning
  if they don't match its own.
- `tools/package_windows.py` (the binary patcher) was **removed**. The GitHub
  workflow compiles the host on Windows, tests it with `test_windows.ps1`
  and `test_native_host.js`, records the Authenticode status, writes
  `SHA256SUMS.txt` and zips the release around the fresh host.
- New `tools/test_native_host.js` covers start-up, version and build id, the
  embedded UI being byte-identical to `native.html`, request validation,
  Host-header checks, a known river equilibrium, save → list → load
  (identical strategy), missing and corrupted files, staying responsive
  during a long solve, Stop, and shutdown. It passed against the Linux build
  and against `EightMax.exe` **under Wine 9.0**.

### Priority 3 – GTO accuracy and convergence
- **New measurement:** `exactCheckSampled()` copies a sampled (Wide ranges)
  study's average strategy into the enumerated game and computes each seat's
  exact best response. It runs as part of *Check accuracy* whenever the spot
  can be enumerated.
- **Finding:** on the three-player river from the 2.5 report, the 2.5 "tested
  response" figure (0.242 bb for one seed, 0.000 for the others at 12,000
  iterations) **understated** the true gain. The exact gains of those sampled
  strategies were 0.29–0.45 bb (sampled betting traversal). The old probe
  scored the response's *average* strategy, which still included its early
  uniform play.
- **Response probe fixed:** the response now plays greedily from its
  accumulated values. On full-traversal trees it trains with the opponents'
  actions enumerated instead of sampled, and is scored by exact expectation
  over actions instead of rollouts. On the reference spot its gains are now
  of the same order as the exact gains and stay below them (as a lower bound
  should).
- **Convergence (exact unilateral gain, mean ± 95% CI over 5 seeds,
  `validation/2.6/ACCURACY.txt` §5):**

  | Training | 3,000 it | 12,000 it | 48,000 it |
  |---|---|---|---|
  | sampled deals, sampled betting (2.5 report setting) | 0.905 ± 0.148 | 0.345 ± 0.084 | 0.219 ± 0.085 |
  | sampled deals, full betting (what Automatic traversal uses on a river) | 0.479 ± 0.141 | 0.224 ± 0.041 | 0.099 ± 0.023 |
  | sampled deals, full betting, alternating updates | 0.444 ± 0.106 | 0.204 ± 0.057 | 0.108 ± 0.022 |

  Exact deal enumeration on the same spot: 0.0039 bb after 500, 0.0006 after
  2,000 and 0.0003 bb after 5,000 iterations (6.8 s). Automatic mode
  enumerates this spot, which is the effective fix here. Pot is 12 bb.
- Algorithm variants evaluated against the exact gain (`updates` option,
  default unchanged so 2.5 checkpoints resume bit-for-bit). Alternating
  updates: slightly better per iteration, about the same per second.
  Own-hand enumeration (unbiased, conditional weights): about 8× fewer
  iterations, about the same per second. Regret-matching+ flooring with
  chance sampling: worse, so it was not kept. Conclusion: the remaining
  sampled error is Monte Carlo noise in the deals, falling at about 1/√T.
  None of these variants changes that much.
- Audit results (no change needed): CFR+ regret floor and linear averaging in
  the exact engine; linear MCCFR regret and average weights in the sampled
  engine; the importance-sampling ratios for sampled opponents in external
  traversal (unbiased; the average-strategy weight is unbiased but
  high-variance); collision-rejecting deal sampling (no seat bias); blockers
  and folded-hand card removal (existing tests and new exact cross-checks).

### Priority 4 – Eight-player linked solving
- The pipeline (8-player linked preflop → river, random ranges, 25 bb, 3
  preflop raises, 1 size per postflop street) builds and trains; benchmarks
  are in `validation/2.6/benchmark.json`. Its accuracy is **not certified**.
  Exact enumeration is impossible, and tested responses are lower bounds (8-player
  section of `ACCURACY.txt`).
- Sampled betting traversal now keeps a bounded cache of betting states near
  the root (8,000 states, path depth ≤ 9, postflop only). States are a
  deterministic function of their action path, so results are bit-identical
  to 2.5 (checked on the 8-player flop preset).

### Priority 5 – Tournament antes
- Default stays 0.1 bb per dealt player (0.8 bb with eight dealt). Totals
  scale with the dealt count (tests for 2–8 dealt players, postflop and preflop pots).
- Short stacks preflop: a seat that cannot cover the ante now posts what it
  has and is all-in. Before, it was rejected. Live seats' antes count toward
  their side-pot contributions, so an all-in-for-the-ante player wins only
  what it matched. Antes of other dealt seats are dead money.
- Big blind ante (separate setting): the big blind is posted first and the
  ante from what is left.
- ICM, chip EV and pot display use the same itemized pot.

### Priority 6 – Accuracy testing
- `tools/accuracy_report.js` no longer prints recorded calibration values. Every
  number is recomputed: push/fold vs the independent oracle, heads-up JS/WASM
  exploitability, a known-solution reference game (value 1, bluff ½, call ½,
  EV 2.5), exact multiway gains vs iterations, sampled-vs-exact convergence
  over seeds with 95% intervals, tested-vs-exact responses, 8-player tested
  responses, and FGS invariants. Parameters, seeds, timings and hardware are
  recorded in `ACCURACY.json`. The deep-chart realization fit is listed as
  *not regenerated* instead of being repeated.

### Priority 7 – Performance and stability
- Profiling (V8 CPU profile, 8-player flop): with sampled betting, 26% of the
  time went to rebuilding betting states, 25% to garbage collection and 6% to
  side-pot layering. The bounded state cache above targets that.
- `tools/benchmark.js` runs each configuration in a fresh process (median of 3
  runs, peak RSS) and can run against an older source tree for before/after
  comparisons (`--source=`). Same machine, both run alone
  (`validation/2.6/benchmark-2.5-baseline.json` and `benchmark.json`):

  | Configuration (sampled) | 2.5 it/s | 2.6 it/s | Peak RSS 2.5 → 2.6 |
  |---|---|---|---|
  | 6-player flop, 2 sizes + raise | 964 | 1,032 (+7%) | 113 → 116 MiB |
  | 7-player flop | 923 | 997 (+8%) | 118 → 119 MiB |
  | 8-player flop | 647 | 735 (+14%) | 127 → 126 MiB |
  | 8-player river | 2,232 | 2,940 (+32%) | 99 → 105 MiB |
  | 6-player linked preflop→river, random ranges, 25 bb | 1,240 | 1,157 (−7%) | 136 → 133 MiB |
  | 8-player linked preflop→river | 860 | 858 (±0%) | 142 → 140 MiB |
  | 8-player linked, ICM 50/30/20 | 626 | 606 (−3%) | 154 → 154 MiB |

  Preflop studies don't use the cache (an earlier, larger cache tried during
  development made them slower and tripled their memory). The small
  linked-study differences come from run-to-run noise and the itemized ante
  layers. Every 2.6 run was deterministic across its three repeats.
- The 8-player studies use 16–29 MiB of strategy storage and under 160 MiB
  of process memory at these sizes. Larger trees stop at the configurable
  strategy budget (1–256 MiB) with a visible reason instead of crashing.
- Existing safeguards kept: worker time slices (≤ 55 ms) so the UI stays
  responsive, Stop, checkpoint save/resume (now also tested against files
  saved by 2.5). In the native host test it answered in 2–9 ms during a long
  solve and stopped on request.
- Not done: SIMD or multithreading for the multiway JavaScript engines (they
  stay single-threaded in a Web Worker). The heads-up native engine is
  already multithreaded with AVX2/SSE builds.

### Priority 8 – Packaging and security
- Host check: the native server compared the `Host` header with a
  **prefix** match, so it accepted `127.0.0.1:8708.example.com`. It now
  requires an exact match (tested). Added out-of-memory checks on request
  buffers and JSON strings (cppcheck finding), and a missing `calloc` check
  in the GPU pinned-buffer path.
- Static analysis: `gcc -Wall -Wextra -Wshadow -Wformat=2` is clean in the
  host C files (two shadowing warnings remain in OpenCL kernel code). cppcheck
  reported one real issue (fixed) and one false positive.
- Imported files: `.emstudy` checkpoints are size-limited, checksummed and
  validated field by field, and contain only data. Saved `.em8` solutions are
  checked against the rebuilt tree. Save names are limited to safe characters
  and refuse Windows device names. Nothing from an imported file is run as code
  or passed to a shell.
- `EightMax.exe` is **not digitally signed** (no code-signing certificate was
  available). Windows SmartScreen may warn. Check the file with
  `SHA256SUMS.txt`.
- Old reports moved to `validation/2.3/` and `validation/2.5/`. The obsolete
  patcher was removed.

### Priority 9 – Tests
- 127 regression tests (85 from 2.5 + 42 new) and three packaged UI/worker
  smoke tests. Native host integration tests ran on Linux and under Wine.
- 2.5 compatibility: `tests/fixtures/checkpoints-2.5.json` holds trainings saved
  by the unmodified 2.5 code (sampled, exact, linked). They load in 2.6 with
  identical values and continue identically (linked preflop matches to 1e-9,
  because antes are now itemized).

### Validation scope and remaining limitations
- **Windows:** the 2.6 `EightMax.exe` was cross-compiled on Linux and run
  under Wine 9.0, not on Windows. Run `Run self-tests.bat` on a Windows PC, or
  the included GitHub workflow, before relying on it. Physical-GPU solving was
  not tested. The GPU path was checked only with the CPU emulator.
- Multiway results are **not** certified GTO. Exact unilateral gains are exact
  only for the configured tree, ranges and runouts. In games with three or
  more players, a profile with small gains is still not a unique or
  "unexploitable" strategy. Sampled studies converge at roughly 1/√T. For
  spots that can't be enumerated, the only checks are tested responses (lower
  bounds) and seed spread.
- Full-range 8-player preflop-to-river solving uses abstractions (hand
  groups, a few bet sizes, sampled deals and betting). Its error is
  unmeasured.
- The 15–100 bb chart realization fit was not regenerated.
- The shipped exe has no icon resource (the 2.3 binary had one; no `.rc` file
  was in the source).
