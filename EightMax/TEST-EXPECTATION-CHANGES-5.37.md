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

## 7. Package S2: `--capabilities` of 5.37 (`v536.test.js`) and the EV `samples` range (`v41.test.js`)

Package S2 (m66-design 3.1) adds the `--ev` policy `averageThenCurrent` and raises the `--ev` `samples` cap to
64,000,000. Following SOLVER-API-1.0.md section 6 (a new optional value and new feature flags are a MINOR change)
`apiVersion` becomes `1.1.0`, and `features` gains two fields after `evMethods`. Two expectations of the 5.36 test
change; every other assertion of that test (format, engine, build, platform, `resultCompatibleWith`, protocols,
every other feature, limits, verbs) is unchanged:

| line | 5.36 expectation | 5.37 expectation | reason |
|---|---|---|---|
| `assert.equal(c.apiVersion, '1.0.0')` | `1.0.0` | one of `1.0.0`, `1.1.0` | MINOR version of the API: additions only (the exact value `1.1.0` is asserted by the new `v537_ev.test.js`) |
| `assert.deepEqual(c.features, {...})` | without the two fields | adds `evPolicies: ['average','current','averageThenCurrent']` and `evMaxSamples: 64000000` | the two new feature fields; the object is still compared exactly (deepEqual), so no other change can pass unnoticed |

One more expectation follows from the same change, in `v41.test.js` ("4.1 numeric safety: background-job fields are
validated before conversion"): the desktop host's `POST /api/mw/jobs/ev` validates its request with the same `--ev`
parser (`action_ev.hpp` `evParams`), and the test checks that the value just outside each documented range is refused
(400). The documented upper bounds of `samples` and `minSamples` for EV are now 64,000,000, so the table entries
became `samples: [16, 64000000]`, `minSamples: [16, 64000000]` (5.36: 2,000,000): 64,000,001 must be refused, as
2,000,001 was. With the old entry the test asked that 2,000,001 be refused, which is now a valid request (the host
answered 202). The response-gain part of the test, the malformed-number loop and every other range are unchanged.

New tests (stricter, nothing loosened): `source/tests/v537_ev.test.js` (capabilities and limits; the bounds of
`samples`; `averageThenCurrent` shares, an independent exact evaluator, sampled vs exact, thread independence, and
the unchanged output of `policy: "average"`).

After the adversarial review of S2 (build `94e4ca4f56a7eba9`), within the same new file:
- the thread-independence check of the 2,100,000-sample run compares 1 and 2 threads (was 1 and 3; the 2-thread rule of
  design m66 0.2). The check stays a cross-thread-count bit comparison;
- the `missing: "refuse"` message is "no stored average or current strategy" (the rule no longer has a "trained"
  sub-case: an existing row is always the current strategy);
- added: `coverage.averageLookups` = `storedLookups` - `currentLookups` with `averageThenCurrent`, absent with `average`;
- added test 4: on a second ladder state (seed 2, 1,000 deals) that reaches rows with no average and a uniform current
  strategy, `averageThenCurrent` with `fallback: "foldCheck"` and `"uniform"` equals the independent evaluator (average,
  else the `--node` current strategy wherever the row exists, else the fallback), with 0 fallback lookups; and
  `missing: "refuse"` completes with the same bits. Build `2c03b20574616669` fails it (foldCheck, hand 1 action 1:
  5.012419357544507 vs 4.960308313948044), which is the deviation from design 3.1 item 2 the review found.

## 8. Package S3: `apiVersion` 1.2.0 (`v536.test.js`, `v537_ev.test.js`)

Package S3 (m66-design section 4) adds heads-up options and `--capabilities` `huSolver` members, a MINOR change
(SOLVER-API-1.0.md section 6): `apiVersion` becomes `1.2.0`. Two expectations change; nothing else in either file:

| file, line | before | after | reason |
|---|---|---|---|
| `v536.test.js`, `assert.ok([...].includes(c.apiVersion))` | one of `1.0.0`, `1.1.0` | one of `1.0.0`, `1.1.0`, `1.2.0` | MINOR version of the API |
| `v537_ev.test.js`, `apiVersion` | `assert.equal(c.apiVersion, '1.1.0')` | one of `1.1.0`, `1.2.0` | the same; the S2 features it checks are unchanged (the exact value is asserted nowhere else: `v537_hu.test.js` checks the S3 members of `huSolver`) |

`v536_hu.test.js` and `v520_hu.test.js` are unchanged: `huSolver` is compared member by member there, and S3 only
appends members. New tests (stricter): `source/tests/v537_hu.test.js` (7 tests: S3 options, bit identity of the
layouts and with the 5.36 release program, refusals, the disabled sums8, checkpoint resume after a normal end and
after SIGKILL).

### 8.1 S3 review fixes (`v537_hu.test.js`, build `e8192df0b53af998`)

The review found that a resume with mwcli's default check schedule (`checkEvery` 0) is not bit-identical to the
uninterrupted solve (MAJOR-1). `checkpoint=` and `resume=` now need `checkEvery` > 0 and `det=1`, and the checkpoint
records the build, det and checkEvery. Expectations of the S3 file `v537_hu.test.js` (new in 5.37, never released)
change accordingly; no expectation of an earlier file changes:

| test | before | after | reason |
|---|---|---|---|
| capabilities | `checkpoint` = `{format, resume}` | adds `requires` (the six conditions) | the condition of the bit identity is published |
| refusals | resume and checkpoint calls without `checkEvery` | the same calls with `checkEvery=5`; five new refusals (exit 2) without `checkEvery` > 0 or with `det=0`; a new refusal (exit 3) of another `checkEvery`; the run field of the file is read and compared with `--build-id` | the new rule; stricter |
| killed and resumed | the iteration read at a fixed offset | the offset includes the run field (u32 M + M bytes) | the format gained the run field |
| new: resume with `target > 0` | - | 2 trees (16-bit full; float32 compact, 2 threads): the target is the check value at 45, the checkpoint at 20; resumed = uninterrupted in stop iteration, solution, exploitability and checks | the case the review reproduced (MAJOR-1) |

## 9. Package T: `resultCompatibleWith` lists the 5.36 release build (`v536.test.js`)

Package T (m66-design section 8.1, release preparation) adds the 5.36 release build to `--capabilities`
`resultCompatibleWith`, because the compatibility suite proves it (build `7f6da16c6019e6a4`; first shown on `247e956fd84faaab`, which differs
only in a source comment). One expectation changes:

| file, line | before | after | reason |
|---|---|---|---|
| `v536.test.js`, `assert.deepEqual(c.resultCompatibleWith, ...)` | `['2e68f567199245a4']` | `['7f8469d8a33cab7f', '2e68f567199245a4']` | the 5.36 release build first, then 5.35 |

Evidence (`validation/5.37/T/`): the compatibility suite (`source/tests/compat/`, the states, node outputs, EV and gain
bits of the 5.35 build, which the 5.36 release build `7f8469d8a33cab7f` reproduced in package S4) 70 of 70 on Linux
(`compat-linux-T.json`); the same suite under Wine with `mwcli.exe` (`compat-wine-T.json`, functional evidence only);
`--ev` of 15 requests bit for bit equal to the 5.36 release program `validation/5.36/linux-bin/mwcli`
(`ev-identity-T.json`, 0 differences); heads-up solutions, `--hu-node` and `--hu-check64` outputs of 40 cases equal to
the 5.36 release program (`hu-identity-T.json`, 120 comparisons, all identical). After the change `v536.test.js` and
`v537_ev.test.js` pass (`linux-tests/regress-T-touched.tap`, 16 of 16), as do `v537_hu.test.js` and `v536_hu.test.js`
(`linux-tests/regress-T-hu.tap`, 14 of 14; the first T text swapped the two counts). Nothing else in any test changes; `apiVersion` stays `1.2.0` (the list's
meaning is unchanged, only its content).
