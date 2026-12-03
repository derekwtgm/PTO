# EightMax Test Workbench 0.37.0 Milestone 2 - User guide: six-max and eight-max simulator

This guide covers what is new in Milestone 2. Everything else works as in Milestone 4.0 and Milestone 1.

## 1. Start a simulator tournament

1. Double-click `START-POKER-SIMULATOR.cmd`. The window **EightMax controlled tournament setup** opens.
2. Fill in the setup:

   | Field | Meaning | Default |
   |---|---|---|
   | Table format | **Eight-max tournament (8 seats)** or **Six-max tournament (6 seats)** | Eight-max |
   | Tables | how many simulator tables open (1 to 10) | 1 |
   | Starting stack (BB) | every player's stack at the start | 25 |
   | Small blind (BB) | small blind | 0.5 |
   | Big blind (BB) | big blind | 1 |
   | Individual ante (BB) | ante paid by every dealt-in player (0 = no ante) | 0.1 |
   | Play every seat automatically | the simulator plays every seat with scripted test decisions | off |

   The simulator counts in chips: 1 BB = 100 chips with the default blinds.
3. Press **Start simulator**. The setup is checked first. A setup that cannot be played is refused with the reason,
   for example a small blind larger than the big blind, and nothing opens.

Each table shows:

* every seat's stack, bet, cards and status;
* its **position** next to the stack: BTN, SB, BB, UTG, HJ, CO in six-max, plus UTG+1 and MP in eight-max;
* the pot, the board and the dealer button.

The positions follow the hand. When players are eliminated, the table plays short-handed and then heads-up: there the
button posts the small blind and acts first before the flop.

Without autoplay you play every seat yourself with the buttons, as in Milestone 4.0. With autoplay the table plays by
itself until one player has all the chips. Autoplay decisions are a scripted test policy that exercises every action,
including all-ins. They are not a strategy and not a solver.

Stacks carry over from hand to hand. Eliminated players sit out and are never dealt in again.

## 2. Let the Workbench play six-max tables

1. Start the simulator with the six-max format (section 1).
2. Start the Workbench with `START-DESKTOP.cmd` and open **Simulator controls**.
3. In step 1, choose **Table format: Six-max tournament (6 seats)**. It must match the format chosen in the simulator.
4. Register the tables and continue as described for Milestone 4.0. **Verify Table Recognition** reads six seats.

The Workbench only ever sends input to the bundled simulator windows you registered. Every safety mechanism of Milestone
4.0 is unchanged:

* registration;
* the identity checks;
* the emergency stop;
* the click guard;
* the recognition check before automation starts.

## 3. Where the results go

Every simulator table writes an oracle file (one JSON line per event) to
`%LOCALAPPDATA%\EightMax-Test-Workbench\Acceptance-0.36.1\manual-<date>-<time>\`. In 0.37.0 Milestone 2 it also contains
the independent audit: an `audit-problem` line for each problem found, and the audit summary with the tournament result.
A correct table never writes an `audit-problem` line.

## 4. What is not in this milestone

* cash games (the formats can be configured in the Game format panel but are not played);
* sitting-out players;
* blind levels that rise during a tournament;
* ICM and payouts;
* a solver in the simulator;
* EightMax 5.24.

## 5. For scripts

Command-line equivalents of the dialog:

```
runtime\node\node.exe tools\test-table-035.cjs --tables 2 --format tournament-6max --stack-chips 2500 --sb-chips 50 --bb-chips 100 --ante-chips 10 [--autoplay] [--bot-think-ms 800]
runtime\node\node.exe tools\test-table-035.cjs --check-setup --format tournament-6max --stacks 0,2500,2500,0,2500,2500
```

* `--stacks` gives one stack per seat of the format; 0 means an empty seat.
* `--check-setup` prints the validated setup, or the reason it is refused, and opens no window.
