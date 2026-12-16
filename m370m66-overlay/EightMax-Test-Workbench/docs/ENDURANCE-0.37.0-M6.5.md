# 0.37.0 Milestone 6.5 - endurance of the offline solver analysis (package E)

`tools/endurance-0370m65.cjs` runs the analysis service for a long time with a mixed workload, samples the service process and every
engine process below it, and judges the run with the Milestone 6 / 6.3 / 6.4 rules plus exact checks for orphaned processes, temp files,
handle / fd / thread counts and per-job time drift. It is measurement only: nothing in it changes how the Workbench runs. Gameplay,
capture, input, the simulator and the desktop host are not used. Every analysis result stays an offline result with `gtoClaim: false`
and `accuracyVerified: false`.

## 1. Use

```
node tools/endurance-0370m65.cjs --duration 1h|4h|8h|<N>m|<N>s --out DIR [--interval-s 10] [--threads 1] [--mem-mib 1024]
     [--engine /abs/mwcli] [--engine-sha256 HEX] [--max-deals 80000] [--keep-temp] [--quiet]
node tools/endurance-0370m65.cjs --judge DIR        (judge the files of a finished or interrupted run again)
```

Windows (bundled runtime only): `runtime\node\node.exe tools\endurance-0370m65.cjs --duration 8h --out C:\EightMax-endurance-8h`.

| Exit | Meaning |
|---|---|
| 0 | PASS: every rule was judged and passed |
| 1 | FAIL: a judged rule failed (`judgement.json` `failing` lists them) |
| 2 | usage (or `--out` already holds a run) |
| 3 | BLOCKED: no usable engine with a verified identity, or the service did not start |
| 5 | NOT JUDGED: no judged rule failed, but at least one rule was only recorded, not judged (`judgement.json` `notJudged` lists them): the run is shorter than 10 minutes (the trend rules), a job was skipped (rule 10), or a third of the run has too few probes or reference jobs. A long run can end here too. This is never a pass. |

- **Engine.** On Windows the engine is the engine manager's default from the package: the newest usable `supported` engine (5.36, build
  `7f8469d8a33cab7f`, shipped and trusted in `solvers/eightmax-5.36`), else the `legacy` 5.35. On Linux it is the development override `--engine`, else
  `EIGHTMAX_M65_MWCLI`, else `EIGHTMAX_M64_MWCLI`. The override needs a verified identity: the pinned 5.35 Linux build, or
  `--engine-sha256` / `EIGHTMAX_M65_MWCLI_SHA256`. Without one the run is BLOCKED.
- **Data dir.** The selection and the strategy store use a fresh data dir of the run (`EIGHTMAX_WB_DATA`). The user's own data dir is
  never touched.
- **Machine limits.** Threads default to 1 and the memory argument to 1024 MiB. Only one job runs at a time, so there is never more than
  one engine process from this tool.
- **Network.** The service listens on 127.0.0.1 on an ephemeral port and is stopped at the end of every run.

## 2. What runs

| Process | Started by | Role |
|---|---|---|
| harness | you | drives the workload, samples, judges |
| service process (`--host`) | the harness, through `MB.runProcess` of `analysis/mwcli-bridge.cjs` | `analysis/service.cjs` (`createService` with the engine manager), the strategy store and the training runner of package P |
| engine processes | the service process, through the bridge | mwcli `--build-id`, training, `--node`, `--ev` |
| PowerShell sampler (Windows) | the harness, through `MB.runProcess` | one Windows PowerShell 5.1 process for the whole run. Its script sets `$emxTag='eightmax-endurance-sampler'` (so its command line can be found) and it ends by itself, checked about once a second, when the harness process (`EMX_PARENT`) is gone or the run folder was removed |
| nvidia-smi (when present) | the harness, through `MB.runProcess` | GPU memory, once per sample |

The tool contains no `child_process` (it starts the service process, PowerShell and nvidia-smi, all through the bridge's runner, which
kills the whole process tree on abort or timeout; `tests/isolation-0370m65.test.cjs` checks only that no 6.5 tool requires
`child_process` directly, not that a tool starts no process).

Stopping a run:

- **Ctrl+C / SIGINT / SIGTERM** to the harness is a stop request: the job in progress finishes, then the end check runs and the run is
  judged as usual (a second Ctrl+C aborts at once). On Linux the service process runs in its own process group (`ownProcessGroup` of the
  bridge), so a terminal Ctrl+C, which signals the whole foreground group, reaches only the harness; the service also ignores a SIGINT
  that reaches it anyway. On Windows the service is started with a hidden console of its own (`windowsHide`), so the console's Ctrl+C
  does not reach it (NOT RUN on Windows).
- **Killed harness** (SIGKILL, a closed window, a CI step timeout): the service process has a watchdog (every 2 s). When the harness is
  gone (or its control folder was removed) it cancels the trainings in progress, stops the service, waits until the cancelled
  calculation's engine has ended, removes the run's temp folder (unless `--keep-temp`) and exits. The files written so far stay in
  `--out` and can be judged with `--judge` (the run is then marked interrupted and fails rules 5 and 6).
- **Leftovers of earlier killed runs**: every new run first removes the temp folders `em-endurance-<runId>` of earlier runs whose
  harness and service process are both gone (a folder without control files only when it is older than an hour), and records them
  as the event `stale-temp-removed`.

### 2.1 Workload

The workload is one cycle of 13 jobs, repeated until the duration is reached. One job runs at a time. The decisions come from
`examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl`.

| Job | What | Expected outcome |
|---|---|---|
| `calc-ref` | the reference calculation (record 3, action 2), 20,000 deals, a new seed each cycle, so it is never cached. This is the time-drift probe. | done: a native result, or a "no strategy" refusal (`no-strategy-row` / `strategy-not-trained`) |
| `calc-cached` | the same request again | done with the warning `cache-hit` and no training. When the reference did not train (a "no strategy" refusal) the job is SKIPPED: it is never counted as passed (rule 10) |
| `calc-hand` (3 per cycle) | different recorded hands: every 5th translatable preflop decision of the file in turn (103 decisions, 6 to 8 players), 10,000 deals | as `calc-ref` |
| `calc-budget` | increasing budgets on record 2, action 4 (CO, 7 players): 5k, 10k, 20k, 40k, 80k deals (capped by `--max-deals`), then from the start again | as `calc-ref` |
| `calc-cancel` | a 400,000-deal calculation, cancelled 1.0 to 2.2 s after the engine started training | `cancelled`, `analysis-cancelled`; the engine process tree is gone |
| `calc-memory` | memory pressure: a 64 MiB memory argument, 100,000 deals | `solver-training-incomplete` (the engine stops at its table limit), or a complete result from an engine that fits |
| `engine-restart` | `POST identity` (the engine is verified again: `--build-id`, `--capabilities`), `GET engines`, `GET status`; plus select and rollback when two selectable engines are usable (never with the dev override) | every answer 200, identity ok |
| `engine-broken` | failed engine initialisation: a separate data dir holds a broken engine, a copy of the Node runtime named as the engine program (it is a real program that does not answer `--build-id`). It is trusted by that dir's user trust store and selected there. | `verify`: `engine-not-runnable`; the analysis: `engine-selected-rejected` with nothing trained |
| `train-interrupt` | checkpointed training (3 chunks of 5,000 deals), stopped in its 2nd chunk (the chunk's process is killed), then resumed to completion | `paused>completed>stored` (the entry is read back from the store) |
| `train-corrupt` | a training paused after one chunk; its checkpoint is corrupted (64 bytes overwritten); then a stored entry's state is corrupted | resume refused `run-checkpoint-corrupt`, run discarded; store get refused `cache-corrupt` and the entry deleted |
| `train-cancel` | a training cancelled in its 2nd chunk | `cancelled`; the run folder is removed |

After every job the harness checks that the service still answers `ping`.

What the workload does NOT cover (limits of this round):

- Only **preflop** decisions (preflop-rooted MCCFR, the 6.4 route). The 6.5 postflop-rooted, linked and heads-up DCFR routes (design
  sections 3 and 7) are not reached through `analysis/service.cjs` yet, so they are not part of the endurance workload. They are added
  once the service exposes them.
  *Correction note added 2026-12-16 (0.37.0 Milestone 6.6, package E; the rest of this document is unchanged):* the reason given
  above was already stale in 6.5. The service the harness builds creates the 6.5 run jobs (`analysis/service-0370m65.cjs`,
  `POST api/analysis/runs`), which reach these routes; the 6.5 workload simply did not use them. The 6.6 suite m66 does
  (`docs/ENDURANCE-0.37.0-M6.6.md`).
- **`engine-restart`** is a re-verification of the engine in effect (`POST identity`). Select and rollback run only when two
  selectable engines are usable; with the Linux development override that is never the case, so on Linux every `engine-restart` job
  records `select:not-tried`. On Windows (the package's own engines) select and rollback run (NOT RUN here).

### 2.2 Sampling

Sampling runs every `--interval-s` seconds (default 10 s; CI uses 15 s), and once more after every job, when the service is idle:

| | Linux (`/proc`) | Windows (one PowerShell, `Get-CimInstance Win32_Process`) |
|---|---|---|
| service process | `VmRSS`; private = `Private_Clean + Private_Dirty` of `smaps_rollup`; open fds; threads; direct children | `WorkingSetSize`; `PrivatePageCount` (private bytes); `HandleCount`; `ThreadCount`; children by `ParentProcessId` |
| every engine process below it | the same per process (name, parent) | the same per process (name, parent, creation time against reused ids) |
| GPU | `nvidia-smi --query-gpu=index,memory.used,memory.total,utilization.gpu` and `--query-compute-apps=pid,used_memory` when nvidia-smi exists. When it does not, `gpu` is null: not available, never zero. | the same |
| temp folders | everything under the run's `tmp` (`TMP`/`TEMP`/`TMPDIR` of the service): bridge job dirs, the state cache; the run's data dir: strategy store entries, `tmp/`, `trash/`, `leases/`, `runs/` | the same |
| orphans | processes whose environment carries the run mark (`EIGHTMAX_ENDURANCE_MARK=<runId>`) or whose command line names the run folder, outside the service process tree | processes whose command line names the run folder, or whose parent was ever in the service tree, outside the tree now |
| console hosts | - | a `conhost.exe` whose parent is the service or an engine process is the console host Windows starts for a hidden console child; it is recorded in `consoleHosts` of the sample and is never an engine, a lingering process or an orphan. A `conhost.exe` started below another console host is judged like any process |

Samples also record the Linux load average and the harness's own RSS (informational).

### 2.3 Files

The tool writes these files to `--out`. The three `.jsonl` files are appended line by line, so a run that is killed keeps every sample
and job written so far. Use `--judge DIR` to judge them.

| File | Content |
|---|---|
| `run.json` | configuration, platform, engine (id, label, version, build, program SHA-256, identity), limits, the cycle, the rules |
| `events.jsonl` | start, end, stop requests, harness errors |
| `samples.jsonl` | one line per sample: `kind` periodic, post-job, final or end; `t` (ms of the run clock); the job running; `host`; `engines`; `temp`; `gpu`; `orphans` (post-job / end) |
| `jobs.jsonl` | one line per job: kind, cycle, start, time (`ms`), engine time and Workbench time (calculations), outcome, expected, ok, ping after, settle time |
| `status.json` | rewritten every sample (elapsed, jobs, unexpected, the service's last sample) |
| `host.log` | one line per service job and control operation |
| `judgement.json`, `summary.md` | the judgement (section 3) |

Temp files of the run live in `os.tmpdir()/em-endurance-<runId>/` (subfolders `tmp`, `data`, `broken-data`, `ctl`, `win`). This folder is
removed at the end; `--keep-temp` keeps it. After a killed harness the service's watchdog removes it, and the next run removes any that
is still left (section 2). It can hold up to 512 MiB of state cache, 256 MiB of store and a copy of the Node runtime (the broken engine:
a hard link where possible, a real copy across volumes). States larger than 50 MB never go to `--out`.

The sampled span (first periodic sample to the final sample) always covers the whole duration: when the last job ends early, the
harness waits, idle and sampling, until it does. So a `--duration 10m` run is always judged (not after a stop request).

## 3. Judgement rules (with their numbers)

The Milestone 6.3 / 6.4 rules are reused **unchanged**: the memory rule is the function `growthOf` of
`tools/resource-sampler-040.cjs`, called, not copied.

| # | Rule | Series / basis | Numbers | Judged |
|---|---|---|---|---|
| 1 | memory growth, Milestone 6 criteria C with the Milestone 6.3 windows (`growthOf`) | the service working set (Windows) / RSS (Linux), periodic samples | growth = time-weighted mean of the last third - mean of the first third <= **25 % of the first-third mean + 64 MB**, and least-squares slope over the second half **< 2 MB/min**; the thirds are time windows of the run | runs of at least **10 minutes**; shorter runs are recorded, not judged |
| 2 | the same rule, unchanged | the service private bytes (Windows `PrivatePageCount`, Linux `Private_Clean + Private_Dirty`). The 6.3 report shows private bytes beside the working set; here the same rule is applied to them as well, which is stricter, never looser | as 1 | as 1 |
| 3 | fds (Linux) / handles (Windows) bounded | the service after each job, idle (no engine running) | mean of the last third - mean of the first third <= **max(8, 10 % of the first-third mean)** fds; <= **max(64, 10 % of the first-third mean)** handles; at least 3 probes in each third | runs of at least 10 minutes |
| 4 | threads bounded | as 3 | <= **max(4, 10 % of the first-third mean)** | runs of at least 10 minutes |
| 5 | no orphan process | after every job: poll up to **5 s** (`settleMs`) until no process of the run is outside the service process and the service has no child left; then record; at the end the same after the service stopped (it must have exited) | **0** findings | every run |
| 6 | no temp file left | after every job, idle: no bridge job dir, no other file in the run's `tmp` besides the state cache, no file in the store's `tmp/`, `trash/`, `leases/`, `runs/`; at the end the same | **0** findings | every run |
| 7 | caches and the store within their limits | idle samples: state cache at most 4 entries and 512 MiB (the service runs with these limits); store at most 4 entries and 256 MiB of entries (`setLimits`) | 0 findings | every run |
| 8 | every job has its expected outcome, and the service answers after every job | `jobs.jsonl` (section 2.1) | **0** unexpected | every run |
| 9 | per-job time drift | `calc-ref` jobs with a native result: the median job time of the last third <= **1.5 x the median of the first third + 250 ms**; the same for the Workbench side (analyzer total minus engine train, node and EV time); at least 3 jobs in each third | | runs of at least 10 minutes |
| 10 | no skipped job | `jobs.jsonl`: a job that could not run its check (`calc-cached` after a reference that did not train) is SKIPPED | **0** skipped; with a skipped job this rule is not judged, so the run is at best NOT JUDGED, never PASS | every run |

- **Interrupted runs.** A run without its end check (killed) fails rules 5 and 6. Its samples cannot prove that nothing was left behind.
  The trend rules are still judged on the samples taken.
- **Idle floor (information, no rule).** `judgement.json` `memory.idleFloorPerMinute` lists the lowest idle working set / RSS and
  private bytes of each minute of the run (idle periodic and post-job samples). A slow creep of the floor shows there before the growth
  rule sees it.
- **Engine processes** are short-lived, so their numbers are informational (`engineChildren` in `judgement.json`): the largest engine
  process sampled per job kind, the first-third and last-third medians, and the maximum thread count. Their memory is bounded by the
  memory argument of each job.
- **Shared machines.** The time-drift rule compares the run with itself. On a machine shared with other work, the load average in the
  samples shows when other work slowed a third of the run.

## 4. Where the long runs run

| Run | Where | State (this round) |
|---|---|---|
| tests: pure judgement, parsers, `/proc`, and a real 2-minute run | `tests/endurance-0370m65.test.cjs` (the 2-minute run needs the Linux mwcli: `EIGHTMAX_M64_MWCLI` = the pinned 5.35 build, or `EIGHTMAX_M65_MWCLI` + `EIGHTMAX_M65_MWCLI_SHA256`) | run here, see section 5 |
| one 10-minute real run (threads 1, 1024 MiB) | this Linux container (4 CPUs shared with other agents) | run here, see section 5 |
| 1 h local | the main thread, on a quieter machine | NOT RUN here |
| 1 h and 4 h on `windows-latest` | CI: the `endurance` job for the Milestone 6.5 workflow (a matrix of 1h and 4h, the extracted ZIP, the bundled node, artifact upload). Each matrix job first runs a 3-minute smoke run of the tool, which must end NOT JUDGED (exit 5) with every exact check passed, so the Windows path is proven before the long run starts. Its cleanup step also stops a left PowerShell sampler (command line tag `eightmax-endurance-sampler`) | NOT RUN here; the Windows sampler has never run (no Windows here) |
| 8 h | the user's PC: `RUN-0370-MILESTONE6.5-TESTS.cmd` choice D (runner mode `endurance8` of `tools/m65-0370-tests.cjs`: `tools/endurance-0370m65.cjs --duration 8h --out <results>\endurance8`, limit 9 h; exit 0 PASS, 1 FAIL, 3 BLOCKED reported as FAIL, 5 NOT JUDGED reported as NOT RUN with the `judgement.json` `notJudged` list as the reason), or by hand `runtime\node\node.exe tools\endurance-0370m65.cjs --duration 8h --out C:\EightMax-endurance-8h` | NOT RUN |

## 5. Results of this round

The runs ran in this Linux container (4 CPUs, 15.7 GiB, shared with other agents). Threads 1, memory argument 1024 MiB, sample interval
10 s. The files are in `evidence/0.37.0-m65/endurance/`: for each run `judgement.json`, `summary.md`, `run.json`, `status.json`,
`events.jsonl`, `samples.jsonl`, `jobs.jsonl`, `host.log` and the console log, so every run can be judged again with `--judge`.
`run10m-a` and `run10m-b` (2026-12-12) ran with the first version of the tool (commit `fc462c1`); their `jobs.jsonl` and `host.log` were
added in the fix pass from the original run folders (the other files are byte-identical to those originals). Their `judgement.json` is
the one written by `fc462c1`. Judging them again with the fixed tool gives the same verdict (PASS) and the same memory, count, drift,
orphan, temp and limit results, plus the new rule 10 (0 skipped) and the idle-floor information. `run10m-c` (2026-12-13) ran with the
fixed tool.

### 5.1 Tests

`node --test tests/endurance-0370m65.test.cjs` with `EIGHTMAX_M64_MWCLI` = the pinned 5.35 Linux mwcli (`28c32ebe...`, build
`2e68f567199245a4`), fix pass, 2026-12-13: **15 pass, 0 fail, 0 skipped**, 263 s (log: `endurance-test-real-linux-fixpass.log`). The
three real runs: the 2-minute run (every job kind with its expected outcome, no orphan, no temp file, the stop answer read, the sampled
span covering the duration); a run whose harness is killed with SIGKILL during its trainings (within 40 s no process with the run mark
is left and the temp folder is removed by the service watchdog; `--judge` then gives FAIL, interrupted); a run stopped by SIGINT to its
whole process group, as a terminal's Ctrl+C (exit 5 NOT JUDGED for a short run, the service ended with exit code 0 after `stop`, one
`stop-requested` event, every exact check passed). Without an engine variable the file gives 12 pass and 3 skipped, each with its
reason. The first version's log (9 tests) is `endurance-test-real-linux.log`.

The new real tests were checked against the defects they cover: with the service again in the harness's process group and without its
SIGINT handler, the Ctrl+C test fails; with the watchdog's temp-folder removal disabled, the kill test fails (`left: temp true`). The
folder that run left behind was removed by the next run's sweep (`run10m-c` `events.jsonl`: `stale-temp-removed`).

### 5.2 Three 10-minute real runs

Engines: `run10m-a` / `run10m-b`: a copy of the 5.36 Linux mwcli, build `ef359583d4288fdc`, SHA-256 `8f45f9d3...6e8c`; `run10m-c`: a
copy of the 5.36 Linux mwcli taken on 2026-12-13, build `5a3e3ca9760c913f` (the S2 build), SHA-256 `c5d561b3...3227`. All given with
`--engine` and `--engine-sha256`.

| | `run10m-a` | `run10m-b` | `run10m-c` (fixed tool) |
|---|---|---|---|
| verdict / exit | **PASS** / 0 | **PASS** / 0 | **PASS** / 0 |
| sampled span | 601,889 ms | 600,245 ms | 601,421 ms |
| samples (periodic / post-job) | 62 / 485 | 62 / 450 | 62 / 547 |
| jobs (cycles), unexpected, skipped | 485 (38), 0, - | 450 (35), 0, - | 547 (43), 0, 0 |
| service RSS first third -> last third, growth (allowed), slope | 125.8 -> 120.3 MB, -5.5 MB (95.4), -0.826 MB/min | 124.3 -> 136.2 MB, 11.9 MB (95.1), 1.657 MB/min (SE 0.764) | 124.1 -> 130.4 MB, 6.3 MB (95), 0.171 MB/min (SE 0.331) |
| service private bytes growth (allowed), slope | -5.8 MB (83.9), -0.906 MB/min | 9.9 MB (83.5), 1.475 MB/min | 6.8 MB (84.3), 0.289 MB/min |
| idle fds / threads (first third -> last third, max) | 22 -> 22, 22 / 11 -> 11 | 22 -> 22, 27 / 11 -> 11 | 22.1 -> 22, 28 / 11 -> 11 |
| orphan / temp / limit findings | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| state cache / store at the end | 4 entries, 53 MB / 0 entries | 4 entries, 61 MB / 1 entry, 10.8 MB | 4 entries, 35 MB / 0 entries |
| calc-ref median total, first -> last third (limit) | 1831 -> 1621.3 ms (2996.5) | 2083.5 -> 2050 ms (3375.2) | 1828.6 -> 1827.1 ms (2992.9) |
| calc-ref Workbench side (limit) | 21 -> 21.9 ms (281.6) | 28.7 -> 19.5 ms (293.1) | 29.3 -> 23.5 ms (294) |
| largest engine process sampled | 166.2 MB (calc-budget) | 106.7 MB (calc-budget) | 109.1 MB (calc-budget) |
| end: service stop answer / exit | (`service-process-ended`, a harness race, fixed) / 0 | (same) / 0 | `stopped` / 0 |
| temp root removed at the end | yes | yes | yes |

The fd maximum of 27 / 28 is an idle post-job probe right after a `calc-memory` job (7 of 42 such probes in `run10m-c`, 4 of 35 in
`run10m-b`, 23 to 28 fds); the next probes are back at 22. It is bounded, not growing.

`run10m-a` ran with the budget ladder on record 0, action 5; there that decision always answered `no-strategy-row` (a legitimate
refusal, so expected, but it did not raise the budget of a real calculation). The ladder was then moved to record 2, action 4
(section 2): every `calc-budget` job of `run10m-b` (35) and `run10m-c` (42) gave a native result (5k to 80k deals). In every run every
`engine-restart` job recorded `select:not-tried` (development override, section 2.1).

### 5.3 Leak check (task c)

No rule was close to failing: the largest growth is 11.9 MB of 95.1 allowed and the largest slope 1.657 MB/min of 2 (`run10m-b`). The
positive slopes were investigated rather than accepted:

- Lowest idle RSS per minute (`memory.idleFloorPerMinute`; minute 0 includes the start): `run10m-b` minutes 4 to 10: 131.6, 131.6,
  131.7, 131.8, 132.0, 132.0, 132.1 MB (one rise between minutes 1 and 4, 123.9 -> 131.6, then level). `run10m-c` minutes 1 to 10:
  118.9, 122.9, 123.1, 123.8, 124.0, 128.1, 128.0, 128.1, 128.1, 130.5 MB: steps, then plateaus. `run10m-a` fell from 124.0 to 95.8 MB at
  minute 5 (a garbage collection) and was 125.7 MB at the end. Over minutes 1 to 9 the floor rose by about 0.2 MB/min (`run10m-b`) to
  1.2 MB/min (`run10m-c`); at 1.2 MB/min an 8 h run would rise about 190 MB between its thirds, above the allowed ~95 MB, so the 1 h
  and longer runs are the check that decides it. A likely cause of the steps, not proven, is the V8 heap growing in steps while the
  service's kept jobs (results of up to 80k-deal calculations) are replaced.
- Code review of the long-lived collections: the service keeps at most `jobsKept` (20) jobs, each with at most 200 progress entries.
  The runner's `live` map loses a run in `finish()` for every outcome (completed, paused, stopped, cancelled). The store's `held`
  lease counts are deleted at zero. The engine manager's identity cache is keyed by engine id (at most the number of engines). The
  bridge has no module-level collection. fds and threads were constant in every run.
- Result: **no leak confirmed**, so no service, bridge, store or runner code was changed. The 1 h local run and the CI 1 h / 4 h runs,
  NOT RUN here, are the next check of the idle floor.

### 5.4 Not run here

The Windows sampler (PowerShell `Get-CimInstance Win32_Process`, the console-host handling, the sampler's own exit when the harness is
gone, nvidia-smi) has been tested only on canned output and by reading the script; Windows Ctrl+C isolation is NOT RUN. The CI job
runs a 3-minute smoke run first on `windows-latest` (section 4). The 1 h local run, the CI 1 h / 4 h `windows-latest` job and the 8 h PC
run are **NOT RUN**.
