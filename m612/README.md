# EightMax Workbench 0.37.0, milestone 6.12: source

A Windows app that plays its own poker simulator with the EightMax solver 5.39 at 1 to 10 tables and shows every decision.
No real money and no other people. If you only want to use the app, you need the Setup program and the manual, not this.

| Folder or file | What is in it |
|---|---|
| `SPEC.md` | How the parts work together. Read this first |
| `app/engine` | The rules of the table: seven modules of milestone 6.6, unchanged (`HASHES.txt`) |
| `app/service` | Tables, solver connection, history, self-checks, local web server; `platforms` holds the bot interface |
| `app/ui` | The dashboard |
| `launcher` | `EightMax Workbench.exe`: starts the service, checks and repairs the files, emergency stop key |
| `installer` | The Setup program, `READ ME FIRST.txt` and the build guide |
| `tools` | `build.sh` makes every file of a release |
| `tests` | `record.js` runs everything and keeps the results |
| `docs` | Manual and progress report, with the scripts that print them, `bot-platforms.md`, and `BUILD.md` in the source package |

The app needs no package from the internet: `app` uses only Node.js, `launcher` only Windows itself.

## Build

See `docs/BUILD.md` (in the Git repository: `installer/BUILD.md`). In short, on Ubuntu 24.04:

    bash tools/build.sh --inputs <folder> --out <new folder> --manual "<the manual>.pdf"

## Test

    node tests/record.js --inputs <folder> --build <output of tools/build.sh> --evidence <folder> --work <empty folder>

This runs nine groups one after the other, on Linux and with Wine. The first lines of `tests/record.js` name them, and
two long runs that can be added. The tests of the earlier versions have a program of their own, `tests/regression/run.js`.
**None of this replaces a test on a real Windows PC:** the app has "Test this PC" for that, on its page Check & repair.

## Limits that are intended

- The app does not read or operate the windows of other programs. A program cannot tell whether such a window plays for
  real money, whether bots are allowed there, or whether people sit at the table.
- `app/service/platforms/openpoker.js` has one fixed address. It leaves a table that says it is for real money, but it
  cannot check more than the platform tells it. It was tested with a stand-in, never with the real service. What a
  connector may and must do is in `docs/bot-platforms.md`.
