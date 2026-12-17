# 0.37.0 Milestone 6.6 - endurance of the offline solver analysis (package E)

Design sections 7 and 8.2. The 6.5 endurance harness `tools/endurance-0370m65.cjs` (documented in `docs/ENDURANCE-0.37.0-M6.5.md`, whose
rules and numbers stay unchanged) gets a Milestone 6.6 suite: nine new job kinds that use the postflop-rooted, linked and heads-up DCFR
routes of the 6.5 run service, a 1 h / 4 h / 8 h profile, a per-kind verdict table, a CI workflow draft for Linux and Windows and a PC
launcher for the 8-hour run. It is measurement only: nothing in it changes how the Workbench runs. Gameplay, capture, input, the simulator
and the desktop host are not used. Every analysis result stays an offline result with `gtoClaim: false` and `accuracyVerified: false`.

Note on the 6.5 documents: `docs/ENDURANCE-0.37.0-M6.5.md` section 2.1 says the postflop, linked and heads-up routes "are not reached
through `analysis/service.cjs` yet". That was already stale in 6.5: the service the harness builds creates the 6.5 run jobs
(`analysis/service-0370m65.cjs`, `POST api/analysis/runs`). The 6.5 workload still did not use them; the suite m66 does. A dated
correction note was added to that section of the 6.5 document (its other text is unchanged). The 6.5 Endurance and Development
Reports outside this tree are not corrected here.

## 1. Use

```
node tools/endurance-0370m65.cjs --profile 1h|4h|8h --out DIR [--threads 2] [--mem-mib 1024] [--engine /abs/mwcli --engine-sha256 HEX] [--engine-b /abs/mwcli]
node tools/endurance-0370m65.cjs --suite m66 --duration <N>m --out DIR [--kinds K1,K2,...] [...]
node tools/endurance-0370m65.cjs --judge DIR
```

| Option | Meaning |
|---|---|
| `--suite m65` (default) | the 6.5 workload, unchanged (13 jobs per cycle) |
| `--suite m66` | the 6.5 cycle in its order plus the 9 kinds of section 2: 22 jobs per cycle (`CYCLE66` of `tools/endurance-kinds-0370m66.cjs`) |
| `--profile 1h`, `4h`, `8h` | duration 1 h / 4 h / 8 h, sample interval 15 s, suite m66. An explicit `--duration` or `--interval-s` wins |
| `--kinds K1,K2` | only these kinds of the suite's cycle, in cycle order (short smoke runs of single kinds). Refused with `--profile`. A run limited by `--kinds` records the rule "the whole cycle of the suite ran (no --kinds limit)" as not judged, so it is NOT JUDGED at best, never PASS; `judgement.json` `kindsOnly` and `summary.md` name the limit |
| `--engine-b /abs/mwcli` | Linux: the second engine of `engine-switch` (the first is `--engine`) |

Exit codes are those of 6.5: 0 PASS, 1 FAIL, 2 usage, 3 BLOCKED, 5 NOT JUDGED (never a pass). A run shorter than 10 minutes is
always NOT JUDGED at best, because the trend rules are only recorded.

## 2. The new job kinds

Every kind except `engine-switch` goes through the 6.5 run endpoints of the service process (`POST api/analysis/runs`, `GET runs/ID`,
`POST runs/ID/pause|resume|cancel`), one job at a time, with the run's threads and memory argument. The decisions are recorded hands
in the package: lines of `examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl` (8-max tournament, 25 bb)
and the scenario `multiway-flop-raise` of `tests/fixtures/m64/translate/scenarios.json` (replayed by `tools/record-hands-0370m64.cjs`,
deterministic). Their street and live seats are checked by `tests/endurance-0370m66.test.cjs`.

| Kind | Decision | Request | Expected outcome |
|---|---|---|---|
| `run-postflop-mccfr` | file line 24, action 8: a 4-way flop decision | mode `quick` (20,000 deals per stage, 2,000 EV samples), scratch store | done; route `mw-mccfr-postflop`; stages preflop > flop; class `approximate` or `insufficiently-trained`; a valid result; `gtoClaim` / `accuracyVerified` false |
| `run-hu-dcfr` | scenario `multiway-flop-raise`, action 13: heads-up from the turn | mode `quick`, `hu` {maxIter 100, checkEvery 10, memMiB 1024, threads of the run}, scratch store | done; route `hu-dcfr`; stages preflop > flop (3-way MCCFR) > turn (DCFR); the DCFR stage records iterations and an exploitability |
| `run-3way` | file line 34, action 13: a 3-way flop decision (3 live seats from the flop on) | mode `quick`, scratch store | as `run-postflop-mccfr` |
| `run-linked` | file line 24, action 17: a 4-way river decision | mode `linked-postflop`, budgets 40,000 / 20,000 / 20,000 / 20,000, 20,000 EV samples, scratch store | done; stages preflop > flop > turn > river (all MCCFR) |
| `run-cache` | the CK request: line 24 action 8, `quick`, chunks of 5,000 deals | once with a scratch store (uncached reference), then twice with the persistent store | the uncached run trains every stage; the second persistent run takes every training from the store (`store-hit`); the three digests are equal |
| `engine-switch` | the 6.5 reference decision (preflop) | a second engine manager in the service process on a separate data dir, no development override: select A, analysis (5,000 deals); select B, analysis; rollback | each analysis is native (or a legitimate "no strategy" refusal) and names the build of the engine selected for it; the builds differ; rollback selects A again. Engines: Windows - the package's usable engines (not the rollback 5.1); Linux - `--engine` and `--engine-b` copied into the data dir with their manifests (`tools/engine-manifest-0370m65.cjs`) and a user trust store. With fewer than two usable engines the job is SKIPPED |
| `run-checkpoint` | the CK request, scratch store | paused while its first training runs (the pause applies at the next chunk boundary and keeps the checkpoint), then resumed | `paused>resumed>done`, 2 sessions, a `continued` training, and its digest equals the uninterrupted reference (resume = uninterrupted for this request): the uncached run of `run-cache` in this run, or, when none ran yet (`--kinds run-checkpoint`), an uncached CK run that the job makes first |
| `run-cancel` | line 24 action 8, a 400,000-deal preflop stage, chunks of 50,000 | cancelled 1.0 to 2.2 s after the engine process started | `cancelled`; the run folder is gone (temp rule); no engine process left (orphan rule) |
| `run-memory` | line 24 action 8, memory argument 64 MiB, a 300,000-deal preflop stage | | refused `solver-training-incomplete` (the engine stops at its table limit), or a completed result whose measured engine peak RSS (`progress.peakRssMiB`) is at most 96 MiB (64 MiB + a stated tolerance of 32 MiB for the program image and non-table allocations; the smallest job peak RSS in this round's smoke evidence was 17.1 MiB); a completed result without a measured peak RSS, or above 96 MiB, is a FAIL. The peak RSS is recorded |

Every run kind polls its run until the job time limit plus 2 minutes. A run still running (or paused) then is cancelled
(`POST runs/ID/cancel`, recorded as `deadline-cancel:<status>` and the state it reached), and the job is not ok (outcome
`deadline-exceeded:...`), so a stuck run cannot overlap the next job.

The digest (`digestOf`) is the SHA-256 of the training state SHA-256s, the stage states and DCFR solutions, the result class and route,
and the hero figures (frequency, EV and standard error of every action; the withheld ones of an insufficiently-trained result).

With a 20,000-deal quick budget most of these decisions end `insufficiently-trained` (for example the preflop range fallback share is above
0.25). That is the correct answer of the frozen quality checks and is accepted here: endurance measures stability, leaks and the
expected behaviour of every route, not strategy quality.

## 3. Leak checks and the per-kind verdict table

The judged rules are the 6.5 rules 1 to 10 (unchanged): memory growth and slope of the service RSS / working set and private bytes
(`tools/resource-sampler-040.cjs` `growthOf`), fds / handles and threads bounded, no orphan process, no temp file left, caches and the
store within their limits, every job with its expected outcome, no skipped job, time drift of `calc-ref`. Suite m66 adds rule 11: every job
kind of the cycle ran at least once (when one did not, the rule is recorded, not judged: the run is NOT JUDGED, never PASS).

The temp rule needed one change for the run jobs: the service keeps the empty base folder of its run jobs (`m65-jobs` in its work folder);
it is not a leftover, but any run folder in it while the service is idle is. The data dir of `engine-switch` (suite m66) is scanned too:
only `engines/<switch id>/` with the program and its manifest, the user trust store and the selection file may be there; anything else
is a leftover (`switch-data/...`).

Every run (both suites) now also has a per-kind verdict table (`judgement.json` `kinds`, `summary.md`): per kind the jobs, ok,
unexpected, skipped, the orphan and temp findings after its jobs, the smallest and largest change of the service fds (Linux) / handles
(Windows) across one of its jobs (idle before to idle after), the median change of the service RSS / working set per job, and the median
job time in the first and last third. Verdict per kind (column "kind verdict (outcomes, orphans, temp; leak trends: run-level rules
1-4)"): NOT RUN (no job), FAIL (an unexpected outcome, or an orphan or temp finding after one of its jobs), SKIPPED (a skipped job; never
a pass), PASS (every job ok, no orphan or temp finding after its jobs). A kind PASS covers no leak trend: the fd / RSS changes per kind
are information only, and the judged leak rules are rules 1 to 4 over the whole run. A kind PASS in a NOT JUDGED run is therefore not
a leak result.

## 4. Where the runs run

| Run | Where | State |
|---|---|---|
| unit tests and a real short run of the 9 kinds | `tests/endurance-0370m66.test.cjs` (the real run needs `EIGHTMAX_M65_MWCLI` + `EIGHTMAX_M65_MWCLI_SHA256`; `engine-switch` also `EIGHTMAX_M66_MWCLI_537`, else it must be SKIPPED) | run here, section 5 |
| per-kind smokes, 2 minutes each, 5.36 and 5.37 | this Linux container | run here, section 5 |
| 1 h and 4 h, Linux and Windows | CI: `ci-drafts/m66-endurance.yml` with the request `m66-endurance-request.json` (template `ci-drafts/m66-endurance-request.json`), CI side `tools/endurance-ci-0370m66.cjs` | NOT RUN (a draft; the main thread runs it) |
| 8 h | the PC: `RUN-ENDURANCE-0370M66.cmd 8h` | NOT RUN |
| 8 h on CI | - | BLOCKED: GitHub-hosted jobs stop at 6 h |

### 4.1 The CI workflow draft

`ci-drafts/m66-endurance.yml` (jobs plan, engine, endurance-linux, endurance-windows, publish):

- **plan** checks the tree SHA-256 and the request (`tools/endurance-ci-0370m66.cjs plan`): one matrix entry per {os, profile} of 1h / 4h
  with its job limit (smoke 3 min + margins + the profile: 118 min for 1h, 298 min for 4h, both below the hosted 360). An 8h entry is
  listed as BLOCKED and never run. The template's placeholders are refused. A request with Linux items must give `linux.engineB`
  (without a second engine `engine-switch` is SKIPPED and a 1 h / 4 h Linux run could never PASS); `run --os linux` refuses to start
  without `--engine-b`. The plan writes the Linux and the Windows matrices apart.
- **engine** (Linux only): engine A is EightMax 5.37 compiled on the runner from the exact commit of the request (`build-537`, gcc-13 as
  the 5.37 workflow) or the committed 5.36 program (`release-536`); engine B (for `engine-switch`) is the committed 5.36 Linux program.
  Pins: engine B and a `release-536` engine A are checked against the SHA-256 of the request; a `build-537` engine A is whatever the
  runner compiled from the request's commit: its SHA-256 and build id are recorded, not compared with an expected value. Both SHA-256s
  are outputs of the engine job, and the Linux endurance job checks the downloaded programs against them.
- **endurance-linux** (needs plan and engine; Node 22 by setup-node) and **endurance-windows** (needs only plan; the bundled Node), one
  matrix entry per item, so a failed Linux engine job does not stop the Windows runs: `tools/endurance-ci-0370m66.cjs run` first runs a 3-minute smoke of the suite m66, which must end NOT JUDGED
  (exit 5) with no failing judged rule and no unexpected job; only then the profile run (`--profile 1h|4h`, threads 2, memory argument
  1024 MiB). Each run has its own time limit (duration + 20 min) through the bridge's runner; when it fires, the item is TIMED OUT (the
  files are judged again with `--judge`). Windows uses the bundled `runtime\node\node.exe` and the package's engines (5.36 default;
  `engine-switch` between the usable 5.36 and 5.35); a cleanup step stops a PowerShell sampler a killed run may leave.
- **publish** (always): `tools/endurance-ci-0370m66.cjs verdict --engine-result <engine job result>` writes `VERDICT.json` /
  `VERDICT.md`, one row per requested item with one of PASS / FAIL / WARNING / BLOCKED / SKIPPED / NOT JUDGED / CANCELLED / TIMED OUT /
  NOT RUN, plus the per-kind table of each run. Then each item (the list comes from the plan, not from the verdict) is pushed to its own
  new branch `m66-0370-results/<run id>-endurance-<os>-<profile>`: the raw files are pushed even when the verdict step wrote no
  `VERDICT.json` (then with `NO-VERDICT.txt`), and one failed push does not stop the others (the step fails at the end and names them).
  Artifacts are kept 30 days. The workflow fails unless every item is PASS.

Classes: profile exit 0 with judgement PASS: PASS; exit 1 or 2: FAIL; exit 3: BLOCKED; exit 5 (the run ran but a rule was only recorded):
SKIPPED when a job was skipped, else NOT JUDGED, with the rules that were only recorded; the smoke not passed: FAIL (the profile run NOT
RUN); stopped by its own limit: TIMED OUT; `STARTED.json` without `EXIT.json` (the job was cancelled or stopped by the job limit before
the tool wrote its result): CANCELLED; a Linux item without files after a failed or cancelled engine job: BLOCKED, naming the engine job;
no files otherwise: NOT RUN; 8h: BLOCKED. Only PASS is a pass.

### 4.2 The 8-hour PC test

`RUN-ENDURANCE-0370M66.cmd [1h|4h|8h] [results folder]` (default 8h, results under `%USERPROFILE%\EightMax-endurance\`) runs
`runtime\node\node.exe tools\endurance-0370m65.cjs --profile 8h --threads 2 --mem-mib 1024` with the package's engines, nothing installed.
It prints RESULT: PASS / FAIL / BLOCKED / NOT JUDGED from the exit code (and RESULT: FAIL for any other exit code, for example a
Node.js crash) and the results folder to send back (`judgement.json`,
`summary.md` with the per-kind table, `samples.jsonl`, `jobs.jsonl`, `events.jsonl`, `run.json`, `host.log`). Close other heavy programs
first: the time-drift rule compares the run with itself.

## 5. Results of this round

Linux container (4 CPUs, shared with another job), Node 22, threads 2, memory argument 1024 MiB, development override engine
(`--engine` + `--engine-sha256`) with the other build as `--engine-b`. Engines: 5.36 build `7f8469d8a33cab7f` (SHA-256 `66869303...3a34`)
and 5.37 build `7f6da16c6019e6a4` (SHA-256 `f2ba4d20...6ec3`), the Linux builds `<work>/em536/src/build/linux/mwcli` and `<work>/em537/src/build/linux/mwcli`, copied to `<scratch>`.
Provenance of the "5.37" engine: it is the development build of package T (wave 4), not the wave-start head of design section 8
(dev-5.37 `18105b1`, build `e8192df0b53af998`). The em537 tree's head at the time of the smokes was `a0da227`, whose RELEASE-5.37.md
names `7f6da16c6019e6a4` as the build of package T (the only source change against `e8192df0b53af998`: the `resultCompatibleWith`
list of `--capabilities` and its comment). The program file is dated 10:36 UTC, after commit `744dc77` (10:22) and before the
review commits `0ec2342`..`a0da227` (11:09) that record that build; the exact source commit of the binary is therefore not
recorded by this package. The 5.36 engine is the release build. Evidence:
`evidence/0.37.0-m66/endurance/<engine>-<kind>/` (`judgement.json`, `summary.md` with the per-kind table, `jobs.jsonl`, `samples.jsonl`,
`events.jsonl`, `run.json`, `host.log`, `console.log`), exit codes in `evidence/0.37.0-m66/endurance/EXITS.txt`. Local paths are
written `<scratch>`, `<work>`, `<tmp>`, `<home>`.

Every run below is 2 minutes (one kind, `--kinds K`) or 3 minutes (the whole suite m66 cycle), so its run verdict is **NOT JUDGED**
(exit 5, the trend rules only recorded): these are smokes, not endurance results. The kind verdict is the per-kind table of its
`judgement.json`. Columns: jobs / ok / unexpected / skipped; orphan / temp findings after its jobs; median job ms; change of the
service fds across one job (min..max); service RSS min..max (MB) over the run; service fds when idle after a job (min..max); largest
engine child RSS (MB).

| Engine | Run (folder) | Kind | Run verdict | Kind verdict (outcomes, orphans, temp; no leak trend) | Jobs | ok | unexp. | skip | orphan / temp | median ms | fd change | service RSS MB | idle fds | engine MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.36 | `536-run-postflop-mccfr` | run-postflop-mccfr | NOT JUDGED | PASS | 34 | 34 | 0 | 0 | 0 / 0 | 3492.5 | 0..0 | 63.6..147.4 | 22..22 | 68.4 |
| 5.36 | `536-run-hu-dcfr` | run-hu-dcfr | NOT JUDGED | PASS | 43 | 43 | 0 | 0 | 0 / 0 | 2862.5 | 0..0 | 64.1..148.9 | 22..22 | 78 |
| 5.36 | `536-run-3way` | run-3way | NOT JUDGED | PASS | 43 | 43 | 0 | 0 | 0 / 0 | 2862.1 | 0..0 | 64.2..146.5 | 22..22 | 77.6 |
| 5.36 | `536-run-linked` | run-linked | NOT JUDGED | PASS | 18 | 18 | 0 | 0 | 0 / 0 | 6726.7 | 0..0 | 63.7..153.6 | 22..22 | 94.2 |
| 5.36 | `536-run-cache` | run-cache | NOT JUDGED | PASS | 14 | 14 | 0 | 0 | 0 / 0 | 8604.1 | 0..0 | 62.9..153.9 | 22..22 | 68.4 |
| 5.36 | `536-engine-switch` | engine-switch | NOT JUDGED | PASS | 111 | 111 | 0 | 0 | 0 / 0 | 956.9 | 0..0 | 63.9..133.6 | 22..22 | 22.3 |
| 5.36 | `536-run-checkpoint` | run-checkpoint | NOT JUDGED | PASS | 20 | 20 | 0 | 0 | 0 / 0 | 5714.8 | 0..0 | 55.8..137.2 | 22..22 | 68.5 |
| 5.36 | `536-run-cancel` | run-cancel | NOT JUDGED | PASS | 65 | 65 | 0 | 0 | 0 / 0 | 1849.3 | 0..0 | 64.2..127 | 22..22 | 52.9 |
| 5.36 | `536-run-memory` | run-memory | NOT JUDGED | PASS | 74 | 74 | 0 | 0 | 0 / 0 | 1644.7 | 0..0 | 55.8..119.5 | 22..22 | 64.6 |
| 5.37 | `537-run-postflop-mccfr` | run-postflop-mccfr | NOT JUDGED | PASS | 30 | 30 | 0 | 0 | 0 / 0 | 4087.8 | 0..0 | 64.2..150.7 | 22..22 | 68.6 |
| 5.37 | `537-run-hu-dcfr` | run-hu-dcfr | NOT JUDGED | PASS | 38 | 38 | 0 | 0 | 0 / 0 | 3127 | 0..0 | 63.7..148.4 | 22..22 | 80 |
| 5.37 | `537-run-3way` | run-3way | NOT JUDGED | PASS | 42 | 42 | 0 | 0 | 0 / 0 | 2876 | 0..0 | 64.2..143.4 | 22..22 | 48.9 |
| 5.37 | `537-run-linked` | run-linked | NOT JUDGED | PASS | 18 | 18 | 0 | 0 | 0 / 0 | 6736.1 | 0..0 | 63.8..151.1 | 22..22 | 95.4 |
| 5.37 | `537-run-cache` | run-cache | NOT JUDGED | PASS | 13 | 13 | 0 | 0 | 0 / 0 | 9268.1 | 0..0 | 64.5..148.3 | 22..22 | 68.4 |
| 5.37 | `537-engine-switch` | engine-switch | NOT JUDGED | PASS | 114 | 114 | 0 | 0 | 0 / 0 | 927.7 | 0..0 | 64.1..133.7 | 22..22 | 23.1 |
| 5.37 | `537-run-checkpoint` | run-checkpoint | NOT JUDGED | PASS | 20 | 20 | 0 | 0 | 0 / 0 | 5730.2 | 0..0 | 64.2..144.7 | 22..22 | 67.4 |
| 5.37 | `537-run-cancel` | run-cancel | NOT JUDGED | PASS | 65 | 65 | 0 | 0 | 0 / 0 | 1850.3 | 0..0 | 64.3..127.7 | 22..22 | 77.3 |
| 5.37 | `537-run-memory` | run-memory | NOT JUDGED | PASS | 73 | 73 | 0 | 0 | 0 / 0 | 1649.2 | 0..0 | 64.3..127.5 | 22..22 | 45 |

Outcomes (from the `kinds[].outcomes` of each `judgement.json`), the same for 5.36 and 5.37:

- `run-postflop-mccfr`, `run-3way`: every job `done`, class `insufficiently-trained`, route `mw-mccfr-postflop`, stages preflop > flop.
- `run-hu-dcfr`: every job `done`, `insufficiently-trained`, route `hu-dcfr`, stages preflop > flop > turn.
- `run-linked`: every job `done`, `insufficiently-trained`, stages preflop > flop > turn > river.
- `run-cache`: the uncached run trained both stages every time; the first cycle's first persistent run trained (empty store), every
  later persistent run took both trainings from the store (`store-hit`); the three digests were equal in every job (`same:true`).
- `engine-switch`: select A, analysis native with A's build, select B, analysis native with B's build, rollback to A, current A, in
  every job (5.36 run: A = 5.36, B = 5.37; 5.37 run: A = 5.37, B = 5.36).
- `run-checkpoint`: `paused>resumed>done`, 2 sessions, a `continued` training, digest equal to the uninterrupted reference in every job;
  the first job made its own uncached reference first (`reference:done`).
- `run-cancel`: every job `cancelled`, no run folder or engine process left.
- `run-memory`: every job refused `solver-training-incomplete` (64 MiB is too small for the 300,000-deal preflop table).

The whole cycle (suite m66, 5.37, engine B 5.36, 3 minutes, folder `537-all-3m`): run verdict NOT JUDGED (exit 5), kind verdict PASS
(outcomes, orphans, temp only; no leak trend is judged in a 3-minute run) for every one of the 20 distinct kinds of the 22-job cycle (81 jobs, 3 to 11 per kind, 0 unexpected, 0 skipped, 0 orphan / temp findings), service RSS 64.3..162.4 MB, idle fds 22..22, largest engine
child 59.6 MB. Judged rules met: no orphan, no temp file, caches and store in limits, 81 jobs with 0 unexpected, 0 skipped, every kind ran (20).

One earlier result is replaced, not hidden: the first 5.36 `run-checkpoint` smoke (folder `536-run-checkpoint-oldcode`) ran before the job
made its own reference; alone (`--kinds run-checkpoint`) it had no uncached reference, so all 19 jobs were SKIPPED (kind verdict SKIPPED,
run NOT JUDGED). The job was changed to make its own reference (section 2) and the 5.36 smoke was run again (`536-run-checkpoint`, above).
The 5.37 smoke ran with the changed code.

### 5.0 Smokes after the review fixes

The review fixes (section 2 run-memory peak RSS check and the poll-deadline cancel, section 3 switch-data temp scan, the `--kinds`
rule) were smoked again with the fixed code, same engines and settings (exit codes appended to `EXITS.txt`):

| Engine (B) | Run (folder) | Run verdict | Kinds | Jobs | unexp. / skip | orphan / temp | service RSS MB | idle fds | engine MB |
|---|---|---|---|---|---|---|---|---|---|
| 5.37 (5.36) | `537-all-3m-fix`, whole suite m66 cycle, 3 min | NOT JUDGED (exit 5; 6 trend rules only recorded, 0 failing) | 20 of 20 kind verdict PASS | 80 | 0 / 0 | 0 / 0 | 63.9..173.5 | 22..22 | 68.8 |
| 5.36 (5.37) | `536-memory-switch-fix`, `--kinds run-memory,engine-switch`, 2 min | NOT JUDGED (exit 5; the trend rules and the new "--kinds limit" rule only recorded, 0 failing) | 2 of 2 kind verdict PASS (45 + 45 jobs) | 90 | 0 / 0 | 0 / 0 | 64.3..135.4 | 22..22 | 51.7 |

- `engine-switch` in both: select A, native analysis with A's build, select B, native analysis with B's build, rollback to A, in every
  job; the switch data dir, now scanned, had no leftover (temp findings 0).
- `run-memory` in both: every job refused `solver-training-incomplete` (the refusal path; the new peak-RSS check of the "fits" path is
  covered only by the unit test with a fake service, because no engine here completes the 300,000-deal stage at 64 MiB).
- The poll-deadline cancel did not fire in these runs (no run was stuck); it is covered only by the unit test with a fake service.
- `536-memory-switch-fix/summary.md` names the limit ("LIMITED by --kinds to run-memory,engine-switch") and `judgement.json` has
  `kindsOnly`. The per-kind column of the new `summary.md` files reads "kind verdict (outcomes, orphans, temp; leak trends: run-level
  rules 1-4)"; the `summary.md` files of the earlier runs above were written before that relabel and say "verdict" for the same value.

Tests: section 5.1.

### 5.1 Tests

Node 22, this Linux container, `--test-concurrency=2`. Logs in `evidence/0.37.0-m66/endurance/`.

| Tests | Engines | Result | Log |
|---|---|---|---|
| `tests/endurance-0370m66.test.cjs` | `EIGHTMAX_M65_MWCLI` = 5.36 (+ SHA-256), `EIGHTMAX_M66_MWCLI_537` = 5.37 | 11 tests, 11 pass, 0 fail, 0 skipped (the REAL run of the 9 kinds included, `engine-switch` with two engines) | `tests-m66-real.log` |
| `tests/endurance-0370m65.test.cjs` (the 6.5 tests of the changed harness) | `EIGHTMAX_M65_MWCLI` = 5.36 (+ SHA-256) | 18 tests, 18 pass, 0 fail, 0 skipped | `tests-m65-real.log` |
| the full unit suite `tests/*.test.cjs` (232 files), before the review fixes | none set (tests gated on an engine variable, Windows or another missing resource skip) | 2047 tests, 1879 pass, 0 fail, 168 skipped | `tests-full-suite-summary.txt`, `tests-full-suite.log.gz` (this log also covers the release, isolation, path-hygiene and manifest tests after the launcher change) |
| after the review fixes: `tests/endurance-0370m66.test.cjs`, `tests/endurance-0370m65.test.cjs`, `tests/isolation-0370m64.test.cjs`, `tests/isolation-0370m65.test.cjs` | `EIGHTMAX_M65_MWCLI` = 5.36 (+ SHA-256), `EIGHTMAX_M66_MWCLI_537` = 5.37 | 41 tests, 41 pass, 0 fail, 0 skipped (both REAL runs included) | `tests-fix-affected-real.log` |
| after the review fixes: the full unit suite `tests/*.test.cjs` | none set | run 1: 2049 tests, 1880 pass, **1 fail**, 168 skipped (the 6.5 release test refused the changed `docs/ENDURANCE-0.37.0-M6.5.md`, not yet on the hand-written list `tests/fixtures/m66/allowed-changes-0370m66.cjs`; added there with its reason); run 2 on the fixed tree: 2049 tests, 1881 pass, 0 fail, 168 skipped | `tests-full-suite-fix-summary.txt`, `tests-full-suite-fix-run1.log.gz`, `tests-full-suite-fix.log.gz` |

The first run of the release and isolation tests failed 2 tests: `tests/isolation-0370m64.test.cjs` and `tests/isolation-0370m65.test.cjs`
list the new `.cmd` files exactly, and `RUN-ENDURANCE-0370M66.cmd` was new. Both now take this one launcher out by name (justified
expectation change, `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, package E), and the launcher test of
`tests/endurance-0370m66.test.cjs` now also checks that it starts only the bundled Node.js with the endurance tool. The full suite above
ran after that change.

## 6. Not run, limits, open items

- The 1 h and 4 h runs (Linux and Windows) are **NOT RUN**: they are longer than the 20-minute local limit; the CI draft is ready for the
  main thread. The 8 h run is **NOT RUN** (PC test) and **BLOCKED** on CI.
- The Windows path of the new kinds (the run endpoints through the package's engines, `engine-switch` between 5.36 and 5.35, the
  bundled runtime, the bash steps of the workflow on `windows-latest`) is **NOT RUN** here (no Windows). The 6.5 Windows sampler is
  unchanged.
- `engine-switch` on Linux needs two engines (`--engine-b`); with one engine it is SKIPPED, never passed. The CI plan therefore refuses a
  Linux request without `linux.engineB`.
- The run-memory "fits" path (peak RSS check) and the poll-deadline cancel ran only in unit tests with a fake service: no real engine
  here completed the 64 MiB stage, and no run got stuck. The 32 MiB tolerance is a stated choice, not a measured bound.
- The CI draft is not linted by actionlint (not installed here); it is parsed as YAML and its job structure is checked by
  `tests/endurance-0370m66.test.cjs`.
- `run-checkpoint` judges resume = uninterrupted only for the CK request on one engine build in one run (same threads); it is not a proof
  for every spec or thread count (package P owns that proof).
- The 9 new kinds ran here only as 2- and 3-minute smokes: their run verdicts are NOT JUDGED (the trend rules need 10 minutes or more);
  no leak verdict of the new kinds exists until a 1 h / 4 h / 8 h run is judged.
- `docs/CHANGELOG.md` and `READ-ME-FIRST.txt` do not name the endurance suite yet (files of package W1; left to the merge).
- A 5.37 Windows engine is not in the package yet; the Windows CI runs use the package's 5.36 / 5.35 until it is.

## Windows CI rounds e2 and e3

- Round e2 (run 49878968193): both Windows runners were lost ("the hosted runner lost communication with the server") near the
  end of the 1 h and 4 h profiles; no files survived: NOT RUN. The 8 h profile is BLOCKED on hosted runners (6 h job limit).
- Round e3 (run 49928377328) added a progress heartbeat to the CI job (every 5 minutes: harness status, events and samples tails,
  machine memory, commit and top processes). The 1 h run completed: 860 jobs, 0 unexpected, verdict **FAIL** on the orphan rule
  (228 findings, all the heartbeat's `sleep.exe`, attributed to the run through a reused process id). This was a harness defect,
  fixed in `tools/endurance-0370m65.cjs` (docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md, "Endurance round e3"). The FAIL stays on
  record; the 1 h and 4 h runs are repeated with the fixed harness.


## Windows CI round e4

Round e4 (run 49940381417) completed the 1 h profile with every job as expected, but the rule "caches and the store within their
limits" had 238 findings: the store held 5 entry folders against a limit of 4 after each train-interrupt job. This was a product
defect, not a harness defect. One folder rename to `trash/` failed on Windows during the corrupt removal of a train-corrupt job, and
the store dropped the entry's index record although its folder stayed, so no limit counted that folder again. The store now retries
Windows sharing errors on its folder renames, keeps the record of a folder it could not remove, reports every failed removal, and
indexes such leftover folders so that they are evicted (`docs/STRATEGY-STORE-0.37.0-M6.6.md`, section 9). The rule, its limits and the
expected job outcomes are unchanged. The harness only records more: train-interrupt jobs record the put's evictions (`storePut`:
evicted, notRemoved, overLimit, eviction retries), train-corrupt jobs record the removal of the corrupted entry (`entryRemoval`:
removed, removeCode, retries), and each sample's `temp.store` adds `indexEntries` (the records of `index.json`) and `unindexed` (entry
folders without a record). No rule reads these fields. The retries of one store lock hold are bounded (a quarter of the lock wait),
so a store with folders that cannot be removed never locks the other processes of the run out. The FAIL of e4 stays on record; the 1 h and 4 h runs are repeated with the fix.
