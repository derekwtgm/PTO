# The live solver 5.40

What the app asks at every decision. It is added to the unchanged source of solver 5.39 (`build.sh`), as `mwcli --live540`.
Everything it says is an estimate.

| File | Content |
|---|---|
| `game540.hpp` | cards, table rules (the same as `app/engine`), and how a situation is described |
| `policy540.hpp` | the file with the learned strategy, `live540.dat` |
| `live540.hpp` | the live mode: replays the hand, works out what the opponents can hold, plays the hand to its end, mixes the choices |
| `learn540.hpp`, `train540.cpp` | how the strategy was learned (only for making a release) |
| `look540.cpp`, `match540.cpp`, `tune540.cpp` | looking at the strategy, matches between solvers, how strictly the estimates should count (only for measuring) |

Tests: `tests/solver`.

## What it learned, and how

The strategy was learned by playing against itself: external-sampling Monte Carlo CFR, in which later rounds count more.
All-in hands count as the mean of 12 ways to deal the rest of the board, which takes much of the luck out. How many hands
it played, for how long, and which file came out is written in `solver/learned.json` of the Workbench source.
Nothing is learned on the PC of the user.

- **Tables:** 2 to 8 players, 2 to 250 big blinds, equal and different stacks, with individual ante, big blind ante or none.
- **Choices:** fold, check or call, one opening size (2.2 or 2.5 big blinds, more after limpers), one size for each further
  raise, all-in. After the flop: a third and three quarters of the pot, one size for a raise, all-in when at most about
  three pots are left and always in answer to a raise. A bet that takes most of the stack becomes all-in. Opponents take in
  one of five raises 0.7 to 2.2 times as much and now and then do something odd, so that the answers to that are learned too.
- **Situations:** 361,920 can be told apart, each for all 169 starting hands, for 56 groups of hands (flop, turn) or for 30
  (river). 115,616 of them came up often enough to be in the shipped file; the others are rare or impossible. A situation is
  made of position, number of players, what was done, who raised first (somebody with few or with many players
  behind), the price of a call, the stack in relation to the pot, and the kind of board. The pot is what the player can win:
  who has 20 big blinds and meets an all-in of 100 plays for 20 of them. (While the shipped file was learned, the whole pot
  counted. That made a difference only when three or more players with different stacks were in a hand.) Chips between two
  fixed points are mixed from both. All hands of one situation have the same choices: `tests/solver/rules.test.js` checks that, because
  learning goes wrong without it.
- **Groups of hands:** on the flop by how the hand develops on all turns and rivers, on turn and river by the share of
  better hands, before the river also by the kind of draw.

**To learn again** (Linux, about 1.8 GB of memory; more minutes give a better strategy, and every run a slightly different one):

```sh
g++ -std=c++20 -O3 -march=native -fno-math-errno train540.cpp -o train540 -lpthread
./train540 flops flops.bin                                  # strength of all hands on all kinds of flops, once
./train540 train flops.bin memory.bin <minutes> [resume]    # "resume" goes on where the last run ended
./train540 write flops.bin memory.bin live540.dat           # the small file that is shipped
```

In the source ZIP of the solver these files are in `source/live540`; the three headers are in `source/native`, so add
`-I../native`.

What this leaves out: exact cards inside a group (blockers), what exactly happened on earlier streets, other bet sizes of
its own, and prize money: the strategy was learned for chips.

## What happens at a decision

1. The hand is replayed by the rules of the table. An impossible step is refused. What somebody bets beyond the chips of all
   others changes nothing.
2. For each opponent every possible hand gets a weight: how often the learned strategy would have acted like that with it.
   A small part (8 %) is kept for "plays differently", so no hand is ever quite impossible. After a raise far beyond the
   usual sizes, for example all-in with 100 big blinds, those hands count more that would also have called such a bet.
3. The rest of the hand is dealt 4,096 times, and every choice is played to the end with the same cards; everybody follows
   the learned strategy. When the two best are close, or the strategy takes the best one less than half of the time, 16,384 times.
   For our own later turns two ways are tried until it is clear which one is better: after the learned strategy, and without
   another chip. The better one counts, so a check does not look worse than giving up at once.
4. With prizes, chips count by the usual model for the chance of each place (Malmuth-Harville).
5. The share of each choice is its learned share, made smaller the more its value is behind the best: to about a third for
   every tenth of a big blind, or in large pots for every fiftieth of the pot. Before the flop it takes ten times as much,
   because there the learned strategy knows every single hand and later only groups of hands. A distance that can be chance is
   not punished much (one standard error: to a third). Every choice counts with a learned share of at least 3 %, so one that
   was never learned can be taken too, when its estimate is clearly the best. Shares below 5 % are dropped at the end.
   With prize money it takes only twice as much before the flop, because the strategy was learned for chips.
   A number from the app (0 to 999) then picks one. The same question always gets the same answer.

What the strategy never met while it learned is asked as what is most like it. A first raise to 3 or 4 big blinds counts like
the usual one to 2.5; a first raise to 20 counts like a third raise, because it is as large. With few chips these borders are
lower. With a straddle a seat counts like the one that has as many players behind it. Where nothing was learned at all, a
cautious rule says what the others do, and for its own choice only the estimates count.

How strictly the estimates count in step 5 was chosen by matches (`tune540.cpp`): the same deals were played with several
settings and with the learned strategy alone, against the learned strategy, against 5.39 and against four simple kinds of
players. The estimates expect that everybody plays like 5.40. When they decide nearly alone, 5.40 wins much more against
itself, but against players who are more careful or wilder than itself it plays worse than without them, above all before the
flop. The shipped setting keeps the gain and loses little against the others. For prize money the setting before the flop was
chosen separately, in the same way.

## What was measured

- **A game with a known solution** (`tests/solver/known.cpp`): two players with eleven big blinds, all-in or fold. The exact
  solution is calculated separately, and what was learned is compared with it.
- **Beliefs** (`tests/solver/beliefs.cpp`): what the live mode thinks the others hold is compared with what they hold.
- **Matches** (`tests/solver/matches.js`): against solver 5.39, against simple ways to play, and the live mode against the
  learned strategy alone. Every deal is played twice with changed seats. A match shows who wins between these two, not how
  good a player is.
- **What the estimates add** (`tests/solver/tuning.js`): the shipped setting and others against six kinds of players, compared
  with the learned strategy alone on the same deals.
- **Way of playing** (`tests/system/style.js`): how often it plays, raises and goes all-in in the finished app.

The results for the shipped file are in the records of the release (`evidence`: `solver.txt`, `matches.json`, `tuning.json`, `style.json`).
