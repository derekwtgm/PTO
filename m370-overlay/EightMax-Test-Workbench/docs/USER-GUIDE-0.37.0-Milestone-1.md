# EightMax Test Workbench 0.37.0 Milestone 1 - User guide (game formats)

This guide covers what Milestone 1 adds. Everything from 0.36.2 Milestone 4.0 (simulator, simulator controls, screen capture, diagnostics,
test launchers, emergency stop Ctrl+Alt+F12) works exactly as before.

## 1. What is new

The Workbench now has one central description of the game played at a table - the **game format**:

| Format | Seats | Blinds / ante (default) | Starting pot | Played by the simulator? |
|---|---|---|---|---|
| Eight-max tournament | 8 | 0.5 / 1 BB, individual ante 0.1 BB | 2.3 BB with 8 players | **Yes** (the operational baseline) |
| Six-max tournament | 6 | 0.5 / 1 BB, individual ante 0.1 BB | 2.1 BB with 6 players | No - configuration only |
| Eight-max cash game | 8 | 0.5 / 1 BB, no ante | 1.5 BB | No - configuration only |
| Six-max cash game | 6 | 0.5 / 1 BB, no ante | 1.5 BB | No - configuration only |

The starting pot is always **calculated** from the players dealt in: an eight-max table with two empty seats or two eliminated players
has a 2.1 BB starting pot. A six-max table is six seats - never an eight-seat table with two "eliminated" players.

## 2. The Game format panel

Open the dashboard (`START-EIGHTMAX.cmd` or `START.html`) and choose **Game format (0.37 preview)** in the left menu.

* **Format** - one of the four formats above.
* **Dealer button** - the seat with the button. Positions and order follow it.
* **Occupied** - untick a seat to make it empty. Positions skip empty seats.
* **Position** - UTG ... CO, BTN, SB, BB for the players dealt in (six players: UTG HJ CO BTN SB BB; eight: UTG UTG+1 MP HJ CO BTN SB BB;
  two players: BTN/SB and BB - heads-up the button posts the small blind and acts first before the flop).
* **Order preflop / postflop** - who acts first (1) to last on each street.
* **Status badges** - four separate statements: *Configuration supported*; *Simulator functionality implemented* or *Simulator: feature not
  yet implemented*; *Engine compatibility verified / not verified*; *Engine connection disabled*.
* **Engine compatibility (offline check)** - whether EightMax 5.1 (the embedded engine, unchanged) and EightMax 5.24 (described from its
  source, not connected) cover the format. Nothing is sent to any engine.
* **Save in this browser / Export file / Load file** - store a configuration. Damaged, edited or unsupported files are refused with the
  reason. Saving does **not** change what the simulator plays.

Optional features (cash-game rake and rake caps, straddles, rebuys, tournament payouts and ICM, automatic blind levels) exist only as
switched-off settings. A configuration that switches one on is refused: "reserved for a later milestone".

## 3. What did not change

* The simulator, its controls, automated input and every safety check: unchanged. The simulator still plays the eight-max tournament.
* EightMax 5.1 (`native/mwcli.exe`, build 7d08acc7eb4577ee) and all Windows executables: byte-identical to Milestone 4.0.
* EightMax 5.24 is not shipped, not started and not connected. The Workbench works without it.

## 4. Testing

See `READ-ME-MILESTONE-0.37.0-M1-TESTS.txt`: double-click `RUN-0370-MILESTONE1-TESTS.cmd`, press F, send back the ZIP.
