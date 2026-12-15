# EightMax Test Workbench 0.37.0 Milestone 6.5: endurance report (deliverable 11)

**Summary.** Milestone 6.5 adds an endurance harness, `tools/endurance-0370m65.cjs`. It runs the offline analysis service for 1, 4 or
8 hours with a mixed workload (calculations, cache hits, cancels, memory pressure, engine re-verification, a broken engine,
interrupted / corrupted / cancelled checkpointed trainings). It samples the service and every engine process and judges the run
against 11 rules. The Milestone 6.3 memory rule is reused unchanged.

Results so far:
- Three 10-minute Linux runs passed every rule.
- The development round 2 1-hour runs passed 11 of 11 rules on Windows and on Linux (CI).
- On the release candidate RC1 (final validation run 49540279653, later cancelled), the 1-hour Windows run failed only the
  "no orphan process" rule, with 492 findings that were all a harness defect (section 3.3). The 1-hour Linux run passed.
- On the release ZIP RC2 (final validation run 49566816623), the 1-hour runs passed on Windows (2151 jobs) and on Linux (3979 jobs).
- The 4-hour Windows run in the final validation run 49566816623 passed: 240 min, 10667 jobs, 0 unexpected, 11 of 11 rules.
- The 8-hour run is a PC test and is **NOT RUN**.

No leak was confirmed. The idle RSS floor of the 10-minute runs rose in steps (about 0.2 to 1.2 MB/min over minutes 1 to 9). An 8-hour
run is the check that decides whether that matters.

**Status:** 10 min (Linux): PASS (3 of 3). 1 h (Windows and Linux, CI round 2): PASS (11/11 rules each). 1 h on RC1 (run
49540279653): Windows FAIL (orphan rule only, harness defect, fixed in RC2), Linux PASS. 1 h on RC2 (run 49566816623): Windows
PASS, Linux PASS. 4 h (Windows, run 49566816623): **PASS** (11/11 rules). 8 h (PC, choice D): **NOT RUN**. Temp files, handles / fds and
threads: 0 findings in every run that has been judged. Orphan processes: 0 findings in every judged run except the RC1 Windows
1-hour run, whose 492 findings were reused process IDs (section 3.3). CANCELLED, INVALID, PENDING and NOT RUN are not passes.

Sources:
- the Workbench document `docs/ENDURANCE-0.37.0-M6.5.md` (named "ENDURANCE" below, with its section);
- the evidence `evidence/0.37.0-m65/endurance/` (`run10m-a`, `run10m-b`, `run10m-c`, each with `judgement.json`, `summary.md`,
  `samples.jsonl`, `jobs.jsonl`);
- the CI request `ci-endurance-request-0370m65.json` on the PTO branch;
- the CI results of development endurance round 2 and of the final validation runs 49540279653 (RC1, cancelled) and 49566816623
  (RC2), as recorded by the release team from the job logs. The 1-hour round 2 evidence is not in the development tree at commit
  `b8d88a5`.

Every result keeps `gtoClaim: false` and `accuracyVerified: false`. No accuracy figure is stated.

## 1. Plan: 1, 4 and 8 hours

| run | where | engine | how | state |
|---|---|---|---|---|
| tests (pure judgement, parsers, `/proc`, a real 2-minute run, a SIGKILL run, a Ctrl+C run) | Linux container | pinned 5.35 Linux `mwcli` | `node --test tests/endurance-0370m65.test.cjs` | **PASS** 15 of 15 (ENDURANCE 5.1) |
| 10 min x 3 | Linux container (4 CPUs, shared) | 5.36 Linux development builds | `--duration 10m`, threads 1, 1024 MiB | **PASS** 3 of 3 (ENDURANCE 5.2) |
| 1 h, Windows | GitHub Actions `windows-latest`, development endurance round 2 | the engine manager's default of the tree | the extracted tree, bundled Node | **PASS** (11/11 rules) |
| 1 h, Linux | GitHub Actions, development endurance round 2 | 5.36 development build `4ad76a7d1c929d0c` (override) | | **PASS** (11/11 rules) |
| 1 h, Windows | GitHub Actions, final validation run 49540279653 on RC1 (later cancelled) | bundled 5.36 `7f8469d8a33cab7f` | the extracted release ZIP | **FAIL** (orphan rule only, harness defect; superseded) |
| 1 h, Linux | GitHub Actions, final validation run 49540279653 on RC1 | not recorded in this report | the extracted release ZIP | **PASS** |
| 1 h, Windows | GitHub Actions, final validation run 49566816623 on RC2 | bundled 5.36 `7f8469d8a33cab7f` | the extracted release ZIP | **PASS** |
| 1 h, Linux | GitHub Actions, final validation run 49566816623 on RC2 | 5.36 Linux build (dev-override) | the extracted release ZIP | **PASS** |
| 4 h, Windows | GitHub Actions, final validation run 49566816623 on the release ZIP RC2 | bundled 5.36 `7f8469d8a33cab7f` | 3-minute smoke run first (must end NOT JUDGED, exit 5), then the long run | **PASS** |
| 8 h | the user's PC: `RUN-0370-MILESTONE6.5-TESTS.cmd D <results folder>` (runner mode `endurance8`, limit 9 h) | bundled 5.36 (default engine) | exit 0 PASS, 1 FAIL, 3 BLOCKED = FAIL, 5 NOT JUDGED = NOT RUN | **NOT RUN** |

The round 2 request (`ci-endurance-request-0370m65.json`) describes round 2 as "the Windows fsync fix and the endurance judgement
fixes". It names the Windows engine as the engine manager's default "(EightMax 5.35 until 5.36 is bundled)". Which engine the
Windows 1-hour run actually used depends on the tree that round tested. It is not recorded in the development tree, so this report
does not state it.

## 2. What the harness checks (`judgement.json` `rules`, 11 entries; ENDURANCE 3)

The numbering below follows the 11 entries of the `rules` list in `judgement.json` (for example `run10m-c`). ENDURANCE 3 numbers the same
rules 1 to 10: its rule 9 (time drift, total and Workbench side) is rules 10 and 11 here, and its rule 10 (no skipped job) is rule 9 here.

Every job runs on its own, one at a time. The service is sampled every 10 s (15 s on CI) and again after every job, when idle.

| # | rule | limit |
|---|---|---|
| 1 | service working set / RSS growth (Milestone 6.3 `growthOf`, unchanged) | last third - first third <= 25 % of the first third + 64 MB, and slope over the second half < 2 MB/min |
| 2 | the same rule on private bytes | as 1 |
| 3 | open fds (Linux) / handles (Windows), idle | growth <= max(8, 10 %) fds; <= max(64, 10 %) handles |
| 4 | threads, idle | growth <= max(4, 10 %) |
| 5 | no orphan process (after every job, after a 5 s settle, and at the end) | 0 findings |
| 6 | no temp file left (bridge job dirs, store `tmp/`, `trash/`, `leases/`, `runs/`) | 0 findings |
| 7 | state cache <= 4 entries / 512 MiB; store <= 4 entries / 256 MiB | 0 findings |
| 8 | every job has its expected outcome; the service answers `ping` after every job | 0 unexpected |
| 9 | no skipped job (a skipped job is never a pass) | 0 skipped |
| 10, 11 | per-job time drift of the reference calculation: total, and Workbench side | last-third median <= 1.5 x first-third median + 250 ms |

The trend rules (1 to 4, 10, 11) are judged only for runs of at least 10 minutes. A shorter run, a skipped job or too few probes ends
as NOT JUDGED (exit 5). That is never a pass. A killed (interrupted) run fails rules 5 and 6.

## 3. Results

### 3.1 Three 10-minute runs (Linux)

Source: ENDURANCE 5.2 and the three `judgement.json` files.

| | `run10m-a` | `run10m-b` | `run10m-c` (fixed tool) |
|---|---|---|---|
| verdict / exit | **PASS** / 0 | **PASS** / 0 | **PASS** / 0 |
| engine | 5.36 build `ef359583d4288fdc` | 5.36 build `ef359583d4288fdc` | 5.36 build `5a3e3ca9760c913f` |
| jobs (cycles), unexpected, skipped | 485 (38), 0, - | 450 (35), 0, - | 547 (43), 0, 0 |
| service RSS first -> last third, growth (allowed), slope | 125.8 -> 120.3 MB, -5.5 (95.4), -0.826 MB/min | 124.3 -> 136.2 MB, 11.9 (95.1), 1.657 MB/min | 124.1 -> 130.4 MB, 6.3 (95), 0.171 MB/min |
| private bytes growth (allowed), slope | -5.8 MB (83.9), -0.906 MB/min | 9.9 MB (83.5), 1.475 MB/min | 6.8 MB (84.3), 0.289 MB/min |
| idle fds first -> last third (max) / threads | 22 -> 22 (22) / 11 -> 11 | 22 -> 22 (27) / 11 -> 11 | 22.1 -> 22 (28) / 11 -> 11 |
| orphan / temp / limit findings | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| reference job median, first -> last third (limit) | 1831 -> 1621.3 ms (2996.5) | 2083.5 -> 2050 ms (3375.2) | 1828.6 -> 1827.1 ms (2992.9) |
| largest engine process sampled | 166.2 MB | 106.7 MB | 109.1 MB |
| temp root removed at the end | yes | yes | yes |

`run10m-a` and `run10m-b` were judged by the first tool version (`fc462c1`). Judged again with the fixed tool, they give the same
verdict (ENDURANCE 5).

### 3.2 1-hour runs (CI, development endurance round 2)

| platform | verdict | rules |
|---|---|---|
| Windows (`windows-latest`) | **PASS** | 11 of 11 judged rules passed |
| Linux | **PASS** | 11 of 11 judged rules passed |

The 11 rules are those of section 2, numbered as in the `judgement.json` `rules` list (ENDURANCE 3 counts the two drift rules as one rule, 9). The round 2 evidence
files are not in the development tree. Their figures (growth, slope, handle counts) are therefore not repeated here.

### 3.3 1-hour runs on the release candidates (CI, final validation)

**RC1** (SHA-256 `32db7fd7...426d`, commit `ed7c5a7a`; superseded by RC2), final validation run 49540279653, later cancelled
after its defects were found:

- Linux 1 h: **PASS**.
- Windows 1 h: **FAIL** on the "no orphan process" rule only, with 492 findings. Every finding was a Windows system process
  (`DefenderAiPlatformHost.exe` x48 and `crashhelper.exe` x2 among the first 50 kept findings) whose parent process ID Windows had
  reused from an ended engine process. The identity check used the process ID only. This is a harness defect, not an orphan
  engine process. Every other rule passed (memory, handles, threads, temp files, caches); 636 jobs, 0 unexpected.

RC2 fixes the check: a process identity is ID + creation time, a reused ID is dropped, and a new test covers both the reused-ID
case and a real orphan.

**RC2** (the release ZIP `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip`, SHA-256
`441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65`, 102,291,740 bytes, commit `6f03ce7a`), final validation run
49566816623:

| | Windows 1 h | Linux 1 h |
|---|---|---|
| verdict | **PASS** | **PASS** |
| duration, engine | 60 min, bundled trusted 5.36 build `7f8469d8a33cab7f` | 60 min, 5.36 Linux build (dev-override) |
| jobs, unexpected, skipped | 2151, 0, 0 | 3979, 0, - |
| memory growth (allowed) | working set +3.2 MB (85.1); private bytes +11.4 MB (92) | RSS +10.5 MB (99.2) |
| handles / fds (allowed) | handles -0.3 (64) | fds 0 change |
| threads (allowed) | -0.5 (4) | 0 change |
| orphans / temp files | 0 / 0 | 0 / 0 |
| reference calculation drift (limit) | 1880.8 -> 2060.9 ms (3071.2) | 1416.7 -> 1417 ms |

### 3.4 4-hour run (Windows)

Part of the final validation run 49566816623 on the release ZIP RC2 (SHA-256 `441582d5...4a65`), job `endurance (windows-4h)`:
**PASS**. The 3-minute smoke run ended NOT JUDGED as required (141 jobs, 0 unexpected); the long run then took 240 min of samples
with the trusted 5.36 build `7f8469d8a33cab7f`.

| rule | result | detail |
|---|---|---|
| memory: service working set | PASS | 6.2 MB growth (allowed 87.7), slope 0.02 MB/min |
| memory: service private bytes | PASS | 8.4 MB growth (allowed 96), slope 0.018 MB/min |
| handles bounded | PASS | -0.1 (allowed 64; first third 247.1, last third 247) |
| threads bounded | PASS | -0.2 (allowed 4; first third 13.2, last third 13) |
| no orphan process | PASS | 0 findings |
| no temp file left | PASS | 0 findings |
| caches and store within limits | PASS | 0 findings |
| every job with its expected outcome; service answers | PASS | 10667 jobs, 0 unexpected, 0 without an answer |
| no skipped job | PASS | 0 skipped |
| per-job drift (calc-ref total) | PASS | 1441.3 -> 1644.3 ms (limit 2412) |
| per-job drift (calc-ref Workbench side) | PASS | 10.6 -> 11.2 ms (limit 265.9) |

Jobs by kind (each about 820): calc-ref, calc-cached, calc-hand (2462), calc-budget, calc-cancel, engine-restart, train-interrupt,
calc-memory, train-corrupt, engine-broken, train-cancel; every one ended with its expected outcome. The workload is preflop only
(section 6). This is the first multi-hour result; it does not replace the 8-hour PC run. The run 49540279653 on RC1 was cancelled, so it gives no 4-hour result.

### 3.5 8-hour run (PC)

**NOT RUN.** PC choice D takes about 8 h 30 min (`EightMax-0.37.0-Milestone-6.5-PC-Test-Instructions.md`).

## 4. Leaks, handles, temp files, orphan processes

| item | finding | source |
|---|---|---|
| memory leak | **none confirmed.** Largest growth 11.9 MB of 95.1 allowed; largest slope 1.657 of 2 MB/min (`run10m-b`) | ENDURANCE 5.3 |
| idle floor | rose in steps, then held (`run10m-b`: 123.9 -> 131.6 MB, then level; `run10m-c`: 118.9 -> 130.5 MB in steps). Over minutes 1 to 9 about 0.2 to 1.2 MB/min. At 1.2 MB/min an 8-hour run would rise about 190 MB between its thirds, above the ~95 MB allowed. The 4-hour Windows run did not show it: working set slope 0.02 MB/min, 6.2 MB of 87.7 allowed over 240 min (run 49566816623). The 8-hour PC run (NOT RUN) remains. Likely cause (not proven): the V8 heap growing in steps | ENDURANCE 5.3 |
| code review of long-lived collections | bounded: at most 20 kept jobs with at most 200 progress entries each; runner `live` map cleared on every outcome; store leases deleted at zero; identity cache keyed by engine id; no module-level collection in the bridge | ENDURANCE 5.3 |
| fds / handles | Linux fds constant (22 idle). The maximum of 27 / 28 is a probe just after a `calc-memory` job, back to 22 at the next probe. Windows handles: judged in the round 2 1-hour run (PASS; figures not in the tree) in the RC2 1-hour run (-0.3, allowed 64, PASS) and in the RC2 4-hour run (-0.1, allowed 64, PASS). RC2 Linux 1-hour run: fds 0 change | ENDURANCE 5.2; run 49566816623 |
| threads | constant at 11 idle (Linux). RC2 1-hour runs: Windows -0.5 (allowed 4), Linux 0 change; RC2 4-hour Windows run: -0.2 (allowed 4) | ENDURANCE 5.2; run 49566816623 |
| temp files | 0 findings in every judged run; temp root removed at the end. A killed harness: the service watchdog removes the temp folder within 40 s (test). The next run removes any folder left behind (`stale-temp-removed` seen in `run10m-c`) | ENDURANCE 5.1, 5.2 |
| orphan processes | 0 findings in every judged run except the RC1 Windows 1-hour run: its 492 findings were Windows system processes whose parent process ID had been reused from an ended engine process (harness defect, fixed in RC2; the RC2 Windows and Linux 1-hour runs and the RC2 4-hour Windows run: 0). A SIGKILL of the harness leaves no marked process within 40 s (test) | ENDURANCE 5.1; runs 49540279653, 49566816623 |
| Ctrl+C | Linux: the service runs in its own process group and ignores SIGINT; a stop request finishes the job, then judges. Windows Ctrl+C isolation: **NOT RUN** | ENDURANCE 2, 5.4 |

## 5. Defects found and fixed by the endurance work and the final validation CI

| defect | fix | source |
|---|---|---|
| a terminal Ctrl+C reached the service | service in its own process group with a SIGINT handler; a real test fails without it | ENDURANCE 5.1 |
| a killed harness left the temp folder | service watchdog removes it; a real test fails without it | ENDURANCE 5.1 |
| a harness race at the end (`service-process-ended` instead of the stop answer) | fixed; `run10m-c` shows `stopped` | ENDURANCE 5.2 |
| endurance pin leak (CI round 1-2, Linux) | fixed | commit `f54491d` |
| Windows: fsync needed a writable handle (training runner, store); job records lost the judgement; PowerShell 5.1 criteria key | fixed | commit `81cb28a` |
| exit 5 (NOT JUDGED) reason taken from `judgement.json` | fixed (merge review R-1) | commit `b8d88a5` |
| Windows orphan check identified a process by its ID only; Windows reused the IDs of ended engine processes, giving 492 false findings in the RC1 1-hour run | process identity = ID + creation time; a reused ID is dropped; a new test covers the reused-ID case and a real orphan | RC2, commit `6f03ce7a`; run 49540279653 |
| the R-1/R-2 runner test put its fake tool in the temp folder on C: while the app was on D: (no relative path between drives); 1 failure in full (m65) on RC1 (1817 passed) | the test creates its fake tool inside the app folder when temp is on another drive | RC2, commit `6f03ce7a`; run 49540279653 |
| the UI gate counted a skipped test by its name (ui and clean jobs failed on RC1; the tests had 0 failures) | fixed | commit `28578ba8` |
| a PowerShell function in the workflow returned an array (ui and clean jobs on RC1) | fixed | commit `28578ba8` |
| the linux job counted `RESULT: PASS` lines with `grep -c`, so it also counted the indented nested 6.4 / 6.3 runner lines (6 of 3) and failed | counts top-level `^RESULT: PASS` lines only; a rerun of a failed file that the 6.4 ZIP does not contain is recorded as "absent" | commit `c56aebe6` |
| the linux job judged an alone rerun of a failed file, and the 6.5 suite, by `# fail 0` only; Node reports a test killed by --test-timeout as cancelled, so a cancelled test (solver-analysis-ui-0370m65) counted as a pass | an alone pass needs exit 0, `# fail 0` and `# cancelled 0`; the suite needs `# fail 0` and `# cancelled 0`; per-file --test-timeout 1,800 s (was 600 s), the largest per-test limit any test declares | commit `dcf29f65` |

The last four are workflow defects (CI only); the two RC2 fixes (orphan check, runner test) changed tools and tests only, with no analysis or solver change. The
linux job of run 49566816623 still failed on the counting defect, because the fix came after that run; the first Linux-only rerun
of RC2 (run 49595270742) was cancelled by the 150-minute job limit (not a test failure; the workflow's own RESULT count did not run before the cancellation); the second
(run 49627199083, limit 270 minutes) is **INVALID** (GitHub success, but a cancelled test was judged as passed; 6.5 suite 1950 tests,
1897 pass, 0 fail, 1 cancelled, 52 skipped; 6.4 suite 1718 tests, 1666 pass, 1 fail, 51 skipped); the third (run 49655342971, fix
`dcf29f65`) is **PASS** by the workflow's rule with a WARNING (6.5 suite 1950 tests, 1897 pass, 1 fail, 0 cancelled, 52 skipped;
the failed file, engine-manager-0370m65, passed alone three times; the real-engine 4K browser test passed in the suite).

## 6. Limits of this round

- The workload covers **preflop** decisions only. The postflop-rooted, linked and heads-up DCFR routes are not reached through the
  service yet (ENDURANCE 2.1).
- On Linux the select / rollback part of `engine-restart` is never tried (development override). On Windows it runs, but only in the CI
  runs whose evidence is outside the tree.
- The Windows sampler (PowerShell `Get-CimInstance`, console hosts, nvidia-smi) was first exercised on Windows in the CI runs.
- **Remaining:** the 8-hour PC run (NOT RUN).
