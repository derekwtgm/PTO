# 6.6 reconnaissance: Workbench items P1, P9 and P11 (read-only)

Tree: `<dev65>` (HEAD `199bf55`, M6.5 RC2). The shipped ZIP `<pto>/EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip` (SHA-256 `441582d5…4a65`) holds a byte-identical `RUN-SOLVER-ANALYSIS.cmd` (both `e114bc39…fae6c`, verified).
Paths below are relative to the Workbench tree unless given in full. **V** = I checked it in the code or files. **H** = a hypothesis or inference I did not run.

---

## 1. RUN-SOLVER-ANALYSIS.cmd and stale user-facing texts

### 1.1 What it launches now (V)
- `RUN-SOLVER-ANALYSIS.cmd:23` sets `EM_TOOL=tools\solver-analysis-0370m64.cjs`.
  - `:45` serve runs `"%EM_NODE%" "%EM_TOOL%" serve --port %EM_PORT%` (default port 48764, `:43`), then `wait-ready`, then opens `http://127.0.0.1:%EM_PORT%/`.
  - `:60` analyze, `:74` identity and `:82` verify-result also run **without `--engine-manager`**.
  - `:64` first-test runs `tools/first-integration-0370m64.cjs`, which has no `--engine-manager` option at all (grep finds none).
  - The header (`:3`) still says "Milestone 6.4 … analysed with the bundled EightMax 5.35".
- Without the flag, `tools/solver-analysis-0370m64.cjs:274` picks `S.createService` (not `createService65`), and `:120` picks `A.createAnalyzer` (not `createAnalyzer65`). The result is the pinned 5.35 program (`solvers/eightmax-5.35/mwcli.exe`, build `2e68f567199245a4`), exactly as in 6.4.
- Effect on the UI (V): when the service runs without an engine manager, `analysis/service.cjs:216` answers 404 `engines-not-configured`. `jobs65` is null (`service.cjs:68`), so section 7 of the panel shows only "This analysis service runs without the engine manager (Milestone 6.4 mode): engines, runs and the store are not available" (`src/solver-analysis-ui-0370m65.js:261`).
  - **So the shipped launcher cannot reach any 6.5 UI feature:** engines, hardware, runs, store or compare.
  - No `.cmd` in the package starts `serve --engine-manager`. Only `ENGINES.cmd` comments mention the flag. On a PC the only way is manual: `runtime\node\node.exe tools\solver-analysis-0370m64.cjs serve --engine-manager`.

### 1.2 Why it still defaults to 5.35 (V, from the reports)
- This was deliberate and opt-in in 6.5:
  - `docs/ENGINES-0.37.0-M6.5.md:5-7`.
  - `ENGINES.cmd:8-9` says "RUN-SOLVER-ANALYSIS.cmd (Milestone 6.4) still runs the pinned EightMax 5.35 program and does not use this selection".
  - Solver-API report `<pto>/EightMax-0.37.0-Milestone-6.5-Solver-API-and-Engines.md:30,271-277` says the same and calls switching it "open work for packages U and R".
  - Development Report `:160,:367,:481` ("Move RUN-SOLVER-ANALYSIS.cmd to the engine manager").
- The 6.5 release rule kept 6.4 launchers unchanged. `release-0370-m65.json testModes.milestone64` says the 6.4 launcher "is unchanged and still ships". `tests/release-0370m65.test.cjs:34-50` requires every 6.4 file to be unchanged unless it is on the hand-written list `tests/fixtures/m65/allowed-changes-0370m65.cjs`.

### 1.3 The engine-managed analysis service that already exists (V)
- `analysis/engine-manager.cjs` (772 lines): `createManager` at `:393`. Exports at `:767`.
- `analysis/service.cjs`:
  - `createService65` at `:281` = createService plus an analyzer from `createAnalyzer65` (`analysis/analyzer.cjs:830`) and the 6.5 jobs.
  - Endpoints:
    - `GET api/analysis/engines` (`:217`, `engineManager.list()`)
    - `POST engines/select` and `engines/rollback` (`:219-226`): 409 `busy` while a 6.4 job or a 6.5 run is active; afterwards `checkIdentity(true)` runs again and the reply carries `engine.summary()` and `identity`.
- `analysis/service-0370m65.cjs` (package U; header `:1-33`) provides these endpoints:
  - `engines/compatibility` (`compatibilityList`, `:205-221`): per engine `usable`, `engineVersion`, `build`, `status`, routes `preflop-mccfr`, `mw-mccfr-postflop` and `hu-dcfr` with missing features, and `active`.
  - `hardware`.
  - `runs`, plus pause, resume, cancel and report for each run.
  - `compare`, `store` and `store/results`.
- `tools/solver-analysis-0370m64.cjs serve --engine-manager [--data-dir DIR]` (`:265-280`) already serves all of this.
- The manager's default on Windows (V):
  - `defaultOf` (`engine-manager.cjs:589-595`) picks the newest usable engine with `status:'supported'`, else the newest `legacy` one.
  - `solvers/TRUSTED-ENGINES.json` lists: eightmax-5.36 `supported` (apiVersion 1.0.0, build `7f8469d8a33cab7f`); eightmax-5.35 `legacy`; eightmax-5.1-rollback `rollback`, which is used only when selected. All three are `windows-x64`.
  - **With `--engine-manager` the launcher would use 5.36 by default**, or the engine chosen with `ENGINES.cmd select`.
  - A rejected selection is NOT replaced silently: `current()` returns `engine-selected-rejected` (`:597-611`).

### 1.4 The change that makes the launcher use the selected engine and show its version and build (proposal)
1. `RUN-SOLVER-ANALYSIS.cmd`
   - Add `--engine-manager` to `:45` (serve), `:60` (analyze), `:74` (identity) and `:82` (verify).
   - Keep a fallback verb for the old behaviour, e.g. `serve-535` / `--pinned-535`, that runs the 6.4 path.
   - Rewrite the header `:2-17` for 6.6.
   - Before `start`, print the active engine with `"%EM_NODE%" "%EM_TOOL%" identity --engine-manager`.
2. Bug in `tools/solver-analysis-0370m64.cjs:148` (V, read only):
   ```js
   print(o, (out.ok ? 'VERIFIED ' : 'NOT AVAILABLE ') + 'EightMax ' + SI.PINNED.version + ' build ' + SI.PINNED.build + …
   ```
   - This always prints "EightMax 5.35 build 2e68f567199245a4", even with `--engine-manager` and 5.36 active.
   - It must use `v.summary.version`, `v.summary.build` and `v.summary.engineId` (`engineResultSummary`, `analyzer.cjs:824`, returns `{name, version, build, program, programSha256…}`).
   - Without this fix the launcher would show the wrong version.
3. `serve` (`solver-analysis-0370m64.cjs:276`) prints only the URL.
   - Add the engine in effect (`svc.analyzer.identity()` / `engineManager.current()`: engineId, version, build, `how` = selected/default) to the service window.
   - Optionally add `engine:{id,version,build}` to the token-free `ping` (`service.cjs:14`), so that `wait-ready` can echo it in the launcher console.
4. The UI already shows the engine once served with the manager:
   - 6.4 panel row "Active solver" (`src/solver-analysis-ui.js:325`, from `status.solver`).
   - Identity row naming the engine (`:327`).
   - Section 7.1 "Active engine: <id> (EightMax <ver>, build <b>, <status>, <label>) - <how>" (`solver-analysis-ui-0370m65.js:278`).
5. Tests that pin the launcher text, which must stay true or get a justified-change marker:
   - `tests/first-integration-0370m64.test.cjs:163-188`: ASCII/CRLF, verbs, `wait-ready --port %EM_PORT%`, `set "EM_PORT=48764"`, `call "%EM_APP%\STANDALONE-SOLVER-CHECK.cmd"`. Adding the flag keeps all of these.
   - `tests/isolation-0370m64.test.cjs:110`: the list of new .cmd files.
   - `tests/release-0370m65.test.cjs:34-50` (6.4-unchanged rule). In 6.6 this needs the same "frozen 6.5 manifest + allowed-changes list" treatment that 6.5 gave `release-0370m64.test.cjs:43-58`.
   - `tools/m65-0370-tests.cjs:69` (LAUNCHERS list).

### 1.5 User-facing files that still name older releases (V, by grep)
| File:line | Stale text |
|---|---|
| `RUN-SOLVER-ANALYSIS.cmd:3` (+ the help at `:4-17`) | "Milestone 6.4 … with the bundled EightMax 5.35" |
| `ENGINES.cmd:8-9` | "RUN-SOLVER-ANALYSIS.cmd (Milestone 6.4) still runs the pinned EightMax 5.35 …" |
| `READ-ME-FIRST.txt:1-22` (287 lines, **0 mentions of 6.5 or 5.36**; the same in the shipped ZIP) | "EIGHTMAX TEST WORKBENCH 0.37.0 MILESTONE 6.4 …", "Test it … RUN-0370-MILESTONE6.4-TESTS.cmd" |
| `docs/CHANGELOG.md:1` (**no 6.5 entry**; the same in the ZIP) | "# 0.37.0 Milestone 6.4 …" |
| `dashboard.html:70` → `START.html:126` (built by `tools/build.py`) | panel heading "Solver analysis (EightMax Test Workbench 0.37.0 Milestone 6.4)"; banner "with the bundled EightMax 5.35 (native calculation or its precomputed charts)" |
| `src/solver-analysis-ui.js:27` | fallback `SOLVER = {version:'5.35'}`; ":325" "(pinned in this Workbench)" when no service |
| `src/solver-analysis-ui-0370m65.js:261` | "Milestone 6.4 mode" note (fine as a fallback text, but it will be what users see until 1.4 is done) |
| `docs/ENGINES-0.37.0-M6.5.md:5-7` | "RUN-SOLVER-ANALYSIS.cmd … still run the pinned EightMax 5.35" |
| `tools/solver-analysis-0370m64.cjs:5,27-29,38-39` (help text) | "locates and verifies the EightMax 5.35 program"; "--solver-folder … must be the pinned 5.35 build" |
| `STANDALONE-SOLVER-CHECK.cmd:3-58` | 5.35-only by design. It is the 6.4 standalone check; launcher S of 6.5 also runs a 5.36 check. Keep it, but the 6.6 README should say which one is current. |

Historical docs that are fine as they are: `docs/SOLVER-ANALYSIS-0.37.0-M6.4.md`, `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md`, `READ-ME-MILESTONE-0.37.0-M6.4-TESTS.txt`, `RUN-0370-MILESTONE6.4-TESTS.cmd`. Also, `<pto>/USER-GUIDE-*` stops at Milestone 6; there is no user guide for 6.4 or 6.5.

---

## 2. Engine manager: flows, UI reporting, the timeout race

### 2.1 Flows (V, `analysis/engine-manager.cjs`)
- **Verification order** (header `:6-17`):
  1. trust store (`solvers/TRUSTED-ENGINES.json` + `<data dir>/TRUSTED-ENGINES.user.json`)
  2. file SHA-256 and size
  3. platform
  4. `--build-id` (timeout `buildIdTimeoutMs` 10000)
  5. `--capabilities` (10000 ms; 1 MiB stdout cap), or the legacy profile for builds `2e68f567199245a4` (5.35) and `7d08acc7eb4577ee` (5.1) (`LEGACY_PROFILES` `:75`)
  - `DEFAULTS` at `:56`. Rejection codes at `:46-55`.
- **Selection**: `<data dir>/engine-selection.json {selected, previous, history≤50}`. The data dir is `EIGHTMAX_WB_DATA`, else `%LOCALAPPDATA%\EightMax-Test-Workbench`. A data dir inside the app is refused.
  - `changeSelection` (`:613-627`): `previous` = the engine in effect before the change (the explicit selection, else the default).
  - `rollback` (`:629-636`) selects `previous`, or returns `engine-no-previous`.
- **Install** (`:674-760`):
  - The trust file must be explicit, absolute and outside the engine folder.
  - The source is verified before anything is copied. The files are copied to `.install-<id>-XXXX`, re-verified, then renamed into place (an old folder is moved aside as `.replaced-…`).
  - The entry goes into the user trust store (the shipped store is never changed). The manager verifies again, and any failure undoes everything (`undo`).
  - Target: `package` if `solvers/` is writable, else the user data dir `engines/`.
  - Windows install is a PC test: NOT RUN (Solver-API report `:15,:225`).
- **Dev override** (Linux CI): `EIGHTMAX_M65_MWCLI` + `EIGHTMAX_M65_MWCLI_SHA256`, label `dev-override`. Never on Windows.

### 2.2 How the active engine reaches the UI (V)
- `list()` (`:638-649`) → `current:{engineId, how, label}` plus `selection`, `engines[]`, `usable[]` and `rejected[]` → `GET api/analysis/engines`.
- `compatibilityList()` (`service-0370m65.cjs:205-221`) adds `active`, routes, `ranges` method and `gpuTraining` → `GET api/analysis/engines/compatibility` → `renderEngines()` (`solver-analysis-ui-0370m65.js:274-286`):
  - The "Active engine" line.
  - A table: Engine, Version, Build, Status, Compatibility, Routes, Ranges, ACTIVE.
  - A select box: rejected engines are disabled with their code.
  - A selection/previous note.
- `status.solver` = `identityView()` (`service.cjs:81-87`) feeds the 6.4 panel's "Active solver" row.
- After select or rollback, the UI calls `refreshEngines()` and clears the hardware cache (`:288-292`).

### 2.3 The timeout race
- **Failure (V)**, from `<scratch>/rr3/suite-M65.tap:1772-1789`:
  - `not ok 291 - M6.5 timeout: a hanging engine and its child are killed…`, `duration_ms: 1211.17`.
  - Assertion `pid 5285 is gone` at `tests/engine-manager-0370m65.test.cjs:302:34`.
  - The test (`:292-306`) uses `buildIdTimeoutMs: 1200` and the fake `hang.sh`, which writes its own pid, starts `sleep 300 &` and writes that pid too.
  - Rate: 2 of 4 CI suite runs, 0 of 360 local runs, and 3 of 3 alone runs passed (Development Report `:402`).
- **Bridge (V)**, `analysis/mwcli-bridge.cjs`:
  - `killTree` (`:185-199`), Linux: takes `descendantsOf(child.pid)` from /proc, SIGKILLs the child, then each descendant. It is fire-and-forget: it returns nothing and waits for nothing.
  - On Windows it spawns `taskkill /PID … /T /F` and does not wait for it either (`:190-193`). It adds a 500 ms SIGKILL fallback after taskkill exits.
  - `runProcess` resolves in `finish()` on the child's `'close'` event (`:261`), i.e. once every holder of the stdout/stderr pipes has closed them, or `killGraceMs` 3000 after `'exit'` (`:42`, `:260`).
  - The grandchild `sleep` inherits the pipes, so `'close'` means "every process has closed its fds". It does not mean "every process has terminated".
  - The kernel closes files (`exit_files`) **before** it marks the task a zombie (`exit_notify`). So there is a short window in which the pipe is closed but `/proc/<pid>/stat` still shows a live state (H, kernel ordering; it fits the 1211 ms duration, where the grace timer was never used).
- **Test helper defect (V by reading)**, `tests/engine-manager-0370m65.test.cjs:21`:
  ```js
  const alive = (pid) => { try { process.kill(pid, 0); return !zombie(pid); } …
  ```
  `zombie()` returns false when the `/proc` read fails. A pid reaped between `kill(0)` and the read is therefore reported **alive**. This is a false positive the proposed patch does not fix; the patch only retries for 2 s, which hides it.
- **Proposed test patch** (`<pto>/EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch`): adds `goneWithin(pid, 2000)`, a 25 ms poll, at `:302`. This is sound as a test fix, and a process that survives SIGKILL still fails.
- **Recommendation: a product-level fix plus a test fix.**
  - (a) Make `killTree` return a Promise:
    - Linux: after SIGKILL, poll each killed pid until `kill(pid,0)` throws ESRCH or the state is `Z`, bounded at about 2 s with a 25 ms step. Return the pids still running.
    - Windows: resolve on taskkill `'exit'`, plus a check that the child has exited.
  - (b) In `runProcess`, when `killedFor` is set, `await` it before `resolve()`. Add `leftover:[pids]` to the result, and report a failure (`engine-not-runnable` / `cancelled` with `leftover`) if any pid survives.
  - (c) Fix `alive()`: ENOENT after a successful `kill(0)` means gone.
  - Why the product fix matters:
    - A cancel is followed at once by `fs.rmSync(runDir…)` (`analysis/training-runner.cjs:179,191,298`) and `fs.rmSync(j.dirs.base…)` in a silent try (`service-0370m65.cjs:405`). On Windows a still-running engine holding its state file makes that removal fail silently, leaving temp folders behind. The endurance "no temp file left" rule would catch it only by chance.
    - Engine switch and select during teardown also rely on "the process is gone".
  - Note that full *reaping* of re-parented grandchildren cannot be guaranteed: their parent becomes init or a subreaper. "Terminated (gone or zombie)" is the correct guarantee, which is exactly what the test's `alive()` means.

---

## 3. The 52 skipped tests in the 6.5 CI suite

Source: run 49655342971, `<scratch>/rr3/suite-M65.tap`. Totals: tests 1950, pass 1897, fail 1, cancelled 0, skipped 52. Parsed by me (V).

| Count | Skip reason (TAP) | Dependency | Can CI enable it? |
|---|---|---|---|
| 26 | the text names the native engine: "native engine (EIGHTMAX_TEST_CLI) required" ×9, "native EightMax engine not available (set EIGHTMAX_TEST_CLI)" ×7, "native EightMax CLI not available (set EIGHTMAX_TEST_CLI)" ×6, plus 4 single variants (linked preflop study, checkpointed training, postflop training, "native engine required") | **EightMax 5.1 native CLI** (`EIGHTMAX_TEST_CLI`) | yes, see below |
| 18 | no reason text | `{skip:!native}`, where `native=process.env.EIGHTMAX_TEST_CLI` (`tests/convergence.test.cjs:7`). 17 such occurrences are in convergence, cpu-checkpoints, native-archive, native-management, native-reviewed, solver and reviewed-study; 11 names checked by file (V) | the same |
| 6 | "FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH)" (`tests/video-replay-026.test.cjs:5`; finder `src/video-replay.js:17`) | ffmpeg/ffprobe | yes: `sudo apt-get install -y ffmpeg` in the linux job next to `mono-devel xvfb openbox` (`windows-0370-m65.yml:248`), or `EIGHTMAX_FFMPEG`. This machine has `/usr/bin/ffmpeg` (V). |
| 1 | "the Windows fake engine runs on Windows only" | Windows | runs in the Windows `full (m65)` job; leave it |
| 1 | "EIGHTMAX_525_DIR does not name an unpacked 5.25 release folder" | 5.25 release, not redistributed | keep as skip (or a CI-only artifact; licence question) |

So 44 of the 52 skips depend on `EIGHTMAX_TEST_CLI`. The Development Report `:402` says "29 … EIGHTMAX_TEST_CLI, 6 FFmpeg, 1 Windows only, the rest without a reason". It counts only skips whose reason names the CLI; the reason-less ones are CLI-gated too.

**Enabling `EIGHTMAX_TEST_CLI`:**
- On Windows (V):
  - Older workflows set `EIGHTMAX_TEST_CLI=(Resolve-Path native\mwcli.exe)`: `<pto>/.github/workflows/windows-0361.yml:44`, `windows-0362-m1.yml:119`.
  - `RUN-TOOL.cmd:10` and the training launchers do the same.
  - `windows-0370-m65.yml` never sets it (grep: 0 hits), and `RUN-0362-MILESTONE3.1-TESTS.cmd` (the `full` job) does not set it either. So the `full (m65)` Windows job probably skips the same tests (H, not checked against its TAP).
  - Cheapest step: set it in the `full` job.
- On Linux (H):
  - The tests expect "the Linux CLI compiled from the supplied EightMax 5.1 source" (`tests/convergence.test.cjs:2-3`).
  - The Workbench ships `native/source/` (mw.cpp, mwcli.cpp, build.sh). `build.sh linux` needs `../build/native.html`, `build-info.json` and `../tools/fingerprint.js` from the full 5.1 source tree, which the package does not ship.
  - I found no 5.1 Linux build or full 5.1 tree locally. `<work>/scratch-solver-native/source/build/linux/mwcli` is 5.35 (`--build-id` `2e68f567199245a4`); `<tmp>/eightmax-native-*` are 5.36 dev builds.
  - Pattern to copy: commit a pinned Linux 5.1 build as `m370m66-ci/linux/mwcli-51` with a `.sha256` file and export it the way `EIGHTMAX_M64_MWCLI` is exported (`windows-0370-m65.yml:220-238`).
  - Then add `EIGHTMAX_TEST_CLI` to the workflow's "real-engine skip = FAIL" regex (`:296`).

---

## 4. Release engineering, CI, endurance

### 4.1 How the 6.5 ZIP is built (V, `tools/make-release-0370m65.py`, 653 lines, docstring `:1-34`)
- Verbs: `paths`, `relocate`, `record`, `manifest`, `overlay M64_ZIP OUT`, `assemble M64_ZIP OVERLAY DEST`, `package OUT.zip [--base M64_ZIP]`, `verify ZIP [JSON]`.
- Pins: `STAMP=(2026,12,11,12,0,0)` (`:41`), `RECORD='release-0370-m65.json'`, `PREVIOUS='release-0370-m64.json'`, `M64_ZIP_SHA256=adb50299…`, `M64_SUMS='evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt'` (`e1de5c74…`).
- Limits: `MAX_ENTRY=120` characters including the top folder; `MAX_FILE=100 MiB`.
- `EXECUTABLES` (7) must be byte-identical. `MWCLI51=b3e675bf…`.
- `PINS=tests/fixtures/m65/pinned-engines-0370m65.cjs`.
- **For 6.6**, a new `tools/make-release-0370m66.py` needs:
  - `RECORD`, `PREVIOUS`
  - the M6.5 ZIP name and SHA-256 `441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65`
  - a frozen `evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt`
  - `STAMP`
  - the pins file

### 4.2 Version strings and identifiers to bump for 6.6 (V)
- `release-0370-m66.json`: `release` "0.37.0 Milestone 6.6". `applicationVersionString` stays "0.37.0" unless `src/engine.js:4` `VERSION='0.37.0'` changes; `release-0370m65.test.cjs:31` pins that file's hash.
- New: `tests/release-0370m66.test.cjs`, `tests/fixtures/m66/allowed-changes-0370m66.cjs`, justified-change markers in `tests/release-0370m65.test.cjs`, and `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`.
- `tests/release-chain.cjs`: both `order` lists end at `release-0370-m63.json`. They must be extended (m64, m65, m66) if 6.6 rebuilds any executable.
- Runner and launcher: `tools/m66-0370-tests.cjs`, `RUN-0370-MILESTONE6.6-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt`.
- Result format:
  - `src/solver-analysis-result.js:63` `WORKBENCH_65='0.37.0-m6.5'`. **Its validator requires equality** (`:214`). A 6.6 `createdBy` change must accept a set of values, or saved 6.5 results stop validating.
  - Same for `:55` `WORKBENCH='0.37.0-m6.4'` (`:257`).
  - Also: `analysis/strategy-store.cjs:453,643` (`'0.37.0-m6.5'`), `tools/coverage-matrix-0370m65.cjs:614`, `tools/decisions62-0370m65.cjs:233`.
- UI headings: `dashboard.html:70` (then rebuild START.html with `tools/build.py`); `READ-ME-FIRST.txt`; `docs/CHANGELOG.md`.
- PTO deliverables: `BUILD-IDENTITY-0.37.0-Milestone-6.6.json`, `DELIVERABLES-0.37.0-Milestone-6.6.sha256`, ZIP + `.sha256`, `ci-request-0370m66.json`, and the workflow `windows-0370-m66.yml` (env `M66_ZIP`, previous `M65_ZIP` + SHA-256, result branches `m66-0370-results/…`).

### 4.3 CI workflow `<pto>/.github/workflows/windows-0370-m65.yml` (1074 lines) (V)
- **Trigger**: push to `workbench-0370-milestone-6.5` touching `ci-request-0370m65.json`, or `workflow_dispatch` (`:39-43`).
- **Plan job** (`:61-136`) checks the request:
  - The `purpose` must name exactly the committed ZIP SHA-256; the placeholder `ZIP_SHA256_TO_FILL` is refused.
  - Launcher modes `[AXESTGDVI]|64[A-NPRSTUVW]`; D is refused (8 h).
  - Endurance entries `{os: windows|linux, duration: Nh|Nm}`, 10 to 330 min.
  - `full` ∈ {m65, m64}; `sustained` extras are whitelisted.
- **Jobs**:

  | Job | Line | Runner | Limit (min) |
  |---|---|---|---|
  | package | 137 | ubuntu | 20 |
  | pin536 | 179 | windows | 20 |
  | linux | 206 | ubuntu | 270 |
  | launcher | 319 | windows | 600 |
  | ui | 490 | windows | 90 |
  | clean | 555 | windows | 90 |
  | dialog | 636 | windows | 40 |
  | startup | 680 | windows | 40 |
  | full | 724 | windows | 200 |
  | profile | 777 | windows | 40 |
  | probe | 819 | windows | 45 |
  | sustained | 876 | windows | 165 |
  | endurance | 946 | matrix | — |

  The current request (`<pto>/ci-request-0370m65.json`) runs only `linux:true`.
- **Classification today:**
  - **PASS / FAIL**: each job's final "Outcome" step, `[ steps.X.outcome = success ]` (`:317,488,553,634,…,1074`). `run.json` on the result branch records the `outcome` string (success, failure, cancelled or skipped).
  - **Linux suite**: a pass needs `# fail 0` AND `# cancelled 0`. Failed files are rerun alone 3 times: pass / fail / "absent (not in this ZIP)" (`:287-288`, `:300`). Top-level `^RESULT: PASS` lines are counted, 3 of 3 (`:299`).
  - **SKIPPED**: a real-engine skip (regex `:296` over EIGHTMAX_M64/M65_MWCLI, M65_HU, 5.36, Linux mwcli, huSolver) → FAIL. Other skips are only listed.
  - **NOT RUN**: only launcher E accepts exit 1 when the one NOT RUN item is the install test (`:594-597`). Otherwise NOT RUN → FAIL.
  - **CANCELLED** (test level): Node `--test-timeout` 1800 s per file shows as `# cancelled` → FAIL. It is not labelled "TIMED OUT".
  - **Endurance tool exits**: 0 PASS, 1 FAIL, 3 BLOCKED, 5 NOT JUDGED (`:952`). The smoke must be 5; the job passes on 0 only.
  - **Not distinguished:**
    - WARNING: zero occurrences. The "PASS with a WARNING" in the reports is the author's judgement.
    - BLOCKED at job level: it collapses to failure.
    - TIMED OUT vs CANCELLED vs FAIL: a `timeout-minutes` overrun and a manual cancel both end as step outcome failure or cancelled; no label separates them.
    - SKIPPED as a verdict.
    - NOT RUN as a verdict.
    - There is **no aggregate verdict job** that maps all jobs to one PASS/FAIL/WARNING/BLOCKED/SKIPPED/CANCELLED/TIMED OUT/NOT RUN table. The reports build that table by hand.
  - For 6.6: add a final `verdict` job (`needs: all`, `if: always()`) that reads each `needs.<job>.result` (success, failure, cancelled, skipped) plus the per-job `run.json`, endurance exit codes and NOT RUN lists, and writes `VERDICT.json`/`.md` with the 8 classes. A job timeout can be detected from the step log ("exceeded the maximum execution time") (H).

### 4.4 Endurance tooling (V)
- `tools/endurance-0370m65.cjs` (766 lines, header `:1-41`; doc `docs/ENDURANCE-0.37.0-M6.5.md`).
- `CYCLE` (`:57`): calc-ref, calc-cached, calc-hand, calc-budget, calc-cancel, calc-hand, engine-restart, train-interrupt, calc-memory, calc-hand, train-corrupt, engine-broken, train-cancel.
- Every `calc-*` goes through the **6.4 endpoint** `POST /api/analysis/analyze` (`:664`) on decisions of `examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl`. The `train-*` jobs call `training-runner.cjs` in the host (`:380-399`).
- **So the workload is preflop only.** This is stated in Endurance Report `<pto>/EightMax-0.37.0-Milestone-6.5-Endurance-Report.md:162,209` and in ENDURANCE doc `:88-93`.
- That doc says the postflop, linked and HU routes "are not reached through analysis/service.cjs yet". **This is now stale**: the service the harness builds (`SV.createService({…engineManager: mgr…})`, `:384`) already creates `jobs65` (`service.cjs:68`), so `POST /api/analysis/runs` with modes `linked-postflop` / `quick` / `preflop-rooted`, plus pause/resume/cancel, exists in the same process.
- Constants (`:51-54`): refDeals 20000, handDeals 10000, cancelDeals 400000, pressureMemMiB 64, trainChunk 5000, jobTimeoutMs 600000. Rules (`:61-70`): memory growth ≤ 25 % of the first third + 64 MB and slope < 2 MB/min; drift ratio 1.5 + 250 ms.
- **Extending it requires:**
  - **postflop / linked**: new kinds `run-linked` and `run-quick` via `POST api/analysis/runs` (mode `linked-postflop`, small budgets such as QUICK 20000 per street from `solver-analysis-ui-0370m65.js:32`), polling `runs/ID`; a list of translatable postflop decisions from the hands file; expected outcomes (done + resultClass, or a refusal code); time-per-kind drift probes.
  - **HU**: a heads-up recorded-hand file (none ships in `examples/solver-analysis/hands/`, which has only 3 files) and an engine with `huSolver`. On Windows that is 5.36. On Linux the 5.36 dev build via `--engine` (CI already sets `EIGHTMAX_M65_HU` to the same file), with `huFallback:'refuse'` (DCFR) and a `mw-mccfr` fallback case.
  - **multiway postflop**: 3+ live-seat postflop decisions from the same file (H: the sample is a mixed 6-8 player file).
  - **engine-switch**: on Linux the dev override is a single engine, so `select:not-tried` (ENDURANCE doc `:91-93`). Two Linux engines with `linux-x64` manifests (the 5.35 Linux build `m370m64-ci/linux/mwcli` and 5.36 `m370m65-ci/linux/mwcli-536`) would have to be trusted through a user trust store in the run's data dir, as `engine-broken` already does. Then select + rollback + an analysis under each.
  - **checkpoint**: `runs/ID/pause` → `resume` across chunks (the analogue of `train-interrupt`), plus a corrupted run checkpoint.
  - **cancel**: `runs/ID/cancel` mid-chunk, with an orphan check that depends on the killTree fix in 2.3.
  - **memory-pressure**: a run with small `memMiB` per stage and `calc-memory`-style refusal codes.
  - Judgement: per-kind expected outcomes and drift classes, and a `minJobsPerThird` that still holds with slower jobs (a linked run is much longer than 1.4 s calc-ref). The CI `stepMinutes` / `jobMinutes` formula (`windows-0370-m65.yml` plan) still caps a run at 330 min.

---

## 5. Solver Analysis UI: what is shown today (V)

Files: `src/solver-analysis-ui.js` (6.4 panel, 629 lines), `src/solver-analysis-ui-0370m65.js` (section 7, 581 lines), `src/solver-analysis-report-0370m65.js`. **Section 7 works only when the service runs with `--engine-manager`**, which the shipped launcher does not do (§1.1).

| Item | Shown? | Where |
|---|---|---|
| Active solver version/build | yes | 6.4 "Active solver" `solver-analysis-ui.js:325`; 7.1 "Active engine … (EightMax ver, build b, status, label) - how" `-0370m65.js:278`; per result `:419` |
| Available engines | yes | 7.1 table + select (rejected ones disabled with code) `:280-281` |
| Compatibility | yes | `engineRows` `:72-77`: compatible / REJECTED code: reason; routes preflop MCCFR / postflop multiway MCCFR / heads-up DCFR with missing features |
| Progress | yes | `progressRows` `:80-93` + progress bar (`progressFraction`) |
| **ETA** | **no** | only elapsed and `deals/s` (`:85`); service provides `dealsDone/dealsTarget/dealsPerSecond` (`service-0370m65.cjs:294`), so ETA = (target-done)/rate is derivable, not displayed |
| CPU / RAM | yes | "CPU busy (whole computer)" now/max; solver peak memory / budget; free memory / service RSS `:89-92`; 7.2 logical CPUs, total/free MiB `:312` |
| GPU | yes | `:91`, 7.2 `:313`; "not used (CPU-only calculation)" |
| Deals | yes | deals completed, training deals done/target, chunk `:84-85`; per stage `:441` |
| Threads requested / used | yes | `:88`, per stage `:442` |
| Strategy source | yes | `#sa65-source` `:416` (native / chart / store hit / imported) |
| Frequencies, EVs, CIs | yes | `#sa65-actions` `:430`: frequency, EV (bb), std. error, 95 % interval, EV status, EV fallback share |
| Fallback | yes | fallback influence + largest share `:433`; range fallback per stage; HU fallback option `:211` |
| Convergence | yes | `#sa65-convergence` table (check, status, measured, threshold) + result class `:444-450` |
| Quality checks | yes | quality.cjs checks above; budget stability in compare `:542`; WITHHELD figures `:428` |
| Refusal reasons | yes, as codes | "Refusals and errors (reason codes)" `code: message` `:456`; select/rollback refusals `:290` |
| Plain-language warnings | partly | `WARNING <code>: <message>` `:458`; honesty banner `REP.HONESTY`; no plain-language summary layer ("what this means / what to do") above the codes |

Gaps for P9: no ETA; codes rather than plain language; the shipped launcher hides all of section 7; the 6.4 heading and banner still say 6.4 / 5.35 (§1.5).
