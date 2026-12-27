# Regression evidence: the reused parts still work

The app reuses two finished parts:

- eight rule modules in `app/engine`, from release 0.37.0 Milestone 6.6, without any change
- the way of deciding of the solver EightMax 5.39. It is a mode of the solver program of 5.41 ("The old way, 5.39")

This folder shows that the modules are the released files, that the tests written for them still pass, and how the released
program of 5.39 behaves. The new parts of the app have tests of their own and are not covered here.

**Where it ran:** on Linux, on 26 December 2026. The parts marked "Wine" used the Windows programs under Wine 9, which runs
Windows programs on Linux. **Nothing in this folder ran on a real Windows PC.** Where a result from real Windows is quoted, an
earlier release recorded it.

**These tests do not ask for the new solver 5.41.** They were run while the first files of milestone 6.14 were still being
tested. When the solver was corrected and the files were made again, nothing that is tested here changed: not the eight
modules, not the old tests, not the programs of 5.39.

## Result

| Question | What was run | Where | Result |
| --- | --- | --- | --- |
| Are the eight modules the released files? | SHA-256 of each file in the app and in the 6.6 release, before and after the tests | Linux | 8 of 8 identical |
| Do the old tests still pass? | The complete test suite of the 6.6 release, unchanged: 243 files, 2,154 tests | Linux | With the modules of 6.6: 1,975 passed, 0 failed, 179 skipped. With the modules of the app: every single test ended the same way |
| Also with the Node.js that the app brings along? | 77 of these files: all that name one of the modules and run it | Wine | 686 tests: 656 passed, 0 failed, 30 skipped |
| Are complete tournaments played the same way? | 2,000 tournaments, 41,144 hands, with an independent rule check of every hand | Linux and Wine | 0 problems. All totals are equal, also to those the release published |
| Does the released solver 5.39 pass its own validation? | `check-icm.py`, `check-pots.cpp` and `benchmark.cjs` from `validation/5.39` | Linux build on Linux, Windows build under Wine | All passed |
| Do both builds of 5.39 give the same answers? | Everything the validation prints, and 400 decisions from played hands | Linux build on Linux, Windows build under Wine | Every number is exactly equal |
| Does the new program answer the same in the old way? | 120 of these decisions, asked of the program of 5.41 (`tests/solver/old-way.test.js`, recorded in `../solver.txt`) | Linux | Every number is exactly equal |
| Do the tests of the 6.10 preview still pass? | The five that need neither the old desktop program nor its recordings | Linux and Wine | All passed |
| Would the old tests notice a wrong rule? | Ten wrong rules, put into a copy of the modules one at a time | Linux | 10 of 10 noticed |

A skipped test did not run, so it is not a pass. `TABLES.md` lists every test file, and every skipped test with its
reason.

On a busy computer a part of such a long run can be disturbed. Whatever does not end well is run again. Nothing is hidden:
`TABLES.md` lists every such case under "Run again" with all results, and the output of the earlier tries stays in the files
with `.first` and `.second` in their names. More than five cases would count as a failure of the whole run. This time it
happened twice, both times under Wine: one test about shared memory did not pass at first and then passed, and Wine lost the
connection to the program at 1 of 400 decisions, which was then answered correctly.

## The old tests

Each test file ran by itself, with the command the release used: `node --test --test-reporter=tap tests/<file>`. It ran
twice: in a copy of the 6.6 folder, and in a second copy whose eight modules came from `app/engine`. On Linux the tests
had no network, only the computer's own loopback address. Durations say nothing about speed, because the computer was
busy with other work at the same time.

| Run of the 6.6 test suite | Tests | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Recorded by the release, on hosted Windows (release check r7) | 2,158 | 1,973 | 0 | 185 |
| Recorded by the release, on Linux | 2,154 | 2,008 | 0 | 146 |
| This run, on Linux, with the modules of 6.6 | 2,154 | 1,975 | 0 | 179 |
| This run, on Linux, with the modules of the app | 2,154 | 1,975 | 0 | 179 |
| This run, under Wine, with the modules of the app: the 77 test files that name one of them and run it | 686 | 656 | 0 | 30 |

More tests were skipped here than in the release's own Linux run, because that run also had Linux builds of the older
solvers 5.36 and 5.37.

`faults.txt` shows that these tests do look at the rules: ten deliberate mistakes, for example a wrong small blind with
two players or a lost odd chip in a split pot, were each noticed by a test that passes without the mistake. Tests that
only compare checksums did not count.

## What was not run, and why

- **Anything on a real Windows PC.** None was available.
- **179 of the 2,154 old tests.** These tests skip themselves when something they need is missing. They are about the older
  solvers 5.1 to 5.37, and about the desktop programs, pages, scripts and packaging of the old release. This app contains none
  of these. `TABLES.md` gives the reason for each test.
- **Four tests of the 6.10 preview:** `m69/interruption.cjs`, `m69/smoke.cjs` and `m69/windows.cjs` start the old desktop
  program `EightMaxWorkbench.exe`, which is not part of the preview folder; `m69/replay.cjs` needs recordings made by
  `m69/windows.cjs`.

## Worth knowing

- Wine 9 cannot connect a socket on which TCP keep-alive was switched on beforehand. Therefore every `fetch()` and
  `WebSocket` of `node.exe` fails under Wine with "connect UNKNOWN". `tests/regression/wine-sockets.cjs` avoids this for
  tests under Wine. Windows does not have this problem.
- `node.exe` under Wine cannot use files or pipes handed over by a Linux program. The tests start it through `cmd`.
- `m610/browser.cjs` expects Microsoft Edge. It ran unchanged on Linux with Chromium in the place of Edge, and with Wine to
  start the solver.

## Run it again

On Linux with Node.js 22, Python 3, `g++`, MinGW-w64 and Wine. Tests that need a browser use Playwright with Chromium.

    node tests/regression/run.js --base66 <folder> --solver539 <folder> --inputs <folder> \
      --preview610 <folder> --out <new folder> --tests all

| Option | Folder |
| --- | --- |
| `--base66` | `EightMax-Test-Workbench` from `EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip` (SHA-256 `5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9`) |
| `--solver539` | `EightMax` from the source of the solver 5.39 |
| `--inputs` | the released programs of 5.39 and the Node.js of the app, in the folders `windows` and `linux`, as in milestone 6.12 |
| `--preview610` | `EightMax-Test-Workbench` of the 6.10 preview |

This takes about an hour. Without `--tests all` it runs 49 quick test files instead of 243 and takes 10 to 25 minutes. Without
Wine, the Windows parts are reported as not run. The exit code is 0 only when everything that ran passed and both solver
builds agree. With `--again yes` and the folder of an earlier run as `--out`, only the old tests that did not end well are run
once more; all earlier results stay in the report.

    node tests/regression/faults.js --base66 <folder> --out <new folder>

puts the ten wrong rules into a copy, one at a time. It takes about a minute.

## Files

| File | Content |
| --- | --- |
| `TABLES.md` | Every result as a table |
| `results.json` | The same as data |
| `logs/tests-66`, `logs/tests-app` | Output of every old test file: with the modules of 6.6 and with those of the app. In the run with Wine also `logs/tests-app-wine` |
| `logs/campaign` | The 2,000 tournaments, once with each set of modules |
| `logs/solver` | The solver's validation |
| `logs/decisions.jsonl` | The 400 decisions with their answers |
| `logs/preview-610` | Output of the 6.10 tests |
| `faults.txt` | The ten wrong rules and the test that noticed each |

In the logs, folder names of the test computer are replaced by names such as `<out>`. Nothing else was changed.
