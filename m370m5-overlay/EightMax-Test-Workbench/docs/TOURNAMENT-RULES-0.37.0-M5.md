# EightMax Test Workbench 0.37.0 Milestone 5: tournament rules

These are the rules the simulator plays and the independent audit checks. They apply to the six-max and eight-max tournament formats.

The rules are written in two places:

- the header of `src/tournament-structure.js`;
- this document.

They are implemented twice, independently:

- the simulator (`src/sim-tournament.js`);
- the rules ledger and audit (`src/hand-ledger.js`, `src/sim-audit.js`).

Units are **chips**. At the first level of the default structure, 100 chips = 1 big blind. Prize amounts are **simulated units**, not money.

## 1. Structures

A structure has:

- a starting stack;
- an ante type: `none`, `individual` or `big-blind`;
- a progression: `fixed`, `time` or `hands`;
- a list of levels, each with a small blind, a big blind, an ante, and seconds or hands;
- a list of breaks: after level *k*, so many seconds.

**Validation.** The structure is checked before any table opens:

- blinds never decrease from one level to the next;
- the small blind is at most the big blind;
- with ante type `none`, every ante is 0;
- an individual ante is below the big blind;
- a big-blind ante is at most the big blind;
- at most 100 levels;
- level durations are 10 s to 10 h, or 1 to 10,000 hands;
- breaks are at most 2 h, and only between levels.

**Default.** The default (`fixed-25bb`) is the tournament the simulator has always played:

- stack 2,500;
- blinds 50 / 100;
- individual ante 10;
- that is, 25 BB at 0.5 / 1 / 0.1 BB, on one level that never ends.

Without any tournament option, the simulator, the setup dialog and the Workbench behave as in Milestone 4.

### Built-in presets

| preset | start | ante | levels |
|---|---|---|---|
| `fixed-25bb` | 25 BB | individual | fixed (default) |
| `standard-time` | 50 BB | individual | 10 min, 5-min break every 4 levels |
| `turbo-time` | 30 BB | individual | 5 min, 3-min break after level 6 |
| `hyper-turbo-time` | 15 BB | big-blind | 2 min |
| `deep-time` | 100 BB | big-blind from level 3 | 15 min, 10-min break after level 6 |
| `standard-hands` | 50 BB | individual | 12 hands, 1-min break after level 6 |
| `turbo-hands` | 30 BB | big-blind | 8 hands, 30-s break after level 4 |
| `hyper-turbo-hands` | 15 BB | none | 5 hands |

**Changing a preset.** Every value can be changed:

- level duration;
- ante type;
- progression;
- breaks;
- starting stack.

You can also give your own list of levels. Structures can be saved to, and loaded from, a versioned preset file (`eightmax-tournament-preset` version 1).

## 2. When levels change

**Levels change only between hands.** A hand is played to the end at the level in force when it started.

### Time progression

The schedule is absolute, measured on the tournament clock:

1. level 1 runs from 0 to *s1*;
2. then the break after level 1, if there is one;
3. then level 2, and so on.

The last level never ends. A hand uses the level in force when it **starts**. No hand starts during a break: the table waits until the break ends.

### Hand-count progression

Level *k* lasts *n<sub>k</sub>* hands, counted at the table. A break after level *k* starts when the last hand of level *k* is complete. The first hand of level *k* + 1 starts after the break.

### The tournament clock

- The clock runs during play and during breaks.
- Pausing the tournament stops the clock, and no hand is dealt.
- Resuming restarts the clock where it stopped.
- A pause asked for during a hand stops further actions in that hand until it is resumed.

## 3. Forced bets

**Order:**

1. individual antes;
2. small blind;
3. big blind;
4. big-blind ante.

A player whose stack is shorter than a forced bet posts all they have and is all-in. A player all-in from the forced bets does not act.

### Individual ante

Every player dealt in posts the ante. It is a contribution like any other chip. Side pots are made by contribution level, as the simulator has always done.

### Big-blind ante: payment order

The **big blind alone** posts the ante for the table. The **blind is posted first**, then the ante from what is left:

- a big blind who cannot cover both posts as much of the blind as possible, and the rest, possibly nothing, as the ante;
- the other players never pay any part of a short big-blind ante.

The big-blind ante is **dead money**:

- it does not count toward the big blind's wager;
- it is never returned as an uncalled bet;
- it goes into the **main pot**, which every player still in the hand can win.

**Heads-up.** The button posts the small blind. The other player posts the big blind and the big-blind ante.

### Short blinds

A blind shorter than its amount puts its player all-in. The amount to call preflop is still the full big blind, and the minimum raise is one big blind.

## 4. Pots and settlement

- Pots are built by contribution level, as before.
- Chips at a level that only **folded** players paid are dead money and go to the pot below. For example, a small blind folds above two players who are all-in for less.
  - The rules engine (`src/engine.js`, unchanged) stopped such a hand with *Pot has no eligible player*. This was the carried defect "Pot has no eligible player".
  - The tournament table (`TournamentTable` in `src/sim-tournament.js`) settles the hand instead.
  - The independent ledger audit checks that settlement (section 8).
- Split pots are shared equally. Each **odd chip** goes to the winners in seat order starting from the **left of the button**, one at a time.

## 5. Eliminations and finishing places

- A player with no chips at the end of a hand is eliminated in that hand.
- If *R* players started the hand and *E* of them are eliminated, they take places *R* − *E* + 1 … *R*.
- The last player with chips finishes **first**. The tournament is complete when fewer than two players have chips. It ends before the next level or break would begin.

### Simultaneous eliminations

When several players are eliminated in the same hand:

- the one who **started that hand with more chips** (before antes and blinds) finishes higher;
- players eliminated in the same hand **with the same starting stack tie**. They share the places they occupy.

## 6. Payouts

- A payout structure is a simulated prize pool (whole units) and a share for each paid place, in basis points.
- The shares add up to exactly 100 % and never increase from one place to the next.
- At most 8 places can be paid, and never more places than players.

Presets:

- `winner-takes-all`;
- `top-2`: 65 / 35;
- `top-3`: 50 / 30 / 20;
- `top-4`: 40 / 30 / 20 / 10;
- or custom percentages.

**Amounts.** prize(*k*) = floor(pool × share(*k*)). The units left over by the rounding go one each to 1st, 2nd, …, in order. The amounts always add up to the pool.

**Ties.** Tied players split the prizes of the places they occupy equally. The units left over by that split go one each to the tied players, in seat order starting left of that hand's button.

Places beyond the paid places win 0.

## 7. Save, load and restart

A tournament is saved **between hands** only. A save asked for during a hand is written when the hand ends.

**File format.** `{ format: 'eightmax-tournament-state', version: 1, crc32, body }`:

- the body holds the setup, the structure, the payouts, the table and the clock;
- it also holds the finishing places recorded so far and the audit position.

**Loading checks:**

| problem | refused with |
|---|---|
| a CRC-32 mismatch | `corrupted-state` |
| an impossible state that passes the checksum, for example chips not conserved, a finished player who still has chips, a finished tournament without a winner, a running one with a winner, or stakes that do not match the saved level | `corrupted-state` |
| another format | `unsupported-format` |
| another version | `incompatible-version` |
| a table format, seat count, structure or payout structure this Workbench cannot play | `incompatible-state` |
| a save asked for during a hand, by a caller that cannot wait for the hand to end | `save-during-hand` |

**Restart** starts the same tournament again from its first hand, with the same setup.

## 8. What the independent audit checks

`src/sim-audit.js` checks every hand. It uses the rules ledger (`src/hand-ledger.js`), which is written separately from the simulator.

For each hand it checks:

- positions, blinds, action order, legal amounts, side pots, payouts and chip conservation, as before;
- **the level**, computed on its own from the structure:
  - from the hand-start clock (time), or from the hand count (hands);
  - no hand dealt during a break;
  - the stakes and ante type the table used;
- **the big-blind ante**: blind first, ante from the remainder, dead money in the main pot;
- **finishing places and prizes**, recomputed from the eliminations, starting stacks and button.

Resumed tournaments are audited across the save and load.

## 9. What is not here

- **No ICM in play.** ICM (`src/icm.js`) is an offline calculator. Nothing that deals, decides, tracks hands, captures the screen or sends input uses it.
- **No solver.** Decisions in the simulator are the scripted test policy or the operator. No solver is connected.
- **No rebuys or add-ons in tournaments, and no multi-table balancing.** Each table is its own tournament.
