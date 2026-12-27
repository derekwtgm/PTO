# Development record, milestone 6.14 (Workbench 0.37.0, solver 5.41)

Working notes in the order of the work. Numbers come from runs on the development machine (Linux, 4 virtual processors, 15 GB, no graphics card) unless another place is named.

## 25 December 2026

- Read again before anything was changed: the source of 6.13 and of solver 5.40 and 5.39, all older versions in both repositories, the Windows test runs of earlier milestones, and the open points of the 6.13 report.
- Measured what limits solver 5.40. With two players and 25 big blinds the best answer to its learned strategy wins 183.7 +- 0.5 big blinds per 100 hands (a lower bound: more learning can only find more).
  Reasons: too little learning for the number of situations, only three kinds of prices, few sizes. Almost all of the loss is after the flop: it gives up far too often and raises too rarely.
- New description of situations for 5.41 (`solver/game541.hpp`): 9,691,920 instead of 361,920 situations, 18 depths from 1 to 300 big blinds, three sizes for bets and raises besides all-in, four prices, up to three opponents told apart,
  who bet last in the two rounds before, what was raised before the flop, 12 kinds of boards, 64 groups of hands after the flop, which also count how a hand can still improve.
  Situations between two fixed points are mixed from both. Check: 23,385,397 random decisions, no fault.
- Prize money (`solver/prizes541.hpp`): checked against the plain definition, difference below 1e-15. Own risk and risk of the opponent are part of the description, and the strategy for prize money is learned apart from the one for chips.
- Learning (`solver/learn541.hpp`, `solver/train541.cpp`): saves its state every 15 minutes and goes on from there. First trial: 1.5 minutes only with two players and 25 big blinds; the best answer to the result wins about 2.8 +- 0.3 big blinds per 100 hands,
  against 183.7 for 5.40. With four times as many groups of hands the best answer finds no more in the same time, so 64 groups are enough for now.
- 19:50 UTC: the long training has begun, chips and prize money in turns.
- Exact chances before the flop (`solver/equity541.cpp`): every starting hand against every other hand over all boards, 0.9 MB. Aces against kings .826368 / .812558 (same / other suits), as the exact calculation of 5.39 says.
- Prize money for whole tournaments (`solver/worth541.hpp`): Malmuth-Harville with players at other tables, calculated with exponential finishing times. Largest difference from the plain definition over 60 random tables 1.8e-6 of all prizes;
  1,000 equal players 0.001000000 each; bubble with 101 players and 100 prizes 0.009901077 (exact 0.009900990).
- Opponent model (`solver/model541.hpp`): each action is compared with what the learned strategy does with the hands the player can hold. Six kinds of decisions, four actions, bet sizes, shown cards. Only the part of a difference counts that is
  larger than z standard errors, and only after enough decisions of the kind.
- River between two players (`solver/river541.hpp`): solved for the assumed hands with all combinations and card removal, ten bet sizes and all-in. Known small game (pot 10, 10 behind, aces and queens against kings): aces bet always, queens bluff 50.0 %,
  as theory says; distance from the solution 0.0065 % of the pot after 400 rounds.
- Live calculation (`solver/live541.hpp`, `solver/modes541.hpp`): sizes of 20, 25, 33, 50, 66, 75, 100, 125, 150 and 200 % of the pot and all-in after the flop, more sizes before it. 800 random hands: no wrong answer.
  The answers are the same with five compiler settings, so Linux and Windows will agree. Four modes: a decision, reading a finished hand, the strategy for all hands, situations for training.
- Measuring method (`solver/gain541.cpp`): what the live calculation adds to the learned strategy alone is measured decision by decision against players whose style is known exactly. That needs far fewer hands than matches.
  First results with a stand-in strategy (1 minute of learning): against a player who calls everything the live calculation wins 4 +- 61 big blinds per 100 hands more than the learned strategy, after 100 hands seen 352 +- 93; against a player who plays like
  the strategy itself the adjusting changes nothing that can be measured (72 +- 19 without, 76 +- 16 with it).
- Before the source of the solver was touched, 80 answers of the released 5.40 were recorded (`tests/solver/fixtures/decisions-5.40.json`). The new program gives the same 80 answers.
- The parts of the milestone are built at the same time; how they fit together stands in `docs/design-6.14.md`.

### Later on 25 December: a better measure, and a better way to learn

- **The first search for the best answer was too weak.** It followed one hand at a time and found only part of what can be won. The new search (`solver/exploit541.cpp`) follows 64 hands at once and finds far more. All numbers above that say
  "best answer" (183.7, 2.8) come from the old search; they must not be compared with those below, and they are measured again for the final report.
- The learning program was written new in the same way (`solver/learn541.hpp`): one walk through a hand teaches 64 own hands; for each opponent 64 hands are weighed by what they have done so far; the shares are noted for all of them.
  Before the flop the exact chances are used.
- Checked with a game that has a known solution (`solver/known541.cpp`, fold or all-in, two players, exact chances; the solution is calculated separately). What is left to win against the learned strategy, in big blinds per 100 hands:
  10 big blinds 0.005, 7 big blinds with ante 0.007, 20 big blinds with ante 0.023. With 10 big blinds: all-in 58.29 % (exact 58.28 %), call 37.42 % (exact 37.38 %).
- Two trials that did not help or did harm, and what was changed: noting the shares only for the hand that was dealt starves the average when all kinds of tables are mixed (now all 64 hands count, with their weights); counting mistakes in
  big blinds lets the few huge pots decide what is learned for the many small ones (now mistakes count in relation to the pot). Best answer after the same small amount of learning, two players, 1 to 300 big blinds mixed:
  measured with 25 big blinds 99.8 +- 0.8 (by pot), 116.9 +- 0.8 (half way), 125.1 +- 0.7 (big blinds); with 100 big blinds 197.1 +- 1.8, 193.7 +- 1.9, 190.5 +- 1.7, so no real difference there.
- New layout of the situations: pots with two players finer (how much was bet on the streets before, what happened before the flop), pots with more players coarser. 7,514,640 numbers instead of 9,691,920, about half a million of them come up in practice.
- 22:09 UTC: the long learning began again with this program, chips and prize money in turns; the state is saved every 15 minutes.

### Evening of 25 December: how the learning goes on, and more checks

- **More learning helps a lot with deep stacks.** The best answer that a search of 0.1 million deals finds against the learned strategy (big blinds per 100 hands; a lower limit of what can still be won):
  two players with 100 big blinds 411.4 +- 3.2 after 10 minutes and 78.0 +- 1.3 after 30 minutes; with 25 big blinds 126.1 +- 1.5 and 60.2 +- 0.5. The poor numbers with deep stacks in the first trials were only too little learning.
- **Situations that were seldom met lean on similar ones.** When the strategy file is written, every situation gets up to 200 meetings of its neighbours added (same choices, one step more or less in stack depth, sizes or board). Best answer after 30 minutes
  of learning, without and with it: 60.2 and 57.2 +- 0.5 (2 players, 25 BB), 78.0 and 67.1 +- 1.3 (2 players, 100 BB), -15.4 and -15.0 +- 1.2 (6 players, 50 BB; negative: the search was too short to find a win).
- Two more trials with the learning rule, both worse and not taken: later rounds count more (2 players, 100 BB: 222 instead of 197), a lower limit for regrets (315 instead of 197).
- More tables with two and three players are dealt while learning, because they need the most.
- **Checks with prize money** (`solver/known541.cpp`): the small games now have prizes and players who have folded. Exact and learned shares differ by at most 0.2 percentage points, still to win at most 0.07 % of the prize money per 100 hands.
- **Chances counted a second time** (`tests/solver/check541.cpp chances`): a plain second way to compare hands, all 1,712,304 boards; no other winner in 300,000 comparisons, largest difference 0.0000067.
- **Estimated values against exact ones** (`check541 calls`): in 400 random calls that end the betting 94 % lie within 1.96 standard errors.
- New programs for the reports: `tests/solver/validation.js` (all mathematical checks), `tests/solver/matches541.js` (the matches of the three versions, the same cards for all), `solver/record541.js` (how the strategy was learned).

### Noticing how somebody plays: a test with a guarantee

- `solver/recognise541.cpp` measures after how many hands the solver begins to adjust to a player, and how often it does so with somebody who plays exactly like itself. The first form of the opponent model failed the second question:
  after 100 hands it had begun to adjust (a little) in 5 of 6 sessions with a perfectly normal player. It looked at 24 numbers for each player, and one of them is always unusual.
- Now all decisions of a player together must prove that they play differently before anything counts. The proof is a bet at fair odds against the learned strategy (`Seen::note`): somebody who plays like it, also with slips in up to 3 of 100
  decisions, lets this bet grow to the n-fold in at most one of n sessions, no matter how often one looks (Ville's inequality). What is usual is now worked out with the hands that somebody would hold who plays the learned strategy, not with
  what is already believed about them. The size of raises is part of the same bet.
- Measured with 300 sessions of 300 hands, six players, 50 big blinds, somebody who plays like the solver: adjusted at any time in 0 % (careful), 4.0 % (normal) and 14.7 % (quick) of the sessions; the limits are 1.2 %, 13.4 % and 45.3 %.
  `--read541` says how sure it is (`sure`).
- From the study library: `--live541` prints the chance error of each difference (`noise`); with a known way of playing (`against`) a raise counts as the nearest one that this player makes, before that most hands had no result.
- When the likely hands of many opponents overlap so much that random draws nearly always clash, the solver now changes one hand after the other (Gibbs sampler) instead of giving up.

### Night of 25 to 26 December: known habits, a check of every position

- **The bet that proves a habit now also knows common habits from the start** (`Way` in `solver/model541.hpp`): half of the stake goes on what has been learned about the player so far, the rest on nine habits (gives up too often or hardly ever, raises
  too often or hardly ever, all-in too often, plays too few or too many hands, bets too much or too little). Each part is a fair bet of its own, so the limits for false alarms stay the same. Each player now has 141 numbers instead of 131.
- **Corrected in the same night:** at first every decision cost a little of the stake, also where a habit says nothing about the action, and the forecasts were too extreme. The player "folds" (called "gives up one and a half times as often" at that time; counted again in the review it is a tenth to a quarter more often) was
  therefore noticed in only 12 % of the sessions with six players. Now nothing is staked on a decision when the forecast itself expects no win there, and the forecasts are milder.
  Measured with 40 sessions of 300 hands for each habit; hand after which half of the sessions had begun to adjust (careful / normal / quick):

  | habit | six players, 50 big blinds | two players, 25 big blinds |
  |---|---|---|
  | calls every bet | 17 / 8 / 4 | 15 / 6 / 3 |
  | raises every second time | 40 / 15 / 7 | 41 / 20 / 9 |
  | all-in with nearly every second hand | 42 / 16 / 7 | 41 / 17 / 7 |
  | raises far too often | 65 / 30 / 10 | 48 / 29 / 10 |
  | plays few hands | 81 / 55 / 37 | 41 / 17 / 7 |
  | plays by the dice | 43 / 21 / 12 | 49 / 22 / 10 |
  | bets of twice the usual size | 89 / 34 / 15 | 39 / 15 / 8 |
  | gives up too often against bets | more than 300 / 268 / 155 | 206 / 138 / 80 |

  All habits but the last one were noticed in every session. The last one is the hardest to see, because the learned strategy itself often gives up against bets: noticed at some time within 300 hands in 33 / 58 / 73 % (six players)
  and 70 / 85 / 90 % (two players) of the sessions.
- **False alarms** (300 sessions of 300 hands each with somebody who plays exactly like the solver; share of the sessions in which it adjusted at any time): 0 / 3.3 / 17.0 % with six players, 0.7 / 4.3 / 24.3 % with two players.
  The bets can never give more than 1.2 / 13.4 / 45.3 % on average, however long a session is. An adjustment made by mistake is small and goes away again: after 300 hands at most 0.7 % of the sessions still had one.
- **Hands that nearly always clash** (several opponents who can hold only a few cards): the draws could stay with one combination for a long time. Now two players at a time also share out their four cards again. `check541 clashes` counts all combinations
  and compares: in 200,000 deals the largest difference was 0.14 percentage points, as chance explains.
- **Every position** (`tests/solver/positions.js`): 449 situations from 3 to 300 big blinds, at tables of 8, 6, 3 and 2 players, no contradiction. Aces are given up in at most 1 % of the cases in a few seldom situations, remains of the early learning. (Later 5,904 situations and one more question, see "A small raise was answered like an all-in".)
- **The check with small games was five times stricter with prize money than with chips** (one deviation was measured against the whole prize money). It failed for this reason in one run; now both are measured alike, and it passes.
- **Leaving out small shares does not make the strategy better.** Tried after 60 minutes of learning with chips: shares below 2, 5 and 10 % left out, and shares rounded to tenths. What the best answer wins against it (big blinds per 100 hands) stays the same
  within the error with two players and 25 big blinds (49.5 ± 0.7 as it is, 50.4 to 51.5 for the others) and with six players and 50 (-29.7 ± 1.9 as it is, -27.4 to -30.8), and is no better with two players and 100 (42.7 ± 2.4 as it is,
  42.9 to 47.4). The file, packed, would be 14 % smaller at 5 %. So the strategy is written as it was learned.

### First tests on real Windows (26 December, from 01:07 UTC)

Until now the app had only ever run under Wine. This was the first round on computers of GitHub: Windows Server 2025 (10.0.26100), four logical processors, no graphics card, Microsoft Edge. It is Windows itself, but not Windows 11 and not the user's PC.
The build was a test build (8503683a67d223d0) with a strategy learned for two minutes only.

- **Microsoft Defender** (signatures 1.467.175.0 of 25 December): no threat in Setup, in the ZIP and in the unpacked program, neither offline nor with the check in the cloud; with real-time protection switched on, nothing was taken away and nothing reported.
- **Setup and uninstaller:** 27 of 30 checks passed. Two failures were mistakes in the tests (Windows refuses to make `C:\` even when it is there). The third was a **real fault that Wine never showed**: the last page of the uninstaller cut off the path of a folder
  when the user name is long, because such a path has no space where the line could end. Corrected for all four pages, with a test of its own.
- **Launcher:** 66 of 69 checks passed, 5 more are not possible there. Among those that passed: the check and repair of the files, real play in Microsoft Edge, the emergency stop with the button and with Ctrl + Alt + F12, very long and odd folder names, a solver that is taken away
  during play. The failures: Windows gives the only button of a message another number than Wine, and Node has a right to write into a folder that is closed to everybody else when it runs as an administrator (both mistakes in the tests); the version number of the launcher was still 0.37.0.13.
- **Whole app:** Setup installed without questions in 9.2 seconds, the program was ready after 1.5 seconds and tested its solver. Then the round stopped at START, as expected: the page of this test build did not yet offer solver 5.41.
- **Ten tables for ten minutes, twice:** 3,550 hands and 26,166 decisions in the first run, 127 finished tournaments, 16 of 16 disturbances ended well (a solver or the service ended by force, files taken away, the page closed, wrong answers and more). No crash, no action at a wrong table, twice, too old
  or against the rules. A decision took 220 ms in the middle, 406 ms at 95 %, 544 ms at 99 %. **Both runs failed all the same**, at the same hand: 42 answers were too late and the table went on hold (99.84 % in time instead of 99.9 %).

### What the run on Windows found: a wrong calculation on the river

The hand in question: four players see the river, one goes all-in, two fold, the last one has to decide. The solver calculates the river exactly when two players are left. It took the river from its start, and there four players were still in the hand:
the two who had folded were taken for the opponent. So the answer was wrong (what was still missing at the end was 5 times the pot, where .01 is usual), and it took 13 to 17 seconds instead of 30 ms.
Now the game of two begins when the last of the others folds, with the hands that both can hold at that moment. The question above takes 21 to 34 ms, and nothing is missing any more. A test with three such hands was added; it fails with the old program.

### Night of 26 December: one strategy for many depths fits none

The new strategy did not get better with two players and 25 big blinds, no matter how long it learned: 45 minutes left 68.9 +- .7 big blinds per 100 hands to the best answer, 105 minutes (157 billion decisions) 68.2 +- .5. So something in the way of learning was wrong, not the time.
A series of short trials showed what it was (what the best answer wins, in big blinds per 100 hands; two players; chance +- .2 to .8):

| What was learned together | 25 BB | 100 BB | 12 BB |
|---|---:|---:|---:|
| all tables, 105 minutes | 68.2 | | |
| only this one table | 3.3 | | |
| two players, 20 to 32 BB | 10.5 | | |
| two players, 7 to 45 BB | 22.1 | | |
| two players, 1 to 320 BB | 41.4 | | |
| two to eight players, 20 to 32 BB | 25.8 | | |
| the same, but tables where only two were dealt in kept apart from the two blinds of a full table | 10.4 | | |
| two players, 1 to 320 BB, six classes of depth after the flop | 15.5 | 50.0 | 12.5 |
| two players, 1 to 320 BB, eight classes of depth, finer steps of the chips behind | 15.9 | 18.0 | 13.2 |
| two players, 90 to 110 BB only | | 0.3 | |

Two things had been lumped together that do not belong together. First, a table where only two were dealt in and the two blinds of a full table, who fight for a pot that all the others have left. Second, and much more important, different depths:
the average of the right play for 15, 25 and 60 big blinds is right for none of them. An attempt to tell depths apart by the size of the raises did not help (40.5 at 25 BB) and was taken back.

So the new list of situations keeps 19 depths apart from 1 to 300 big blinds (before the flop all 19; after it 14 with two players left and 4 with more), and tables where only two were dealt in apart from all others.

**How much has to be learned for one depth.** Only two players and 25 BB, new situations, the best answer wins (+- .3): after 80,000 deals 44.1, after 160,000 13.6, after 320,000 2.7, after 640,000 -0.6. So the loss goes to nothing, and it needs about 0.3 million deals
for each depth (a deal teaches 64 hands of each player at once, so these are 2.8 billion decisions). Changes of the rule of learning were tried at 80,000 deals and did not help: averages weighted by the square of the time 44.9, a floor under the regrets 53.8 to 62.2; the rule stays as it was.
When a situation gets room in the memory only after it has come up several times, the memory lasts longer, but 8 times cost too much (now: once).

**Learning only at tables with exactly these 19 depths was a mistake:** 42.1 at 25 BB, but 94.8 at 28 BB, between two points of the list, and 56.9 at 85 BB. So the tables have any depth.

**How a depth between two points is learned and played** (two players, tables from 20 to 32 BB, 0.8 million deals, best answer in BB per 100 hands, +- .4). 25 BB is a point of the list, 28 BB the middle between two:

| Learned | Played | 25 BB | 28 BB | 22.4 BB | 30 BB |
|---|---|---:|---:|---:|---:|
| after the flop at the nearest depth, before it as a mixture | in the same way | 3.1 | 13.0 | 5.7 | 7.9 |
| as a mixture of the two nearest | as a mixture | 11.4 | 3.1 | 4.4 | 7.2 |
| after the flop at the nearest depth, before it as a mixture | as a mixture | 3.1 | 2.3 | 3.3 | 6.2 |
| at the nearest depth, before the flop too | as a mixture | 1.5 | 5.3 | 25.3 | 13.1 |
| at the nearest point in every respect (price, chips behind ...) | as a mixture | 10.7 | 23.2 | | |

The third line is what 5.41 does. A point that learns from half as wide a surrounding fits its own depth better, and between two points the errors of both cancel out. Before the flop this does not hold: at a depth between two points both ways to play are
mixed there, and what is learned for later must have met this mixture. For the other properties it does not hold either, because at a table they take only a few values.
The search for the best answer was made sharper for this comparison: whoever learns at one single depth now uses one point of depth only. Before, it found less between two points (it had found -3.4 where it now finds 3.1).

**A smaller strategy file.** Which situation borrows from which took 145 of 236 MB. Now equal dozens of situations are stored only once: 154 MB for the same content (all 101,299,860 situations compared, no difference).

### A line that stood behind a comment

On 26 December one of the checks of the study library showed that "this player calls everything" (and every other known way of playing) changed nothing in the values of 5.41. The reason: in `modes541.hpp` a line of the program had slipped behind the `//` of the comment before it, so the compiler never saw it. The test
of that time only asked whether an answer came. Now it asks whether the values move in the right direction (a bluff against somebody who calls everything must be worth less than against somebody who folds), and all files were searched for other lines of this kind: there is none.
An independent reviewer found the same fault on their own and counted river hands exactly: with the corrected line the values are right (-3.84 against -3.83 exact, 30.69 against 30.73, -35.91 against -36.37).

### What an independent review of the learning found

Somebody who did not write it went through the learning. The mathematics is right: the parallel method was compared with a plain walk through the game, 3,111 numbers, mean squared deviation 1.03, 1.03 and .98 (1 is what chance gives). But there were three weak points in the way the long run was set up. All three are corrected.

**1. Room in the memory.** The run was to use 7 GB, and after 15 minutes (53 billion decisions) 6.08 GB were full. Situations that came up later would have got no room, and those were played with all choices equally often, all-in too, by the player who learns and by all the others.
- Each group of hands had room for six choices, also where only two or three exist. Now it has room for the choices of its situation: 3.13 GB instead of 6.08 GB for the same content, and learning became 4 to 42 % faster in four short runs with one thread on a busy machine. Checked: the older file, converted, gives the same strategy file byte for byte,
  and with one thread the old and the new program learn exactly the same.
- A situation without room is now played like the most similar one that has room (one step away in one property, the same choices), in the learning too. When the memory is more than 70 % full at a checkpoint, the situations that were met least are forgotten, but none that would be shipped.

Two players, 20 to 32 big blinds, 0.3 million deals; what the best answer wins in big blinds per 100 hands (+- .4):

| | 25 BB | 28 BB |
|---|---:|---:|
| room for everything | 13.0 | 20.4 |
| half of it, 4 % of the visits without room, played at random (as before) | 18.9 | 26.9 |
| half of it, 4 % of the visits without room, played like the most similar one | 14.2 | 19.7 |
| room for everything, and a new situation begins with the shares of the most similar one | 12.4 | 18.0 |
| half of it, both | 12.7 | 19.0 |

So half the room now costs next to nothing, and the long run uses both.

**2. Prize tables without a question.** At 5 % of the tables for prize money every seat won the same, so there was nothing to learn from them, and they were 65 % of what the highest class of risk ever saw. Now somebody always leaves without a prize when the prizes are equal.

**3. The disk.** A checkpoint is written beside the old one before it takes its place. When there is no room for it, the script would have repeated the same quarter of an hour for ever. Now it looks before every phase, stops after two failures in a row, and half a file is removed.

The review also found two sentences in the documents that promised more than the program does (which tables are kept apart from each other on turn and river, and which prizes were part of the learning). They are corrected in `solver/README.md`.

### What an independent review of the live calculation found

Somebody who did not write it went through the calculation at a decision and compared it with programs of their own. Ranges, side pots, exact calls, prize money, river values, the statistics about opponents, speed and repeatability were confirmed. Fifteen things were not right. The important ones:

**1. Rivers after unusual bets.** When neither the learned strategy nor the solution makes a certain bet, no hand is left for whoever made it, and the answer to it stayed as it was at the start of the calculation. Example: Qh9c on 5h 9s Jd 7c 3d, somebody bets 32 into 31 big blinds: the answer was
"call" in 794 of 1,000 cases with a hand that loses on average there. Now the hands that a player really has go whole through what has really happened, the average answers too. What the answers give away, measured against the values of a very long calculation, in per cent of the pot, against somebody who plays at random (472 and 172 decisions with the old code, 369 and 129 with the corrected one):

| what happened before | old | corrected |
|---|---:|---:|
| they bet, no bet of ours before | .65 | .18 |
| they raised our bet | 1.09 | .12 |

Besides, the calculation now goes on while the answer is not exact enough yet: at first for a fixed amount of work, then up to four times as long, as long as more than one per cent of the pot is missing or our own hand would gain more than that with another choice. Seven limits were compared (150 rivers):

| work, times, least rounds, limit | processor time, middle | 90 % | longest | given away, % of the pot |
|---|---:|---:|---:|---:|
| 18 million, 4 times, 60, 1 % (chosen) | 74 ms | 249 ms | 335 ms | .064 +- .019 |
| 18 million, 2 times, 60, 1 % | 74 ms | 162 ms | 260 ms | .104 +- .038 |
| 18 million, once, 60 | 74 ms | 84 ms | 130 ms | .152 +- .055 |
| 12 million, 4 times, 40, 1 % | 51 ms | 211 ms | 337 ms | .091 +- .033 |
| 12 million, 2 times, 40, 1 % | 51 ms | 114 ms | 174 ms | .131 +- .047 |
| 18 million, 4 times, 60, 2 % | 74 ms | 160 ms | 313 ms | .076 +- .021 |
| 12 million, 4 times, 40, 2 % | 51 ms | 174 ms | 236 ms | .114 +- .036 |

**2. Cards of players who have folded.** They were taken as unknown. But when six of eight players have folded, small cards have gone and big ones are still there. Eight players with 20 big blinds, everybody folds to the small blind with KsTd: a call was valued at 154 chips, an independent count says 167 +- 3, the corrected solver
164 +- 5. Six players, two of them in, 9s8s: 45, count 38 +- 4, corrected 36 +- 6. The cards that come are now drawn from a deck in which each rank counts as often as the folded hands leave it (`check541 folded`: largest difference to a full count .0025 instead of .0138).

**3. Depths between two learned ones.** Which of the two neighbouring strategies somebody follows was drawn once per street. So a call said something about how the next raise is meant, and the hands that were assumed after several actions differed a little from the ones that really act so. Now it is drawn anew for every decision, and nothing of that kind
is left: 240 lists of hands after given actions, 22.3, 45 and 140 big blinds, compared with 6 million played hands: the largest deviation is 2.5 standard deviations (`check541 ranges`).

**4. How sure a value is.** For solved rivers the app only knew how far the solution is from perfect on average. That says too little about one hand: the true error was beyond twice this number in 66 % of the cases. Now each choice says how far its distance to the best one still moved in the second half of the calculation (`noise`). With 3,000 more rounds as the
measure, 1,716 distances: 6.5 % beyond twice, 4.1 % beyond three times that number.

**5. Amounts beside the list.** The study library asks "what if I bet 3 big blinds?". On the river it got the value of the nearest bet of the list. Now each asked amount has its own place in the calculation.

**Smaller ones:** somebody known to bet small no longer turns all-ins into small raises; rake no longer leaves out the big blind's ante as if it were an uncalled bet; factors of an earlier decision are no longer used in a situation that was never learned; after 60 raises on one river the program could stop with an error, now the hand is played out when the rest has more
than 800 decisions (tried with up to 280 raises on every street, in a memory-checked build, too); the value of prize money for a stack of a single chip was wrong by up to 2.6 %, now by about .1 %; the chart with values for a tournament with many tables calculated the prize money 169 times; statistics that no hands can lead to are refused instead of used.

Every correction has a test that fails with the old code. New: `check541 ranges`, `folded`, `values`, `rivers`, `long`, `bettors`, and a memory-checked build of the same program.
**The values in another way** (`check541 values`): 64 values in nine situations (two to eight players, side pot, straddle and rake, prize money, flop and turn), each deal weighed by the chance that everybody would have acted as they did: the distances are .67 standard errors on average (root mean square), the largest is 2.8.

**One more thing came out of the fourth point.** The error of a solved value was sometimes told smaller than what the whole solution still lacked. Now it is never told smaller than that. And the app had two rules for "can this difference be chance?", one at the table and one in the study library; both now use the number the solver tells, the
same function (`decision.noiseOf`), the same rounding, and the same limits for a choice that the solver often makes itself: no loss as long as it costs no more than a small mistake, above that both pages say that its own calculation speaks against it. A test holds them together with recorded answers and with fresh ones of the real solver. It found a
case at once in which the two disagreed only because one of them had rounded (2.0000 against 2.0001 times the error).

**What the reviewer's own programs say about the corrected code** (run again on 26 December, strategy after 85 minutes with chips and 30 with prizes): 60 random rivers valued again hand against hand: values differ by at most .000004 pots; 60 more with known opponents: .000023; 200,000 random hands settled in another way: no difference in chips, side pots or rake;
in 20,000 random hands with 1,997 decisions in situations that were never learned, none took over numbers from an earlier decision (before: 380).

### Second round on real Windows (26 December, from 04:03 UTC)

The same computers of GitHub, a test build with a strategy learned for 15 minutes (a421c0ae257a2c24). **All seven parts passed.** Setup and uninstaller 31 of 31 checks (6 more are not possible there), launcher 69 of 69 (5 not possible), the whole app 15 of 15 with the display at 125 %, Microsoft Defender 8 of 8: no threat.
Ten tables for 45 minutes, on two computers:

| | hands | decisions | finished tournaments | middle | 95 % | 99 % | longest | in time |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| first | 16,632 | 120,315 | 565 | 196 ms | 383 ms | 562 ms | 1,047.5 ms | 100 % |
| second | 12,474 | 90,846 | 416 | 261 ms | 506 ms | 733 ms | 1,355.1 ms | 100 % |

22 disturbances each (a solver or the service ended by force, files taken away, the page closed, wrong and doubled actions, pause, emergency stop, the whole program closed and started again): all ended well. No crash, no standstill, no action twice, too old, at a wrong table or against the rules. One limit could not be judged: the growth of the memory needs 30 minutes
without a restart of the service, there were only 28. The four-hour run is made with the final build.

### A strategy file that is small enough

The long run learns more than a Setup can hold: after 70 minutes the file would have 825 MB, and with every quarter of an hour it grows. The obvious way out, leaving out what was met seldom, costs most where the stacks are deep. So the situations are now chosen by what their loss changes: how often each group of hands comes there, times how different its
shares are from those it would borrow, for each byte. What the best answer wins (big blinds per 100 hands, same search for all; the lower the better):

| file | size | 2 players, 25 BB | 60 BB | 100 BB | 3 players, 25 BB |
|---|---:|---:|---:|---:|---:|
| everything | 825 MB | 9.1 +- .5 | 6.3 +- .8 | 13.0 +- 1.4 | 6.3 +- .6 |
| only what was met at least 40 times as often | 292 MB | 10.8 +- .4 | 7.9 +- .8 | 16.7 +- 1.2 | 7.9 +- .5 |
| chosen by what the loss changes, without counting the room of the references | 359 MB | 10.5 +- .4 | 7.5 +- .8 | 12.4 +- .9 | 7.1 +- .6 |
| the same, with it | 319 MB | 10.5 +- .4 | 8.2 +- 1.3 | 16.3 +- 1.2 | 7.6 +- .8 |
| the same, shares in steps of 5/250 | 319 MB, a third smaller when packed | 10.9 +- .7 | | 15.2 +- 1.3 | 8.5 +- .7 |
| the same, shares in steps of 10/250 | 319 MB, half as large when packed | 10.5 +- .6 | | 13.9 +- 1.5 | 8.1 +- .8 |

Coarser steps cost nothing that can be measured. Leaving out a small part of the situations left 17 million rare situations without any answer at first; a test found it, and now one of each connected group of situations always stays.

**The size that is shipped** was decided with the strategy after 205 minutes with chips and 180 with prizes, written with the rule for rare groups of hands (`WIDE`, below), all with shares in steps of 5/250. What the best answer wins, in big blinds per 100 hands; a number below zero means that the search found no answer that wins, not that there is none:

| | everything, 979 MB | 417 MB (room 240) | 314 MB (room 155) |
|---|---:|---:|---:|
| 2 players, 25 BB | 6.2 +- .5 | 6.8 +- .4 | 6.7 +- .6 |
| 2 players, 60 BB | 3.5 +- .7 | 2.5 +- .9 | 2.2 +- .8 |
| 2 players, 100 BB | -5.1 +- 1.2 | -5.5 +- 1.1 | -3.0 +- 1.1 |
| 3 players, 25 BB | 6.5 +- .5 | 6.4 +- .5 | 7.2 +- .5 |
| 6 players, 50 BB | -21.9 +- 1.1 | -23.1 +- 1.1 | -23.5 +- 1.1 |
| aces folded before the flop, only chips, after one, two, three, four, five and more raises | .37 / .13 / .47 / .71 / .23 % | .24 / .03 / .31 / .51 / .13 % | .17 / .01 / .24 / .10 / .03 % |

No difference is larger than chance, so the smallest one is taken. In raise wars it is even better, because a situation that was hardly ever met is left out and borrows from one that was met often. With room 155 a fifth of the learned situations are in the file (997,010 of 5,109,647); all others borrow.

### Raise wars were learned nearly by chance

Measuring what the live calculation adds showed one number that was far too large: against a player who raises every second time, with six players, 15 big blinds and prizes of 50/30/20 %, it won 87 % of the prizes per 100 hands more than the learned strategy alone. The calculation was not that good; the learned strategy was that bad. After two or three all-ins it folded two aces in 29 to 47 % of the cases.

The reason: in the learning everybody else plays well and does something at random only once in a hundred decisions. Three all-ins in one hand then come up so rarely that such a situation counts as learned after a handful of visits, and what stood there was close to equal shares. At the table the live calculation repairs the decision, but the charts of the study library and the hands that are played to their end inside the calculation use the learned strategy itself.

- **Wild tables** (`Learner::unleash` in `solver/learn541.hpp`): one deal of eight is played at a table where each of the others acts at random in 1, 15, 40 or 70 of 100 decisions before the flop (after it in at most 5), also with the smallest possible raise or any other size. What happens there counts a twentieth of a normal deal. So it says what to do where nothing else is known, and changes next to nothing where the usual play leads.
- The memory of the learning no longer forgets situations before the flop, and when the strategy file is written, a lower limit holds for them and their rarity does not count against them (`RARE` in `solver/train541.cpp`).
- **A check for it** (`check541 aces`): it asks the learned strategy in the middle of raise wars between players who act at random. Against such players an all-in with aces wins chips on average, also when all of them call, so when only chips count, folding them there is a mistake. (An earlier version of this record said "always a mistake". That is wrong: against five hands that all fit together badly for the aces, an all-in of six players can lose with them.)

Two small trials, each with the same number of deals, without and with wild tables (the best answer found: less is better; the others: more is better; big blinds per 100 hands):

| | 3 players, 25 BB: without | with | 6 players, 15 BB: without | with |
|---|---|---|---|---|
| best answer found | -2.9 +- .2 | -3.7 +- .2 | -5.7 +- .2 | -5.5 +- .2 |
| learned strategy against wild | +96.1 +- 2.0 | +99.5 +- 2.2 | +63.6 +- 1.2 | +66.1 +- 1.2 |
| against shoves | +17.3 +- .7 | +16.7 +- .7 | +16.7 +- .6 | +17.7 +- .6 |
| against random | +85.7 +- 2.1 | +90.2 +- 2.1 | +63.8 +- 1.5 | +67.8 +- 1.5 |
| against calls | +156.8 +- 4.4 | +156.3 +- 4.5 | +113.4 +- 3.8 | +109.9 +- 3.8 |

In the trial aces were folded in at most 1 % of the cases after two, three and four all-ins (before: up to 4 %), and eights called three all-ins in 41 to 84 % instead of 44 %. The long learning uses wild tables from its sixth phase on.

**What was left after 205 minutes, and why.** With wild tables in the long learning, aces were still folded in 1.3 / .5 / 1.2 / 2.1 / 2.1 % of the raise wars with one, two, three, four and more all-ins or raises before them. Weighted with how often a situation really comes up it was only .01 to .05 %. So the error sat in situations that hardly ever happen:
one that was met less than once in three minutes of learning folded them in 12 to 18 % of the cases, one that was met more than ten times a minute in .009 %. The reason is the average that is written down. In its first visits a situation is played evenly, because nothing is known yet, and where there were only a few visits, these stay a large part of the average.

- *Tried and rejected:* leaving out what the learning calls clearly bad. It made the strategy easier to beat (big blinds per 100 hands for the best answer: 7.8 +- .4 instead of 6.5 +- .4 with two players and 25 big blinds, 1.1 +- .9 instead of -6.0 +- .9 with 100, 7.6 +- .4 instead of 6.2 +- .4 with three players).
- **Taken over** (`WIDE` in `solver/train541.cpp`, only for the writing, so the learning did not have to begin anew): before the flop a rare group of hands leans on what similar situations have learned, first the same spot at other depths, antes, risks and the next raise size, then everybody who has to answer as many raises of about this size at this depth.
  Groups that were there only while others learned (43 of 170 million) no longer count with their even shares. The more often a group was there itself, the less it leans: nothing changes where much was learned.

| the same memory with chips, 205 minutes | as before | with the new rule |
|---|---:|---:|
| aces folded after one all-in or raise | 1.30 % | .37 % |
| after two | .51 % | .13 % |
| after three | 1.16 % | .48 % |
| after four | 2.15 % | .72 % |
| after five or more | 2.08 % | .24 % |
| best answer found, 2 players, 25 BB | 6.5 +- .4 | 6.1 +- .5 |
| 2 players, 100 BB | -6.0 +- .9 | -7.7 +- 1.3 |
| 3 players, 25 BB | 6.2 +- .4 | 6.0 +- .6 |

With prize money (165 minutes learned) aces were folded in 4.3 / 3.6 / 6.3 / 9.2 / 9.2 % after one to five and more all-ins or raises, with the rule in 2.3 / 2.2 / 3.7 / 4.9 / 4.5 %. There a fold can be right, for example when two others are all-in and only one of three gets nothing, so this number is no list of mistakes.
A test learns for a moment, writes the same memory with and without the rule and compares: in five of five trials aces were folded less than half as often with it (.06 to .15 % instead of .19 to .32 %).

**The learned strategies of 5.41 and 5.40 against each other** (205 minutes with chips; each deal twice with the seats exchanged; both without the calculation at the table; big blinds per 100 hands that 5.41 wins):

| players, stack | with the first layout, after 60 minutes | now |
|---|---:|---:|
| 2 players, 25 BB | -2.7 +- .2 | +5.3 +- .4 |
| 2 players, 60 BB | | +6.6 +- .9 |
| 2 players, 100 BB | +2.4 +- .5 | +7.7 +- .7 |
| 3 players, 25 BB | | +1.7 +- .2 |
| 6 players, 50 BB | +.3 +- .2 | +3.3 +- .4 |
| 6 players, 100 BB | | +3.6 +- .6 |
| 8 players, 25 BB | +2.1 +- .1 | +3.6 +- .2 |

### Raises before the flop that the strategy never makes itself

The same measurement showed a second thing: against the learned strategy of 5.40 the live calculation lost about six big blinds per 100 hands before the flop at every kind of table, and won them back later in the hand. The recorded decisions showed why. It could choose among more raises than the learned ones, and it liked to open strong hands to six big blinds. Its own estimate of that raise was up to ten big blinds too good: the others' answers inside the calculation come from the learned strategy, and that has met such a raise only when somebody slipped, so it answers it too loosely. A real opponent does not.

What the additional raises before the flop brought, in big blinds per 100 hands (every recorded decision was played to its end 300 times with the learned choice and with the live one):

| opponents | 2 players, 25 BB | 6 players, 50 BB | 8 players, 25 BB |
|---|---:|---:|---:|
| learned strategy of 5.40 | -7.0 +- 3.0 | -7.3 +- 4.4 | -7.8 +- 3.2 |
| all-in with every second hand | -1.2 +- .3 | -3.0 +- 1.1 | -.5 +- .4 |
| only good hands | +1.9 +- .3 | -.2 +- 1.2 | +.2 +- .6 |
| raises every second time | about 0 | about 0 | about 0 |

After the flop the additional bets are worth having (against 5.40's strategy +5.1 +- 2.9, +3.7 +- 3.0 and +1.0 +- .9 on the flop), because there the learned answers cover the sizes much more closely.

So **before the flop the solver now takes only raises that it has learned**, with three exceptions: it knows how somebody at the table plays (then the answers come from that), nothing was learned for the situation, or a raise is asked for in the study library. Where such a raise looks better than all the solver's own choices, the study library and the page of the table say that its value can be too high. The softness of the choice before the flop was checked again on the same recordings (harder loses 7 to 10 big blinds against raisers, softer loses against all-ins and with prizes): it stays.

(This was the first form of the rule. The next section has the final one.)

### What the second independent review of the calculation found

Two more reviewers, who had not written the code either, tried the corrected calculation with programs of their own, one by its mathematics and one by the points of the request. They found 22 faults; six of them were serious. The strategy had learned longer by then (145 minutes), and that made some of them larger, not smaller.

**1. All-ins that nobody makes.** With 100 big blinds the solver went all-in with aces as the first to act, in every case, and with KcQh on Kd8s3c for 97 big blinds into 6.2 in 93 of 100 cases. In 200 hands at a table of six it made 42 all-ins, 32 of them for more than three pots and never made by the learned strategy. Its own value for the pair of kings was 16.5 big blinds; the reviewer
counted 6.0 against the solver itself. The reason is the one from the section above, and it is not limited to the play before the flop: how others answer such a bet was learned from slips alone, in which anybody bets anything. Three changes:

- *The answers* (`Live::Odd`): a raise that the strategy hardly ever makes is answered like the nearest one that it really makes, and the larger it is than that one, the fewer hands go on, the strongest ones. As many go on as make the larger raise neither better nor worse than the smaller one for a player who can only win when everybody folds. The pair of kings: an all-in, when it is asked for, is
  now told to be worth 5.5 big blinds, a count over played hands says 5.2.
- *What such a raise says about the hand of the player who makes it:* only as much as the strategy makes it often enough. Behind a raise to 4.5 big blinds, two players with 40, the list of likely hands was led by jack-five (39 % of it, by chance from the learning); now it has 5 %.
- *Which raises the solver itself takes* (`Live::rare`): before the flop only learned sizes; before the flop, or for more than 2.7 pots, none that the strategy practically never makes with this hand; and over a bet after the flop none with a hand that the strategy raises there in less than one of five cases. It is free to choose when it knows how somebody plays, or where nothing was learned. A raise that is asked for in
  the study library is valued all the same, and the page says that its value is only estimated.

Hands at the app's own table, before and after: in 200 hands with six players and 100 big blinds there were 32 all-ins above three pots, now there are 6. One of these was never learned: on a solved river, where the answers are calculated and not learned. In 120 hands with eight players and 25 big blinds, and in 60 hands with six players and 200, there was none that was never learned.

**2. The larger the raise, the more all-ins against it.** Against raises to 20 big blinds the big blind went all-in for 100 with 75 % of all hands, and folded only 15 %. Learning longer brought it out: a raiser in the learning does not get better hands with the size. With the changes above, folding grows with every raise at every depth. In % of all hands, against a raise from the button, table of six:

| each has | to 2.5 | to 4.5 | to 8 | to 12 | to 20 |
|---|---:|---:|---:|---:|---:|
| 25 big blinds | 39 | 61 | 73 | 81 | |
| 50 | 40 | 61 | 74 | 81 | 88 |
| 100 | 44 | 65 | 75 | 81 | 88 |
| 200 | 50 | 68 | 76 | 82 | 88 |

That is now a part of the validation (`check541 sizes`): no raise that is answered with fewer folds than a smaller one, and no huge all-in that was never learned. It was also said to look for choices that lose for certain. That was wrong: none of its decisions has an exact value, so there was nothing to look at. The tests of point 3 do that.

**3. Choices that lose for certain.** Before the flop up to a fifth of the pot may be missing before a choice becomes rare, because so much is still to come. The same tolerance held for values that are exact. So the king and nine called an all-in of 100 big blinds in 848 of 1,000 cases although the solver itself said that it costs 14.6 big blinds; and queens called against a range that the user had set to aces and kings.
Exact values now count as strictly as after the flop, and where the hands of the others are given, the learned shares do not count at all: they were learned against other hands.

**4. The first all-in of somebody who only calls.** Somebody limps, we raise a king and queen to 4 big blinds, and they go all-in for 50. With nothing known the solver took them to have 18.7 % of all hands. After 15, 30 and 60 hands in which they had only called it was 22.5, 23.9 and 25.7 %, and the solver called them nearly always: the wrong way round. What somebody does less often than usual they now do less often with every hand alike,
so a rare all-in stays as strong as it was. Now it is 16.8, 15.8 and 14.6 %, and the solver calls with this hand in 18, 13 and 8 of 100 cases (with nothing known in 33). ("Alike" turned out to be too simple for everything else: see the next section.)

**5. Raising with nothing on the flop.** Against a bet of three quarters of the pot the calculation turned folds of the learned strategy into raises with any two cards. Against opponents whose way of playing is known exactly that cost up to 9 big blinds per decision. With the third rule for raises above, the same 40 hands on two flops, table minus learned strategy alone, in big blinds per decision:

| | caller | picky | wild | gambler |
|---|---:|---:|---:|---:|
| Ah7d2c, 75 % of the pot, before | -.7 | -7.3 | -4.0 | -7.3 |
| now | -.2 +- .4 | -.5 +- .2 | +.3 +- .3 | -.1 +- .1 |
| Kh9s4c, 150 % of the pot, before | -1.8 | -8.3 | -2.7 | -9.0 |
| now | -.7 +- .9 | -.3 +- .3 | +.5 +- .9 | -.4 +- .2 |

**6. The hands shown on a solved river** were those after the learned strategy, while the values came from the solution. Now the page shows the hands of the solution: with two players from the start, the value of a call follows from the shown hands to within 1 % of the pot (a test counts it).

**7. How far a value can be off by chance.** When the likely hands of several opponents overlap, one deal follows from the one before. A fixed factor stood for that, 1.45, too large for most values and too small for some: with 200 different draws the values varied .57 to .99 times as much as told. The error is now taken from how far long stretches of the deals lie apart, and it counts that every value hangs on the best one: .95 to 1.04.

**8. Smaller ones.** 4.55 instead of 4.50 big blinds gave quite different hands and values: a size near a learned one is now that size, and its influence fades out with the distance. The column "learned" showed the share of a neighbouring size; now it is 0 for a size the strategy does not have. Raises had fewer sizes than bets on flop, turn and river; now all ten and all-in. On a solved river an error above
three times the told one comes up about ten times as often as chance would allow, so the app calls a difference "clear" there only from five times on. Prize money for several tiny stacks at once was up to 13 % too high; now it is right to about 1 % even with more than ten stacks of a few chips, and to .002 % with one. Every amount that is asked for on the river has a place of its own, also one near a listed size.
The solver refuses a question with both given hands and a known way of playing (it had ignored the hands), and with ways of playing it also refuses a board that does not fit the actions (it had used cards that nobody could have seen yet).

**In the app:** the column on the right of an open table ("What the solver knows about the players") says for every player how sure the solver is that they play differently, and from where on it adjusts. The setting for that is kept with the hand, and a review uses it. The help and the page "Bot platforms" say that the solver adjusts only in the simulator. The training finds hands after three, four or five raises by itself (`pick`), where it used to deal until one came up.

### What the solver knows about somebody after 100 hands

The correction for callers had a price that no test showed. "Less often with every hand alike" also held for somebody who plays few hands: the model then knew that such a player folds more, but not that the hands they go on with are better ones. A new measurement made that visible (`gain541 guess`). It plays against players whose
way of playing is known exactly, and asks how much more probability the model gives to the cards they really hold than the learned strategy does. The unit is the bit: one bit means twice the probability. In brackets the most that is possible, with a model that knows the player exactly. Six players, 50 big blinds, 100 hands seen, strategy of 145 minutes:

| player | cards: alike with every hand | cards: the new form | next action: alike | the new form |
|---|---:|---:|---:|---:|
| only good hands | .00 (1.80) | .21 +- .03 | .09 | .15 |
| calls every bet | 2.07 (2.11) | 2.10 | .96 | 1.01 |
| raises every second time | 1.53 (2.38) | 1.76 | .78 | 1.04 |
| all-in with every second hand | .57 (2.93) | .81 | 1.00 | 1.19 |
| plays by the dice | .84 (2.32) | 1.70 | .12 | .29 |
| raises far too often | .02 (.52) | .13 | .01 | .06 |
| bets of twice the usual size | .19 (.40) | .17 | .00 | .00 |
| gives up a little more often | 0 (.14) | 0 | 0 | 0 |
| the learned strategy of 5.40 | 0 (.84) | .01 | 0 | .00 |
| plays like the strategy | 0 | 0 | 0 | 0 |

The new form answers two questions one after the other. *How often do they give up?* Who gives up more often gives up the weakest of the hands that the strategy goes on with; the border is soft, and the cards they had to show say how much their cards matter to them at all. *How do they go on?* What they do less often than usual they do less often with every
hand alike. So the first all-in of a caller stays as strong as anybody's, and the raise of somebody who hardly ever plays says a lot. Half of the needed distance is not believed (before: all of it), only what lies beyond counts. That is a compromise. With all of it taken off, the model knew .07 bits less about the picky player and .09 less about the one who raises too often;
with none of it, .02 and .01 more. Somebody who plays like the strategy stayed unchanged in all three cases.

**The first all-in of a caller, once more.** A review had found that the first all-in of somebody who had only ever called looked weaker than that of a stranger. With the new form of the model the fault was back, for another reason, and the test noticed it: 247 effective hands against 113 for a stranger, so king-queen would sometimes have called 50 big blinds. The solver trusts what a raise
says about the hands only as far as the raise is made often enough, because one that comes up in one of 200 cases is made with hands that chance has chosen. For somebody who calls nearly everything the model had already made their raises rare, and that rarity was taken for a sign of chance. Now it counts how often the *strategy* makes the raise. After 15, 30 and 60 hands of calling the all-in is
taken for 112, 109 and 105 effective hands, never for more than that of a stranger. For the other players of the table above the correction makes no difference that can be told from chance (only good hands .18 +- .03 after .20 +- .03, all-in with every second hand .82 after .80, raises far too often .14 after .13, by the dice 1.70 after 1.70).

**How soon somebody is noticed with the new form** (24 sessions of 300 hands for each player, strategy of 205 minutes with chips; hand after which half of the sessions had begun to adjust, careful / normal / quick):

| player | 6 players, 50 BB | 6 players, 100 BB | 2 players, 25 BB |
|---|---|---|---|
| calls every bet | 16 / 6 / 3 | 14 / 6 / 3 | 13 / 5 / 3 |
| raises every second time | 40 / 15 / 7 | 38 / 14 / 6 | 35 / 15 / 8 |
| all-in with every second hand | 44 / 19 / 8 | 43 / 16 / 8 | 36 / 15 / 6 |
| raises far too often | 95 / 47 / 25 | 71 / 38 / 19 | 41 / 18 / 8 |
| only good hands | 62 / 32 / 15 | 68 / 37 / 21 | 37 / 15 / 6 |
| plays by the dice | 45 / 26 / 9 | 47 / 20 / 11 | 37 / 17 / 8 |
| bets of twice the usual size | 82 / 23 / 12 | 80 / 21 / 13 | 39 / 13 / 6 |
| gives up a little more often (71 instead of 64 of 100 decisions against a bet with six players and 50 BB) | hardly ever | hardly ever | hardly ever / hardly ever / 115 |

The last one was noticed at some time in 0 / 17 / 46 %, 4 / 29 / 46 % and 13 / 50 / 79 % of the sessions. False alarms with somebody who plays exactly like the strategy (120 sessions of 300 hands): 0 / 0 / 15 % with six players and 50 big blinds, 0 / 3 / 23 % with two and 25; the bets allow 1.2 / 13.4 / 45.3 %.

**Raises that were never learned, against somebody who is known.** With the better model the calculation still lost against the picky player when it knew them: -7.8 +- 14.3 big blinds per 100 hands. The recorded decisions showed one cause: re-raises up to 50 big blinds that the strategy never makes. They looked good because the player gives up so much, but how they answer such a raise had never been seen. Now such a raise is taken
only when it is known how each of the others decides *at this kind of decision* (`Live::answered`): +11.2 +- 12.3.

**Whole sessions.** The honest question is what happens at a table: nobody is known at the beginning, and the solver learns from hand to hand. Calculation and adjusting together, compared with the learned strategy alone, in sessions of 100 hands with the setting "normal" (big blinds per 100 hands):

| opponent | 6 players, 50 BB | 2 players, 25 BB |
|---|---:|---:|
| calls every bet | +259.8 +- 83.8 | +276.8 +- 33.5 |
| raises every second time | +123.5 +- 17.7 | +28.1 +- 13.4 |
| all-in with every second hand | +28.4 +- 4.4 | +1.8 +- 2.7 |
| only good hands | +9.6 +- 7.5 | +10.6 +- 3.2 |
| raises far too often | +17.6 +- 6.1 | |
| plays by the dice | +140.1 +- 33.4 | |
| learned strategy of 5.40 | +8.4 +- 4.5 | +.5 +- 6.7 |

None of the twelve shows a loss. That is the answer to the point of the request about live calculations that are worse than the learned strategy alone, as far as these players go.

**Before anything is known** it looks different. The calculation takes everybody for somebody who plays like the learned strategy, and against a player who does not, that can be worse than not calculating at all. The same strategy, nobody known, seven kinds of tables, in big blinds per 100 hands (with prizes in percent of the prize money):

| | 6 pl., 100 BB | 6 pl., 50 BB | 2 pl., 100 BB | 2 pl., 25 BB | 8 pl., 25 BB | 6 pl., 15 BB, prizes | 3 pl., 15 BB, prizes |
|---|---:|---:|---:|---:|---:|---:|---:|
| strategy of 5.40 | +11.2 +- 7.3 | +16.2 +- 7.0 | +19.6 +- 16.8 | +3.8 +- 6.2 | +3.4 +- 3.0 | +3.1 +- 1.4 | +2.8 +- 1.1 |
| only good hands | +2.5 +- 10.9 | +2.4 +- 6.8 | -1.8 +- 8.1 | +.7 +- 2.7 | +4.5 +- 2.0 | +2.5 +- 1.6 | +.2 +- .8 |
| raises every second time | -77.7 +- 21.4 | -27.9 +- 9.2 | -23.5 +- 44.5 | -2.3 +- 8.5 | -.4 +- 3.6 | +69.4 +- 5.4 | +2.8 +- 1.4 |
| all-in with every second hand | +20.4 +- 10.7 | -16.1 +- 4.6 | -10.1 +- 8.6 | +4.7 +- 2.2 | -6.7 +- 2.2 | +18.3 +- 2.1 | +2.8 +- .4 |
| calls every bet | -194.7 +- 99.2 | -162.3 +- 52.5 | -31.7 +- 103.9 | +17.1 +- 26.2 | +5.2 +- 32.8 | -27.0 +- 8.1 | -6.8 +- 5.7 |

Against a caller it bets less than it should, because it believes that who calls holds something. A caller is noticed after about six hands with the setting "normal", somebody who raises every second time after about 15.

**A huge all-in from somebody unknown** can be answered in two ways, and each is wrong against somebody. If the solver takes it for a strong hand, it folds too much against players who do that with anything. If it does not, it pays too often to players who wait for a very good hand. A player who only waits for such hands ("waits": all-in with the best five of 100 hands, gives up all others) was added for this measurement alone.
The weight of the weaker hands in such an all-in was tried once, twice and four times as large:

| | waits | raises every second time | all-in with every second hand |
|---|---:|---:|---:|
| 2 players, 50 BB: once | +18.4 +- 6.7 | +6.0 +- 30.7 | +4.4 +- 5.3 |
| twice | +10.2 +- 6.2 | +11.0 +- 32.3 | +11.2 +- 4.4 |
| four times | -.9 +- 7.5 | +31.8 +- 30.6 | +6.8 +- 4.6 |
| 6 players, 50 BB: once | +7.2 +- 5.5 | -23.9 +- 10.9 | -18.5 +- 6.5 |
| twice | -1.3 +- 6.6 | -25.5 +- 10.7 | -17.5 +- 6.4 |
| four times | -5.0 +- 6.9 | -23.1 +- 10.6 | -15.2 +- 6.9 |
| 6 players, 100 BB: once | +53.9 +- 13.2 | -66.6 +- 30.1 | +15.5 +- 17.5 |
| twice | +38.3 +- 15.8 | -60.0 +- 28.6 | +34.1 +- 16.9 |
| four times | +33.9 +- 14.9 | -60.3 +- 28.6 | +38.0 +- 18.2 |

What one side wins the other one loses, and hardly any difference is larger than chance. So it stays as it was, and the adjusting has to do the rest.

### Asked again with less effort, and it took just as long

When an answer comes after 1.5 seconds it is thrown away, and the solver is asked again to calculate less. On the river that did not work: the second try began with fewer rounds, but where the solution was still too far from a perfect one, rounds were added until it was as good as the first. In 15 random rivers with 25 to 200 big blinds the second try was not lighter than the first in 8 cases, and
the third not lighter than the second in 7 (on average 150, 156 and 114 rounds). Found while the pictures of the manual were made on a busy computer: tables went on hold there although the third try should have been quick. Now rounds are added only from the usual effort on: 150, 70 and 40 rounds, each try lighter than the one before in all 15. How sure the values are is measured as before, so a lighter answer says itself that it is less sure.

The app had a part in it too: every decision, and `Try again` after a hold as well, began with the usual amount again, so a table on a computer that is too slow waited for a late answer at every heavy decision and came back on hold after each `Try again`. Now a table remembers it: after a late answer its next decisions begin one step lighter, at most two. After 20 decisions in time it tries one step more; when that was too early, it waits twice as long before the next try, at most 640 decisions. Such a decision says so (`less`), and the page, the history and the long run count them, because its estimates are less certain. On a computer that is fast enough nothing changes.

### Does the study library teach the right things?

A reviewer had the app judge 26 plays before the flop and 7 after it that every book recommends, like decisions of the user. 20 of the 26 were called wrong, 15 of them "Big mistake", and all 7 of the usual bets after the flop. The solver did not think much of them because it opens most hands with a call or the smallest raise, and because the values of raises it never makes were guesses. The size rules above removed most of that. The rest
comes from asking only one witness: the calculation. Now there are two. What the learned strategy does itself in one of ten cases or more, with this hand and in this situation, is a small mistake at most, whatever the calculation says; and the page says so ("Lost 9.00 BB, 0.50 BB counted"). Where the hands of the others are given, or a player is known, there is only the calculation, because the strategy was learned against others.

To see whether that holds beyond those examples, a list of 65 plays was written down before the first result was seen (`tests/library/textbook.js`): 41 before the flop with 6 to 200 big blinds and 2 to 8 players, 22 after it, 2 with three players on the flop. It is a part of the validation from now on: no "big mistake", and at most one in twenty a "mistake". The same list shows what each version of the solver does there itself.

### Tests with the real solver that failed

The tests of the app with the finished solver (build `53cc83dd31a07914`) passed in 100 of 103 cases. The three others were looked at one by one; in none of them had the app or the solver done anything wrong.

- *Twice a hand had one review less than decisions.* A finished hand waits three seconds for its last review and then goes on without it. That is meant so: nobody should wait for it. The computer of the tests had seven times as much to do as it can. The waiting time can be given now (`reviewLimit`), and the tests, which say that they do not judge speed, wait longer.
- *"Only 0 of 8" all-ins of the solver.* The test wanted to compare an all-in of the user with one that the solver itself had on its list, after the flop, with 20 big blinds in a small pot. The new strategy never thinks of one there, and that is right. The test plays with 5 big blinds now, where it does.

The check that reads the record of a long run had a test that failed once in many runs: it looked for a certain fault among the first examples that are kept, and other faults, which the test makes as well, had filled the list. It begins with the first hand now.

### Words that had to be explained

While the manual was written, some words of the page needed so much explanation that the page itself was changed: "Check again" also checks the program files, not only the list; "Repair files" names the study library among the things that stay; the sentence above "What to practise next" says what stands there; the filters are called "Any mark" and "One more mark" instead of the same word twice; the sentence below
the choices of a decision calls an all-in an all-in, like the list; a comparison of the three solvers explains why a version says "with 2.0 BB"; "Practice opponents" no longer promises mistakes that By heart and Timid do not make; and a review that waits says why: "This takes longer while tables are playing."

### Three corrections at the same time

The findings of the second independent review were corrected in three copies of the source side by side, and then put together: the times of decisions (`6.14-fixes-times.md`), the study library (`6.14-fixes-library-2.md`) and safety (`6.14-fixes-safety.md`). Each record says what was changed, what was measured, and which tests did not run there. The three touched the same places in three files of the study library; these were joined by hand.
What only shows in the joined program:

- A decision can carry `less` now, and a hand from a file only brings the fields in that the app knows. So the new fields of the times and of the study library had to be added to that list (`app/service/library/beside.js`).
- The page has 600,000 bytes. The limit of the test was raised to 620,000, with the reasons beside it. *Later that day: with the corrections after the review by a beginner it has 626,000, and the limit is 650,000.*
- A chart for a tournament with prizes was only tested with a stand-in. Now the real solver is asked as well: the button with six players and 15 big blinds gives up more hands with prizes than without, and more still one place before the prizes of a large tournament. With the strategy after 205 minutes that is 48, 65 and 71 of 100 hands.

### The complete run of the joined program

All test files that need no build ran once more after the three corrections had been put together: 90 files on a computer that had two to four times as much to do as it can. What failed, and why:

- **A fault of the check that reads long runs.** After a loss of power the last lines of a history can be missing although the saved game has them. The check knows that, and takes a game that goes on differently from what is left as proof of lost hands. But it compared only chips, dealer and blinds, and the first hand of a tournament always begins with the same ones. So a tournament that had gone differently in the lost part looked like a hand that was dealt a second time with wrong cards. The cards count now, too.
- **A sentence with a number in it.** The page writes the number of the newest solver in one place, so that no sentence can keep an old one. The new sentence about tables that calculate less had it written by hand.
- **The stand-in for the app was behind.** The page is tested with a stand-in, and one test compares its fields with those of the real app. Five fields of the joined corrections were missing there: how many tries a decision took, how long the last one took, how many decisions were lighter, which raise is only a guess, and how quickly the solver adjusted in a hand.
- **The progress report** would have stopped at two values that were filled in only for the validation report.
- Tests that were wrong themselves: one clicked a decision that was open already, and a second click closes it; one expected the last word of a line where a button "Cancel" stands now; one counted how much a program said in 1.5 seconds; one took a refused hint for a fault, although the action had come first; one needs a strategy that knows prizes, and the small stand-in file does not.

### "The calculation is clear about this", about pure luck

A reader of all documents tried whether the sentences about certainty are true, and found one that was not. The button with queen of diamonds and four of hearts raises to 2.5 big blinds. The review said that folding is 0.39 big blinds better, with a chance error of 0.03, so "clear". With five other draws of cards the same raise was worth 0.00, 0.10, 0.03 and 0.30 big blinds less than folding, and once 0.15 more.

The cause: for our own later turns the solver tries three ways of playing on, with the same cards, and takes the best one. In this case the way it had learned was still open with an error of 0.13, but had had bad luck. So "without another chip" won with its small error, and only this error was told. Now an answer counts every way that can still be the best one. What the solver itself plays has not changed.

A new check (`check541 doubts`) asks about ordinary decisions with many other draws of cards and compares every told distance to the best choice with what comes out on average:

| | told as before | told now | right would be |
|---|---|---|---|
| Decisions at the table (160 situations, 10 draws): how far the distances vary, in told errors | 1.276 | .999 | 1 |
| more than three times the told error | .86 % | .19 % | .27 % |
| called "clear" and not there | .61 % | .095 % (1 of 1,054) | |
| called "likely" and not there | | 2.2 % of 2,284 | |
| With the effort of a review (240 situations, 12 draws): how far they vary | 1.011 | .960 | 1 |
| called "clear" and not there | .093 % | .049 % of 6,173 | |
| called "likely" and not there | .46 % | .45 % of 8,537 | |

A distance that is called clear is a little too large all the same, because it was the one that stood out: on average 94 % of it is real in a review, 86 % at the table.
The second way out, to calculate a mistake a second time before it is shown, is not needed with these numbers.

### One strategy file, twice in every package

A trial build with the strategy of 314 MB showed what a small stand-in had hidden: Setup had 306.6 MB and the portable ZIP 363.3 MB, although the strategy itself packs to 94 MB (3 parts for the repository). It lay in both twice: once in its place, and once in `repair.dat`, the copy from which the launcher repairs a damaged file.
Now the strategies of 5.41 and 5.40 lie only in `repair.dat`, and the launcher unpacks them at the first start ("Unpacking what the solver has learned: 1 of 2."). Setup still asks for the room that the unpacked program needs. An update keeps files that are already right.
In a second trial build Setup has 169.2 MB and the portable ZIP 222.9 MB; the installed program needs 0.8 GB. That build also found two small things: in the packing script two things had the same name, so it did not start at all, and a test of the ZIP files had the date of an older build written by hand.

### Very deep stacks on the river: a table that never went on

A reader who was asked to look for slowness found something worse. With very deep stacks a calculated river could be further from its solution than a whole pot. The app refuses such an answer, and that is right. But "Try again" asked for the same calculation, or for less, and got the same useless answer. In practice hands with 10,000 big blinds every table was on hold for good within 15 seconds; in a cash game with 1,000 big blinds four of ten tables were within two minutes. Ending the game and continuing it did not help, because the same hand came again.

How often an answer was refused, counted by a second reader on rivers from played hands (build b9), and the same questions with the new way:

| Hands | rivers | refused before: usual / one step less / two steps less | refused now | furthest from the solution now, in pots |
|---|---|---|---|---|
| 2 players, 10,000 big blinds | 300 | 2.3 / 33 / 64 % | none | .010 / .220 / .399 |
| 2 players, 3,000 big blinds | 300 | 1.3 / 16 / 35 % | none | .088 / .194 / .288 |
| 2 players, cash, 1,000 big blinds | 80 | 0 / 0 / 19 % | none | .017 / .168 / .179 |
| 2 players, 500 big blinds | 80 | 0 / 0 / 5 % | none | .017 / .088 / .179 |
| 5 players, 200 big blinds | 400 | - / 0 / 0 % | none | .011 / .102 / .264 |

The cause: in the first rounds of the calculation many hands still go all-in. With a pot of two and stacks of thousands, what these all-ins win and lose is so large that hundreds of rounds cannot wash it out again. More rounds alone did not help: twelve of the questions had no usable answer at any amount of calculation, not even with eight times as much.

What was changed, each step measured with rivers of 50 to 3,000 big blinds, judged in the whole game with all chips (`check541 deep`):

1. Of very deep stacks only eight pots take part, and at least three pots after a call of the largest bet so far. All usual sizes still fit in. The largest bet of this smaller game stays in it, because the other player has to fear it. (A first form left it out and lost a quarter of a pot on one river of twelve.) It is not shown.
2. Every bet at the decision that needs more chips, above all the real all-in, is valued afterwards in a small game of its own with the whole stacks.
3. When somebody is known to go all-in even then, nothing is left out.
4. The rounds learn by another rule: what an earlier round regrets counts less, and never falls below zero. This also makes ordinary rivers better with the same time.
5. An answer that is still more than half a pot away is not used at all. The decision is then played out many times, as on the other streets. It has not happened with any of these questions.

| Big blinds each | Calculation | given away, in pots, before | now | processor time |
|---|---|---|---|---|
| 50 | usual | .0040 | .0045 | |
| 300 | usual | .0118 | .0079 | |
| 1,000 | usual | .0284 | .0115 | 360 before, 151 ms now |
| 3,000 | usual | .0589 | .0163 | |
| 300 | two steps less | .0648 | .0182 | |
| 1,000 | two steps less | .0889 | .0215 | |
| 3,000 | two steps less | .1422 | .0299 | |

Ordinary rivers (60 rivers, four decisions each, against 3,000 more rounds): .164 % of the pot given away instead of .238 % at the usual amount, 1.27 % instead of 2.26 % at the lowest one. What the answers say about their own certainty is as true as before. On 61 rivers from played hands the time fell from 228 to 185 ms on average.

In the app itself, with the final solver and its strategy, at top speed, while other work kept this computer busy (load 13 to 23 with 4 processors):

| Game | tables | played | decisions | answers refused | tables on hold |
|---|---:|---:|---:|---:|---:|
| Practice hands, 2 players, 10,000 big blinds | 3 | 60 s | 1,422 | 0 | 0 |
| the same with 3,000 | 3 | 60 s | 1,524 | 0 | 0 |
| the same with 1,000 | 3 | 60 s | 1,190 | 0 | 0 |
| Practice hands, 6 players, 1,000 big blinds | 3 | 60 s | 1,350 | 0 | 0 |
| Cash game for 6, two players at each table with 1,000 and 800 big blinds | 5 | 90 s | 2,120 | 0 | 0 |
| the same with 3,000 and 2,400 | 5 | 90 s | 2,424 | 0 | 0 |

### A computer that is too slow: one pace for all tables

After a late answer the solver calculates less for a while. Until now every table had to find that out for itself, and after 20 decisions in time it tried the full calculation again. On a computer that was three times slower, that kept nearly one decision in a hundred over the limit.

Now there is one pace for all tables, and it stays from game to game and from one step of a test to the next. Rivers between two players have a pace of their own, because they take several times as long as anything else. It tries more again after 1,000 decisions in time, then after 2,000, 4,000 and 8,000 when that was too early. A simulation with the processor times of 1,100 real questions and ten tables, 200,000 decisions each (share of decisions over 1.5 seconds):

| Computer slower by | old rule | new rule |
|---|---|---|
| 1 | .001 % | .001 % |
| 2 | .268 % | .016 % |
| 3 | .753 % | .021 % |
| 5 | .830 % | .028 % |
| 8 | .819 % | .103 % |

The bot connection has the same pace. Before, it asked three times with the full calculation and left the table after 4.5 seconds: three times slower in 2 of 11 connections, five times slower in 7 of 10.
An answer that is not good enough to be used is now asked for with more calculation, not with less.

On the way a real fault came to light: the page has a sentence for a decision that was calculated with less, but the app never passed that on, so the sentence never appeared. Now it does, and a test compares it.

### "Without problems"

"Test this PC" said "at full speed without problems" although 5 of 166 decisions had taken too long and others were calculated with less. It also played only practice hands with 25 big blinds, one of the lightest kinds of game. Now its short steps play tournaments with 50 big blinds and three prizes, which need the most calculation; it counts the decisions that were calculated with less; and the sentence names both numbers and the highest number of tables without them.

### What the history keeps

All files of the history together have 300 MB, and the oldest went first. One hour of ten tables at top speed fills that, and then the few hands somebody had played themselves were gone, without a word, while the window said "Your history is kept" when it was closed. Now games that the app played by itself go first, and hands of the user or of a bot platform only when nothing else is left. The page History says what is kept, the history itself writes down when files were removed, and the sentence at closing is true.

Two numbers were called something they are not: "this app 149 MB" is the app without its window and the solver, and "the program needs less than 1 GB" left out what the app saves over time.

### The four-hour test keeps the window of the app open

The long run spoke with the app directly. Its window was not open, so two things were missing: what the window itself takes from the processor while it draws ten tables, and whether its page needs more and more memory in hours. Now the real page is open during the whole run, in Microsoft Edge on Windows and in Chromium on Linux, in a window that nobody sees (`tests/system/stability-window.js`, `--window`). About once a minute it opens another page of the app for a moment and goes back to the tables. Then the test compares what the window says with what the app says, waits for the hands at the tables to change, and writes down memory, elements of the page and processor time. After the service was ended by force the page has to find back by itself. Growth counts from the eleventh minute on, because until then every page of the app is opened for the first time. In Wine the window stays out: no Windows browser runs there.

The first trial, 14 minutes with ten tables on Linux while builds and other tests kept the computer at 99 %: 33,799 decisions, the window was looked at 14 times and always right. The run as a whole failed, for two reasons:

- "Forty requests at the same moment" got no answer to one of them. The app closes the oldest connection when more than 32 have not shown the key yet, so that no other program can shut the user out. Forty new connections in one instant are more than that; a browser opens six. The test now sends its forty requests over at most 24 connections at a time: 360 of 360 repetitions went well, before it was 59 of 60.
- One table was put on hold, because its solver got too little of the processor three times in a row. That is what the app is meant to do then. The three late answers came in the seconds in which two builds had been given a larger share of the processor.

### The final strategy, and a check with very short stacks

The strategy that is shipped learned chips for 265 minutes (37.7 million deals, 797.6 billion decisions) and prizes for 240 minutes (38.5 million deals, 520.6 billion decisions). 5,151,073 situations were learned; 997,895 of them stand in the file of 314.7 MB, all others borrow from them.

A helper who worked with the small stand-in strategy had seen an odd piece of advice: with three big blinds left, the small blind folded a six and a two, and the app called that good, although it valued the all-in 1.2 big blinds higher. So the finished strategy was asked for the small blind with six-two, nine-four and king-two offsuit, with three to ten big blinds, two, six and eight players and all three kinds of ante. What it learned and what is calculated agree: king-two goes all-in everywhere, six-two folds, and the largest difference between the two is .14 big blinds. The odd case belonged to the stand-in.

### Third and fourth round on real Windows (26 December, from 16:22 UTC)

The third round ended after four minutes in the build job. The source of the solver had been pushed before its new check sums, and the job compares every program that it builds with them. That is what it is for; nothing was tested in this round.

The fourth one had the final solver, the complete learned strategy and the window of the app during the long run (test build 610696867496b2cc). **All seven parts passed.** The whole app 15 of 15, Setup and uninstaller 32 of 32 checks (6 more are not possible there), launcher 71 of 71 (5 not possible), Microsoft Defender 11 of 11, now also for the source ZIP: no threat.
Ten tables for an hour, on two computers:

| | hands | decisions | finished tournaments | middle | 95 % | 99 % | longest | in time |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| first | 21,263 | 159,531 | 626 | 179 ms | 396 ms | 530 ms | 2,282 ms (on purpose) | 100 % |
| second | 18,883 | 142,011 | 558 | 201 ms | 447 ms | 598 ms | 2,046.7 ms (on purpose) | 100 % |

28 disturbances each, all ended well. The only answers that came too late, 17 and 10, belong to the disturbances: a solver that stands still on purpose cannot answer. The window of the app in Microsoft Edge was looked at 58 times in each run and showed what was played every time; it took about 20 % of one processor core.
All processes of the browser together had 199 and 194 MB at first and 210 and 203 MB later, the service 98 and 97 MB, then 110 and 107 MB. Whether the window keeps growing could not be judged: that takes 30 minutes without a new start of the page, and there were 28.5.

Two things about the test itself came up:

- The second computer is there to go on when the first one is cut off. It played a whole hour of its own, although the first had finished: the last state was saved only when something was left to do, so it did not know. In a run of four hours it would have repeated the last minutes. Now the end is saved, too.
- The solver's share of the processor was written down as 0. Windows does not tell it for programs that have ended, and nothing minus nothing is 0. Now it says that it is not known. The load of the whole computer, 86 % on average, was always right.

The version of this round was built here once more. Setup, portable ZIP, source ZIP, build identity and all other files are the same as those from GitHub's computer, byte for byte. So the last round can compare the files that are delivered with those that it tests.

### A test that filled the disk

The complete run of all tests stopped with "no space left on device". One file of tests made a copy of the solver with its strategy for each of its trials and kept them all until the end. With the small stand-in strategy of 34 MB nobody noticed; with the final one of 314 MB it was some 20 GB. Now no copy outlives its test.

### What the third independent review found (26 December)

Three reviewers who had written none of it went through the joined program: one used it like somebody who sees it for the first time, one measured speed, memory and disk space, one held every sentence of the documents against the program and the measurements. Others then tried to refute what they had found. Nothing could be refuted.

| Review | Findings, all confirmed | Corrected |
|---|---:|---|
| like a beginner | 14 | all; records `6.14-fixes-ranges.md`, `6.14-fixes-explorer.md`, `6.14-fixes-table.md`, `6.14-fixes-training.md` |
| speed, memory, disk space | 7 | all; above, from "Very deep stacks on the river" to "What the history keeps" |
| documents | 14 | all; the report, the manual, `solver/README.md`, `installer/BUILD.md`, "The calculation is clear about this" above |

What a beginner stumbled over most:

- A range could be kept with other hands than the ones just typed, and hands typed into the explorer were ignored without a word when the solver could not read them.
- A chart stayed on the page while the form beside it already spoke of another situation, and results came up below the part of the page that can be seen.
- When a tournament ended, nobody told the user their place and prize. The list of past hands showed a pot with chips that nobody had called.
- In the training the same bet stood there twice, once by its size and once as the solver's own, and an all-in was not always called an all-in.
- "Clear" stood beside a choice that the solver itself takes in 4 of 100 cases.

Every corrected part was checked once more by somebody who had not written the corrections, with the task to break them. That found four more faults at the table, nine in the charts and the explorer, five in the training and nine in the ranges, the review and the kept calculations. All are corrected, each with a test. At the table every one of the 36 corrections was taken out once in a copy, and each time a test failed.

### Before the release build (26 December)

- The complete test of the solver with the final program and the final strategy: 52 of 52 passed.
- All pictures of the manual were taken again, and its 48 pages were looked at (`6.14-manual.md`).
- The test in a real browser had last run before the page showed the place of a player who is out of a tournament ("6th"). Now it failed there: it expected nothing beside the word "out". The page is right. The test now works out the place from what the service says, like everything else on the seat.
- Two builds of the same commit, one here and one on GitHub's computer, gave the same files, byte for byte. So the long run on real Windows tests exactly the files that are delivered. The results of that run and of the other tests with the finished files came after this source was packed. They stand in the reports, in the evidence, and in this record in the repository.

### The finished files (from 26 December, 19:54 UTC)

- **The files were sent before the four-hour run had ended.** Setup, portable ZIP, manual and start guide went to the user at about 20:10 UTC, after installing, updating, uninstalling, the start program, the whole app and Microsoft Defender had passed on real Windows with exactly these files. The user was told that the long run was still going on, and that a corrected Setup would follow if it found a fault.
- **A test measured too early.** In the recorded run 1 of 432 tests of the dashboard failed: the word "Start" could hardly be read on its button. A button that can be used gets its color within .12 seconds, its text at once, and the test had looked in between. Opened 25 times, the page showed the same thing 25 times in the first moment, and never .2 seconds later. The app was not changed. The tests now wait until colors have stopped changing.

### A small raise was answered like an all-in (26 December, found after the first files had been sent)

The last independent check of the four reports did not stop at the texts. The reviewer of the mathematics asked the solver questions of their own and found this: six players with 15 big blinds each, UTG raises to 2.5, and the big blind only folds or calls, with every hand. Two kings just call. Asked for it, the same solver said that a second raise to 6.7 is worth 8.1 big blinds with them, and the call 5.9.

- **The reason.** With short stacks the learned strategy often goes all-in and hardly ever makes a small raise. A raise that it hardly ever makes is answered like the nearest one that it really makes (`Live::Odd`), and here that was the all-in. But whoever is asked for all their chips can only fold or call. So the answers to a small raise had no raise in them. That was the
  case in 277 of 3,120 situations with a first raise (4 to 40 big blinds) and in 402 of 2,820 with a second raise (10 to 60 big blinds).
- **Why no test had found it.** The check of every position looked for aces that are given up and for a contradiction between two sizes or two seats. Calling with everything is neither. The validation report said "No faults were found", and that was true only for what had been asked.
- **What it cost.** The solver itself was put into the seat of the player who makes such raises, with each of the 169 hands (`tests/solver/small-raises.js`). The raise was better than anything the strategy does itself there, by 0.05 to 0.16 big blinds per hand for a first raise, by 0.007 to 0.056 for a second one, and by 0.006 to 0.026 % of the prizes with prize money.
- **The correction.** What each hand does against the small raise now comes from the learned answers to the small raise, even if that raise was learned from few cases. The all-in only says how many hands go on: at least those that would even call it, and at most as many as the rule for larger raises allows. A first version took this number from the all-in alone; then somebody who had
  raised first went on with every hand against a small second raise, so it was thrown away.
- **After it.** The same 5,940 situations: no longer one without raising again. A small raise, the first or the second of a hand, brings at most 0.007 big blinds per hand, or 0.0031 % of the prizes. In the example the big blind now folds 47, calls 38 and raises again with 15 of 100 hands, two kings among them. The larger the raise, the more is folded. (That was checked without the all-in; compared with the all-in it was not true, see the next section.) In 1,600 more situations, with 3 and with 60 to 300 big blinds, at least 1.8 % of the hands raise again.
- **In play.** Both versions played the same cards against the same opponents. Against the learned strategy of 5.40 the corrected one wins 0 to 0.7 big blinds per 100 hands more, mostly within chance. Against somebody who raises with any cards it wins about 2 to 3 fewer at tables of six and eight, and against somebody who only plays very good cards 4 to 6 fewer when two players have 6 to 8 big blinds each: calling with everything happened to suit
  these two. The solver cannot know that before it has seen how somebody plays; noticing it is the task of the part that adjusts to the others. The corrected version is harder to take advantage of, and that is what the strategy for somebody unknown is for.
- **New checks:** `positions.js` asks 5,904 situations instead of 449, from 3 to 300 big blinds with a grid that is narrower for short stacks, and whoever may raise again after a small raise has to do it with at least 1 % of the hands; the solver before the correction has 742 faults there, the corrected one none. `small-raises.js` is a part of the validation, and a smaller form of it a part of the complete test. `check541 sizes` has 10 and 15 big blinds, too.
- **The values with four, five and six players** had been checked with a method in which only the few deals count where everybody would have acted as they did, in one case no more than 3,360. It now deals the hands as often as they come up after what everybody did, so every deal counts, and it has two new situations, with five and with six players still in the hand. In 94 values the largest difference is what chance explains. With a million hands each, three of the situations show more: where six of eight players have folded, the solver gives the call of the small blind 0.065 big blinds less than the count (four standard errors) and the raises 0.003 to 0.05 less. That is the known simplification that the cards of players who have folded are taken as independent of each other. In the two others, one with prize money and one with a straddle, nothing but chance was found.

The trained strategy is the same file as before. The solver, the Setup, the portable ZIP and everything that was measured with them had to be made again: solver build `05141d10378f9bac` replaces `7816b7b304128568`, and the first files, build `69eb0fed69a380c3`, are replaced by the second ones. The long run on real Windows with the first files was not stopped; it says something about the app, which is the same in both.

Before the second release build the complete test of the solver passed with the new program (53 of 53). One test of the app failed: because the solver plays a little differently now, a hand came up in which the smallest raise that is allowed is already more than the opponent has left. The app called that an all-in, which is right, but the test only looked for a raise to exactly the chips of the opponent. The test was corrected.

The second release build has the build id `cd4f60ec70973d3c`: Setup 187.6 MB, portable ZIP 241.6 MB. It was made on 26 December at 22:12 UTC from commit `edbae0dbb`. All recorded tests, the long runs and the sixth round on real Windows began right after it.

### It gave up too often (26 December, evening, to 27 December)

A fault like the one with the small raises had been found only because somebody asked a new question. So four examiners searched for more of the same kind, each with programs of their own: before the flop, after it, prize money and the adjusting to others, and the code of the correction itself. Four others repeated whatever they had found, with other random numbers. (All eight are AI helpers that had not written the solver.) In about 7,000 random questions nobody saw a crash, a refused question, an illegal answer or a sum that was wrong. But these faults were confirmed:

| | What was found | Weight |
|---|---|---|
| A | A raise of 55 to 95 % of a stack was given up more often than the all-in: with 20 big blinds, ace-jack folded in 89 of 100 cases against a raise to 17 and never against the all-in | high |
| B | At tables of six and eight the button often only calls the big blind when it is the first to play, and then it gave up 65 to 90 % of these hands against a raise. The blinds won by raising with any two cards | high |
| C | After its own second or third raise it gave up too much against a small further one. At 25 and at 40 to 50 big blinds the first correction had made this clearly worse | medium |
| D | Ace-king was folded in 91 to 100 % of the cases against a first all-in from an early seat with 20 to 40 big blinds, although by the solver's own values the call wins 2 to 6 big blinds more | high |
| E | On dry flops the big blind bet about half of its hands into the raiser, most of them with nothing, and gave up 92 to 100 % of them against a raise | high |
| F | Shortly before a jump in the prizes it gave up so much against a raise to 2.5 or 3 that any two cards won by it | high |
| G | On about 11 % of the turns a bet of one and a half pots is called with more than 80 % of the hands | medium |
| H | With three equal prizes and somebody with a tiny stack about to go out, a middle stack went all-in with queen-jack in 60 of 100 cases | medium |
| I | Somebody who is all-in for less than one big blind counted as a real caller, so good hands were folded behind him | medium |
| J | When it is known how somebody plays, the decision before the flop rested on 1,024 deals only | medium |
| K | With prize money an all-in was often called although the exact value said fold | low |

**The common reason of A, B, C and F.** The strategy has learned an answer to every raise, but a good one only to raises that came up often enough while it learned. For the others the solver took the nearest raise that is really made, or the all-in. Nothing asked whether the answers of all players together make sense. They do not when a raise pays with any two cards.

**The correction was examined again.** On 27 December, before anything was delivered with it, three more examiners looked only at the corrected solver (build `9975ace1291b972a`). Two others repeated what they had found after the flop and with prize money; what they had found before the flop was repeated while it was corrected. A to F, H, I and K were gone, J was better. But the correction had opened new holes, because in places the solver now went on too easily:

| | What was found | Weight |
|---|---|---|
| L | After the flop one new piece of code added up 169 places of a list of which only 64 had been filled. What stood in the others was chance. In this build it switched off the rule that a smaller raise is called by more hands, so very small raises looked up to 3 big blinds too good. 15 of 88 ordinary decisions after the flop got other shares, and 15 of 75 in a second sample | high |
| M | With prizes, a raise to a quarter up to two thirds of the stack was answered with an all-in by nearly every hand: with four players left and 20 big blinds, the big blind did that with 90 of 100 hands against a raise of the small blind to 6 (before the correction with 30) | high |
| N | Between two players a first raise to 5 or 6 big blinds was called with king-deuce and queen-seven in 94 of 100 cases, although the solver itself valued the call about one big blind below folding. Somebody who raises so with good hands only won up to 0.1 big blinds per hand by that (before 0.02) | high |
| O | When the big blind is all-in with the blind itself, the small blind called a raise of the button with jack-deuce. The new rule had overlooked that nobody can win such a pot by a raise alone | medium |
| P | Between two players with 20 big blinds, king-five called a second raise to half of the stack, 1 to 1.5 big blinds worse than folding by its own values | low |
| Q | Some strong hands that the strategy seldom bets are never bet any more by the last player (this comes from the correction of E) | low |
| R | A raise to about half of a stack between two players is folded with hands like jack-ten of one suit, although the solver values the call 2 to 4 big blinds higher. That had been so before, too | medium |

A measurement in play showed one thing more. With prize money the calculation now followed its own values so strictly that it lost to a very careful player: with four players and 15 big blinds 13.4 ± 3.8 % of all prizes per 100 hands less than the learned strategy alone.

**The solver as it is now.** Everything is in the calculation at the table; the learned strategy is the same file.

- **The price of a raise** (`Live::price`). All who still have to answer a raise before the flop may give up together only so often that somebody who raises with any two cards, and with them still wins three of ten pots when he is called, comes out as if he had given up (or checked, when that was free). When he is raised again, he has lost what he has put in. Whoever has raised in this hand holds better cards than any two, so he wins more often when he is called, up to nine of twenty pots (P). The raise that has to be answered counts, too. So as long as chips are left behind, a raise at the table is mostly counted with nine of twenty pots, and a first raise between two players with seven or eight; three of ten holds for an all-in, and for a first raise of its own that the solver only considers. Where the strategy gives up more often than this allows, the best of the hands that would give up go on, but only those that win often enough against any hand for what the call costs. When somebody is already all-in, there is no such limit (O).
- **Between a small raise and the all-in**, when both are usual, the larger the raise, the fewer go on, as the larger price asks for, but at least those who would even call the all-in. So a smaller raise is never given up more often than the all-in (A, N).
- **Calls and folds before the flop** (D, K). A large distance between two values used to be tolerated before the flop because so much is still to come. After a call of an all-in nothing is. So this tolerance now grows with what can still be bet after a call, and for exact values only a quarter of it is left.
- **Bets after the flop** (E). Where nobody has bet yet, a bet is listed only with hands that the strategy bets there in at least one of ten cases.
- **Prize money** (F, H, K, M). A chip is worth at most what each chip of this pot is worth on average when we win it, and the price of a raise is counted with the prizes. The others may give up more often there because they have more to lose than to win, but only as far as the call costs a part of their chips. The learned shares count twice as much against the values as in the first correction, and as much as with chips when the raise has a size that the strategy hardly ever makes: there the values rest on guesses about who raises so.
- **Smaller ones.** An all-in for less than one big blind is no call any more (I). When it is known how somebody plays, the hands before the flop are played three times as often, and four times in the study library against a given style (J). All lists begin empty (L), and the complete test now asks ten questions with a tool that reports every use of memory that was never set.

**What was tried and thrown away.** Each of these looked right and was not:

- With prize money the price rule first counted a raise that is called as if the raiser got 30 % of the pot for certain. But he wins all of it or nothing, and with prizes that is worth less. So the others were made to call too much: ace-eight called an all-in in 74 of 100 cases although folding was better. The exact solutions of small games showed it: with three players left and 8 big blinds the big blind gives up 67.2 % there, and the rule allowed only 65.5 %. Counted as a draw it allows 73.3 %.
- The smaller tolerance was first applied in both directions. Then calls that the strategy had learned were left out because they only looked bad against the hands that are expected. Against somebody who raises every second time that cost 13 big blinds per 100 hands at a table of six with 25 big blinds. Now it holds only where a call is worth more than giving up; with prize money in both directions. (That is only true for values that are still estimated. For exact ones, after a call that ends the betting, the smaller tolerance went on holding in both directions, and nobody noticed that this sentence did not describe the program. A day later it turned out to be the cause of a fault: see "The second count was wrong, and what the right one found".)
- A small raise was read for some time as "this hand raises small", not as "it raises exactly this much". That made no difference that could be measured, so it was taken out again.
- Between a small raise and the all-in the answer was first a mix of the answers to both, by a formula that is often used for bets of other sizes. It asks nothing about the hands behind the answers. With three players and 20 big blinds too many went on against a raise of the small blind to 6: it brought 0.061 big blinds per hand, before the correction 0.012, and now it is 0.009.
- With prize money the learned shares could count as much as with chips everywhere. That was the best setting in play, but shortly before a jump in the prizes a middle stack then went on with ace-eight in half of all cases, where it has to fold. So it holds only against raises of an unusual size.

**After it.** Two new checks measure this, and both were also asked to the solver before the correction (build `05141d10378f9bac`; `docs/report/answers-before.json`, `docs/report/giving-up-before.json`). `check541 answers` looks at 24,504 raises before the flop for chips and 17,344 with prizes of 50, 30 and 20 %: every kind up to the fourth raise of a hand, tables of two to eight, 5 to 200 big blinds, every size up to the all-in. "Too often" means that a raise with any two cards would win chips, even if it wins only 15 of 100 pots when it is called, and is given up when somebody raises again.

| For chips | Raises | Given up too often, before | now | More often than the all-in, before | now |
|---|---:|---:|---:|---:|---:|
| First raise | 4,050 | 0 | 0 | 482 | 0 |
| First raise, over a call | 10,547 | 1,377 | 0 | 1,573 | 0 |
| Second raise | 7,791 | 241 | 0 | 1,330 | 0 |
| Third raise | 1,836 | 210 | 0 | 250 | 0 |
| Fourth raise | 280 | 70 | 0 | 54 | 0 |

With prizes the first limit is only a rough one, because whoever calls has more to lose than to win there. Of these 17,344 raises 3,157 were above it before and 111 are now; 2,106 were given up more often than the all-in, and none is now.

`giving-up.js` puts the solver itself into the seat of the player who makes such a raise, with all hands, as at the table. The most that somebody who knows the solver can win with it, per hand in that place:

| Kind of raise | Before | Now |
|---|---:|---:|
| 55 to 95 % of a stack | 0.91 big blinds | 0.01 big blinds |
| Over a call | 0.94 big blinds | 0.21 big blinds |
| Over a call, with prizes | 0.4155 % of the prizes | 0.0044 % of the prizes |
| A small third raise | 1.70 big blinds | 0.20 big blinds |
| A large first raise | 0.01 big blinds | 0.01 big blinds |
| A normal raise shortly before a jump in the prizes | 0.0354 % of the prizes | 0.0010 % of the prizes |

Ace-king, kings, queens and jacks now go on against a first all-in in every one of the twelve cases that are asked, king-queen, eights and king-jack still fold, and on four dry flops the big blind bets 7 to 11 % of its hands instead of 45 to 61 %.

The other side is asked, too: large first raises, hands that have to fold against them, and with prizes how far the answers move away from the learned ones. With four players left and 20 big blinds the big blind raises again with 26 of 100 hands against a raise of the small blind to 6 (learned 14, before the correction 30, in the build with the faults L to P 90).

**A count of its own for both sides.** The gains above rest on the solver's own values. So the answers of all players with all their hands were also taken from whole decisions, and what the raiser wins against them was counted with the exact chances of the cards. The first program for that had mistakes, so its numbers do not stand here any more. What the corrected one says stands in "The second count was wrong, and what the right one found".

**In play.** Both versions played the same cards against the same opponents, and each decision was valued by dealing the rest of the hand out many times against what the opponents really do. Big blinds per 100 hands, now minus before, with the range that chance leaves (95 %); with prizes the numbers are percent of all prizes per 100 hands:

| | Two players, 25 | Three players, 15 | Six players, 25 | Six players, 50 | Six players, 100 | Eight players, 20 | Prizes: four players, 15 | Prizes: six players, 20 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| The learned strategy of 5.41 alone | +0.8 ± 4.5 | +1.9 ± 3.2 | −1.9 ± 2.3 | −2.2 ± 2.4 | −1.1 ± 8.8 | −0.2 ± 4.2 | −0.8 ± 0.8 | −0.1 ± 0.6 |
| The learned strategy of 5.40 | −2.5 ± 13.4 | +1.2 ± 1.6 | +0.5 ± 2.4 | +1.5 ± 8.7 | +5.6 ± 10.3 | −4.8 ± 8.0 | +1.9 ± 3.8 | −0.4 ± 0.6 |
| Raises far too often | +1.0 ± 3.4 | +0.7 ± 0.6 | +2.5 ± 2.8 | +4.0 ± 6.1 | −11.1 ± 20.9 | +3.5 ± 2.4 | −0.9 ± 0.8 | +0.9 ± 1.5 |
| Raises every second time | +5.8 ± 9.4 | +5.7 ± 2.0 | +4.2 ± 2.3 | +13.4 ± 8.9 | +19.6 ± 15.4 | +3.4 ± 3.7 | +0.7 ± 3.8 | −0.9 ± 2.2 |
| Plays few hands | −1.7 ± 2.6 | +0.6 ± 2.0 | −2.9 ± 2.4 | −4.1 ± 7.8 | −9.0 ± 33.0 | −2.8 ± 2.4 | −1.9 ± 3.3 | −0.2 ± 2.4 |
| Calls every bet | +5.6 ± 17.4 | +4.8 ± 7.9 | −13.0 ± 17.0 | −48.1 ± 81.3 | −205.8 ± 398.5 | +7.3 ± 23.4 | +2.4 ± 8.1 | +2.5 ± 4.9 |
| All-in with nearly every second hand | +2.0 ± 0.8 | +0.2 ± 0.2 | +6.9 ± 2.8 | +15.1 ± 6.6 | +19.8 ± 16.0 | +5.6 ± 1.5 | −0.6 ± 1.3 | −2.0 ± 1.5 |

In 12 of these 56 rows the new version is better beyond chance: against somebody who raises every second time by 4 to 20 big blinds per 100 hands (four of six tables), and against somebody who goes all-in with nearly every second hand by up to 20 (all six tables; at the table of three it is only 0.2), and in two rows against somebody who raises far too often. In 4 rows it is worse beyond chance: for chips against somebody who plays few hands, by 3 big blinds at the tables of six with 25 and of eight with 20; with prizes against somebody who raises far too often (four players, 0.9 % of the prizes) and against somebody who goes all-in with nearly every second hand (six players, 2.0 %). With 56 rows, two or three would lie beyond this range by chance alone. That is the price of not giving up so easily: somebody who raises with good hands only is paid more often. Against the learned strategies no difference is larger than chance.

**A last sweep before the build.** `sweep.js` lets the solver play random hands at all seats, replaces about every fifth move by an odd one, and holds each decision against the solver's own values. In 5,002 decisions for chips and 3,002 with prizes no question was refused. (In a first run of the same length there was one, and rightly: the odd move was a raise that the rules forbid, because an all-in before it had been smaller than a full raise. The tool was corrected.) In hands without an odd move the solver gives away 0.007 big blinds per decision before the flop by its own values, beyond what chance explains, 0.016 on the flop, 0.027 on the turn and nothing on the river; with prizes it is 0.004 to 0.006 % of the prizes. The largest single cases are of two kinds. Hands are given up against raises to half of a stack although a call looks better (R). And before the flop weak hands are called on purpose, so that raising with any two cards does not pay: at a table of six with 53 big blinds the big blind called a second raise to 19 with ten-four, 7 to 8 big blinds worse than folding by its own estimate. When it is told that the raiser plays few hands, it folds that hand every time.

**A check from outside.** Where somebody can only go all-in and the others only call or give up, the best play can be calculated exactly. The rule for the price of a raise was held against such solutions. For chips, with two players and 2 to 20 big blinds, the big blind gives up less often in the solution than the rule allows (58.8 against 66.7 % with 10 big blinds, 75.9 against 81.3 % with 20), so the rule never forces a call that the solution would not make. With prizes the rule lies just above the solution, too: 73.3 against 67.2 % with three players and 8 big blinds, and with four players 83.5 against 81.6 % (8 big blinds), 88.4 against 87.5 % (12) and 92.7 against 91.2 % (20).

**What stays, and is told in the report.**

- A raise over a call of the button, and a small third raise with about 25 big blinds, still bring up to 0.21 big blinds per hand to somebody who knows the solver. The learned strategy calls and raises there with hands that are too weak.
- G was not corrected. Against a bet of one and a half or two pots on the turn the solver counts on as many bluffs as its own strategy makes there.
- J got only partly better. With king-deuce on the button and two players behind who are known to call everything, it still gave up in 58 to 100 of 100 cases, depending on the random numbers, although a raise wins there.
- Q and R. The examiners put the cost of Q at 1.5 big blinds per 100 hands or less. R is an old weakness: such raises never came up in the learning.
- After the flop two choices with exact values are still mixed when the difference is less than about 2 % of the pot. That is on purpose: the values are exact only for the hands that the others are expected to hold.
- In the study library a large raise can look worse against somebody with the chosen habit "gives up more" than against somebody unknown. The rule for raises that are hardly ever made is used only for unknown players. (That is only half of it: see "The small faults, asked again" below.)
- Behind a tiny all-in the solver goes all-in itself with king-jack, where a call is worth 0.16 big blinds more.

**Builds.** `9975ace1291b972a` had the faults L to P and was in no finished file. `54de0a280e37deee` had them corrected, but still the mixed answer between a small raise and the all-in; it was replaced within the hour. `6587a1fe6471da73` was meant to be the solver of this delivery. It was built into the third set of files and tested completely, and then replaced, too: see "The second count was wrong, and what the right one found".

### Fifth and sixth round on real Windows: four hours, twice (26 December, from 19:54 UTC, to 27 December, 02:27 UTC)

The fifth round had the first files (build `69eb0fed69a380c3`), the sixth one the second files (`cd4f60ec70973d3c`). Both sets were replaced later because of the solver, but the app around it is the same, so the runs were not stopped. Building, start program, Setup and uninstaller, the whole app and Microsoft Defender passed in both rounds. Ten tables for four hours, with the window of the app open all the time:

| | hands | decisions | finished tournaments | middle | 95 % | 99 % | longest | longer than 1.5 seconds |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| fifth | 81,162 | 509,073 | 1,292 | 213 ms | 493 ms | 670 ms | 2,609.5 ms (on purpose) | 2, and 43 while something was done to the app on purpose |
| sixth | 135,290 | 836,606 | 2,264 | 127 ms | 299 ms | 402 ms | 3,212.7 ms (on purpose) | none, and 76 while something was done to the app on purpose |

100 of 100 disturbances ended well in each run. No crash, no standstill, no silent failure, no action twice, at a wrong table, too old or against the rules. In the first third of 198 minutes the service needed 110.2 MB on average and in the last third 116.3 MB; in the sixth round it was 119.5 and 127.9 MB. The window was looked at 233 and 234 times and was always right; the memory of its page went from 4.1 to 4.3 MB, and from 4 to 4.4 MB.

The verdict of both runs was "failed" all the same, because of one of fifteen checks: the app must never pause, hold a table or refuse an answer without a reason, and there stood "16 x room". The app keeps its history of hands below 300 MB. After 76 minutes, in the sixth round after 61, it began to remove its oldest files, sixteen times in all, and said so each time, as it should. No test had run long enough before to see that notice, so the check did not know it. Now it does: it counts the notice and tells of it in its summary. The app was not changed.

### The third set of files (27 December, 03:16 UTC)

It has the solver with all corrections (build `6587a1fe6471da73`), the same learned strategy as before, and the texts that belong to it. Build id of the app: `0c074a9b724dd7f8`, made from commit `7811fc721`; Setup 187.7 MB, portable ZIP 241.6 MB. Between the first set and this one nothing was changed in what the app does: it accepts the new solver files, and one line gives the tests access to the limits of the mistake marks. All recorded tests, the long runs, the validation, the matches and the seventh round on real Windows began right after it. (All of them passed, and then this set was replaced, too: see "The second count was wrong, and what the right one found". It was never sent. The folder `evidence` has its four hours on Windows under `third-files`; everything else there belongs to the fourth set.)

### The last independent check: what is fixed inside the Setup (27 December, 03:33 to 04:04 UTC)

While the tests of the third set of files were running, three separate AI reviewers read what only a new build could change: the last changes of the solver, the texts inside the Setup, and updating over the first files. A second reviewer tried to refute each finding. They only read and calculated, because the computer was busy with measurements. 17 findings, all confirmed, none severe, and for none of them did the second reviewer advise a new build. So this build stayed at first, and the reports were to say what a user has to know. Some hours later a new solver had to be built anyway. Then the texts were corrected as well, and the app got marks for what an earlier build of the solver had made: see "The fourth and last set of files".

The solver:

- The limit for giving up together holds also when only the raiser is known. It then even asks for more calls, the better his hands are. With two players and 40 big blinds, against a raise to 5 by somebody who raises with his best 20 % of hands, the big blind would go on with 59 % of its hands by heart instead of 39 %. The calculation at the table takes most of this back; a call that is half a big blind worse than folding is still made in 37 of 100 such cases, and one that is 0.8 worse never. The second reviewer put the cost at a few tenths of a big blind per 100 hands at most. For 6.15.
- A raise at the table counts as one that has been made already, so the limit is stricter than this record had said. The words above are corrected; the solver and all measurements stay as they are.
- When finished hands are read, "usual" for an unusual raise depends a little on what is already believed about the player, which it should not. The measured rate of false alarms is as low as before (0.3, 2.7 and 17.0 % with six players for the three settings). For 6.15.

The texts and the study library:

- Manual and Help say that raises which the solver seldom or never makes are not listed. Before the flop that is right. After the flop other amounts are listed, too, with "never" beside them, and on a river between two players all of them are.
- A choice that the learned strategy makes in one of ten cases or more has its loss cut to a small mistake. When the solver also takes it in 25 of 100 cases at the table, it is called Good and nothing is counted, whatever the difference. In 131 of 4,719 recorded decisions there was such a choice, 40 of them in hands without an odd move, where the middle difference was 0.75 big blinds. The page shows the difference and says "not counted". The rule stays; manual and Help will say it.
- "Learned" contains the calls that the rule for the price of a raise adds. Manual and Help do not say so.
- Two small ones: Setup says "less than a minute" and the manual "a minute or two" (it was 21 seconds on Windows), and the start guide calls the manual by the name that it has inside the program folder.

Updating over the first files:

- Reviews, kept calculations and training answers of the first solver look like those of this one: both call themselves 5.41, and the app compares only that. The build is stored, but not shown.
- When an old copy in another folder is still open, the new program only shows that one. Started inside the ZIP, it opens a copy that is installed, without a word.
- Setup says "Version 0.37.0 is already on this PC", because it compares only the version. For the portable ZIP there is no instruction for an update.
- When a four-hour "Test this PC" was interrupted by the update and is ended afterwards, its report names the new build for hours that the old one played.
- The update from the real first Setup to this one had not been tested, only one with small stand-ins. `tests/system/update.js` was then written for it. It does with the real files what people do and what the progress report tells them, in Wine and on Windows itself.

### Seventh round on real Windows: the four hours with the third set of files (27 December, 03:21 to 07:37 UTC)

The build job made the files from the source once more; every program and every release file had the pinned check sum, so Setup and ZIP were the ones that had been made here. Then, on computers of their own: packages and Setup 32 passed (6 left out, because they need Linux), start program 71 passed (5 left out: they need Linux, a larger screen or a computer without Edge), the whole app from Setup to uninstall at 125 % scaling 15 of 15, Microsoft Defender 11 of 11.

Ten tables for four hours, with the window of the app open all the time in Microsoft Edge: **passed, 15 of 15 checks, at the first try.**

| | hands | decisions | finished tournaments | middle | 95 % | 99 % | longest | longer than 1.5 seconds |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| seventh | 82,863 | 533,974 | 1,368 | 198 ms | 470 ms | 671 ms | 3,019.4 ms (on purpose) | 8, and 54 while something was done to the app on purpose |

- 99.998 % of the decisions were in time (99.988 % when those are counted that were disturbed on purpose); at least 99.9 % were asked for. No decision was missing. 7 answers came too late and were not used, and 48 more on purpose.
- 100 of 100 disturbances ended well. No crash, no standstill, no silent failure, no action twice, at a wrong table, too old or against the rules, no fault in the recorded hands of 49 sessions.
- In the first third of 198 minutes without a restart the service needed 110.4 MB on average, in the last third 118.3 MB. All solver programs together needed 151 MB at most. The window was looked at 231 times and was always right; the memory of its page went from 4 to 4.3 MB.
- The app removed its oldest files with hands 17 times, to keep its history below 300 MB. The check knows this notice now.
- The computer had an AMD EPYC 7763 with four logical processors, like the one of the fifth round (middle 213 ms there, with the first solver). So the corrected solver is not slower. The sixth round was faster because it got a newer processor (EPYC 9V45).

### Eighth round on real Windows: the update (27 December, 04:32 to 04:53 UTC)

It ran beside the seventh round, on other computers. The build job made both releases, each from its own commit and with its own scripts: the first one came out exactly as it had been sent on 26 December, and the third one as it was built here. Then the test did in eight parts what somebody does who already has the first files:

- The first Setup was installed (21 seconds) and used: settings, a profile, a tournament with two tables, a cash game with an own seat, two hands kept and reviewed, a chart and a comparison of the three solvers kept, a range, a scenario, a question of the training answered.
- With tables playing, the new Setup was run with its windows. It said that version 0.37.0 is already there, closed the app after the click on Install and was done after 20 seconds. All 87 files were those of the new build, by their check sums and by `--check` and `--repair` of the program itself.
- Everything saved was there, also the game that was playing when Setup closed the app. The saved games went on, a new chart came from the new solver, and "Choose all on this page" and "Review" replaced both reviews by those of the new solver; stars, tags and notes stayed.
- Portable: while the old program was open, the new one only showed that one. After closing it and deleting its folder, the new one ran, with everything saved.

8 of 8 parts passed, at the first try, as in Wine before. The first two trials in Wine had failed because of the test: it had no page open, so the app paused itself, as it should, and it compared a mark that rightly changes with every start.

### All recorded tests with the third set of files (27 December, from 03:25 UTC)

Every part was run again from the beginning, with the finished files and the worktree of their commit, one after the other, because many tests measure time:

- Linux: solver 90 of 90, core 304 of 304, local service 238 of 238, study library 241 of 241, dashboard 432 of 432, bot interface with a stand-in 164 of 164, dashboard with real mouse and keyboard, service and solver 16 of 16, tools of the long run 155 of 155.
- Wine: start program 76 of 76, packages and Setup 58 of 58 (some of these in Linux), the whole app from Setup to uninstall 15 of 15, the update 8 of 8.
- The study library had 240 of 241 at first; why, stands below. It was the only part that had to be repeated for a reason of its own. The part with the packages was cut off when the computer was restarted at 04:27, and began again from the start.
- The mathematical checks passed, 24 of 24. They also went on after the restart, with what was missing.
- Faults built into the core on purpose (06:21 to 07:23 UTC): 191 of 191 were noticed by the tests, each one in a copy of its own.
- Ten tables for 45 minutes in Linux: 47,644 hands, 336,241 decisions, middle 48 ms, 95 % 190 ms, 99 % 287 ms, no answer late and none missing, except 10 while something was done to the app on purpose. 22 of 22 disturbances ended well.
- Ten tables for 30 minutes with the Windows files in Wine: 5,413 hands, 44,394 decisions, middle 353 ms, 95 % 470 ms, 99 % 549 ms, no answer late, except 5 on purpose. 17 of 17 disturbances ended well.
- Both runs say "passed, but not everything was tested": the check of the memory needs 30 minutes without a restart, and these had 28 and 20. In Linux the memory of the service rose in steps to 316 MB while tables played as fast as they can (up to 9,700 hands in one session), and fell to 173 MB by itself in minute 34. That is the way Node.js cleans up, not a leak; the four-hour runs on Windows show the same over three hours without a restart.

### The words of the validation report, checked once more (27 December, 06:26 to 07:15 UTC)

As soon as the final numbers of the mathematical checks were there, a separate AI reviewer calculated every table of the validation report again from the raw results, and a second one tried to refute what the first one had found. No number in the tables was wrong. But ten passages said more than the numbers show, and the second reviewer confirmed all ten:

- "All of this was corrected" stood where faults are left, and the section about limits named none of them.
- What an opponent could gain is an estimate of the solver itself, but it stood under "known answers". Limits that were chosen for this report are a kind of their own now.
- The first page said "0 faults" for 41,848 raises, although 111 of 17,344 raises with prizes are given up more often than the rough limit allows, and an average over all raises made that look like nothing.
- The report said that the calculation has a limit for how far it may go away from the learned answers when prizes count. Only the check has one, and it looks at five places.
- "With every hand" was meant for one kind of place, not for every hand of the game. The searches along the learning were called the same as the long ones, although they made half as many decisions. The false alarms are about one opponent, not about a table of six. The count of raises looks at what the solver knows by heart, which is limited by a rule for the same thing. The first files that the user has contain the old solver. And an error of the prize money was given in the wrong unit.

All of it is corrected, in the progress report, too. The program and the files of the solver are not touched. While correcting it, three things were measured:

**A second count of what a raise brings** (`tests/solver/second-count.js`). It had been made in the night as a trial and was now written a second time, in another language. Both gave the same numbers, and both were wrong: whoever writes the same thoughts down twice makes the same mistakes twice. How that was found, and what the corrected count says, stands in "The second count was wrong, and what the right one found".

**All-ins with prize money.** The reviewer had found a place that no check had asked: four players with 20 big blinds each, prizes of 50, 30 and 20 %, the button raises to 2.1 and the big blind to 6.7. There the button goes all-in with 76 of 100 of its hands, and it has learned 36; with 25 big blinds 72 instead of 36, with six players 56 instead of 31. The check allows 20 more, but in its five places it is at most 13. By the corrected second count such a raise brings the big blind no more than 0.01 % of the prizes per hand there. So this costs little against somebody who knows it, but it is far away from what was learned, and nobody knows whether it is right. It is told as a limit; for 6.15.

**Raises to half of a stack between two players** (R), once more with ten different sets of random numbers: with 40 big blinds each, jack-ten of one suit is given up in 89 of 100 cases on average, although a call is worth 3.3 big blinds more by the solver's own estimate, king-jack of two suits in 89 (3.3 more), queen-ten of one suit in 87 (3.7 more). With 100 big blinds each, ace-queen of two suits is given up in 89 (8.0 more), but ace-queen of one suit, ace-king and jacks never.

The report also says now how to make the program that the checks need. That was tried with nothing but the delivered source ZIP of the solver: the result is the same file as the pinned one, bit for bit.

### The words of the stability report, checked by two reviewers (27 December, 07:39 to 08:15 UTC)

The report of the four-hour test went the same way. One separate AI reviewer calculated hands, decisions, times, disturbances, memory and processor again from the recorded files, and a second one tried to refute what the first one had found. The totals were right, but one row about the memory in Wine was not, and ten passages said more than was measured or left something out. All ten were confirmed:

- **"Shares no code with the app" was wrong.** The program that checks all recorded hands takes the rules of betting (whose turn it is, which amounts are allowed, forced bets, streets, pots) from `app/engine/hand-ledger.js`. That file was written separately from the code that the tables play with, but the app uses it, too, to check its own tables. Cards, blinds, chips and the button from hand to hand, the best hand, and the count of the decisions are worked out by the test program itself. The report says now which is which.
- **"Back after 0.5 s" left out the restart itself.** It counts from the end of a disturbance. From the beginning it took 4.1 and 6.7 seconds when the service was ended by force, and 4.9 and 7.7 seconds when the whole program was closed and started again. Both numbers are in the report now.
- **Windows Server 2025 with the virus protection switched off.** The report only said "real Windows". The computers of GitHub run with the real-time protection of Microsoft Defender off, and the app starts its solver program anew for every decision. What that costs in time on a normal PC was not measured. The progress report names it as never tested.
- **"The same test on your PC"** is a smaller one: eight kinds of games instead of sixteen, and fewer disturbances.
- Runs of 240, 45 and 30 minutes were added up in one sentence; 14.4 % of the decisions came from practice opponents and not from the solver; the 54 slow decisions during disturbances stood only in another section; what the service had reserved for itself (157.8, later 187.8 MB) was left out, although it grew more than the number that was told; and the longest standstill (0.5 seconds for all tables, 2.7 seconds for one) was recorded but not told.
- **A false zero in the memory of the run in Wine.** The test tool had measured another process eight times, one that Wine was just starting. The tool now checks whose memory it reads, and otherwise takes what the app says about itself. For that run it was 194.2 MB in the first third and 206.2 MB in the last one, not 188.7 and 205.7. The verdict does not change.

The program that was tested is not touched by any of this.

### The second count was wrong, and what the right one found (27 December, from 07:10 UTC)

Two separate AI reviewers went through the corrected validation report once more, together with the program that counts (`tests/solver/second-count.js`), and found two mistakes in it. What the raiser can win without the raise was taken from the worst choice instead of from giving up. Where the big blind can check for free, that is not the same, and the raise looked much too good. And with prizes the count forgot that the others play on after somebody has given up. A third mistake came to light while the program was corrected: the values of the solver vary by chance, and the best of several such values is always a little too good. So every hand is asked twice now, with other random numbers. One answer says whether to raise, the other one what that brings, and the other way round.

The 51 raises, counted once more against the answers at the table, by the final solver and by the one before the second correction (`05141d10378f9bac`):

| | Raises | On average, before | now | Worst place, before | now | Now, against the answers by heart, on average | The solver's own estimate, on average |
|---|---:|---:|---:|---:|---:|---:|---:|
| Chips, big blinds per hand in such a place | 30 | 0.24 | 0.03 | 2.18 | 0.35 | 0.03 | 0.001 |
| Prizes, percent of them | 21 | 0.03 | 0.01 | 0.26 | 0.05 | 0.01 | −0.001 |

24 of them bring clearly less than before (more than two standard errors), and 1 clearly more. This part confirms the second correction.

**The all-ins.** The reviewers had also found that 5.41 gives up far too often at the table when the button only calls and the big blind goes all-in, although it knows better by heart. No check had shown that, because in all of them the others answer by heart. So the program asks 486 all-ins now, with 10 to 200 big blinds, each one against the answers at the table and against those by heart. "Before" is the solver of the third set of files (`6587a1fe6471da73`), "now" the final one.

For chips, in big blinds:

| | Places | All give up, of 100: before | now | by heart | Brings per hand there: before | now | by heart | At most: before | now |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| After a call of the button, three and more players | 36 | 91.5 | 83.5 | 83.5 | 0.55 | 0.09 | 0.09 | 1.18 | 0.22 |
| After a call of the cutoff | 27 | 78.4 | 77.3 | 79.6 | 0.29 | 0.05 | 0.08 | 1.37 | 0.26 |
| After a call of an earlier seat | 54 | 52.6 | 55.9 | 60.2 | 0.01 | 0.01 | 0.00 | 0.09 | 0.04 |
| After a call of the small blind | 36 | 75.7 | 83.7 | 85.5 | 0.05 | 0.00 | −0.01 | 0.35 | 0.01 |
| After a call, two players, 10 to 40 big blinds | 6 | 80.3 | 80.5 | 81.4 | −0.01 | −0.01 | −0.02 | 0.00 | 0.00 |
| After a call, two players, 60 to 200 big blinds | 3 | 97.6 | 96.1 | 96.1 | 0.10 | −0.01 | −0.01 | 0.19 | 0.00 |
| From the small blind, after a call of the button or the cutoff | 36 | 75.0 | 72.9 | 76.0 | 0.06 | 0.02 | 0.03 | 0.44 | 0.13 |
| After two calls | 20 | 86.4 | 73.1 | 73.4 | 0.91 | 0.22 | 0.24 | 1.63 | 0.52 |
| Over the first raise | 72 | 62.6 | 64.5 | 66.7 | 0.04 | 0.00 | 0.00 | 1.21 | 0.01 |
| Over a raise and a call | 12 | 69.0 | 58.1 | 59.6 | 0.06 | 0.00 | 0.01 | 0.19 | 0.00 |
| As the third raise, table of six | 21 | 68.7 | 58.8 | 59.3 | 0.74 | 0.12 | 0.11 | 1.71 | 0.42 |
| As the third raise, two or three players | 14 | 60.8 | 58.4 | 59.6 | 0.17 | 0.02 | 0.01 | 0.94 | 0.10 |
| As the fourth raise | 12 | 49.3 | 41.4 | 41.5 | 0.29 | −0.02 | −0.02 | 3.11 | 0.00 |
| As the first raise | 40 | 70.5 | 70.3 | 72.5 | 0.00 | 0.00 | 0.00 | 0.10 | 0.02 |

With prizes of 50, 30 and 20 %, in percent of the prizes:

| | Places | All give up, of 100: before | now | by heart | Brings per hand there: before | now | by heart | At most: before | now |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| After a call of the button, three and more players | 15 | 91.8 | 87.0 | 87.3 | 0.32 | 0.12 | 0.12 | 0.71 | 0.43 |
| After a call of the cutoff | 10 | 90.4 | 87.0 | 87.3 | 0.25 | 0.14 | 0.14 | 0.50 | 0.37 |
| After a call of the small blind | 5 | 84.7 | 84.4 | 85.7 | 0.00 | 0.00 | 0.01 | 0.00 | 0.00 |
| After two calls | 6 | 93.9 | 74.5 | 74.5 | 1.01 | 0.04 | 0.06 | 1.75 | 0.20 |
| Over the first raise | 15 | 73.2 | 72.6 | 79.7 | 0.00 | 0.00 | 0.01 | 0.03 | 0.00 |
| Over a raise and a call | 6 | 87.1 | 57.7 | 53.9 | 1.34 | 0.06 | 0.00 | 1.62 | 0.32 |
| As the third raise, table of six | 10 | 79.8 | 68.6 | 68.6 | 0.43 | 0.10 | 0.10 | 0.64 | 0.24 |
| As the first raise | 30 | 80.2 | 79.8 | 80.1 | 0.02 | 0.01 | 0.01 | 0.15 | 0.06 |

So the calculation at the table did worse than the learned strategy over a call of the button, over a call of the cutoff at a table of eight and at one of six with 60 and more big blinds, after two calls, between two players with 60 and more big blinds, and as the third raise at tables of three and six, most of all with 25 to 60 big blinds. (My first look had said that two players are not affected. It had no stacks above 40 big blinds. That was wrong.) And in hands of two over a raise, where the strategy hardly ever goes all-in itself, the table called far too much, so good hands won by that. With 200 big blinds each, two players, somebody who went all-in every time the button had only called won 3.7 big blinds in 100 hands; now it is 0.0.

**The cause.** By heart the rule `Live::price` keeps enough calls that nobody wins with any two cards. At the table a call that ends the betting is worked out exactly, and `Live::weigh` took such values nearly as they are. They are counted against the hands with which the learned strategy goes all-in there, and after a call or a raise these are good ones. Against them a call with king-eight or queen-jack loses, so such hands lost their share, and nothing held them back. That is right against somebody who plays like the solver, and wrong against somebody who goes all-in with anything.

**It was corrected although everything was ready.** The third set of files was built and tested completely, also with four hours on real Windows. It was not sent. "Investigate and correct situations where live calculations perform worse than the learned strategy alone" stands in the request, and this was such a situation. Both corrections of the evening before had brought faults of their own, so this one was reviewed as well, three times:

- **The first form** (first trial at 08:46 UTC, ready at 10:06) held every all-in between as many hands as go on by heart and a fifth more, the best hands first. A trial that also pulled first all-ins toward the answers by heart lost 2.7 big blinds in 100 hands against somebody who goes all-in with nearly every second hand (two players, 25 big blinds), so there the calculation decides alone. Two separate AI reviewers looked at this form from 10:07 to 10:53 and reported seven faults; four were confirmed. With deep stacks it gave up aces and kings over a call. With equal prizes it called all-ins with hands that lose even against any two cards. It also worked for a way of playing that somebody has given in the study library, where it has no place. And it put too many hands into another raise over a short all-in.
- **The second form** (10:55) had these corrected. Two reviewers looked at it until 11:25 and reported six faults. All six were asked again and are real: it called while others with many chips could still raise; it called although a third player was all-in already; it called with prizes while others were still in the hand, and over a short all-in that somebody had raised again; the upper limit gave up cheap calls that win with nearly everything; and the program for the matches used the rule for a player who is meant to play by heart only.
- **The third form.** The simplest cure was a rule that only holds when nobody else is left in the hand. The count hardly saw a difference. But played on the same cards at a table of six wild players, not one of 6,398 hands ended differently than without the rule, and exactly there the second form had won. So a small program asked five forms on the same all-ins, 147 tables, answers valued with the hands that the others really hold:

| Big blinds in 100 hands more than without the rule (with prizes: percent of them) | second form | nobody else left | final form | by heart | prizes: second form | nobody else left | final form | by heart |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| all play as learned | −0.31 | −0.23 | −0.25 | −0.29 | −0.16 | −0.11 | −0.11 | −0.46 |
| one raises with any cards, often all-in | +0.95 | +0.83 | +0.88 | −1.61 | +0.36 | +0.41 | +0.41 | −0.12 |
| one goes all-in with nearly every second hand | +0.52 | +0.45 | +0.50 | −5.28 | +0.28 | +0.36 | +0.36 | −0.41 |
| all raise far too often | +0.45 | +0.30 | +0.40 | −1.49 | +0.24 | +0.20 | +0.20 | −0.17 |
| all raise with any cards, often all-in | +5.67 | +0.19 | +2.29 | −2.98 | +0.04 | +0.02 | +0.02 | −13.86 |

The second form won more against wild players only because it called where the others could still raise it out of the hand, which the reviewers had rightly called a fault. The final form keeps the rule while others are still in the hand only for chips, when the call takes the last chips anyway and nobody else is all-in. With prizes it only holds when nobody else is left. The upper limit counts only for chips, and only when the call costs 35 % of the pot or more.

Two reviewers looked at the final form as well (12:12 to 12:26 UTC): no serious fault in more than 11,000 random decisions, all 169 hands at about 800 places where the rule changes something, a check of the memory, and a comparison of the values with the cards really dealt. Three small things stay as they are and are told here: the lower limit does not count the rake (in a trial with three players and 15 big blinds each who play as learned, the rule cost 0.21 big blinds in 100 hands with a rake of 5 %, and 0.07 without); while others are still in the hand it depends on the last chip whether the rule holds, so one chip more can turn an answer around; and `allin541.cpp` tells percent of the prizes only when the prizes add up to 100.

**In play.** The final form at 147 tables, 519,690 all-ins, 7,346 answers changed (`tests/solver/allins-played.js`), big blinds in 100 hands more than without the rule, with prizes percent of them:

| | Chips: with the rule | by heart | Prizes: with the rule | by heart |
|---|---:|---:|---:|---:|
| all play as learned | −0.22 ± 0.03 | −0.29 ± 0.04 | −0.07 ± 0.02 | −0.42 ± 0.04 |
| one raises with any cards, often all-in | +0.57 ± 0.16 | −2.19 ± 0.27 | +0.42 ± 0.09 | −0.05 ± 0.12 |
| one goes all-in with nearly every second hand | +0.46 ± 0.14 | −4.98 ± 0.37 | +0.34 ± 0.08 | −0.26 ± 0.11 |
| all raise far too often | +0.33 ± 0.07 | −1.47 ± 0.15 | +0.12 ± 0.04 | −0.34 ± 0.07 |
| all raise with any cards, often all-in | +1.85 ± 0.25 | −3.04 ± 0.49 | +0.08 ± 0.04 | −12.89 ± 0.86 |

**Whole sessions** (`tests/solver/noticed.js`): two players, 50 hands, the other one goes all-in with any two cards every time the button only calls.

| Solver | Big blinds each | All give up at first, of 100 | The all-in brings at first | Noticed after hands | Noticed in | Given up at the end | The all-in brings at the end |
|---|---:|---:|---:|---|---|---|---|
| before | 60 | 96.1 | +1.2 | 12 to 36 | 9 of 10 | 58.8 to 75.8 | −1.7 to −1.0 |
| before | 200 | 99.1 | +1.2 | 13 to 48 | 10 of 10 | 61.4 to 68.1 | −11.1 to −10.1 |
| now | 60 | 93.9 | +0.9 | 12 to 36 | 9 of 10 | 58.8 to 75.8 | −1.7 to −1.0 |
| now | 200 | 98.1 | +0.4 | 13 to 48 | 10 of 10 | 61.4 to 68.1 | −11.1 to −10.1 |

The big blind could also check there for nothing. With all hands that is worth 0.98 and 0.95 big blinds on average (60 and 200 big blinds each), by the solver's own estimate. So against the earlier solver the all-in with any two cards was better than checking until it was noticed, and against the final one it is not, not even at first.

**What stays.** After two calls such an all-in still brings up to 0.52 big blinds per hand there (6 players, 20 big blinds, "f f f c c", BB), and by heart it is as much (0.54): these calls were learned with hands that are too weak. Elsewhere the most for chips is 0.42 (6 players, 25 big blinds, "f f r2.1 f f r6.7", CO; by heart 0.42). In 19 of 389 places for chips it is more than 0.2, and in none of them clearly more than by heart. My first words for the report had said that this was left only after two calls. The complete count showed more, before the report was sent. With prizes, an all-in over a raise and a call brings up to 0.32 % of them (4 players, 25 big blinds, "f r2.1 c", BB; by heart 0.01), because there the calculation alone decides while others are still in the hand; the most of all with prizes is 0.43 % (4 players, 10 big blinds, "f c f", BB; by heart 0.43).

**Tests that stay.** `check541 allins` answers 45 kinds of all-ins with all 169 hands and asks whether the rule does what it says, where it holds and where it must not. Two more tests in `tests/solver/541.test.js` ask the scenes that the reviewers had found, and count what the eleven worst places bring at the table against somebody who knows the answers.

**What the app says about it.** Two things followed from this rule. The app judged by the estimate and by what was learned, so it would have called some folds and calls a mistake that the solver now makes itself. Now a fold or a call that the solver takes at least every second time counts as nothing (`app/service/decision.js`), and Help and manual say so. They also explain why the solver sometimes does something else than its own estimate says.

**Builds.** The final solver is `2b0623ba08dbcfba`, the fourth and last release build `29d36e921506362c`. All recorded tests, the mathematical checks, the matches and the four hours on real Windows were done once more with it.

### The fourth and last set of files (27 December, 12:30 UTC)

It has the final solver (build `2b0623ba08dbcfba`), the same learned strategy as before, and the texts that belong to it. Build id of the app: `29d36e921506362c`, made from commit `ebef09cfc`; Setup 187.7 MB, portable ZIP 241.7 MB. What is different from the third set:

- The rule for all-ins before the flop, see above.
- Reviews and kept calculations that an earlier build of solver 5.41 has made say so. Before, they looked like those of the new one, because both call themselves 5.41 (see "The last independent check").
- A fold or a call that the solver takes at least every second time counts as nothing when a hand is judged.
- Help, manual and start guide say which raises are listed, what "learned" contains, when a difference is not counted, how to put the new files in the place of the first ones, with Setup and with the portable ZIP, how long Setup takes, how the manual is called, and what happens when the app is started inside the ZIP.

The start program, the rules of the game at the tables, the simulator and the connection to platforms are the same as in the third set. When all tests were over, the files were built once more, from the last commit, so that the source ZIP holds the newest tests and this record. Setup, portable ZIP, manual and start guide have to come out the same then, byte for byte, and with the same build id; `build.txt` in the evidence is the log of that build.

### Ninth and tenth round on real Windows (27 December, from 12:37 UTC)

The build job made the files from the source once more; every program and every release file had the pinned check sum. Then, on computers of their own: packages and Setup 32 passed (6 left out, because they need Linux), start program 71 passed (5 left out: they need Linux, a larger screen or a computer without Edge), the whole app from Setup to uninstall at 125 % scaling 15 of 15, Microsoft Defender 11 of 11.

**The update test failed at first, because of the test.** It installs the first Setup of 26 December, uses it, puts the new one in its place and then wants everything that was saved to be as it was. But the new app adds a sentence to each review and each calculation of the earlier solver, as it should since this set of files, and the test did not know that. 4 parts had passed, 1 failed, 3 were not reached. Now the test asks for exactly these sentences, and for none after the review was made again. The tenth round repeated only this part, with the same files: 8 of 8 passed.

Ten tables for four hours, with the window of the app open all the time in Microsoft Edge: **passed, 15 of 15 checks, at the first try.** It began at 13:00 and ended at 17:03 UTC.

| | hands | decisions | finished tournaments | middle | 95 % | 99 % | longest | longer than 1.5 seconds |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| ninth | 136,040 | 868,207 | 2,286 | 119 ms | 290 ms | 401 ms | 3,331.0 ms (on purpose) | none, and 52 while something was done to the app on purpose |

- 100 % of the decisions were in time (99.994 % when those are counted that were disturbed on purpose); at least 99.9 % were asked for. 53 answers came too late, all of them while something was done to the app on purpose. A late answer is never used. No decision was missing.
- 100 of 100 disturbances ended well. No crash, no standstill, no silent failure, no action twice, at a wrong table, too old or against the rules, no fault in the recorded hands of 49 sessions.
- In the first third of 198 minutes without a restart the service needed 118.8 MB on average, in the last third 129.6 MB. All solver programs together needed 138 MB at most. The window was looked at 234 times and was always right; the memory of its page went from 4.0 to 4.3 MB.
- The computer had this processor: AMD EPYC 9V45 96-Core Processor, with four logical processors.

### Eleventh round on real Windows, and a quiet hour on Linux (27 December, from 14:35 UTC)

Reading the finished pages once more had raised three questions that no test answered.

- **Are the answers on Linux and Windows the same?** The progress report said so. This record had only concluded it, because five compiler settings had given the same answers. `tests/solver/same-answers.js` now asks a program 1,163 questions whose answers the program for Linux had given: 1,002 decisions (744 before the flop, 146 on the flop, 71 on the turn, 41 on the river; 376 with prizes, 369 with a player about whom something is known), 101 charts and 60 finished hands to be read. The program for Windows gave the same answers there, on a computer with the processor AMD EPYC 7763 64-Core Processor: all 351,336 entries of the answers (numbers, words, yes or no) are equal, the numbers to the last digit. Only the time that an answer took is not compared.
- **What does the virus protection cost?** In the four hours the real-time protection of Microsoft Defender was off, as the owner of these computers sets it. With it switched on, ten tables played for 60 minutes on a computer with the processor AMD EPYC 9V74 80-Core Processor: 121,793 decisions, middle 241 ms, 95 % 451 ms, 99 % 586 ms, longest 2,340 ms (while something was done to the app on purpose). 2 took longer than 1.5 seconds or never came, and 14 more while something was done to the app on purpose. 28 of 28 disturbances ended well, and there was no crash, no standstill, no silent failure and no fault in the recorded hands. In the four hours without it (AMD EPYC 9V45 96-Core Processor) the same numbers were 119, 290, 401 and 3,331 ms.
- **Does the memory go on growing on Linux?** In the recorded run of 45 minutes on Linux the service had grown from 156.6 to 290.2 MB in the 27.7 minutes before it was ended on purpose. That is more than would be allowed (103.2 MB), but the test judges the memory only after 30 minutes. So ten tables played there for 60 minutes more, without a restart and without any disturbance: 293.4 MB on average in the first third, 319.9 MB in the last one, less than allowed (137.3 MB of growth). It filled up in the first five minutes. After that it was about 309 MB until minute 40 and about 320 MB from minute 45 to the end, never more than 324. 66,947 hands, 474,055 decisions, no fault.

### All recorded tests with the fourth set of files (27 December, from 12:38 UTC)

Every part was run again from the beginning, with the finished files and the worktree of their commit, one after the other, because many tests measure time. Only the mathematical checks ran beside the others, and stood still during the long runs:

- Linux: solver 93 of 93, core 304 of 304, local service 238 of 238, study library 243 of 243, dashboard 432 of 432, bot interface with a stand-in 164 of 164, dashboard with real mouse and keyboard, service and solver 16 of 16, tools of the long run 155 of 155.
- Wine: start program 76 of 76, packages and Setup 58 of 58 (some of these in Linux), the whole app from Setup to uninstall 15 of 15, the update 8 of 8.
- The core had 303 of 304 at first. On a river between two players the whole rest of the hand is solved. When the review of a decision calculated with the bet of 8.01 big blinds that had been made, and the help at the table with the 8.05 of the solver, the values of that bet differed by 0.01 big blinds, much less than their chance errors of 0.07 and 0.10, and the test wanted them to be equal. Now they have to be equal as far as both are sure, and in everything that does not depend on chance to the last digit. The part was repeated, the app was not changed.
- The mathematical checks: 24 of 24.
- Faults built into the core on purpose: 192 of 192 were noticed by the tests, each one in a copy of its own.
- Ten tables for 45 minutes in Linux: 46,488 hands, 330,029 decisions, middle 51 ms, 95 % 189 ms, 99 % 297 ms, no answer late and none missing, except 11 while something was done to the app on purpose. 22 of 22 disturbances ended well.
- Ten tables for 30 minutes with the Windows files in Wine: 4,999 hands, 40,511 decisions, middle 383 ms, 95 % 537 ms, 99 % 628 ms, no answer late and none missing, except 8 while something was done to the app on purpose. 17 of 17 disturbances ended well.

### Matches and counts on GitHub's computers (27 December, 12:37 to 13:30 UTC)

One computer with four processor cores would have needed about ten hours for these measurements with the final solver, beside the tests that need a computer alone. So rented Linux computers of GitHub shared it. Only finished programs were measured there; nothing was learned.

- **The matches:** 72 matches and 38 comparisons of the layers on 6 kinds of processors, each match on one computer. The versions against each other, and 5.41 against its own learned strategy, for five minutes each instead of one before, everything else for two. 5.41 won clearly against 5.40 in 3 of 7 matches and lost clearly in 0, against 5.39 in 7 of 7 (lost 0), and against simple players in 16 of 16 (lost 0). Against its own learned strategy 5.41 as in the app won 20.6 ± 10.0 (2 players, 25 big blinds), 8.7 ± 2.7 (8 players, 25 big blinds), 16.9 ± 7.0 (6 players, 50 big blinds) big blinds in 100 hands. From simple players the old 5.39 won clearly more than 5.41 in 4 of 16 cases (3 of them the player who raises very often, 1 the one who calls everything). In these four matches it raised with 12 to 23 of 100 hands before the flop, and 5.41 with 7 to 13; how much of the difference comes from that was not measured. The reports had not said that until I looked at the finished pages; now both do.
- **The counts:** the second count in eight shares, and the all-ins in play. The first try was cancelled after less than two minutes, because it had taken the last free places and the four hours on Windows had to wait. The second one failed: a computer of GitHub makes the solver program for Linux from the same source with other bytes, because small parts of that computer's own system go into the file, and the counts wanted the pinned bytes. The build id, which is the check sum of the whole source, is the same. So this id decides now, and the released programs have to confirm it here: all 339 places that they had already counted themselves have the same numbers, to the last digit, and 60 places, also with the two earlier solvers, were asked again (`same` in `second-count.json`), without any difference. The Windows programs are not touched by this: there the compiler is pinned, and they come out the same everywhere.

### A last sweep with the final solver (27 December, 12:19 to 12:47 UTC)

The final solver had to decide in 5,002 random places for chips and in 3,002 with prizes, two to eight players, equal and unequal stacks, some of them after moves that hardly anybody makes. It refused none. In hands without such a move it gave away 0.011 big blinds per decision before the flop, 0.009 on the flop, 0.033 on the turn and nothing on the river, beyond what can be chance, by its own estimate. With prizes it was at most 0.005 % of them.

It also showed what its rules against giving up too often cost. In hands without an odd move there were 1,898 decisions before the flop with a price to pay. In 190 of them the solver makes a call, in at least one of twenty cases, that is worse than giving up by its own estimate: half of them by less than 0.13 big blinds, the worst by 3.8 (made in 7 of 100 cases), and among those that it makes in most cases by 2.1 (in 89 of 100 cases). After odd moves it can be much more: 29 big blinds for a pair of tens against an all-in of 79 big blinds, with eight players, two of whom had only called. These calls are wanted, because without them any two cards could win. They stand under the limits in the progress report.

What the rule about all-ins alone changes was asked in a trial of its own: in random hands before the flop, with random moves and unequal stacks, there were 17,392 decisions for chips and 17,334 with prizes. The rule holds for 6,797 and 2,574 of them, and it changed 281 and 91 answers. For chips 249 of these 281 go on more often now, and 135 of these calls lose by the solver’s own estimate, 2.0 big blinds on average and one in twenty more than 8.3. The other 32 give up more often, because of the upper limit: ace-king of one suit against an all-in that cost 144 big blinds to call was the dearest, 29 big blinds by its own estimate. The rows of both trials are in the folder `trials` of the evidence.

### What the last reviewers of the reports found (27 December, 13:42 to 14:34 UTC)

Two more separate AI reviewers held the comparison report and the validation report against the recorded results, and two others checked what they had found. They worked out every table, chart and count again: all numbers were right. The words around them were not always, in twenty passages. All twenty were confirmed, most of them with less weight than the first reviewer had given them, and all are corrected:

- **Comparison.** The report explained the wins of 5.39 over simple players with how often it raises in all matches. More than half of those hands had been played by two players, where everybody raises more; in the four matches that were meant 5.39 raised with 12 to 23 of 100 hands and not with 50. At the tables with prizes it spoke of "15 big blinds each", but there every stack is drawn by chance between 6 and 24 in every deal. A lower limit for what can still be won against the learned strategy was told as if it were all. The measurement with what 100 hands have shown before was described as if it went on with the session beside it; it is one of its own. And the one case of 38 in which the adjusting itself makes 5.41 worse was counted, but not named.
- **Validation.** The table with all checks at a glance said "passed" and did not name the second count, which finds more than that check allows. Two kinds of all-ins that had been given up too often were missing in the text (over a raise and a call with prizes, and as the fourth raise), and so were some cases in which the rule is off. "Every kind of player who raises too often" had been said where four kinds were measured. Now it also tells that the rule sometimes gives up a very good hand, and that over whole hands the calculation is worse than the learned strategy alone against tables full of such players, until the solver knows them.
- **Also in the progress report:** "None was judged as a mistake" was right for 65 plays from poker books, but 8 were judged as a small one, and a rule of the study library has a part in that.
- **Raw data.** Some numbers about weak calls came from trials whose rows were in no result file. They are in the evidence now.

Then a reviewer did the same with the whole progress report, against the request, the source and the recorded results, and another one checked the ten findings. All ten were confirmed, and all are corrected:

- The bot interface had been changed in one more point than the report said: it shares the pace of the tables, so it calculates less for a while after a late answer. The report also did not say that the solver plays the same against everybody there.
- What is left with prize money, and after raises, was told too small: up to 0.43 % of the prizes and not 0.3, in 9 of 97 places, eight of them learned that way; up to 0.35 big blinds for raises and not 0.3, and before the corrections up to 2.2 and not 0.9. And the rivers that are no longer refused are 760, not 1,160.
- That Linux and Windows give the same answers had never been tested. Now it is (see the eleventh round).
- A file with hands can have up to 2 GB, not 4 MB; only a file saved on the page History is taken up to 4 MB and no further.
- The better play against wild players stood under "Measured", a state that was explained nowhere and did not say how it came out. Now it says "Partly", with the numbers for and against. The comparison of the adjusting with the learned strategy alone has a row of its own.
- Three weaknesses of the list "What stays" above were missing in the report: king-deuce on the button with two players behind who are known to call everything, the all-in with king-jack behind a tiny all-in, and the large raise in the study library against somebody who gives up more often. And it said that the rule for all-ins is off against somebody who raises seldom, but not that the older limit is not.
- Limped pots, check-raises and the check of all positions stood under "Done" without the weak places that section 7 tells.
- "From then on the solver calls much more, and such an all-in loses" was right only at the end of the sessions: in 5 of the 19 it still won right after the solver had noticed the player.
- Three of the steps to try on the PC could mislead a beginner: Setup also says about milestone 6.12 and 6.13 that version 0.37.0 is already there; after an emergency stop nothing plays until Reset is pressed; and the buttons for the longer tests have other names.
- "The test, with all you listed" did not say that no test computer has a graphics card, so its use could not be recorded.

One more sentence was corrected on the way: "In a test, that was one flop decision in five" had no recorded number behind it. The random hands in `trials` give 71 of 452, and the report calculates that itself now.

These corrections, and what was added with the last results, were new words again. So another reviewer read only them, and a checker looked at what was found (16:33 to 16:54 UTC). The measured results were right in all of them, ten passages were not exact. All ten were confirmed, two as middle and eight as small, and all are corrected:

- A file saved on the page History that is larger than 4 MB is refused as a whole. The report had said that it "ends at 4 MB", as if the first 400 hands could still be added.
- The check of all positions does not look at larger raises. Another one does, and only at a table of six, for the big blind against the button and the cutoff, with 10 to 200 big blinds.
- The sum of all long runs left out the hour with the virus protection, the only one with late answers that nobody had caused, and did not say so.
- The protection was switched on in the first minute of that hour, not before it: the run began at 14:45:50, and the step that switches it on was over at 14:46:13. The two late answers came after 9.8 and 13.6 minutes.
- The matches were played by a test program made from the same source, not by the program for Linux that was compared with the one for Windows.
- "5 of 8 tables" are five of eight cases: two kinds of players at four tables each.
- Right after the solver had noticed somebody who goes all-in, the all-in still brought 0.4 to 0.9 big blinds more than giving up in five of 19 sessions. Simply checking brings about 1 there, so it did not pay; only the validation report had said that.
- In 85 of the 452 decisions on the flop over a bet no raise was possible at all.
- With prizes, seven of the nine places in which an all-in still brings more than 0.2 % are at a table of four.
- The 351,336 entries of the compared answers are 340,014 numbers, 9,480 words and 1,842 times yes or no.

The stability report got its last numbers at the very end, with the four hours of the ninth round. So a reviewer and a checker read it then, together with everything that the progress report says about the long runs (17:08 to 17:27 UTC). They worked out hands, decisions, late answers, memory and disturbances of the four runs again: all numbers were right, and so was every verdict. Ten passages around them were not, one of them a serious fault. All ten were confirmed and are corrected:

- "The saved game went on" stood beside every emergency stop, every forced end of the service and every restart of the whole program. It is not true for 2 of the 7 emergency stops and 1 of the 2 forced ends on Windows, nor for 1 of the 2 restarts on Linux and in Wine. There practice hands were being played; they are not saved, so they began anew, as they should. The remark about that stood only in the one row where it had not happened. Nothing had failed: only the words were wrong.
- The hour with the virus protection had no verdict in the report. It is "passed, but not everything was tested": without its first ten minutes the window was measured for 28.7 minutes, and 30 are needed. Only eight of the sixteen games were played there, and in the same games the four hours made twice as many decisions in a minute (4,058 and 2,030). More parts of the protection stayed off than the report had said.
- The progress report showed how the memory of the service had grown on Linux, but not that this is more than would be allowed (133.5 and 103.2 MB), in a time that is too short for a verdict.
- "Forty requests at once" are requests to the app itself. That the tables also ask the solver at the same time, as the request for this milestone wanted it to be tested, stood nowhere. In 92 % of the measurements on Windows, 97 % on Linux and 94 % in Wine nine or all ten tables had a question there at the same moment.
- The longest time without a decision, 1.2 seconds, holds only while nothing was done on purpose. One page before stood a decision of 3.3 seconds, which came during a disturbance.
- The use of the graphics card was asked for and could not be recorded, because no test computer has one. The stability report did not say that this is still open, and that the test on the PC records it.
- The times of the decisions include 118,630 of the practice opponents, for whom the solver calculates nothing.
- Not only on Windows did the service give memory back by itself, and the numbers beside the lines of the chart are not the highest ones.
- The command for repeating the whole test left out that the window of the app has to be open, and going on with an interrupted test would have failed as it was described.
- The ten tables did not play "without a break": the runs took 244, 46 and 31 minutes, and only the time in which all tables played is counted.

### The small faults, asked again (27 December, 17:33 to 18:33 UTC)

One of the reviewers had noted that the small faults in the list of limits had last been measured with the solver before the final one. So they were asked again with the final solver. The programs and all numbers are in the folder `trials` of the evidence: `small-faults`, `practice-answers` and `practice-values`.

- King-deuce of two suits on the button with two players behind who are known to call everything is still given up: in 84, 72 and 90 of 100 cases with three players and 25, 50 and 100 big blinds, and in 65 with six players and 50. A raise to 3 wins 0.3 to 1.1 big blinds there by the solver's own estimate.
- King-jack of two suits on the button behind an all-in of 0.6 big blinds (six players, 15 big blinds) goes all-in in 95 of 100 cases. A call is worth 0.15 big blinds more.
- A raise to half of a stack between two players: with 40 big blinds each the solver gives up jack-ten of one suit in 91 of 100 cases, queen-jack in 81, queen-ten in 88 and king-jack of two suits in 87. By its own estimate a call wins 2.6, 4.7, 3.5 and 3.5 big blinds. With 100 big blinds each it gives up ace-queen of two suits in 85 cases, and a call wins 9.4; the report had said about 8.
- The solver before the final one gives the same answer to 1,161 of the 1,163 recorded questions. The two others are all-ins before the flop, where the new rule holds.
- **About large raises in the study library the report told only half.** It said that such a raise can look worse against somebody who gives up more often. With strong hands it looks far too good. With two players and 50 big blinds each, a raise to 12 with two aces is worth 5.8 big blinds when nothing is chosen for the other player, and 32 to 36 with each of the four ways of playing that begin with "Like the solver". With seven-six of one suit it is 0.0 and -4.0 to -4.3. At a raise to 6 it has begun: 8.0, and 15 to 24 with those four, so that the study library recommends it in 100 of 100 cases.

The reason for the last point: these four ways of playing, and the practice opponents By heart, Timid, Pushy and Big bets, take the learned strategy as it is. Raises that this strategy hardly ever makes came up in the learning only by accident, so its answers to them are worth nothing. The solver has a rule against that, but these players do not use it. With two players, 50 big blinds each and a raise to 12, By heart gives up none of 100 hands and goes all-in with 91. With the rule it would give up 73 and raise again with 11. With 25 and 50 big blinds each the trouble begins at a raise to about 5, with 100 at about 8. After the flop it is small: By heart gives up 64 of 100 hands against a bet of four pots, and 84 with the rule; against an all-in of eleven pots 82 and 93.

As soon as a way of playing is chosen for one player, all others at the table answer without the rule, too. Three of the ready scenarios do that, with six players and 100 big blinds each. Nine examples from two of them, all before the flop (nobody known, and one player who calls everything or raises with any cards), showed no such jump. The third one begins after the flop and was not tried. Three rows in the comparison of the single layers were played against such players, those who bet very much, raise more often and give up more often. How much of their results comes from these answers was not counted.

Nothing was changed in the programs for this. A corrected solver would have been a fifth set of files, with all tests from the beginning, for something that touches neither the solver's own play nor the normal setting of the study library. It stands in the report among the limits, with the choice that avoids it, and in the list for 6.15.

**A last reader checked only these new passages** (one separate AI reviewer, from 17:52 to 18:18 UTC) and found four things, all right:

- The advice in the report was not complete. It named only the four ways of playing that begin with "Like the solver". But with three or more players any way that is chosen for one of the others takes the rule away from the rest. Asked again with the final solver: three players, 50 big blinds each, two aces on the button, a raise to 12. With nothing chosen it is worth 7.7 big blinds, with "Plays only good hands" for both others 6.0, and with the same way for the big blind only 38.8. With six players and 100 big blinds each it is 11.3, 8.9 and 74.2.
- What the library recommends by itself becomes wrong, too, not only the value of an unusual size that somebody types in. With two players it opens with a raise to 5 or more, all-in included, with none of 100 hands when nothing is chosen. With one of the four ways it does so with 13 to 16 of 100 hands (25 big blinds each), 20 to 29 (50) and 4 to 8 (100).
- A row of the table in section 2 of the report said the same half.
- This record sounded as if all three ready scenarios had been tried.

The report, this record and the trial file `practice-values` (third and fourth part) are corrected. No program was changed.

### Smaller things found on the way

- When the app starts, it asks the solver a few questions with known answers. One was an ordinary first decision with two aces, and the answer had to contain a raise with a value. A raise that the new strategy never makes itself is no longer listed, so the app refused its own new solver. Now going on with the aces has to be worth more than to fold, by a call or by a raise.
- Three tests of the training failed because of their stand-in for the solver. It compared the number of a street with its name, so a scenario with a raise before the flop never got a situation, and it answered without a pause in which a clock of the app could fire.
- A few limits in the solver tests were numbers that belonged to one strategy file, for example how often a flush calls with the fourth-best card. Now they ask for what every good strategy has to do.
- During the recorded run with the second files one test of the pages waited for ever. A helper waits until a change of color is over, and the browser never says so when that part of the page is closed at once after the change began. Now the helper waits three seconds at most.
- On 27 December the test browser itself stopped once in the middle of a page test. Its page answered nothing any more, not even 1 + 1, and needed no processor time. The app cannot cause that: it uses no message boxes of the browser and no requests that block a page. The test would have waited for ever, and so would everything after it. Now the page is asked every ten seconds; if no answer comes for a minute, the browser is started again and the test repeated, once, and the result says so. This change came after the third release build. It concerns only the test tool `tests/ui/browser.js`; the fourth set has it.
- The study library and the table judge the same decisions, and a test holds the two against each other with real answers of the solver. After these answers had been made anew with the final solver, no example was left in which a loss of prize money is likely but not certain. The two still agreed everywhere, but the test wants to meet every kind, and failed in the recorded run. Two examples were added (21 now), and the part was repeated. The app was not changed. Before the build only four of the twenty files with tests of the library had been run with the new solver.
- One of the questions of the new memory test asked the wrong seat. So the test failed before it had measured anything. It was corrected, and then held against build `9975ace1291b972a`: there it finds the fault in 3 of its 10 questions, and none in the final build.
