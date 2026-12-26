# EightMax Workbench 0.37.0, Milestone 6.14: build specification

This file is the contract between the parts. Where code and this file disagree, one of them is a bug: say so.

## 0. Purpose and limits

One Windows app that a person with no programming experience starts with one double-click. It plays the built-in
poker simulator (practice hands, tournaments, cash games) at 1 to 10 tables. The seats are decided by the EightMax 5.41
live solver, by its older versions 5.40 and 5.39, or by practice opponents with a fixed style; the user can take one seat of
one table. It shows what the solver decided and why, watches the PC while it does so, has a study library for hands,
situations and training, opens the full solver for study, and can connect to a poker platform only through that platform's
own official bot interface, with a key the platform issued for a bot.

**Not part of this app, in any form, including as a hidden option, a stub or a "future hook":** finding, capturing or
reading another program's window or the screen; sending mouse or keyboard input to anything; reading another
program's memory or network traffic; a general "send me a table and I return an action" endpoint for other programs;
real-money play. The app cannot tell whether a foreign window is play money, so it does not touch foreign windows.

Statements the app and its documents never make: "GTO", "percent of GTO", "optimal", "unbeatable". The live solver 5.41
follows a strategy it has learned by playing against itself, works out from the actions of the opponents what they can
hold, adjusts to how they have played so far, and estimates the value of each choice by playing the hand to its end some
thousand times. Only the river between two players is solved, and also that only for the hands it thinks both can hold. Say "estimate".

New in 6.14: solver 5.41 (4.1), what is known about the players (4.10), practice opponents and other versions seat by seat, a stage of
a larger tournament for practice hands (4.3), two lanes for the solver (4.5), the study library (4.11). Everything 6.13 could do stays,
and its settings, saved games and histories can still be used.

Everything visible to the user is plain English for a beginner: short sentences, no jargon, no error codes without a
sentence that says what to do.

## 1. Folders

Source (this folder, `workbench/`), with one owner per part:

| Path | Content | Owner |
|---|---|---|
| `app/engine/` | eight table-rule modules, byte for byte from the 6.6 release (`HASHES.txt`). Never edited | lead |
| `app/service/decision.js versions.js solver.js table.js session.js config.js errors.js worth.js` | the core | core |
| `app/service/main.js http.js settings.js monitor.js checks.js endurance.js study.js graphics.js history.js stats.js saves.js replay.js` | the shell around the core | shell |
| `app/service/platforms/` | bot-platform connectors | platform |
| `app/service/library/` | the study library (docs/design-6.14.md 3) | library |
| `app/ui/` | dashboard (`index.html app.css app.js` and further files), except `icon.svg` | ui |
| `solver/` | the live solver: what 5.40 and 5.41 add to the source of 5.39, how their strategies were learned | lead |
| `launcher/`, `app/ui/icon.svg` | the Windows launcher, icon | launcher |
| `tools/`, `installer/` | build, packing, installer, packages | packaging |
| `tests/<part>/` | tests of that part | that owner |
| `docs/` | manual, reports | lead |

Installed program (also the content of the portable ZIP, inside one folder named `EightMax Workbench`):

```
EightMax Workbench\
  EightMax Workbench.exe      the only thing to start
  READ ME FIRST.txt
  User Manual.pdf
  repair.dat                  copy of every file under app\ plus the manual
  app\
    build.json
    runtime\node.exe  LICENSE  PROVENANCE.json
    solver\mwcli.exe  live541.dat  live540.dat  EightMax.exe  README.txt
    engine\*.js  service\*.js  service\library\*.js  service\platforms\*.js  ui\*
```

No `.cmd`, `.bat`, `.ps1` or `.vbs` file is shipped.

In Setup and in the portable ZIP `live541.dat` and `live540.dat` are only in `repair.dat`: a second copy would nearly double both.
The launcher finds them missing at the first start and puts them into the folder, as it does with every missing file. It calls this
"unpacking", not "restored" (`unpackedLater` in `launcher/src/files.cpp`, `LATER` in `tools/pack.js`).

Data folder: `%LOCALAPPDATA%\EightMax Workbench\` with `settings.json`, `logs\`, `history\`, `saves\`, `library\`, `reports\`, `browser\`.
Program folder when installed: `%LOCALAPPDATA%\Programs\EightMax Workbench\`. The app never writes into the program
folder except to repair a file.

`app/build.json` (written by the build):

```json
{"name":"EightMax Workbench","version":"0.37.0","milestone":"6.14","build":"<16 hex>",
 "solver":{"version":"5.41","build":"<16 hex>","file":"solver/mwcli.exe","sha256":"...",
  "data":[{"version":"5.41","file":"solver/live541.dat","sha256":"..."},{"version":"5.40","file":"solver/live540.dat","sha256":"..."}]},
 "study":{"version":"5.39","file":"solver/EightMax.exe","sha256":"..."},
 "runtime":{"name":"Node.js","version":"22.23.5","file":"runtime/node.exe","sha256":"247e9693d316da9857e44990e5e11709f596f18112251b8026ec6eed80bdf38a"}}
```

`build` = first 16 hex digits of the SHA-256 over the lines `<sha256> <path>\n`, sorted by path, of every file under
`app/` except `build.json`. A development tree for Linux has the same shape with `solver/mwcli` and its own hash. `solver.data` are the
files with what the versions have learned, the newest first. `live541.dat` has more than 300 MB: it is never read into memory whole, neither
here nor when it is checked.

## 2. Launcher: `EightMax Workbench.exe`

C++ (Win32, x64, GUI subsystem, static, MinGW posix), no console window ever, no administrator rights.

Start sequence, shown as a short checklist in its own small window:

1. Its folder comes from `GetModuleFileNameW`, never from the current directory. Works for paths with spaces,
   brackets, `&`, `%`, `!`, `^`, apostrophes, non-English letters and more than 260 characters.
2. If neither `app\` nor `repair.dat` is beside it (typical: opened from inside the ZIP), look for an installed copy
   (`HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\EightMaxWorkbench`, value `InstallLocation`, then the
   default program folder). Found: start that one and exit. Not found: one clear message that says how to extract
   the ZIP. If only `app\` is missing but `repair.dat` is there, repair.
3. Single instance (named mutex, per user). A second start brings the first to the front, reopens the dashboard if it
   is closed, and exits with code 0.
4. Verify every file of the manifest (section 7) by size and SHA-256. Missing or changed files are restored at once
   from `repair.dat` (at the first start these are the learned strategies, section 1), then checked again about 1.5 s later: if a restored program file has vanished or cannot be opened
   again, say that Windows Security probably removed it and how to allow it (Windows Security > Virus & threat
   protection > Protection history), with a button that opens Windows Security (`windowsdefender://threat/`). The
   launcher never changes security settings itself. Remove the `Zone.Identifier` stream from the program's own files.
5. Start the service (section 3) in a job object that ends every child process with the launcher. The browser is not in
   that job. The environment passed on has every `NODE_*` variable removed. Working directory: the data folder.
6. Open the dashboard: Microsoft Edge in app mode (`--app=URL`, own `--user-data-dir` under the data folder,
   `--no-first-run --no-default-browser-check`), found through `App Paths` in HKCU and HKLM and the usual folders; then
   Chrome the same way; then the default browser. Then minimise the launcher window.

While running:

- Window: status checklist, one line of current state, buttons `Open dashboard`, `Emergency stop`, `Check & repair`,
  `Exit`. Readable at 100 to 300 % scaling (per-monitor v2), keyboard usable, dark, same colours as the dashboard.
- `Ctrl+Alt+F12` anywhere in Windows is the emergency stop (`RegisterHotKey`). If another program owns that key, say so
  here and tell the service, so that the dashboard does not promise it. Try to get it again when the window is activated
  and at the start of every session.
- Keep the PC awake while tables are playing or graphics card and processor are compared (`playing` in the status of the service, `SetThreadExecutionState`), and only then.
- If the service ends unexpectedly: restart it with the same port and token, at most 3 times in 10 minutes, tell the
  user, then stop trying and offer `Try again`, `Check & repair` and `Open log folder`.
- Dashboard closed (no dashboard connected for 5 s after one had been connected): if no session is running or paused,
  exit completely; this also ends a test of this PC or a comparison of graphics card and processor and leaves a bot platform, and the dashboard says so beforehand.
  Otherwise show the window: play was paused, `Open dashboard` or `Exit`.
- `Exit` or closing the window: send `quit`, wait up to 4 s, end the job, close the dashboard window it opened, exit 0.
- Logs: `logs\launcher.log`, `logs\service.log` (the service's stderr), each rotated once at 2 MB.

Command line (support and tests; no other options):

| Option | Effect |
|---|---|
| `--check` | verify files only, no window, exit 0 when all are good, 1 when not, 2 when it could not check |
| `--repair` | verify and restore, no window, same exit codes |
| `--quit` | ask the running instance to exit, wait up to 15 s, exit 0 when none is running any more |
| `--out <file>` | with the three above: also write the result as UTF-8 JSON to that file |
| `--no-browser` | normal start without opening a browser |
| `--url-file <file>` | write the dashboard address to that file once ready |
| `--data <folder>` | use another data folder (also separates the single instance) |

## 3. Launcher and service: messages

The launcher starts `app\runtime\node.exe app\service\main.js --launcher` with pipes and talks in JSON lines (UTF-8,
one object per line, at most 64 KiB). Standard error goes to the log. **When the service's stdin closes, it stops all
play, ends its child processes and exits within 2 s.**

Launcher to service:

```
{"op":"hello","v":1,"token":"<64 hex>","port":0,"data":"<data folder>","files":<files result>,"restarted":0}
{"op":"files","result":<files result>}            answer to check-files / repair-files, also progress
{"op":"emergency","source":"hotkey"|"launcher"}
{"op":"hotkey","works":true|false}               does Ctrl+Alt+F12 belong to us? after "ready", and whenever it changes
{"op":"quit"}
```

`port` 0 = choose a free one; after a restart the launcher passes the earlier port (if taken: fail with a clear `fatal`).

Service to launcher:

```
{"ev":"ready","v":1,"port":50123,"build":"<16 hex>"}
{"ev":"status","state":"<session state>","text":"10 tables playing","dashboards":1,"playing":true}   on change, at most 4 per second
{"ev":"request","what":"check-files"|"repair-files"|"open-logs"|"open-reports"|"open-manual"|"open-windows-security"|"exit"}
{"ev":"fatal","text":"plain sentence"}
```

`<files result>`:

```json
{"state":"idle"|"checking"|"repairing"|"done","ok":true,"count":41,"at":1766440000000,"restored":["app/solver/mwcli.exe"],
 "problems":[{"path":"app/solver/mwcli.exe","problem":"missing"|"changed"|"unreadable"|"removed-again"|"repair-failed","text":"plain sentence"}],
 "antivirus":false,"text":"All 41 program files are complete."}
```

## 4. Service core (JavaScript, CommonJS, Node 22, no packages)

Money is whole chips. At the first blind level 100 chips = 1 big blind (BB). Cards are 0..51 = rank×4 + suit, ranks
2..A = 0..12, suits c d h s = 0..3.

### 4.1 What the solver is asked

`decision.capture(table)` reads only what the acting player may know: own two cards, the board, stacks, bets, folded
flags, blinds, legal actions, and the public actions of this hand. Nothing else ever reaches the solver, except the numbers of 4.10.

Three versions are in the same program `mwcli`. Everything that asks one names it: `'5.41'`, `'5.40'` or `'5.39'`. What differs between them (argument, file with
what was learned, how the question is written, how the answer is checked) is in `versions.js`. The two files stand beside the program file, whatever the
working folder is. The same question always gets the same answer, on Linux and Windows.

**5.41** (`mwcli --live541`, `live541.dat`). Sections `name count number number …`, separated by spaces (all of them in docs/design-6.14.md 1.1). At the tables:

```
hand <24+n+2m>  id roll seed  sb bb ante kind straddle  rake cap  dealer seat  chips×8  card card  n board×n  m (action to)×m
prizes <k>  what the places still to be won pay, the first one first                only when prizes count
field <2g>  (chips players)×g: the players at the other tables of the tournament    only at a stage (4.3)
adapt 3  1 z×100 least                                                              4.10; adapt and seen only when something is known
seen 142  seat numbers×141                                                          once for each other player who is in the hand and known
also 1  amount    effort 1  3    style 1  0..8
```

- `roll` 0..999 picks among the shares of the answer, `seed` (0..2^53) starts the random deals. Both come from the seed of the
  session, the table, the round (tournaments and new starts before), the hand and the number of actions before it in the hand, and
  from nothing else: the same table always plays the same, also after a saved game was continued.
- `kind` 0: everybody pays the ante, 1: only the big blind pays it. `straddle` in chips, 0 = none.
- `rake` in per mille of the pot, `cap` in chips (0 = no cap).
- `chips`: what each seat had **before** the hand, before ante and blinds; 0 = no player.
- `also`: a choice that is valued too but never chosen, for the review of the user's own play: 1 = to call, else a raise
  (whole bet). A raise to more than anybody can match is the same bet as one to all that can be matched. The solver would value the two differently, so the
  question names the lower one, and in the decision the choice has the amount the user has bet.
  A raise that is only rounded in another way than one of the solver's own sizes is that size: they differ by no more than a thirtieth of the bet, or 0.075 big blinds. The buttons of the page round to a tenth of a big blind and the solver to a twentieth,
  so the page can write another number for each: of a pot of 5.5 BB, "¾ pot" sends 4.1 and the solver bets 4.15, written 4.2.
  Then one line stands for both, with the solver's value and share under the amount that was asked about (`decision.asMade`). Going all-in is never such a size. The review of the own decisions, the review of hands and the training use this one rule.
- `effort` is 2 at the tables (then the section is missing). After an answer that came too late, or none at all, the next try is asked with one less, down to 0, and so are all tables for a while (4.2); after one that was too poor to be used (`unsupported`), the next try is asked with one more. It is 3 for help and review (4.6).
- `style`: a practice opponent acts (0 `learned`, 1 `calls`, 2 `tight`, 3 `wild`, 4 `random`, 5 `shoves`, 6 `folds`, 7 `raises`, 8 `big`). Nothing is calculated, so they are told nothing about the
  others and there is no `also` and no `effort`.
- the actions of the hand so far in order: 0 fold, 1 check or call, 2 raise to `to`. The solver replays the hand with the rules of
  `app/engine` and refuses (exit 2) when a step is impossible or another seat would have to act.
- More than 1,000,000,000 chips at one table are refused. A cash game with refills can get there; then all players start again with their buy-in (event `chips`).

The answer is one JSON object:

```json
{"build":"<16 hex>","mode":"5.41","id":7,"type":"raise","amount":250,"roll":412,"method":"played","samples":4096,"se":3.1,"gap":0,"ms":61.2,
 "learned":true,"unknown":0.004,"utility":"chips","choices":[{"type":"fold","amount":0,"value":0,"se":0,"noise":3.1,"share":0,"learned":120},
 {"type":"raise","amount":250,"value":31.4,"se":3.1,"noise":0,"share":1000,"learned":610}],"assumed":[-1,1000,212,-1,-1,-1,-1,-1],"adapted":[2]}
```

`value`: estimated result in chips compared with folding now, or the expected prize; `se` its standard error. `noise`: the standard error of its difference to the best
choice of the solver, 0 for that one. All choices are played with the same cards, so `noise` is far smaller than the `se` of the two suggest (4.6). For each choice
several ways of playing on are tried and the best one counts; both errors count every way that can still be the best one, not only the one that looks best with these cards. On a solved river, where
nothing is left to chance, both say how far a value and a difference still were from settled. `share`: how often this choice is taken,
per mille; the shares add up to exactly 1000. The chosen action is the first one whose shares, added up in the order of the
list, exceed `roll`. `learned` of a choice: its share in the learned strategy alone. `assumed`: per seat how many of all hands without a card known to us the opponent can effectively still hold,
per mille (1000 = nothing known yet, -1 = not in the hand or our own seat). `adapted`: the seats whose numbers (4.10) have changed something. A choice from `also` that the
solver would not consider itself carries `"also":true` and share 0; `"rare":true` beside it says that it is a raise the learned strategy practically never makes here, so how the others answer it is only estimated. `learned:false`: the strategy has never seen such a situation. `risk` only with prizes: how much more a lost
chip counts than a won one.

| `method` | what was done | `samples` | `gap` |
|---|---|---|---|
| `learned` | there was one choice only | 0 | 0 |
| `exact` | a call ends the betting between two players: exact for the assumed hands | 0 | 0 |
| `played` | the hand was played to its end this often | 1,024 to 16,384 (`effort` 3: four times as many) | 0 |
| `solved` | the river between two players was solved for the assumed hands | rounds | distance from the solution, part of the pot |
| `style` | a practice opponent | 0 | 0 |

`decision.check541(reply, …)` refuses the answer unless build, id, mode and roll match, every number is finite and no error below 0 (`noise` alone may be missing), there are 1 to 24 choices, each legal and only once, the shares
are whole numbers with the sum 1000, the action is the one that `roll` picks, the method fits the situation and the number of samples, `assumed` names exactly the opponents in the hand, `adapted` only
players of whom something is known, `risk` is there with prizes and only then, and the choice from `also` is marked and never taken. A decision is `close` when two own choices are each taken at least a quarter of the time.

**5.40** (`mwcli --live540`, `live540.dat`), unchanged since 6.13. One line of numbers, the same as in `hand` with `prizes×8` (from first place down; all 0 = chips count) and `also` before the actions:

```
id roll seed  sb bb ante kind straddle  rake cap  dealer seat  chips×8  card card  n board×n  prizes×8  also  m (action to)×m
```

The answer is that of 5.41 without `method`, `gap`, `unknown`, `adapted`, `risk` and without `se`, `noise` and `learned` of the choices, with `mode` `5.40` and `extended`: four times as many deals, because the best two
estimates were close (`close`) or because the strategy takes the best one less than half of the time. `check` accepts 4,096 or 16,384 samples, and 0 when there is a single choice.

**5.39** (`mwcli --live539`), unchanged since 6.12: `wire539`, `check539`: the chosen action is the best of the list,
16,384 or 32,768 samples, exact river 1 to 990. It is there for comparison, and for a bot platform whose hand
history is not complete, because it needs only the chips on the table. It knows one round of betting only and goes all-in far too often. It refuses
more than 8,000,000 chips at one table; a long cash game can get there, and from then on 5.40 decides in its place.

### 4.2 Tickets

A ticket is created when a player's turn starts and allows at most one action: it is bound to one session, one table
object, hand number, revision, seat and the exact solver line, and expires 1,500 ms after it was made. `commit`
refuses with a code and changes nothing when the ticket was used, replaced or expired, the session is not playing, the
table moved on, or the reply fails `check`. The user's own actions (4.6) go through the same ticket and the same confirmation,
without a time limit. After an accepted action it confirms: the table's own record shows this
seat, this action, this amount once; chips in the pot grew by exactly what was paid; the independent rule check
(`sim-audit.js`) agrees. A failed confirmation holds the table.

Refusal codes: `used stale expired wrong-table wrong-seat not-playing bad-reply wrong-solver unsupported illegal`. When the solver refuses a question, the reason
from its error output stands in the log and in the text of the event.

A late or failed solver answer is retried with a new ticket at most twice, then only that table is held, with a
reason and a `Try again` button. Other tables go on. If the solver program is missing or blocked, the whole
session pauses, and each time this happens, also right after the start, the launcher is asked once to check the files
(`check-files`), so that the page can say what happened to them. Files can be repaired as often as it takes. Once the solver is ready again the session stays paused and the reason changes to `ready-again`: press Resume.

**A computer that is too slow** (`app/service/pace.js`). After an answer that came too late, 5.41 calculates one step less (at most two), and the next decisions begin with that too: otherwise each of them would wait
for the same late answer again, and `Try again` would begin with the calculation that was too slow three times. There is one pace for all tables and for one game after the other, because the computer is the same. Only a river
between two players, which 5.41 solves exactly and which takes several times as long as anything else, has a pace of its own: one heavy river makes the other decisions no less certain. Answers that were asked for
before the first of them was too late count once. After 1,000 decisions in time, of all tables together, it calculates one step more again. If that was too much, it waits twice as long before it tries the next time
(2,000, 4,000, at most 8,000 decisions), and half as long again when it went well. The pace begins anew with every start of the program. "Test this PC" has its own.
The other way round, when an answer that was calculated with less is not good enough to be used (`unsupported`), the next try of this decision calculates one step more, so that no table waits for ever.
A decision that was calculated with less has `less` (1 or 2 steps), and `lighter` counts them. A game that begins with less than usual says so in the first line of its history. Nothing changes for help and review,
for practice opponents and for the older solvers. Such a session plays differently from one on a faster computer, also with the same `seed`.

**The time of a decision** (`ms`) is how long its table had to wait for it: from the first question to the solver until the action was checked and carried out, through all tries (answers that came
too late or were refused, solver processes that ended), waiting for a free place at the solver included. So it can be longer than 1,500 ms, although no answer older than that is ever played.
The clock stands still while play stands still for another reason. What the table had waited before still counts, and when play goes on the clock goes on:

- from Pause until Resume, whoever pressed it: the user, the closed dashboard, the solver program that is missing or blocked, a failed or too slow step of the opening check, the last table that is put on hold;
- while the table is on hold, after `Hold` or after three answers in a row that could not be used, until it plays again;
- while the PC sleeps. An answer that is overdue by more than 10 seconds shows it. This try counts with its 1,500 ms, the rest is left out, and the event `asleep` says how much that was.

Stop, emergency stop and a hand that is dealt anew end a decision without an action; then it has no time and is in no statistics. The turns of the user have no time, and what a finished hand says about the players (4.10) is no decision.

`tries` is 1 plus the number of answers that could not be used. A question that a pause or a hold took back is no try. `lastMs` is the time of the last question alone, the one that brought the action, and
never above 1,500: that is what the ticket looks at. `solverMs` and `waitMs` belong to this last question too.

Two numbers with different meanings: `over` counts the decisions with `ms` above 1,500, `late` the answers that came too late and were thrown away. One decision can have many late answers.
Before 6.14 was finished `ms` was the time of the last question only. Such a record has no `tries`. How long its table really waited is not known, and every evaluation says so instead of counting it as fast.

### 4.3 Session states

`idle → checking → running ⇄ paused → stopped`, and `emergency` from anywhere, which stays until `reset`.

- Start with n tables opens them in steps 1, 2, 4, 6, 8, 10 (cut to n, n itself is the last step). Table 1 must finish
  one hand with every action confirmed before table 2 opens; each later step needs two confirmed actions or one finished
  hand on every newly opened table and no held table. State `checking` until the last step passed. A failed or
  60-second-old step pauses the session and says which table failed.
- After `pause`, `stop` or `emergency` returns, no action is executed any more, and solver processes are ended.
- No dashboard connected for 5 s while playing: pause, reason `dashboard-closed`. The service does it after 4.5 to 5 s, so that
  play has really stopped when the launcher says so.
- Every table has its own cards, random numbers, stacks, history and errors. Table k of a session with a given seed
  plays exactly the same hands whether it runs alone or among ten.

Config (`config.js`: `defaults`, `validateConfig`; a field that is missing gets its default, so settings of 6.12 and 6.13 stay valid):

| Field | Values | Default | Meaning |
|---|---|---|---|
| `tables` | 1..10 | 4 | with `you` always 1 |
| `mode` | `practice` `tournament` `cash` | `practice` | practice: every hand starts with fresh stacks. Tournament: chips carry over until one player has them all, then a new one starts. Cash: chips carry over, who is broke buys in again |
| `seats` | 2..8 | 8 | players at each table |
| `stackBB` | practice 2.1..10,000, tournament 10..1,000, cash 5..1,000 | 25 | starting stack, buy-in |
| `stacks` | `null` or one number (BB, same limits) per player | `null` | own stack for each seat; `null`: all have `stackBB` |
| `speed` | `relaxed` `normal` `fast` `max` | `normal` | pause between actions 1500, 700, 150, 0 ms |
| `ante` | `each` `big` `none` | `each` | everybody 0.1 BB; the big blind pays 1 BB for all; none. Not `big` in cash games |
| `blinds` | `fixed` `rising` `turbo` `own` | `fixed` | tournaments only: standard or fast steps of the engine's presets, or `levels` |
| `levelHands` | 1..200 | 8 | hands per level for `rising` and `turbo` |
| `levels` | `null` or 1..30 × `{sb,bb,ante,hands}` | `null` | with `blinds:"own"`; chips; never falling. The players start with `stackBB` big blinds of the first level |
| `payouts` | `winner` `top2` `top3` `top4` `own` | `winner` | tournaments only: 100; 65/35; 50/30/20; 40/30/20/10; `prizes`. With more than one prize the solver values prize money |
| `prizes` | `null` or 1..8 percentages | `null` | with `payouts:"own"`: falling or equal, together 100, not more than players |
| `straddle` | boolean | `false` | cash only: the player after the big blind posts 2 BB (from four players on) |
| `rake`, `rakeCap` | 0..10 %, 0..100 BB (0 = no cap) | 0, 0 | cash only; nothing is taken before a flop |
| `refill` | `broke` `always` | `broke` | cash only: buy in again when broke, or start every hand with at least the buy-in |
| `you` | boolean | `false` | the user plays seat 1 (index 0) of table 1; `tables` is then 1 |
| `solver` | `5.41` `5.40` `5.39` | `5.41` | the version that decides; the older ones are for comparison |
| `adapt` | `off` `careful` `normal` `quick` `own` | `normal` | how soon 5.41 adjusts to the other players (4.10): not at all; 2.5 / 30; 1.5 / 12; 0.75 / 5; own numbers. No effect on the older versions and on practice opponents |
| `adaptZ`, `adaptLeast` | 0..5 in steps of 0.05; 1..1000 | 1.5, 12 | with `adapt:"own"`: how strong the evidence must be (1.5: at most 13.4 % false alarms, 2.5: at most 1.2 %; half of so many standard errors of a difference are not believed even then); so many decisions of a kind must have been seen |
| `players` | `null` or one entry for each seat: `solver` `5.41` `5.40` `5.39` `learned` `calls` `tight` `wild` `random` `shoves` `folds` `raises` `big` | `null` | who plays there; `solver` = the version in `solver`, and so for all with `null`. With `you` the entry of seat 1 has no effect |
| `stage` | `null` or `{prizes:[percent, 1 to 20], others:[{players: 1..10,000, stackBB: 0.1..10,000}, up to 10]}` | `null` | practice hands only: they are played as at this stage of a larger tournament. `prizes`: what the places still to be won pay, falling or equal, together at most 100; not more places than players still in the tournament; `others`: the players at the other tables, may be missing |
| `seed` | `null` or 1..2^32-1 | `null` | the same number deals the same cards |

Fields that do not belong to the mode are checked but have no effect, so that switching the mode forgets nothing. What only makes sense
together (own prizes and the number of players, own blinds and a plan for them) is checked only when the mode uses it. A stage is refused outside of practice hands, and
when a seat is played by 5.40 or 5.39, or the user plays with their help: only 5.41 knows more than eight prizes and other tables. Practice opponents may sit there.

### 4.6 The user plays a seat

With `you` the session starts in `running` at once (no check in steps, no 60-second limit). When it is the user's turn the table has
status `your-turn` and `turn` (section 6). Nothing happens until `POST /api/table/act`. There is no time limit, and the time the user
takes is in no statistics.

- **The page never receives what the user may not see.** While the hand goes on, `cards` of the other seats is `null`, `decision` is
  `null`, and no decision of this hand is in the history, the downloads or the files; they are added when the hand is over. At a showdown the
  hands that were shown have cards; after the hand the replay shows all of them.
- An action is carried out only when the table is playing, it is the user's turn, `hand` and `revision` are the present ones, and the
  action is legal. Otherwise it is refused with a sentence and nothing changes. A double click can therefore never act twice.
- `POST /api/table/hint` asks the solver for the user's seat (the same question as for any other seat, with `effort` 3 and with what is known about the other
  players). The answer appears in `turn.hint`: all choices, `learned`, and as `type` and `amount` the one the solver takes most often.
- Help and review come from the version of the game, but from 5.40 when that is 5.39 (it knows nothing of what happened in the hand).
- `decision` stays `null` in the table view for the whole session: the user's own play is shown in `review`, that of the others in the replay.
- Who is out of a tournament sees all cards from then on, and the others play on until one has all the chips. Then a new tournament starts.
  The page tells place and prize as soon as the hand is over in which that is decided (`tournament.places`, section 6), and still in the next tournament and after Stop (`tournament.last`).
- What the page says about a refused action or a wrong amount belongs to that turn. Only the reason why a press did not count (`stale`, no connection) stays 4 s when the next turn is there already; "not your turn" never does. When another window has paused the game in the same moment, the bar says "Paused" and nothing about the press, so nothing is left there when the game goes on.
- With `you` the session has one table; the remembered settings keep the number the user had chosen.
- After every action of the user the solver values it in the background (`also` = the amount of a raise). When the hand is over,
  `review` lists the user's decisions with the solver's choices, `learned`, and the estimated loss against the best one. With 5.41 also `noise`: how
  unsure that loss is, so that nobody calls a mistake what can be chance. `yours` marks what
  the user did, `also` a size that the solver itself does not consider. A review that fails, or is not there 3 s after the end of the hand,
  is left out.
- How unsure a difference is follows the same rule everywhere (`decision.noiseOf`): in the help, the review, the replay and beside a decision (`noise` of a choice there: against the best one of the list), and in the
  study library (`library/judge.js` uses the same function); a test compares what the two say about recorded answers. `exact`: 0. Otherwise `hypot` of what the solver tells for the two choices as `noise`; of their `se`
  only where it does not tell that. Up to twice this error a difference can be chance (`solved`: the solution is not exact enough to tell) and is not counted as a loss; up to three times, the page says that it is not certain.
- What the solver itself does at least 25 of 100 times, or more often than anything else, is not counted as a loss either, as long as it costs no more than a small mistake (0.5 BB or 4 % of the pot, whichever is more;
  with prizes a chip counts what it is worth to the player, `service/worth.js`). Above that the review says `dear`: its own calculation counts more. The library judges by the same limits.
- Two witnesses are heard before a play is called a mistake: the calculation, and the strategy that 5.41 has learned (`decision.itself`, `decision.held`). A play that this strategy makes itself in at least 10 of 100 cases costs no more than a
  small mistake, whatever the calculation says: `loss` stays as calculated, `counts` tells what of it counts (`capped` and `lossBB` in the library). A raise counts as the same whatever its size, as long as the strategy really makes such raises here:
  how much more one size wins than another hangs on how often the others pay it, and that is only assumed. The strategy is no witness where it never learned the situation, where the solver has adjusted to somebody, and where the hands or
  ways of playing of the others were given. `tests/library/textbook.js` is a fixed list of plays about which the usual books agree; it tells how many of them are called a mistake.

### 4.7 Cash games

`sim-cash.js` of 6.6, unchanged. Who is broke buys in again for the starting stack before the next hand (`refill:"always"`: everybody with
less is filled up). The table view carries `cash`: per seat what was bought in and the result so far, and the rake. The accounts
must balance after every hand (`reconcile`), else the table is held. When more than 1,000,000,000 chips are at a table, no version can calculate any more: before the next
hand all players start again with their buy-in and with new accounts, and the event `chips` says so.

### 4.8 Saved games and saved settings

- `saves.js` keeps the last 20 games of the modes tournament and cash (a game that is continued stays the same entry) in `saves\<start>_<8 hex>.json`: configuration, seed and the state of
  every table between two hands. Written after a finished hand (at most every 2 s), at pause, stop, emergency stop and exit; written to a
  second file first, then swapped in. `POST /api/save/continue` starts a new session from it: the same cards follow as if it had
  never stopped. A damaged file is refused with a sentence and nothing else happens. `last` in the state of a table (what the user got in the tournament before) is there only when there is
  something to tell; files without it are read as before.
- The files have `version` 2, with `habits` (4.10) in the state of a table. Files of 6.13 (version 1) are read and go on as the same game with the version of the solver
  they were begun with; from the next writing on they have version 2, which 6.13 refuses with a sentence.
- Saved settings: up to 30 names (1 to 40 characters, without spaces around them) with a configuration in `settings.json`. The same name,
  also in other letters (A = a), replaces the old entry.
- Nothing that stands in `settings.json` can stop the start: every field is judged alone, a version that is no number counts as none, and when something goes wrong all the same, the file is kept as
  `settings.damaged.json`, the app starts with its usual settings, and the user is told.
- `settings.json` has `"v":2`. When a file without it is read, `last.solver` becomes `5.41` once if it was `5.40` or missing, and `notice` says so until the next game is started, also after a
  restart (`news` in the file, which is there only as long as there is something to tell). A choice of 5.39 and settings with a name stay as they are.
- The file is read with the same repeated tries as it is written, because another program can hold it for a moment. If it is there but cannot be opened, the standard settings are used and the user
  is told. It is never replaced blindly then: before the first writing it is read again, what stands in it counts, and what the user has changed since the start comes on top. If it still cannot be
  opened, it is kept as `settings.not-opened-<date>.json`; if it cannot be moved either, nothing is written, the user is told, and the next change tries again.
- A file with a higher `v` was written by a newer version, and the user is told exactly that. What this version does not know gets its standard value or is left out, and before the first writing
  the file is kept as `settings.newer-<date>.json`. `notice` says where a kept file is.

### 4.9 Replay

Every `hand` record holds what a replay needs (4.4). `replay.js` turns a record and its decisions into frames: a list of table views in
the form of section 6, one after the deal, one after every action, one with the result. No rules are needed for that: after the
deal a player has `before - ante - blind` chips, a bet of `blind` and a total of `ante + blind`; every action adds its `paid`; a new
street sets the bets to 0 and shows its cards. A frame after an action carries the decision behind it (`decision.js`: `shown(record)`).
Records are read from memory for the present session and from the files for earlier ones. Records of 6.12 lack `before`, `ante` and
`blind`: such a hand is listed, and its replay is refused with a sentence, as is that of a hand on a bot platform.

### 4.10 What is known about the players

Each table keeps for each seat 141 whole numbers that `mwcli --read541` has made from the hands so far, or nothing. Only public things go in: actions, and cards that were
shown at the end. After every hand, before the next one is dealt, the table asks (lane `play`, at most 5 s):

```
hand …   the whole hand as in 4.1, id 0 0 as roll and seed, seat = dealer, cards -1 -1, the board as far as it was dealt
prizes, field   as in 4.1      adapt 3  1 z×100 least      seen 142  seat numbers×141   for each player of the hand who is known
shown <3k>  (seat card card)×k   everybody whose cards were seen at the end
```

The answer has the new numbers and in plain values what stands out: `{"build","mode":"read541","id","ms","seats":[{"seat","hands","decisions","loose","used","sure","needed","traits":{"plays":{"did","usual","z","counts"},"raises","allin","folds","calls","size"},"seen":[…141]}]}`,
one entry for each player who was dealt in. `decisions`: only those count for which the strategy has learned what is usual, so there can be fewer of them than hands. `checkRead` refuses it when it does not name exactly these players, a number is missing, the hands do not count one more than before,
or the 141 numbers cannot come from hands (`decision.possible`, the twin of a check in the solver, which refuses such numbers in a question). A saved game with impossible numbers is not loaded; the study library leaves them out of a hand that it reads from a file.

- Only when a seat is played by 5.41 (or 5.41 helps the user) and `adapt` is not `off`. All seats are learned, also that of the user and those of the practice opponents.
- Nothing changes during a hand. The question of a player holds the numbers of the others who are still in the hand and were known before it, never their own.
- The same seed gives the same game, alone or among ten tables, and also after a break: a hand that was finished but not yet read when play stopped is kept with the game (`unread`) and read before the next deal.
- When the reading fails, the hand does not count, the event `unread:<code>` says so, and play goes on. When the solver is gone, the session pauses as for a decision.
- A new tournament at the same table and a new start of a cash game keep the numbers; a new game begins with nothing.
- A game with `adapt:"off"` is the same as one in which nothing is known.
- Nothing is known about the players on a bot platform; nobody is learned there.

`did` and `usual`: how often in 100 decisions a player did it, and how often the learned strategy would have (`size`: their bets in percent of the usual size); `z`: so many standard errors lie between them; `counts`: the calculation uses it.
`loose` 0..1: 0.5 = nothing known, 1 = their cards hardly matter for what they do. `used`: something about this player counts.
`sure` and `needed`, in percent: 100 minus the chance that somebody who plays like the learned strategy would ever look so different (an upper limit, however often one looks), and from where on that is enough: 98.8 (careful), 86.6 (normal), 54.7 (quick). Both must hold before anything counts: `sure` >= `needed` and, for a kind of decisions, a clear difference after `least` decisions. The page says it for every player to whom somebody at another seat can adjust.
`GET /api/table/habits` adds to every trait, counted from the 141 numbers (`decision.behind`): `decisions`, from how many decisions its number comes (`size`: from how many raises), and `most`, how many of them are of the same kind at most. The kinds: nobody has raised, one raise, more raises before the flop;
no bet, a bet, a raise after it (`size`: before the flop, after it). The solver asks for `least` decisions of one kind (`size`: half as many raises, at least 3), so a trait that adds up several kinds can have more decisions than that and still not count.
`used` and `counts` are true there only when 5.41 at another seat uses it, as a player or as the help of the user. Nobody adjusts to themselves, so the only solver at a table is never told as used.
The page calls a difference clear from `z` 4 and `sure` 95 on, probably not chance from 2.5 and 80 on, else "can be chance", and "seen too seldom" when `most` is below what the solver asks for.

### 4.11 The study library in the service

`service/library/index.js` belongs to another part (docs/design-6.14.md 3). `main.js` creates it with `createLibrary({ dir, solver, history, session, log, UserError })`, `dir` = `library\` in the data folder, and uses:
`routes` (merged into its own; an address of `main.js` cannot be replaced; each is called with what was asked and a signal that the page has closed the connection, 5), `view()` (`state.library`), `on('change')`, `halt()` at every emergency stop, `close()` at the end, for which the service waits as for the saved games.
Without that folder the app works, `library` is `null` and its addresses do not exist. When it cannot be loaded, or its view fails, `library.problem` holds a sentence, the log the reason, and the tables still work.

### 4.12 The comparison of graphics card and processor

`graphics.js` runs the self test of the full solver (`EightMax.exe --gpu-test`, 5.39), the program behind "Solver study". It solves the same situations with the
processor alone and with the help of the card, looks at a turn whether both come to the same result, and measures the time of a large flop. The live solver and the
tables never use a card, so the result changes nothing for them. The part "Multiway" of Solver study has another way to an NVIDIA card (CUDA). This test does not look at that one.

- The file is compared with the SHA-256 in `build.json` before every start. No window, no shell, no input; as many threads as Solver study gets; variables that are meant for trying
  out the solver are left out. At most 64 KB of its output are read. It says nothing before its end, so the page only tells how long it has been running. After 20 minutes it is
  ended. When the PC was asleep meanwhile, the times would be wrong, and there is no result.
- It starts only while nothing else plays or calculates: no tables, no bot platform, no test of this PC, no Solver study (`study-running`), no calculation of the study library (`library-busy`), no
  emergency stop. The reason stands in `graphics.waits` before anybody presses the button. While it runs, everything that would begin something else is refused with `comparing`, also calculations of
  the library, which are allowed beside everything else: the measured times would be wrong. The emergency stop, the end of the program and a closed dashboard (as in 4.3) end it.
- All lines of the output must fit together, or there is no result. `kind` says what came out. Only `measured` has numbers, and only when both came to the same result:

| `kind` | Meaning |
|---|---|
| `measured` | `times` = time of the processor alone / time with the card, for one round of the large calculation. Below 1 the card is slower |
| `differs` | the card came to another result than the processor: a warning in the list of checks |
| `unused` | small calculations agreed, but the large one did not run on the card, so there is no time |
| `broke` | the card gave up in the middle, and the processor went on alone (it would have been compared with itself) |
| `none` `driver` `unfit` | no card; no driver for calculations; a card on which the solver cannot calculate |
| `memory` `crashed` `slow` `unclear` | not enough memory; ended unexpectedly; not finished after 20 minutes; an answer that cannot be understood |

- The solver takes the card that reports the most memory. When this is not the NVIDIA card of the PC, `instead` has the name of the one that was not used, and the sentence says so.
- The last comparison that came to an end by itself is kept in `reports\graphics-comparison.json`: only the facts, the sentences are made anew. It counts for this program file only. A comparison that was
  stopped or could not start does not replace it. It is told in the state, in the line "Graphics card" of the checks and in the report of "Test this PC" (`graphicsComparison`, `null` = not compared yet).

### 4.4 History files

`history\<date>_<time>_<8 hex>.jsonl`, one JSON object per line: `kind` = `session` (first line: settings, seed, `part`),
`decision`, `hand`, `event`, `note`, `end` (last line: totals, times, checks). At 100 MB the session goes on in
`…-2.jsonl`, `…-3.jsonl` and so on, each beginning with a `session` line. All files together stay below 300 MB; the oldest
are removed first, and only files with such names. Those with hands of the user (`you`) or of a bot platform are removed only when nothing
else is left: nobody can play them again. The event `room` says that files were removed.

```jsonc
{"kind":"session","id","source":"simulator"|"platform","startedAt","seed","config":{…},"build","part":1,"from":"id of the saved game"|undefined,"less":[0,1]|undefined}      // config as in 4.3; what an older version did not know is missing. less: 5.41 began this game with so many steps less than usual, because answers were too late before (4.2): [in general, on rivers between two players]
{"kind":"hand","source","session","table","hand","startedAt","endedAt","mode":"practice|tournament|cash","sb","bb","ante","anteType":"each|big|none","straddle":0,
 "dealer":3,"you":0|null,"board":[…],"pot","rake":0,"winners":[{"seat","position","amount","hand"}],"showdown":true,"text",     // pot: all chips that were paid in, also those that nobody called and that went back; what was played for is what the winners got and the rake
 "players":[{"seat","position","cards":[…],"before":2500,"ante":10,"blind":50,"stack":2440}],     // before: chips before the hand; ante, blind (small, big or straddle): paid by force; stack: after the hand
 "actions":[{"street","seat","position","type","amount","paid","allIn","ms":null for the user}],
 "trust":{"z":1.5,"least":12},                                          // only in a game with a seat of the user: how soon the solver adjusted in it; a review counts with the same
 "seen":{"<seat>":[141 numbers]}}                                       // and what was known about the players before this hand (4.10)
{"kind":"decision","time","source","session","table","hand","id","street","seat","position","type","amount","paid","allIn","cards","board","pot","bb",
 "by":"solver"|"you","mode":"5.41"|"5.40"|"5.39","learned":true,"ms","tries","lastMs","less":1|2 when 5.41 calculated less than usual (4.2),"solverMs","waitMs","samples","exact","close","utility":"chips"|"ICM","value":null for a practice opponent,
 "choices":[{"type","amount","value","share":0..1000|null,"also":true,"learned":0..1000,"se","noise"}],"assumed":[{"seat","permille"}],      // learned, se, noise: only with 5.41, as in its answer (4.1)
 "method","gap","adapted":[seat],"risk":only with prizes,"style":"wild",      // only with 5.41 (4.1); style: only for a practice opponent
 "best":{"type","amount"}|null,"loss":0,"noise":0}                    // only with "by":"you". noise: how unsure loss is (4.6), only with 5.41. "dear":true: the solver often does the same, but it costs more than a small mistake. "counts": what of the loss counts, where that is less (4.6)
```

`value`, `se`, `noise` and `loss` are in chips, or in 0.01 % of the prize pool with `utility` `ICM`. With `by:"you"` the times and `tries` are `null` (4.2 says what they are); the solver's
numbers come from the review (4.6), and when that failed `samples` is 0, `value`, `best` and `loss` are `null` and `choices` is empty.
The decisions of a hand come before its `hand` line. (On a bot platform the last one can come after it.) Records of 6.12 and 6.13 lack the newer fields and stay readable; one without `tries` has in `ms` only the time of the last try.
In the last line `decisionTimes` is `{count, p50, p95, max, last, over, late, lighter, limit}` as in `s.latency`; one without `late` was written by an older version, and there `over` counts the late answers.

Events of the core (`code`): `checked`, `stopped`, `emergency`, `paused:<reason>`, `resumed`, `held:<reason>`, `released`, `tournament`, `chips` (4.7), `late:<code>` and `refused:<code>` (a question that
brought no action), `asleep` (4.2), `unread:<code>` (4.10), `room` (files of the history were removed); on a bot platform also `old-way:<code>`: one version could not help, so an older one was asked.

The table of all decisions (CSV) ends with seven columns that only 5.41 fills, and with `Tries` (empty when only the time of the last try was written down): `Calculation` (`hands played to their end`, `river solved`, `exact`, `only one choice`, `none` for a practice opponent), `Standard error`, `Distance from the solution (% of pot)`,
`In the learned strategy (%)`, `Adjusted to seats` (numbers from 1), `Risk with prizes`, `Practice opponent`.

A line is written whole or not at all. What cannot be written waits in
memory and is tried again every 5 s; beyond 5 MB the oldest waiting lines are given up and a `note` says so. A file that
another program holds does not hold up the files of later sessions. In the file of a bot platform an `event` of a later
connection test can stand behind the `end`.

### 4.5 Interfaces between the core and the shell

```js
const { VERSIONS, NEWEST, ask, read } = require('./versions.js')
VERSIONS['5.41']                                     // {args, data, story, mostChips, write, check}: everything that differs between the versions
const q = ask(version, id, view, hand, more)         // the question: {id, version, args, wire, …}. view: capture(); hand: its story; more: {luck, build, prizes, field, also, effort, style, trust, seen}
read(q, reply)                                       // the decision in the answer, or a Refusal {code, message}

const { Solver, SolverError } = require('./solver.js')
new Solver({ exe, sha256, build, version, data, slots, playing, log })   // data: [{version, file, sha256}] beside exe; slots default: logical processors - 1, 1..10; playing(): do tables play now?
await solver.verify()                                // {ok, code, text}; hashes of the program file and its data files, read piece by piece
await solver.selfTest()                              // {ok, ms, text}; five questions with known answers, each version and each data file at least once
solver.decide({ wire, version, signal, deadline })   // one decision at a table. deadline: performance.now() time. -> {reply, waitMs, solveMs}
solver.ask({ args, wire, signal, deadline, lane, most })   // anything else the program can answer -> the answer; lane 'play' or 'study' (the default); most: longest answer, 64 KiB or 1 MiB
solver.killAll()                                     // ends every question of a game and of the study library; a running self test goes on
solver.status()                                      // {status:"starting"|"ready"|"missing"|"blocked"|"failed", text, version, build, busy, queued, slots, study}
solver.on('status', fn)

// Two lanes. play: decisions, and what a finished hand says; up to `slots` processes. study: one process while tables play, else half of the slots, with a lower
// priority. A decision never waits for study work: when play begins, study work beyond the first process goes back into its lane and is calculated again later.
// Refusals: aborted late missing blocked not-ready refused-input crash bad-reply; `reason` is what the program wrote about it.

const { History } = require('./history.js')
new History({ dir, build })                          // JSON lines under history/, size-limited
history.recent({ table, limit }); history.hands({ limit }); history.seatStats()
history.exportCsv(); history.exportJson(extra, now)  // strings / objects for download, the newest 20,000 decisions; now: totals of a session that still goes on
await history.sessions()                             // [{id, startedAt, source, mode, tables, seats, current}] newest first: the present one and those in the files
await history.pastHands({ session, table, limit, offset })   // {total, hands:[short lines]}   session: id or 'current'
await history.record({ session, table, hand })       // {hand, decisions} for a replay, or null
history.problem                                      // sentence when files cannot be written, else null; play goes on
await history.flush()                                // everything so far is on the disk (or has failed)

const { shown, PRIZE_POOL } = require('./decision.js') // shown(decision record) -> "decision" of section 6

const { Session, defaults, validateConfig } = require('./session.js')
const s = new Session({ solver, history })
s.start(config); s.pause(code, text); s.resume(); s.stop(); s.emergency(source); s.reset()
s.hold(table); s.release(table); s.setSpeed(speed)   // all throw UserError {code, message} when not possible now
s.act({ table, hand, revision, type, amount })       // the user's action (4.6); returns when it is confirmed
s.habits(table)                                      // everything that is known about the players of a table (4.10), the answer of GET /api/table/habits
await s.hint({ table, hand, revision })              // the solver's answer for the user's seat, also in turn.hint
s.saved()                                            // {config, seed, hands, tables:[…]} as of the last finished hands, plain JSON; null in practice mode or before the first hand
s.start(config, saved)                               // goes on from it; UserError 'bad-save' when it is damaged, and then nothing has changed
s.on('hand', fn)                                     // a hand is finished and in the history, or the end of a tournament was told; saved() has it
s.view()                                             // {session, tables} as in section 6
s.summary()                                          // {totals, playedMs, decisionTimes, audited} of the whole session: "summary" of the download, last line of the file; audited: with a game that goes on also its earlier hands
s.on('change', fn)                                   // something visible changed (may fire often; the shell coalesces)
s.latency                                            // {count, last, p50, p95, max, over, late, lighter, limit:1500, recent:[…]}   over: decisions above the limit with all their tries; late: answers after the limit, never played; lighter: decisions calculated with less than usual (4.2)
s.playing                                            // true in checking/running
```

`UserError.message` is a sentence that can be shown as it is.

## 5. HTTP

Loopback only (127.0.0.1), random port. `Host` must be `127.0.0.1:<port>` (or `localhost:<port>`), any `Origin` must be
our own, every `/api/` request needs `Authorization: Bearer <token>` (constant-time compare). Bodies are JSON, at most
16 KiB, under `/api/library/` 64 KiB, and for `/api/library/import` 8 MiB (a text of 4 MB can be twice as long as JSON).
What is longer is answered with 413 `too-big`; under `/api/library/` the page may first send it to its end (up to eight times the limit), because a browser
that is cut off while it is sending does not show the answer. A large file for the user (`download.data` as an async generator) is made while it is sent,
no faster than the page takes it; a fault after the first piece cuts the connection. Static files come from a fixed list. Headers on every answer: `Cache-Control: no-store`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`,
`X-Frame-Options: DENY` and

`Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src http://127.0.0.1:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`

so the page has no inline script, style attribute or event attribute (set styles through the CSSOM).

The dashboard address is `http://127.0.0.1:<port>/#<token>`. The page takes the token from the fragment, keeps it in
`sessionStorage`, and removes it from the address bar at once.

**Nobody without the key keeps a connection.** Every answer to a request without it, also a file of the page, ends its connection; of many requests at once on such a connection only the
first is answered. At most 32 of the 64 connections belong to somebody who has not shown the key; one more ends the oldest of them. So no other program and no web page can use them all up.

**The page always has a connection left for what stops play.** A browser opens at most six to one address, for all of its windows together. Every window keeps one for `/api/stream`, and at most
three windows work at the same time; one more says so, sends the emergency stop with Esc, and goes on by itself when another is closed. All windows share five places (locks of the browser, `eightmax-workbench-a` to `-e`): the streams
`d`, `e`, `c`; ordinary requests `c`, `a`, `b`; requests that may take longer than 15 s only `a`, `b`. `session/…`, `exit` and whatever ends in `act`, `hold`, `release`, `continue`, `cancel`, `stop`
or `disconnect` waits for no place. When a newer question takes the place of an older one, the page closes the connection of the older one (`newest()` in `kit.js`). The service then ends the calculation
and frees the solver, if nobody else needs the result. The answers and skips of a training, imports and calculations with a number (`library.job`) go on.

| Request | Meaning |
|---|---|
| `GET /` and static files | the page (no token needed; contains no data) |
| `GET /api/state` | the whole state (section 6) |
| `GET /api/stream` | the same as JSON lines: at once, then on change (at most 5 per second), and every 2 s. An open stream = a connected dashboard; at most three (429 `too-many`) |
| `POST /api/session/start` `{config}` | |
| `POST /api/session/pause` `resume` `stop` `emergency` `reset` | |
| `POST /api/session/speed` `{speed}` | |
| `POST /api/table/hold` `release` `{table}` | |
| `POST /api/table/act` `{table, hand, revision, type, amount}` | the user's own action (4.6); `amount` of a raise is the whole bet |
| `POST /api/table/hint` `{table, hand, revision}` | what the solver would do in the user's place |
| `GET /api/table/habits?table=` | what is known about the players of a table (4.10): `{table, hands, z, least, seats:[{seat, position, hands, decisions, loose, used, sure, needed, traits}]}`; when nothing is known `hands` 0, `z` and `least` `null`, no seats |
| `GET /api/saves`, `POST /api/save/continue` `{id}`, `POST /api/save/delete` `{id}` | saved games (4.8): `saves:[{id, savedAt, mode, tables, seats, hands, text}]`, newest first |
| `POST /api/profile/save` `{name, config}`, `POST /api/profile/delete` `{name}` | saved settings with names |
| `GET /api/sessions` | sessions whose hands can be replayed, newest first: `sessions:[{id, startedAt, source, mode, tables, seats, current}]` |
| `GET /api/hands?session=&table=&limit=&offset=` | `{total, hands:[{table, hand, endedAt, players, pot, bb, board, text, allIn, you, places}]}`, newest first; `pot`: what the winners got and the rake, in chips, also for hands of older files (the `pot` of the record counts more, see 4.4); `you`: the user's result in chips or `null`; `places`: who went out of a tournament in this hand and who won it, as in section 6, worked out from the chips before and after the hand, so also for files of 6.13 |
| `GET /api/replay?session=&table=&hand=` | `{title, frames:[table view of section 6 + "note"], previous, next}`; `previous` and `next` are hand numbers of the same table or `null` |
| `GET /api/history?table=&limit=&source=` | recent decisions, newest first, and finished hands (records as in 4.4, with `places` as above). `source=platform`: those of the bot platform, which has records and files of its own |
| `GET /api/export/decisions.csv`, `GET /api/export/session.json` | downloads, also with `?source=platform` |
| `POST /api/check/run` `{length:"quick"\|"long"\|"hours", goOn}`, `POST /api/check/cancel`, `GET /api/check/report` | "Test this PC" |
| `POST /api/check/end` | ends an unfinished test of four hours (`hours`) for good and writes its report. It is unfinished when it was cancelled, or when the dashboard, the program or the PC ended while it played: its numbers are in `reports\pc-test-not-finished.json`, written every minute. `goOn:true` goes on with it; without that a new one is refused (`test-unfinished`), so the user always decides. The file is deleted only when the report is safely on the disk. Until then the test stays unfinished, also one that was played to its end, and the user can try again. Only a missing file means that there is no such test: one that cannot be opened is told (`canEnd`), tried again every few seconds and never written over, and what a new test finds there but cannot use it keeps as `pc-test-not-finished.earlier.json`. Its times are those of whole decisions (4.2), `never` counts decisions that had late answers when their game was ended. A test that an older version began goes on, but of its first part only the last tries are known: then `over` is `null`, and `lastTryOnly` says how many decisions that are |
| `POST /api/diagnostics/run` | run the checks again; the launcher is asked to check the program files too |
| `POST /api/files/check` `repair` | through the launcher |
| `POST /api/open` `{what:"logs"\|"reports"\|"manual"\|"windows-security"}` | through the launcher |
| `POST /api/study/start` `stop` | the full solver app |
| `POST /api/graphics/run` `stop` | "Compare graphics card and processor" (4.12) |
| `POST /api/platform/test` `connect` `{key}`, `POST /api/platform/disconnect` | official bot interface; the key is used once and never stored or logged |
| `POST /api/settings` `{showCards}` | remember whether all cards are shown; the last choices are remembered at each start by themselves |
| `… /api/library…` | the study library (4.11), its routes are in docs/design-6.14.md 3.4 |
| `POST /api/exit` | close the whole app |

Success: `200 {"ok":true,…}`. Failure: `4xx {"ok":false,"code":"…","message":"sentence for the user"}`.

The page waits up to 15 s for an answer (up to a minute for a calculation of the study library, two for an import), then says that the app did not answer and closes the connection. If the service could
not run for that long and finds such a request only later, it does not carry out what would begin something (`start`,
`resume`, `release`, `act`, `save/continue`, `check/run`, `study/start`, `graphics/run`, `platform/test`, `platform/connect`, and `library/` `answer`, `node`, `compare`, `review`,
`chart`, `import`, `training/start`, `training/answer`, `training/skip`): nothing starts behind the user's back.
What ends or holds something is carried out also then. For this an idle connection that has shown the key stays open for 10 minutes: closed earlier,
it could take a press of Pause or Emergency stop with it.

## 6. State

```jsonc
{ "v":1, "rev":17, "time":1766440000000,
  "app": {"name","version","milestone","build","launcher":true, "hotkey":true|false|null},   // Ctrl+Alt+F12 works; null: not known
  "session": {
    "state":"idle|checking|running|paused|stopped|emergency", "text":"10 tables playing",
    "reason":{"code","text"}|null,
    "can":{"start","pause","resume","stop","emergency","reset"},          // booleans for the buttons
    "waits":"sentence"|null,                                              // why nothing can start now although no table plays here: a bot platform is connected, this PC is being tested, or graphics card and processor are being compared
    "id":"…"|null, "config":{…section 4.3, seed = the one really used…}|null, "step":{"open":2,"next":4,"target":10,"text":"Checking 2 tables before opening more"}|null,
    "startedAt":ms|null, "playedMs":0, "p50":ms|null,                     // typical decision time of this session
    "totals":{"hands","decisions","confirmed","late","refused","retries","tournaments"},
    "audited":{"hands","actions","showdowns","sidePotHands","splitPots","allInHands"}|null },      // agreed with the independent rule check
  "solver": {"status","text","version":"5.41","build","busy","queued","slots","study":0},      // study: calculations beside the tables
  "performance": {
    "cpu":{"percent","name","threads"}, "memory":{"percent","usedMB","totalMB","appMB"},
    "gpu":{"available":true,"name","percent","memoryUsedMB","memoryTotalMB","temperatureC"} | {"available":false,"text"},
    "latency":{"count","last","p50","p95","max","over","late","lighter","limit":1500},      // over: decisions that took longer, late: answers thrown away, lighter: decisions calculated with less (4.2)
    "series":{"everyMs":2000,"cpu":[…≤150],"memory":[…],"gpu":[…|null],"p50":[…|null],"p95":[…|null]} },
  "tables":[ {
    "id":1, "status":"waiting|dealing|thinking|your-turn|acting|result|held|paused|stopped", "text":"BTN is thinking",
    "held":{"code","text","canRetry":true}|null,
    "hand":12, "revision":87, "street":"preflop|flop|turn|river", "board":[…], "pot":455, "sb":50, "bb":100, "ante":10, "anteType":"each|big|none", "straddle":0,
    "you":0|null,                                                         // the user's seat
    "turn":{"hand","revision","seat","canCheck","callAmount","canRaise","minRaiseTo","maxRaiseTo","currentBet","bet","pot",      // only when the user has to act
            "sizes":[{"label":"half the pot","to":650,"percent":50}],     // useful raises, rising, legal, without doubles; the last one is all-in. percent: after the flop, 20 25 33 50 66 75 100 125 150 200 % of the pot
            "hint":{"state":"asking"|"ready"|"failed","text","type","amount","choices":[{"type","amount","ev","share","learned","se","noise"}],"evUnit","learned":true,"mode","samples","method","gap","adapted","risk"}|null}|null,
    "review":[ {"street","type","amount","allIn":true,"best":{"type","amount","allIn":true},"loss":0.4,"noise":0.1,"evUnit":"bb"|"prize","learned":true,"mode","samples","method","gap","adapted","risk",
                "choices":[{"type","amount","ev","share","learned","se","noise","yours":true,"also":true,"allIn":true}]} ]|null,   // the user's decisions in the last finished hand; loss 0 = the best choice; noise: how unsure loss is, "dear":true: often done by the solver, but too costly, "counts": what of the loss counts, where that is less (4.6)
    "cash":{"rake":chips,"seats":[{"seat","boughtIn","result"}]}|null,
    "habits":{"hands":12,"used":[seat]}|null,                             // hands that count in what is known about the players (4.10), and the seats to whom somebody at another seat adjusts; null: nothing is learned here
    "dealer":3, "actor":4|-1,
    "seats":[ {"seat":0,"position":"UTG","stack":2400,"bet":0,"total":10,"folded":false,"allIn":false,"out":false,"cards":[12,25]|null,"last":{"type","amount"}|null} ],   // cards null: the user may not see them
    "decision": {"id","seat","position","street","cards":[…],"board":[…],"type":"fold|check|call|raise","amount","paid","allIn",
                 "ms","tries","lastMs","solverMs","waitMs","samples","exact","close","evUnit":"bb"|"prize","ev":null for a practice opponent,"mode":"5.41"|"5.40"|"5.39","learned":true,
                 "choices":[{"type","amount","ev","share":0..100|null,"chosen","also":true,"learned":0..100,"se","noise"}],  // share: how often this choice is taken, percent; null with 5.39. also: only valued, because the user did it
                 "assumed":[{"seat","percent":21.2}],                       // how many of all hands the opponents can still hold; empty with 5.39 and for a practice opponent
                 "method","gap","adapted":[seat],"risk","style"} | null,    // as in the record (4.4): only with 5.41. So are learned, se and noise of a choice; se and noise in the unit of ev (4.6)
    "actions":[ {"street","seat","position","type","amount","paid","allIn","ms"} ],       // this hand
    "result":{"text":"BTN wins 12.4 BB","showdown":true,"winners":[{"seat","position","amount","hand":"a flush"}]}|null,   // hand only at a showdown
    "stats":{"hands","decisions","late","refused","retries","p50","p95"},
    "tournament":{"number","level","sb","bb","ante","handsToNextLevel":3|null,"left","players","lastWinner":"Seat 3"|null,
                  "places":[{"seat","you":true,"place":3,"shared":false,"prize":20}],      // who is out, and at the end the winner, the best place first, from the end of the hand on in which it is decided. prize: percent of all prizes (the winner has 100 when only chips count).
                                                                                           // Two who go out in the same hand: the larger stack before it has the better place; with equal stacks they share the places and the prizes for them
                  "last":{…the place of the user in the tournament before…}|null}|null } ],      // lastWinner is null when a problem has broken that tournament off, because nobody has won it
  "platform": {"id":"openpoker","name":"Open Poker","verified":false,"status":"off|connecting|signed-in|waiting|playing|error",
               "text","hands","decisions","confirmed","table":<table as above>|null},
  "check": {"state":"idle|running|done|cancelled","length","progress":0..1,"text","result":{…}|null,
            "unfinished":{"minutes","of","canGoOn":true,"text"}|null},           // a test of four hours that was interrupted, or whose report is not on the disk yet; canGoOn: false when it was begun with another build or is played to its end
                                // with "canEnd":false, and null for the two numbers: its file is there but cannot be opened at the moment
  "diagnostics":[ {"id","label","status":"ok|warn|fail|running","text","fix":"sentence"|null,"action":"repair-files|open-windows-security|…"|null} ],
                                // always: files solver solver-answer data-folder disk memory processor system settings graphics; only when there is something to tell: key restart history
  "files": <files result of section 3> | null,
  "graphics": {"status":"off|running|done|stopped|failed","text","waits":"sentence"|null,               // 4.12; waits: why no comparison can start now
               "result":{"at":ms,"seconds","threads","kind","card","memoryMB","processorSeconds","cardSeconds","times","agreed","instead","detail","text","meaning"}|null},   // the last one that came to an end by itself; null for what is not known
  "study": {"status":"off|starting|running|failed","url":null,"text"},
  "settings": {"last":{…config…},"showCards":true,"profiles":[{"name","config"}],"notice":"sentence"|null},      // notice: what the user has to know about their settings until the next game is started (4.8)
  "library": {"hands","rev","job":{"id","what","text","progress","cancel"}|null,"last":{"id","what","ok","text"}|null,"problem":"sentence"|null}|null,      // 4.11
  "saves": 3 }                                                             // number of saved games; the list comes from GET /api/saves
```

`amount` of a raise is the total bet it raises to; `paid` is what the player put in now. `ev` is in big blinds (relative
to folding) or, with prizes, in percent of the prize pool. The UI shows amounts in BB with one decimal.

The table and the solver know only `raise`. In words, the first raise of a round after the flop is a bet: "bets 3.0 BB",
"Bet 3.0". A decision shows it by its choices, because the player could also have checked. So do the page, the sentences of
the service and the table of all decisions (CSV); the other files keep `raise`.

## 7. File list and `repair.dat`

`manifest.txt` is embedded in the launcher as `RCDATA` resource 101 (UTF-8, LF):

```
EMWMAN1 <build> <count>
<64 hex sha256> <size> <path>
```

Sorted by path in byte order; forward slashes; covers everything under `app/`, `User Manual.pdf` and
`READ ME FIRST.txt`; not the launcher itself, `repair.dat` or the uninstaller. The launcher accepts only paths made of
segments of letters, digits, space, `. _ -` that are not `.` or `..`.

`repair.dat`:

```
EMWREP1\n
<decimal length of the index in bytes>\n
<index: lines "<sha256> <size> <offset> <packed size> <path>\n", same order>
<blobs: zlib streams, offset counted from the end of the index>
```

The learned strategies are in zlib streams of level 0, which do not pack: Setup (LZMA) and the ZIP pack them, and Setup does it far better.

Every restored file is unpacked to a temporary name in the same folder, checked against the embedded manifest (not the
index), then renamed over the old one. A damaged `repair.dat` can therefore never install a wrong file.

## 8. Installer and packages

NSIS, per user, no administrator rights, no questions beyond one Install button and a ticked "Start now". Asks a running
instance to exit first (`--quit`). Replaces an older version cleanly, keeps settings and history. Start menu and desktop
shortcut to the launcher. Uninstaller removes only files it installed plus shortcuts and its registry key. A box (empty unless
the user ticks it) deletes what the app has saved as well, and names it: settings (also files that were set aside), saved games,
study library, history, reports, logs, and the profile of the dashboard window. Anything else in the data folder stays. The last page names every folder that is still
there and says why. A new file or folder of the app in its data folder needs a line in `un.DeleteData`; a test compares them. Silent (`/S`) works for tests.

Release files: `EightMax-Workbench-0.37.0-M6.14-Setup.exe`, `EightMax-Workbench-0.37.0-M6.14-portable.zip`,
`…-source.zip`, `…-evidence.zip`, `BUILD-IDENTITY.json`, `SHA256SUMS.txt`, manual and report. The file version of the programs is `0.37.0.14`. Building twice gives the
same bytes.

## 9. Rules for everyone who builds a part

- Do not push, do not commit, do not open pull requests: the lead commits. Work only in your own folders. Need a change
  elsewhere: report it.
- No names of AI models, no personal data (user name, e-mail address, machine names, private paths) in any file.
- No new downloads at run time or build time beyond what the container already has; no packages in the app.
- Tests say what they really ran on: Linux, Wine, or real Windows. Never call a Wine result a Windows result.
- A test that fails is reported as failing. No skipped or weakened test to get green.
- Checks and measurements finish in about a minute unless a longer run is needed for a reliable answer; independent slow
  parts run at the same time, without overloading the 4 processors of this container.
- Before deleting something you did not create, look at it.
- Comments explain why, briefly. No comment that a reader of the code would not miss.

## 10. The page "Study library"

`library.js` is the frame: six parts as radio buttons (`library-view`: `hands review explorer ranges training progress`). A part is
`createX(frame)` in a file of its own and returns `{ node, show?(yes), update?(state), open?(what), close?() }`. It is made when it is
opened for the first time. It asks for data only while it can be seen, and again when `library.rev` in the state is another one.
`close()` answers Esc: true when something was open and is closed now. `frame` = `{ tell(words), online(), goTo(page), go(part, what), part(name) }`.

| File | Content |
|---|---|
| `player.js` | the replay of one hand: table, steps, keys, the story. Used by History (`replay.js`, ids `replay-…`) and by the review (ids `study-…`) |
| `library.js` | the frame, the line with the running calculation, the list of the hands, hands from a text or from files |
| `review.js` | one hand: every decision with its judgement, the versions side by side, "What if …", notes and tags, kept calculations |
| `values.js` | how the answers of the solver are shown: bars, judgement, what the others can hold, the comparison. It asks for nothing |
| `matrix.js` | the square of the 169 kinds of hands: how often each action is taken, weights, values; painting with the mouse and the keys; the same as a small picture. It asks for nothing |
| `ranges.js` | the kept ranges, their text beside the square, and `createOpponents`: hands or ways of playing that the user gives the other players (explorer, review, "What if …") |
| `explorer.js` | charts before the flop, the walk through a hand, groups of hands, what every player can have, one hand with its values, solved rivers. When the form speaks of something else than the place that is shown, this place turns grey, a line says what it is for, and the button for the new chart is in sight. The choices stand beside the square, and the 13 rows share the height that is left. A walk that comes back to a chart for which hands were played out finds it as it was |
| `training.js` | scenarios, a training with one question at a time, its summary; the part Progress, with one column for each day or, when that would be more than 92, for each week, month or year |

Ways from part to part: `go('review', id)`, `go('review', { id, step })`, `go('review', { calculation })`, `go('explorer', { id, step })`, `go('explorer', { spot })`, `go('explorer', { calculation })`,
`go('training', { scenario })` (it need not be a kept one), `go('training', { from: { id, step } })` (one like this decision), `go('training', { id })` (a training that was begun or is over).

What is calculated stands in one line above all parts (`library.job`, `library.last` in the state) and can be cancelled there. The result is
asked for by the number of the job (`GET /api/library/calculation?id=`) as soon as the state no longer shows that job as running.
What stands in a field at the moment of a press is what is asked for, kept or saved, also when the app has not read it yet; a text that cannot be read is refused with a sentence, and then nothing is asked for and nothing is kept.
A result that somebody waits for comes into view, as much of it as there is room for, and the keyboard goes to its heading, unless they are writing. In a low or narrow window the page itself scrolls for that.
A file with hands is read piece by piece, cut where a hand begins, and sent in parts one after the other; a full library is a file of some 350 MB, and 2 GB are possible. It can be a text of many poker programs, a file of the library, one of the page History, or the hands
that 6.4 to 6.6 had recorded (docs/study-library.md 4 and 5).
Where "Tournament" can be chosen, the page asks what is played for with the same fields (`prizeFields` in `setup.js`): a chart before the flop, a scenario, and the notes of a hand from a text; ready choices or own percentages, and the players at other tables as "12 x 25, 3 x 8.5".
Without prizes the answer says that only chips count. The rake and the prizes of a hand from a text are filled in under "Notes"; its review goes then, and older calculations say that they counted others.
A hand in which somebody has paid a blind out of turn is shown with a line that says so; nothing can be calculated for it.
The number of the newest solver stands in one place of the page, `NEWEST` in `opponents.js`; sentences in `index.html` take it from there (`<span data-newest>`).
Without the library (`library` missing in the state, or `rev` 0) the page says so and asks for nothing.
A question about a decision of a hand names the hand and the step; the service makes the situation from it, so that both cannot differ.
