# EightMax 5.37 (DRAFT: packages S1 and S2)

5.37 succeeds 5.36 (release build `7f8469d8a33cab7f`). This draft holds the section of package S1; packages S2 and S3
(m66-design sections 3 and 4) add theirs. Nothing in this file has run on Windows yet; every Windows statement is an
expectation until the Windows CI run of 5.37 (NOT RUN).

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
* **Compatibility**: every request 5.36 completes gives the same bytes (requests 5.36 refuses can change: `samples`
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

