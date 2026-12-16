# EightMax 5.37: changed expectations of older tests

Rule (design m66 0.3, m65 0.3.5): an older test changes only with a written technical or mathematical reason, listed
here. No test, threshold, tolerance or bound was loosened, removed or skipped to get a pass. A SKIP is never counted as
a pass. Package S1 (the 18 Windows regression failures of 5.36 CI run 49549142817) is the only package so far; the
fixes themselves (what each test did wrong on Windows and what it does now) are in `WINDOWS-REGRESSION-FIXES-5.37.md`.
This file lists the places where an assertion's expected value or a skip rule changed.

## 1. The version list (20 files: 19 lists and v535's list) and one equality

`source/VERSION` is `5.37`. Each of these tests asserts that the version is one of a fixed list of releases that keep
its behaviour; 5.37 (package S1) keeps all of it: S1 changes tests, adds the host variable `EIGHTMAX_HU_CORE` (unset =
the 5.36 core choice) and links one more solver core into each host program; no request, verb, format or default of
mwcli changes. The only change in each line is `'5.37'` appended to the list:
`source/tests/v510`, `v511`, `v512`, `v513`, `v514`, `v515`, `v516`, `v517`, `v518`, `v519`, `v524`, `v525`, `v529`,
`v530`, `v531`, `v532`, `v533`, `v534`, `v535`, `v59` (`.test.js`; the list of files is
`validation/5.37/S1/verlist-files.txt`).

One test asserted equality: `source/tests/v536.test.js` line 78 `assert.equal(VERSION, '5.36')` became
`assert.ok(['5.36', '5.37'].includes(VERSION))` (comment "5.37: the version is 5.37"). The rest of that test (the
reserved tables) is unchanged.

## 2. `v536_hu.test.js`: the cores of the Windows programs

Line 58 asserted `capabilities.huSolver.cores` = `['avx2', 'sse']` on Windows. 5.37 links the generic core (`gen`,
the Linux host's core, built with the same flags as on Linux) into `EightMax.exe` and `mwcli.exe`, so that
`EIGHTMAX_HU_CORE=gen` can run it in the Windows host (the c1d520 fix, #6). mwcli lists the cores it links, so the
Windows list is now `['avx2', 'sse', 'gen']` (appended at the end; `autoCore` and every default are unchanged). The
Linux list is unchanged.

## 3. Expectations that depended on the platform (from the 5.36 patch, corrected where noted)

These assertions held only for the Linux programs and are now stated for the program under test. None is weaker on
Linux: on Linux each asserts exactly what it asserted in 5.36.

| test | 5.36 expectation | 5.37 expectation | reason |
|---|---|---|---|
| v514 eqtime `--build-id` (#1) | stdout `^EightMaxBuild=<16 hex>\n$` | `\r?\n` | MinGW text-mode stdout writes CRLF. The 5.36 patch's version of this line also commented out the bad-usage refusal loop; 5.37 restores it (it runs again on every platform). |
| v536_hu memMiB refusal texts (#13) | stderr ends `\n` | `\r?\n` | same, on stderr |
| v536_hu check64 core (#11) | `c.build === 'gen'` | `c.build === s.core` everywhere, and `s.core === 'gen'` off Windows | check64 names the core it ran on, which is the automatic core of the program: avx2 or sse in the Windows programs |
| v536_hu determinism, `core=sse` run (#12) | equal to the automatic-core reference | Windows: equal to an sse reference at 1 thread; Linux: unchanged | the Windows automatic core is avx2 (FMA), numerically different from sse by construction (section 4 of the fixes file: FMA contraction is the whole difference) |
| v59 / v532 Python output | split on `\n` | split on `\r?\n` | Windows Python writes CRLF |
| v536_hu determinism, source check of server.c (#12, 5.37) | server.c contains `VT = em_hu_host_core();` | server.c contains `VT = em_hu_host_core_env(&why);` and hu_run536.h returns `em_hu_host_core()` for unset, empty and `auto` | server.c chooses the core through the `EIGHTMAX_HU_CORE` override; the check still proves the default is the 5.36 choice (one more assertion than before) |
| v55 desktop checkpoint folder (#18) | `$HOME/EightMax/studies/<id>` | the host's own rule (`checkpoint_host.saveDir`): Windows `%USERPROFILE%\Documents\EightMax`, else `$HOME/EightMax`; and `/api/info` `saveDir` must be that folder (a new assertion) | `server.c` `init_save_dir` |

## 4. Skips (counted as SKIPPED, never as passed)

| test | when | reason text |
|---|---|---|
| v514 / v515 / v516 comparisons with 5.13 / 5.14 / 5.15 | not Linux x86-64 and `EM_TEST_MWCLI_51x` unset | the archived program is a Linux x86-64 program (CI sets the variables to the delivered Windows programs, so these run there) |
| v517 "the 5.16 program" (#2) | same, 5.16 | `NO516`: no Windows 5.16 program; validation/5.16/linux-bin/mwcli is a Linux x86-64 program and EM_TEST_MWCLI_516 is not set (EightMax/mwcli.exe of EightMax-Windows-5.16.zip from the release history; on CI ci/old-mwcli/5.16/mwcli.exe) |
| v518 "the games" (#4) | same, 5.17 | `NO517` (as above with 5.17) |
| v518 "the games" (#4), v515 (5.14), v516 (5.15): the program variable unset on Linux and the archived file missing (5.37 review) | the file is not in this tree | before: `t.diagnostic(...)` and return, which counted as a PASS; now `t.skip` with the same text |
| v518 "a translated state" (#3) | same, 5.17 | only its subtest "refused by the 5.17 program" is skipped (`NO517`); the rest of the test runs. In 5.36 this part was silently not run when the file was missing; the 5.36 patch made it a diagnostic. |

A variable that names a file that does not exist is now a FAILURE (v517, v518), not a skip.

## 5. New assertions (stricter)

- `v520_hu.test.js`: a 5.37 test runs `tools/c1d520.js` with `EIGHTMAX_HU_CORE=gen`; besides every check of the tool
  (the same bound as before), the host must report core `gen` and the native exploitabilities must equal, bit for bit,
  the Linux record `validation/5.20/c1d/c1d520.json`. The 5.20 test with the automatic core is unchanged and is
  expected to keep FAILING on Windows runners with AVX2+FMA (fixes file, #6).
- `v55.test.js`: `/api/info` `saveDir` equals the folder the test reads.
- `v520_hu.test.js` (5.37 review): the 5.20 test with the automatic core asks for it explicitly (`--hu-core auto`, so
  an inherited `EIGHTMAX_HU_CORE` cannot change the core) and asserts that `/api/info` `engine` is the automatic
  choice: `gen` off Windows; on Windows `huSolver.autoCore` of `EM_TEST_MWCLI --capabilities` when set, else avx2 or
  sse. The bound is unchanged.

## 6. Assertions that had been disabled by a trailing comment (5.37 review)

Code written after `//` on the same line never runs. These assertions are restored to their own line, unchanged; all
pass on Linux with build `bb17b5fe2b7fc0b3` (`validation/5.37/S1/review/regress-G.tap`):

| file:line (before) | restored assertions | origin |
|---|---|---|
| v515.test.js:148 | tool name `validate_windows515.ps1`, the script is ASCII, `$count -gt 1000` | a 5.16 comment edit (found by the review) |
| v510.test.js:47 | selftest510 `failed` 0, `untested` 0, `passed` = the number of check ids | pre-existing |
| v514.test.js:98 | the two fixture specs have protocol 4 | pre-existing (5.22 comment) |
| v52.test.js:189 | the refusal names the 10 million iteration limit | pre-existing (5.11 comment) |
| v571.test.js:263 | the 5.8+ run completes and its measurements equal 5.7's | pre-existing (5.8 comment) |
| v58.test.js:95 | `sourceDeals` 20000, `responseDealsPerSeat` 200000 | pre-existing (5.9 comment) |
| v58.test.js:101 | `blockDeals` 1024 | pre-existing (5.9 comment) |

Found by a scan of `source/tests/*.js` for code after a trailing `//` (strings and regular expressions removed first);
no other case was found.
