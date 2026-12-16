# EightMax 5.36: the 18 Windows CI regression failures (run 49549142817) and the solver test setup

Recon for Milestone 6.6. Read-only. The only things I ran were short checks: a Linux/Wine native solve of 100
iterations, 1 thread, about 4 s; one v52 test under Wine 4 times, about 1 s each; one MinGW cross link; and
fingerprint/`git apply --check`. I deleted every temporary file afterwards.
Labels: **[V]** = I verified it myself (command or file read). **[H]** = hypothesis. **[D]** = taken from a document I did not re-check.

## 0. Key sources

| what | where |
|---|---|
| classification doc (61 lines) | `<pto-5.36>/release-5.36/WINDOWS-CI-REGRESSION-5.36.md` (branch `eightmax-5.36`, commits 0b4e5279 + fe082b8a) |
| raw CI results, run 49549142817 | git ref `origin/eightmax-536-results/49549142817` in `<pto-5.36>` (commit 693fbc33). Inside: `em536-regression/regression-tests.txt` (**UTF-16LE, CRLF**, written by PowerShell Tee-Object; read it with `iconv -f UTF-16`), `regression-tests.json`, `diagnostics/{v52,v55}.tap`, `diagnostics/c1d520-Ks7d2c.{json,stderr.txt}` |
| round 4 results | `origin/eightmax-536-results/49527344216` (24 failures) |
| workflow | `<pto-5.36>/.github/workflows/eightmax-5.36-windows.yml` (412 lines) |
| request file | `<pto-5.36>/ci-request-536.json` |
| prepared patch | `<scratch>/em536fix/em536-windows-test-portability.patch` (see §2) |
| 5.36 source | `<em536>` (git, branch master only, no stash. Head 8d5f383. Fingerprint `7f8469d8a33cab7f` [V]) |

## 1. The 18 failures, one by one

Totals in run 49549142817 [V]: `passed 904 failed 18 skipped 112 timed out 0 | hardware-dependent run 48 skipped 43`
(regression-tests.txt line 325). Round 4 (49527344216) had 898/24/112. Round 5 cleared six of them: v514 5.13 compare,
v515, v516, v55 river enumeration (enum55), v59 and v532.

| # | test (file:line) | doc class | CI evidence [V] | my finding | fix |
|---|---|---|---|---|---|
| 1 | v514 "5.14 eqtime ..." `source/tests/v514.test.js:94` (assert at :107) | test portability (CRLF) | `operator: 'match'` | **[V] reproduced under Wine**: `eqtime.exe --build-id` prints `"EightMaxBuild=7f8469d8a33cab7f\r\n"`, and the test regex `/^EightMaxBuild=[0-9a-f]{16}\n$/` fails. MinGW text-mode stdout writes CRLF. | regex `\r?\n`. **The patch has a bug here (§2).** |
| 2 | v517 "the 5.16 program ..." `v517.test.js:129` | test portability | `expected: 0, actual: ~` (status null, spawn failed) | [V] `validation/5.16/linux-bin/mwcli` is an **ELF x86-64** program. The test copies it to `%TEMP%\em517-mwcli516-<pid>`, a name without an extension. libuv on Windows does not start such a file (ENOENT). With `.exe` added it would still fail, because the file is a Linux program. The doc's "no .exe" explanation is only half the cause. | patch: on non-Linux, `old516()` returns '' and the test SKIPs unless `EM_TEST_MWCLI_516` is set. The temp copy gets `.exe` on win32. For a real run, CI also has to supply the Windows 5.16/5.17 `mwcli.exe` (`ci/old-mwcli/README.txt` leaves them out on purpose). |
| 3 | v518 "a translated state ..." `v518.test.js:67` | same as #2 | `The "string" argument must be of type string. Received type undefined` (stderr undefined after the failed spawn) | same cause as #2, with 5.17 | same as #2 |
| 4 | v518 "the games ..." `v518.test.js:118` | same as #2 | `expected 0 actual ~` | same as #2 | same as #2 |
| 5 | v52 "5.2 native host: a study started through /api/study/start ..." `v52.test.js:212` | WARNING, open | `failureType: 'uncaughtException'`, `assert(!this.paused)` at `Parser.finish (node:internal/deps/undici/undici:6229:9)` ← `Socket.<anonymous> (undici:6563:36)` ← `endReadableNT`. Duration 771 ms. Host stderr is empty. | §3.2 | none prepared (not in the patch) |
| 6 | v520_hu "tools/c1d520.js ... (Ks7d2c): every check passes" `v520_hu.test.js:308` | "known, pre-existing ... same value as on Linux" | `FAILED Ks7d2c native/js: exploitability after 100 iterations: raked difference 8.674e-3 <= 2 x 3.175e-3 + 1e-4 points {"plain":0.0031747509906413507,"raked":0.008674472795149324,"bound":0.006449501981282702}`, 29 of 30 checks passed in 62.1 s | §3.1. **"Same value as on Linux" is FALSE.** On Linux this check PASSES. | none prepared |
| 7-10 | v53 ×4 (zero-width defect :15, Student t :22, selection :23, paired uncertainty :27) | test portability (link) | `collect2.exe: error: ld returned 1 exit status`. The CI compiler is the runner's **MinGW GCC 15.2.0 at C:/mingw64** (not the pinned 13.2). | **[V] reproduced on Linux** with `x86_64-w64-mingw32-g++-posix` 13: the same link of `study53_probe.cpp` + `json.o` with `--gc-sections` leaves 11 undefined symbols (`mw_create, mw_free, mw_info, mw_is_external, mw_load_stream, mw_write_stream, mw_import, mw_export, mw_train, mw_action_ev, mw_response_gain`). With the patch's `study53_probe_stubs.cpp` it links (probe.exe 780,085 bytes). | patch: stubs file plus win32-only link argument |
| 11 | v536_hu "river spot ... check64 agrees" `v536_hu.test.js:98` (assert :138) | test assumption | `expected: 'gen', actual: 'avx2'` | [V] The Windows programs are built with `EM_DUAL` and pick avx2 when the CPU has AVX2+FMA (`source/native/hu_run536.h:84-99`, `em_hu_host_core`). [D] RELEASE-5.36.md (S2 fix) says Wine gives the same result: "core=auto differs by design". | patch: `c.build === s.core`, and `gen` asserted only off win32 |
| 12 | v536_hu determinism (core sse) `v536_hu.test.js:143` | test assumption | sha `b01bc355…` expected, `237a03e0…` actual | same as #11: the reference run is avx2 and the `core=sse` run is compared with it | patch: separate sse reference at 1 thread on Windows |
| 13 | v536_hu memMiB `v536_hu.test.js:208` | test portability (CRLF) | stderr ends `...not loaded\r\n` and the regex wants `\n$` | same mechanism as #1 (stderr). Not run under Wine, but expected to reproduce. | patch: `\r?\n` in both regexes (:230, :235) |
| 14 | v55 "bounded-payoff interval" `v55.test.js:23` | test portability (link) | ld undefined references (same as #7) | same as #7 | patch: stubs |
| 15-17 | v55 "no payoff bound" :37, "exactness" :43, "ranking" :52 | doc: "same link failure" | `expected 0 actual ~` (NOT a link error) | [V] A cascade. In 5.36, `probe()` (v55.test.js about :13-17) assigns `probeExe` **before** building it. After #14's build fails, the next tests spawn a file that does not exist, so status is null. | patch: set `probeExe` only after a successful build |
| 18 | v55 "desktop: studies are checkpointed ..." `v55.test.js:216` (assert :236) | test portability | `assert.ok(fs.existsSync(path.join(dir, 'request.json')))` false | [V] The test looks in `path.join(h,'EightMax','studies',id)`. On Windows the host saves under `%USERPROFILE%\Documents\EightMax` (`source/native/server.c:228-240`, `init_save_dir`). I saw the same under Wine: the host wrote to `C:\users\root\Documents\EightMax\`. | **not in the patch.** Use `path.join(h, process.platform==='win32' ? 'Documents' : '', 'EightMax','studies',id)` or ask the host for its save dir (/api/info). |

Patch coverage: 15 of 18. Of those, #2-4 turn into SKIPs on Windows, and a skip is not a pass. Not covered: #5 (v52),
#6 (c1d520) and #18 (v55 desktop). This matches the doc's line 61, which lists #5 and #18 as open but not #6.
The doc's summary arithmetic is right (16 + 1 + 1 = 18; #6 is c1d520 and #5 is v52).

## 2. The "prepared patch" (build 90ac14308d948018)

- **Location [V]:** `<scratch>/em536fix/em536-windows-test-portability.patch` (305 lines,
  35,414 bytes, sha256 `fd360e6bbbf22f51dbc9e4d3b984935f1fd5a0d3cd6106c19b46fd918e4c646d`, 2026-12-15 13:16). Beside it:
  `em536fix/tree/` (a full patched copy of the 5.36 tree) and `em536fix/runs/` (Linux TAP of the patched test files plus
  `exits*.txt`). Workflow wf_08abefc9 made it, with the note "applies cleanly ... checked only, not applied".
- **NOT in any git location [V]:** `<em536>` has only `master`, no stash, and untracked files only in
  `build/` and `__pycache__/`. No branch in `pto-em536` holds it. `eightmax-5.37` (worktree `<pto-5.37>`)
  is still at fe082b8a, the same commit as eightmax-5.36. `<em537>` (created 2026-12-16 00:33) has a
  `source/` identical to em536 (`diff -rq` shows nothing). No other `*.patch` exists. **Risk:** the patch lives only in
  the scratchpad, which a cleanup can wipe. Copy it somewhere durable (for example a commit on eightmax-5.37).
- **[V]** `git apply --check` on em536/src: applies cleanly. The fingerprint of `em536fix/tree/source` is
  `90ac14308d948018`, which matches the reports. The current tree is `7f8469d8a33cab7f`.
- **Files:** new `source/tests/study53_probe_stubs.cpp`, plus v514, v515, v516, v517, v518, v53, v532, v536_hu, v55,
  v56 and v59 `.test.js`.
- **DEFECT in the patch [V]:** patch line 55, `v514.test.js:107` of the patched tree. The new `// 5.37: ...` comment is
  inserted in the middle of the line, before `for (const a of [[], ['fast'], ['pruning', '--nope']]) assert.equal(q(a).status, 2);`.
  That turns the bad-usage refusal checks into a comment, so they silently stop running. The Linux run in
  `em536fix/runs/v514.tap` (8/8 pass) cannot show this. Fixing it changes the build id again, so 90ac14308d948018 is
  not the final id.
- **Validation:** the patched tests ran on Linux only (`runs/*.tap`, all 0 fail). Nothing patched has run on Windows.
  The win32-only branches (stubs, `.exe` suffix, sse reference, CRLF) are untested except for my stub link check above.

## 3. Detailed analysis

### 3.1 c1d520 (#6): measurement, tolerance, root cause

- **What it measures [V]** (`source/tools/c1d520.js`, header lines 1-24; native part :175-192). The heads-up postflop
  solver, preset Ks7d2c. Settings: tree "fast", pot P0=6, stack 40, maxBets 3, all-in re-raises, forceAllin 0.2,
  iso 1, ranges seeded `101+idx` (`presetCfg`, about :44). Rake `{rate 0.05, cap 1}` versus no rake, ITER=100.
  - Native side: the desktop host (`EightMax.exe`, `EIGHTMAX_THREADS=1`, GPU off) solves 100 iterations. The tool saves
    the result and reads the full double exploitability from the EM8SOL2/EM8SOL3 file (`12+L+20`).
  - JS side: `jsEx` from the JS core.
  - Rule: `dr = |native_raked − js_raked| <= bound = 2·|native_plain − js_plain| + 1e-4` (percent points; :190-192).
- **Figures [V]:**

  | | native plain | native raked | js plain | js raked | du | dr | bound | result |
  |---|---|---|---|---|---|---|---|---|
  | Windows CI 5.36 (diagnostics json) | 0.3783443524176976 | 0.3006263503086691 | 0.38151910340833894 | 0.3093008231038184 | 3.1748e-3 | 8.6745e-3 | 6.4495e-3 | FAIL (dr/bound 1.345) |
  | Linux host 5.36 `build/linux/eightmax` (my run) | 0.379962948403994 | 0.31054493360792584 | same JS | same JS | 1.556e-3 | 1.244e-3 | 3.212e-3 | pass |
  | Wine, 5.36 `build/windows/EightMax.exe` (my run) | printed 0.3783 | **0.3006263503086691** (bit-identical to CI) | | | | | | FAIL as CI |
  | Wine, **5.35** `em535/EightMax/EightMax.exe` (build 2e68f567199245a4, my run) | 0.3783443524176976 | 0.3006263503086691 | | | | | | identical to 5.36 Windows |
  | Linux 5.20 record `validation/5.20/c1d/c1d520.json` | 0.379962948403994 | 0.31054493360792584 | identical JS | | 1.556e-3 | 1.244e-3 | 3.212e-3 | pass (5.20 failed on Jc9c3h instead: 2.014e-2 > 1.162e-2) |

  [V] On Linux 5.36 the check PASSES: `validation/5.36/S4/regression/regression-5.36.tap:4071`, `ok 654 ... c1d520 ...`,
  "30 checks in 58.753 s". The RELEASE-5.36.md "c1d520 FAIL" in package S was a host-BLOCKED case, not a tolerance
  failure (RELEASE-5.36.md:204-213 and :434).
- **Correcting the doc:** "same value as on Linux" is wrong. The JS values are the same. The native values differ by
  1.6e-3 (plain) and 9.9e-3 (raked). "Pre-existing / in 5.35: yes" holds for the Windows program: under Wine, 5.35
  gives bit-identical numbers.
- **Root cause, [H] but strongly supported:** the Windows host is a dual-core build and runs the AVX2+FMA solver core
  (`hu_run536.h:84-99`: `EM_DUAL → em_hu_cpu_has_avx2() ? solver_vt_avx2() : solver_vt_sse()`; Linux uses `solver_vt_gen()`).
  FMA contraction changes the rounding. After 100 DCFR iterations the exploitability drifts by about 1e-2. The bound
  takes as its yardstick the unraked native/JS difference at exactly 100 iterations. VALIDATION-5.20.md §8 item 1
  already calls this "a bad rule": that number swings by more than two orders of magnitude between 5 and 100 iterations.
  The JS cores are bit-identical on both platforms. The binary is the only thing that changes, and Wine (real
  CPUID, AVX2+FMA on this host [V]) reproduces the CI bits exactly. This rules out the Windows OS or runner as the
  cause. Not yet separated: avx2 vs sse. The host has no core override, so I could not run the sse core inside the host.
- **Fix options:**
  - (a) Test: on win32, or whenever the host core is not `gen`, judge native against JS with the A1-A3 agreement rules
    of 5.25. They are already implemented as `c1dRules` in `v520_hu.test.js:266-278` and that test (#653) passes on
    Windows. The c1d520 native/js exploitability line would then be a diagnostic only.
  - (b) Tool: replace the 100-iteration point bound with a bound over a range of iterations, or a bound after
    convergence.
  - (c) Product: an env override for the host's core (for example `EIGHTMAX_HU_CORE=sse|avx2`) so the check can run
    on sse. This changes native code and the build id.

  Any of these changes the fingerprint.

### 3.2 v52 native host study (#5): the WARNING

- **What [V]:** the uncaught exception `assert(!this.paused)` comes from Node's bundled undici (fetch) parser in
  `Parser.finish`, called on the socket's `end` event. Node is pinned at 22.23.5 (`PIN_NODE`). It failed in 3 of 3
  Windows executions: round 4, round 5, and the diagnostics re-run (`diagnostics.txt`: `v52.test.js exit 1`). In the
  diagnostics run the other 17 v52 tests passed and 1 was skipped. Host stderr is empty.
- **Client and server code [V]:**
  - Client: `source/tests/checkpoint_host.js:13`, `api = (route, body) => fetch(...)`.
  - The test often reads only `.status` and never consumes the body: `study/result` 404, the two `study/start` 400s,
    the `study/start` 200, the 409 and the `study/stop` 200 (`v52.test.js:212-236`).
  - Server: `server.c:161`, `respond()` sends `Connection: close` with Content-Length. Then `conn_main` (:986-996)
    calls `shutdown(s, SD_SEND)` and `closesocket`.
- **Wine check [V]:** I ran the same single test 4 times under Wine with the 5.36 Windows `EightMax.exe` (wrapper as
  `EM_TEST_HOST`) and Linux node 22.23.5. All 4 passed, about 828 ms each, so it does not reproduce. The Windows
  failure took 771 ms, which is about the length of a full pass. So the exception probably fires late in the test, or
  during teardown when `withHost` kills the host [H].
- **Hypotheses:**
  - H1 [H, most likely]: an undici race. A response body is never consumed, so the parser is paused by back-pressure.
    The server's FIN (or an RST from Windows `closesocket`) then arrives, `Parser.finish` runs while paused, and the
    assertion fires. The ordering of FIN and data on Windows' TCP stack would explain Windows-only. Wine runs on
    Linux sockets, which would explain why Wine passes.
  - H2: Windows `closesocket` sends an RST when unread request bytes remain (lingering).
  - H3: an undici bug specific to Node 22.23.5 (check against the undici changelog).
  - Evidence that weakens a host-side cause: the host's HTTP and study code are the same as 5.35 [D, doc row 5].
    The test fails as `uncaughtException`, not on one of its own asserts.
- **Fix (test side, does not change the program):**
  - In `checkpoint_host.js`, make `api` consume or cancel every body (`await r.arrayBuffer()` or `r.body?.cancel()`),
    or use `node:http` with `agent:false`.
  - To get evidence first: add an `EM_TEST_HOST` loop job on windows-latest that runs v52 20 times, with and without
    body consumption.
  - This is also relevant to Workbench code that calls the host with fetch.

## 4. How the solver CI runs

- **Trigger [V]** (`eightmax-5.36-windows.yml:23-27`): `workflow_dispatch`, or a push to branch `eightmax-5.36` that
  changes `ci-request-536.json`. To request a run, edit and commit that JSON (purpose text, `buildLinux`,
  `regression`, `compat`, `limitSecondsPerFile`, `selftests`) and push.
- **Request validation [V]:** the `plan` job (:38-70) accepts selftest flags matching `--selftest[0-9]{2,3}` with args
  matching `[A-Za-z0-9_./{}-]+`, and `limitSecondsPerFile` as an integer from 60 to 3600 (default 1500).
- **Jobs [V]:**

  | job | runner | timeout | what it does |
  |---|---|---|---|
  | `build-windows` | ubuntu-24.04 (WSL1 on Windows could not run it) | 90 min | pinned cross toolchain: mingw g++ 13.2.0-6ubuntu1+26.1, mingw-w64 11.0.1-3build1, binutils 2.41.90.20240122, libz-mingw 1.3.1, node 22.23.5; `node source/tools/build.js build`; SHA-256 compared with SHA256SUMS |
  | `build-linux` | ubuntu-24.04 | 60 min | |
  | `regression` | windows-latest | 300 min | see below |
  | `compat` | windows-latest | 90 min | `source/tests/compat/run-compat.cjs --ranges` |
  | `publish` | ubuntu | 15 min | pushes every artifact to branch `eightmax-536-results/<run id>` (`-attempt<N>` on reruns), 4 push retries, then fails unless every job passed. That is why publish shows "failure" in run 49549142817. |

  The `regression` job runs, in order:
  - `test_windows.ps1`, `test_native_host.js`, `test_native_mw.js`;
  - the requested mwcli self-tests (47/48/49/57/571);
  - the test-environment step (sitecustomize for LF on Python streams, an empty `libdl.a` shim, `LIBRARY_PATH`);
  - `node source/tools/run_tests.js <json> --limit=<n> --retry-load-sensitive`;
  - a diagnostics step on failure (raw TAP of v52 and v55, the full c1d520 report).
- **Artifacts:** `actions/upload-artifact`, retention 14 days. The results branches stay in the repo. Local copies of
  the branches `eightmax-536-results/{49521823217, 49522893304, 49524168343, 49524936890, 49526134330, 49527344216, 49549142817}`
  exist as remote refs in `<pto-5.36>`.
- **Duration of run 49549142817 [V]** (`gh run view`): 13:17:51 to 14:28:47Z, about 71 min.
  - plan 4 s; build-windows 2 min 27 s; build-linux 4 min 55 s; compat 1 min 15 s.
  - **regression 68 min** (13:20:30 to 14:28:35). The slowest files: v59 322.6 s, v571 168.5 s, v56 158.1 s, v534 154.9 s, v515 137.9 s.
- **Old programs:** `ci/old-mwcli/{5.13,5.14,5.15}/mwcli.exe`, pinned in `ci/old-mwcli/SHA256SUMS.txt` and passed as
  `EM_TEST_MWCLI_513/514/515`. 5.16 and 5.17 are deliberately missing (README.txt).
- **The fingerprint rule [V]:** `source/tools/fingerprint.js` hashes `source/` including `source/tests` and
  `EightMax/.github/workflows/*`. Any test fix therefore gives a new build id and new program bytes, and the Workbench
  6.5 ZIP pins the 5.36 `mwcli.exe` by SHA-256. The root workflow and `ci/` are outside the fingerprint.

## 5. Running the regression suite locally on Linux

- **Runner [V]:** Node, not Python. The official runner is `node source/tools/run_tests.js [report.json] [--limit=s] [--retry-load-sensitive]`
  (73 lines). It runs one `node --test --test-reporter=tap tests/<f>` per file, parses the TAP, lists
  hardware-dependent tests (regex `/CUDA|native host|compiler|Windows|GPU/i`), and retries the names in
  `tests/load_sensitive.json` once.
- **What the release evidence used [V]:** `validation/5.36/S4/regression.sh` ran
  `node --test --test-concurrency=1 --test-reporter=tap tests/*.test.js` from `source/`, with these variables:
  - `EM_TEST_MWCLI=<src>/build/linux/mwcli`
  - `EM_TEST_MWCLI_535=<5.35 linux mwcli>`
  - `EM_TEST_MWCLI_513/514/515`
  - `EM_TEST_HOST` unset (the suite builds its own host through `tests/native_build.js`), then `v520_js` again with `EM_TEST_HOST`.

  Classification used Python: `evidence/S3/classify.py` and `compare-prev.py`.
- **Result:** 4711 s, 1033 top-level tests, PASS 995, FAIL 0, SKIPPED 38.
- **Other dependencies:** Python 3 (v59, v532, v513 needs numpy), g++/gcc for the compiled probes, Playwright for the
  UI tests (skipped when missing).

## 6. Which of the 18 reproduce off Windows

| # | Linux native | Wine (Windows programs, Linux node) | status |
|---|---|---|---|
| 1 eqtime CRLF | no | **yes [V]** (`\r\n` from eqtime.exe) | reproduced |
| 13 memMiB CRLF | no | yes, same mechanism [H] | not run |
| 2-4 v517/v518 | no (Linux programs run there) | no: needs Windows libuv spawn semantics; would need node.exe under Wine | not reproducible here |
| 5 v52 | passes [D] (S4) | **no [V]** (4/4 pass) | needs real Windows |
| 6 c1d520 | passes [V] | **yes, bit-identical [V]** (5.36 and 5.35 hosts) | reproduced |
| 7-10, 14 probe link | link with the MinGW cross toolchain: **yes [V]** (11 undefined `mw_*`); stubs fix it [V] | probe.exe could run under Wine | reproduced (link) |
| 15-17 cascade | follows from 14 | | by reading the code [V] |
| 11-12 avx2 auto | no (gen) | yes [D] (RELEASE-5.36.md: Wine "core=auto differs by design") | not run by me |
| 18 Documents path | no | host path [V] (`C:\users\root\Documents\EightMax`); the full test would need a HOME mapping | partly |

So 14 of 18 can be reproduced or checked on this Linux machine with Wine and the MinGW cross toolchain (#1 and #6-18).
The exceptions are #2-4 (they depend on Windows node/libuv) and #5 (seen only on real Windows). After any test fix, a real
Windows CI run (about 71 min) is still needed.
