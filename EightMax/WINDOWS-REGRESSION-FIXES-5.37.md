# EightMax 5.37 (package S1): the 18 Windows regression failures of 5.36

Input: the 18 failures of the 5.36 Windows CI regression job, run 49549142817 (round 5, build `7f8469d8a33cab7f`:
904 passed, 18 failed, 112 skipped), classified in `release-5.36/WINDOWS-CI-REGRESSION-5.36.md` (branch eightmax-5.36),
and the prepared but never applied test patch of 5.36 (`em536-windows-test-portability.patch`, SHA-256
`fd360e6b...646d`, 15 of the 18). Design: m66-design section 2.

Build: **`bb17b5fe2b7fc0b3`** (`source/VERSION` 5.37; section 6; after the review fixes of section 7. The first final
build `c6576c5ce623c39e` is the one of runs F and the earlier Wine records). Evidence folder: `validation/5.37/S1/` (copied from
the working folder; every number below comes from a file named there).

Labels: Linux = result on the development machine with the 5.37 Linux programs (the S1 test logs, section 5).
Wine = Wine 9.0 with the 5.37 Windows programs (functional evidence only, never "Windows PASS"). Windows = what the
next Windows CI run is EXPECTED to show; nothing here has run on Windows yet (NOT RUN).

## 1. Summary

| # | test | cause | fix | Linux | Wine | Windows (expected) |
|---|---|---|---|---|---|---|
| 1 | v514 eqtime `--build-id` | MinGW text-mode stdout writes `\r\n`; regex wanted `\n` | `\r?\n` (5.36 patch) and the refusal loop the patch had commented out restored | PASS | `--build-id` ends `\r\n`, old regex false, new true; the 3 refusals exit 2 | PASS |
| 2 | v517 the 5.16 program | the archived 5.16 program is a Linux ELF; copied to a name without `.exe` | uses `EM_TEST_MWCLI_516` (the Windows 5.16 `mwcli.exe` of the release history) when set, else SKIP with the exact reason | PASS (Linux program) | not run | SKIP until CI supplies the program; then expected PASS (unverified) |
| 3 | v518 a translated state | same, 5.17 (the 5.17 part of the test) | same; without a program only the subtest "refused by the 5.17 program" is SKIPPED, the rest runs | PASS | not run | PASS with 1 skipped subtest, or PASS in full with the program |
| 4 | v518 the games | same, 5.17 | same as #2 | PASS | not run | SKIP, or expected PASS with the program |
| 5 | v52 native host study | undici `Parser.finish` assertion (uncaught) after response bodies were left unread (H1) | `checkpoint_host.js` reads every response body to its end | PASS | PASS 5 of 5 (the 5.36 test passed under Wine too: not reproducible here) | expected PASS (hypothesis H1; the only proof is a Windows run) |
| 6 | v520_hu c1d520 Ks7d2c | the Windows host runs the AVX2+FMA core; FMA contraction (and nothing else) changes the float32 rounding; the tool's 100-iteration bound is fragile on every core (section 4) | `EIGHTMAX_HU_CORE=gen|avx2|auto` in the host; the test runs the check with the automatic core (asked for as `auto`, and the core that ran is checked: section 7 #1; unchanged bound) AND with `gen` (same bound, plus bit equality with the Linux record) | PASS (auto = gen) and PASS (gen) | gen: 30/30 and the Linux bits; auto (avx2): 29/30, the CI bits | gen test: PASS. auto test: **FAIL** on runners with AVX2+FMA (kept failing, bound not changed) |
| 7-10 | v53 x4 probe tests | MinGW PE ld resolves the unused study driver's `mw_*` symbols (`--gc-sections` does not drop them) | link `study53_probe_stubs.cpp` on win32 (5.36 patch; every stand-in aborts) | PASS | MinGW link: without stubs 17 undefined references, with stubs links; the statically linked probe gives the Linux probe's 5 output lines | PASS |
| 11 | v536_hu check64 core | the check asserted `gen`; the Windows automatic core is avx2 | `c.build === s.core`; `gen` only off Windows (5.36 patch) | PASS | automatic core avx2, check64 build avx2 | PASS |
| 12 | v536_hu determinism (core sse) | the sse run was compared with the avx2 reference | Windows: sse reference at 1 thread (5.36 patch); and the source check now names `em_hu_host_core_env` (5.37 change) | PASS | Windows sse = Linux gen bit for bit (section 4.3) | PASS |
| 13 | v536_hu memMiB | `\r\n` on stderr | `\r?\n` (5.36 patch) | PASS | stderr ends `\r\n`, old regex false, new true | PASS |
| 14 | v55 bounded-payoff interval | same link failure as #7 | stubs (5.36 patch) | PASS | as #7 | PASS |
| 15-17 | v55 no payoff bound, exactness, ranking | cascade: `probeExe` was set before the build, so after #14's failed link the next tests spawned a missing file | `probeExe` set only after a successful build (5.36 patch) | PASS | by reading the code | PASS |
| 18 | v55 desktop checkpoints | the Windows host saves under `%USERPROFILE%\Documents\EightMax` (`server.c` `init_save_dir`), the test looked in `%USERPROFILE%\EightMax` | `checkpoint_host.saveDir(home)` = the host's rule; also asserts `/api/info` `saveDir` is that folder | PASS | not run (Wine overrides USERPROFILE: the host saves in the Wine prefix) | PASS |

Count for the next Windows run, if nothing else changes and the runner has AVX2+FMA: of the 18, 15 expected PASS
(#1, #3, #5, #7-18; #3 carries one skipped subtest), 2 SKIP (#2, #4) unless the 5.16/5.17 Windows programs are
supplied, 1 expected FAIL kept on purpose (#6 automatic core), and 1 new test expected PASS (#6 gen). #5 rests on a
hypothesis. SKIPPED and FAIL are not passes.

## 2. The 5.36 patch: applied, one defect fixed

Commit `3b6a712` applies the patch verbatim (so the history shows the input); commit `8e46621` fixes its known defect:
at `v514.test.js:107` the patch inserted `// 5.37: Windows text-mode stdout ends the line with CRLF` in the middle of
the line, so `for (const a of [[], ['fast'], ['pruning', '--nope']]) assert.equal(q(a).status, 2);` became part of the
comment and stopped running. It is a statement again (Linux: the v514 eqtime test passes with it; Wine: the three
calls exit 2, `validation/5.37/S1/wine/eqtime-wine.txt`). Every other `// 5.37` comment the patch added was checked:
each follows complete code (a grep over the added lines, none swallows a statement).

## 3. Fix details

### #1 and #13: CRLF
MinGW's C runtime writes text-mode stdout/stderr with `\r\n`. Evidence: `wine/eqtime-wine.txt` (bytes `... 9 4 \r \n`;
the 5.36 regex false, the 5.37 regex true) and `wine/wine-memmib.txt` / `wine-memmib.stderr` (the `--hu-node ...
memMiB=1` refusal ends `\r\n`; same result for the two regexes).

### #2-4: the archived 5.16 and 5.17 programs
`validation/5.16/linux-bin/mwcli` and `validation/5.17/linux-bin/mwcli` are Linux ELF programs; on Windows they cannot
run (the 5.36 doc's "no .exe" explanation is half of it). 5.37: off Linux x86-64 the tests use `EM_TEST_MWCLI_516` /
`EM_TEST_MWCLI_517` (the temporary copy gets `.exe` on win32); a variable that names a missing file FAILS; without a
variable the test (v517, v518 games) or the subtest (v518 translated state) is SKIPPED with this reason:
"no Windows 5.16 program: validation/5.16/linux-bin/mwcli is a Linux x86-64 program, and EM_TEST_MWCLI_516 is not set
(EightMax/mwcli.exe of EightMax-Windows-5.16.zip from the release history; on CI ci/old-mwcli/5.16/mwcli.exe)" (5.17
likewise). The release archives exist in the release history (`EightMax-Windows-5.16.zip`, `EightMax-Windows-5.17.zip`,
found by file name in the release records of the main thread's tree; S1 did not open them: that tree is outside S1's
access). To make #2-4 run on CI: add their `EightMax/mwcli.exe` to `ci/old-mwcli/5.16/` and `5.17/` with SHA-256 in
`ci/old-mwcli/SHA256SUMS.txt` and pass `EM_TEST_MWCLI_516/517`, as round 5 did for 5.13-5.15 (a CI-side change,
outside the build fingerprint; open item). Whether they then pass on Windows is unverified.

### #5: v52 (undici `assert(!this.paused)`)
`tests/checkpoint_host.js` `api()` now awaits `arrayBuffer()` of every response and returns `new Response(bytes, {status,
statusText, headers})`, so no response body is ever left unread when the host closes the connection (`Connection:
close`, then `shutdown`/`closesocket`). Callers are unchanged (`.json()`, `.status`, `.ok`, `.body` work on the new
Response). All host tests use this helper. Evidence: Linux PASS (v52 in group A; v36 and v520_js, which read `.body`
streams, in group B); Wine 5 of 5 PASS (`wine/wine-v52-summary.txt`; the 5.36 test also passed under Wine, so Wine
cannot show the fix works). Expected PASS on Windows rests on hypothesis H1 of the recon (Windows TCP ordering of FIN
and data while undici's parser is paused by back-pressure); if it still fails, the next step is the 20-run loop job of
the recon on windows-latest.

### #6: c1d520 - see section 4.

### #7-10, #14-17: the study53 probe link
Evidence `probe-link/link-summary.txt`: with `x86_64-w64-mingw32-g++-posix` and the test's flags the link fails with
17 `undefined reference` lines without the stubs (`link-no.txt`) and succeeds with `study53_probe_stubs.cpp`; the
statically linked probe under Wine prints the same 5 lines as the Linux probe for the same input (`input.jsonl`,
`out-linux.txt`, `out-wine.txt`, CRLF line ends, which `JSON.parse` accepts). The dynamically linked probe needs the
MinGW runtime DLLs, which the CI runner has on PATH (C:/mingw64). #15-17: `probeExe` is now set only after a
successful build.

### #11, #12: the core of the Windows programs
Wine: `mwcli.exe --hu-solve` without `core=` runs avx2, `--hu-check64` reports build avx2 (`wine/wine-autocore.txt`).
5.37 changes the source-text check of v536_hu (server.c must call `em_hu_host_core_env(&why)` and hu_run536.h must
return `em_hu_host_core()` for unset/empty/auto) because server.c now goes through the override (TEST-EXPECTATION-
CHANGES-5.37.md section 2 and 3).

### #18: where the host saves
`server.c:228-240` (`init_save_dir`): Windows `%USERPROFILE%\Documents\EightMax`, else `$HOME/EightMax`.
`checkpoint_host.saveDir(home)` states the same rule; v55 reads the study folder there and asserts that `/api/info`
`saveDir` is that folder. Under Wine the check cannot run as on Windows (Wine replaces USERPROFILE with its prefix
profile: `/api/info` `saveDir` was `C:\users\root\Documents\EightMax` with USERPROFILE set to a Linux folder), so: not
run under Wine.

## 4. c1d520 (#6): the cause, the override, and whether the AVX2 core is wrong

### 4.1 The cause (established)
The Windows host (`EM_DUAL`) runs the AVX2+FMA core on a processor with AVX2 and FMA; the Linux host runs `gen`. The
whole native difference is FMA contraction in the avx2 object:

| run | core | native plain | native raked | c1d520 | evidence |
|---|---|---|---|---|---|
| Windows CI 5.36 (run 49549142817 diagnostics) | avx2 (auto) | 0.3783443524176976 | 0.3006263503086691 | FAIL 29/30 | recon regress.md 3.1 |
| Linux host 5.37, `EIGHTMAX_HU_CORE=avx2` | avx2 | 0.3783443524176976 | 0.3006263503086691 | FAIL 29/30 (dr 8.674e-3 > bound 6.4495e-3) | `c1d520/c1d520-linux-avx2.json` |
| Linux host 5.37, `EIGHTMAX_HU_CORE=gen` | gen | 0.379962948403994 | 0.31054493360792584 | PASS 30/30 | `c1d520/c1d520-linux-gen.json` |
| Wine, 5.37 `EightMax.exe`, no override (auto) | avx2 | 0.3783443524176976 | 0.3006263503086691 | FAIL 29/30 | `c1d520/c1d520-wine-auto.json` |
| Wine, 5.37 `EightMax.exe`, `EIGHTMAX_HU_CORE=gen` | gen | 0.379962948403994 | 0.31054493360792584 | PASS 30/30 | `c1d520/c1d520-wine-gen.json` |
| Linux record 5.20 | gen | 0.379962948403994 | 0.31054493360792584 | pass | `validation/5.20/c1d/c1d520.json` |

The Linux avx2 run reproduces the Windows CI figures bit for bit, natively (no Wine), so neither Windows nor the
runner nor MinGW causes the failure. mwcli gives the same 100-iteration figures as the host for each core
(`avx2-vs-gen/s-*-100.json`). `mwcli.exe` under Wine and Linux `mwcli` give the same exploitability bits and the same
solution-file SHA-256 per core: gen = gen, sse = sse = gen, avx2 = avx2 (`avx2-vs-gen/wine-mwcli-cores.txt`). A scratch
mwcli (not a product build) whose avx2 object was compiled with `-ffp-contract=off` gives exactly the gen bits and
solution SHA-256 (`avx2-vs-gen/avx2-nofma.txt`): FMA contraction is the entire difference; AVX2 vector width and
summation order are not.

### 4.2 The override
`EIGHTMAX_HU_CORE=gen|avx2|auto` (environment variable of the desktop host, `hu_run536.h` `em_hu_host_core_env`):
unset, empty or `auto` = `em_hu_host_core()` unchanged (Windows avx2 with AVX2+FMA else sse; Linux gen); `gen` = the
generic core; `avx2` = the AVX2+FMA core, refused when the processor lacks AVX2 or FMA; any other value: the host
prints `EIGHTMAX_HU_CORE must be gen, avx2 or auto` and exits 2 (never a silent substitute). The Linux host now also
links the avx2 object and the Windows programs the gen object (compiled with the Linux gen flags `-O3 -march=x86-64`),
so every core can run in every host. mwcli is unaffected (it has `core=`); its Windows `huSolver.cores` gains `gen`.
Linux check: `c1d520/hucore-linux.txt` (unset, auto, gen -> gen; avx2 -> avx2; sse, bogus -> exit 2 with the message).
`/api/info` `engine` names the core the host runs (it did before).

### 4.3 Is the AVX2 core numerically wrong? No evidence of it.
Ks7d2c plain and raked, 1 thread, `det=1`, an exact exploitability every iteration for 1,000 iterations (mwcli
`checkEvery=1`); the strategy iterates SAMPLED at 1, 10, 100 and 1,000 iterations only, at three nodes only (root,
[0], [0,1]; `avx2-vs-gen/nodes/`), not at every iteration and not deeper in the tree; and the double re-evaluation (check64); the JS core as
a third, independent implementation at 8 iteration counts. All in `avx2-vs-gen/analysis.txt` (from `analyze.py`).

- The two cores differ from the first iteration (plain: 8.3e-6 points at iteration 1; raked: 2.5e-7), as expected of
  different rounding in float32.
- Trajectories: both fall from about 104 (plain) / 94 (raked) points to about 0.011 / 0.006 at 1,000 iterations.
  Final exploitability: plain gen 0.011118, avx2 0.011146, JS 0.011201; raked gen 0.006108, avx2 0.006374, JS 0.006793.
  The avx2 figure lies between gen and JS for raked and next to gen for plain. Over iterations 101-1000 the largest
  |gen - avx2| is 1.36e-2 points (plain) and 1.90e-2 (raked); the step-to-step increases are as frequent on both (plain
  367 vs 352, raked 294 vs 295 of 999).
- |gen - avx2| is of the same size as |gen - JS| and |avx2 - JS| at every measured count (e.g. 100 iterations plain:
  1.6e-3, 1.6e-3, 3.2e-3; 1,000 raked: 2.7e-4, 6.9e-4, 4.2e-4).
- Iterates (the sampled points above only): the per-hand action probabilities differ by at most 2.5e-3 (plain) and 9.8e-3 (raked) at 10 iterations,
  3.6e-3 / 9.4e-3 at 100, and 4.6e-4 / 1.3e-3 at 1,000 (nodes root, [0], [0,1]; the root has one action, identical).
- check64 (double evaluation of the stored 16-bit strategy) agrees with each core's own float32 figure within 1e-6
  points, and in the plain (zero-sum) game the two cores' game-value intervals intersect at 100 and at 1,000
  iterations (gen [-0.83309, -0.83176], avx2 [-0.83310, -0.83176] at 1,000).
- One systematic feature: in the raked game avx2 is below gen at 484 of the 501 iterations 500-1000. The raked game is not zero-sum and has no convergence guarantee (the host says so); both are above the JS core
  at 1,000. This is reported, not explained.

Provenance: `analysis.txt` (from the committed `analyze.py`, over the committed JSON) is the authoritative source of
section 4.3. `rule-by-iteration.txt`, `avx2-nofma.txt`, `wine-mwcli-cores.txt` and `traj-summary.txt` were written by
one-off code that was not committed; their numbers can be re-derived from the committed JSON (the reviewer re-derived
the no-FMA and Wine-cores lines) and are restated in `analysis.txt` where they matter.

The bound of c1d520 (`|native_raked - js_raked| <= 2 |native_plain - js_plain| + 1e-4`, judged at exactly 100
iterations) fails for the gen core too at other iteration counts: gen fails at 10, 200, 500 and 1,000 iterations and
passes at 1, 20, 50 and 100; avx2 fails at 10, 20, 100, 200, 500, 1,000 and passes at 1 and 50 (`analysis.txt`, "the
c1d520 rule"). The yardstick `|native_plain - js_plain|` is rounding noise of a size that swings with the iteration
count (VALIDATION-5.20.md section 8 item 1 already called it a bad rule; 5.25 replaced it for v520_hu by the A1-A3
agreement rules, which pass on Windows). Conclusion: the avx2 core is a correct implementation whose rounding differs
by FMA; the c1d520 point bound at 100 iterations is passed by gen by chance and failed by avx2 by chance. As the design
requires, the bound is NOT loosened: the automatic-core c1d520 test stays FAILING on Windows runners with AVX2+FMA; the
gen test is the regression check that must pass (and match the Linux bits).

## 5. Linux test runs (5.37 programs)

TAP logs (working folder `<scratch>/S1/`; the runner script `regress.sh` sets `EM_TEST_MWCLI` to the 5.37 Linux mwcli,
`EM_TEST_MWCLI_535` to the 5.35 Linux mwcli, `EM_TEST_MWCLI_513/514/515` to executable copies of the archived Linux
programs as 5.36 S4 did, no `EM_TEST_HOST` (the suite builds its host with build.sh from this source); node --test,
concurrency 2):

Folder `validation/5.37/S1/linux-tests/` (TAP, `.exit` with start/end/load). "2b61" = the first S1 build
`2b6167bfda156b94` (all S1 source changes except the v536_hu source check of commit `6622b02`); "c657" = the final build.

| run | build (mwcli; suite host) | test files | tests | pass | fail | skipped | file |
|---|---|---|---:|---:|---:|---:|---|
| A | 2b61; 2b61 | v514, v517, v518, v53, v536_hu, v55, v52, v520_hu (the 18) | 98 | 95 | 2 | 1 | `regress-A.tap` |
| A2 | 2b61; c657 source | v514, v536_hu (after the two fixes below) | 14 | 14 | 0 | 0 | `regress-A2.tap` |
| B | 2b61; c657 source | v515, v516, v532, v56, v59 (patched), v36, v520_js (host tests reading `.body`) | 118 | 110 | 0 | 8 | `regress-B.tap` |
| C | 2b61; c657 source | fingerprint, v510-v513, v519, v524, v525, v529-v531, v533-v536 (version lists) | 182 | 160 | 0 | 22 | `regress-C.tap` |
| **F** | **c657; c657** | **the 18 again (as A)** | **98** | **97** | **0** | **1** | `regress-F.tap` |
| F-js | c657; `EM_TEST_HOST` = the suite host (same SHA-256 as `build/linux/eightmax`) | v520_js with the host | 32 | 29 | 0 | 3 | `v520_js-host-F.tap` |

Run A's two failures, both fixed before A2/B/C/F: v514 "against the unchanged 5.13 program" (status null: the archived
`validation/5.13/linux-bin/mwcli` has no execute bit in this tree; 5.36 S4 used executable copies; `regress.sh` now does
too, an environment fix, no test change) and v536_hu determinism (the source-text check named `em_hu_host_core();`,
fixed in commit `6622b02`, TEST-EXPECTATION-CHANGES-5.37.md section 3). The skips are the pre-existing kinds (an older
source folder, stored data or PowerShell not present on this machine; in F only the subtest "the 5.19 host refuses the
EM8SOL3 save", no `EM_TEST_OLD519`); none is one of the 18. Every one of the 18 is `ok` in F; the c1d520 lines in F:
automatic core gen, 30 checks; `EIGHTMAX_HU_CORE=gen`, 30 checks and the Linux bits.

Self-tests of the CI request (final build, `linux-tests/selftest/`): `--selftest47` 10 passed 0 failed, `--selftest48`
9/0, `--selftest49` 15/0, `--selftest57` 28/0, `--selftest571 all` 24/0 (all exit 0). Compatibility suite
(`source/tests/compat/run-compat.cjs --ranges`, Linux mwcli): 70 of 70 PASS with the final build
(`compat-linux-F.json`) and with 2b61 (`compat-linux.json`).

Wine (final build, `wine/`, `c1d520/*-F.*`): `mwcli.exe --build-id` = `c6576c5ce623c39e`; c1d520 gen 30/30 with the Linux
bits, auto (avx2) 29/30 with the CI bits; v520_hu's two c1d520 tests against the Wine host
(`wine/wine-v520_hu-c1d520-F.tap`): the 5.20 test (automatic core) FAILS, the 5.37 gen test PASSES, as expected for an
AVX2+FMA Windows runner. The earlier Wine and investigation records were made with 2b61, whose programs differ from the
final ones only in the embedded build id (only a test file changed in between).

Not run here: the Windows CI job (about 71 minutes on windows-latest; the main thread runs it), the full regression
suite (78 minutes in 5.36: longer than this machine's 20-minute rule allows; the subset above covers every test file
S1 changed plus the host tests that read response bodies). That claim did NOT cover every importer of the changed
helper `checkpoint_host.js`; the review runs below (G, H) add all 25 importers.

Review runs (build `bb17b5fe2b7fc0b3`, folder `validation/5.37/S1/review/`, scripts `review.sh`, `review2.sh`; the
scripts and `linux-tests/regress.sh` name scratch paths of this machine and are records, not durable tools):

| run | test files | tests | pass | fail | skipped | file |
|---|---|---:|---:|---:|---:|---|
| G | the 18 (as A/F) + every file changed by the review: v515, v516, v510, v571, v58 | 160 | 159 | 0 | 1 | `review/regress-G.tap` |
| H | every other importer of `checkpoint_host.js`: v34, v35, v36, v37-v47, v511, v520_js, v520_native, v521_import, v522, v54 | 295 | 288 | 0 | 7 | `review/regress-H.tap` |
| R-js | v520_js with `EM_TEST_HOST` = the suite host (same SHA-256 as `build/linux/eightmax`) | 32 | 29 | 0 | 3 | `review/v520_js-host-R.tap` |

G's skip: the pre-existing EM_TEST_OLD519 subtest. H's 7 skips: 5.19 web directory (3), `EM_TEST_HOST` not set
(2 v520_js host tests, run in R-js), 5.19 mwcli (1), `EM_TEST_OLD521_WEB` (1); all pre-existing kinds. G's c1d520
lines: automatic core asked as `auto`, host core gen, 30 checks; gen, 30 checks and the Linux bits. Self-tests with
`bb17` (`review/selftest/`): 10, 9, 15, 28, 24 passed, 0 failed, all exit 0. Compatibility suite: 70 of 70 PASS
(`review/compat-linux-R.json`). Wine with `bb17` (`review/wine-c1d520-commands.txt`): c1d520 `--hu-core auto` -> core
avx2, 29/30, the CI bits; `--hu-core gen` -> gen, 30/30, the Linux bits; `mwcli.exe` build id, usage text and
`huSolver` in `review/wine-mwcli-R.txt`. v520_hu's new core assertion was not run against the Wine host (node reports
linux there, so it would expect gen; on Windows it expects `huSolver.autoCore`).

## 6. Builds

`node source/tools/build.js build`, then `sh source/native/build.sh linux ...` and the MinGW `windows` build (BUILD-5.36.md
procedure, same toolchain), `validation/5.37/S1/build-final.log` (10 warnings: the 6 Linux and 4 Windows of 5.36).
Current build (after the review fixes): `mwcli --build-id` and `eightmax --build-id` = `EightMaxBuild=bb17b5fe2b7fc0b3`,
equal to the fingerprint of a clean `git archive HEAD` copy (`review/linux-build-id-R.txt`); `mwcli.exe` under Wine the
same (`review/wine-mwcli-R.txt`); build log `review/build-review.log` (10 warnings, as before):

| program | SHA-256 | bytes |
|---|---|---:|
| build/linux/mwcli | `e992503d9d2d3e51fc6718b67caa8979552caca0ea254a406ac0d75ebc477fd7` | 4,641,528 |
| build/linux/eightmax | `10d59efc415a649427ebe692b2ffff23759ce8ec35a68d4bf03ec7089ca825f7` | 6,541,544 |
| build/linux/eqtime | `ddaa56cc3c9cf6a5f0ecdef19a350ac62c5245cbf166662296ad47427bc886d8` | 2,210,952 |
| build/linux/gpustress | `8380fb97da9e1ae7648c993b5a55c1e25f734720d62915847b509510cc9042fb` | 2,033,712 |
| build/windows/mwcli.exe | `03bcb8507f105d2a0ec858f3ad498ac7db8c5df7b5784e427a9502f5bcec30d7` | 5,340,672 |
| build/windows/EightMax.exe | `7f8d557da9ddb534e4da8a9d7af47015ea1599a32acd6972b227f0ba100bbf3c` | 7,421,952 |
| build/windows/eqtime.exe | `28e0a172948ffacac844e59ea6dcacd1d3d03c5cd22ba6bd319ddf793e680eff` | 2,982,912 |
| build/windows/gpustress.exe | `69ad5eb998bbd05433fcd97caa8c35fbb791283227f76920c268a2ac340ddc39` | 2,835,456 |

The earlier final build `c6576c5ce623c39e` (runs F, F-js, the `-F` Wine records): `mwcli --build-id`
(Linux, `linux-build-id.txt`; `mwcli.exe` under Wine, `wine-build-id.txt`). SHA-256 and sizes: `programs-final-sha256.txt`, `programs-final-sizes.txt`:

| program | SHA-256 | bytes |
|---|---|---:|
| build/linux/mwcli | `35763d588ac7f5e69b2c227f88ea7ea659f8bcc4157e7bb1d020e8bbd2c87b9f` | 4,641,528 |
| build/linux/eightmax | `bc32e0b7a9cd67c3b8bd81513c54d1507e46849039a232e25828e16442bdf587` | 6,541,544 |
| build/linux/eqtime | `5957065904f2c881c70a19f2890fabad997927e9c9f19060934697f5a44b0092` | 2,210,952 |
| build/linux/gpustress | `7c96b5ad60e4b7fa2fd2c11b52b8beb2e4a1221e0a955104e707f8cd59c1e6f4` | 2,033,712 |
| build/windows/mwcli.exe | `fad683d7c2d75cfdb961ae5ce3dd48436e5e31f51ad2c464c903a418359c9f86` | 5,340,672 |
| build/windows/EightMax.exe | `b78e037bb40100d02f7a6fa248ff488c0f8244db51d973df2beaf025a6676ae2` | 7,421,952 |
| build/windows/eqtime.exe | `2099e8866d1dab4d3232bbe9a747f06d2024d46a610315dfde1dc6c596c99644` | 2,982,912 |
| build/windows/gpustress.exe | `1672f5b8ef22d2cdc761fe8f80e27e10ac591a73309039b4df2f58d4b859a763` | 2,835,456 |

Reproducibility (a second build from a clean copy) was not repeated in S1. `build/` is not committed (as in 5.36).

## 7. Adversarial review of S1: findings and what was done

| # | finding | outcome | change / evidence |
|---|---|---|---|
| 1 | the automatic-core c1d520 test did not pin or check its core | fixed | `v520_hu.test.js`: passes `--hu-core auto` (EIGHTMAX_HU_CORE=auto overrides any inherited value) and asserts `/api/info` `engine` = the automatic choice (gen off Windows; on Windows `mwcli --capabilities` `huSolver.autoCore` when `EM_TEST_MWCLI` is set, else avx2 or sse). Run G: PASS on Linux (core gen). Expected on Windows AVX2+FMA: still FAIL at the unchanged bound (core avx2). |
| 2 | the changed `checkpoint_host.js` was run on only some importers | fixed | runs G, H, R-js cover all 25 importers: 0 failures (section 5) |
| 3 | a missing old program was a silent pass (v518 games, v515, v516) | fixed | `t.skip` with the same reason text; run G |
| 4 | v515:148 three assertions inside a comment | fixed, and extended | moved out; a scan of `tests/*.js` found six more pre-existing cases (v510:47, v514:98, v52:189, v571:263, v58:95, v58:101), all restored; all pass in run G (TEST-EXPECTATION-CHANGES-5.37.md section 6) |
| 5 | "iterates over 1..1000" overstates the strategy comparison | fixed (wording) | section 4.3 and RELEASE-5.37.md state the sampling: exploitability every iteration; strategies at 1, 10, 100, 1,000 and three nodes |
| 6 | Windows mwcli usage text omitted `gen` | fixed | `mwcli_hu536.hpp`: `avx2|sse|gen`; Wine `review/wine-mwcli-R.txt` |
| 7 | stale comment; uncommitted one-off scripts; scratch paths | fixed / documented | `hu_run536.h` comment; section 4.3 provenance note; section 5 note on the scripts |
| 8 | probe stub link checked with MinGW 13, CI uses 15.2 | no change | as the reviewer says, nothing to do before CI; if #7-10 or #14 fail on CI, check this first |

## 8. The AVX2 core depends on the compiler version (T job round 2, probe run 49843117542)

The FMA contraction that section 4.1 describes is chosen by the compiler. `source/native/build.sh` compiles the AVX2 core
(`solver.c` with `-O3 -march=x86-64 -mavx2 -mfma`) without `-ffp-contract=off`, so GCC fuses multiply and add where its own
rules say, and those rules changed between GCC 13 and GCC 15. The generic core (`-march=x86-64`, no FMA instructions) and
the 16-bit trees are not affected.

| program (build 7f6da16c6019e6a4) | compiler | processor | heads-up identity vs 5.36 (hu-identity-537.cjs) |
|---|---|---|---|
| local build, SHA-256 f2ba4d20... | gcc 13.3.0-6ubuntu2~24.04.1 | Intel Xeon (development machine) | identical, 40 of 40 cases (validation/5.37/T/hu-identity-T.json) |
| the same file | gcc 13.3 | AMD EPYC 9V74 (probe runner) | identical, 16 of 16 cases (river, turn, flop float32 and turn 16-bit) |
| runner build, SHA-256 91a8665f... | gcc 15.2.0-16ubuntu1 (ubuntu-latest, glibc 2.43) | AMD EPYC (T round 2 and the probe runner) | DIFFERENT: every AVX2 float32 case (solution, exploitability, checks); gen and 16-bit identical |

So the processor does not matter and the compiler does. The 5.36 reference program gave the same results on both
processors. What follows:
- **The release programs are not affected.** The Linux program and the Windows programs of 5.37 are built with the pinned
  toolchain (gcc-13 13.3.0-6ubuntu2~24.04.1; MinGW-w64 GCC 13.2 posix, `eightmax-5.37-windows.yml`), the toolchain of 5.36.
  The identity claim (`resultCompatibleWith` 7f8469d8a33cab7f) holds for programs built with it, and only for those.
- **The T job built with the runner's default compiler.** That was a defect of the job: from round 3 it runs on ubuntu-24.04
  with the pinned gcc-13 and records `toolchain.txt`. The T job's Windows programs are built with the current MSYS2 UCRT64
  GCC, so they are not identity evidence (that job runs no identity check on Windows).
- **The build id does not identify the compiler.** It is a fingerprint of the source, so a gcc 15 build prints the same
  build id. That is a known limit, not changed here: changing `build.sh` would change the fingerprint and the results.
- **Not done, and not proposed for 5.37:** compiling the AVX2 core with `-ffp-contract=off` would make it independent of the
  compiler version, but it would change its results against 5.36 (built with GCC 13's contraction). That would end the
  identity with 5.36, so it is left for a release that may change results.
- **Is the gcc 15 build wrong?** Not judged: only identity was compared, not exploitability bounds. Section 4.3 shows that
  rounding differences of this core have shown no evidence of error; the 1,000-iteration check was not repeated for gcc 15.
