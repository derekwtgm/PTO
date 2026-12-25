# Tables of the regression run

Written by `tests/regression/run.js`. The same numbers are in `results.json`.

## The modules of the engine

| Module | Bytes | SHA-256 | Same bytes in the 6.6 release and in the app |
| --- | --- | --- | --- |
| `engine.js` | 16768 | `ccfaa5af2be47ec1df970055b7adf3d4a07fddf0b05dc9ee21aba3421d12cbdb` | yes |
| `game-format.js` | 37118 | `a8e07e5a279353ff8b4675f2f6dc2edfbc3c376947573189a9bf05e4872655bc` | yes |
| `hand-ledger.js` | 28848 | `1b57e355cdafb90e5f8bdae2da2cdd58c3cf4f5f2a0c717e17f559e0c865bb3c` | yes |
| `position-map.js` | 12225 | `608e65062fb246d19f29a5eff4cf8544acfb90dab50707a2a85399701a248e23` | yes |
| `sim-audit.js` | 31038 | `661f138990cef48bda9ca7fb1568d1ed2bda351774ff84485ebc332f3da28625` | yes |
| `sim-cash.js` | 36229 | `baf9d94bf9611489b1e39669f1586fdce8aa2fb0d1a1d6238bf6ae5aaa18bf7f` | yes |
| `sim-tournament.js` | 44276 | `7af321ae1185e129b3a97cc72a8dedd868be16473aaf44d29e4e77112a089848` | yes |
| `tournament-structure.js` | 26583 | `11163ef4cdbf91820b2015d52e24c6c859281f92d538902c80555955f92b203f` | yes |

## Old tests, unchanged

Command for each file, started in a copy of the 6.6 folder: `node --test --test-reporter=tap tests/<file>`

- 6.6: with the modules of the 6.6 release, on Linux
- App: with the modules of `app/engine`, on Linux
- App, Wine: with the modules of `app/engine` and the shipped Windows Node.js, under Wine

On Linux the tests had no network, only the loopback address of the computer.

Each cell: passed / failed / skipped, exit code, seconds.

| Test file | Modules it uses | 6.6 | App | App, Wine |
| --- | --- | --- | --- | --- |
| `capture-029.test.cjs` | engine, hand-ledger | 3 / 0 / 1, exit 0, 0.3 s | 3 / 0 / 1, exit 0, 0.3 s | 3 / 0 / 1, exit 0, 1.5 s |
| `capture-manager.test.cjs` | engine, hand-ledger | 11 / 0 / 0, exit 0, 0.7 s | 11 / 0 / 0, exit 0, 0.8 s | 11 / 0 / 0, exit 0, 2.4 s |
| `core.test.cjs` | engine | 1 / 0 / 0, exit 0, 9.1 s | 1 / 0 / 0, exit 0, 9.5 s | 1 / 0 / 0, exit 0, 12.1 s |
| `engine-compat-0370m4.test.cjs` | game-format, position-map | 9 / 0 / 0, exit 0, 0.2 s | 9 / 0 / 0, exit 0, 0.3 s | 9 / 0 / 0, exit 0, 1.2 s |
| `engine-separation-0370m1.test.cjs` | game-format, position-map | 7 / 0 / 0, exit 0, 0.9 s | 7 / 0 / 0, exit 0, 0.9 s | 7 / 0 / 0, exit 0, 2.5 s |
| `ev-two-stage-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 18 / 0 / 1, exit 0, 4.5 s | 18 / 0 / 1, exit 0, 4.7 s | 12 / 0 / 7, exit 0, 1.1 s |
| `execution-adapters.test.cjs` | engine, hand-ledger | 6 / 0 / 0, exit 0, 0.3 s | 6 / 0 / 0, exit 0, 0.2 s | 6 / 0 / 0, exit 0, 0.9 s |
| `executor-024.test.cjs` | engine, hand-ledger | 8 / 0 / 0, exit 0, 0.3 s | 8 / 0 / 0, exit 0, 0.3 s | 8 / 0 / 0, exit 0, 0.9 s |
| `game-format-0370m1.test.cjs` | game-format | 10 / 0 / 0, exit 0, 0.3 s | 10 / 0 / 0, exit 0, 0.2 s | 10 / 0 / 0, exit 0, 0.5 s |
| `game-state-0370m1.test.cjs` | engine, game-format, hand-ledger, position-map | 7 / 0 / 0, exit 0, 0.9 s | 7 / 0 / 0, exit 0, 1 s | 7 / 0 / 0, exit 0, 1.6 s |
| `hand-ledger.test.cjs` | engine, hand-ledger | 9 / 0 / 0, exit 0, 1.6 s | 9 / 0 / 0, exit 0, 1 s | 9 / 0 / 0, exit 0, 1.8 s |
| `hand-state.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 0.9 s | 10 / 0 / 0, exit 0, 1.1 s | 10 / 0 / 0, exit 0, 1.6 s |
| `hand-tracker.test.cjs` | engine, hand-ledger | 12 / 0 / 0, exit 0, 0.5 s | 12 / 0 / 0, exit 0, 0.7 s | 12 / 0 / 0, exit 0, 1.6 s |
| `icm-0370m5.test.cjs` | engine | 6 / 0 / 0, exit 0, 0.5 s | 6 / 0 / 0, exit 0, 0.6 s | 6 / 0 / 0, exit 0, 1.7 s |
| `isolation-0370m4.test.cjs` | game-format, position-map | 5 / 0 / 0, exit 0, 0.3 s | 5 / 0 / 0, exit 0, 0.3 s | 5 / 0 / 0, exit 0, 1.4 s |
| `isolation-0370m65.test.cjs` | game-format, position-map | 6 / 0 / 0, exit 0, 0.8 s | 6 / 0 / 0, exit 0, 0.7 s | 6 / 0 / 0, exit 0, 7.2 s |
| `late-frame-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 2.4 s | 3 / 0 / 0, exit 0, 2.9 s | 3 / 0 / 0, exit 0, 4.2 s |
| `library-routing-0361.test.cjs` | engine, hand-ledger | 3 / 0 / 0, exit 0, 0.2 s | 3 / 0 / 0, exit 0, 0.2 s | 2 / 0 / 1, exit 0, 0.9 s |
| `platform-profile.test.cjs` | engine, hand-ledger | 8 / 0 / 0, exit 0, 0.8 s | 8 / 0 / 0, exit 0, 0.5 s | 8 / 0 / 0, exit 0, 1.7 s |
| `positions-0370m1.test.cjs` | engine, game-format, hand-ledger, position-map | 11 / 0 / 0, exit 0, 0.2 s | 11 / 0 / 0, exit 0, 0.2 s | 11 / 0 / 0, exit 0, 1 s |
| `preflop.test.cjs` | engine | 10 / 0 / 0, exit 0, 0.5 s | 10 / 0 / 0, exit 0, 0.4 s | 10 / 0 / 0, exit 0, 1.3 s |
| `release-031.test.cjs` | engine | 6 / 0 / 0, exit 0, 1.3 s | 6 / 0 / 0, exit 0, 1.8 s | 5 / 0 / 1, exit 0, 1 s |
| `release-033.test.cjs` | engine | 5 / 0 / 1, exit 0, 1.3 s | 5 / 0 / 1, exit 0, 1.1 s | 5 / 0 / 1, exit 0, 9.8 s |
| `release-0370m1.test.cjs` | engine | 5 / 0 / 0, exit 0, 1 s | 5 / 0 / 0, exit 0, 1.1 s | 5 / 0 / 0, exit 0, 2.4 s |
| `release-0370m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 3.2 s | 8 / 0 / 0, exit 0, 2.5 s | 7 / 0 / 1, exit 0, 13 s |
| `release-0370m4.test.cjs` | game-format, position-map | 7 / 0 / 0, exit 0, 1.8 s | 7 / 0 / 0, exit 0, 1.9 s | 6 / 0 / 1, exit 0, 15.3 s |
| `release-0370m5.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 9 / 0 / 0, exit 0, 2.3 s | 9 / 0 / 0, exit 0, 2.3 s | 7 / 0 / 2, exit 0, 14.1 s |
| `release-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 2.2 s | 11 / 0 / 0, exit 0, 2.4 s | 10 / 0 / 1, exit 0, 12.4 s |
| `release-0370m61.test.cjs` | engine | 7 / 0 / 0, exit 0, 0.7 s | 7 / 0 / 0, exit 0, 0.7 s | 7 / 0 / 0, exit 0, 1.6 s |
| `release-0370m62.test.cjs` | engine | 8 / 0 / 0, exit 0, 0.6 s | 8 / 0 / 0, exit 0, 0.7 s | 8 / 0 / 0, exit 0, 1.8 s |
| `release-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 0.7 s | 8 / 0 / 0, exit 0, 0.8 s | 8 / 0 / 0, exit 0, 2.2 s |
| `release-consistency.test.cjs` | engine | 6 / 0 / 0, exit 0, 2 s | 6 / 0 / 0, exit 0, 2 s | 5 / 0 / 1, exit 0, 1.2 s |
| `reliability-0361.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 6 / 0 / 0, exit 0, 0.7 s | 6 / 0 / 0, exit 0, 1 s | 6 / 0 / 0, exit 0, 1.2 s |
| `review-session.test.cjs` | engine | 23 / 0 / 0, exit 0, 1.4 s | 23 / 0 / 0, exit 0, 1.5 s | 23 / 0 / 0, exit 0, 2.6 s |
| `round.test.cjs` | engine | 10 / 0 / 0, exit 0, 0.3 s | 10 / 0 / 0, exit 0, 0.5 s | 10 / 0 / 0, exit 0, 1.2 s |
| `session.test.cjs` | engine | 5 / 0 / 0, exit 0, 1.5 s | 5 / 0 / 0, exit 0, 1.8 s | 5 / 0 / 0, exit 0, 2.4 s |
| `settlement.test.cjs` | engine | 20 / 0 / 0, exit 0, 0.9 s | 20 / 0 / 0, exit 0, 0.6 s | 20 / 0 / 0, exit 0, 1.3 s |
| `sim-tournament-0370m2.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 2.2 s | 11 / 0 / 0, exit 0, 1.8 s | 11 / 0 / 0, exit 0, 2.8 s |
| `simulator-decision-036.test.cjs` | engine, hand-ledger | 3 / 0 / 0, exit 0, 0.4 s | 3 / 0 / 0, exit 0, 0.2 s | 3 / 0 / 0, exit 0, 1.1 s |
| `solver-029.test.cjs` | engine, hand-ledger | 4 / 0 / 0, exit 0, 2.3 s | 4 / 0 / 0, exit 0, 1.9 s | 4 / 0 / 0, exit 0, 2.9 s |
| `solver-analysis-ui-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 1, exit 0, 3.1 s | 5 / 0 / 1, exit 0, 3.1 s | 3 / 0 / 3, exit 0, 4.2 s |
| `solver-interface-0370m4.test.cjs` | game-format, position-map | 7 / 0 / 0, exit 0, 0.5 s | 7 / 0 / 0, exit 0, 0.3 s | 7 / 0 / 0, exit 0, 1.7 s |
| `tournament-0362m3.test.cjs` | engine, hand-ledger | 16 / 0 / 0, exit 0, 2.7 s | 16 / 0 / 0, exit 0, 2.6 s | 16 / 0 / 0, exit 0, 4.1 s |
| `tournament-session-0370m5.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 1.7 s | 11 / 0 / 0, exit 0, 1.8 s | 11 / 0 / 0, exit 0, 2.1 s |
| `tournament-structure-0370m5.test.cjs` | tournament-structure | 7 / 0 / 0, exit 0, 0.3 s | 7 / 0 / 0, exit 0, 0.3 s | 7 / 0 / 0, exit 0, 1.2 s |
| `tournament-ui-0370m5.test.cjs` | tournament-structure | 1 / 0 / 0, exit 0, 1.8 s | 1 / 0 / 0, exit 0, 2.1 s | 0 / 0 / 1, exit 0, 1 s |
| `ui-logic.test.cjs` | engine | 1 / 0 / 0, exit 0, 0.4 s | 1 / 0 / 0, exit 0, 0.2 s | 1 / 0 / 0, exit 0, 1.1 s |
| `wgc-027.test.cjs` | engine | 6 / 0 / 2, exit 0, 0.2 s | 6 / 0 / 2, exit 0, 0.3 s | 6 / 0 / 2, exit 0, 1.3 s |
| `wgc-028.test.cjs` | engine | 6 / 0 / 0, exit 0, 0.5 s | 6 / 0 / 0, exit 0, 0.3 s | 6 / 0 / 0, exit 0, 0.9 s |
| **Total** |  | **385 / 0 / 6**, 49 of 49 files, 64 s | **385 / 0 / 6**, 49 of 49 files, 64 s | **368 / 0 / 23**, 49 of 49 files, 157 s |

49 of these 49 files run at least one of these modules.

Test files in which every single test ended the same way with the 6.6 modules and with the modules of the app: 49 of 49.

### Failed tests

None.

### Skipped tests (a skipped test did not run: it is not a pass)

| Test file | Test | Reason given by the test | Run |
| --- | --- | --- | --- |
| `capture-029.test.cjs` | host keeps ONE helper session per window: newest frame served, unchanged content marked not fresh, sessions end and leave no process | Mono not installed | 6.6; App; App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV REAL 5.37: the linked flop decision first-in-CO action 8 with policy auto = averageThenCurrent (2 threads, 20,000 deals per stage): shares recorded, runs never pooled | EIGHTMAX_M66_MWCLI_537 (a Linux 5.37 mwcli) not set | 6.6; App; App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): auto = averageThenCurrent; stage 1 FAIL -> second run 87,292 samples seed 8 PASS, judged alone; fallbackByAction everywhere | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): two identical analyses give the identical STABLE result (EV run times and output hashes are measurements) | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): the engine maximum below the needed N -> no second run, ev-ci95 FAIL records the needed N | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): a failed or partial second run -> the stage-1 FAIL stands | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.36 profile): auto = average (labelled), cap 2,000,000; explicit averageThenCurrent refused before any engine run | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked: evTwoStage false and evPolicy average = the 6.5 one-run EV (the recorded 6.5 request bytes replay on fake-mw-chain.sh) | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `library-routing-0361.test.cjs` | native engine probe reports actual startup failure on non-Windows | (none given) | App, Wine |
| `release-031.test.cjs` | range calculator works in a real browser without the desktop host | Playwright not installed | App, Wine |
| `release-033.test.cjs` | strategy-library ranges command runs end to end and writes ranges-latest.json beside the library (0.33 Windows CI regression) | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App; App, Wine |
| `release-0370m3.test.cjs` | runner: the windows part is reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m4.test.cjs` | runner: the windows part is reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m5.test.cjs` | runner: the windows part is reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m5.test.cjs` | the real-window session tool reports NOT RUN off Windows and never a pass | runs for real on Windows | App, Wine |
| `release-0370m6.test.cjs` | runner: the real-window parts are reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-consistency.test.cjs` | standalone START.html is exactly what tools/build.py produces from the sources | NOT RUN: no Python 3 on this machine (tools/build.py runs on the build machine; this check runs in the development suite and the dev CI) | App, Wine |
| `solver-analysis-ui-0370m65.test.cjs` | M6.5 U real engines in the browser (3840 x 2160 at 125 %): engines, hardware, pause / resume, result, linked stages, heads-up (by capabilities), store, select / roll back, compare, cancel, export | needs EIGHTMAX_M64_MWCLI (pinned Linux 5.35 mwcli) and EIGHTMAX_M65_MWCLI_536 / EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli) | 6.6; App; App, Wine |
| `solver-analysis-ui-0370m65.test.cjs` | M6.5 U endpoints (fake engines): token, compatibility with a rejected engine, hardware and GPU, run checks, heads-up DCFR refusal, one run at a time | the fake engines are /bin/sh scripts (Linux) | App, Wine |
| `solver-analysis-ui-0370m65.test.cjs` | M6.5 U one engine run at a time (fake engine whose training never ends): 409 for analyze, select, rollback, runs and hardware in both directions | the fake engines are /bin/sh scripts (Linux) | App, Wine |
| `tournament-ui-0370m5.test.cjs` | Tournament structure and ICM: presets, levels, payouts, preset files, ICM equities; offline | needs Playwright and START.html | App, Wine |
| `wgc-027.test.cjs` | the helper source compiles for win-x64 (cross-compiled; needs the .NET 8 SDK) | .NET SDK not installed: WGC compilation NOT verified in this run | 6.6; App; App, Wine |
| `wgc-027.test.cjs` | the PNG writer used by the helper is bit-exact (CRC-32 and every pixel verified here) | .NET SDK not installed | 6.6; App; App, Wine |

## Tournament campaign of the release

Command: `node tools/tournament-campaign-0370m5.cjs --per-format 1000`. A script plays complete tournaments with six and with eight seats, and the independent rule check looks at every hand: 2000 tournaments, 41144 hands, 0 problems.

| Run | Exit code | Seconds |
| --- | --- | --- |
| 6.6 | 0 | 21.7 |
| App | 0 | 22.1 |
| App, Wine | 0 | 23.2 |

| Compared | Values | Of these, numbers | Exactly equal | Largest difference |
| --- | --- | --- | --- | --- |
| Modules of 6.6 and of the app | 120 | 120 | 120 | 0 |
| Modules of the app: Linux and Windows Node.js under Wine | 120 | 120 | 120 | 0 |
| Modules of the app and the totals published with the release | 14 | 14 | 14 | 0 |

## The solver's own validation

The old side of `benchmark.cjs` was answered by the --live538 mode inside EightMax 5.39.

| Check | Build | Exit code | Result |
| --- | --- | --- | --- |
| `check-icm.py` | Linux build | 0 | 143 cases, largest error 5.968558980384842e-13 prize units |
| `check-icm.py` | Windows build, Wine | 0 | 143 cases, largest error 5.968558980384842e-13 prize units |
| `check-pots.cpp` | Linux build | 0 | 12000 settlements, 0 wrong |
| `check-pots.cpp` | Windows build, Wine | 0 | 12000 settlements, 0 wrong |
| `benchmark.cjs` | Linux build | 0 | every check in the script passed; 12 two-player river positions, mean error 5.39 5.6141757909244916e-11 chips, 5.38 0.4707388949494901 chips |
| `benchmark.cjs` | Windows build, Wine | 0 | every check in the script passed; 12 two-player river positions, mean error 5.39 5.6141757909244916e-11 chips, 5.38 0.4707388949494901 chips |
| `benchmark.cjs` | Windows build and Windows Node.js, Wine | 0 | every check in the script passed; 12 two-player river positions, mean error 5.39 5.6141757909244916e-11 chips, 5.38 0.4707388949494901 chips |

### Value by value

Everything the checks printed, except measured times.

| Compared | Values | Of these, numbers | Exactly equal | Largest difference |
| --- | --- | --- | --- | --- |
| Prize money helper: Linux and Windows build | 143 | 143 | 143 | 0 |
| Prize money check: Linux build and released record | 3 | 2 | 3 | 0 |
| Side pot check: Linux and Windows build | 12 | 12 | 12 | 0 |
| Side pot check: Linux build and released record | 12 | 12 | 12 | 0 |
| Benchmark: Linux and Windows build | 928 | 603 | 928 | 0 |
| Benchmark: Windows build started by Linux Node.js and by Windows Node.js | 928 | 603 | 928 | 0 |
| Benchmark: Linux build and released record | 912 | 603 | 912 | 0 |
| Benchmark: Windows build and released record | 912 | 603 | 912 | 0 |

## The same decisions asked of both builds

|  |  |
| --- | --- |
| Decisions | 400 (preflop 100, flop 100, turn 100, river 100) |
| Players still in the hand | 2 players: 35, 3 players: 53, 4 players: 61, 5 players: 66, 6 players: 88, 7 players: 47, 8 players: 50 |
| Valued as | chips 134, top3 133, winner 133 |
| Raising | allowed 330, not allowed 70 |
| Answers | call 44, fold 108, raise 113, check 135 |
| Deals counted | 16384: 329, 32768: 58, exact: 13 |
| Answers refused by the app's own check | 0 |
| Middle time, Linux build | 36.1 ms in the solver, 40.6 ms for the whole process |
| Middle time, Windows build, Wine | 39.8 ms in the solver, 2575.1 ms for the whole process |

| Compared | Values | Of these, numbers | Exactly equal | Largest difference |
| --- | --- | --- | --- | --- |
| Linux and Windows build | 10093 | 6062 | 10093 | 0 |

## Tests of the 6.10 preview, unchanged

Its modules are the same bytes as in the app; its Node.js is the pinned one.

| Test | Linux Node.js | Its own Windows Node.js, Wine | Linux Node.js, Chromium in the place of Edge, solver under Wine |
| --- | --- | --- | --- |
| `m610/test.cjs` | passed, exit 0, 0.6 s | passed, exit 0, 2.7 s | - |
| `m69/contract.cjs` | passed, exit 0, 0.7 s | passed, exit 0, 1.4 s | - |
| `m69/guards.cjs` | passed, exit 0, 0.1 s | passed, exit 0, 0.5 s | - |
| `m610/acceptance.cjs` | not run | passed, exit 0, 13.8 s | - |
| `m610/browser.cjs` | not run | not run | passed, exit 0, 2.1 s |

## Run again

On a busy computer a part can be disturbed, for example when Wine cannot start a program. What did not end well was run again. All results are kept: the tables above show the last one, and the output of the earlier ones is in the files with `.first` and `.second` in their names.

Nothing: everything ended well the first time.
