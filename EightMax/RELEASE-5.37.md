# EightMax 5.37 (DRAFT: package S1 only)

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
