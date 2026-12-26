# The study library: files and forms

For somebody who maintains the app. How the parts fit together and what the page asks for is in `docs/design-6.14.md`, chapter 3; this file says how the data look: on the disk, in memory, and in the files a user exchanges.
Cards are numbers from 0 to 51 (rank x 4 + suit, ranks `2` to `A`, suits `c d h s`), seats 0 to 7, amounts whole chips, times milliseconds since 1970.

| File in `app/service/library/` | What it does |
|---|---|
| `index.js` | puts the parts together: `createLibrary({ dir, solver, history, session, log, UserError })` gives `{ routes, view(), halt(), close(), on('change', f) }` |
| `store.js` | one list on the disk, see 1 |
| `jobs.js` | long calculations, one after the other |
| `hands.js` | the hands: taking in, changing, finding, showing, texts and files in and out |
| `walk.js` | plays a hand again through `app/engine/hand-ledger.js`: what it needs, every step, the pictures of the replay, the sentence about the result |
| `marks.js` | what a hand can be found by, see 3 |
| `text.js` | hands as text, as the app's own files (also older ones), and as a table, see 4 and 5 |
| `ranges.js` | ranges as text and as numbers, see 6; also the numbers and names of cards and hands |
| `beside.js` | what can stand beside a hand in a file: words, a review, the kept decisions, see 5 |

## 1. The files

Folder `library\` in the data folder of the app: `hands.jsonl`, `ranges.jsonl`, `calculations.jsonl`, `scenarios.jsonl` (the user's own), `training.jsonl` (the trainings) and `answers.jsonl` (every answered question of them). A file is made when the first entry comes. Nothing here is ever deleted by itself.
One line for each change, the newest at the end; the last line of an entry counts:

```
{"crc":"xxxxxxxx","format":"eightmax-workbench-library","version":1,"store":"hands"}
{"crc":"xxxxxxxx","id":"0a1b2c3d","form":1,"size":812,"short":{…},"record":{…}}
{"crc":"xxxxxxxx","gone":["0a1b2c3d"]}
```

- `crc`: check sum (CRC-32, 8 hex digits) of everything behind it in the line, so that a single wrong character is noticed. `short`: what stays in memory (the line of the list, and what a hand is searched by), `size` its length in bytes, `form` the number of its kind.
- Only `short` is kept in memory. The whole `record` is read from the file when somebody asks for it. A start reads the file once and looks into no record.
- New lines are written together after 0.3 s and are on the disk before they count as saved. When more than 1 MB and more than half of a file is out of date, it is written anew beside the old one (`hands.jsonl.new`) and then swapped.
- **An end in the middle of a write** costs at most the last change, and the user is told. **A damaged line** is left out, copied to `hands.damaged.jsonl`, and told in `view().problem`; only after that the file is written without it.
- **To mend a line by hand**, put the record alone into a line, `{"record":{"id":"0a1b2c3d", … }}`, without a check sum. It is accepted, and gets one when the file is written anew. `{"gone":["…"]}` deletes an entry.
- **A full or locked disk**: everything stays in memory, the user is told, and it is tried again every 5 s. With more than 64 MB waiting, nothing new is taken in (`library-not-saved`); deleting is always possible.
- **A file of a newer version** is not touched, and the list is closed until the newer program is back (`library-newer`).
- Room: 20,000 hands, 2,000 calculations, 1,000 trainings, 500 ranges (`LIMITS` in `index.js`), 500 own scenarios (`scenarios.js`) and 20,000 answers (`training.js`); then `library-full`. One entry can have 16 MB.

A change of the form of `short` (or of the marks): raise `FORM` in `hands.js`. The next start reads every record once, finds everything again, and writes the file anew. A change that an older version could not read: raise `VERSION` in `store.js`.

## 2. A hand

The record of the history (`SPEC.md` 4.4) and what is known besides. Everything below `text` can be missing.

| Field | |
|---|---|
| `id`, `key` | `key` is a check sum (SHA-256) of what was played: blinds, seats, chips, cards, actions, and `ref`. The size of a chip and the order of the two own cards do not matter. `id` is its first 8 digits, so the same hand has the same id on every PC, and cannot be added twice |
| `origin` | `simulator`, `you` (a hand of the user), `import`, `training`, `platform` |
| `kind`, `rules` | `cash` or `tournament`; `{ rakePercent, rakeCapBB, prizes, others, straddle }`. The rake is `null` when nobody knows how it was found (cash games from texts), `prizes` when they are not known or there are none. For a hand from a text or a file both can be filled in later, see below |
| `title`, `note`, `tags`, `star` | the words of the user: 120 and 5,000 letters, 20 tags with 40 letters each, no comma in a tag |
| `playedAt`, `addedAt` | when it was played (whole seconds, because a text knows no more), when it came into the library |
| `hero` | the seat this hand is about, or `null` |
| `sb bb ante anteType straddle dealer you board pot rake winners showdown` | as in the history |
| `posts` | only when somebody has paid a blind out of turn: `[{ seat, live, dead }]`. `live` counts as a bet, `dead` only lies in the pot. The first is also in `blind` of this player, the second in `ante` |
| `players` | `{ seat, position, name?, cards, before, ante, blind, stack }`; `cards` is `null` when nobody has seen them; `name` only in hands from a text |
| `actions` | `{ street, seat, position, type, amount, paid, allIn, ms? }`; `amount` of a raise is the new bet of this street |
| `text` | what happened at the end, in one sentence |
| `marks` | see 3 |
| `review` | what `study.js` has found, or `null` |
| `decisions` | what the solver had said during the game (only hands of the simulator) |
| `ref` | the number of the hand in the text it came from |
| `unit` | the money of a text: `factor` chips are one unit of money, `sign` stands before a sum, `grain` is the smallest sum in chips |
| `unsure` | `true`: the raises in its text can be meant in more than one way, and nothing in this text has shown which one is right |
| `unfinished` | `true`: the hand stops at a question, without a result |
| `source session table hand startedAt endedAt mode seen` | where a hand of the simulator comes from |

**Only what can have happened gets in.** `complete()` in `walk.js` plays every hand through the rules of the app, whatever it comes from, works out positions, bets, pots and stacks itself, and compares. Chips that cannot be divided may be off by one smallest unit for each seat.

**A blind out of turn** is paid in cash games by somebody who is new at the table or has missed one: a big blind that counts, a small one that does not, or both; less only by somebody who has no more. The rules in `hand-ledger.js` do not know that. `walk.js` adds these chips when the others have paid their blinds (`Posted`), and keeps the dead ones apart from the bets when it makes the side pots: they belong to the main pot. A question to the solver has no place for them, and without them the pot and what this player can hold would be wrong. So `spot.fromHand()` refuses such a hand (`missed-blind`), and the review, the explorer and the scenarios say why. It can be replayed, searched and exported like every other one.

**What a text does not say can be filled in later.** `POST /api/library/hand/change` takes `{ id, title?, note?, tags?, star?, hero?, rules? }`; `rules` has one or more of `prizes`, `others`, `rakePercent`, `rakeCapBB`, as values or as somebody writes them (`"50, 30, 20"`, `"12 x 25, 3 x 8.5"`, `"4,5 %"`). Empty means: not known. They are checked like those of every situation (`money()` in `spot.js`). The app knows them for its own hands, so there they are refused (`known`). Every other name is refused with this name. With other rules
the review of the hand goes, because it has not counted them (`dropped: true` in the answer); a review that is running at that moment is not stored; a kept calculation stays, and says when it is opened that it has counted others (`changed` in `GET /api/library/calculation`).

`steps(hand)`: one entry for each action, `{ step, seat, position, street, pot, toCall, currentBet, bet, stack, players, legal: { canCheck, callAmount, canRaise, minRaiseTo, maxRaiseTo }, type, amount, paid, allIn }`, everything as it was before the action. `step` is the number of the action, and of the picture before it in `frames(hand)`.
`frames(hand)`: the pictures of `app/service/replay.js`; unknown cards are `null`; a hand without an end has no picture of the result, and its last one says who has to act.

## 3. Marks

Found by `marks.js` when a hand comes in or is changed. A mark is `group:name`. Of the groups with a star a hand can have several marks, of all others one at most.

| Group | Names |
|---|---|
| `position` | `UTG` `UTG+1` `MP` `HJ` `CO` `BTN` `SB` `BB` `BTN/SB` |
| `cards` | `big-pair` (TT+) `middle-pair` (66 to 99) `small-pair` `high-suited` `high` (both T or higher) `ace-suited` `ace` `connectors` `gappers` (76s, 86s) `suited` `other` |
| `stack` | what the hero had before the hand, in big blinds: `0-10` `10-20` `20-40` `40-80` `80-150` `150+`; a limit belongs to the class above it |
| `players`, `flop` | how many were dealt in, and how many saw the flop: `2` to `8` |
| `pot` | `walk` `limped` `raised` `3bet` `4bet` `5bet` |
| `before`* | `all-in` `squeeze` `isolation` `defence` before the flop, by anybody |
| `own`* | what the hero did: `open` `limp` `isolate` `call` `3bet` `4bet` `squeeze` `defend` `check` `fold` |
| `way` | `heads-up` `multiway` after the flop |
| `suits`, `high`, `form`* | the flop: `three` `two` `one` suits; `A` `K` `Q` `JT` `low`; `pair` `connected` |
| `hand-flop` `hand-turn` `hand-river` | what the own cards add to the shared ones: `nothing` `low-pair` `top-pair` `overpair` `two-pair` `three` `straight` `flush` `full-house` `four` |
| `draw-flop`* `draw-turn`* | `flush` `straight` `gutshot` |
| `play`* | `check-raise` `overbet` `bluff-caught`, and of the hero `own-check-raise` `own-overbet` `own-cbet` `own-caught` `own-bluff` |
| `street`, `end`, `result` | the last street; `showdown` `fold`; `won` `lost` `even` |
| `size` | the pot in big blinds: `0-10` `10-25` `25-50` `50-100` `100+` |
| `review` | `none` `clean` `small` `mistake` `big`: the largest mistake of the hero |

In the filter `mark=` any of the chosen marks of one group is enough when a hand can have only one of them (`position:BTN,position:CO`); all of the others must be there.

## 4. Hands as text

`POST /api/library/import { text }` takes a text of up to 4 MB with any number of hands, and gives back `{ added, same, skipped: [{ line, reason }], ids, notes?, over? }`; `ids` are those of the added hands, `over: true` says that the rest was not read and that more of the same file is of no use (the library is full, the file is from a newer version, or it is one of the history). At most 5,000 reasons are given.
**What cannot be used costs only the hand it is in**, also a fault of the program that nobody has expected: this hand gets the reason "This hand cannot be read. The details are in the log.", the log gets the line and the error, and the hands behind it are read.
`notes` are there only when the user must know something about hands that were read: `[{ about, text, hands, line }]`, one entry for each kind, with the number of hands it is about and the line of the first one. The kinds in `about`: `raises` that can be meant in more than one way (this sentence is also in `notes` of `GET /api/library/hand`), a time `zone` that is not known, `order` for a date that can be two days, `late` for a blind that was paid out of turn (with the names of the positions and the sums also in `notes` of `GET /api/library/hand`).
The form is recognised by its lines, never by who has written it. What the app writes itself:

```
Hand #169552700: Hold'em No Limit (50/100) - 2026/12/24 20:15:30 UTC
Table 'Study library' 8-max Seat #3 is the button
Seat 1: Player 1 (10000 in chips)
Seat 2: Player 2 (10000 in chips)
Seat 3: Player 3 (10000 in chips)
Player 1: posts small blind 50
Player 2: posts big blind 100
*** HOLE CARDS ***
Dealt to Player 3 [Ah Kd]
Player 3: raises 150 to 250
Player 1: folds
Player 2: calls 150
*** FLOP *** [7c 8h Ks]
Player 2: checks
Player 3: bets 300
Player 2: folds
Uncalled bet (300) returned to Player 3
Player 3 collected 550 from pot
*** SUMMARY ***
Total pot 550 | Rake 0
Board [7c 8h Ks]
…
```

Reading that gives the same hand with the same id. The number behind `Hand #` is `ref`, or the id as a decimal number. Without a name a player is `Player 1` to `Player 8`; the names of a text are written only with `names=1`. Cards of others stand where they folded (`folds [Qc Qs]`) or showed them.
An unfinished hand ends with `*** NOT FINISHED ***`; before that, whoever had no turn yet has a line `… has not acted yet`.
What no usual text says stands behind the last line, only when it is known: `Game: prizes 50%, 30%, 20%` and `Game: other tables 12 x 25 BB, 3 x 8.5 BB` of a tournament, `Game: rake 5%, at most 3 BB` (or `, no limit`) of a cash game. The reader takes such lines only there, and only when the numbers are possible.

What the reader understands besides:

- **First line**: `Hand #`, `Game ID:`, `Hand History for …`, `NLHE`, `(50/100)`, `$0.50/$1.00`, `(ante/small/big)`, `(50/100 ante 10)`. Both blinds can be equal, `(50/50)`, when no other numbers there look like blinds and nobody has paid another one. A text that names another game, or a limit, is refused; one that says nothing about a limit is taken for no-limit.
- **Money**: currency signs before or behind, `1,234.50`, `1.234,50`, `1 234`, `1'234`. All sums of a hand are multiplied by one factor (a power of ten) until they are whole and a big blind has at least 20 chips.
- **Raises**: `raises 200 to 300`, `raises to 300`, and a single number, which some programs use for what is added, for the new bet, or for what is on top. The reading that can have happened counts; when several can, that of the other hands in the same text. When these do not show it either, or do not agree, the likeliest one is taken, and the hand is marked with `unsure`.
- **Time**: six usual forms, with the letters of the usual zones (`ZONES`), with `UTC+2`, or as in `2024-01-15T20:15:30+02:00`. When the zone is not known and the same moment stands in brackets behind it in a known one, that one counts; else it is the clock of this PC, and that is told. `03/04/2023` is read like the other dates of the text; when they do not show which number is the day, it is the first one, and that is told.
- **Who the hand is about**: `[ME]`, or the only player whose cards are open, or somebody called `Hero`.
- **Blinds out of turn**, only in cash games: `posts big blind` by somebody who is not in the blinds, `posts small & big blinds`, `dead`, `missed`, `out of position`, or only `posts $1`. What was paid says what it is: the big blind counts, the small one is dead, the sum of both is both. The two real blinds are those of the first players after the button, in whatever order the lines stand.
- Marks at the start of a file, line ends of Windows, letters of two bytes, signs of the suits, chat, players who come and go, a summary that tells the cards, several hands in one text, tables with 9 and 10 seats when no more than 8 play.

Refused, with the line and the reason: 9 or more players, shared cards dealt twice, a hand in which nobody pays the small blind (in cash games that happens when this player has just left), a second straddle or one of another player than the first after the big blind, a blind out of turn in a tournament or of another size, the same card twice, somebody who acts out of turn or folds although checking is free, sums that do not add up or cannot be read, and everything else the rules do not allow. To see why a text is refused, begin with the line that is named.

`text.js` has three steps: `split()` finds the hands, `gather()` sorts the lines of one hand without judging, `readLines()` plays them. A new wording usually needs a word in `ACTION` and in `act()`, and a seventh form in `tests/library/forms.js`.

**Reading must never take long**, because the tables wait meanwhile: a text can be made for that on purpose. `pieces()` gives `null` where its caller can rest, no expression may begin its search again at every letter (`\[[^\]]*\]` does, `\[[^\][]*\]` does not), a hand has limits (`MOST`: 200,000 letters, 1,000 actions), and `tests/library/crafted.test.js` measures the processor time of each piece with the worst texts of 4 MB. Put a new kind of line there too.

## 5. The app's own file, and the table

`GET /api/library/export` with `ids=` or the filters of the list, `form=json`, `text` or `csv`. It writes all hands that fit, not one page of them. The answer is a `download` whose `data` is a generator of texts of about 1 MB: `http.js` sends each of them when the one before has gone out, so a full library, a file of some 350 MB, never stands in memory as a whole. A fault after the first piece cuts the connection, so half a file is never taken for a whole one.

What stands beside a hand in a file is not taken over as it is there. A review and the kept decisions are built anew from the fields that the app writes itself, each with its kind and its limits (`beside.js`): fields that nobody knows are left behind, and when one does not fit, the whole review goes, or all of the kept decisions. So a new field of a review needs its place there; the tests of the study part fail without it. Signs that nobody can see (control characters, marks for the direction of writing) are taken out of titles, notes, tags and names, also when the user changes them. In the table they hide no formula: a cell gets its apostrophe also when blanks or such signs stand before it.

- **JSON** has everything, also names, notes and reviews (`names=0` leaves the names out). One hand in each line, so that a damaged line costs one hand:

  ```
  {"format":"eightmax-workbench-hands","version":1,"hands":[
  {"id":"0a1b2c3d", … },
  {"id":"4e5f6a7b", … }
  ]}
  ```

  Read again are whole files, parts of them cut at any line end, single hands, and lists of hands. Everything is checked; what only stands beside the hand (a review, tags, times) is left out when it is wrong. A hand of the simulator takes 6 to 16 kB, because what the solver had said is in it, so 20,000 of them make a file of 160 to 320 MB, far more than the 4 MB of one import. So the page reads every file piece by piece (`partsOf()` in `app/ui/library.js`): 1 MB at a time, cut where a hand begins, and each part of up to 2 MB is sent and forgotten before the next one is made. One hand can have 4 MB; a file with a larger piece without the beginning of a hand is read up to there, and the line is told. After five parts without any hand the page stops and says so. It refuses only files above 2 GB. The letters can be UTF-8, UTF-16, or those of older Windows versions; `lettersOf()` looks at the whole file once before.
- **Other files of the app** that are read, each hand as it would be if it had been kept in the library at once:
  - what the page History saves (`eightmax-workbench-session`). Settings and decisions stand beside the hands there, so kind, prizes, rake, player and time are known, and a hand has the same id as with the button "Keep in the library". Such a file is one line, so it can have 4 MB, some 400 hands; keep single hands of a longer one with the button. The download of a bot platform is refused: it does not say what is needed to play its hands again.
  - the recorded hands of 6.4 to 6.6, one in each line of a `.jsonl` file (`eightmax-workbench-recorded-hand`, version 1; `recorded()`). Their winnings contain the chips that nobody had called; these are taken off. Prizes and players at other tables come from `tournamentContext`, the hero is the player whose decision the hand was made for.
  - Other old files are not read, also when they show hands in another way. The replays of 0.1, the sessions of 0.2, and the decision points, analyses and reports of 6.4 and 6.5 are refused with their name; the lists of actions of 6.8 to 6.10 and the hands that 0.4 to 0.24 had saved only get "This is not a hand of the study library.".
- **CSV** has the columns of the list for a spreadsheet, without names. On a PC that writes `0,5` it uses semicolons and decimal commas. A cell that begins like a formula gets an apostrophe.

## 6. Ranges

Pieces with commas or spaces between them: `QQ+`, `AKs`, `AJo+`, `KQ` (both kinds), `99-66`, `A5s-A2s`, `76s-54s`, `AhKd`, `30%`, `100%` (every hand; `random`, `any` and `all` are read too, and the app writes `100%`); a weight behind a colon, `AKs:0.5` or `AKs:50%`. A later piece counts more than an earlier one.
`76s+` means 76s, 87s, 98s and so on, because the lower card cannot go up alone. `30%` takes the kinds of hands that win most often against any other hand (`ORDER`, exact, from `solver/equity541.cpp`). It says nothing about how to play them.

`readRange(text)` gives `{ weights, classes, text, hands, percent }`: 1,326 weights with three digits (number of two cards x > y: `x*(x-1)/2 + y`), their means for the 169 kinds (`high*13 + low` for pairs and one suit, `low*13 + high` for two suits), and the tidy text, which `readRange` turns into the same weights again. What is wrong is told with the piece and its number (`bad-range`).

## 7. Errors

A refusal has a code for the page and one sentence for the user.

| Code | |
|---|---|
| `library-full` `library-not-saved` `library-newer` `library-closed` `library-read` `library-ending` | see 1; `library-closed`: the file could not be opened, `library-read`: an entry could not be read, `library-ending`: the program ends |
| `no-hand` `no-hands` `no-seat` `no-chips` | 404, 404, 400, 409: a hand of a version before 6.13 has no chips of the players and cannot be kept |
| `too-large` `no-text` `too-long` `too-many-tags` `bad-request` | a text over 4 MB (413), an empty one, and wrong fields |
| `known` `bad-rake` `bad-situation` | prizes or a rake that are to be filled in: the app knows them for this hand (409), a rake in a tournament or a limit without a rake, numbers that are not possible |
| `missed-blind` | a decision of a hand in which somebody has paid a blind out of turn cannot be calculated |
| `impossible` | inside only: `complete()` says what cannot have happened, with `step` |
| `bad-range` `no-name` `ready-name` `ready` | ranges; the examples of the app cannot be replaced or deleted (409) |
| `stopping` `too-many` `job-failed` | long calculations: the program ends, 20 wait already, a fault |

## 8. Tests

    node --test tests/library/*.test.js

`EMW_TEST_DIR` can name the folder for their files. They use the real rules of the app: thousands of hands that the table itself has played, compared with a second way to find every simple mark, and written in six wordings that were made without the code of the app.
