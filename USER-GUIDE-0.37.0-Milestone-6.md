# EightMax Test Workbench 0.37.0 Milestone 6 — user guide

This guide covers what changed for the person using the Workbench in Milestone 6. Everything from the Milestone 5 guide (`docs/USER-GUIDE-0.37.0-Milestone-5.md`) still applies.

Milestone 6 works only with the **bundled simulator**. No solver is connected, decision execution stays disabled, and nothing is connected to any external poker application.

## 1. Version

The application is now version **0.37.0** everywhere:

- the dashboard (START.html) and its diagnostics exports;
- the desktop host `EightMaxWorkbench.exe`, the input driver `EightMaxInput.exe` (it reports `0.37.0-m6`) and the controlled test table `EightMaxTestTable.exe`;
- the Windows scripts.

These three programs were rebuilt on Windows from the shipped sources. `EightMaxCapture.exe`, `EightMaxWgc.exe` and the EightMax 5.1 engine are unchanged.

## 2. Resume a saved tournament from the setup dialog

1. Start a tournament with `START-POKER-SIMULATOR.cmd`.
2. In the black console window, type `save` and press Enter. The console prints a `saved` line with the file name. By default the file goes into the simulator's result folder under `%LOCALAPPDATA%\EightMax-Test-Workbench`. You can also give a file: `save 1 D:\my-tournament.json`.
3. Later, start `START-POKER-SIMULATOR.cmd` again. In the **Tournament structure** group, type the file into **Resume saved tournament (file)**, or press **Browse...**.
4. Press **Start simulator**.

Table 1 continues the saved tournament at the next hand: same structure, level, clock, stacks, players and finishing order. The structure and payout fields of the dialog are then ignored, because the saved tournament carries its own. Other tables, if you asked for more than one, start new tournaments.

The dialog checks the file before anything starts:

- a file that does not exist: a warning names it and the cursor returns to the field;
- a file that is damaged or from an incompatible version: the dialog says *This setup cannot be played* and names the reason.

Nothing is started in either case.

**Cancel** (or Escape) closes the dialog without starting anything.

The new controls have names and descriptions for screen readers: *Resume saved tournament file*, *Browse for a saved tournament*, *Start simulator*, *Cancel*. Warnings have a title and a warning icon.

## 3. Mouse speed for simulator test operations

The test launchers and the gameplay test tools have a mouse-speed setting. It applies **only** to authorised operations in the bundled simulator windows of a test.

| setting | maximum speed | use |
|---|---|---|
| Normal | 1,200 px/s | the default; every earlier benchmark used it, so comparisons stay valid |
| Fast | 2,000 px/s | shorter tests |
| Custom | 400 – 2,800 px/s, a whole number | anything outside is refused before a test starts |

Acceleration follows the speed and stays within the validated limits. The setting is recorded in `SUMMARY.txt`, `results.json` and every gameplay report.

From the command line: `node tools\gameplay-acceptance-0362m3.cjs ... --mouse-speed fast`, or `--mouse-speed custom --speed 1600`.

## 4. What the Workbench now does when a window changes

Input goes only to a **registered bundled simulator window**: `EightMaxTestTable.exe`, byte-identical to the shipped file. The driver refuses to register any other program (`not-bundled-simulator`).

Before every operation, the window's identity is checked again: handle, process, process start time, class, title and status strip.

Immediately before each button press, the driver checks once more, under the same lock as the emergency stop, that:

- the cursor is still at the checked point;
- the window under it is still the registered window of the registered process.

If not, **nothing is pressed** (`press-interlock`) and the action is not repeated.

| what happens to the window | what the Workbench does |
|---|---|
| closed | the table's registration ends; queued operations for it are rejected; a new window must be registered |
| reopened | treated as a new window: it is verified and registered again before any input |
| moved or resized | the table must be read again at its new place and size before input continues; a table below 800 px wide is refused by recognition (no input) |
| minimised | input for that table stops (safety pause); an operation that was being confirmed becomes *invalid target*, never repeated |
| loses the focus | before a press the driver brings the registered window forward and checks it again; if another window is under the cursor, nothing is pressed |
| emergency stop (Ctrl+Alt+Shift+F12, or moving the mouse yourself) | all input stops at once; nothing resumes without the operator |

## 5. Outcome of every operation

Every input operation ends in exactly one class. Reports show them separately:

| class | meaning |
|---|---|
| confirmed | the table showed the expected change |
| rejected | the table showed no change and the same player is still to act; not repeated |
| planned interruption | a planned stop or emergency stop overlapped it |
| safety refusal | refused before any button went down |
| invalid target | the window was lost, changed, minimised or hidden |
| unconfirmed | anything else: investigated, with evidence kept |

An unconfirmed action is never repeated by itself.

## 6. Cash tables: seats that are not dealt in

A cash seat that is empty, sitting out or waiting is now shown as **not dealt in**, with an **unknown stack**. Before, it was shown as *eliminated* with 0 chips, which was wrong: the table draws such a seat as "0, folded" even when the player has chips.

Tournament eliminations are unchanged.

## 7. Tests

See `READ-ME-MILESTONE-0.37.0-M6-TESTS.txt`:

- `RUN-0370-MILESTONE6-TESTS.cmd`, choices A–I;
- results are written outside the application folder;
- a diagnostic ZIP is produced;
- a part that cannot run is reported as NOT RUN, and one that runs too long as TIMED OUT. Neither is reported as passed.
