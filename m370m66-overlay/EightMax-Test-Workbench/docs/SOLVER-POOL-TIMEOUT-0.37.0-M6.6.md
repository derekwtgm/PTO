# 0.37.0 Milestone 6.6 - the solver-pool failure under load, and why the file hung (package SP, priority P1)

Observed (before this package): in a full local suite run (`--test-concurrency=2`) while another agent's endurance run loaded the CPUs,
the subtest "a factory that fails to initialise is reported, not hidden" of `tests/solver-pool.test.cjs` FAILED, and the file then
hung until the 1,800,000 ms file timeout (one test cancelled). Run alone 3 times the file passed 8/8. On CI round 3,
`tests/input-driver-035.test.cjs` (Windows) showed a similar pattern: the first request timed out at 8 s, then the file hung 1800 s.
`src/solver-pool.js`, `src/solver-worker.js`, `tools/solver-factory.cjs` and the test were unchanged since 6.4.

Result: both are real defects, not a wall-clock bound that load breaks. Nothing was relaxed: no assertion, timeout or bound changed.

## 1. The solver pool (`src/solver-pool.js`)

### 1.1 Cause of the failure: a race between the initialisation failure, the worker's exit and the respawn

A worker whose factory cannot be loaded posts `{type:'initError'}` (`src/solver-worker.js`) and then ends normally (exit code 0).
The 6.5 pool handled the two events independently:

- `message initError`: stored `w.initError` on the worker RECORD and resolved its ready promise;
- `exit`: the worker was not marked dead, so the normal exit was counted as a crash, and `die()` put a NEW worker record into
  `this.workers[slot]` (a respawn).

`ready()` awaited the ready promises and only THEN searched `this.workers` for a record with `initError`. Node delivers the two events
in separate turns when the main thread is idle, so `ready()` ran before the respawn and found the error. When the main thread is busy
while the worker fails (a loaded machine, another test in the same process), Node delivers `message` and `exit` from ONE native
callback, with no microtask in between (event-order probe below). The respawn then happens before `ready()` continues, `ready()`
reads the fresh record, finds no `initError` and RESOLVES. `assert.rejects` reports "Missing expected rejection."

Event-order probe (`evidence/0.37.0-m66/solver-pool-timeout/order-probe.cjs.txt`, output in `probes.txt`), Node 22.23.5:

```
main thread idle : message -> microtask-after-message -> exit
main thread busy : message -> exit -> microtask-after-message
```

### 1.2 Cause of the hang: an endless respawn loop that the test never stopped

The respawned worker loads the same missing factory, fails, exits, is respawned again, and so on (about 43 respawns per second here,
`probes.txt`, loop probe). The test called `p.close()` only AFTER `assert.rejects`; when the assertion failed, `close()` never ran, the
respawn loop kept live worker threads in the process, and `node --test` waited for the file until its 1,800,000 ms timeout. The same
loop also runs between the failure and `close()` in a passing run (1 respawn in a typical passing run, counted as a crash).

Two smaller defects of the same kind, found reading the code, fixed with the same change:

- a worker that died before it became ready without posting `initError` (e.g. `process.exit` in the factory) was respawned, and its
  OLD ready promise was never settled: `ready()` waited forever;
- `close()` answered queued jobs but not running ones; a running job's timer (up to `jobTimeoutMs`, 30 s by default) stayed armed
  until the terminated worker's exit arrived.

### 1.3 Fix (product)

- An initialisation failure (an `initError` message, or the worker ending/crashing before `ready`) of the FIRST worker of a slot is
  recorded on the POOL (`this.initError`, `stats.initFailures`), the worker is terminated and NOT respawned (respawning a deterministic
  failure only loops).
- A REPLACEMENT worker (spawned after a crash, a job timeout or a stale kill of a worker that WAS ready) that fails before it is ready
  is respawned up to `replacementInitRetries` consecutive times (option, default 2; the count of a slot is reset when one of its
  workers becomes ready). Only after that bound does the slot count as failed: the pool records `initError`, `ready()` rejects from
  then on (not every slot can be ready), the remaining ready workers keep serving `decide()`, and `info().alive` (new) reports the
  workers still alive while `info().size` stays the configured number of slots. Without the retry (the first version of this fix,
  review finding 1) a single transient pre-ready failure of a replacement shrank the pool for good, and with `size: 1` turned it
  into a permanent error source; with an unbounded retry a deterministic failure would loop as in 6.5.
- `stats.crashes` counts only workers that had become ready; a worker that ends before `ready` (with or without an `initError`
  message) is counted once, in `stats.initFailures` only (review finding 2: the first version counted an exit without `initError` in
  both).
- `ready()` loops over the CURRENT records: it rejects with "Worker failed to initialise: ..." when the pool has an initialisation
  failure, rejects when the pool was closed, and returns only when every current worker is ready. Every path that ends a worker settles
  its ready promise, so `ready()` cannot hang.
- `decide()` answers at once with an error when every worker failed to initialise, and the jobs queued before the failure are answered
  with that error (they waited forever before).
- `close()` marks the workers dead first (their exits are not counted as crashes), answers running jobs `cancelled` / "Pool closed" and
  clears their timers. A crash of a READY worker is unchanged: its job fails and the worker is respawned (`stats.crashes`, `respawns`).
- `Worker` is injectable (`options.Worker`) so the tests can produce the event orders deterministically.

### 1.4 Fix (test) - `tests/solver-pool.test.cjs`

The failing-factory test closes the pool in `finally`, and in every test `await p.ready()` moved inside the `try` whose `finally`
closes the pool. The assertions and the wall-clock bounds (`wall < 700`, `< 1500`) are unchanged
(`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, package SP).

### 1.5 Regression tests - `tests/solver-pool-race-0370m66.test.cjs` (6 tests, deterministic, no load)

1. `initError` and `exit` in the SAME turn (fake worker): `ready()` rejects, no replacement worker, `respawns` 0, `crashes` 0.
2. `initError` first, `exit` later (2 workers): rejects, no respawn.
3. exit during initialisation without `initError`: rejects ("Worker exited with code 7 during initialisation"), no respawn, no hang.
4. a job queued before the failure and a job submitted after it are answered with the error (no promise left pending).
5. `close()` settles a pending `ready()`, answers a running job (600 s timer) `cancelled`, does not count its exits as crashes; a crash
   of a ready worker is still respawned.
6. real worker threads: a missing factory while the main thread is busy for 400 ms: `ready()` rejects, 0 respawns, 0 crashes after 300 ms.
7. (review finding 1) size 2: a ready worker crashes, its replacement exits with code 134 before it is ready: the slot is respawned,
   `ready()` resolves, `alive` 2, `crashes` 1, `initFailures` 1, and the pool answers a job.
8. (review finding 1) the replacement and both retries fail (`initError` + `exit` in one turn): exactly 5 workers were made, no more;
   `ready()` rejects; `alive` 1; the other worker still answers a job.
9. (review finding 1) `replacementInitRetries: 1`, size 1, three rounds of crash + one failed replacement + a ready retry: the count is
   reset each time, the pool stays usable (`crashes` 3, `initFailures` 3, `respawns` 6).

Test 3 also asserts `crashes` 0 and `initFailures` 1 (review finding 2). On the pool of the first SP commit (713144e) tests 3, 7, 8 and 9
fail and 1, 2, 4, 5, 6 pass (`race-tests-on-713144e.tap`).

Every waiting promise in these tests is bounded by an unref'd timer, so a regression fails instead of hanging.

On the 6.5 pool (with only the injection line added so the fake worker can be used) the 6-test version of the file FAILS: test 1 "Missing expected
rejection." (the observed failure), tests 2-6 never settle and are cancelled (`race-tests-old-pool-injected.tap`: 1 fail, 5 cancelled,
0 pass). An earlier run of the same file on the unmodified 6.5 pool (`race-tests-unmodified-old-pool.tap`; fake workers ignored, real workers used) was killed by its 120 s
`timeout` (exit 124): the respawn loop again. With the fix: 6/6 pass.

## 2. The input driver tests (`tests/input-driver-035.test.cjs` and four other driver test files)

Same pattern, from the code (no Mono on this machine: the 34 driver tests of these five files that need the driver SKIP here; CI round 3 logs were not available
to this package, the analysis follows the facts given and the code):

- "driver: wrong token is refused ..." spawned the driver and had NO cleanup at all: when its first request (`status`, 8,000 ms
  timeout) timed out, the assertion threw, and nothing ended the driver. The driver (`desktop/input/Driver.cs`) reads stdin until EOF
  and its parent watchdog (`--parent-pid`) ends it only when the test process ends: its stdio pipes kept the Node event loop alive and
  the file hung until the runner's file timeout. That is exactly the CI round 3 sequence (8 s, then 1800 s).
- `open()` (in `input-driver-035`, `input-driver-0362m40`, `input-safety-0370m6`, `press-trace-0370m61`, `raise-modes-0370m62`)
  awaited `hello()` (and `arm`, `register-target`) before returning the object whose `close` the test's `finally` calls: a failed
  setup left the driver running in the same way.
- `DriverSession.close()` (`src/windows-input-driver.js`) asks for `shutdown` (3 s) and then only ends stdin. A driver that does not
  end on stdin EOF (hung, or still starting) stays alive (`driver-old-cleanup-probe.txt`: 10 s after `close()` the process is still
  running and keeps the probe alive).

Fix (tests only): `tests/driver-close-0370m66.cjs` `closeDriver(s, t)` = `DriverSession.close()`, wait up to 2 s for the exit, then
`SIGKILL` and wait up to 2 s (unref'd timers, never rejects). The wrong-token test runs in `try/finally closeDriver`; every `open()`
ends the driver when its setup throws; every `close` the tests call is `closeDriver`. No assertion or timeout changed. The 8,000 ms
first-request timeout itself is a fixed wall-clock bound; when it fails under load the file now fails fast with that message instead
of hanging. Whether a Windows CI runner can need more than 8 s to start the driver is not established here (no log available).

`src/windows-input-driver.js` is NOT changed: it is an input module bundled into `START.html`, and Milestone 6.6 changes no input
module. OPEN (product, for a later decision): `spawnTransport.close()` does not end a driver that ignores stdin EOF; the tools that
spawn the driver (`tools/input-acceptance-035.cjs`, `tools/motion-validation-040.cjs`) have the same exposure.

Regression tests - `tests/input-driver-close-0370m66.test.cjs` (2 tests, no Mono, no Windows, no load; the "driver" is a Node child
process started through the unchanged `spawnTransport`):
1. a driver that never answers and ignores stdin EOF: the first request times out, `closeDriver` kills it, the pid is gone;
2. a driver that ends on stdin EOF is not killed; a second cleanup after the exit is immediate; a later request is `driver-exited`.

## 3. Evidence (`evidence/0.37.0-m66/solver-pool-timeout/`)

Machine: this Linux container, Node 22.23.5, 4 CPUs, shared with another agent. Load = `sh` busy loops pinned with `taskset`.

| Run | Tree | Result | File |
|---|---|---|---|
| whole file, 3 burners + file on CPU 0, 6 attempts | 6.5 pool and test | 6 x 8/8 pass (not reproduced) | `before-load-attempts.txt` |
| whole file, 4 burners + file on CPUs 0-1, 4 attempts | 6.5 | 4 x 8/8 pass (not reproduced) | `before-load-attempts.txt` |
| the subtest alone, 4 burners + file on CPUs 0-1, 150 runs, `timeout 20` | 6.5 | **6 of 150 FAILED "Missing expected rejection." and then hung until the 20 s timeout (exit 124)**; 144 pass | `before-load-attempts.txt`, `before-run16-fail-hang.tap` |
| the same 150 runs | fixed | 150 of 150 pass | `after-load-series3.txt` |
| series 4 (review finding 4: in series 3 the failure message was captured for run 16 only; runs 24, 36, 47, 49, 125 have only rc=124): the same subtest, load and timeout, 150 runs, every run's TAP kept | 6.5 | **12 of 150 rc=124, and the TAP of each of the 12 has "not ok 1 - a factory that fails to initialise ..." with "Missing expected rejection."**; 138 pass; no other outcome | `before-load-series4.txt`, `before-series4-failed-runs.tap` |
| series 4, the same 150 runs | fixed (this commit) | 150 of 150 pass, 0 other outcomes | `after-load-series4.txt` |
| race probe, 200 pools under the same load | 6.5 / fixed | 2 of 200 `ready()` resolved (bug) / 0 of 200 | `probes.txt` |
| race probe, main thread busy 300 ms, 20 pools | 6.5 / fixed | 20 of 20 resolved (bug) / 0 of 20 | `probes.txt` |
| regression file `tests/solver-pool-race-0370m66.test.cjs` | 6.5 pool + injection line | 0 pass, 1 fail, 5 cancelled | `race-tests-old-pool-injected.tap` |
| whole file, 8 burners + file on CPU 0, 5 attempts | fixed | 5 x 8/8 pass (about 26 s each; the wall-clock bounds held) | `after-heavy-load.txt` |

The repeated runs of the affected files after the final change and the full suite are in section 4.

## 4. Test runs after the change

All on this machine (Node 22.23.5, 4 CPUs shared with another agent), files in `evidence/0.37.0-m66/solver-pool-timeout/`.

Runs on the review fix pass tree (this commit; the race file has 9 tests):

| Run | Result | File |
|---|---|---|
| `solver-pool` + `solver-pool-race-0370m66`, `--test-concurrency=2`, CPUs 2-3, 20 runs (series 4 burners on CPUs 0-1 at the same time) | 20 of 20: tests 17, pass 17, fail 0, cancelled 0, skipped 0 | `fixpass-repeats.txt` |
| the 8 affected files, `--test-concurrency=2`, 20 runs, no burners of this package | 20 of 20: tests 59, pass 25, fail 0, cancelled 0, skipped 34 (the driver tests: no Mono here) | `fixpass-repeats.txt`, `fixpass-affected-last-run.tap` |
| full unit suite `node --test --test-concurrency=2 --test-timeout=1800000 tests/*.test.cjs`, no real-engine variable set | exit 0: tests 2095, pass 1921, fail 0, cancelled 0, skipped 174 (the same 174 skips as on 713144e: none in the new files of this package; 34 are the Mono driver tests) | `fixpass-full-suite-summary.txt`, `fixpass-full-suite.tap.gz` |

Runs on the first SP commit (713144e; the race file had 6 tests):

| Run | Result | File |
|---|---|---|
| the 8 affected files (`solver-pool`, `solver-pool-race-0370m66`, `input-driver-close-0370m66` and the five driver test files), `--test-concurrency=2`, 20 runs, unloaded | 20 of 20: tests 56, pass 22, fail 0, cancelled 0, skipped 34 (the driver tests: no Mono here) | `after-repeats.txt`, `after-affected-last-run.tap` |
| `solver-pool`, `solver-pool-race-0370m66`, `input-driver-close-0370m66`, `input-driver-035`, 30 runs under load (4 burners + the run on CPUs 0-1) | 30 of 30: tests 25, pass 18, fail 0, cancelled 0, skipped 7 | `after-repeats.txt` |
| full unit suite `node --test --test-concurrency=2 --test-timeout=1800000 tests/*.test.cjs` (240 files), no real-engine variable set | tests 2092, pass 1918, fail 0, cancelled 0, skipped 174 (none in the NEW files of this package; 34 of them are the Mono driver tests in the five driver test files this package changed) | `full-suite-summary.txt`, `full-suite.tap.gz` |

Skips are not passes: the 34 driver tests did not run here (no Mono); their cleanup change is exercised on Windows CI and by
`tests/input-driver-close-0370m66.test.cjs` here.

## 5. Open

Scope: this package fixes the solver-pool initialisation race and the hang after failure, and the driver tests' cleanup. It does NOT
address the design's P1 "timeout race" of `killTree` / `runProcess` (m66-design.md section 5, item 2: leftover pids, 360-run stress),
which is assigned to package W1; do not count this package as closing that item.

- The driver tests' change has not run against the real driver here (no Mono, no Windows); it must be confirmed on Windows CI.
- `src/windows-input-driver.js` `spawnTransport.close()` still does not end a driver that ignores stdin EOF (product; an input module,
  not changed in Milestone 6.6). Tools that spawn the driver should end it the same way, or the transport should, in a later milestone.
- Whether 8,000 ms can be too short for the first driver request on a loaded Windows runner is not established (no CI log here). If it
  is, that test fails (now fast) with "No reply from the input driver within 8000 ms"; the bound is not raised.
- The two wall-clock bounds of `tests/solver-pool.test.cjs` (`wall < 700` for three overlapping 300 ms jobs, `< 1500` for the
  runaway test) held in every run here, also with 8 burners on one CPU (`after-heavy-load.txt`); the burn jobs are wall-clock loops,
  so CPU starvation lengthens them little. They are unchanged.
