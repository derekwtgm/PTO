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
| `exploit541.cpp`, `known541.cpp`, `gain541.cpp`, `allin541.cpp`, `match541.cpp`, `tune541.cpp`, `recognise541.cpp`, `rules541.hpp` | only for measuring |

Tests: `tests/solver`. The exact form of a question stands at the top of `live541.hpp`.

## What it learned, and how

By playing against itself: external-sampling Monte Carlo CFR, in which later rounds count more. Nothing is learned on the PC of the user.
What the shipped file has behind it (deals, hours, number of situations, its checksum) is written in `solver/learned541.json`.

- **Tables:** 2 to 8 players, 1 to 300 big blinds, equal and different stacks, individual ante, big blind ante or none.
- **Depth:** 19 fixed depths from 1 to 300 big blinds, each learned by itself. This matters more than anything else: learned for all depths together, the strategy was the average of several right ones and fitted none (the trials stand in `docs/records/6.14.md`).
  A depth between two of them is mixed from both: for every decision one of the two is drawn anew, so that what somebody did before says nothing about how they will read their next one. After the flop there are 14 depths for two players and 4 for more, and while it learns only the nearest one counts there, which fits better than learning the mixture. A table where only two were dealt in is also kept apart from the two blinds of a full table: before the flop and on the flop.
  On turn and river the number of a situation no longer says who raised before the flop once somebody has bet on the flop; there about 5 % of what is learned for tables of two comes from the blinds of fuller tables.
- **Two strategies in one file:** one for chips, and one for prize money. The second was learned at one table with random stacks, where two to all places are paid, from equal prizes to steep ones
  (the first prize is at most 71 % of all; when the winner takes all, prize money and chips are the same, so the first strategy is right). A situation there also says how much more a lost chip costs than a won one brings,
  for the player and for the opponent. Players at other tables were not part of the learning; at the table they count through these two numbers and through the values of the prize money.
- **Sizes it knows.** Before the flop: three sizes to open, two for each of the next two raises, one after that, and all-in. After the flop: a third, three quarters and one and a half of the pot, two sizes for a raise, and all-in.
  Which of them exist depends on the depth. After the flop more sizes are valued at the table, see below; before it only when the habits of somebody are known, when nothing was learned about the situation, or when an amount is asked for.
- **Situations before the flop:** position and players behind, how many have called, how often it was raised, by whom (somebody with few or many players behind), the size of the raise, who acts first later, the depth, the antes.
- **Situations after the flop:** the street, who acts when, the price of a call, who has bet on the streets before and how much, what happened before the flop, what is behind in relation to the pot, 12 kinds of boards.
  With two players left all that is told apart finely, with more players coarsely. A situation between two fixed points is mixed from both.
- **Groups of hands:** before the flop all 169. On flop and turn 16 levels of strength, which also count how a hand can still improve on all cards to come, times four kinds of draws. On the river 48 levels by the share of better hands,
  and 16 for hands that hold a high card of the suit of a possible flush (such a card makes bluffs better and calls better).

How one step of learning works: a deal is made for the whole table. For the player who learns, 64 hands are followed at once, and for each opponent 64 hands are weighed by how likely they are after what this opponent has done.
Before the flop the chances of an all-in come from a table with the exact numbers for all 169 starting hands against all 1,326 hands; on flop and turn from 12 ways to deal the rest. What a mistake costs counts in relation to the pot, because
the same situation comes up with small and with huge pots.

**Wild tables.** When everybody plays well, three all-ins in one hand hardly ever come up, and what stood there was nearly chance: aces were folded in up to 47 of 100 cases. So one deal of eight is played at a table where each of the others acts at random in 1, 15, 40 or 70 of 100
decisions before the flop (after it in at most 5), also with the smallest possible raise or any other size. What is learned there counts a twentieth of a normal deal: it says what to do where nothing else is known, and changes next to nothing where the usual play leads.
The first five of the stages of the long learning had none of them (`solver/learned541.json`).

A situation gets room in the memory when it comes up again. Until then, and when there is no room left, it is played like the most similar situation that has room. When the memory is nearly full, the situations after the flop that were met least are forgotten,
but none that would get into the shipped file. So a run can go on for as long as one likes.

**To learn again** (Linux with AVX-512 or AVX2; 6 to 12 GB of memory; every run gives a slightly different strategy):

```sh
g++ -std=c++20 -O3 -march=native -I../native train541.cpp -o train541 -pthread      # -I only in the source ZIP
g++ -std=c++20 -O3 -march=native -I../native equity541.cpp -o equity541 -pthread
./equity541 equity.bin                                                # chances before the flop, once
./train541 tables tables.bin                                          # strength of all hands on all kinds of flops and turns, once
./train541 train tables.bin equity.bin chips.mem <minutes> chips      # goes on where chips.mem ends; saves it every 20 minutes and at the end
./train541 train tables.bin equity.bin prizes.mem <minutes> prizes
./train541 write tables.bin equity.bin chips.mem prizes.mem live541.dat .1 200 0 5 155      # shares in steps of 5/250, 155 MB of them; without the last two numbers everything that was learned
```

Settings of `train` from the environment: `THREADS`; `GIGABYTES` for the memory (9); `CHECK` minutes between two savings (20); `BOARDS` different boards in one round (150000); `PATIENCE` how often a situation must have come up before it gets room (1);
`START` how strongly it begins like the most similar one (0.3); `WILD` one deal of so many is a wild table (8; 0: none). For `write`: `RARE`, every situation before the flop counts as if each group of hands had been there so many times a minute (3), so that raise wars are not left out; `WIDE`, a group of hands that came to a situation before the flop less than about so many times a minute (3) leans on similar situations.

**What gets into the file.** More is learned than a Setup of a reasonable size can hold. When there is not room for everything, those situations are kept whose loss would change the play most for each byte: how often each group of hands comes there,
times how different its shares are from those it would borrow from a similar situation. Of all situations that hang together by small steps with the same choices, the one that was met most often always stays, so no situation loses its answer.
How much a smaller file costs is measured with the best answer (below); the table is in `docs/records/6.14.md`, and what the shipped file got stands in `solver/learned541.json`.

## What happens at a decision

1. The hand is replayed by the rules of the table. An impossible step is refused, nothing is guessed.
2. For each opponent every possible hand gets a weight: how often the learned strategy would have acted like that with it. A small part is kept for "plays differently", so no hand is ever quite impossible.
   What is known about how this opponent plays changes these weights and what is expected of them from now on (next section).
   A raise that the strategy itself makes in one of 200 cases was made with hands that chance has chosen in the learning. So a raise says only as much about the hand as the strategy makes it often enough; for the rest it says that this hand raises at all, or nothing.
   Players who have folded had cards, too, and mostly small ones: when many have folded, the cards that come and the hands of the others are drawn from a deck in which big cards are more frequent.
3. The choices are listed: those the strategy knows and, after the flop, more sizes: 20, 25, 33, 50, 66, 75, 100, 125, 150 and 200 % of the pot and all-in, where the rules allow them, for bets and for raises.
   Four kinds of raises are left out (`Live::rare`). How the others answer them is only an estimate, and in measurements it was too friendly: before the flop a size that was never learned; before the flop, or for more than 2.7 pots, a raise that the strategy
   practically never makes with this hand; after a bet on flop, turn or river every raise with a hand that the strategy raises there in less than one of five cases; and where nobody has bet there, every bet with a hand that the strategy bets in less than one of ten. This does not hold when
   the habits of somebody at the table are known, when nothing was learned about the situation, or for an amount that is asked for (`also`): that one is valued and marked.
4. Each choice is valued, in one of three ways. *Exactly*, when only a call or a fold is left against one opponent. *Solved*, on the river between two players: the rest of the hand is calculated for all hands both can have, with the cards that
   each hand takes from the other one. Bets that were really made and amounts that are asked for have their own place in this calculation. It goes on, up to four times as long as at first, while more than a hundredth of the pot is missing or our own hand
   would still gain more than that with another choice; not when less was asked for because an answer had come too late. Of very deep stacks only so much takes part as is needed for sensible bets: eight pots, and at least three times the pot after a call of the largest bet so far. An all-in of hundreds of pots is
   almost never made with a hand that can lose, but what it wins and loses in the first rounds would drown all other values. The largest bet of this smaller game stays in the calculation, because the other player has to fear it, but it is not shown, and its share goes to the nearest real bet. What needs more chips at the decision itself, the real all-in above all, is valued after the rounds in a small game of its own with the whole stacks (`River::beside`). The whole stacks take part everywhere when an opponent is known to go all-in even then. A solution that is still further away than half a pot is not used (`Tuning::rough`); then the decision is played instead, and so it is after so many raises that the rest would have more than 800 decisions. *Played*, everywhere else: the rest of the hand is dealt 1,024 to 16,384 times and played to the end with the same cards for every choice; everybody follows the learned strategy, corrected by what is known.
   The strategy itself has learned the answer to a raise that is hardly ever made from slips alone, much too loosely. So everybody answers such a raise like the nearest one that is really made, and the larger it is than that one, the fewer hands go on, the strongest ones:
   as many as leave a player without any chance to win neither better nor worse off with the larger raise (`Live::Odd`).
   With short stacks the strategy often goes all-in and hardly ever makes a small raise. An all-in is no model for the answers to a small raise: whoever is asked for all their chips can only fold or call. So what each hand does there comes from the learned answers to the small raise, and the
   all-in only says how many hands go on: at least those that would even call it, and at most as many as the rule above allows. Between a small raise and the all-in, when both are usual, as many hands go on as that rule allows, but at least those that would even call the all-in: a smaller raise is never given up more often than the all-in.
   And before the flop there is a limit to how often all who still have to answer a raise may give up together (`Live::price`), whatever the strategy has learned: somebody who raises with any two cards, and with them still wins three of ten pots when he is called, must not come out better than by
   giving up. When he is raised again, he has lost what he has put in. Whoever has already raised in this hand holds better cards than any two, so he wins more often when he is called (up to nine of twenty pots). Where the others would give up more often than that allows, the best of the hands that
   would give up go on, as far as they win often enough for what the call costs; two cards of one suit or close to each other count more than their chance when all cards are just dealt. With prize money the same is counted with what the chips are worth, and because the others risk more than they
   can win, too, they may give up somewhat more often, the more of their chips a call costs. When somebody in the pot is already all-in, no raise wins it alone, and there is no such limit. `check541 answers` counts it for raises of every kind. The rule does not hold against somebody whose habits are
   known, nor for what the study library calculates against a given style: there it is known how they answer.
   When the likely hands of several opponents overlap so much that independent draws nearly always clash, one hand after the other is drawn anew, and two players at a time share out their four cards again; `check541 clashes` compares this with a full count. Such draws follow from each other, so the error of a value is then taken from
   how far long stretches of them lie apart; `check541 errors` compares it with what other random cards really change.
   For our own later turns three ways are tried: after the learned strategy, without another chip, and without folding again. The best one counts. It was picked with the same cards, so what an answer tells about its errors (`se`, `noise`)
   counts every way that can still be the best one; `check541 doubts` compares that with many other cards. For its own play the solver uses the error of the picked way.
   When it is known how somebody at the table plays, the hands before the flop are played three times as often, and four times as often against a given style of the study library: there the learned shares help less, so the values must be surer.
5. With prizes, chips count by the usual model for the chance of each place (Malmuth-Harville), with the players at other tables.
6. The share of each choice is its learned share, made smaller the more its value is behind the best. A distance that can be chance is not punished much. Before the flop a larger distance is tolerated than later, because so much is still to come that is only estimated; with prize money less than with chips, except against a raise of a size that the strategy hardly ever makes: there the values rest on guesses about who raises so. When the values are exact, only a quarter of what is tolerated after the flop; and where a call is worth more than giving up (with prize money also the other way round), only as far as something can still be bet after the call.
   Before the flop, when a raise asks for all our chips or for all that the raiser has, and nobody has called it yet, there is one more rule (`Live::guard`): against somebody who is not known, of the hands that the strategy has there at least as many go on as by heart, the best ones first: those that win
   most often, half against the hands that the raiser is taken to have and half against any two cards (`Live::between`). The values count the hands with which the strategy goes all-in there, and after a call or a raise those are good ones, so each weaker call looks a little bad. But somebody unknown may do it
   with any two cards, and if everybody left out these calls, that would win. What wins even against aces to jacks and ace-king alone always goes on when nobody else is left, and what loses even against any two cards does not go on because of the rule. For chips there is also an upper limit in a hand of two,
   when somebody had called or raised before the all-in and the call costs 35 % of the pot or more, counted with the call (`Tuning::dear`): at most a fifth more hands go on than by heart (`Tuning::more`), because there the calculation called too much, and good hands won by that. The calculation alone decides:
   - when nobody had called or raised before the all-in, because then the hands are of every kind (only where the strategy hardly ever makes such an all-in, at least as many hands go on as by heart);
   - while others are still in the hand, when the call does not take our last chips (they could still raise us out), when one of them is all-in already, and with prize money; and with prize money also when two or more others were in the pot, because there the answers by heart are poor;
   - when it is known that the raiser raises less often than usual, and in the study library when the hands or the way of playing of the others are given. Against a raiser who is known to raise as often as usual or more often, there is no upper limit.

   When somebody has given the hands of the others, the learned shares do not count, because they were learned against other hands. Every choice says how far its distance to the best one can be chance (`noise`), a solved one, too:
   there it is what still changed in the second half of the calculation, or what is missing to the solution on average, whichever is more. A number from the app (0 to 999) then picks one.
   The same question always gets the same answer: the amount of work depends on the question, never on the clock.

## Opponents who play differently

Everybody is expected to play the learned strategy until the hands show something else. After each hand `--read541` compares every decision with what the learned strategy does there with the hands this player can hold. Six kinds of decisions are
kept apart (before the flop: nobody has raised, one raise, more; after it: no bet, a bet, a raise), and for each: folds, calls, raises and all-ins, the size of the bets, and what the cards shown at the end say about whether they do it with any hand.

What is seen counts only when three conditions hold; how strict they are can be set in the app:

1. All decisions of the player together must prove that they do not play like the learned strategy. The proof is a bet at fair odds: before each decision something is laid on what is expected of them by now, and what they do pays as if they played the
   learned strategy. Somebody who really plays like it, also with slips in up to 3 of 100 decisions, lets such a bet grow to the n-fold in at most one of n sessions, no matter how often one looks (Ville's inequality). So the setting is also a
   guaranteed limit for false alarms: 1.2 % of the sessions (careful), 13.4 % (normal) or 45.3 % (quick). `recognise541.cpp` measures how many there really are; there were always fewer. `--read541` says how sure the solver is (`sure`).
   The stake is shared out from the start: half of it on what has been learned about this player so far, the rest on nine common habits (gives up too often or hardly ever, raises too often or hardly ever, all-in too often, plays too few or too many
   hands, bets too much or too little). Each part is a fair bet of its own, so the limit stays the same, and a common habit is noticed earlier. Where a forecast says the same as the strategy, nothing is staked.
2. Enough decisions of the kind were seen.
3. The difference is larger than what chance alone explains. Half of so many standard errors as the setting names are not believed, only the part beyond that counts.

How that changes what is expected of a player (`Model::apply`) follows from two questions. **How often do they give up?** Somebody who gives up more often gives up the weakest of the hands that the strategy goes on with, and somebody who gives up less often goes on with the next best ones; the
border is soft, and the cards that they had to show say how much their cards matter to them at all. So a raise of a player who hardly ever plays a hand says a lot about it. **How do they go on?** What they do less often than usual they do less often with every hand alike: the rare all-in of somebody
who only calls says as much as anybody's. The hands that they play in addition go to what they do more often than usual. `gain541 guess` measures how well that describes players whose way of playing is known: how much more probability the solver gives to their cards and to their next action after some hands.

A raise of a size that the strategy never learned looks good only as long as the answers to it are guessed. Against somebody who is known, such raises are taken when it is known how this player answers raises at this point; that they give up much elsewhere is not enough (`Live::answered`).

So after a few hands nothing changes, and against somebody who plays like the strategy nothing changes later either. Switched off, the baseline strategy stays as it is.

## What is measured

- **A game with a known solution** (`known541.cpp`): fold or all-in between two players. The exact solution is calculated separately with exact chances; what the learner finds is compared with it.
- **Rules, prize money, river** (`tests/solver/check541.cpp`): random hands against the rules, prize money against the plain definition, the river against a small game with a known solution.
- **The best answer** (`exploit541.cpp`): somebody who knows the learned strategy learns to play against it. What they win is a lower bound for what the strategy can lose; a stronger search finds more, so numbers of different searches must not be compared.
- **What somebody can hold** (`check541 ranges`, `folded`): the hands after given actions against a count over played hands, and the cards that are missing because players with other cards folded.
- **The values in another way** (`check541 values`): every choice in eleven situations, with up to six players still in the hand. The strategy is read a second time, everybody gets hands as often as they would have acted as they did with them, and whole hands are played.
- **How sure a difference is** (`check541 doubts`): ordinary decisions, each with many other random cards. When an answer says that a choice is clearly behind the best one, is it?
- **Solved rivers** (`check541 rivers`, `deep`): whether the shares fit the values, and whether what is said about their certainty holds after 3,000 more rounds; and with very deep stacks, how much an answer gives away in the whole game with all chips, with the limit of the depth and without it.
- **What the calculation adds** (`gain541.cpp`): the calculated decision against the learned one, decision by decision, against opponents whose style is known exactly. `run` measures it with nobody known, or with what a file of `watch` says about them; with `SESSION=100` it plays whole sessions of 100 hands in which nobody is known at the beginning, as at a table of the app.
  Two things exist only for these programs: the style `waits` (all-in with the best five of 100 hands, gives up all others), and `OTHERS`, the weight of the weaker hands in a huge all-in of somebody unknown (1).
- **Noticing how somebody plays** (`recognise541.cpp`): after how many hands the solver begins to adjust to a player, and how often it does so with somebody who plays exactly like itself. For that second number there is a mathematical limit.
- **Every position before the flop** (`tests/solver/positions.js`): 2, 3, 6 and 8 players, 3 to 300 big blinds, the big blind against raises and calls of every other position; it looks for contradictions such as aces that are given up, or somebody who may raise again after a small raise and never does.
- **Raise wars** (`check541 aces`): players who act at random raise again and again before the flop, and the learned strategy is asked with aces. Against such players an all-in with aces wins chips on average, so when only chips count, giving them up there is a mistake.
- **Raises of every size** (`check541 sizes`): the whole decision in the big blind with all 169 hands against raises to 2.5, 4.5, 8, 12 and 20 big blinds: the larger the raise, the more is folded, no huge all-in that was never learned, and some hands always raise again.
- **Do they give up too often?** (`check541 answers`): some 40,000 raises before the flop, the first one, one over a call, the second, third and fourth, from every seat, in every size, with 5 to 200 big blinds. How often do all give up together? The limit is counted there on its own, for a raiser
  who still wins 15 of 100 pots with any two cards when he is called, and gives up when he is raised; and a smaller raise must not be given up more often than the all-in.
- **What a raise brings that the solver itself seldom makes** (`tests/solver/giving-up.js`): whole decisions. More than half of a stack, over a call, the third raise of a hand, before a jump in the prizes: how much better is such a raise for an opponent than what the solver itself would do in
  their seat? And clear cases: big pairs and ace-king against a first all-in, weak hands before a jump in the prizes, and how often the big blind bets into the raiser on dry flops.
- **All-ins before the flop** (`check541 allins`): 45 kinds of them, some with unequal stacks, each answered with all 169 hands. Where the rule of step 6 holds, at least as many hands go on as by heart, unless the raiser is known to go all-in less often than usual; the best ones first, and where there is an upper limit at most a fifth more. For chips aces and kings are never given up there. Where the rule does not hold, it changes nothing.
- **What that rule wins and loses** (`allin541.cpp`, all tables with `tests/solver/allins-played.js`): all-ins that one seat has to answer against players whose style is known exactly. The answer with the rule, without it and by heart are compared by the true values, on the same cards.
- **A second count from outside** (`tests/solver/second-count.js`): 51 raises and 486 all-ins. Everybody who has to answer decides with every hand, as at the table, and what the raise brings against these answers is counted with the exact chances of the cards, also against the answers by heart. `tests/solver/noticed.js`
  plays sessions against somebody who goes all-in with anything, and shows after how many hands that is noticed.
- **Small raises with short stacks** (`tests/solver/small-raises.js`): the strategy itself goes all-in there instead, but an opponent may make them. How much better are they for this opponent than what the solver itself would do in their seat?
- **Plays from the textbooks** (`tests/library/textbook.js`): 65 plays about which the usual books agree, fixed before the first result was seen: how the study library judges them, and what each version of the solver does there itself.
- **Matches** (`match541.cpp`): against 5.40, 5.39 and simple styles; every deal is played twice with changed seats. A match shows who wins between these two, not how good a player is.
- **Settings** (`tune541.cpp`): how strictly the values count in step 6 was chosen from recorded decisions and confirmed with new ones.

The results for the shipped file are in the records of the release.

## What is left out

Exact cards inside a group of hands count only on the river between two players and in all-in calls. What the cards of players who have folded change is taken card by card, as if they were independent of each other, and it changes the cards that come,
not the list of hands that the app shows for an opponent. With three or more players the strategy is coarser, and no method guarantees that self-play ends at a balance there. Agreements between players, time,
and what somebody shows on purpose do not exist for it. The model for prize money gives equal skill to everybody and does not know about blinds that will rise.
