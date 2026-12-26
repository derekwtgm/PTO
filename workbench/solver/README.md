# The live solver 5.41

What the app asks at every decision, and what the study library calculates with. It is added to the unchanged source of solver 5.39 (`build.sh`),
as four new modes of the program `mwcli`. The older modes `--live540` (described in `README-5.40.md`) and `--live539` stay as they are.
Everything it says is an estimate. It is not a proven perfect strategy: how much a perfect opponent could still win against it is measured and reported, see "What is measured".

| File | Content |
|---|---|
| `game541.hpp` | groups of hands, kinds of boards, how a situation is described, which bet sizes are known there |
| `policy541.hpp` | the file with the learned strategy, `live541.dat` |
| `prizes541.hpp`, `worth541.hpp` | what chips are worth in prize money: one table; whole tournaments with players at other tables |
| `model541.hpp` | what the hands so far say about how one opponent plays, and how that changes what is expected |
| `river541.hpp` | solves the river between two players for all their possible hands |
| `live541.hpp` | the calculation at a decision |
| `players541.hpp` | practice opponents with a fixed style (calls everything, wild, tight and others) |
| `modes541.hpp`, `live541.cpp` | the four modes: `--live541` a decision, `--read541` what a finished hand says about the players, `--node541` the strategy for all hands, `--spot541` situations for training |
| `learn541.hpp`, `train541.cpp`, `equity541.cpp` | how the strategy was learned (only for making a release) |
| `exploit541.cpp`, `known541.cpp`, `gain541.cpp`, `match541.cpp`, `tune541.cpp`, `recognise541.cpp`, `rules541.hpp` | only for measuring |

Tests: `tests/solver`. The exact form of a question stands at the top of `live541.hpp`.

## What it learned, and how

By playing against itself: external-sampling Monte Carlo CFR, in which later rounds count more. Nothing is learned on the PC of the user.
What the shipped file has behind it (deals, hours, number of situations, its checksum) is written in `solver/learned541.json`.

- **Tables:** 2 to 8 players, 1 to 300 big blinds, equal and different stacks, individual ante, big blind ante or none.
- **Depth:** 19 fixed depths from 1 to 300 big blinds, each learned by itself. This matters more than anything else: learned for all depths together, the strategy was the average of several right ones and fitted none (the trials stand in `docs/records/6.14.md`).
  A depth between two of them is mixed from both. After the flop there are 14 depths for two players and 4 for more, and while it learns only the nearest one counts there, which fits better than learning the mixture. A table where only two were dealt in is also kept apart from the two blinds of a full table: before the flop and on the flop.
  On turn and river the number of a situation no longer says who raised before the flop once somebody has bet on the flop; there about 5 % of what is learned for tables of two comes from the blinds of fuller tables.
- **Two strategies in one file:** one for chips, and one for prize money. The second was learned at one table with random stacks, where two to all places are paid, from equal prizes to steep ones
  (the first prize is at most 71 % of all; when the winner takes all, prize money and chips are the same, so the first strategy is right). A situation there also says how much more a lost chip costs than a won one brings,
  for the player and for the opponent. Players at other tables were not part of the learning; at the table they count through these two numbers and through the values of the prize money.
- **Sizes it knows.** Before the flop: three sizes to open, two for each of the next two raises, one after that, and all-in. After the flop: a third, three quarters and one and a half of the pot, two sizes for a raise, and all-in.
  Which of them exist depends on the depth. At the table more sizes are valued, see below.
- **Situations before the flop:** position and players behind, how many have called, how often it was raised, by whom (somebody with few or many players behind), the size of the raise, who acts first later, the depth, the antes.
- **Situations after the flop:** the street, who acts when, the price of a call, who has bet on the streets before and how much, what happened before the flop, what is behind in relation to the pot, 12 kinds of boards.
  With two players left all that is told apart finely, with more players coarsely. A situation between two fixed points is mixed from both.
- **Groups of hands:** before the flop all 169. On flop and turn 16 levels of strength, which also count how a hand can still improve on all cards to come, times four kinds of draws. On the river 48 levels by the share of better hands,
  and 16 for hands that hold a high card of the suit of a possible flush (such a card makes bluffs better and calls better).

How one step of learning works: a deal is made for the whole table. For the player who learns, 64 hands are followed at once, and for each opponent 64 hands are weighed by how likely they are after what this opponent has done.
Before the flop the chances of an all-in come from a table with the exact numbers for all 169 starting hands against all 1,326 hands; on flop and turn from 12 ways to deal the rest. What a mistake costs counts in relation to the pot, because
the same situation comes up with small and with huge pots.

A situation gets room in the memory when it comes up again. Until then, and when there is no room left, it is played like the most similar situation that has room. When the memory is nearly full, the situations that were met least are forgotten,
but none that would get into the shipped file. So a run can go on for as long as one likes.

**To learn again** (Linux with AVX-512 or AVX2; 6 to 12 GB of memory; every run gives a slightly different strategy):

```sh
g++ -std=c++20 -O3 -march=native -I../native train541.cpp -o train541 -pthread      # -I only in the source ZIP
g++ -std=c++20 -O3 -march=native -I../native equity541.cpp -o equity541 -pthread
./equity541 equity.bin                                                # chances before the flop, once
./train541 tables tables.bin                                          # strength of all hands on all kinds of flops and turns, once
./train541 train tables.bin equity.bin chips.mem <minutes> chips      # goes on where chips.mem ends; saves it every 20 minutes and at the end
./train541 train tables.bin equity.bin prizes.mem <minutes> prizes
./train541 write tables.bin equity.bin chips.mem prizes.mem live541.dat
```

## What happens at a decision

1. The hand is replayed by the rules of the table. An impossible step is refused, nothing is guessed.
2. For each opponent every possible hand gets a weight: how often the learned strategy would have acted like that with it. A small part is kept for "plays differently", so no hand is ever quite impossible.
   What is known about how this opponent plays changes these weights and what is expected of him from now on (next section).
3. The choices are listed: those the strategy knows and, in between, more sizes. After the flop 20, 25, 33, 50, 66, 75, 100, 125, 150 and 200 % of the pot and all-in, where the rules allow them.
4. Each choice is valued, in one of three ways. *Exactly*, when only a call or a fold is left against one opponent. *Solved*, on the river between two players: the rest of the hand is calculated for all hands both can have, with the cards that
   each hand takes from the other one. *Played*, everywhere else: the rest of the hand is dealt 1,024 to 16,384 times and played to the end with the same cards for every choice; everybody follows the learned strategy, corrected by what is known.
   When the likely hands of several opponents overlap so much that independent draws nearly always clash, one hand after the other is drawn anew, and two players at a time share out their four cards again; `check541 clashes` compares this with a full count.
   For our own later turns three ways are tried: after the learned strategy, without another chip, and without folding again. The best one counts.
5. With prizes, chips count by the usual model for the chance of each place (Malmuth-Harville), with the players at other tables.
6. The share of each choice is its learned share, made smaller the more its value is behind the best. A distance that can be chance is not punished much. A number from the app (0 to 999) then picks one.
   The same question always gets the same answer: the amount of work depends on the question, never on the clock.

## Opponents who play differently

Everybody is expected to play the learned strategy until the hands show something else. After each hand `--read541` compares every decision with what the learned strategy does there with the hands this player can hold. Six kinds of decisions are
kept apart (before the flop: nobody has raised, one raise, more; after it: no bet, a bet, a raise), and for each: folds, calls, raises and all-ins, the size of the bets, and what the cards shown at the end say about whether he does it with any hand.

What is seen counts only when three conditions hold; how strict they are can be set in the app:

1. All decisions of the player together must prove that he does not play like the learned strategy. The proof is a bet at fair odds: before each decision something is laid on what is expected of him by now, and what he does pays as if he played the
   learned strategy. Somebody who really plays like it, also with slips in up to 3 of 100 decisions, lets such a bet grow to the n-fold in at most one of n sessions, no matter how often one looks (Ville's inequality). So the setting is also a
   guaranteed limit for false alarms: 1.2 % of the sessions (careful), 13.4 % (normal) or 45.3 % (quick). `recognise541.cpp` measures how many there really are; there were always fewer. `--read541` says how sure the solver is (`sure`).
   The stake is shared out from the start: half of it on what has been learned about this player so far, the rest on nine common habits (gives up too often or hardly ever, raises too often or hardly ever, all-in too often, plays too few or too many
   hands, bets too much or too little). Each part is a fair bet of its own, so the limit stays the same, and a common habit is noticed earlier. Where a forecast says the same as the strategy, nothing is staked.
2. Enough decisions of the kind were seen.
3. The difference is larger than what chance alone explains. Only the part beyond that counts.

So after a few hands nothing changes, and against somebody who plays like the strategy nothing changes later either. Switched off, the baseline strategy stays as it is.

## What is measured

- **A game with a known solution** (`known541.cpp`): fold or all-in between two players. The exact solution is calculated separately with exact chances; what the learner finds is compared with it.
- **Rules, prize money, river** (`tests/solver/check541.cpp`): random hands against the rules, prize money against the plain definition, the river against a small game with a known solution.
- **The best answer** (`exploit541.cpp`): somebody who knows the learned strategy learns to play against it. What he wins is a lower bound for what the strategy can lose; a stronger search finds more, so numbers of different searches must not be compared.
- **What the calculation adds** (`gain541.cpp`): the calculated decision against the learned one, decision by decision, against opponents whose style is known exactly.
- **Noticing how somebody plays** (`recognise541.cpp`): after how many hands the solver begins to adjust to a player, and how often it does so with somebody who plays exactly like itself. For that second number there is a mathematical limit.
- **Every position before the flop** (`tests/solver/positions.js`): 2 to 8 players, 3 to 300 big blinds, the big blind against raises and calls of every other position; it looks for contradictions such as aces that are given up.
- **Matches** (`match541.cpp`): against 5.40, 5.39 and simple styles; every deal is played twice with changed seats. A match shows who wins between these two, not how good a player is.
- **Settings** (`tune541.cpp`): how strictly the values count in step 6 was chosen from recorded decisions and confirmed with new ones.

The results for the shipped file are in the records of the release.

## What is left out

Exact cards inside a group of hands count only on the river between two players and in all-in calls. With three or more players the strategy is coarser, and no method guarantees that self-play ends at a balance there. Agreements between players, time,
and what somebody shows on purpose do not exist for it. The model for prize money gives equal skill to everybody and does not know about blinds that will rise.
