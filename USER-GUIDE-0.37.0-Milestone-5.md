# EightMax Test Workbench 0.37.0 Milestone 5: user guide

Milestone 5 adds **advanced tournaments** to the simulator, for six-max and eight-max tables:

- blind levels that rise by time or by number of hands;
- breaks;
- three ante types;
- payouts of a simulated prize pool;
- finishing places;
- pause, resume, restart, save and load.

It also adds an **offline ICM calculator** to the dashboard.

What does **not** change:

- No solver is connected. The simulator's players follow the scripted test policy, or you.
- ICM is analysis only. Nothing that deals, decides, tracks hands or sends input uses it.
- Without tournament settings, everything works as in Milestone 4: fixed blinds of 0.5 / 1 BB with an individual ante of 0.1 BB. Cash games are unchanged.

The rules are in `docs/TOURNAMENT-RULES-0.37.0-M5.md`.

## 1. Setting up a tournament

Double-click `START-POKER-SIMULATOR.cmd`.

1. Choose a tournament format (six-max or eight-max). The **Tournament structure** group is enabled only for tournament formats.
2. Choose a **Blind structure**. *Fixed blinds* uses the fields above it, exactly as before. Each other preset brings its own starting stack, levels and breaks:
   - standard;
   - turbo;
   - hyper-turbo;
   - deep;
   - by time or by hands.
3. Optional changes:
   - **Ante type**: as the structure says, none, individual (every player), or big-blind ante (the big blind pays for the table).
   - **Level duration**: seconds for time structures, hands for hand-count structures; 0 keeps the preset's durations.
   - **Break every** *n* levels for **Break seconds**; 0 keeps the preset's breaks.
4. Optional **Payouts**: winner takes all, two, three or four places, or custom percentages (for example `50,30,20`), on a **Prize pool** of simulated units.
5. Press **Start**. The simulator checks the whole setup before any window opens. A setup it cannot play is refused with the reason.

The same settings exist on the command line of `tools\test-table-035.cjs`:

- `--structure`
- `--ante-type`
- `--progression`
- `--level-seconds`, `--level-hands`
- `--break-every`, `--break-seconds`
- `--starting-stack`
- `--payout`, `--payout-percent`, `--prize-pool`
- `--structure-file`
- `--resume-from`

## 2. During the tournament

The table window shows, in the panels beside the table:

- the level, the blinds and the ante, with `BB-ANTE` for a big-blind ante;
- the time or hands left in the level, the tournament time and the hand number;
- `PAUSED`, `BREAK` with its time left, or `COMPLETE`;
- the players left, the average stack in chips and in big blinds, and the prize pool with the number of paid places;
- each seat's stack in big blinds, or its finishing place and prize once it is out.

Levels change **between hands only**. During a break no hand is dealt.

**Pause, resume, save and restart.** Type these in the simulator's console window (the black window that stays open) and press Enter:

| command | what it does |
|---|---|
| `pause` | Stops the tournament clock and the dealing. A hand in progress waits. |
| `resume` | Starts them again. |
| `save` | Writes the tournament to a file in the session's results folder, between hands. A save typed during a hand is written when the hand ends. `save 1 C:\path\file.json` chooses the table and the file. |
| `restart` | Starts the same tournament again from its first hand. |

**Resuming a saved tournament.** Start the simulator with `--resume-from <file>` and the same format. The saved table continues from its hand, level, clock, stacks and finishing places. A corrupted file, or a file of another version, is refused with the reason. The setup dialog does not yet offer resuming; use the command line.

## 3. The Workbench at a tournament table

The Workbench is told the structure: every level's stakes and the ante type. Its hand tracker recognises a hand started at a new level, including big-blind antes, and records a *level change* note. No setting is needed beyond starting the table as before.

## 4. The dashboard: Tournament structure and ICM

Open `START.html` and choose **Tournament structure and ICM (0.37 M5, offline)** in the left column. Nothing here starts, changes or controls a table.

- **Blind structure.** Pick a preset and change it. The table lists each level with its blinds, ante, duration, start time or hand, and the starting depth in big blinds. **Export preset file** saves the structure, and the payouts if set, as a versioned preset file. **Load preset file** opens one. A damaged or invalid file is refused.
- **Payouts.** Choose a payout structure and prize pool. The table shows each place's share and its exact prize; the leftover units go to the higher places, as the rules say.
- **ICM calculator.** Enter stacks (chips, comma separated), the prizes still to be paid (1st first) and, optionally, the big blind. Each player row shows:
  - chips and big blinds;
  - chip share;
  - chip EV (the stack itself);
  - chip-proportional money;
  - **ICM equity** (Malmuth-Harville);
  - ICM share;
  - the difference between ICM and proportional money.

  Chip EV and money equity are always kept apart. The calculator is for study only.

## 5. Tests

Run `RUN-0370-MILESTONE5-TESTS.cmd` from the extracted folder. Choose:

- **A** startup;
- **B** tournament rules;
- **C** ICM;
- **D** 1000 complete tournaments per format;
- **E** regression;
- **F** simulator windows;
- **G** everything (recommended).

Results and a diagnostic ZIP are saved under `%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults`, never inside the Workbench folder. A part that cannot run on a computer is reported **NOT RUN**, never as passed. See `READ-ME-MILESTONE-0.37.0-M5-TESTS.txt`.
