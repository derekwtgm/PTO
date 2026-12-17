# EightMax Test Workbench 0.37.0 Milestone 6.6: endurance report

**Summary.** Milestone 6.6 extends the 6.5 endurance harness `tools/endurance-0370m65.cjs` with the suite `m66`: the 6.5 cycle plus
nine new job kinds that use the postflop-rooted, linked, 3-way, heads-up DCFR, cache, engine-switch, checkpoint, cancel and
memory-pressure routes of the analysis service (22 jobs per cycle, 20 distinct kinds). It adds 1 h, 4 h and 8 h profiles, a per-kind
verdict table, a CI workflow (`m66-endurance.yml`, CI side `tools/endurance-ci-0370m66.cjs`) and a PC launcher for the 8-hour run
(`RUN-ENDURANCE-0370M66.cmd`). The judged rules and their limits are those of Milestone 6.5, unchanged; suite m66 adds one rule
(every job kind of the cycle ran).

Five CI rounds ran (e1 to e5). Round e5 (run 49964783859) ran on Workbench dev commit `1cd9a8e`, the tree of the **published**
6.6 build (release CI r7, run 49964783825, PASS 8):

- Linux 1 h: **PASS** (1389 jobs, 0 unexpected, 0 skipped);
- Windows 1 h: **PASS** (1064 jobs, 0 unexpected, 0 skipped);
- Windows 4 h: **PASS** (4959 jobs, 0 unexpected, 0 skipped);
- Windows 8 h: **BLOCKED** (GitHub-hosted jobs stop at 6 h; the 8 h profile is a PC test).

Every one of the 12 judged rules passed in each of the three runs. The idle strategy store never held more than 4 entries and
never held an unindexed folder. No rule, limit or expected job outcome was changed for any round.

**Status: endurance on hosted runners passes for the 1 h and 4 h profiles on the published tree; the 8 h profile is outstanding
(BLOCKED on CI, NOT RUN on the PC). Milestone 6.6 is therefore published but NOT fully accepted** (section 9). The earlier rounds
stay on record: e1 Linux 1 h and 4 h PASS, Windows NOT RUN; e2 Windows NOT RUN; e3 Windows 1 h FAIL, 4 h CANCELLED; e4 Windows
1 h FAIL and 4 h FAIL. NOT RUN, SKIPPED, PENDING, CANCELLED, BLOCKED, TIMED OUT and NOT JUDGED are never passes. A FAIL stays a
FAIL on record even when a later round passes.

Endurance measures stability, leaks and the expected behaviour of every route. It is not a test of strategy quality. Many jobs end
`insufficiently-trained`, which is the expected outcome of the short endurance budgets. Every analysis result keeps `gtoClaim: false`
and `accuracyVerified: false`. No accuracy figure is stated, and no result is claimed to be game-theory optimal.

**Sources** (PTO branch `workbench-0370-milestone-6.6` unless named otherwise):

- the Workbench document `docs/ENDURANCE-0.37.0-M6.6.md` (in the package and in
  `m370m66-overlay/EightMax-Test-Workbench/docs/`; named "ENDURANCE" below, with its section), which keeps the rules of
  `docs/ENDURANCE-0.37.0-M6.5.md` unchanged; `EightMax-0.37.0-Milestone-6.5-Endurance-Report.md` section 2 (the rules and limits);
- the round records `dev-records-0.37.0-M6.6/endurance-e1/` (`README.md`, `VERDICT.md`, `VERDICT.json`, `linux-1h-summary.md`,
  `linux-4h-summary.md`), `endurance-e2/` (`README.md`, `VERDICT.md`), `endurance-e3/` (`README.md` and the 1 h heartbeat copies),
  `endurance-e4/` (`README.md`, `VERDICT.md`, `1h-` and `4h-summary.md`, `-judgement.json`, `-EXIT.json`, `4h-unexpected-job.json`) and
  `endurance-e5/` (`README.md`, `VERDICT.md`, `VERDICT.json`, and for `linux-1h`, `windows-1h`, `windows-4h` the `-summary.md`,
  `-judgement.json` and `-EXIT.json`);
- the request `m66-endurance-request.json` (round e5) and the full raw results on the branches
  `m66-0370-results/<run id>-endurance-<os>-<profile>`.

## 1. Purpose and rules

The endurance test runs the offline analysis service for 1, 4 or 8 hours with a mixed workload, one job at a time, and samples the
service process and every engine process (every 15 s on CI and with the profiles, and again after every job, when the service is
idle). At the end the harness judges the run against fixed rules (ENDURANCE 3; 6.5 Endurance Report section 2). It is measurement
only: nothing in it changes how the Workbench runs. Gameplay, capture, input, the simulator and the desktop host are not used.

The `rules` list of each `judgement.json` of suite m66 has 12 entries:

| # | rule | limit |
|---|---|---|
| 1 | memory: service working set (Windows) / RSS (Linux), `growthOf` of `tools/resource-sampler-040.cjs` (Milestone 6.3, unchanged) | last third - first third <= 25 % of the first-third mean + 64 MB, and slope over the second half < 2 MB/min |
| 2 | the same rule on private bytes | as 1 |
| 3 | open fds (Linux) / handles (Windows) of the idle service bounded | growth <= max(8, 10 %) fds; <= max(64, 10 %) handles |
| 4 | threads of the idle service bounded | growth <= max(4, 10 %) |
| 5 | no orphan process (after every job, after a 5 s settle, and at the end) | 0 findings |
| 6 | no temp file left (bridge job folders, store `tmp/`, `trash/`, `leases/`, `runs/`, run-job folders, the `engine-switch` data dir) | 0 findings |
| 7 | caches and the store within their limits | state cache <= 4 entries / 512 MiB; store <= 4 entries / 256 MiB; 0 findings |
| 8 | every job with its expected outcome; the service answers `ping` after every job | 0 unexpected, 0 without an answer |
| 9 | no skipped job (a skipped job is never counted as passed) | 0 skipped |
| 10 | per-job time drift of `calc-ref`, total | last-third median <= 1.5 x first-third median + 250 ms |
| 11 | every job kind of the cycle ran (suite m66; new in 6.6) | all 20 kinds ran at least once |
| 12 | per-job time drift of `calc-ref`, Workbench side | as 10 |

The trend rules (1 to 4, 10, 12) are judged only for runs of at least 10 minutes. A shorter run, a skipped job, too few probes, or a
run limited with `--kinds` ends NOT JUDGED (exit 5), which is never a pass. Exit codes: 0 PASS, 1 FAIL, 2 usage, 3 BLOCKED, 5 NOT
JUDGED (ENDURANCE 1).

Every run also has a per-kind verdict table (ENDURANCE 3): per kind, the jobs, ok, unexpected and skipped counts, orphan and temp
findings after its jobs, the change of fds / handles and of RSS across one of its jobs, and the median job time in the first and
last third. A kind PASS covers outcomes, orphans and temp files only. The leak trends are judged by the run-level rules 1 to 4.

CI classes (ENDURANCE 4.1): profile exit 0 with judgement PASS is PASS; exit 1 or 2 FAIL; exit 3 BLOCKED; exit 5 NOT JUDGED (or
SKIPPED when a job was skipped); a smoke that did not pass makes the item FAIL with the profile run NOT RUN; stopped by its own limit
TIMED OUT; started but no result written CANCELLED; no files NOT RUN; 8 h BLOCKED. Only PASS is a pass.

## 2. The job cycle (suite m66)

One cycle has 22 jobs of 20 distinct kinds: the 6.5 cycle in its order (13 jobs of 11 kinds; `calc-hand` runs 3 times) plus the 9
kinds of Milestone 6.6 (ENDURANCE 2). The run kinds go through the 6.5 run endpoints of the service (`POST api/analysis/runs`, pause,
resume, cancel) with the run's threads (2) and memory argument (1024 MiB; `run-memory` uses 64 MiB). `engine-switch` uses a second engine manager in the service process, not the run endpoints. The decisions are recorded hands of the package.

| kind | from | what it does | expected outcome (as recorded in the e5 runs) |
|---|---|---|---|
| `calc-ref` | 6.5 | the reference preflop calculation; also the time-drift probe | `done:native-calculation` |
| `calc-cached` | 6.5 | the same calculation from the state cache | `done:native-calculation` |
| `calc-hand` (x3) | 6.5 | calculations for recorded hands | native calculation, or a legitimate refusal (`no-strategy-row`, `strategy-not-trained`) |
| `calc-budget` | 6.5 | a calculation with a budget | `done:native-calculation` |
| `calc-cancel` | 6.5 | a calculation cancelled while it runs | `cancelled:none:analysis-cancelled` |
| `engine-restart` | 6.5 | identity, engine list, status, select / rollback (not tried on Linux, development override) | all answer 200 |
| `train-interrupt` | 6.5 | a checkpointed training paused, completed and stored | `paused>completed>stored` |
| `calc-memory` | 6.5 | a calculation under a too-small memory argument | `done:none:solver-training-incomplete` |
| `train-corrupt` | 6.5 | a corrupted checkpoint and a corrupted store entry | refused and removed (`run-checkpoint-corrupt`, `cache-corrupt`) |
| `engine-broken` | 6.5 | a broken engine selected | `engine-not-runnable`, analysis refused |
| `train-cancel` | 6.5 | a training cancelled | `cancelled` |
| `run-postflop-mccfr` | 6.6 | a 4-way flop decision, quick mode | done, route `mw-mccfr-postflop`, preflop > flop, `insufficiently-trained` |
| `run-hu-dcfr` | 6.6 | heads-up from the turn, DCFR stage | done, route `hu-dcfr`, preflop > flop > turn, `insufficiently-trained` |
| `run-3way` | 6.6 | a 3-way flop decision | as `run-postflop-mccfr` |
| `run-linked` | 6.6 | a 4-way river decision, linked postflop mode | done, preflop > flop > turn > river, `insufficiently-trained` |
| `run-cache` | 6.6 | one uncached run, then two runs with the persistent store | the later runs take their trainings from the store (`store-hit`); the three digests are equal |
| `engine-switch` | 6.6 | select engine A, analysis; select B, analysis; rollback | each analysis is native with the build of the engine selected; rollback to A |
| `run-checkpoint` | 6.6 | a run paused during its first training, then resumed | `paused>resumed>done`, 2 sessions, digest equal to the uninterrupted run |
| `run-cancel` | 6.6 | a run cancelled 1.0 to 2.2 s after the engine started | `cancelled`; no run folder and no engine process left |
| `run-memory` | 6.6 | a 300,000-deal stage at a 64 MiB memory argument | refused `solver-training-incomplete` (or a completed result with a measured engine peak of at most 96 MiB) |

`engine-switch` engines: on Windows the trusted installed 5.35 (build `2e68f567199245a4`) and 5.36 (build `7f8469d8a33cab7f`), with
rollback to 5.35; on Linux two development-override engines, 5.37 (build `7f6da16c6019e6a4`) and 5.36 (build `7f8469d8a33cab7f`). The
default engine of every run (the one that runs the other kinds) is EightMax 5.37 build `7f6da16c6019e6a4`.

## 3. Where the runs run

| profile | where | state |
|---|---|---|
| 2- and 3-minute smokes of the new kinds | Linux development container | NOT JUDGED by design (too short for the trend rules); every kind verdict PASS (ENDURANCE 5) |
| 1 h, 4 h | CI (`m66-endurance.yml`): each item first runs a 3-minute smoke, which must end NOT JUDGED (exit 5) with no failing judged rule and no unexpected job; then the profile run, threads 2, memory argument 1024 MiB | rounds e1 to e5 (section 4) |
| 8 h on CI | - | **BLOCKED**: GitHub-hosted jobs stop at 6 h |
| 8 h on the PC | `RUN-ENDURANCE-0370M66.cmd 8h <results folder>` (ENDURANCE 4.2) | **NOT RUN** |

## 4. Round-by-round history

| round | run | Workbench tree | item | class | cause / disposition |
|---|---|---|---|---|---|
| e1 | 49815970913 | 2972d2a (Linux: 5.37 build `7f6da16c6019e6a4`, 5.36 as engine B) | Linux 1 h | **PASS** | 1397 jobs, 0 unexpected, 0 skipped; RSS growth 52.7 MB (allowed 104.6), slope 1.275 MB/min: within the rule, about half the allowance; consistent with warm-up, not proven |
| e1 | | | Linux 4 h | **PASS** | 240 min, 7269 jobs of 20 kinds, 0 unexpected, 0 skipped; RSS growth 12.4 MB (allowed 123.5), slope 0.005 MB/min; drift none (`calc-ref` 1419.6 -> 1418.3 ms) |
| e1 | | | Windows 1 h, 4 h | NOT RUN | workflow defect: Git Bash `tar` read the runner's `D:\` temp path as a remote host, so the tool never started; fixed for e2 |
| e1 | | | Windows 8 h | BLOCKED | hosted jobs stop at 6 h |
| e2 | 49878968193 | 075a79a (5.36 default) | Windows 1 h, 4 h | NOT RUN | "The hosted runner lost communication with the server" after 69 min / 244 min; no artifact or log survived; cause not known. A 5-minute progress heartbeat was added for e3 |
| e2 | | | Windows 8 h | BLOCKED | as e1 |
| e3 | 49928377328 | 46a842a (release-candidate tree, 5.37 default) | Windows 1 h | **FAIL** | 60.1 min, 860 jobs, 0 unexpected; one rule failed, "no orphan process": 228 findings, all the heartbeat's own `sleep.exe`, attributed to the run through a reused process id. Harness defect, fixed in dev commit 7120f32 (rule unchanged; a test with a real-orphan control added) |
| e3 | | | Windows 4 h | **CANCELLED** | by hand at about 70 min (964 jobs, 0 unexpected), because the same false orphan findings were already in its window |
| e3 | | | Windows 8 h | BLOCKED | as e1 |
| e4 | 49940381417 | 7120f32 (e3 harness fix, 5.37 default) | Windows 1 h | **FAIL** | 60.1 min, 1108 jobs, 0 unexpected; rule "caches and the store within their limits": 238 findings (store at 5 entry folders against `maxEntries` 4). Strategy-store product defect, fixed in dev commits aa46c6e and 1cd9a8e |
| e4 | | | Windows 4 h | **FAIL** | 240 min, 4703 jobs, **1 unexpected**; rules "caches and the store within their limits" (337 findings) and "every job with its expected outcome" (job 1086, `run-linked`, `run-store-failed`). Store finding: same defect as the 1 h run, fixed. `run-store-failed`: cause likely, not proven (section 6) |
| e4 | | | Windows 8 h | BLOCKED | as e1 |
| e5 | 49964783859 | **1cd9a8e** (the published build's tree, 5.37 default) | Linux 1 h | **PASS** | 1389 jobs, 0 unexpected, 0 skipped; every rule judged and passed |
| e5 | | | Windows 1 h | **PASS** | 1064 jobs, 0 unexpected, 0 skipped; every rule judged and passed |
| e5 | | | Windows 4 h | **PASS** | 4959 jobs, 0 unexpected, 0 skipped; every rule judged and passed |
| e5 | | | Windows 8 h | **BLOCKED** | GitHub-hosted jobs stop at 6 h; the 8 h profile is a PC test (section 8) |

Round verdict counts (each round's `VERDICT.md`):

| round | PASS | FAIL | BLOCKED | CANCELLED | NOT RUN |
|---|---|---|---|---|---|
| e1 | 2 | 0 | 1 | 0 | 2 |
| e2 | 0 | 0 | 1 | 0 | 2 |
| e3 | 0 | 1 | 1 | 1 | 0 |
| e4 | 0 | 2 | 1 | 0 | 0 |
| e5 | 3 | 0 | 1 | 0 | 0 |

The e3 row is taken from `endurance-e3/README.md` (that round has no VERDICT file in the records). In the VERDICT files of e1, e2,
e4 and e5, WARNING, SKIPPED, NOT JUDGED and TIMED OUT are 0. The publish job of each round ends with exit 1 by design whenever the verdict is not all PASS; in e5
that is because the 8 h item is BLOCKED.

The e4 Windows 1 h and 4 h FAILs are final for that round and tree. They are not repeated, re-judged or explained away; round e5 is a
new run on a different tree (1cd9a8e).

## 5. Round e5 in detail

Request `m66-endurance-request.json` (round e5): Linux 1 h, Windows 1 h, 4 h and 8 h; threads 2; memory argument 1024 MiB; tree
archive `m66-endurance/tree.tar.gz` (SHA-256 `67fc5e4facf8577cb216b1d1107568e58bf92d334f967a193c5fede414925bad`), Workbench dev commit
`1cd9a8e`. Linux engine A: 5.37 compiled on the runner from `eightmax-5.37` commit `fe4726e7` (build `7f6da16c6019e6a4`, SHA-256 `f2ba4d20...6ec3`, identity verified); engine B: the
committed 5.36 Linux program (SHA-256 `66869303...3a34`). Windows: the bundled Node.js and the package's engines, 5.37 trusted
(`identityVerified`, SHA-256 `15082670...8f96`, the shipped `mwcli.exe`). All runs used GitHub-hosted runners.

### 5.1 Per run

| | Linux 1 h | Windows 1 h | Windows 4 h |
|---|---|---|---|
| verdict / run exit | **PASS** / 0 (`ok`) | **PASS** / 0 (`ok`) | **PASS** / 0 (`ok`) |
| smoke (3 min) | NOT JUDGED, exit 5, 0 failing rules; 67 jobs, 0 unexpected | NOT JUDGED, exit 5, 0 failing rules; 54 jobs, 0 unexpected | NOT JUDGED, exit 5, 0 failing rules; 52 jobs, 0 unexpected |
| samples of the run, wall time of the run step | 60 min (1632 samples: 242 periodic including the final one, 1389 after jobs, 1 at the end), 3665 s | 60 min (1307: 242, 1064, 1), 3667 s | 240 min (5922: 962, 4959, 1), 14464 s |
| jobs, unexpected, without an answer, skipped | 1389, 0, 0, 0 | 1064, 0, 0, 0 | 4959, 0, 0, 0 |
| kinds that ran | 20 of 20 | 20 of 20 | 20 of 20 |
| working set / RSS: first -> last third (growth, allowed), slope (limit 2) | 154.1 -> 178.2 MB (24.1, 102.5), 0.026 MB/min | 91.1 -> 119.6 MB (28.5, 86.8), 1.072 MB/min | 107.6 -> 105.5 MB (-2.1, 90.9), -0.072 MB/min |
| private bytes: first -> last third (growth, allowed), slope | 106.4 -> 130.3 MB (23.9, 90.6), 0.005 MB/min | 116.5 -> 152.9 MB (36.4, 93.1), 1.213 MB/min | 139.4 -> 148.2 MB (8.8, 98.8), -0.031 MB/min |
| fds (Linux) / handles (Windows), idle: first -> last third (growth, allowed), range | fds 24 -> 24 (0, 8), 24..29 | handles 249.2 -> 249 (-0.2, 64), 248..251 | handles 249.1 -> 249 (-0.1, 64), 248..252 |
| threads, idle: first -> last third (growth, allowed), range | 11 -> 11 (0, 4), 11..11 | 13.5 -> 13 (-0.5, 4), 13..17 | 13.1 -> 13 (-0.1, 4), 13..17 |
| orphan processes / temp files left | 0 / 0 | 0 / 0 | 0 / 0 |
| store at idle: max entries / max unindexed folders (limit 4 entries) | 4 / 0 | 4 / 0 | 4 / 0 |
| at the end: state cache entries; store entries, index records, unindexed; store `tmp`/`trash`/`leases`/`runs` | 4; 3, 3, 0; 0/0/0/0 | 4; 3, 3, 0; 0/0/0/0 | 4; 3, 3, 0; 0/0/0/0 |
| caches and store findings | 0 | 0 | 0 |
| `calc-ref` drift, total: first -> last third median (limit) | 2026.8 -> 2024.3 ms (3290.2) | 2064.6 -> 2057 ms (3346.8) | 1650.1 -> 1747.6 ms (2725.1) |
| `calc-ref` drift, Workbench side (limit) | 11.9 -> 11.7 ms (267.8) | 16.7 -> 13.5 ms (275) | 11.2 -> 11 ms (266.8) |
| largest engine process sampled | 100.7 MB (`run-linked`) | 108.9 MB (`calc-cancel`) | 139.7 MB (`calc-cancel`) |

Sources: `endurance-e5/README.md`, `<item>-summary.md`, `<item>-judgement.json` (`memory`, `counts`, `drift`, `temp`, `orphans`,
`samples`, `engineChildren`) and `<item>-EXIT.json`; the smoke job counts from the smoke console logs on the results branches.

### 5.2 Jobs per kind (every kind verdict PASS)

| kind | Linux 1 h | Windows 1 h | Windows 4 h |
|---|---|---|---|
| `calc-ref`, `run-postflop-mccfr`, `calc-cached` | 64 each | 49 each | 226 each |
| `run-hu-dcfr` | 63 | 49 | 226 |
| `calc-hand` | 189 | 145 | 676 |
| `run-3way`, `calc-budget`, `run-linked` | 63 each | 49 each | 226 each |
| `calc-cancel` | 63 | 48 | 226 |
| `run-cache`, `engine-restart`, `engine-switch`, `train-interrupt`, `run-checkpoint`, `calc-memory`, `run-memory`, `train-corrupt`, `run-cancel`, `engine-broken`, `train-cancel` | 63 each | 48 each | 225 each |
| total | 1389 | 1064 | 4959 |

Every job of every kind had its expected outcome, 0 skipped, 0 orphan and 0 temp findings after its jobs (`endurance-e5/VERDICT.md`).
`run-checkpoint` ended `paused>resumed>done` with 2 sessions and a digest equal to the uninterrupted run in every job (63, 48 and 225
jobs), so this kind now has a Windows result as well as the Linux results of e1.

### 5.3 Observations

- The Windows 1 h working-set slope (1.072 MB/min) and private-bytes slope (1.213 MB/min) are within the rule (limit 2 MB/min) but
  about half of it, like the e1 Linux 1 h run (1.275 MB/min). The Windows 4 h run on the same tree shows no such trend: growth -2.1 MB
  (working set) and 8.8 MB (private bytes), slopes -0.072 and -0.031 MB/min. This is consistent with warm-up in the first hour, but
  it is not proven. The 8-hour run is the check that decides whether a slow trend matters over a longer run.
- The Windows 4 h total drift rose from 1650.1 to 1747.6 ms (ratio 1.059), far below the limit of 2725.1 ms; the Workbench side did
  not rise (11.2 -> 11 ms).
- No leak is confirmed by these runs. "No leak confirmed" holds for 1 h and 4 h on hosted runners only.

### 5.4 The smoke: NOT JUDGED, exit 5, label `solver-crashed`

Each item first ran a 3-minute smoke of the whole cycle. It ended **NOT JUDGED** with exit 5 and an empty `failing` list. That is the
designed smoke condition (`smokeOk` in `tools/endurance-ci-0370m66.cjs`): a 3-minute window is too short to judge the leak trends, so
those rules are only recorded. The smoke is a gate for the profile run, never a result in its own right, and NOT JUDGED is never a
pass.

The `-EXIT.json` files of e4 and e5 label the smoke's exit 5 `solver-crashed`. That is the generic name of exit code 5 in the exit-code
table of the CI tool, a misleading but harmless label: no solver crashed, and the smoke's `failing` list is empty. Likewise the e4
`-EXIT.json` files label the profile runs' exit 1 `solver-refused`; the FAIL verdicts of e4 come from the judged rules in the summaries,
not from that label.

## 6. What round e5 settles from round e4, and what it does not prove

**e4 finding 1, the store held one entry folder more than its limit (both e4 runs): fixed, and the fix is confirmed on the normal
path.** In e4 one removal of an entry folder was refused by Windows for a moment (a sharing error), and `removeEntry` in
`analysis/strategy-store.cjs` dropped the index record anyway, leaving an unindexed folder that no limit counted (`endurance-e4/README.md`).
The fix (dev commits aa46c6e and 1cd9a8e, reviewed adversarially twice) keeps the record of a failed removal, retries Windows sharing
errors within a bounded budget, evicts the next least-recently-used entry, recovers unindexed folders under the lock, resolves hashes
after the file is closed, and retries the stage rename of a new entry under the lock (Workbench `docs/STRATEGY-STORE-0.37.0-M6.6.md`
section 9). In e5 the idle store never exceeded 4 entries and no unindexed folder appeared in any sample of the three runs. All 336
`train-interrupt` job records (63 + 48 + 225) show `storePut` with `evicted: 0` and `evictRetries: 0`: no eviction was needed at those puts. All 336
`train-corrupt` job records (63 + 48 + 225) show `entryRemoval` with `removed: true` and `retries: 0`.

What this does **not** prove: no removal in e5 needed the new Windows retry, and no `train-interrupt` put evicted an entry, so neither the retry path nor eviction at a `train-interrupt` put was exercised by endurance.
It is covered by the unit and cross-process tests with mutation checks, not by this round. Which handle held the file in e4 (the
store's own hash stream not yet closed, or the virus scanner) is not proven.

**e4 finding 2, one `run-linked` job failed with `run-store-failed` (e4 4 h, job 1086): did not recur.** None of the 7,412 jobs of the
three e5 runs ended unexpectedly; among them were 338 `run-linked` jobs (63 + 49 + 226), and the code `run-store-failed` appears in no
job record. This fits the likely cause named in e4: a Windows sharing error on the rename of the new entry's stage folder into
`entries/`, which had no retry on tree 7120f32 and is retried under the lock in 1cd9a8e.

What this does **not** prove: the cause of `run-store-failed` remains **likely, not proven**, because the store's message was never
recorded in e4. One job in 4703 failed in e4; its absence in 7,412 jobs of e5 is evidence, not proof, that it cannot recur. The e4 4 h
FAIL stays on record.

**Earlier causes that remain open.** The cause of the e2 runner losses is not known (no heartbeat existed then); the losses did not
recur in e3, e4 or e5.

## 7. Defects found by the endurance rounds

| round | defect | class | fix |
|---|---|---|---|
| e1 | Git Bash `tar` read the runner's `D:\` temp path as a remote host; the cleanup step's PowerShell `$_` was expanded by bash | CI workflow | fixed for e2 (tree 075a79a) |
| e2 | runners lost, no evidence | not established | progress heartbeat added for e3 |
| e3 | false orphan findings from process-id reuse (the heartbeat's `sleep.exe`) | endurance harness | dev commit 7120f32: a process created after its parent id was seen gone is not counted as the run's child; real orphans still are; a test fails without the fix. The rule is unchanged (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`) |
| e4 | a failed removal of a store entry folder dropped its index record (unindexed folder, store over its limit) | **product (Workbench strategy store)** | aa46c6e, 1cd9a8e (section 6). The harness only records more for the store (`storePut`, `entryRemoval`, `indexEntries`, `unindexed`); no rule reads these fields |
| e4 | one `run-linked` job `run-store-failed` | likely the same Windows sharing error (stage rename); not proven | the stage rename is retried under the lock in 1cd9a8e; did not recur in e5 |

No rule, limit or expected job outcome was changed in any round.

## 8. The 8-hour profile: BLOCKED on CI, a PC test

GitHub-hosted jobs stop at 6 h, so the 8 h item of every round is **BLOCKED**. BLOCKED tested nothing and is not a pass. The 8-hour
run is a PC test and is **NOT RUN**:

- launcher: `RUN-ENDURANCE-0370M66.cmd 8h <results folder>` in the package (ENDURANCE 4.2): the bundled Node.js, the package's
  engines, threads 2, memory argument 1024 MiB, about 8 h 30 min;
- the steps, the expected RESULT lines and what to send back are in `EightMax-0.37.0-Milestone-6.6-PC-Test-Instructions.md`,
  "Run 5: 8-hour endurance" and section 7.

The 8-hour run is the check that the 1 h and 4 h runs cannot replace: a slow trend that stays within the rule over 1 or 4 hours (for
example the first-hour slopes of section 5.3) could exceed the growth allowance over 8 hours.

## 9. Acceptance statement

- **Endurance on hosted runners passes for the 1 h and 4 h profiles on the published tree:** round e5 (run 49964783859, tree 1cd9a8e)
  Linux 1 h PASS, Windows 1 h PASS, Windows 4 h PASS, every rule judged and passed.
- **The 8 h profile is outstanding:** BLOCKED on hosted CI and NOT RUN on the PC.
- **Therefore the release is not fully accepted.** Milestone 6.6 is published, NOT fully accepted.

Other outstanding items of the release, none of which is a pass: GPU checks (CUDA, OpenCL) on the RTX 4060 Ti NOT RUN; the
1-to-24-thread sweep NOT RUN (thread defaults provisional); heads-up identity of the shipped Windows `mwcli.exe` NOT RUN; the 4K UI
check on the PC NOT RUN; c1d520 OPEN (FAIL) on Windows in EightMax 5.37; the trained run of the 2,776-situation matrix NOT RUN
(`EightMax-0.37.0-Milestone-6.6-Development-Report.md` section 10).

## 10. Records

| record | content |
|---|---|
| `dev-records-0.37.0-M6.6/endurance-e1/` | round e1: README, VERDICT.md / .json, Linux 1 h and 4 h summaries |
| `dev-records-0.37.0-M6.6/endurance-e2/` | round e2: README, VERDICT.md |
| `dev-records-0.37.0-M6.6/endurance-e3/` | round e3: README, 1 h heartbeat, console and EXIT copies |
| `dev-records-0.37.0-M6.6/endurance-e4/` | round e4: README, VERDICT.md, 1 h / 4 h summaries, judgements, EXIT files, the unexpected job of the 4 h run |
| `dev-records-0.37.0-M6.6/endurance-e5/` | round e5: README, VERDICT.md / .json, Linux 1 h, Windows 1 h and 4 h summaries, judgements, EXIT files |
| branches `m66-0370-results/<run id>-endurance-<os>-<profile>` | full raw files of every round (samples, jobs, events, host logs, smoke) |
| `m66-endurance-request.json`, `.github/workflows/m66-endurance.yml`, `m66-endurance/` | the round e5 request, workflow, tree archive and engine B |
| `m370m66-overlay/EightMax-Test-Workbench/docs/ENDURANCE-0.37.0-M6.6.md`, `RUN-ENDURANCE-0370M66.cmd` | the endurance document and the PC launcher (also in the package) |
| `EightMax-0.37.0-Milestone-6.5-Endurance-Report.md` | the 6.5 harness, rules and results |
