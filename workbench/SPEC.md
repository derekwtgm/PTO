# EightMax Workbench 0.37.0, Milestone 6.12: build specification

This file is the contract between the parts. Where code and this file disagree, one of them is a bug: say so.

## 0. Purpose and limits

One Windows app that a person with no programming experience starts with one double-click. It plays the built-in
poker simulator at 1 to 10 tables with every seat decided by the EightMax 5.39 solver, shows what the solver decided
and why, watches the PC while it does so, opens the full solver for study, and can connect to a poker platform only
through that platform's own official bot interface, with a key the platform issued for a bot.

**Not part of this app, in any form, including as a hidden option, a stub or a "future hook":** finding, capturing or
reading another program's window or the screen; sending mouse or keyboard input to anything; reading another
program's memory or network traffic; a general "send me a table and I return an action" endpoint for other programs;
real-money play. The app cannot tell whether a foreign window is play money, so it does not touch foreign windows.

Statements the app and its documents never make: "GTO", "percent of GTO", "optimal", "unbeatable". The live solver
estimates the value of each choice over one betting round with a simple model of the opponents. Say "estimate".

Everything visible to the user is plain English for a beginner: short sentences, no jargon, no error codes without a
sentence that says what to do.

## 1. Folders

Source (this folder, `m612/`), with one owner per part:

| Path | Content | Owner |
|---|---|---|
| `app/engine/` | seven table-rule modules, byte for byte from the 6.6 release (`HASHES.txt`). Never edited | lead |
| `app/service/decision.js solver.js table.js session.js history.js stats.js errors.js` | the core | lead |
| `app/service/main.js http.js settings.js monitor.js checks.js study.js` | the shell around the core | shell |
| `app/service/platforms/` | bot-platform connectors | platform |
| `app/ui/` | dashboard (`index.html app.css app.js` and further files), except `icon.svg` | ui |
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
    solver\mwcli.exe  EightMax.exe  README.txt
    engine\*.js  service\*.js  service\platforms\*.js  ui\*
```

No `.cmd`, `.bat`, `.ps1` or `.vbs` file is shipped.

Data folder: `%LOCALAPPDATA%\EightMax Workbench\` with `settings.json`, `logs\`, `history\`, `reports\`, `browser\`.
Program folder when installed: `%LOCALAPPDATA%\Programs\EightMax Workbench\`. The app never writes into the program
folder except to repair a file.

`app/build.json` (written by the build):

```json
{"name":"EightMax Workbench","version":"0.37.0","milestone":"6.12","build":"<16 hex>",
 "solver":{"version":"5.39","build":"d93991ba8df8340a","file":"solver/mwcli.exe","sha256":"c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d"},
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
flags, blinds, legal actions. Nothing else ever reaches the solver. `decision.wire(id, capture, prizes)` builds the
`--live539` line:

```
id actor boardLen currentBet minRaiseTo(0 = raising closed) hero1 hero2 [board] then 8 × (stack bet total folded)
foldModel(1) then 8 prizes (all 0 = chips) then 8 × (100 85 65 40)
```

One process per decision; the reply is one JSON object. `decision.check(reply, id, capture)` refuses it unless the id
and solver build match, the sample count is one the solver uses (16,384 or 32,768; exact river: 1 to 990), every
number is finite, every choice is legal, and the chosen action is legal, listed among the choices and the best of them.

### 4.2 Tickets

A ticket is created when a player's turn starts and allows at most one action: it is bound to one session, one table
object, hand number, revision, seat and the exact solver line, and expires 1,500 ms after it was made. `commit`
refuses with a code and changes nothing when the ticket was used, replaced or expired, the session is not playing, the
table moved on, or the reply fails `check`. After an accepted action it confirms: the table's own record shows this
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

Config: `{tables:1..10, mode:"practice"|"tournament", seats:6|8, stackBB, speed:"relaxed"|"normal"|"fast"|"max",
blinds:"fixed"|"rising", payouts:"winner"|"top3", seed:null|integer}`. Practice: every hand starts with fresh stacks, 2.1
to 10,000 BB. Tournament: chips carry over until one player has them all, 10 to 1,000 BB, then a new one starts.
`rising`: blinds go up every 8 hands. `top3`: 50/30/20 % and the solver values prize money instead of chips.
Pause between actions: relaxed 1500 ms, normal 700, fast 150, max 0.

### 4.4 History files

`history\<date>_<time>_<8 hex>.jsonl`, one JSON object per line: `kind` = `session` (first line: settings, seed, `part`),
`decision`, `hand`, `event`, `note`, `end` (last line: totals, times, checks). At 100 MB the session goes on in
`…-2.jsonl`, `…-3.jsonl` and so on, each beginning with a `session` line. All files together stay below 300 MB; the oldest
are removed first, and only files with such names. A line is written whole or not at all. What cannot be written waits in
memory and is tried again every 5 s; beyond 5 MB the oldest waiting lines are given up and a `note` says so. A file that
another program holds does not hold up the files of later sessions. In the file of a bot platform an `event` of a later
connection test can stand behind the `end`.

### 4.5 Interfaces between the core and the shell

```js
const { Solver, SolverError } = require('./solver.js')
new Solver({ exe, sha256, build, slots })            // slots default: logical processors - 1, 1..10
await solver.verify()                                // {ok, code, text}; hash of the program file
await solver.selfTest()                              // {ok, ms, text}; one spot with a known exact answer
solver.decide({ id, wire, signal, deadline })        // deadline: performance.now() time. -> {reply, waitMs, solveMs}
solver.killAll()                                     // ends every question of a game; a running self test goes on
solver.status()                                      // {status:"starting"|"ready"|"missing"|"blocked"|"failed", text, version, build, busy, queued, slots}
solver.on('status', fn)

const { History } = require('./history.js')
new History({ dir, build })                          // JSON lines under history/, size-limited
history.recent({ table, limit }); history.hands({ limit }); history.seatStats()
history.exportCsv(); history.exportJson(extra, now)  // strings / objects for download, the newest 20,000 decisions; now: totals of a session that still goes on
history.problem                                      // sentence when files cannot be written, else null; play goes on
await history.flush()                                // everything so far is on the disk (or has failed)

const { Session, defaults, validateConfig } = require('./session.js')
const s = new Session({ solver, history })
s.start(config); s.pause(code, text); s.resume(); s.stop(); s.emergency(source); s.reset()
s.hold(table); s.release(table); s.setSpeed(speed)   // all throw UserError {code, message} when not possible now
s.view()                                             // {session, tables} as in section 6
s.summary()                                          // {totals, playedMs, decisionTimes, audited} of the whole session: "summary" of the download, last line of the file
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
`resume`, `release`, `check/run`, `study/start`, `platform/test`, `platform/connect`): nothing starts behind the user's back.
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
  "solver": {"status","text","version":"5.39","build","busy","queued","slots"},
  "performance": {
    "cpu":{"percent","name","threads"}, "memory":{"percent","usedMB","totalMB","appMB"},
    "gpu":{"available":true,"name","percent","memoryUsedMB","memoryTotalMB","temperatureC"} | {"available":false,"text"},
    "latency":{"count","last","p50","p95","max","over","limit":1500},
    "series":{"everyMs":2000,"cpu":[…≤150],"memory":[…],"gpu":[…|null],"p50":[…|null],"p95":[…|null]} },
  "tables":[ {
    "id":1, "status":"waiting|dealing|thinking|acting|result|held|paused|stopped", "text":"BTN is thinking",
    "held":{"code","text","canRetry":true}|null,
    "hand":12, "street":"preflop|flop|turn|river", "board":[…], "pot":455, "sb":50, "bb":100, "ante":10,
    "dealer":3, "actor":4|-1,
    "seats":[ {"seat":0,"position":"UTG","stack":2400,"bet":0,"total":10,"folded":false,"allIn":false,"out":false,"cards":[12,25],"last":{"type","amount"}|null} ],
    "decision": {"id","seat","position","street","cards":[…],"board":[…],"type":"fold|check|call|raise","amount","paid","allIn",
                 "ms","solverMs","waitMs","samples","exact","close","evUnit":"bb"|"prize","ev",
                 "choices":[{"type","amount","ev","chosen"}]} | null,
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
  "settings": {"last":{…config…},"showCards":true} }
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

Release files: `EightMax-Workbench-0.37.0-M6.12-Setup.exe`, `EightMax-Workbench-0.37.0-M6.12-portable.zip`,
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
