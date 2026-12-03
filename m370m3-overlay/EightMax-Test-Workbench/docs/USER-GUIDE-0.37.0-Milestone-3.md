# EightMax Test Workbench 0.37.0 Milestone 3 - User guide: six-max and eight-max cash games

This guide covers what is new in Milestone 3. Tournaments (Milestone 2) and everything else work as before.
**All amounts are simulated chips.** There is no real money, no payout and no ICM anywhere in the simulator.

## 1. Start a cash game in the simulator

1. Double-click `START-POKER-SIMULATOR.cmd`. The window **EightMax controlled tournament setup** opens (the title is unchanged;
   cash games are set up in the same window).
2. Choose **Table format: Eight-max cash game (8 seats)** or **Six-max cash game (6 seats)**. The group
   **Cash game (simulated chips)** becomes active. With a tournament format it stays greyed out and nothing from it is used, so
   tournaments are set up exactly as in Milestone 2.
3. Fill in the setup. The first fields are shared with tournaments:

   | Field | Meaning in a cash game | Default |
   |---|---|---|
   | Tables | how many simulator tables open (1 to 10) | 1 |
   | Starting stack (BB) | every player's buy-in | 100 when you choose a cash format |
   | Small blind (BB) / Big blind (BB) | the fixed blinds (they never rise) | 0.5 / 1 |
   | Individual ante (BB) | optional ante from every dealt-in player | 0 when you choose a cash format |
   | Play every seat automatically | the simulator plays every seat with scripted test decisions | off |

   And in the cash group:

   | Field | Meaning | Default |
   |---|---|---|
   | Stack depth | 20, 50, 100 or 200 BB sets the starting stack; **Custom** keeps the starting stack you typed | 100 BB |
   | Minimum buy-in / Maximum buy-in (BB) | the buy-in range; every starting stack must lie inside it | 20 / 100 |
   | Straddle (BB, 0 = none) | a live straddle by the first player after the big blind, 2 to 10 BB | 2 |
   | Rake (percent, 0 = none) | rake taken from every pot | 5 |
   | Rake cap (BB, 0 = no cap) | the most rake taken from one hand | 3 |
   | Top up below / Top up to (BB) | between hands, a stack below the first value is topped up to the second (0 = off) | 50 / 100 |
   | Rebuys | **Automatic** (busted players buy in again at once), **Manual** (busted players sit out and wait), **Off** (busted players leave) | Automatic |
   | No flop, no drop | no rake when the hand ends before the flop | on |
   | Simulate players joining, leaving and sitting out | random seat changes between hands, the same every time for the same table | on |

4. Press **Start simulator**. The setup is checked first. A setup that cannot be played is refused with the reason and
   nothing opens. Examples: a straddle under 2 BB, a starting stack outside the buy-in range, or a top-up target above the
   maximum buy-in.

The simulator counts in chips: 1 BB = 100 chips with the default blinds.

## 2. What a cash table shows

Each table shows everything a tournament table shows: stacks, bets, cards, positions, pot, board and button.

Two small panels are added. They are drawn where the Workbench never reads.

**Top right: the session.** For example:

```
NL 50/100 STR 200 RAKE 5%/300 NFND
HAND 37 POT 1450 RAKE 2210 EFF 9800
BUYIN 80000 REBUY 20000 TOPUP 6400 LEFT 0
```

* Line 1 gives the stakes, the straddle and the rake with its cap. NFND means no flop, no drop.
* Line 2 gives the hand number, the current pot, the rake collected so far and the effective stack of the table.
* Line 3 gives the chips bought in and rebought, the chips added by top-ups, and the chips taken away by players who left.

**Bottom left: one line per seat.** Each line has the seat number, its state, its chips and its profit or loss for the
session. For example, `3 EMPTY 0` is an empty seat and `5 OUT 10000 0` is a seated player who is sitting out.

A seat that is not dealt in has no cards, shows a stack of 0 and is marked **OUT** or **EMPTY**. The table then plays
short-handed, and positions are given to the dealt-in players only.

## 3. The cash rules the simulator plays

**Blinds**
* The small and big blinds are fixed.
* The ante, if any, is paid by every dealt-in player.
* The button moves to the next dealt-in player.
* With two players the button posts the small blind and acts first before the flop.

**Straddle**
* There is one live straddle: the first player after the big blind (UTG) posts it.
* The straddle is skipped when fewer than four players are dealt in, or when the straddler would be all-in by posting it.
* The bet to call becomes the straddle, and the minimum raise is to twice the straddle.
* Action starts with the player after the straddler. The straddler acts last before the flop and may check or raise (the option).
* After the flop the order is unchanged.
* No other kind of straddle is played: button straddles, Mississippi straddles, double straddles and sleepers are refused when the table is set up.

**Rake**
* Uncalled bets are returned first.
* The rake is the percentage of the pot, rounded down to whole chips. It is taken once per hand, up to the cap.
* The rules also support a cap that depends on the number of players dealt in (`rake.capsByPlayers`). It is tested in the headless suites, but the dialog and the command line set a single cap.
* With no flop, no drop, a hand that ends before the flop pays no rake.
* With side pots, the rake is shared over the pots in proportion to their size, rounding the remainder to the larger remainders first.
* The rake collected is counted separately and shown in the session panel.

**Busting**
* Nobody is ever eliminated. A player who loses every chip rebuys, waits or leaves, depending on the rebuy setting.
* Rebuys never exceed the maximum buy-in.

**Seat changes**
* Top-ups, joining, leaving, sitting out and coming back happen only between hands.

**End of the session**
* The session runs until you stop it, or until fewer than two players can be dealt in and nothing can change that.

The independent rules audit checks every hand:
* blinds, straddle, action order, minimum raises, pots, rake and payouts;
* the session accounting: chips on the table + rake + chips taken away = chips bought in.

A problem is written to the oracle file as an `audit-problem` line. A correct table never writes one.

## 4. Let the Workbench play cash tables

1. Start the simulator with a cash format (section 1).
2. Start the Workbench with `START-DESKTOP.cmd` and open **Simulator controls**.
3. In step 1, choose **Table format: Six-max cash game** or **Eight-max cash game**.
4. In the **Cash game** row that appears, enter the same SB, BB, ante, straddle, rake percentage, rake cap and no-flop-no-drop
   setting as in the simulator. The values are in chips, and the defaults match the simulator defaults.
   The row says **valid**, or why the settings cannot be played.
5. Register the tables and continue as described for Milestone 4.0.

If the settings differ from the simulator's, the Workbench's hand tracker refuses the hands it cannot reconcile and does not
act on them. Nothing is guessed.

In a cash game the Workbench never reports a tournament end or an elimination. A player who busts and rebuys is tracked as
"busted" and continues.

The Workbench only ever sends input to the bundled simulator windows you registered. Every Milestone 4.0 safety mechanism is
unchanged: registration, the identity checks, the emergency stop, the click guard and the recognition check before automation
starts.

## 5. Where the results go

Every simulator table writes an oracle file to
`%LOCALAPPDATA%\EightMax-Test-Workbench\Acceptance-0.36.1\manual-<date>-<time>\`:

* For cash tables, each `hand-start` and `hand-complete` line carries a `cash` block. It holds the seat states, the straddle
  seat, the rake of the hand and the session totals with `reconciled: true`.
* Between hands, `cash-events` lines list the seat changes: joins, leaves, automatic and manual rebuys, top-ups, sitting out and coming back, and busted players who wait or leave.
* When a session ends because fewer than two players can be dealt in, a `session-complete` line gives the reason (`insufficient-players`). A session you end by closing the tables has no such line; its last `hand-complete` line holds the final accounting.

## 6. What is not in this milestone

* rising blind levels in tournaments;
* big-blind antes;
* ICM and payouts;
* a solver in the simulator;
* EightMax 5.24, or any change to the embedded EightMax 5.1 engine;
* button, Mississippi, double or sleeper straddles;
* run-it-twice, time banks, bomb pots and other house rules;
* a rake shared with jackpots.

## 7. For scripts

Command-line equivalents of the dialog:

```
runtime\node\node.exe tools\test-table-035.cjs --tables 2 --format cash-6max --stack-chips 10000 --sb-chips 50 --bb-chips 100 ^
  --straddle-chips 200 --rake-percent 5 --rake-cap 300 --no-flop-no-drop on --rebuy automatic --top-up-below 5000 --top-up-to 10000 ^
  --cash-events [--autoplay] [--bot-think-ms 800]
runtime\node\node.exe tools\test-table-035.cjs --check-setup --format cash-8max --stacks 10000,0,4000,20000,10000,0,10000,10000 --max-buy-in 20000
```

* `--stacks` gives one stack per seat; 0 means an empty seat.
* `--sitting-out 3,5` seats players who sit out from the start (seats numbered from 1).
* `--min-buy-in` and `--max-buy-in` default to 20 BB and to 100 BB or the largest stack.
* `--rebuy-amount` sets the rebuy (default: the maximum buy-in).
* `--check-setup` prints the validated setup, or the reason it is refused, and opens no window.
