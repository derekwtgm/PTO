# EightMax 5.37

5.37 succeeds 5.36 (release build `7f8469d8a33cab7f`). Build **`7f6da16c6019e6a4`** (BUILD-IDENTITY-5.37.md: every
program's SHA-256, the toolchain, `resultCompatibleWith` and its evidence). Solver API `1.2.0`, additions only
(API-COMPATIBILITY-5.37.md, SOLVER-API-1.0.md sections 3A and 3B). The package sections below (S1, S2, S3, T) are the
development records as each package finished; a "NOT RUN" inside them is the state at that time. The CI results that
came later are in the next section. Nothing here is a claim of GTO accuracy; trained strategies stay approximate.

## Release state: the CI results of build 7f6da16c6019e6a4

Records in this folder (copied unchanged from the eightmax-5.37 branch): WINDOWS-CI-5.37-ROUND-3.md,
WINDOWS-CI-5.37-ROUND-4.md, T-CI-5.37-ROUND-1.md, T-CI-5.37-ROUND-2.md, T-CI-5.37-ROUND-3.md, HU-CELLS-5.37-ROUND-1.md,
HU-CELLS-5.37-ROUND-2.md. Only PASS is a pass.

| item | result | source |
|---|---|---|
| Windows CI round 4 (run 49815438673): build | success; the pinned-toolchain build reproduces the development programs byte for byte (Linux `mwcli` `f2ba4d20...`, `mwcli.exe` `15082670...`; all four Windows programs per the main thread's comparison) | WINDOWS-CI-5.37-ROUND-4.md; BUILD-IDENTITY-5.37.md |
| Windows CI round 4: compatibility suite on Windows | exit 0 | WINDOWS-CI-5.37-ROUND-4.md |
| Windows CI round 4: full regression on Windows | 933 passed, **1 failed**, 113 skipped, 0 timed out | WINDOWS-CI-5.37-ROUND-4.md |
| the failure: c1d520 (v520_hu, automatic AVX2+FMA heads-up core, preset Ks7d2c) | **FAIL, OPEN**: raked difference 8.674472795149324e-3 against the bound 6.450e-3, the same number in rounds 2, 3 and 4 (deterministic). The bound is not widened. | WINDOWS-CI-5.37-ROUND-4.md; WINDOWS-REGRESSION-FIXES-5.37.md sections 4 and 8 |
| T round 2 (run 49826063202): threads, same result at every thread count | PASS on Linux and Windows (4-CPU hosted runners; Windows: the MSYS2 runner build, not the shipped mwcli.exe) | T-CI-5.37-ROUND-2.md |
| T round 2: checkpoints (MCCFR 8/8, heads-up 8/8, killed 1/1) | PASS on Linux and Windows (Windows: the MSYS2 runner build, not the shipped mwcli.exe) | T-CI-5.37-ROUND-2.md |
| T round 2: compatibility suite | PASS 70/70 on Linux and on Windows (Windows: the MSYS2 runner build, not the shipped mwcli.exe; the shipped mwcli.exe has the round 4 compat exit 0 above and 70/70 under Wine, functional only) | T-CI-5.37-ROUND-2.md |
| T round 2: `--ev` identity with 5.36 | PASS, 15 requests, 0 differences | T-CI-5.37-ROUND-2.md |
| T round 2: GPU (cuda-equity, opencl-brhu, gpu-test) | **BLOCKED** (no GPU on hosted runners; nothing about a GPU was tested) | T-CI-5.37-ROUND-2.md |
| T round 2: heads-up identity with 5.36 | **FAIL**, caused by the runner's compiler: ubuntu-latest's gcc 15.2 build differs in every AVX2 float32 case; probe run 49843117542 shows the gcc 13.3 build identical to 5.36 (16 of 16) on the same kind of AMD runner. The FAIL stays on record. | T-CI-5.37-ROUND-2.md; WINDOWS-REGRESSION-FIXES-5.37.md section 8 |
| T round 3 (run 49849110349, build 7f6da16c6019e6a4): counts | **PASS 21, BLOCKED 9, FAIL 0** (the 9 BLOCKED are GPU checks: no CUDA or OpenCL device on hosted runners) | T-CI-5.37-ROUND-3.md |
| T round 3: heads-up identity with 5.36 (Linux, pinned gcc-13 13.3.0 on ubuntu-24.04; runner `mwcli` byte-identical to `f2ba4d20...`) | **PASS**, 40 cases, 120 comparisons, all identical | T-CI-5.37-ROUND-3.md |
| T round 3: `--ev` identity with 5.36; compatibility suite | PASS (15 requests, 0 differences); PASS 70/70 on Linux and on Windows (Windows: the MSYS2 runner build, not the shipped mwcli.exe) | T-CI-5.37-ROUND-3.md |
| T round 3: checkpoints; threads | PASS on Linux and Windows (MCCFR 8/8, heads-up 8/8, killed 1/1); threads PASS on both, same result at every thread count (4-CPU hosted runners, speed-ups at 4 threads Linux x2.12 / x2.56 / x3.36, Windows x1.95 / x2.44 / x2.69 for MCCFR deal / heads-up DCFR / sampled EV; Windows: MSYS2 runner build); pc-537.ps1 under Windows PowerShell 5.1 on the same MSYS2 runner build (`build\fresh\mwcli.exe`, not the shipped mwcli.exe): threads PASS at 1 and 2 threads | T-CI-5.37-ROUND-3.md |
| T round 3: GPU | **BLOCKED** on both and in pc-537.ps1 (not a GPU result) | T-CI-5.37-ROUND-3.md |
| heads-up identity with 5.36 of the shipped Windows `mwcli.exe` | **NOT RUN** (no CI round ran the heads-up identity on Windows) | - |
| heads-up cells B0 refused (runs 49851343674, 49859825018; 16 GB runner, limit 8192 MiB, 30 iterations: memory measurement, not converged) | 16 cells: 2 measured (one solved by 5.36 and 5.37, compact layout saves 245.9 MiB with an identical solution; one solved only by the 5.37 compact layout, peak 8086.1 MiB), **14 NOT RUN** (compact estimate above 8192 MiB) | HU-CELLS-5.37-ROUND-1.md; HU-CELLS-5.37-ROUND-2.md |
| full regression on Linux with the release build (2026-12-16, 4,648 s; the record the release archive is made from, as for 5.36) | **1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED** (1046 top-level results; host suite v520_js 32 tests, 29 PASS, 0 FAIL, 3 SKIPPED). Linux only: it does not change the Windows c1d520 FAIL above. An earlier run stopped by a container restart after 523 tests is kept as interrupted and not counted. | validation/5.37/final-regression/README.md |
| PC tests (threads 1 to 24, GPU on the RTX 4060 Ti PC) | **NOT RUN** | PC-TESTS-5.37.md |

What this means:
* **The compiler matters.** The heads-up AVX2 core is compiled without `-ffp-contract=off`; GCC 15 fuses multiply-add
  operations differently from GCC 13. The shipped programs are built with the pinned toolchain (gcc 13.3 for Linux,
  MinGW-w64 GCC 13.2 posix for Windows; BUILD-IDENTITY-5.37.md), and the heads-up identity with 5.36 holds for that
  toolchain only. T round 3 confirms it on CI for Linux (pinned gcc-13: 40 cases / 120 comparisons identical); the
  heads-up identity of the shipped Windows `mwcli.exe` with 5.36 is NOT RUN.
* **c1d520 stays a FAIL** with the automatic AVX2 core on Windows (WINDOWS-REGRESSION-FIXES-5.37.md sections 4 and 8:
  FMA contraction is the whole difference; the `gen` core test passes). Changing the AVX2 compile flags would change
  the Windows heads-up bits of every solve against 5.36, so it is not done in 5.37.
* **GPU**: no GPU result exists for 5.37 (BLOCKED on CI; the PC test is NOT RUN).
* **Thread defaults** are those of 5.36 and stay **provisional** until the PC results exist; the CI speed-ups come from
  4-CPU hosted runners, not the target PC.
* `resultCompatibleWith` = `["7f8469d8a33cab7f", "2e68f567199245a4"]`: compatibility suite 70/70 on Linux (shipped
  `mwcli`) and on Windows (MSYS2 runner build; shipped `mwcli.exe`: round 4 compat exit 0), `--ev` identity PASS (Linux), heads-up identity for the pinned toolchain only (Linux: T round 3 PASS; shipped Windows
  `mwcli.exe`: NOT RUN) (API-COMPATIBILITY-5.37.md section 4).

## Release archive

Made by `validation/5.37/release537.py` from this tree and the build folder (layout of the 5.36 release):
`EightMax-Windows-5.37.zip`, `EightMax-Windows-5.37.sha256` (sha256sum format, both archives),
`EightMax-Windows-5.37.identity.json` (with the build identities) and `EightMax-5.37-evidence-beside.zip` (files no test
or check reads: `validation/5.37/beside-the-archive.txt`). The script takes the four Windows programs, the interface,
`build-info.json` and the Linux `mwcli` from the build folder and refuses any other bytes; every entry path is at most
120 characters and every file below 100 MiB; the same inputs give the same ZIP bytes. Trial runs:
`validation/5.37/R-S/`. The release run stops while no regression record without failures is recorded in
`validation/5.37/release-inputs-537.json`. The recorded one is the full Linux regression of the release build
(validation/5.37/final-regression/: 1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED), the same kind of record 5.36 was released
on. The Windows regression still has the c1d520 failure, so **5.37 is released but not fully accepted**.

## Package S1: the 18 Windows regression failures of 5.36

Build of package S1: **`bb17b5fe2b7fc0b3`** (after the review fixes; first final build `c6576c5ce623c39e`) (`source/VERSION` 5.37). Details, evidence and the expected Windows
result per failure: `WINDOWS-REGRESSION-FIXES-5.37.md`; changed test expectations: `TEST-EXPECTATION-CHANGES-5.37.md`;
evidence files: `validation/5.37/S1/`.

* **Test fixes for the other 17 failures** (CRLF line ends, the study53 probe link on MinGW, the probe cascade, the
  avx2 automatic core of the Windows programs, the Windows save folder of the desktop host, unread HTTP response
  bodies in the host tests, the archived Linux-only 5.16/5.17 programs). The prepared 5.36 patch is applied, with its
  defect fixed (it had turned the v514 bad-usage refusal checks into a comment).
* **New host setting `EIGHTMAX_HU_CORE=gen|avx2|auto`** for the heads-up postflop solver of the desktop host
  (`EightMax.exe`, Linux `eightmax`). Unset or `auto`: unchanged (Windows: avx2 on a processor with AVX2 and FMA, else
  sse; Linux: gen). `gen`: the generic core, the same code and compiler flags as the Linux host, so a Windows solve
  gives the Linux bits (shown under Wine for the c1d520 spot and for `mwcli.exe core=gen`). `avx2`: the AVX2+FMA core
  (refused without AVX2/FMA). Any other value: the host does not start (exit 2, message on stderr). The Windows
  programs now also contain the gen core and the Linux host the avx2 core; `mwcli.exe --capabilities` lists
  `huSolver.cores` `["avx2","sse","gen"]`. Defaults, verbs, formats and every mwcli output are otherwise unchanged.
* **c1d520 on Windows (failure #6): cause established.** The Windows host's automatic avx2 core differs from gen only
  by FMA contraction (an avx2 object built with `-ffp-contract=off` gives the gen bits exactly); the Linux host with
  `EIGHTMAX_HU_CORE=avx2` reproduces the Windows CI figures bit for bit. Over 1,000 iterations (exploitability at every iteration; strategies
  compared at 1, 10, 100 and 1,000 iterations on three nodes) the avx2 core converges
  like gen and like the independent JS core (final exploitability plain 0.01115 vs 0.01112 gen vs 0.01120 JS points;
  raked 0.00637 / 0.00611 / 0.00679); nothing shows it is numerically wrong. The test's 100-iteration bound is
  failed by gen too at 10, 200, 500 and 1,000 iterations. The bound is not loosened: c1d520 with the automatic core
  (asked for explicitly as `auto`, and the test checks that the automatic core ran) is expected to keep FAILING on
  Windows runners with AVX2+FMA; a new test runs it with `gen`, which must pass and
  equal the Linux record bit for bit.
* **Expected Windows CI result of the 18** (NOT RUN): 15 PASS (one with a skipped subtest), 2 SKIPPED (#2 and #4, until the CI supplies the
  delivered Windows 5.16 and 5.17 `mwcli.exe`), 1 FAIL kept (#6 automatic core), plus the new #6 gen test PASS.
  #5 (v52) rests on a hypothesis that only a Windows run can confirm.
* **Compatibility:** mwcli's training, node, EV and gain code is not touched by S1 (only the host's core choice, the
  host link lines and test files changed). The compatibility suite of 5.36 (`source/tests/compat/`, 70 checks: states, node outputs, EV and gain bits) passes 70 of 70 on Linux with the S1 build; the five self-tests of the CI request pass (10, 9, 15, 28 and 24 checks). Windows and Wine compat runs: NOT RUN in S1.

* **Review fixes:** old-program comparisons that lacked their program now SKIP with the reason instead of passing
  silently (v515, v516, v518); seven groups of assertions that sat inside trailing comments run again (v510, v514,
  v515, v52, v571, v58 x2), all passing on Linux; Windows `mwcli` usage lists `core=gen`. Linux: every importer of the
  changed `checkpoint_host.js` passes (WINDOWS-REGRESSION-FIXES-5.37.md sections 5 and 7).

### Known limitations of package S1
- Nothing ran on Windows. Wine results are functional evidence only.
- #2-4 need the delivered Windows 5.16 and 5.17 programs on the CI runner (a CI-side change outside the fingerprint).
- #6 with the automatic core stays a FAIL on AVX2+FMA runners by design (the bound is frozen).
- `resultCompatibleWith` of 5.37 is unchanged by S1 (`["2e68f567199245a4"]`); adding 5.36's build is for the compat
  suite of later packages to prove.

## Package S2: action-EV accuracy (`samples` up to 64,000,000, policy `averageThenCurrent`)

Build of package S2: **`94e4ca4f56a7eba9`** (`source/VERSION` 5.37; S1 build `bb17b5fe2b7fc0b3`). Earlier S2 builds:
`91bd2b4c5153b6e3` (superseded because `v41.test.js` changed after its regression run) and `2c03b20574616669` (the
build reviewed adversarially; superseded by the review fixes below: rows with all regrets exactly 0, `averageLookups`,
`policyNote` wording, tests). Design: m66-design
3.1. Evidence: `validation/5.37/S2/`; mathematics and the measured errors: `MATHEMATICAL-VALIDATION-5.37.md`; changed
test expectations: `TEST-EXPECTATION-CHANGES-5.37.md` section 7. Solver API `1.1.0` (MINOR: additions only).

* **`samples` 16..64,000,000** for `--ev` (5.36: 2,000,000); `minSamples` the same range, same meaning; `--gain` is
  unchanged. The sampled method merges its per-block accumulators in block order as blocks finish (5.36 kept one per
  block until the end): same bits, memory independent of `samples` (deep reference game, 8 hands, 2 threads: 2M
  samples 13,472 KiB, 16M 13,484 KiB, 64M 14,040 KiB in 89.3 s; 5.36 release at 2M 14,000 KiB with the same bits;
  `memory-64M.txt`). What 5.36 would need at 64M (190 MB of block accumulators) is computed, not measured: 5.36 refuses
  more than 2M.
* **`policy: "averageThenCurrent"`** (opt-in; the default stays `average`): the average strategy where it is defined,
  else, where the row exists, the regret-matching current strategy of the row (uniform where all regrets are <= 0,
  including all exactly 0), else (no row) the fallback. Below an action a seat never takes the average is 0/0, while
  external sampling still updates the regrets there; using them is a heuristic (no theorem), judged by the
  measurements below. New output fields with this policy only: `averageShare[]`, `currentShare[]` per hand and range;
  `coverage.currentLookups`, `averageLookups`, `maxActionCurrentShare`, `opponentReachCurrentShare[]`, `policyShares`.
  `fallbackShare` and `maxActionFallbackShare` keep their meaning (true fallback only). With this policy
  `storedLookups` and `rowCoverage` include the current lookups; the average coverage is `averageLookups` /
  `policyLookups` (package Q: do not read `rowCoverage` of an `averageThenCurrent` EV as average coverage).
* **`--capabilities`**: `apiVersion` `1.1.0`; `features.evPolicies` `["average","current","averageThenCurrent"]`,
  `features.evMaxSamples` 64000000.
* **Validation on reference games** (akq, ladder 6v6, deep 8v8 river; 90 trained states, 659 off-path instances;
  `offpath-ev-537.json`; self-check vs the engine's exact EV 1.42e-14: PASS). On the 77 instances where
  `averageThenCurrent` used current rows, against each policy's own best-response continuation (B-own, the fair
  comparison): deep clearly better (mean error 24.65 -> 6.15 % of the pot; closer 21, farther 4, equal 26), ladder
  about even (4.05 -> 2.94; closer 2, farther 2, equal 21); against the equilibrium-continuation range about even
  (closer 16, farther 13, equal 48; deep maximum 189.99 vs 189.74). The figures first reported for build
  `2c03b20574616669` (closer 65 / farther 7, ladder 10.79 -> 3.68) used a best-response reference built on the
  `averageThenCurrent` opponent model for both policies, which favours `averageThenCurrent` (review finding 1); they
  are kept in table 4a of MATHEMATICAL-VALIDATION-5.37.md with that caveat. Pure `current` is far worse against the
  common references. Not worse than the fallback on any reference, so it is offered as an option; the share reports
  let a caller see how much rests on current rows.
* **Variance reduction (design 3.1 item 3): not implemented** (no estimator demonstrated unbiased and better; the
  protocol for a later package is in MATHEMATICAL-VALIDATION-5.37.md section 6).
* **Compatibility**: the tested requests 5.36 completes gave the same bytes (Linux; requests 5.36 refuses can change: `samples`
  above 2,000,000 are accepted and the range message names 64000000). Compatibility suite 70 of 70 PASS
  (`compat-linux-S2.json`, build `94e4ca4f56a7eba9`); 15 `--ev` requests (akq, fi-light, river-hu, turn-3way; exact
  and sampled) vs the 5.36 release program `7f8469d8a33cab7f`: 0 differences outside timing and memory fields
  (`ev-identity-537.json`). `resultCompatibleWith` is
  unchanged (`["2e68f567199245a4"]`).
* **Tests**: new `source/tests/v537_ev.test.js` (4 tests; test 4 and the `averageLookups` / 2-thread changes came with
  the review fixes, TEST-EXPECTATION-CHANGES-5.37.md section 7); changed expectations in `v536.test.js` (capabilities)
  and `v41.test.js` (the EV `samples`/`minSamples` range of the host's job route), reasons in section 7 of the
  expectation file. Linux, build `94e4ca4f56a7eba9` (`validation/5.37/S2/linux-tests/`, `final.sh`): the five
  self-tests of the CI request pass (10, 9, 15, 28 and 24 checks); v537_ev + v536: 16 of 16 pass; the 16 test files
  that call `--ev` or the EV routes (v39-v46, v44_postflop, v48, v513, v518, v52, v520_native, v55, v57): 221 tests,
  220 pass, 0 fail, 1 skipped (v520_native "5.20 earlier programs": the 5.19 tree is not at <home>/old519;
  pre-existing condition). On the first S2 build `91bd2b4c5153b6e3` the same set had 1 FAIL (v41: 2,000,001 samples is
  now valid), which led to the `v41` expectation change (`regress-S2-ev-91bd.tap`). Test 4 of v537_ev fails on build
  `2c03b20574616669` (checked), so it guards the review fix.
* **Windows**: `build/windows/*.exe` built with MinGW (sha256 in `programs-sha256.txt`). Under Wine (functional
  evidence only, not a Windows result): `--build-id` and `--capabilities` print the build, `apiVersion` 1.1.0 and the
  two features; two `averageThenCurrent` requests (exact with `fallback: "foldCheck"`, and sampled) on a ladder state
  that reaches current rows give the Linux EV bits and current shares (`wine/`). Windows tests and CI: NOT RUN.

### Known limitations of package S2
- The current strategy of a rarely sampled node can itself be poor at small budgets (deep, 300 deals: up to 101 % of
  the pot from the best-response continuation); `currentShare` shows where an EV depends on it.
- Reference A (equilibrium continuation) is an inner approximation of a wide set and uses a uniform opponent where an
  equilibrium vertex leaves an information set unreached (634 of 659 instances): it discriminates little.
- Only two-player river trees were validated exactly; multiway and earlier streets have no exact reference here.
- The benefit of `averageThenCurrent` is shown against best-response references only (clear on deep, about even on
  ladder); against the equilibrium-continuation reference it is about even. It is not evidence of equilibrium
  off-path values. The justification is heuristic (MATHEMATICAL-VALIDATION-5.37.md section 2).
- With `averageThenCurrent`, `coverage.storedLookups` and `rowCoverage` include current-strategy lookups; read
  `averageLookups` for the average coverage.
- `samples` up to 64,000,000 is bounded in practice by `timeLimitMs` (at most 3,600,000 ms): at the slowest preflop
  rate of the 6.6 reconnaissance (58.3 s per 200,000 samples, 1 thread) one hour gives about 12M samples.
- `resultCompatibleWith` is still `["2e68f567199245a4"]`; adding the 5.36 release build `7f8469d8a33cab7f` (design
  0.4) is a decision of the main thread (the compatibility suite passes 70/70).
- The desktop UI (`web/lib_explorer.js`, `web/lib_river_ui.js`) still clamps EV samples at 2,000,000 and offers no
  `averageThenCurrent` choice; Workbench gating belongs to package Q.

## Package S3: heads-up DCFR memory (compact layout, memory model), 8-bit sums (disabled), resumable checkpoints

Build of package S3: **`e8192df0b53af998`** after the adversarial review (first S3 build `9b2a6872974ce265`; S2 build
`94e4ca4f56a7eba9`). Design: m66-design section 4, items 1, 2, 3 and 5. Evidence: `validation/5.37/S3/` (README.txt),
all re-run on `e8192df0b53af998`; exactness and the precision validation: MATHEMATICAL-VALIDATION-5.37.md sections 8
and 9; changed test expectations: TEST-EXPECTATION-CHANGES-5.37.md section 8 (8.1: the review fixes). Solver API
`1.2.0` (MINOR: additions only; SOLVER-API-1.0.md section 3B; MW-PROTOCOL.md "5.37 heads-up"). Defaults are unchanged:
a heads-up request without a 5.37 option gives the 5.36 bytes.

* **`layout=compact`** (opt-in; default `full`): strategy sums, and float32 regrets, only for the hands no dealt turn
  or river card blocks, with one hand map per board. Bit-identical to 5.36 per iteration (`hu-identity-537.json`: 40
  cases, 120 comparisons with the 5.36 release program, all identical; the compatibility suite 70/70). The solution is
  identical under a fixed check schedule (`checkEvery` > 0, as the Workbench uses) or `target=0`; with mwcli's default
  host schedule the checks are placed by measured time and compact float32 is slower, so with a target the solve can
  stop elsewhere (MATHEMATICAL-VALIDATION-5.37.md section 8, "Scope of the claim"). Measured at 30 iterations, 2
  threads (`rss-537.json`; peak RSS, MiB):

  | tree | storage | 5.36 estimate | full: predicted / measured | compact: predicted / measured | saving measured | s/it full -> compact |
  |---|---|---:|---:|---:|---:|---|
  | flop-f32 | float32 | 89.5 | 96.5 / 96.7 | 92.7 / 92.6 | 4.1 (4.24 %) | 0.0650 -> 0.0841 |
  | m-a | float32 | 417.3 | 424.5 / 424.6 | 395.6 / 396.3 | 28.3 (6.67 %) | 0.3184 -> 0.3824 |
  | m-b | float32 | 1285.2 | 1292.9 / 1293.9 | 1197.6 / 1198.1 | 95.8 (7.40 %) | 0.9424 -> 1.1198 |
  | m-d | 16-bit | 1810.9 | 1823.3 / 1825.2 | 1762.8 / 1764.8 | 60.4 (3.31 %) | 4.1104 -> 4.1641 |
  | m-c | 16-bit | 2218.8 | 2227.4 / 2228.3 | 2151.0 / 2152.3 | 76.0 (3.41 %) | 4.1955 -> 4.2850 |
  | m-e | 16-bit | 2568.7 | 2582.6 / 2583.5 | 2493.5 / 2494.8 | 88.7 (3.43 %) | 5.0033 -> 5.1407 |

  The saving is smaller in 16-bit storage (sums only; regrets stay full, MATHEMATICAL-VALIDATION-5.37.md section 8).
  Float32 compact iterations were 19 to 29 % slower in this run (the gathers and scatters), 16-bit 1 to 3 %. On small
  trees compact costs memory: river-f32, turn-16 and flop-allin measured 0.1 to 0.5 MiB more (flop-allin 5.2 -> 5.4 MiB
  estimated: the all-in runouts need many maps). The timing figures are wall-clock per iteration on a shared machine
  (another agent's work ran; 1-minute load average up to 4).
* **The 16 refused cells (B0, hu.memMiB 6000)**: compaction alone rescues none. Their 5.36 estimates are 6,819 to
  22,669 MiB, all 16-bit trees (the durable B0 record: Workbench `dev-records-0.37.0-M6.6/b0/cov134-m65.md`, sha256 in
  `ci-cells-537.json`); the compact/full estimate ratio of the three large 16-bit trees is 0.9636 to 0.9653
  (`rss-537-estimates-large.json`), which PROJECTS the smallest cell from 6,819.2 to about 6,571 MiB, still above 6,000
  (`ci-cells-537.json`: per cell before, projected after, and the runner memory a solve needs). **The exact figures are
  BLOCKED**: the cells' cfgs are not in the B0 record (only their sha256) and no Workbench tool exports them; a cfg
  export (for example a coverage-tool `--dump-hu-cfgs DIR`) is a Workbench change (packages H/B). The CI job is ready:
  `.github/workflows/hu-memory-537.yml` (manual; input `cell_cfgs`), NOT RUN.
* **Memory model** (`predictedPeakRssMiB`, rssModel "5.37"), the 5 % target per size band of the 5.36 estimate
  (`rss-537.json` summary): small (< 10 MiB: river-f32, turn-16, flop-allin) **FAIL**, 3 of 6 runs within 5 % (river-f32
  +13.6 % full, +11.7 % compact; turn-16 +7.5 % full), where the process base (6.3 MiB) and page granularity dominate;
  medium (10 to 100 MiB: flop-f32) PASS, 2 of 2, largest error 0.21 %; large (>= 100 MiB: m-a, m-b, m-d, m-c, m-e) PASS,
  10 of 10, largest error 0.18 %. 15 of 18 runs overall. The design's "6 trees of different sizes" is met by 7 trees
  (5.2 to 2,568.7 MiB) with both layouts within 5 %. Measured at 2 threads only (this machine's limit for solver runs);
  4 threads (the Workbench default) and the trees above 4096 MiB (m-f 4,381.8 MiB, m-g 10,513 MiB estimated): the CI job
  above, NOT RUN. 5.36's `stats.memMB` stays the admission estimate (unchanged).
* **`sums8=1`** (8-bit strategy sums, stochastic rounding): FAILED its validation (8 of 11 trees within the rule,
  3 not: turn-f32, flop-f32, flop-16; up to 2.54 times the 16-bit exploitability; `precision-537.json` re-run on
  `e8192df0b53af998`: the same exploitability bits as the first S3 build), so it ships disabled: refused with exit 1
  unless `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1` (re-validation only; labelled output). The 0.05-point rule was fixed after
  the development pilots (MATHEMATICAL-VALIDATION-5.37.md section 9).
* **Checkpoints**: `checkpoint=FILE [checkpointEvery=K]` writes EM8SOL4 (regrets, sums, scales, lazy-discount
  iterations, locks, and the run: build id, det, checkEvery; FNV-1a checksum); `resume=FILE` continues it. Both need
  `checkEvery` > 0 and `det=1` (exit 2 otherwise): the review showed that with the default host schedule a resumed solve
  with a target can stop at another iteration than the uninterrupted one. With a fixed schedule the resumed solve gives the uninterrupted solve's bits (stop iteration, solution,
  exploitability, later checks): after a normal end, after SIGKILL and with a target that stops the solve after the
  resume point (`v537_hu.test.js`; `resume-537.json`: 6 target cases on two trees, and a 1-thread checkpoint resumed at
  2 threads). Wrong cfg, core, build, det, checkEvery, layout, a truncated or damaged file: refused (exit 3).
* **c1d520 on Windows (S1 failure #6)**: unchanged by S3 and left FAILING with the automatic avx2 core, as package S1
  established: FMA contraction in the avx2 object is the entire difference (an avx2 object compiled with
  `-ffp-contract=off` gives the gen bits), the 100-iteration bound is fragile on every core, and the avx2 core shows no
  sign of being wrong (WINDOWS-REGRESSION-FIXES-5.37.md section 4). Not a defect; the bound is not widened. Changing the
  avx2 compile flags would change the Windows default bits of every heads-up solve against 5.36. The decision belongs to
  the main thread.
* **Tests** (Linux, build `e8192df0b53af998`, `validation/5.37/S3/linux-tests/`, `final.sh`): the five self-tests of
  the CI request pass (10, 9, 15, 28 and 24 checks); the heads-up files v537_hu, v536_hu, v520_hu and v521: 36 tests,
  35 pass, 0 fail, 1 skipped (v520_hu "the 5.19 host refuses the EM8SOL3 save": no 5.19 host here; pre-existing); v537_hu
  8 of 8 (the new test: resume with a target); the touched files v536 and v537_ev: 16 of 16. c1d520 with
  `EIGHTMAX_HU_CORE=avx2` on this build: 29 of 30, the same native figures (0.3783443524176976 plain,
  0.3006263503086691 raked) and the same failed check as S1 (`c1d520-linux-avx2-S3.json`). Evidence re-run on this
  build: `hu-identity-537.json` 120 of 120 identical, `compat-linux-S3.json` 70 of 70 PASS, `resume-537.json` all
  identical and every refusal as specified.
* **Windows**: `build/windows/*.exe` built with MinGW (sha256 in `validation/5.37/S3/programs-sha256.txt`). Under Wine
  (functional evidence only, not a Windows result; `wine/wine-S3.txt`): `--capabilities` shows apiVersion 1.2.0 and
  the S3 members; `layout=compact` solves of two trees with cores gen and avx2 give the Linux solution sha256 and
  exploitability bits; `sums8=1` is refused with exit 1; `checkpoint=` without `checkEvery` is refused with exit 2; a
  checkpoint at 15 resumed to 30 (`checkEvery=5`) gives the uninterrupted solution. Windows tests and CI: NOT RUN.

### Known limitations of package S3
- Compact saves 3 to 7 % on the measured trees: far less than the 16 refused cells need. 8-bit sums would have saved
  19 to 23 % more but failed their validation.
- Float32 compact iterations are about 20 to 30 % slower; compact is therefore opt-in and not chosen automatically.
- The memory model fails the 5 % target below 10 MiB; it is measured at 2 threads only; its process base (6.3 MiB) was
  measured on Linux only (the Windows base is unmeasured).
- Checkpoints need `checkEvery` > 0 and `det=1`, and are tied to the build, core, cfg file's bytes, layout and sums8.
  A checkpoint of the first S3 build `9b2a6872974ce265` (no run field) does not resume on this build.
- No GPU path for compact or sums8 (they run on the CPU; `gpu` is turned off for them).
- RSS of trees above 4096 MiB, at 4 threads, and the exact figures of the 16 cells: CI job written, NOT RUN (the cells
  BLOCKED on the cfg export).
- The comment on `RSS_BASE_MIB` in `solver.c` (corrected in this build, review MINOR-5) gives the residual range of the
  first S3 run (`rss-537.json` of build `9b2a6872974ce265`, commit 812446f: 5.3 to 8.5 MiB); the re-run on
  `e8192df0b53af998` gives 5.5 to 8.3 MiB (measured minus the model without its base), larger on the larger trees, so
  the model is 1 to 2 MiB low there (still within 0.18 %).
- Run time on this machine: the `rss` evidence is now split (`rerun-evidence.sh` steps `rss-a`, `rss-b`); `rss-a` took
  2.5 minutes but `rss-b` (m-d, m-c, m-e: 9 solves) took 22.0 minutes under a 1-minute load average of 3 to 4 (another
  agent's work), still over the 20-minute rule; a further split (m-e alone) is advised for a re-run here.

## Package T: threads, checkpoints, GPU checks and release preparation

Build of package T: **`7f6da16c6019e6a4`** (the only source change: `--capabilities` `resultCompatibleWith` lists the
5.36 release build `7f8469d8a33cab7f` first, then `2e68f567199245a4`, and its source comment; previous build
`e8192df0b53af998`; the first T build `247e956fd84faaab` is superseded because that comment claimed a Windows compat
result that does not exist: it now reads "suite 70/70 on Linux; mwcli.exe 70/70 under Wine, functional only; Windows:
CI"; the engine code of the two T builds is identical, and every T result was made again on `7f6da16c6019e6a4`). Evidence,
tools and commands: `validation/5.37/T/` (README.txt). Nothing of package T has run on Windows or on a GPU yet.

* **resultCompatibleWith** (design 0.4): proved on build `7f6da16c6019e6a4` by the compatibility suite, 70 of 70 on
  Linux (`compat-linux-T.json`) and under Wine with `mwcli.exe` (`compat-wine-T.json`, functional evidence only), by
  15 `--ev` requests equal bit for bit to the 5.36 release program (`ev-identity-T.json`) and by 40 heads-up cases
  (120 comparisons of solution, `--hu-node`, `--hu-check64`) equal to it (`hu-identity-T.json`). Test change:
  TEST-EXPECTATION-CHANGES-5.37.md section 9. `apiVersion` stays 1.2.0. No Windows compat result of a 5.37 T build
  existed when package T finished (T rounds 1 and 2 later gave 70/70 on Windows with the MSYS2 runner build, not the
  shipped `mwcli.exe`: section "Release state").
* **Thread measurement tool** `validation/5.37/T/threads-537.cjs` (inputs `inputs/plan-537.json`, scales local / ci /
  pc): wall time, rate (deals/s, iterations/s, samples/s), peak RSS and result hash per thread count for MCCFR
  preflop 8-max (deal streams, thread choice auto and fixed; the shared stream, which the engine trains on one
  traversal thread), heads-up DCFR on a flop tree (`checkEvery=10`, `det=1`) and sampled `--ev`; a different hash
  at any thread count is a FAIL. Local (Linux, 4 logical processors, shared with another agent's work), 1 and 2
  threads, `threads-linux-local.json`: PASS for every workload (one hash each); speed-up at 2 threads: MCCFR deal
  auto 1.47, fixed 1.48; heads-up DCFR 1.86; sampled EV 1.87; MCCFR shared is a single-thread control (the engine
  ran 1 thread at both counts; no threading tested). One run each, a timing on a shared machine, not a benchmark.
  Rows are labelled from the threads the engine reports it ran: "oversubscribed" only above the logical processors
  (MCCFR training); heads-up and EV clamp to the logical processors ("clamped to N"), so on a 4-CPU runner their
  request of 8 is a second 4-thread run. A label check pinned to 2 CPUs (`threads-label-check-local.json`, not a
  measurement) shows both labels.
* **Checkpoints** `validation/5.37/T/checkpoint-537.cjs`: save at N and resume = uninterrupted, byte for byte, for
  MCCFR (EMMW4; deal and shared streams; 1/1, 1/2, 2/1, 2/2 threads for save/resume) and heads-up DCFR (EM8SOL4; flop
  and turn trees, 1 and 2 threads) and a heads-up solve killed (SIGKILL) after its first checkpoint and resumed.
  Local: `checkpoint-linux-local.json` PASS (MCCFR 8 of 8, heads-up 8 of 8, killed 1 of 1).
* **GPU checks** `validation/5.37/T/gpu-537.cjs`: CUDA equity against the CPU (5 cases), the OpenCL exact best
  response against the CPU (`--selftest517 ... gpu`), `EightMax --gpu-test`; no usable GPU = BLOCKED, never a pass.
  The `--cuda-info` and `--opencl-info` probes only say whether a device is present and are not counted as checks; a
  usable OpenCL device with skipped or untested checks is a FAIL. Local: BLOCKED 3 of 3 checks (`gpu-linux-local.json`;
  the machine has no GPU). No GPU result exists for 5.37.
* **CI job** `eightmax-537-T.yml` (run by the main thread as `.github/workflows/eightmax-537-T.yml` of branch eightmax-5.37; the development tree keeps a byte-identical copy, which is not in the release archive) (Linux and Windows 4-CPU runners: threads 1, 2, 4 and 8, the last
  oversubscribed for MCCFR only; checkpoints; GPU checks, BLOCKED on hosted runners; the compatibility suite on both
  systems and identity against the in-tree 5.36 reference program (SHA-256 and build checked); the PC script under
  Windows PowerShell 5.1; results pushed to branches `eightmax-537-results/<run id>-<part>`; a verdict table with
  one row per expected item, compat and identity included, where a missing file is NOT RUN): NOT RUN.
* **PC test** (threads 1 to 24, GPU on the RTX 4060 Ti PC): `Run 5.37 thread and GPU checks on this PC.bat` and
  PC-TESTS-5.37.md; NOT RUN. The first version of the script ran under PowerShell 7.4 on Linux (functional check
  only); the version after the review has not run (no PowerShell here now; the CI step pc-script runs it).
* **Thread defaults** stay as in 5.36 (`--hardware`: threadsShared 1, threadsDeal min(2, logical processors); the
  heads-up solver of the Workbench: threads auto) and stay **provisional until the PC results exist**.
* **Release preparation:** `validation/5.37/release537.py` (from `release536.py`; layout of the 5.36 release:
  `EightMax-Windows-5.37.zip`, `.sha256`, `.identity.json`, `EightMax-5.37-evidence-beside.zip`; entries at most 120
  characters; files below 100 MiB; a file listed beside but absent stops a release, as in 5.36), its inputs
  `validation/5.37/release-inputs-537.json` (PROVISIONAL: build `7f6da16c6019e6a4`) and
  `validation/5.37/beside-the-archive.txt`. The final archive is not built. A trial
  (`validation/5.37/T/release-trial-537.txt`) found the archive over the 100 MiB limit with the 5.36 beside list
  (104,890,534 bytes); with `validation/5.6/convergence/main/raw-merged.jsonl` (12 MB, read by no test or check, only
  by `source/tools/research56.py`) moved beside, the trial archive was 103,242,232 bytes; trial 3 on
  `7f6da16c6019e6a4`: 103,260,792 bytes, 1.6 MB below the limit.

### Known limitations of package T

- Thread counts above 2, Windows and GPU: NOT RUN when package T finished (CI job and PC launcher written; CI results: section "Release state"). The local speed-ups are one
  run each on a machine shared with another agent's work.
- Peak RSS on Linux (`getrusage` `ru_maxrss` of the child, and the engine's own `processPeakRssMiB`) includes the
  launching process's resident set at the fork: a program whose own peak is below its parent's RSS reports the
  parent's figure (`validation/5.37/T/rusage-floor.txt`: `mwcli --build-id` reports 9.6, 109.3 and 309.7 MiB when
  started from a Python process of 8.6, 108.3 and 308.6 MiB). The threads tool starts programs from a small Python
  wrapper, so a figure near the wrapper's size is a floor, not a measurement (every workload of
  `threads-linux-local.json` is above it). The PowerShell script on Linux inherits PowerShell's much larger resident
  set; its Linux RSS figures are not measurements of the program. Windows `PeakWorkingSet64` has no such floor but is polled every 50 ms (a lower bound).
- `pc-537.ps1` hashes the EV result as the SHA-256 of evBits, samples and status (narrower than the Node tool's
  canonical result); it is run under Windows PowerShell 5.1 only by the CI job (T rounds 1 and 2: threads PASS at 1 and 2 threads).
- The Windows build of the CI job is the MSYS2 build of `windows.yml`, not the release's MinGW cross build.
- Heads-up DCFR and the sampled EV cannot be oversubscribed: the engine clamps their threads to the logical processors.
  `mccfr-shared` tests no threading. The thread-label logic was checked only on Linux under `taskset` (2 CPUs).
- The reviewed `pc-537.ps1` (engine-thread labels, GPU probes, local-path hiding) has not run anywhere yet. (Later: T rounds 1 and 2 ran this same script, byte for byte, under Windows PowerShell 5.1 on a hosted
  runner: threads PASS at 1 and 2 threads; GPU BLOCKED in round 2 (round 1: opencl-brhu FAIL, a job defect: its
  fixtures were not on the branch); T-CI-5.37-ROUND-1.md, T-CI-5.37-ROUND-2.md.)
