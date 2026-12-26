# EightMax Workbench 0.37.0, milestone 6.14: source

A Windows app that plays its own poker simulator with the EightMax live solver 5.41 at 1 to 10 tables and shows every decision.
The user can also take a seat and play against the solver, against the older solvers 5.40 and 5.39, or against simple practice
opponents, and study hands afterwards: replay, review, charts, ranges and training.
No real money and no other people. If you only want to use the app, you need the Setup program and the manual, not this.

| Folder or file | What is in it |
|---|---|
| `SPEC.md` | How the parts work together. Read this first |
| `app/engine` | The rules of the table: eight modules of milestone 6.6, unchanged (`HASHES.txt`) |
| `app/service` | Tables, solver connection, history, saved games, replay, self-checks, local web server; `library` holds the study library, `platforms` the bot interface |
| `app/ui` | The dashboard |
| `solver` | The live solvers 5.41 (`README.md`) and 5.40 (`README-5.40.md`): what is added to the source of 5.39, and how their strategies were learned |
| `strategy` | The learned strategy of 5.41 in compressed parts, so that the repository holds everything a build needs; `tools/strategy.js` puts them together again. Only in the Git repository, not in the source package |
| `launcher` | `EightMax Workbench.exe`: starts the service, checks and repairs the files, emergency stop key |
| `installer` | The Setup program, `READ ME FIRST.txt` and the build guide |
| `tools` | `build.sh` makes every file of a release |
| `tests` | `record.js` runs everything and keeps the results. In the source package four PowerShell scripts for Windows are here as text, with `.txt` added to their names; chapter 6 of `docs/BUILD.md` names them and says how to use them |
| `docs` | The manual with the script that prints it, the reports with theirs (`report`, only in the Git repository), the plan and the records of this milestone (`design-6.14.md`, `records`), `bot-platforms.md`, and `BUILD.md` in the source package |

The app needs no package from the internet: `app` uses only Node.js, `launcher` only Windows itself.

## Build

See `docs/BUILD.md` (in the Git repository: `installer/BUILD.md`). In short, on Ubuntu 24.04:

    bash tools/build.sh --inputs <folder> --out <new folder> --manual "<the manual>.pdf"

## Test

    node tests/record.js --inputs <folder> --build <output of tools/build.sh> --evidence <folder> --work <empty folder>

This runs its groups one after the other, on Linux and with Wine. The first lines of `tests/record.js` name them, and
what can be added: the run of four hours with ten tables, the mathematical checks of the solver, and matches against other
players. The tests of the earlier versions have a program of their own, `tests/regression/run.js`. The tests of the dashboard
also need Playwright with its Chromium (used here: 1.63), found through `NODE_PATH`; the app itself does not.
`.github/workflows/m614-windows.yml` runs the package on the Windows computers of GitHub; chapter 6 of `docs/BUILD.md` says how.
**None of this replaces a test on the PC of the user:** the app has "Test this PC" for that, on its page Check & repair.

## Limits that are intended

- The app does not read or operate the windows of other programs. A program cannot tell whether such a window plays for
  real money, whether bots are allowed there, or whether people sit at the table.
- `app/service/platforms/openpoker.js` has one fixed address. It leaves a table that says it is for real money, but it
  cannot check more than the platform tells it. It was tested with a stand-in, never with the real service. What a
  connector may and must do is in `docs/bot-platforms.md`.

## Limits that a later version should remove

- **How well the solver plays is measured, not proven.** For small games with a known solution it finds that solution. For the
  whole game nobody knows one. There the reports say how much somebody who knows the learned strategy can still win against it,
  and how it does against the older solvers and simple players. It was not compared with strong players. It puts similar
  situations and hands together, and three or more players after the flop are described more coarsely than two.
  How it was learned and measured is in `solver/README.md`.
- **Not taken over from the older versions:** blind levels by the clock, breaks, a straddle of more than two big blinds,
  buying in by hand, and players who come, leave or sit out in a cash game (6.6). The old folders still have all of it.
