# Milestone 6.14: how the parts fit together

This is the agreement between the parts that are built at the same time. `SPEC.md` describes the finished app; where this text and
SPEC.md disagree, this text is newer, and SPEC.md must be brought up to date by whoever builds the part.

## 1. The solver program

One program, `mwcli` (`mwcli.exe`), beside it the strategy files `live541.dat` (5.41) and `live540.dat` (5.40). 5.39 needs no file. The app only
starts it, writes one question to its input, closes the input and reads one line of JSON. Everything is an estimate unless `method` says otherwise.

| Argument | What it does | Typical time |
|---|---|---|
| `--live541` | what one seat does | 10 to 200 ms |
| `--read541` | a finished hand: what it says about how everybody plays | 1 to 5 ms |
| `--node541` | the strategy for all hands at one decision, and what everybody can hold there | 5 ms; river solved 0.2 s; with values 1.5 to 3 s |
| `--spot541` | situations for training | 1 to 50 ms |
| `--live540`, `--live539` | the older solvers, unchanged | 10 to 200 ms |

Exit code 0 answer, 2 bad question (the reason stands on the error output), 3 no result, 4 the strategy file is missing or damaged.
The same question always gets the same answer, on Linux and Windows, whatever the computer is doing.

### 1.1 The question (all modes of 5.41)

Sections `name count number number ...` in any order, separated by spaces or line feeds. Whole numbers unless said otherwise. Every section at most once,
except `seen` and `range` (once per seat). Unknown names, wrong counts and impossible steps are refused.

| Section | Numbers |
|---|---|
| `hand` | `id roll seed` `sb bb ante kind straddle` `rake cap` `dealer seat` `chips*8` `card card` `n board*n` `m (action to)*m`: the same numbers as in the question of 5.40, without prizes and without `also`. Needed. `card card` may be `-1 -1` (unknown) for `--read541`, `--node541`, `--spot541` |
| `prizes` | what the places still to be won pay, the first one first; may have decimals; any number of places. Without it chips count |
| `field` | `(chips players)*`: the players at the other tables of the tournament, in groups (at most 300 groups) |
| `adapt` | `on z least`: adjust to the opponents? `z` x 100: how strong the evidence must be that somebody plays differently at all, and half of so many standard errors of a difference are not believed even then; `least`: so many decisions of a kind must have been seen before it counts at all |
| `seen` | `seat numbers*141`: what is known about this player, as `--read541` gave it. Without it nothing is known. Numbers that no hands can lead to are refused (exit code 2) |
| `also` | `amounts*` (at most 6): choices that are valued too but never taken: 1 = to call or check, else a raise to this bet |
| `range` | `seat weights*1326` (0..1000): this player holds these hands at this decision, whatever they did before. Not for the seat that acts |
| `shown` | `(seat card card)*`: cards that everybody saw at the end; only for `--read541` |
| `effort` | 0..4, how much is calculated. 2 = at the table (the default), 3 = help and review, 4 = study |
| `style` | `s`: a practice opponent with this fixed style acts; nothing is calculated (`--live541`) |
| `against` | `(seat s)*`: these players are known to play this style; the values are then those against such players (`--live541`, `--spot541`) |
| `want` | `--node541`: 1 = also the values of all starting hands (before the flop, 1.5 to 3 s); 2 = the river between two players solved; 3 = the learned strategy of 5.40 |
| `pick` | `--spot541`: `street number tries [least most]`: street 0..3 on which `seat` has to decide, how many situations (1..200), how many hands may be dealt for that (use 200000), and how many raises there must have been before the flop (2 2 = a 3-bet pot; without them: any number) |

Cards 0..51 = rank x 4 + suit (2..A = 0..12, suits c d h s = 0..3). Actions: 0 fold, 1 check or call, 2 raise to `to` (the whole bet of the round), `to` is 0 for the others.
All bets are "to". `roll` 0..999 picks among the shares.

Styles: 0 the learned strategy without calculation, 1 calls everything, 2 tight, 3 wild raiser, 4 random, 5 all-in or fold, 6 folds too much, 7 raises too much, 8 bets too big.

**Numbers of hands.** Combinations 0..1325: for two cards `x > y` the number is `x*(x-1)/2 + y`. Starting hands 0..168: `high*13 + low` for pairs and suited hands,
`low*13 + high` for offsuit hands (ranks 0..12).

### 1.2 The answer of `--live541`

```json
{"build":"b163…","mode":"5.41","id":7,"type":"check","amount":0,"roll":849,"method":"solved","samples":360,"se":5.2,"gap":0.0026,"ms":1195.8,
 "learned":true,"unknown":0,"utility":"chips",
 "choices":[{"type":"check","amount":0,"value":285.1,"se":5.2,"noise":0,"share":913,"learned":151},
            {"type":"raise","amount":100,"value":282.5,"se":5.7,"noise":10.9,"share":87,"learned":316},
            {"type":"raise","amount":165,"value":278.8,"se":2.5,"noise":6.3,"share":0,"learned":242}, …],
 "assumed":[454,-1,-1,-1,-1,-1,-1,-1],"adapted":[]}
```

- `type`: `fold`, `check`, `call`, `raise` (a bet is a raise too). `amount` of a raise = the whole bet of the round, else 0.
- `choices`: 1 to 24, every legal choice at most once, in no special order (first the learned ones, then other sizes, then those of `also`, marked `"also":true`, share 0).
  Raises whose answers are only estimated are left out, unless the solver knows how somebody plays or has learned nothing here: before the flop all sizes that were not learned; before the flop, or above 2.7 pots, those that the strategy practically never makes with this hand; over a bet
  after the flop all raises with a hand that the strategy raises there in less than one of five cases; and where nobody has bet there, all bets with a hand that it bets in less than one of ten. As a choice of `also` such a raise is valued and carries `"rare":true`.
  `value`: chips more than after folding now, or the expected prize in the unit of `prizes`. `se`: standard error of the value (0: exact; on a solved river how far the value was from settled, reckoned like `noise`). `noise`: standard error of the distance to the best choice that is not from `also` (0 for the best one itself);
  in a solved river it is one and a half times what this distance still changed in the second half of the rounds, or what the distances of all hands changed on average, or `gap` in the unit of the values, whichever is most. `share` per mille, the sum is 1000; the chosen action is the one
  that `roll` picks when the shares are added up in the order of the list. `learned`: share of the learned strategy alone, per mille (0 for sizes it does not know).
- `method`: `learned` only one choice was possible, nothing was calculated; `exact` the value is exact for the assumed hands (a call that ends the betting);
  `played` the hand was played to its end `samples` times; `solved` the river between two players was solved for the assumed hands, `samples` = rounds, `gap` = how far from the solution, as part of the pot (the average over all hands: for the certainty of one hand's values see `noise`);
  `style` a practice opponent.
- `learned:false`: the strategy never met such a situation. `unknown`: share of the later decisions for which that was so.
- `utility`: `ICM` with prizes, else `chips`. With prizes also `risk`: how much more a lost chip counts than a won one here (1 = the same).
- `assumed`: per seat how many of all possible hands the player can still hold, per mille; -1 = folded, empty or the asking seat. `adapted`: seats to which the play was adjusted.

### 1.3 The other answers

`--read541`: the question is the whole finished hand (all actions, the board as far as it was dealt, `card card` = -1 -1, `seat` = any player), `shown`, and `seen` for every player who is known.

```json
{"build":"…","mode":"read541","id":1,"ms":0.34,"seats":[{"seat":0,"hands":1,"decisions":4,"loose":0.498,"used":false,"sure":12.4,"needed":86.6,
  "traits":{"plays":{"did":100,"usual":68,"z":0.47,"counts":false},"raises":{…},"allin":{…},"folds":{…},"calls":{…},"size":{…}},
  "seen":[141 whole numbers]}, …]}
```

`did`, `usual`: how often in 100 decisions they did it, and how often the learned strategy would have; `z`: standard errors between them; `counts`: the calculation uses it (with the `adapt` of the question).
`plays` = did not fold before the flop when nobody or one player had raised; `size` = their bets in percent of the usual size. `loose` 0..1: 0.5 = nothing known, 1 = their cards hardly matter for what they do.
`sure`, `needed`: how sure it is, in percent, that they do not play like the learned strategy, and from where on that is enough for the `z` of the question. `used` needs both: `sure` >= `needed`, and at least one kind of decisions with `least` decisions and a clear difference.

`--node541` (the seat that acts is found from the actions, `card card` is ignored):

```json
{"build":"…","mode":"node541","id":1,"method":"learned","street":0,"actor":0,"pot":170,"toCall":50,"minRaiseTo":200,"maxRaiseTo":2490,"utility":"chips","gap":0,
 "choices":[{"type":"fold","amount":0},{"type":"call","amount":0},{"type":"raise","amount":210}, …],
 "shares":[[…],[…], …],"values":[[…], …],"ranges":{"0":[…],"1":[…]},"ms":4.1}
```

`shares[c][h]` per mille for choice `c` and hand `h` (169 starting hands before the flop, 1,326 combinations later; -1 = impossible or never learned). `values` only with `want 1` (before the flop) or a solved river; `null` = not known.
`ranges[seat][h]`: 0..1000, how likely the player still holds the hand compared with their most likely one (before the flop by starting hands). An answer can have 300 KB.

`--spot541`: `{"…":"…","spots":[{"steps":[[0,0],[2,250],…],"street":2,"cards":[5,26],"board":[5 cards],"known":4,"hands":[[c,d]|null, 8 of them],"learned":[{"type","amount","share"}…]}],"tried":66,"ms":0.4}`.
`board` holds all five cards, of which `known` are on the table; `hands` are the cards of all players. The app must show the user only what they may know before they have answered.

## 2. The service

### 2.1 Versions of the solver

`config.solver` is `'5.41'` (default), `'5.40'` or `'5.39'`. The boolean `old` disappears: everything that asks a solver names the version. One module, `app/service/versions.js`, holds what differs:
arguments, data file, how the question is written, how the answer is checked. Help and review for the user use the version of the game, but at least 5.40 (5.39 knows no story of the hand).
The older versions keep giving exactly the answers they gave in 6.13.

### 2.2 New fields of the table settings (`config`)

| Field | Values | Default | Meaning |
|---|---|---|---|
| `solver` | `5.41` `5.40` `5.39` | `5.41` | |
| `adapt` | `off` `careful` `normal` `quick` `own` | `normal` | 5.41 adjusts to the opponents. z / least: careful 2.5 / 30, normal 1.5 / 12, quick 0.75 / 5 |
| `adaptZ`, `adaptLeast` | 0..5 in steps of 0.05; 1..1000 | 1.5, 12 | used when `adapt` is `own` |
| `players` | `null` or one entry for each seat: `solver`, `5.41`, `5.40`, `5.39`, `learned`, `calls`, `tight`, `wild`, `random`, `shoves`, `folds`, `raises`, `big` | `null` | who sits there; `null` = the solver everywhere. The seat of the user stays the user's |
| `stage` | `null` or `{ "prizes": [percent of the prizes still to be won, 1 to 20 places], "others": [{"players": n, "stackBB": x}, up to 10 groups] }` | `null` | only for practice hands: they are played as at this stage of a larger tournament. Needs 5.41 |

A missing field gets its default, so saved games of 6.13 stay the same game (`adapt` has no effect on 5.40 and 5.39).
`settings.json` gets `"v": 2`; when a file with `v` 1 is read, `last.solver` `5.40` becomes `5.41` once, and the user is told. Settings with a name stay as they are.

### 2.3 What is known about the players

- Each table keeps for each seat the 141 numbers of `--read541` (or nothing). After every finished hand, before the next one is dealt, the service asks `--read541` and takes over the new numbers. Nothing changes during a hand.
- Only when the game uses 5.41 anywhere and `adapt` is not `off`. The seat of the user is learned like any other.
- Only public information goes in: actions, and cards that were shown at the end.
- When the reading fails (time, crash) the old numbers stay, the hand is not counted, an event is noted; the game goes on.
- The numbers are saved with the game and come back when it is continued. A new tournament at the same table keeps them, a new game starts from nothing.
- Hand records of games with a seat of the user keep the numbers from before the hand (`seen`: `{ "<seat>": [141 numbers] }`, after the other fields) and the setting how soon the solver adjusted (`trust`: `{ z, least }`), so a later review judges as in the game. Other records keep only what stands in the decisions (`adapted`).
- The state for the page carries only `habits: { hands, used: [seats] }` for each table; `GET /api/table/habits?table=N` gives everything: `{ ok, z, least, seats: [{ seat, position, hands, decisions, loose, used, sure, needed, traits }] }`. Every trait has its own `decisions`, and `most` of them of one kind; `used` is only about players to whom the solver at another seat adjusts (SPEC 4.10).

### 2.4 Records

A decision record gets `mode` (`5.41`), `method`, `gap`, `adapted`, `risk` (only with prizes), and for a practice opponent `style`. The choices keep their form and get `learned`, `se` and `noise`; a decision of the user also gets `noise`, how unsure its `loss` is. Old fields stay; old records stay readable.

### 2.5 Two lanes for the solver

Decisions at the tables come first. Study work gets a lane of its own: at most one process while something plays, else at most half of the slots (at least one). A decision never waits for study work. The emergency stop ends both.
`Solver.ask({ args, wire, signal, deadline, lane: 'play' | 'study', most })` returns the parsed answer and throws `Refusal` with the reason from the error output; `most` = the longest answer in bytes (64 KiB for decisions, 1 MiB for study).

## 3. The study library

Folder `library\` in the data folder of the app. It has nothing to do with the history, which deletes its oldest files when it needs the room; what is in the library stays until the user deletes it.
Code in `app/service/library/`. `index.js` puts the parts together:

```js
createLibrary({ dir, solver, history, session, log, UserError }) → { routes, view(), halt(), close(), on('change', f) }
```

`routes` is an object like the one in `main.js` (`'GET /api/library/hands': (query) => …`, `'POST …': (body) => …`). `view()` is the small part of the state: `{ hands, rev, job: null | { id, what, text, progress 0..1, cancel: true }, last: null | { id, what, ok, text }, problem }`.
Long work is a job: one at a time, more wait in a row; `POST /api/library/job/cancel { id }`. A route that starts one returns `{ job }` at once; its result is read with `GET /api/library/calculation?id=` or the route named below.

### 3.1 A hand in the library

The hand record of the history (SPEC 4.4) with these additions; everything that a foreign hand may not know can be missing:
`id` (8 hex digits), `origin` (`simulator` `you` `import` `training` `platform`), `title`, `note`, `tags` (own words), `star`, `addedAt`, `playedAt`, `kind` (`cash` or `tournament`), `rules` (`{ rakePercent, rakeCapBB, prizes, others }`), `posts` (blinds that were paid out of turn),
`players[].cards` may be `null` (not known), `players[].name` (only for imported hands; the page can hide names), `hero` (seat or `null`), `marks` (found by the app, section 3.3), `review` (section 3.5) and `decisions` (those of the game, when it was one).

### 3.2 Situations

Everything that asks a solver outside a running game starts from one form, a *situation* (`app/service/library/spot.js`):

```json
{ "kind": "cash", "sb": 50, "bb": 100, "ante": 0, "anteType": "none", "straddle": 0, "rakePercent": 5, "rakeCapBB": 3,
  "prizes": null, "others": null, "dealer": 0, "stacks": [10000, 10000, 0, 0, 0, 0, 0, 0], "hero": 1, "cards": "AhKd",
  "board": "7c8h9sTd", "actions": [ { "type": "raise", "amount": 250 }, … ],
  "ranges": { "0": "QQ+,AKs:0.5" }, "styles": { "0": "wild" } }
```

`spot.js` checks it, plays it through `HandLedger` (so only legal steps are possible), knows what is legal at every step, names it in words (with the shared cards), and writes the question for each version and mode. The rules of the game stand in the app's engine only once.
A situation of a hand from a text can have one more field, `"unknown": ["rake"]` or `["prizes"]`: the text does not say how the rake was found, or what was played for. Nothing is counted for it then, and every answer (`notes`), a review, and a scenario made from such a hand say so. The field goes away by itself as soon as the rake or the prizes are filled in. `["chips"]` is the same for a chart or a scenario of a tournament without prizes: "Counted in chips, because no prizes are given."

### 3.3 Marks (hand classification)

Found once when a hand is added, searchable: position and kind of the hero's hand (pair, suited connectors, broadway, ace-x …); stack depth of the hero (`<10`, `10-20`, `20-40`, `40-80`, `80-150`, `150+` BB); players dealt in, players on the flop; pot type (limped, single raise, 3-bet, 4-bet, 5-bet+, all-in before the flop, squeeze, isolation, blind defence);
hero's part (opened, called, 3-bet, defended, folded); last street; heads-up or multiway after the flop; made hand and draw on each street; board texture; check-raise, overbet, bluff caught, showdown, won or lost, size of the pot in BB; largest mistake after a review.

### 3.4 Routes

| Route | Body or query | Reply |
|---|---|---|
| GET `/api/library` | | `{ counts, tags, marks (for the filters, with numbers), limits }` |
| GET `/api/library/hands` | `text= mark= tag= origin= kind= star= from= to= loss= sort= limit= offset=` (marks and tags several, separated by commas) | `{ total, hands: [{ id, title, playedAt, origin, kind, hero: {seat, position, cards, resultBB} , players, potBB, board, marks, tags, star, loss, text }] }` |
| GET `/api/library/hand` | `id=` | `{ hand, frames, decisions: [{ step, seat, street, … legal actions }], review, notes? }`; `notes`: sentences about the hand, when its text can be meant in more than one way or somebody has paid a blind out of turn |
| POST `/api/library/hand/keep` | `{ session, table, hand }` from the history | `{ id }` (the same hand twice: the same id) |
| POST `/api/library/hand/change` | `{ id, title?, note?, tags?, star?, hero?, rules?: { prizes?, others?, rakePercent?, rakeCapBB? } }`; `rules` only for hands from a text or a file, as numbers or as written by the user | `{ hand, rules?, dropped? }`; `rules`: as they are now; `dropped`: the review is gone, because it did not count them. A field that a hand does not have is refused |
| POST `/api/library/hand/delete` | `{ ids }` | `{ deleted }` |
| POST `/api/library/import` | `{ text }` (up to 4 MB) | `{ added, same, skipped: [{ line, reason }], ids, notes?, over? }`; `over`: the rest was not read, and more of the same file is of no use (the library is full, or it is another kind of file); `notes`: `[{ about, text, hands, line }]`, what the user must know about hands that were read, once for each kind (`raises`, `zone`: the time zone, `order`: of a date, `late`: a blind that was paid out of turn) |
| GET `/api/library/export` | `ids=` or the filters of the list, `form=json\|text\|csv` | a file, made while it is sent |
| POST `/api/library/review` | `{ ids, seat?: 'hero'\|'all', version?, against?: { seat: style \| range text } }` | `{ job }`, result in the hand: one entry for each decision (section 3.5), sums, and `notes` about the whole review when there are any. A range in `against` counts at every decision of the hand, whatever the player did before; the page says so |
| POST `/api/library/compare` | `{ spot }` or `{ id, step }` | `{ job }`, calculation with one column per version 5.39, 5.40, 5.41 |
| POST `/api/library/answer` | `{ spot, version?, effort?, also? }` | the values and shares of one decision (up to 5 s) |
| POST `/api/library/spot` | `{ spot }` or `{ id, step }` | the situation put in order, who is to act and what is allowed: `{ spot, here, taken, … }`; nothing is calculated |
| POST `/api/library/node` | `{ spot, solved?, values?, version? }` | strategy for all hands and the ranges (up to 10 s) |
| GET `/api/library/calculations`, GET `/api/library/calculation?id=`, POST `/api/library/calculation/keep` `{ title, … }`, POST `…/delete` `{ id }` | | saved calculations: question, answer, version and build of the solver, time; `changed`: a sentence, when its hand has other prizes or another rake by now |
| GET `/api/library/chart` | `kind= players= depthBB= ante= position= facing= from= toBB= version=`, for a tournament also `prizes=50,30,20` and `others=12x25,3x8.5` (players x big blinds), checked as in a situation | the chart of a place before the flop, or `{ job }` when hands must be played out |
| GET `/api/library/chart/options` | the same | the menus: depths, positions, and the usual bets after what is chosen already |
| GET `/api/library/ranges`, POST `/api/library/range/save` `{ name, text }`, POST `…/delete` `{ id }`, POST `/api/library/range/read` `{ text }` | | `range/read` turns text into 169 and 1,326 weights and back into tidy text |
| GET `/api/library/scenarios`, POST `/api/library/scenario/save`, POST `…/delete`, POST `…/from` `{ id, step }` (made from a decision of a hand, not saved) | | section 3.6 |
| POST `/api/library/training/start` `{ scenario or its id, questions }`, POST `…/answer` `{ id, question, type, amount }`, POST `…/skip`, POST `…/end`, POST `…/delete` `{ id }`, POST `…/keep` `{ id, question, title?, note? }` (the hand of a question goes to the library), GET `/api/library/training?id=` | | one question at a time, without what the user may not know; the reply to an answer holds the judgement |
| GET `/api/library/progress` | `days= kind=` | numbers for each day and for each part (street, position, pot type, stack depth), and `older`: how many answers and reviewed hands lie before these days. A hand counts on the day it was played, not on that of its review |

### 3.5 Judging a decision

For each decision of the seat the solver values all choices and the one that was taken (`also`), with effort 3. A bet that is only rounded in another way than one of the solver's sizes is that size and stands there once (SPEC 4.1, `also`). `loss` = value of the best choice minus value of the taken one, in big blinds (or percent of the prizes), never below 0.
`noise` = the standard error of that difference. Judgement:

| Word | When |
|---|---|
| `best` | it is the best choice, or `loss` is not larger than 2 x `noise`, or the solver itself takes it in at least 25 % of the cases or more often than anything else* |
| `fine` | `loss` up to 0.1 BB or 1 % of the pot (whichever is larger), or the solver takes it in at least 5 %* |
| `small` | up to 0.5 BB or 4 % of the pot |
| `mistake` | up to 2 BB or 12 % of the pot |
| `big` | more |

\* Only up to the limit of `small`. What costs more than that and more than chance is a `mistake` or `big`, however often the solver takes it at the end of its calculation.

Two witnesses are heard before the words `mistake` and `big`: the calculation and the learned strategy. What the learned strategy does itself in at least 10 of 100 cases (for a raise: raising at all, with sizes that it really makes) counts as a loss of no more than the limit of `small`, and the words say so. `loss` stays as calculated, `lossBB`, `lossPot` and the score use what counts, `capped` marks it. This rule came from the second review: 20 of 26 undisputed plays before the flop had been called wrong, 15 of them a big mistake, because the calculation compares sizes that it has never learned and thinks that others give up too often or too seldom. The strategy is no witness when it never learned the situation, when the solver has adjusted to somebody, or when hands or ways of playing were given. `tests/library/textbook.js` keeps a fixed list of such plays.
When the best choice is one that the solver itself does not take here (share below 1 %), the words say so, because the page shows both.
A difference below 0.005 (big blinds, or percent of the prizes) is shown as "nothing" and is always `best`. One below 0.05 BB is told with two decimals, never as "0.0 BB".
A question that is kept as a hand carries `styled` when it was told in the training how others play. Its review does not use that by itself, and a note says so.

Score of a decision: `100 * (1 - min(1, loss / (1 BB + 25 % of the pot)))`, 100 for `best`. Score of a hand or a training session: the mean of its decisions. With prizes the same limits count in chips, converted with the value of a chip there.
A word about certainty always stands beside it: `sure` (loss > 3 x noise), `likely` (> 2), else no mistake is claimed. A hand whose opponent cards are not known is judged by what the opponents can hold, never by what they turned out to have.

### 3.6 Scenarios and training

A scenario: `{ id, name, kind, situation (stakes, stacks or a range of stack depths, players, prizes, others), seat or position ('any', 'BTN', …), street ('any', 'preflop' … ), filters (pot type, facing: nothing, a bet, a raise, an all-in; number of players left; board texture; own hand class), styles of the opponents, difficulty ('all', 'close decisions') }`.
Situations come from `--spot541`, so they arise as in real hands; the app keeps those that fit the filters. With at most 10 BB before the flop the all-in is always valued (`also`), whatever the answer is: going all-in is the question there. Ready-made scenarios for both kinds of games come with the app (at least 12: opening, blind defence, 3-bets, 4-bets, squeeze, isolation, short stack all-in or fold, bubble, final table, continuation bet, facing a bet on the river, overbets, multiway pots, wild opponents).
A training session keeps every question with the answer, the judgement and the time, so it can be looked at again and any question can be kept as a hand in the library. Progress is made from these sessions and from the reviewed hands of the user.

## 4. The page

New tab "Study library" after "History" with sub pages (radio buttons, like the page History): Hands, Review, Charts & explorer, Ranges, Training, Progress. The page "Solver study" stays: the full two-player solutions of flop and turn still need solver 5.39, and every
calculation that uses an older solver says so. New files: `library.js` (frame and list of hands), `player.js` (the replay, taken out of `replay.js` and used by both), `review.js`, `matrix.js` (13 x 13 matrix, shown and edited), `explorer.js`, `ranges.js`, `training.js`, `library.css`.
Every new part is created when it is opened for the first time. The rules of SPEC section 9 stay (contrast, no overlap, sizes, no inline script), the words that must not appear stay.
The tests get higher limits for the number and size of files on purpose; that is written down in the record.

## 5. The long run

`tests/system/stability.js`: the real app (service, solver, ten tables) plays for four hours, with everything the milestone names: tournaments and cash games, different depths and blinds, pause, resume, emergency stop, loss and return of the solver, saving and continuing. It writes its progress every minute and can go on after
it was ended at any point (`--continue`); pauses of the test itself do not count as time played. It runs on Linux, in Wine and on Windows itself, and says which. On Linux and Windows the real page of the app is open all the time in a browser that nobody sees (`--window`), as it is for a user. An independent audit replays every recorded hand with its own rules.
Limits that decide: no crash, no action twice or at a wrong table, no illegal action, no silent solver failure, at least 99.9 % of all decisions within 1,500 ms, memory of the last third at most a quarter plus 64 MB above the first third. The same is asked of the page of the app (a quarter plus 8 MB), which must always show what is played.
In the app, "Test this PC" gets a third length, four hours, which goes on after an interruption.

## 6. Names and numbers

Version 0.37.0, milestone 6.14, solver 5.41. Files: `EightMax-Workbench-0.37.0-M6.14-Setup.exe`, `…-portable.zip`, and so on as in 6.13. File version `0.37.0.14`.
