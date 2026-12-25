# Test results of EightMax Workbench 0.37.0, milestone 6.13

The results here were written by the test programs, not by hand. Only this file and `regression/README.md` were written
separately. `results.json` lists every part with its result, its
duration and the build that was tested. When a part runs again, its new result takes the place of the old one: failed runs
are not kept here. Section 4 of the progress report tells of them.

**No real Windows PC was available.** Windows programs ran in Wine 9, a replacement for Windows on Linux. What only a
real PC can show is in section 5 of the progress report.

| File | What was tested | Where |
|---|---|---|
| `solver.txt` | The new solver 5.40: rules, a small game with a known solution, what it believes about the others, example hands, the old way of 5.39 inside it | Linux, real solver |
| `core.txt` | Tournaments, cash games, your own seat, saved games, session, history, connection to the solver | Linux. A few tests with the real solver, the others with a stand-in or none |
| `service.txt` | Local web server, saved games and choices, replay, self-checks, settings, "Test this PC", Solver study | Linux |
| `dashboard.txt` | Every page of the dashboard, most of them with a stand-in for the service | Linux, Chromium |
| `browser.txt` | The dashboard used with mouse and keyboard, with the real service and solver | Linux, Chromium |
| `platform.txt` | The bot interface with a stand-in for the platform. **Never with the real service** | Linux |
| `faults.txt`, `faults.json` | Rules of the core, broken on purpose one at a time: does a test notice? | Linux |
| `launcher.txt` | The start program `EightMax Workbench.exe`. The tests marked `real` use the real service and solver, most others a stand-in for the service or the browser | Wine |
| `package.txt` | Build tools, content of all packages, second build with the same bytes, Setup, update (with a small stand-in for the app), uninstall | Linux and Wine |
| `windows.txt`, `windows.json` | The finished package from Setup to uninstall, ten tables, "Test this PC" | Wine |
| `windows-long.txt`, `windows-long.json` | The same with a long time of play | Wine |
| `stability.txt`, `stability.json` | Long run with ten tables: one session over a third of the time, then many short ones. All rules are checked in every state, and the history files after every session | Linux |
| `style.json` | How solver 5.40 and the old 5.39 play in the app: how often somebody plays, raises and goes all-in. A measurement, nothing to pass | Linux, real solver |
| `matches.json`, `matches.txt` | Solver 5.40 against 5.39, against simple ways to play, and against its own learned strategy without playing hands to the end. A measurement, nothing to pass | Linux |
| `tuning.json`, `tuning.txt` | What the calculation at the table adds: 5.40 and its learned strategy alone play the same deals against the same players. A measurement, nothing to pass | Linux |
| `bigger-stack.txt` | How often 5.40 calls when a player with more chips goes all-in after the flop. Three builds of it: the one of the first files of this milestone, one from between that was never sent, and the present one. A measurement, nothing to pass | Linux, real solvers |
| `regression/` | The complete tests of milestone 6.6, those of 6.10 and of the solver 5.39 | Linux |
| `regression-windows/` | A shorter run of the same tests with the Windows programs | Wine |
| `build.txt` | What the build program wrote while it made these files | Linux |
| `report-values.json` | The numbers printed in the progress report, collected from the results above | |

In the logs the folder names of the computer are replaced by words in angle brackets, such as `<work>`.

To repeat it, see `README.md` in the source package.
