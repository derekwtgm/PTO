# Test results of EightMax Workbench 0.37.0, milestone 6.14, with solver 5.41

The results here were written by the test programs, not by hand. Only this file and `regression/README.md` were written
separately. `results.json` lists every part with its result, its duration and the build that was tested. When a part runs
again, its new result takes the place of the old one: failed runs are not kept here. The progress report tells of them, and
`development-record.md` describes every fault that was found on the way. (The copy of it in the source package,
`docs/records/6.14.md`, ends with the build of the release.)

**Three sets of files.** The first Setup and portable ZIP of this milestone, build `69eb0fed69a380c3`, had faults in the solver
and were replaced. A second set, build `cd4f60ec70973d3c`, had one of them corrected and was never sent. Everything here belongs
to the third set, except the folders `first-files` and `second-files` and the three files whose names end with `-before.json`.

**Three kinds of computers.** Every result belongs to one of them, and the reports never mix them:

- **Windows itself:** the folder `native`. These tests ran on rented computers of GitHub with Windows Server 2025, a real
  screen session and real browsers, but without a graphics card. It was not the user's PC and not Windows 11.
- **Wine:** a replacement for Windows on Linux. A test there says that the Windows program works in Wine, no more.
- **Linux:** the same source code, but another build of the solver and no start program.

| File | What was tested | Where |
|---|---|---|
| `native/build` | The package, built a second time from the public source. The build id must be the same | Linux computer of GitHub |
| `native/package` | Setup, update from an older version, repair, uninstall, portable ZIP | Windows itself |
| `native/launcher` | The start program `EightMax Workbench.exe`: start, emergency stop, repairs, long and unusual folder names | Windows itself |
| `native/system` | The whole app from Setup to uninstall at 125 % scaling, with a real browser | Windows itself |
| `native/update` | The update that people do: the first Setup is installed and used, then this one is run over it while its app is open. Is every file the new one, and is everything that was saved still there? The same with the portable ZIP. Pictures were taken, but are not kept here | Windows itself |
| `native/defender` | Microsoft Defender looks through Setup, ZIP and the unpacked program | Windows itself |
| `native/long-1`, `native/long-2` ... | The long run with ten tables. When one computer was not enough, the next one went on; the last folder has the whole run | Windows itself |
| `first-files/long-1`, `second-files/long-1` ... | The long run with the first and the second set of files. The app is the same in all sets, only the solver was corrected | Windows itself |
| `solver.txt` | Solver 5.41: rules, prize money, small games with known solutions, clear situations, how it notices the habits of others; solver 5.40 and 5.39 unchanged | Linux, real solver |
| `validation.json`, `validation.txt` | The mathematical checks. The validation report explains each of them | Linux |
| `values-more-hands.json` | Three situations of the part "values" once more, with more hands. Made by hand, not a part of the validation, with the solver build `05141d10378f9bac`. The last corrections change nothing in this part: all 93 values of the final build are the same as with that one | Linux |
| `small-raises-before.json` | What small raises with short stacks brought an opponent before the first correction of the solver | Linux |
| `answers-before.json`, `giving-up-before.json` | How often 5.41 gave up, and what other raises brought an opponent, before the second correction | Linux |
| `second-count.json` | What 51 raises before the flop bring somebody who knows the answers of 5.41, counted with the exact chances of the cards and not with the solver's own values. Rough after a call. `earlier` has the same for the solver before the second correction. A measurement, nothing to pass | Linux |
| `matches.json`, `matches.txt` | Solver 5.41 against 5.40, 5.39 and simple ways to play, with and without prize money, with and without adjusting to the others. A measurement, nothing to pass. The comparison report explains it | Linux |
| `style.json` | How the three solvers play in the app: how often somebody plays, raises and goes all-in. A measurement, nothing to pass | Linux, real solver |
| `core.txt` | Tournaments, cash games, your own seat, saved games, session, history, habits of the players, connection to the solver | Linux. Some tests with the real solver, the others with a stand-in or none |
| `service.txt` | Local web server, saved games and choices, replay, self-checks, settings, "Test this PC", Solver study | Linux |
| `library.txt` | The study library: hands, import and export, reviews, charts, ranges, training | Linux. Some tests with the real solver |
| `dashboard.txt` | Every page of the dashboard, most of them with a stand-in for the service | Linux, Chromium |
| `browser.txt` | The dashboard used with mouse and keyboard, with the real service and solver | Linux, Chromium |
| `platform.txt` | The bot interface with a stand-in for the platform. **Never with the real service** | Linux |
| `long-run.txt` | The tools of the long run themselves: do they notice wrong records and an app that is ill? | Linux |
| `faults.txt`, `faults.json` | Rules of the app, broken on purpose one at a time: does a test notice? | Linux |
| `endurance.txt`, `endurance.json`, `endurance.journal.jsonl` | The long run with ten tables. The journal has every sample and every disturbance | Linux |
| `windows-endurance.*` | The same with the Windows programs | Wine |
| `launcher.txt` | The start program. The tests marked `real` use the real service and solver, most others a stand-in for the service or the browser | Wine |
| `package.txt` | Build tools, content of all packages, a second build with the same bytes, Setup, update, uninstall | Linux and Wine |
| `update.txt`, `update.json` | The same update as in `native/update` | Wine |
| `windows.txt`, `windows.json` | The finished package from Setup to uninstall, ten tables, "Test this PC" | Wine |
| `regression/` | The complete tests of milestone 6.6, those of 6.10 and of the solver 5.39 | Linux and Wine |
| `development-record.md` | What was built, measured, found and corrected in this milestone, in the order of the work | |
| `build.txt` | What the build program wrote while it made these files | Linux |
| `report-values.json` | The numbers printed in the four reports, collected from the results above | |

In the logs the folder names of the computer are replaced by words in angle brackets, such as `<work>`.

To repeat it, see `README.md` in the source package.
