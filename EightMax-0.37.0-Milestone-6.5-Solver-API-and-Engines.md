# EightMax Test Workbench 0.37.0, Milestone 6.5: Solver API 1.0 and engine management (deliverable 5)

## Summary

EightMax 5.36 (build `7f8469d8a33cab7f`) is the first solver program that implements the **EightMax Solver API 1.0.0**. The API sets
out how a program finds the solver, checks it and uses it: the identity verbs, the capabilities line, the verbs and their exit codes,
the determinism rules and the version rules. The Workbench has a new **engine manager**. It finds engine folders, checks each one
against a trusted manifest (SHA-256 of every file, build id, capabilities), refuses incompatible engines with a named code, picks the
default engine, and lets the user select, install and roll back an engine **without rebuilding the Workbench**. Three engines ship:
5.36 (supported, the default), 5.35 (legacy) and 5.1 (rollback only).

**Status:** implemented and tested on Linux. The Windows checks are not all complete:
- The shipped Windows engines cannot start on Linux. The tests check their files and then stop at `engine-platform-mismatch`, as
  designed.
- The engine install on Windows is a PC test: **NOT RUN** (choice E in launcher I and the engine-install item of the clean job are
  NOT RUN in run 49566816623).
- The release ZIP is **RC2** (SHA-256 `441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65`, 102,291,740 bytes, commit
  `6f03ce7a`). RC1 (`32db7fd7...`, commit `ed7c5a7a`) is superseded: its final validation run 49540279653 found test and workflow
  defects (section 8), and that run was cancelled.
- Final validation run 49566816623 on RC2: package, pin536, ui, clean, dialog, startup, profile, full (m65), full (m64), launcher S,
  64N and 64I, endurance Windows 1 h and endurance Linux 1 h PASS. Launcher I and V exit 1 by design (NOT RUN items). The linux job is
  FAIL by a workflow counting defect, and it also had a real non-pass: solver-analysis-ui-0370m65 was CANCELLED alone three times at the 600 s timeout, which the workflow wrongly judged as a pass. The 4-hour Windows endurance in run 49566816623 is **PASS** (240 min, 10667 jobs, 0 unexpected), the first Linux-only
  rerun of RC2 (run 49595270742) was cancelled by the 150-minute job limit (not a test failure), the second (run 49627199083) is **INVALID** (GitHub success, but the workflow judged a cancelled test as passed; fixed in `dcf29f65`),
  and the third (run 49655342971) is **PASS** by the workflow's rule with a WARNING (section 8).
- Windows CI of the 5.36 branch: run 49526134330 PASS (`test_windows.ps1` 126 passed, 0 failed, 0 skipped; compatibility against 5.35
  succeeded; build-linux rebuilt the four Windows programs byte-identical). Round 4, run 49527344216 (self-test fix): build, self-tests
  and compat PASS, `test_windows.ps1` 126/0/0, regression **FAIL** (898 passed, 24 failed, 112 skipped). Round 5, run 49549142817 (CI
  environment only): regression **FAIL** (904 passed, 18 failed, 112 skipped). Of the 18 failures, 16 are test defects, 1 is the known
  pre-existing c1d520 check, 1 is an open warning (v52), and 0 are attributed to 5.36. See section 8 and the Compatibility report.
- The shipped `RUN-SOLVER-ANALYSIS.cmd` launcher still uses the pinned 5.35 program. The engine manager is opt-in there (section 7).

Sources:
- 5.36 tree: `SOLVER-API-1.0.md`, `RELEASE-5.36.md`, `BUILD-5.36.md`.
- Workbench dev tree (master `b8d88a5`): `docs/ENGINES-0.37.0-M6.5.md`, `solvers/TRUSTED-ENGINES.json`, `solvers/*/ENGINE-MANIFEST.json`,
  `solvers/eightmax-5.36/IDENTITY.json`, `release-0370-m65.json`, `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md`.

Nothing in this report is a claim of game-theory-optimal play. Every result carries `gtoClaim: false` and `accuracyVerified: false`.

## 1. Identities

| Item | Value | Source |
|---|---|---|
| EightMax 5.36 release build | `7f8469d8a33cab7f` (source commit `c80d64e`, built three times with identical bytes) | RELEASE-5.36.md, BUILD-5.36.md, IDENTITY.json |
| Solver API | 1.0.0 | SOLVER-API-1.0.md |
| `mwcli.exe` (Windows, bundled as `solvers/eightmax-5.36/mwcli.exe`, 5,188,608 bytes) | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` | RELEASE-5.36.md; manifest; re-hashed for this report |
| `mwcli` (Linux build of the same source, not bundled) | `66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34` | RELEASE-5.36.md, ENGINES 3 |
| `EightMax.exe` / `eqtime.exe` / `gpustress.exe` (in the 5.36 release, not bundled in the Workbench) | `fd4e01a2...deb9b` / `ee2ef0b8...2d2a0c` / `8d4ad911...28c01` | RELEASE-5.36.md, IDENTITY.json `notBundled` |
| EightMax 5.35 build | `2e68f567199245a4` (Windows `mwcli.exe` `621f81b1...a841`) | TRUSTED-ENGINES.json |
| EightMax 5.1 rollback build | `7d08acc7eb4577ee` (`native/mwcli.exe` `b3e675bf...2f72`, unchanged) | TRUSTED-ENGINES.json, release-0370-m65.json |
| `EightMax-Windows-5.36.zip` | SHA-256 `5ebd762378bbb96bb5c34e6d1a4d444f41e9ef247b0f83d922ae6d0ee0f4fe77`, 101,463,402 bytes (PTO branch `eightmax-5.36`, `release-5.36/`) | release facts; RELEASE-5.36.md gives the size as about 96.8 MiB |
| `EightMax-5.36-evidence-beside.zip` | SHA-256 `364ce9afb667700d8e818a3fbf82422d0d0fe3305942be8108d195444914fc84`, 10,813,942 bytes | RELEASE-5.36.md (hash); release facts (size) |
| Workbench 0.37.0 Milestone 6.5 release ZIP (RC2) | SHA-256 `441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65`, 102,291,740 bytes, commit `6f03ce7a`; supersedes RC1 `32db7fd7...` (commit `ed7c5a7a`) | CI facts |

The Workbench bundles only `mwcli.exe` from the 5.36 release. It is byte-identical to the release program. The host, the tools, the
offline page and the source are not bundled, because the analysis does not use them (IDENTITY.json `notBundled`).

## 2. Discovery and identity (API section 1)

| Query | Output | Meaning |
|---|---|---|
| `mwcli --build-id` | one line `EightMaxBuild=<16 hex>`, exit 0 | the source fingerprint; the same source gives the same id on Linux and Windows |
| `mwcli --capabilities` | one JSON line, `"format":"eightmax-solver-capabilities","apiVersion":"1.0.0"` | what the program can do (section 3) |

A program without `--capabilities` (5.35 and older) prints a usage error and exits 2. The caller then identifies it by its build id
and uses a **built-in legacy profile** (API "none").

The engine manager discovers engines as follows (ENGINES 1):
- It looks at every folder `solvers/<id>/` and `<data>/engines/<id>/` that holds an `ENGINE-MANIFEST.json`.
- It skips folders whose names start with `.`, because those belong to an install in progress.
- The verdict is cached until the manifest, a trust store or any listed file changes (size, modification time, inode).

## 3. Capabilities (API section 3.5, ENGINES 5 and 6)

The 5.36 capabilities line declares:
- **Verbs:** `train`, `--node`, `--ev`, `--gain`, `--ranges`, `--hardware`, `--capabilities`, `--build-id` and the other dispatched
  verbs, plus a `huSolver` block that lists the four heads-up DCFR verbs.
- **Spec protocols:** 1, 3, 4 and 5.
- **Features:**
  - preflop and postflop roots, weighted ranges, at most 8 seats;
  - action streams shared / deal, training streams default / philox64;
  - abstractions exact / compact / detailed / ranked;
  - gain methods exact / sampled / restricted / exact-hu, EV methods auto / exact / sampled;
  - `reservedTables`, `rangesVerb`, `hardwareVerb`, ICM up to 16 players, cash model `cash-5.20-v1` with a 2 bb straddle;
  - GPU for equity and best response only (no GPU training).
- **Limits:** for example 5 sizes per list, 8 actions per node, `memoryMiBMax` 65536.
- **`resultCompatibleWith`:** `["2e68f567199245a4"]`, the 5.35 build.

New verbs in API 1.0:

| Verb | What it does |
|---|---|
| `--ranges` | Reach of every hand of several seats at one node, from one state load. 5.35 needs one `--node` call per seat. The result is byte for byte the `--node` reach. |
| `--hardware` | Logical processors and memory, plus a recommendation that is advice only. The engine never applies it. `threadsDeal` = min(2, logical) under the measured hardware rule v2, which stays provisional until the PC thread sweep. |
| `--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64` | The desktop host's heads-up DCFR solver, run from the command line. It has a memory refusal before allocation and repeatable multi-thread solves (`det=1` with `checkEvery`). |
| `--capabilities` | The line above. |

Built-in legacy profiles (no `--capabilities`):

| Engine | Profile |
|---|---|
| 5.35 `2e68f567199245a4` | 47 verbs; spec protocols 1, 3, 4, 5; no `--ranges`, `--hardware` or `--capabilities`; `reservedTables` false; preflop and postflop roots |
| 5.1 `7d08acc7eb4577ee` | 22 verbs; spec protocols 1, 3, 4; preflop roots only |

How features are used: `engine.has(name)` answers per feature, and an unknown name is false. A request for a missing feature is refused
with `engine-feature-missing`. Two examples:
- `engine.ranges()` uses `--ranges` when it is listed, and otherwise one `--node` call per seat. A test with the real 5.36 Linux build
  shows that both ways give the same bits.
- The heads-up DCFR route needs `capabilities.huSolver`.

## 4. Engine selection (ENGINES 7)

- **Default** (nothing selected): the newest usable `supported` engine (by version, then id). In 6.5 that is 5.36, the only supported
  engine. If 5.36 is rejected on a computer, for example because a file changed, the default becomes the newest usable `legacy`
  engine (5.35), and the rejection is listed with its code. A `rollback` engine is never the default.
- **`select(id)`**: the engine must pass verification at that moment. `previous` becomes the engine that was in effect before.
- **`rollback()`**: selects `previous`; the engine that was current becomes the new previous. Without a previous engine the answer is
  `engine-no-previous`.
- **A selected engine that is rejected later** gives `engine-selected-rejected`. It is reported and **never silently replaced** by
  another engine.
- **Where the selection is stored:** `<data>/engine-selection.json`. The data folder is taken from, in order: the option,
  `EIGHTMAX_WB_DATA`, `%LOCALAPPDATA%\EightMax-Test-Workbench`, the XDG data folder. A data folder inside the application folder is
  refused, so the package is never written to. The history keeps at most 50 entries.
- **Interfaces:**
  - CLI: `ENGINES.cmd list | verify | select | rollback | install | capabilities | hardware`.
  - Service endpoints: `GET api/analysis/engines`, `POST .../select`, `POST .../rollback`. Both POST endpoints answer 409 while a job
    runs.

## 5. Trusted manifests with SHA-256 (ENGINES 2 and 3)

An engine is a folder plus `ENGINE-MANIFEST.json`. The manifest holds:
- engineId (which must equal the folder name), engineVersion, build, apiVersion (`null` for legacy) and platform;
- the program, and every file with its size and SHA-256;
- `resultCompatibleWith`.

It has no time stamp, so the same folder gives the same bytes on every computer. The SHA-256 of the manifest file must appear in a
**trust store**:
- `solvers/TRUSTED-ENGINES.json` ships with the package. The Workbench never changes it.
- `<data>/TRUSTED-ENGINES.user.json` receives the entries of user installs. An entry is taken only from a trust file the user names
  explicitly, never from the engine folder itself.

Shipped trust store (checked against the files for this report):

| engineId | build | API | status | manifest SHA-256 | program SHA-256 |
|---|---|---|---|---|---|
| `eightmax-5.36` | `7f8469d8a33cab7f` | 1.0.0 | supported (default) | `5fb4f5e67040b028255f6251cf88e837de7277df6cf26f2a41c1e81cd32caa71` | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` |
| `eightmax-5.35` | `2e68f567199245a4` | none (legacy profile) | legacy | `7d17eb05171a5abbc93561adc6bb51d5277e7ee29826daf7c32ee9720844adeb` | `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841` |
| `eightmax-5.1-rollback` | `7d08acc7eb4577ee` | none (legacy profile) | rollback | `7187afa1c7491887fac78445d2bcd47e644ed9a9e95c2789b911642324d1d0f6` | `b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72` |

The 5.1 manifest uses `filesRelativeTo: application`. It points at the unchanged `native/mwcli.exe`. That option is allowed only for a
shipped manifest and is refused on install.

The tests also pin each shipped program in `tests/fixtures/m65/pinned-engines-0370m65.cjs`. A shipped engine is accepted by the
isolation and release tests only when it is pinned there, never just because the trust store names it.

How the 5.36 manifest was made (ENGINES 3): on Linux with `--build 7f8469d8a33cab7f --api-version 1.0.0 --result-compatible-with
2e68f567199245a4`. The Windows program does not run on the Linux machine. These values are the ones the 5.36 documents state. They are
also what `mwcli.exe --build-id` / `--capabilities` printed under Wine, which counts as functional evidence only, not as a Windows
result.

## 6. Refusal of incompatible engines (ENGINES 4)

Each engine is checked in this order. The first failure rejects it, and a rejected engine is listed with its code and reason and never
used.

| # | Check | Code on failure |
|---|---|---|
| 1 | The manifest is valid; engineId equals the folder name; the manifest SHA-256 is in a trust store; the entry agrees on engineId, build, platform, apiVersion and program SHA-256 | `engine-untrusted` |
| 2 | The engineId was not already found in another folder | `engine-duplicate` |
| 3 | Every listed file has its size and SHA-256. The program is never started when a file differs. | `engine-file-mismatch` |
| 4 | The platform is this computer's platform. This is checked before any start: a Windows program is never started on Linux. | `engine-platform-mismatch` |
| 5 | `--build-id` prints exactly one line `EightMaxBuild=<manifest build>` | `engine-build-mismatch`; `engine-not-runnable` on a crash, timeout or start failure |
| 6 | Capabilities: the legacy profile when apiVersion is null; otherwise exactly one JSON line with API major 1, equal to the manifest, and build, platform, version and `resultCompatibleWith` equal to the manifest | `engine-api-incompatible`; `engine-not-runnable` |

Further rules:
- An action that cannot be done is refused with a manager code (`engine-unknown`, `engine-none-usable`, `engine-feature-missing`,
  `engine-not-selectable`, `engine-data-dir-refused`, `engine-already-installed`, `engine-install-failed`, `engine-trust-file-invalid`
  and others).
- The analyzer checks the engine again before every start (time of check against time of use). A changed program, manifest, listed
  file or trust store makes it verify again, and nothing starts unless that passes.
- An engine without a verified identity (an unpinned development override, Linux only) is refused with `identity-not-verified` before
  anything is trained.
- Processes are started only through `analysis/mwcli-bridge.cjs`: no shell, with a timeout, and the whole process tree is killed on a
  timeout.

Version rules (API section 6):
- A caller accepts any `1.x.y`.
- MINOR versions only add things.
- MAJOR is anything that changes an existing byte, field or exit code.
- `resultCompatibleWith` may list only builds that the compatibility suite proved byte-identical.

## 7. Install, replacement and rollback (ENGINES 8)

`ENGINES.cmd install FOLDER TRUSTFILE` (or `--to user` / `package`, `--replace`) works in these steps:
1. **Before copying:** the trust file must be explicit, absolute, valid and outside the engine folder. Its entry must match the
   manifest. Every source file must match. The platform must be this computer's. `--build-id` and the capabilities must pass.
2. **Copy:** only the listed files and the manifest are copied, into a temporary `.install-<id>-XXXX` folder. The copy is verified
   again. On replace, the old folder is moved aside. The copy is then renamed into place, and the trust entry is written atomically to
   the user trust store.
3. **Verify:** the installed engine is verified through the manager. Only then is the old folder deleted.
4. **Failure:** any failure after step 1 restores everything (the new folder is removed, the old folder and the user trust store are
   restored) and answers `engine-install-failed` with `rolledBack[]`.

If `solvers/` is read-only (for example under Program Files), `auto` installs per user. The shipped engines are never removed.

The 5.36 release ZIP is final. It contains neither a manifest nor a trust addition, and it is not changed. To test the install path
with the real release program, the Workbench brings two files of its own:
- `engine-install/eightmax-5.36-release/ENGINE-MANIFEST.json`: engineId `eightmax-5.36-release`, one file `mwcli.exe` `3f50fa09...17bd`;
- `engine-install/TRUSTED-ENGINES-ADDITION-eightmax-5.36-release.json`: status supported.

Choice E / I of `RUN-0370-MILESTONE6.5-TESTS.cmd` installs from the extracted release, then runs verify, select and rollback.

**Rollback:**
- `ENGINES.cmd rollback` returns to the engine that was in effect before the last selection.
- `ENGINES.cmd select eightmax-5.1-rollback` uses the unchanged 5.1 program.
- 5.35 stays selectable for regression comparisons.

## 8. Test status

| Check | Where | Result |
|---|---|---|
| `tests/engine-manager-0370m65.test.cjs`, covering: every rejection code (fake engines); trust store and file tampering; selection, previous and rollback; atomic install with rollback on failure; the dev override; capability mismatches; `--ranges` against the `--node` fallback bit for bit (real 5.36 Linux build); a timeout kill that leaves no process | Linux (dev and CI) | Passes, except that in the linux job of run 49566816623 it failed under parallel load and then passed alone three times (load-sensitive; see below). The 5.36 tests need `EIGHTMAX_M65_MWCLI` set; without it they are SKIPPED. Counts: see the full-suite figures below. |
| The shipped engines on Linux | Linux | Each engine's files are checked, then `engine-platform-mismatch`; none is started (by design) |
| The shipped engines on Windows (all three verify; the default is 5.36) | Windows | Asserted by the test on Windows. Final validation run 49566816623 (RC2): full (m65) PASS (unit suite 1819 passed, 0 failed, 131 skipped); pin536 PASS (`EightMaxBuild=7f8469d8a33cab7f`, program SHA-256 matches). The run does not break out whether this test ran or was among the skipped. |
| Install of the real 5.36 release program | Linux | Manifest, trust entry and file check accepted; then `engine-platform-mismatch` (`tests/runner-0370m65.test.cjs`) |
| Install of the real 5.36 release program | Windows PC (choice E / I) | **NOT RUN** (PC test; in run 49566816623 choice E of launcher I is NOT RUN, no `--engine-folder` given) |
| Windows fake engine hang (tree kill) | Windows | The test runs on Windows only. It is part of full (m65) in run 49566816623, which passed (1819 passed, 0 failed, 131 skipped); the run does not break out whether this test ran or was skipped. |
| Full Workbench Node suite (earlier development tree, before RC2) | Linux, this container | 1949 tests: 1830 pass, 0 fail, 119 skipped |
| Full Workbench Node suite, RC2 | Linux, locally | 1950 tests: 1786 passed, 0 failed, 164 skipped (engine variables unset) |
| Final validation run 49566816623 (RC2), linux job | Linux runner | **FAIL** as a job, for two reasons: the workflow counting defect (6 of 3 `RESULT` lines), and the CANCELLED solver-analysis-ui-0370m65 alone runs below, which the cancelled-as-pass defect had masked. 6.5 suite: 1950 tests, 1896 pass, 1 fail, 1 cancelled, 52 skipped. 6.4 suite: 1718 tests, 1666 pass, 1 fail, 51 skipped. Of the files that failed under parallel load, engine-manager-0370m65 and host-slots-0370m62 passed alone three times (load-sensitive); solver-analysis-ui-0370m65 was CANCELLED alone three times (5 pass, 1 cancelled: the real-engine 4K test hit the 600 s per-file timeout), not a pass. |
| Final validation run 49566816623 (RC2), endurance | Windows / Linux runners | Windows 1 h PASS (2151 jobs, 0 unexpected, orphans 0); Linux 1 h PASS (3979 jobs, 0 unexpected, orphans 0); Windows 4 h PASS (240 min, 10667 jobs, 0 unexpected, orphans 0, working set +6.2 MB of 87.7 allowed) |
| First Linux-only rerun of RC2, run 49595270742 (workflow fix `c56aebe6`) | Linux runner | **CANCELLED** at the 150-minute job limit, not a test failure: 6.5 suite 1949 tests, 1895 pass, 0 fail, 2 cancelled (600 s timeouts under load), 52 skipped; 6.4 suite 1718 tests, 1665 pass, 2 fail, 51 skipped; the raw runner log shows the 3 expected top-level RESULT: PASS lines (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes) and the engines mode's RESULT: FAIL for 2 NOT RUN items, as in run 49566816623; the workflow's own count did not run before the cancellation; re-run alone, capture-029, host-slots-0370m62 and linked-analysis-0370m65 passed three times each; solver-analysis-ui-0370m65 was CANCELLED twice (600 s per-file timeout), not a pass |
| Second Linux-only rerun of RC2, run 49627199083 (job limit 270 min, `3a9e128b`) | Linux runner | **INVALID**, not a pass: GitHub reports success, but the workflow judged a cancelled test as passed (workflow defect, fixed in dcf29f65). 6.5 suite 1950 tests, 1897 pass, 0 fail, 1 cancelled (solver-analysis-ui-0370m65), 52 skipped (0 for want of a real engine); 6.4 suite 1718 tests, 1666 pass, 1 fail (host-slots-0370m62 Mono eight-slots test), 51 skipped; host-slots-0370m62 passed alone three times in both trees; solver-analysis-ui-0370m65 alone was CANCELLED three times (5 pass, 1 cancelled each), wrongly logged as pass; the workflow's count read 3 of 3 top-level RESULT: PASS |
| Third Linux-only rerun of RC2, run 49655342971 (workflow fix `dcf29f65`) | Linux runner | **PASS** by the workflow's rule, with a WARNING (GitHub success; linux step exit 0). 6.5 suite 1950 tests, 1897 pass, 1 fail, 0 cancelled, 52 skipped (0 for want of the Linux engines set in CI, by the workflow's rule; 29 skip for want of the native engine EIGHTMAX_TEST_CLI, 6 for FFmpeg, 1 Windows only, the rest without a reason; skips are not passes); the real-engine 4K browser test of solver-analysis-ui-0370m65 (3840 x 2160 at 125 %) passed in the suite (ok 1515), the first CI pass of that test; the one failure is engine-manager-0370m65 'M6.5 timeout: a hanging engine and its child are killed by the bridge runner' (a killed process was still present at the check; the same failure as in run 49566816623), and that file passed alone three times (17 pass, 1 skipped (Windows only), 0 fail, 0 cancelled each); 6.4 suite 1718 tests, 1665 pass, 2 fail (capture-029 JSON parse error; http-029 'Address already in use'), 51 skipped; capture-029 and http-029 passed alone three times in both trees; the workflow's count read 3 of 3 top-level RESULT: PASS (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes); the engines mode printed RESULT: FAIL for 2 NOT RUN items, as in the earlier runs (outside the workflow's count). WARNING: the timeout test failed in 2 of the 4 CI suite runs under parallel load and in 0 of 360 local runs at 24-way parallelism; the test took 1,211 ms, so the bridge's 3,000 ms kill grace was never used, which means both processes had already closed their output pipes (a child left running would hold them open); the test's alive() already treats a zombie as gone, so the likely race is a process checked just before it became a zombie, or reaped between kill(pid, 0) and the /proc read (an ENOENT there counts as alive); the cause is not proven; a test fix (wait up to 2 s for the killed processes to go; a process that survives SIGKILL still fails) is written as EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch (the patched file passed locally, 15 pass, 3 skipped, 0 fail) and not applied, because it would change the RC2 ZIP |
| Real-engine 4K browser test of solver-analysis-ui-0370m65, alone, no 600 s cap | Linux, development container | local evidence, not CI: pass 1, fail 0, cancelled 0, 631 s |
| Dev CI round 3 | Linux | 254 tests: 249 pass, 0 fail, 5 skipped |
| 5.36 branch Windows CI, run 49526134330 | Windows runner | `test_windows.ps1` 126 passed, 0 failed, 0 skipped |
| 5.36 branch Windows CI, round 4, run 49527344216 (self-test fix) | Windows runner | build-windows, build-linux (byte-identical), compat PASS; self-tests 47/48/49/57/571 exit 0; `test_windows.ps1` 126 passed, 0 failed, 0 skipped; regression **FAIL**: 898 passed, 24 failed, 112 skipped |
| 5.36 branch Windows CI, round 5, run 49549142817 (CI environment only) | Windows runner | build, self-tests, `test_windows.ps1` (126/0/0) and compat PASS; regression **FAIL**: 904 passed, 18 failed, 112 skipped |

Skipped, cancelled, INVALID, NOT RUN and PENDING items are not passes.

Classification of the 18 regression failures of round 5 (`release-5.36/WINDOWS-CI-REGRESSION-5.36.md` on branch `eightmax-5.36`):
- 16 are test-portability or test-assumption defects (CRLF, a program copied without `.exe`, the MinGW `--gc-sections` probe link,
  avx2 auto-selection by the dual-core build, the v55 desktop test missing `Documents` in the Windows save path); most are
  pre-existing in 5.35.
- 1 is known and pre-existing: the c1d520 native/js exploitability check (8.674e-3 > bound 6.4495e-3, the same value as on Linux; 29
  of 30 checks passed).
- 1 is an open warning: the v52 native host study (`assert(!this.paused)` fires inside Node's HTTP client; the cause is not
  established).
- 0 are attributed to the 5.36 program.

The tests were not corrected, because the tests are in the build fingerprint and the build id would change. A patch is prepared for
the next solver release. The regression job stays FAIL and is not counted as a pass.

Defects found and fixed by CI (RC1 run 49540279653 and after):
- **Endurance orphan identity:** the Windows "no orphan process" rule reported 492 findings, all Windows system processes whose parent
  process ID had been reused from an ended engine process. The check used the ID only. It now uses ID + creation time, and a new test
  covers both the reused-ID case and a real orphan (RC2).
- **Cross-drive runner test:** the R-1/R-2 runner test put its fake tool in the temp folder on another drive than the app, where no
  relative path exists (1 of 1818 failed in full (m65)). It now creates the tool inside the app folder in that case (RC2).
- **Workflow counting:** the linux job counted nested `RESULT: PASS` lines (6 of 3). Fixed in `c56aebe6` (top-level lines only).
- **Cancelled counted as pass:** the linux job judged an alone rerun of a failed file, and the 6.5 suite, by `# fail 0` only;
  Node reports a test killed by --test-timeout as cancelled, so a cancelled test (solver-analysis-ui-0370m65) counted as a pass
  (found after run 49627199083). Fixed in `dcf29f65`: an alone pass needs exit 0, `# fail 0` and `# cancelled 0`; the suite needs `# fail 0` and `# cancelled 0`; per-file --test-timeout 1,800 s (was 600 s), the largest per-test limit any test declares.
- **UI gate:** the gate counted a skipped test by its name. Fixed in `28578ba8`.
- **PowerShell array:** a PowerShell function returned an array. Together with the UI gate defect it failed the ui and clean jobs of
  RC1 (the tests themselves had 0 failures). Fixed in `28578ba8`.

## 9. Open items and limitations

- **The shipped launcher does not use the engine manager yet.** ENGINES (introduction) states this, and the dev tree at `b8d88a5`
  confirms it:
  - `RUN-SOLVER-ANALYSIS.cmd serve` and the 6.4 verbs without `--engine-manager` run the pinned EightMax 5.35 program, exactly as in
    Milestone 6.4. The header of that launcher still says "analysed with the bundled EightMax 5.35".
  - 5.36, the manager's default, is used by the 6.5 entry points (`createAnalyzer65`, `createService65`), by `ENGINES.cmd`, by the
    6.5 test runner, and by `tools\solver-analysis-0370m64.cjs <verb> --engine-manager`.
  - ENGINES calls switching the shipped launcher and the panel "open work for packages U and R". The sources I read do not show that
    this was done.
- The heads-up DCFR measurements of Milestone 6.5 (coverage, the 62-decision study) were made with 5.36 build `4ad76a7d1c929d0c`, not
  the release build. Packages S3 and S4 show that the release build gives the same bytes on every output they compared (API 3.4).
- The `--hardware` rule is provisional until the 24-thread PC sweep. That sweep is a PC test: **NOT RUN**.
