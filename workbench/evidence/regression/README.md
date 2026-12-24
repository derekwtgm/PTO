# Regression evidence: the reused parts still work

The app reuses two finished parts without changing them:

- the seven table-rule modules in `app/engine`, from release 0.37.0 Milestone 6.6
- the solver EightMax 5.39

This folder shows that both are the released files, and that the tests written for them still pass. The new parts of
the app have tests of their own and are not covered here.

**Where it ran:** on Linux. Programs for Windows ran under Wine 9, which runs Windows programs on Linux. **Nothing in
this folder ran on a real Windows PC.** Where a result from real Windows is quoted, an earlier release recorded it.

## Result

| Question | What was run | Where | Result |
| --- | --- | --- | --- |
| Are the seven modules the released files? | SHA-256 of each file in the app, in the 6.6 release and in the checksum list of that release, before and after the tests | Linux | 7 of 7 identical |
| Do the old tests still pass? | The complete test suite of the 6.6 release, unchanged: 243 files, 2,154 tests | Linux | With the modules of 6.6: 1,975 passed, 0 failed, 179 skipped. With the modules of the app: every single test ended the same way |
| Also with the Node.js that the app brings along? | The 77 test files that name one of the modules and run it | Wine | 656 passed, 0 failed, 30 skipped |
| Are complete tournaments played the same way? | 2,000 tournaments, 41,144 hands, with an independent rule check of every hand | Linux and Wine | 0 problems. All totals are equal, also to those the release published |
| Is `mwcli.exe` the released solver? | Built once more from the source, in a new folder | Linux, compiler for Windows | Same SHA-256 as the released program |
| Does the solver pass its own validation? | `check-icm.py`, `check-pots.cpp` and `benchmark.cjs` from `validation/5.39` | Linux build on Linux, Windows build under Wine | All passed |
| Do both builds give the same answers? | Everything the validation prints, and 400 decisions from played hands | Linux build on Linux, Windows build under Wine | Every number is exactly equal |
| Do the tests of the 6.10 preview still pass? | The five that need neither the old desktop program nor its recordings | Linux and Wine | All passed |
| Would the old tests notice a wrong rule? | Ten wrong rules, put into a copy of the modules one at a time | Linux | 10 of 10 noticed |

A skipped test did not run, so it is not a pass. `TABLES.md` lists every test file, and every skipped test with its
reason.

On a busy computer a part of such a long run can be disturbed, for example when Wine cannot start a program. Whatever does
not end well is run again. Nothing is hidden: `TABLES.md` lists every such case under "Run again" with all results, and
the output of the earlier tries stays in the files with `.first` and `.second` in their names. More than five cases would count
as a failure of the whole run.

This happened once here: `solver-faults-0370m64.test.cjs` looks at its end for programs of its own kind on the whole
computer. Its two copies, with the modules of 6.6 and with those of the app, ran at the same time, and one saw the program
of the other: first the copy of 6.6, then the one of the app. Now the runner lets them follow one after the other. Only this
test was run once more after that change (`--again yes`), and both copies passed.

## The old tests

Each test file ran by itself, with the command the release used: `node --test --test-reporter=tap tests/<file>`. It ran
twice: in a copy of the 6.6 folder, and in a second copy whose seven modules came from `app/engine`. On Linux the tests
had no network, only the computer's own loopback address. Durations say nothing about speed, because the computer was
busy with other work at the same time.

175 of the 243 files run at least one of the seven modules. This was measured by recording what each test file loads.
The other files were run as well, so that the totals can be compared with the ones the release recorded:

| Run of the 6.6 test suite | Tests | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Recorded by the release, on hosted Windows (release check r7) | 2,158 | 1,973 | 0 | 185 |
| Recorded by the release, on Linux | 2,154 | 2,008 | 0 | 146 |
| This run, on Linux, with the modules of 6.6 | 2,154 | 1,975 | 0 | 179 |
| This run, on Linux, with the modules of the app | 2,154 | 1,975 | 0 | 179 |

More tests were skipped here than in the release's own Linux run, because that run also had Linux builds of the older
solvers 5.36 and 5.37. The Windows run of the release used exactly the `node.exe` that this app contains.

`faults.txt` shows that these tests do look at the rules: ten deliberate mistakes, for example a wrong small blind with
two players or a lost odd chip in a split pot, were each noticed by a test that passes without the mistake. Tests that
only compare checksums did not count.

## The solver

`mwcli.exe` was built again from the source of EightMax 5.39 (build `d93991ba8df8340a`) in a new, empty folder with the
solver's own scripts. This took a little over five minutes:

    node source/tools/build.js build
    sh source/native/build.sh windows build/native.html build/windows
    sh source/native/build.sh linux build/native.html build/linux

| Program | SHA-256 | Compared with |
| --- | --- | --- |
| `mwcli.exe` | `c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d` | The program in the app, the value written into the 6.10 source (`m610/engine.cjs`) and the 6.9 build record: all identical |
| `EightMax.exe` | `01cf5addf5068b92c0a3e6edf98846a3a1d1054bd0438149dd67f8c399dc142f` | The program in the app: identical. No published value was found to compare with |
| `mwcli` for Linux | `4dcd704c62b3740c7150b1d257d46d5c03e6bc494a4847efad7d350ca6626acd` | The program used for tests on Linux: identical |

Used for the build: Ubuntu 24.04.5, Node.js 22.24.0, Python 3.13.18; for Windows GCC 13 of MinGW-w64
(`g++-mingw-w64-x86-64-posix` 13.2.0-6ubuntu1+26.1, `mingw-w64` 11.0.1-3build1, `binutils-mingw-w64-x86-64`
2.41.90.20240122-1ubuntu1+11.4, `libz-mingw-w64-dev` 1.3.1+dfsg-1); for Linux GCC 13.3.0-6ubuntu2~24.04.2. The complete
output is in `rebuild/solver-5.39.log`.

The validation of 5.39 ran with both builds:

- `check-icm.py`: 143 prize money cases, compared with a slow exact calculation. Largest error 6 × 10⁻¹³ prize units.
- `check-pots.cpp`: 12,000 pots with side pots, ties and short calls, compared with a chip-by-chip calculation. None wrong.
- `benchmark.cjs`: 12 river positions with two players, compared with every possible hand of the other player; four
  positions with eight players; ties, short calls, raises and three questions that must be refused. All checks passed.

`benchmark.cjs` also needs the older solver 5.38. It was built the same way from its released source; its `mwcli.exe`
has the SHA-256 that the 6.8 build record names (`82a127965bc809b13cebf946e248a2d56295cd2370c457dd647511c0dba45617`,
output in `rebuild/solver-5.38.log`).

The numbers of both builds were compared value by value, without rounding. They are equal to each other and to the
values recorded with the release; the release measured its benchmark on Windows. The 400 extra decisions come from hands
played by the table rules of the app, 100 for each street, with 2 to 8 players, with chips and with prize money. The app's
own check accepted every answer. Questions and answers are in `logs/decisions.jsonl`.

## The 6.10 preview

The older preview stays as it is. Its files are equal to the released ones, and it contains the same seven modules and
the same `node.exe`.

| Test | What it checks | Linux | Wine |
| --- | --- | --- | --- |
| `m610/test.cjs` | 1, 2, 5 and 10 tables: every action counts once, a repeated one is refused. Messages of a table: a repeated turn, a wrong raise and a hand that has changed are refused. Statistics of raises | passed | passed, including one real solver decision |
| `m69/contract.cjs` | 3,600 actions of the test table, among them all-ins and re-raises; wrong requests are refused | passed | passed |
| `m69/guards.cjs` | 17 disturbances between question and answer: no action may follow | passed | passed |
| `m610/acceptance.cjs` | 1, 2, 5 and 10 tables with the real solver: every action sent is confirmed; pause and emergency stop | cannot run: it starts `mwcli.exe` | passed |
| `m610/browser.cjs` | The page in a browser: key not stored, start, pause, emergency stop | passed with stand-ins | not run |

`m610/browser.cjs` expects Microsoft Edge. It ran unchanged on Linux with Chromium in the place of Edge, and with Wine to
start the solver. `m69/benchmark.cjs` is the same file as the solver's `benchmark.cjs` above.

## What was not run, and why

- **Anything on a real Windows PC.** None was available.
- **179 of the 2,154 old tests on Linux, and 30 of 686 under Wine.** These tests skip themselves when something they
  need is missing. They are about the older solvers 5.1 to 5.37, and about the desktop programs, pages, scripts and
  packaging of the old release. This app contains none of these. `TABLES.md` gives the reason for each test.
- **Four tests of the 6.10 preview:** `m69/interruption.cjs`, `m69/smoke.cjs` and `m69/windows.cjs` start the old desktop
  program `EightMaxWorkbench.exe`, which is not part of the preview folder; `m69/replay.cjs` needs recordings made by
  `m69/windows.cjs`.
- **The solver's older test programs** for its training functions. The program is, byte for byte, the released one.

## Worth knowing

- Wine 9 cannot connect a socket on which TCP keep-alive was switched on beforehand. Therefore every `fetch()` and
  `WebSocket` of `node.exe` fails under Wine with "connect UNKNOWN". `tests/regression/wine-sockets.cjs` avoids this for
  tests under Wine. Windows does not have this problem.
- `node.exe` under Wine cannot use files or pipes handed over by a Linux program. The tests start it through `cmd`.
- The source folder of the solver contains a checksum list from version 5.37. The proof used here is the build number,
  which is calculated from the source files, and the identical programs.

## Run it again

On Linux with Node.js 22, Python 3, `g++`, MinGW-w64 and Wine. Tests that need a browser use Playwright with Chromium.

    node tests/regression/run.js --base66 <folder> --solver539 <folder> --inputs <folder> \
      --solver538 <folder> --preview610 <folder> --out <new folder> --tests all

| Option | Folder |
| --- | --- |
| `--base66` | `EightMax-Test-Workbench` from `EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip` (SHA-256 `5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9`) |
| `--solver539` | `EightMax` from the source of the solver 5.39 |
| `--inputs` | the programs named in `tools/inputs.json`, in the folders `windows` and `linux` |
| `--solver538` | `linux/mwcli` and `windows/mwcli.exe` of 5.38. Without them a mode inside 5.39 answers in their place |
| `--preview610` | `EightMax-Test-Workbench` of the 6.10 preview |

This takes about 50 minutes. Without `--tests all` it runs 49 quick test files instead of 243 and takes about five
minutes. Without Wine, the Windows parts are reported as not run. The exit code is 0 only when everything that ran
passed and both solver builds agree. With `--again yes` and the folder of an earlier run as `--out`, only the old tests that
did not end well are run once more; all earlier results stay in the report.

    node tests/regression/faults.js --base66 <folder> --out <new folder>

puts the ten wrong rules into a copy, one at a time. It takes about a minute.

## Files

| File | Content |
| --- | --- |
| `TABLES.md` | Every result as a table |
| `results.json` | The same as data |
| `logs/tests-66`, `logs/tests-app`, `logs/tests-app-wine` | Output of every old test file: with the modules of 6.6, with those of the app, and with those of the app under Wine |
| `logs/campaign` | The 2,000 tournaments, three times |
| `logs/solver` | The solver's validation with each build |
| `logs/decisions.jsonl` | The 400 decisions: question and both answers |
| `logs/preview-610` | Output of the 6.10 tests |
| `faults.txt` | The ten wrong rules and the test that noticed each |
| `rebuild/` | Output of building 5.39 and 5.38 from source |

In the logs, folder names of the test computer are replaced by names such as `<out>`. Nothing else was changed.
