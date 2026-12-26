# EightMax Workbench 0.37.0, Milestone 6.13: build specification

This file is the contract between the parts. Where code and this file disagree, one of them is a bug: say so.

## 0. Purpose and limits

One Windows app that a person with no programming experience starts with one double-click. It plays the built-in
poker simulator (practice hands, tournaments, cash games) at 1 to 10 tables with every seat decided by the EightMax 5.40
live solver, or with the user in one seat of one table. It shows what the solver decided and why, watches the PC while it
does so, opens the full solver for study, and can connect to a poker platform only through that platform's own official
bot interface, with a key the platform issued for a bot.

**Not part of this app, in any form, including as a hidden option, a stub or a "future hook":** finding, capturing or
reading another program's window or the screen; sending mouse or keyboard input to anything; reading another
program's memory or network traffic; a general "send me a table and I return an action" endpoint for other programs;
real-money play. The app cannot tell whether a foreign window is play money, so it does not touch foreign windows.

Statements the app and its documents never make: "GTO", "percent of GTO", "optimal", "unbeatable". The live solver 5.40
follows a strategy it has learned by playing against itself, works out from the actions of the opponents what they can
hold, and estimates the value of each choice by playing the hand to its end some thousand times. Say "estimate".

New in 6.13: solver 5.40 (4.1), the user can play a seat (4.6), cash games (4.7), own stacks, antes, blind plans and
prizes (4.3), saved games (4.8), saved settings with names (4.8), replay of finished hands (4.9). Everything 6.12 could do stays.

Everything visible to the user is plain English for a beginner: short sentences, no jargon, no error codes without a
sentence that says what to do.

## 1. Folders

Source (this folder, `workbench/`), with one owner per part:

| Path | Content | Owner |
|---|---|---|
| `app/engine/` | eight table-rule modules, byte for byte from the 6.6 release (`HASHES.txt`). Never edited | lead |
| `app/service/decision.js solver.js table.js session.js config.js errors.js` | the core | core |
| `app/service/main.js http.js settings.js monitor.js checks.js study.js history.js stats.js saves.js replay.js` | the shell around the core | shell |
| `app/service/platforms/` | bot-platform connectors | platform |
| `app/ui/` | dashboard (`index.html app.css app.js` and further files), except `icon.svg` | ui |
| `solver/` | the live solver 5.40: its additions to the source of 5.39, how its strategy was learned | lead |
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
  repair.dat                  packed copy of every file under app\ plus the manual
  app\
    build.json
    runtime\node.exe  LICENSE  PROVENANCE.json
    solver\mwcli.exe  live540.dat  EightMax.exe  README.txt
    engine\*.js  service\*.js  service\platforms\*.js  ui\*
```

No `.cmd`, `.bat`, `.ps1` or `.vbs` file is shipped.

Data folder: `%LOCALAPPDATA%\EightMax Workbench\` with `settings.json`, `logs\`, `history\`, `saves\`, `reports\`, `browser\`.
Program folder when installed: `%LOCALAPPDATA%\Programs\EightMax Workbench\`. The app never writes into the program
folder except to repair a file.

`app/build.json` (written by the build):

```json
{"name":"EightMax Workbench","version":"0.37.0","milestone":"6.13","build":"<16 hex>",
 "solver":{"version":"5.40","build":"<16 hex>","file":"solver/mwcli.exe","sha256":"...","data":{"file":"solver/live540.dat","sha256":"..."}},
 "study":{"version":"5.39","file":"solver/EightMax.exe","sha256":"..."},
 "runtime":{"name":"Node.js","version":"22.23.5","file":"runtime/node.exe","sha256":"247e9693d316da9857e44990e5e11709f596f18112251b8026ec6eed80bdf38a"}}
```

`build` = first 16 hex digits of the SHA-256 over the lines `<sha256> <path>\n`, sorted by path, of every file under
`app/` except `build.json`. A development tree for Linux has the same shape with `solver/mwcli` and its own hash.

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
   from `repair.dat`, then checked again about 1.5 s later: if a restored program file has vanished or cannot be opened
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
- Keep the PC awake while tables are playing (`SetThreadExecutionState`), and only then.
- If the service ends unexpectedly: restart it with the same port and token, at most 3 times in 10 minutes, tell the
  user, then stop trying and offer `Try again`, `Check & repair` and `Open log folder`.
- Dashboard closed (no dashboard connected for 5 s after one had been connected): if no session is running or paused,
  exit completely; this also ends a test of this PC and leaves a bot platform, and the dashboard says so beforehand.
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
flags, blinds, legal actions, and the public actions of this hand. Nothing else ever reaches the solver.

**5.40** (`mwcli --live540`; it opens `live540.dat` beside its own program file, whatever the working folder is). One line of numbers:

```
id roll seed  sb bb ante kind straddle  rake cap  dealer seat  chips×8  card card  n board×n  prizes×8  also  m (action to)×m
```

- `roll` 0..999 picks among the shares of the answer, `seed` (0..2^53) starts the random deals. Both come from the seed of the
  session, the table, the round (tournaments and new starts before), the hand and the number of actions before it in the hand, and
  from nothing else: the same table always plays the same, also after a saved game was continued.
- `kind` 0: everybody pays the ante, 1: only the big blind pays it. `straddle` in chips, 0 = none.
- `rake` in per mille of the pot, `cap` in chips (0 = no cap).
- `chips`: what each seat had **before** the hand, before ante and blinds; 0 = no player.
- `prizes`: eight amounts from first place down; all 0 = chips count.
- `also`: a choice that is valued too but never chosen, for the review of the user's own play: 0 = none, 1 = to call, else a raise
  (whole bet). A raise to more than anybody can match is the same bet as one to all that can be matched: when the solver considers
  that one, the choice stands in the list once, with the amount of the question and its own share.
  The solver itself is never the first to just call the big blind when two or more players are still to come.
- the actions of the hand so far in order: 0 fold, 1 check or call, 2 raise to `to`. The solver replays the hand with the rules of
  `app/engine` and refuses (exit 2) when a step is impossible or another seat would have to act.

The answer is one JSON object:

```json
{"build":"<16 hex>","mode":"5.40","id":7,"type":"raise","amount":250,"roll":412,"samples":4096,"se":3.1,"ms":61.2,
 "extended":false,"close":false,"learned":true,"utility":"chips","choices":[{"type":"fold","amount":0,"value":0,"share":0},
 {"type":"raise","amount":250,"value":31.4,"share":1000}],"assumed":[-1,1000,212,-1,-1,-1,-1,-1]}
```

`value`: estimated result in chips compared with folding now, or the expected prize. `share`: how often this choice is taken,
per mille; the shares add up to exactly 1000. The chosen action is the first one whose shares, added up in the order of the
list, exceed `roll`. `assumed`: per seat how many of all hands without a card known to us the opponent can effectively still hold,
per mille (1000 = nothing known yet, -1 = not in the hand or our own seat). `samples` 0 only when there is a single choice. A choice from `also` that the
solver would not consider itself carries `"also":true` and share 0. `extended`: four times as many deals, because the best two
estimates were close (`close`) or because the strategy takes the best one less than half of the time. `learned:false`: the strategy has never seen such a
situation; the estimates alone decide.

`decision.check(reply, question)` refuses the answer unless id, build and utility match, every number is finite, the shares
are right, every choice is legal, the chosen action is legal and the one that `roll` picks, and the sample count is one the
solver uses (4,096 or 16,384).

**5.39** (`mwcli --live539`) stays in the same program: as the setting "The old way, 5.39" and for a bot platform whose hand
history is not complete. Its line and its check are those of 6.12 (`wire539`, `check539`: the chosen action is the best of the list,
16,384 or 32,768 samples, exact river 1 to 990). It knows one round of betting only and goes all-in far too often. It refuses
more than 8,000,000 chips at one table; a long cash game can get there, and from then on 5.40 decides at this table.

### 4.2 Tickets

A ticket is created when a player's turn starts and allows at most one action: it is bound to one session, one table
object, hand number, revision, seat and the exact solver line, and expires 1,500 ms after it was made. `commit`
refuses with a code and changes nothing when the ticket was used, replaced or expired, the session is not playing, the
table moved on, or the reply fails `check`. The user's own actions (4.6) go through the same ticket and the same confirmation,
without a time limit. After an accepted action it confirms: the table's own record shows this
seat, this action, this amount once; chips in the pot grew by exactly what was paid; the independent rule check
(`sim-audit.js`) agrees. A failed confirmation holds the table.

Refusal codes: `used stale expired wrong-table wrong-seat not-playing bad-reply wrong-solver unsupported illegal`.

A late or failed solver answer is retried with a new ticket at most twice, then only that table is held, with a
reason and a `Try again` button. Other tables go on. The time of a decision (`ms`) runs from the last question to the
confirmed action; late answers before it are counted, not added. If the solver program is missing or blocked, the whole
session pauses, and each time this happens, also right after the start, the launcher is asked once to check the files
(`check-files`), so that the page can say what happened to them. Files can be repaired as often as it takes. Once the solver is ready again the session stays paused and the reason changes to `ready-again`: press Resume.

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

Config (`config.js`: `defaults`, `validateConfig`; a field that is missing gets its default, so settings of 6.12 stay valid):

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
| `solver` | `5.40` `5.39` | `5.40` | the old way of deciding is for comparison only |
| `seed` | `null` or 1..2^32-1 | `null` | the same number deals the same cards |

Fields that do not belong to the mode are checked but have no effect, so that switching the mode forgets nothing. What only makes sense
together (own prizes and the number of players, own blinds and a plan for them) is checked only when the mode uses it.

### 4.6 The user plays a seat

With `you` the session starts in `running` at once (no check in steps, no 60-second limit). When it is the user's turn the table has
status `your-turn` and `turn` (section 6). Nothing happens until `POST /api/table/act`. There is no time limit, and the time the user
takes is in no statistics.

- **The page never receives what the user may not see.** While the hand goes on, `cards` of the other seats is `null`, `decision` is
  `null`, and no decision of this hand is in the history, the downloads or the files; they are added when the hand is over. At a showdown the
  hands that were shown have cards; after the hand the replay shows all of them.
- An action is carried out only when the table is playing, it is the user's turn, `hand` and `revision` are the present ones, and the
  action is legal. Otherwise it is refused with a sentence and nothing changes. A double click can therefore never act twice.
- `POST /api/table/hint` asks the solver for the user's seat (the same question as for any other seat). The answer appears in `turn.hint`:
  all choices, `learned`, and as `type` and `amount` the one the solver takes most often. Help and review always come from 5.40.
- `decision` stays `null` in the table view for the whole session: the user's own play is shown in `review`, that of the others in the replay.
- Who is out of a tournament sees all cards from then on, and the others play on until one has all the chips. Then a new tournament starts.
- With `you` the session has one table; the remembered settings keep the number the user had chosen.
- After every action of the user the solver values it in the background (`also` = the amount of a raise). When the hand is over,
  `review` lists the user's decisions with the solver's choices, `learned`, and the estimated loss against the best one. `yours` marks what
  the user did, `also` a size that the solver itself does not consider. A review that fails, or is not there 3 s after the end of the hand,
  is left out.

### 4.7 Cash games

`sim-cash.js` of 6.6, unchanged. Who is broke buys in again for the starting stack before the next hand (`refill:"always"`: everybody with
less is filled up). The table view carries `cash`: per seat what was bought in and the result so far, and the rake. The accounts
must balance after every hand (`reconcile`), else the table is held.

### 4.8 Saved games and saved settings

- `saves.js` keeps the last 20 games of the modes tournament and cash (a game that is continued stays the same entry) in `saves\<start>_<8 hex>.json`: configuration, seed and the state of
  every table between two hands. Written after a finished hand (at most every 2 s), at pause, stop, emergency stop and exit; written to a
  second file first, then swapped in. `POST /api/save/continue` starts a new session from it: the same cards follow as if it had
  never stopped. A damaged file is refused with a sentence and nothing else happens.
- Saved settings: up to 30 names (1 to 40 characters, without spaces around them) with a configuration in `settings.json`. The same name,
  also in other letters (A = a), replaces the old entry.

### 4.9 Replay

Every `hand` record holds what a replay needs (4.4). `replay.js` turns a record and its decisions into frames: a list of table views in
the form of section 6, one after the deal, one after every action, one with the result. No rules are needed for that: after the
deal a player has `before - ante - blind` chips, a bet of `blind` and a total of `ante + blind`; every action adds its `paid`; a new
street sets the bets to 0 and shows its cards. A frame after an action carries the decision behind it (`decision.js`: `shown(record)`).
Records are read from memory for the present session and from the files for earlier ones. Records of 6.12 lack `before`, `ante` and
`blind`: such a hand is listed, and its replay is refused with a sentence, as is that of a hand on a bot platform.

### 4.4 History files

`history\<date>_<time>_<8 hex>.jsonl`, one JSON object per line: `kind` = `session` (first line: settings, seed, `part`),
`decision`, `hand`, `event`, `note`, `end` (last line: totals, times, checks). At 100 MB the session goes on in
`…-2.jsonl`, `…-3.jsonl` and so on, each beginning with a `session` line. All files together stay below 300 MB; the oldest
are removed first, and only files with such names.

```jsonc
{"kind":"session","id","source":"simulator"|"platform","startedAt","seed","config":{…},"build","part":1,"from":"id of the saved game"|undefined}
{"kind":"hand","source","session","table","hand","startedAt","endedAt","mode":"practice|tournament|cash","sb","bb","ante","anteType":"each|big|none","straddle":0,
 "dealer":3,"you":0|null,"board":[…],"pot","rake":0,"winners":[{"seat","position","amount","hand"}],"showdown":true,"text",
 "players":[{"seat","position","cards":[…],"before":2500,"ante":10,"blind":50,"stack":2440}],     // before: chips before the hand; ante, blind (small, big or straddle): paid by force; stack: after the hand
 "actions":[{"street","seat","position","type","amount","paid","allIn","ms":null for the user}]}
{"kind":"decision","time","source","session","table","hand","id","street","seat","position","type","amount","paid","allIn","cards","board","pot","bb",
 "by":"solver"|"you","mode":"5.40"|"5.39","learned":true,"ms","solverMs","waitMs","samples","exact","close","utility":"chips"|"ICM","value",
 "choices":[{"type","amount","value","share":0..1000|null,"also":true}],"assumed":[{"seat","permille"}],
 "best":{"type","amount"}|null,"loss":0}                              // best, loss: only with "by":"you"
```

`value` and `loss` are in chips, or in 0.01 % of the prize pool with `utility` `ICM`. With `by:"you"` the three times are `null`; the solver's
numbers come from the review (4.6), and when that failed `samples` is 0, `value`, `best` and `loss` are `null` and `choices` is empty.
The decisions of a hand come before its `hand` line. (On a bot platform the last one can come after it.)
 A line is written whole or not at all. What cannot be written waits in
memory and is tried again every 5 s; beyond 5 MB the oldest waiting lines are given up and a `note` says so. A file that
another program holds does not hold up the files of later sessions. In the file of a bot platform an `event` of a later
connection test can stand behind the `end`.

### 4.5 Interfaces between the core and the shell

```js
const { Solver, SolverError } = require('./solver.js')
new Solver({ exe, sha256, build, version, data, slots })   // data: {file, sha256} of live540.dat, beside exe; slots default: logical processors - 1, 1..10
await solver.verify()                                // {ok, code, text}; hashes of the program file and its data file
await solver.selfTest()                              // {ok, ms, text}; questions with a known exact answer, one for each way of deciding
solver.decide({ id, wire, old, signal, deadline })   // old: ask --live539; deadline: performance.now() time. -> {reply, waitMs, solveMs}
solver.killAll()                                     // ends every question of a game; a running self test goes on
solver.status()                                      // {status:"starting"|"ready"|"missing"|"blocked"|"failed", text, version, build, busy, queued, slots}
solver.on('status', fn)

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
await s.hint({ table, hand, revision })              // the solver's answer for the user's seat, also in turn.hint
s.saved()                                            // {config, seed, hands, tables:[…]} as of the last finished hands, plain JSON; null in practice mode or before the first hand
s.start(config, saved)                               // goes on from it; UserError 'bad-save' when it is damaged, and then nothing has changed
s.on('hand', fn)                                     // a hand is finished and in the history, or the end of a tournament was told; saved() has it
s.view()                                             // {session, tables} as in section 6
s.summary()                                          // {totals, playedMs, decisionTimes, audited} of the whole session: "summary" of the download, last line of the file; audited: with a game that goes on also its earlier hands
s.on('change', fn)                                   // something visible changed (may fire often; the shell coalesces)
s.latency                                            // {count, last, p50, p95, max, over, limit:1500, recent:[…]}   over: answers after the limit, never played
s.playing                                            // true in checking/running
```

`UserError.message` is a sentence that can be shown as it is.

## 5. HTTP

Loopback only (127.0.0.1), random port. `Host` must be `127.0.0.1:<port>` (or `localhost:<port>`), any `Origin` must be
our own, every `/api/` request needs `Authorization: Bearer <token>` (constant-time compare). Bodies are JSON, at most
16 KiB. Static files come from a fixed list. Headers on every answer: `Cache-Control: no-store`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`,
`X-Frame-Options: DENY` and

`Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src http://127.0.0.1:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`

so the page has no inline script, style attribute or event attribute (set styles through the CSSOM).

The dashboard address is `http://127.0.0.1:<port>/#<token>`. The page takes the token from the fragment, keeps it in
`sessionStorage`, and removes it from the address bar at once.

| Request | Meaning |
|---|---|
| `GET /` and static files | the page (no token needed; contains no data) |
| `GET /api/state` | the whole state (section 6) |
| `GET /api/stream` | the same as JSON lines: at once, then on change (at most 5 per second), and every 2 s. An open stream = a connected dashboard |
| `POST /api/session/start` `{config}` | |
| `POST /api/session/pause` `resume` `stop` `emergency` `reset` | |
| `POST /api/session/speed` `{speed}` | |
| `POST /api/table/hold` `release` `{table}` | |
| `POST /api/table/act` `{table, hand, revision, type, amount}` | the user's own action (4.6); `amount` of a raise is the whole bet |
| `POST /api/table/hint` `{table, hand, revision}` | what the solver would do in the user's place |
| `GET /api/saves`, `POST /api/save/continue` `{id}`, `POST /api/save/delete` `{id}` | saved games (4.8): `saves:[{id, savedAt, mode, tables, seats, hands, text}]`, newest first |
| `POST /api/profile/save` `{name, config}`, `POST /api/profile/delete` `{name}` | saved settings with names |
| `GET /api/sessions` | sessions whose hands can be replayed, newest first: `sessions:[{id, startedAt, source, mode, tables, seats, current}]` |
| `GET /api/hands?session=&table=&limit=&offset=` | `{total, hands:[{table, hand, endedAt, players, pot, bb, board, text, allIn, you}]}`, newest first; `pot` in chips; `you`: the user's result in chips or `null` |
| `GET /api/replay?session=&table=&hand=` | `{title, frames:[table view of section 6 + "note"], previous, next}`; `previous` and `next` are hand numbers of the same table or `null` |
| `GET /api/history?table=&limit=&source=` | recent decisions, newest first, and finished hands. `source=platform`: those of the bot platform, which has records and files of its own |
| `GET /api/export/decisions.csv`, `GET /api/export/session.json` | downloads, also with `?source=platform` |
| `POST /api/check/run` `{length:"quick"\|"long"}`, `POST /api/check/cancel`, `GET /api/check/report` | "Test this PC" |
| `POST /api/diagnostics/run` | run the checks again |
| `POST /api/files/check` `repair` | through the launcher |
| `POST /api/open` `{what:"logs"\|"reports"\|"manual"\|"windows-security"}` | through the launcher |
| `POST /api/study/start` `stop` | the full solver app |
| `POST /api/platform/test` `connect` `{key}`, `POST /api/platform/disconnect` | official bot interface; the key is used once and never stored or logged |
| `POST /api/settings` `{showCards}` | remember whether all cards are shown; the last choices are remembered at each start by themselves |
| `POST /api/exit` | close the whole app |

Success: `200 {"ok":true,…}`. Failure: `4xx {"ok":false,"code":"…","message":"sentence for the user"}`.

The page waits up to 15 s for an answer, then says that the app did not answer and closes the connection. If the service could
not run for that long and finds such a request only later, it does not carry out what would begin something (`start`,
`resume`, `release`, `act`, `save/continue`, `check/run`, `study/start`, `platform/test`, `platform/connect`): nothing starts behind the user's back.
What ends or holds something is carried out also then. For this an idle connection stays open for 10 minutes: closed earlier,
it could take a press of Pause or Emergency stop with it.

## 6. State

```jsonc
{ "v":1, "rev":17, "time":1766440000000,
  "app": {"name","version","milestone","build","launcher":true, "hotkey":true|false|null},   // Ctrl+Alt+F12 works; null: not known
  "session": {
    "state":"idle|checking|running|paused|stopped|emergency", "text":"10 tables playing",
    "reason":{"code","text"}|null,
    "can":{"start","pause","resume","stop","emergency","reset"},          // booleans for the buttons
    "waits":"sentence"|null,                                              // why nothing can start now although no table plays here: a bot platform is connected, or this PC is being tested
    "id":"…"|null, "config":{…section 4.3, seed = the one really used…}|null, "step":{"open":2,"next":4,"target":10,"text":"Checking 2 tables before opening more"}|null,
    "startedAt":ms|null, "playedMs":0, "p50":ms|null,                     // typical decision time of this session
    "totals":{"hands","decisions","confirmed","late","refused","retries","tournaments"},
    "audited":{"hands","actions","showdowns","sidePotHands","splitPots","allInHands"}|null },      // agreed with the independent rule check
  "solver": {"status","text","version":"5.40","build","busy","queued","slots"},
  "performance": {
    "cpu":{"percent","name","threads"}, "memory":{"percent","usedMB","totalMB","appMB"},
    "gpu":{"available":true,"name","percent","memoryUsedMB","memoryTotalMB","temperatureC"} | {"available":false,"text"},
    "latency":{"count","last","p50","p95","max","over","limit":1500},
    "series":{"everyMs":2000,"cpu":[…≤150],"memory":[…],"gpu":[…|null],"p50":[…|null],"p95":[…|null]} },
  "tables":[ {
    "id":1, "status":"waiting|dealing|thinking|your-turn|acting|result|held|paused|stopped", "text":"BTN is thinking",
    "held":{"code","text","canRetry":true}|null,
    "hand":12, "revision":87, "street":"preflop|flop|turn|river", "board":[…], "pot":455, "sb":50, "bb":100, "ante":10, "anteType":"each|big|none", "straddle":0,
    "you":0|null,                                                         // the user's seat
    "turn":{"hand","revision","seat","canCheck","callAmount","canRaise","minRaiseTo","maxRaiseTo","currentBet","bet","pot",      // only when the user has to act
            "sizes":[{"label":"half the pot","to":650}],                  // useful raises, rising, legal, without doubles; the last one is all-in
            "hint":{"state":"asking"|"ready"|"failed","text","type","amount","choices":[{"type","amount","ev","share"}],"evUnit","learned":true}|null}|null,
    "review":[ {"street","type","amount","best":{"type","amount"},"loss":0.4,"evUnit":"bb"|"prize","learned":true,"choices":[{"type","amount","ev","share","yours":true,"also":true}]} ]|null,   // the user's decisions in the last finished hand; loss 0 = the best choice
    "cash":{"rake":chips,"seats":[{"seat","boughtIn","result"}]}|null,
    "dealer":3, "actor":4|-1,
    "seats":[ {"seat":0,"position":"UTG","stack":2400,"bet":0,"total":10,"folded":false,"allIn":false,"out":false,"cards":[12,25]|null,"last":{"type","amount"}|null} ],   // cards null: the user may not see them
    "decision": {"id","seat","position","street","cards":[…],"board":[…],"type":"fold|check|call|raise","amount","paid","allIn",
                 "ms","solverMs","waitMs","samples","exact","close","evUnit":"bb"|"prize","ev","mode":"5.40"|"5.39","learned":true,
                 "choices":[{"type","amount","ev","share":0..100|null,"chosen","also":true}],          // share: how often this choice is taken, percent; null with 5.39. also: only valued, because the user did it
                 "assumed":[{"seat","percent":21.2}]} | null,               // 5.40: how many of all hands the opponents can still hold
    "actions":[ {"street","seat","position","type","amount","paid","allIn","ms"} ],       // this hand
    "result":{"text":"BTN wins 12.4 BB","showdown":true,"winners":[{"seat","position","amount","hand":"a flush"}]}|null,   // hand only at a showdown
    "stats":{"hands","decisions","late","refused","retries","p50","p95"},
    "tournament":{"number","level","sb","bb","ante","handsToNextLevel":3|null,"left","players","lastWinner":"Seat 3"|null}|null } ],
  "platform": {"id":"openpoker","name":"Open Poker","verified":false,"status":"off|connecting|signed-in|waiting|playing|error",
               "text","hands","decisions","confirmed","table":<table as above>|null},
  "check": {"state":"idle|running|done|cancelled","length","progress":0..1,"text","result":{…}|null},
  "diagnostics":[ {"id","label","status":"ok|warn|fail|running","text","fix":"sentence"|null,"action":"repair-files|open-windows-security|…"|null} ],
                                // always: files solver solver-answer data-folder disk memory processor system settings graphics; only when there is something to tell: key restart history
  "files": <files result of section 3> | null,
  "study": {"status":"off|starting|running|failed","url":null,"text"},
  "settings": {"last":{…config…},"showCards":true,"profiles":[{"name","config"}]},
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

Every restored file is unpacked to a temporary name in the same folder, checked against the embedded manifest (not the
index), then renamed over the old one. A damaged `repair.dat` can therefore never install a wrong file.

## 8. Installer and packages

NSIS, per user, no administrator rights, no questions beyond one Install button and a ticked "Start now". Asks a running
instance to exit first (`--quit`). Replaces an older version cleanly, keeps settings and history. Start menu and desktop
shortcut to the launcher. Uninstaller removes only files it installed plus shortcuts and its registry key; asks whether
to remove the data folder too (default: keep). Silent (`/S`) works for tests.

Release files: `EightMax-Workbench-0.37.0-M6.13-Setup.exe`, `EightMax-Workbench-0.37.0-M6.13-portable.zip`,
`…-source.zip`, `…-evidence.zip`, `BUILD-IDENTITY.json`, `SHA256SUMS.txt`, manual and report. Building twice gives the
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
| `explorer.js` | charts before the flop, the walk through a hand, groups of hands, what every player can have, one hand with its values, solved rivers |
| `training.js` | scenarios, a training with one question at a time, its summary; the part Progress |

Ways from part to part: `go('review', id)`, `go('review', { id, step })`, `go('review', { calculation })`, `go('explorer', { id, step })`, `go('explorer', { spot })`, `go('explorer', { calculation })`,
`go('training', { scenario })` (it need not be a kept one), `go('training', { from: { id, step } })` (one like this decision), `go('training', { id })` (a training that was begun or is over).

What is calculated stands in one line above all parts (`library.job`, `library.last` in the state) and can be cancelled there. The result is
asked for by the number of the job (`GET /api/library/calculation?id=`) as soon as the state no longer shows that job as running.
A file with hands that is too large for one request (4 MB) is cut by the page where a hand begins, and sent in parts one after the other.
Without the library (`library` missing in the state, or `rev` 0) the page says so and asks for nothing.
A question about a decision of a hand names the hand and the step; the service makes the situation from it, so that both cannot differ.
