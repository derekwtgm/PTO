# 0.37.0 Milestone 6.3 - test expectation changes

Every expectation that changed in Milestone 6.3, why, and what still holds. No test was disabled or skipped. One minimum was lowered:
the cash hands a ten-table run shorter than 30 minutes must complete, which came from a fallback inconsistent with the other table
counts (below, with the evidence). No acceptance limit changed (memory: growth <= 25 % of the first third + 64 MB and slope < 2 MB/min over the second half,
judged when the run lasts at least 10 minutes; the press interlock, the emergency stop, process ownership and the rule that a rejected
or uncertain press is never repeated are unchanged and tested).

## Behaviour changes of Milestone 6.3 that older tests observe

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/release-035.test.cjs` (dealer: stale clicks, illegal controls and bad wagers change nothing) | a refused window action changes nothing at all: same revision, no new frame | with the frame stamp (the default) a refused window action is SHOWN: the stamp's refusal count moves, so the dealer draws the next revision; the game itself is checked to be unchanged (hand, actor, street, pot, current bet, stacks, legal controls), and the journal is read back from the frame (count, control, amount, refusals). Without the stamp (`frameStamp: false`) the old expectation is checked exactly as before: same revision, no frame, no stamp drawn | the frame stamp's journal is how a refused press is told from a press that never arrived (Milestone 6.2 open item 3). The refusal changes what the window shows (a status line), never the game |
| `tests/fixture-dealer-0362m40.test.cjs` (one-hero mode: no controls for a dealer-played seat) | the frame equals the controlled render without controls everywhere except the status strip (bottom 30 rows) | the same comparison, excluding also the frame stamp rows at the top (`max(6, 1.8 %` of the height`)`) | the frame stamp is drawn at the top edge of every frame; it differs from the reference render by design, like the status strip. The controls region the test protects is compared pixel for pixel as before |
| `tests/negative-0362m3.test.cjs` (a stale action is refused before any click) | the table was changed by a press in the window between the decision and the click | the table changes from its own side between the decision and the click (the action clock acts for the seat, as a table's timer would); the stale decision is still refused before any click, and a fresh decision is made and confirmed | a press in the window that the Workbench did not send now moves the window's action journal, which is a different case (an unaccounted input); it has its own new test in the same file: the table pauses for review before any further input, nothing is played until Resume, and the input is reported once |
| `tests/memory-roles-0370m61.test.cjs` (judged from 10 minutes of samples) | a process whose own samples spanned 594,000 ms was not judged (`span 594000 ms`) | the RUN decides: a run of at least 10 minutes judges every process present for the whole sampled run, so that process is judged; a process present for part of the run (400 of 600 s) and every process of a 9-minute run are named as not judged, with the span | Milestone 6.2 open item 2: under the 6.1 rule a process was judged only when its sampler happened to span 600,000 ms (six processes judged in one run, none in another). The new rule judges MORE processes, never fewer; replayed on 167 saved 6.2 raw sample files it judges 1,095 process series instead of 776 and turns ten runs from pass to fail, none from fail to pass |
| `tests/lifecycle-host-fixture.cjs` (the fake host of the lifecycle tests) | answers `/api/capture/frame` (PNG) | also answers `POST /api/capture/raw` as the 6.3 host does (raw pixels, region, `waitChange`), only when a test opts in (`raw: true`) | a fixture extension, not a changed expectation: tests that do not opt in see exactly the old host |

## A newer release record and a later rebuild of the capture tool

Milestone 6.3 rebuilt the desktop host and the capture tool `EightMaxCapture.exe` on Windows: both compile
`desktop/CaptureService.cs`, which gained the raw frame route. The capture tool had not been rebuilt since Milestone 4.0, so the release
tests of Milestones 6, 6.1 and 6.2 met, for the first time, a later rebuild of an executable that THEIR milestone did not rebuild.

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/release-0370m62.test.cjs`, `tests/release-0370m61.test.cjs`, `tests/release-0370m6.test.cjs` (release record) | an executable the milestone did not rebuild is on disk with the milestone's recorded hash; an executable with a later rebuild must be one the milestone rebuilt | an executable the milestone did not rebuild but a later milestone did (the capture tool): the later rebuild replaced exactly the binary the milestone recorded, the milestone's record marks it as not rebuilt, and that binary is the previous milestone's (unchanged in that milestone) | the chain stays exact: each binary is replaced only by a recorded Windows rebuild of the very binary the earlier release shipped, and `tests/release-0370m63.test.cjs` checks the 6.3 rebuild itself (CI build record, sources on disk, file versions) |
| `tests/release-0370m62.test.cjs`, `tests/release-0370m61.test.cjs` (the rebuild chain) | the set of later rebuilds is exactly the three executables the next milestone rebuilt | those three were first rebuilt by the next milestone (named), any other later rebuild was made by a later milestone (not the next one), and every later rebuild replaced exactly the binary the milestone recorded | as above: a later milestone (6.3) rebuilt a fourth executable |
| `tests/release-0370m62.test.cjs` (versions) | assembly `0.37.0.8`, `0.37.0-m6.2`; READ-ME-FIRST / CHANGELOG start with Milestone 6.2 | assembly `0.37.0.8` or `0.37.0.9`, `0.37.0-m6.N` (N = 2..9), first entry Milestone 6.N; the driver (`0.37.0-m6.2`) and the test table are checked unchanged | the application version stays 0.37.0; the host of a later 0.37.0 milestone has a later build number |
| `tests/release-0370m62.test.cjs`, `tests/release-0370m61.test.cjs`, `tests/release-0370m6.test.cjs` (Milestone 3.1 record list) | at most one newer record before the milestone's own | several newer records, newest first (`release-0370-m63.json`, `release-0370-m62.json`, ...) | the Milestone 3.1 identity check must read the newest record |
| `tests/release-chain.cjs` | order ends with `release-0370-m62.json` | order ends with `release-0370-m63.json` | a new release record |
| `tools/m6-0370-tests.cjs`, `tools/m61-0370-tests.cjs`, `tools/m62-0370-tests.cjs` startup check "every executable is the one recorded" | read the newest record up to `release-0370-m62.json` (the Milestone 6.2 runner: its own record only) | read the newest record present (`release-0370-m63.json`) | the earlier launchers still ship and must keep working in the Milestone 6.3 package |
| `windows/Test-Milestone31.ps1` (release record list) | `release-0370-m62.json` first | `release-0370-m63.json` first | as above |

## Checks that read only part of a record, and a reconciliation that took an earlier action (defects of the acceptance harness)

| Check | Old behaviour | New behaviour | Why |
|---|---|---|---|
| `tools/cross-check-0370m6.cjs` (the oracle cross-check behind "no missed state transition" and "no incorrect action" in `tools/gameplay-acceptance-0362m3.cjs`) | matched the dealer's accepted actions against the table's own log, which the Workbench bounds at the newest 3,000 entries | matches them against the WHOLE log: the entries the table let go (every harness table keeps a compact copy as they go: time, hand, seat, street, status, outcome, input class, the action sent and intended) and then the table's own. Entries the table let go that were not kept are a gap: the dealer's actions in it are counted as missed transitions exactly as before. Each report states `actionLog` (let go, kept, gap, longest log read) | development run 47888449702, `m63-c6-1x60`: one window lived 51 minutes and logged 3,126 actions (3,123 confirmed); the check read only the newest 3,000 and reported `[126, 0]`. The check now reads more, never less; nothing it compares and no limit changed. `tests/cross-check-0370m6.test.cjs` is unchanged and passes |
| `tools/gameplay-acceptance-0362m3.cjs` (input-status counts per table, misdirected-press count, test-stop count, fault-effect reconciliation) | read the table's own log | read the whole log as above | the same bound; these counts covered only the newest 3,000 entries of a long-lived window |
| `tools/cross-check-0370m6.cjs` (the dealer's record, the same checks) | read the dealer's accepted actions as the full oracle summary returned them: the newest 5,000 of a window | read the WHOLE record: the test tables keep what their dealers let go (`src/fixture-dealer.js` `keepDropped`; `tools/test-table-035.cjs`, `tests/lifecycle-host-fixture.cjs`). Records let go and not kept are a gap: the Workbench's confirmed actions in it are counted as confirmed but not applied. Each report states `dealerRecord` (let go, kept, gap, longest record read) | a table that plays for more than about 80 minutes accepts more than 5,000 actions (development run 47893586525, m63-c6-1x120: 3,000 confirmed against 5,000 accepted, both records cut) |
| `tools/cross-check-0370m6.cjs` `appliedEventFor` (did the simulator apply an action left unconfirmed? behind "no operation classified rejected that the simulator applied" and the 6.3 check of the late journal evidence) | the first simulator action of the same hand, seat, street and type recorded at or after the driver's reply; with no reply (no press time) any such action, also one applied before the decision | also applied AFTER the frame the decision read (its revision); without that revision (an older record) unchanged | final run 47913764494, c6-1x10: a raise cut by the injected host outage before its press was matched with the same seat's earlier raise on that street (revision 455; the reading was at 459), and the late-evidence check failed although the evidence (not applied) was right |

## New checks (Milestone 6.3)

- `tests/release-0370m63.test.cjs`: the release record, the Windows build record and its source hashes, the two rebuilt executables
  (host 0.37.0.9 / `0.37.0-m6.3`, capture tool 0.35.0.0 / 0.35.0), the driver and the test table unchanged, the engine unchanged, the
  capture / confirmation / memory-judgement changes the record states and the code has, host connections unchanged, documents.
- `tests/m63-runner-0370.test.cjs`: the 6.3 runner and launcher (modes P, R, S and V; options H, J, K, L and M unchanged).
- `tests/confirmation-journal-0370m63.test.cjs`: the journal confirms a press after its hand has ended, tells a refused press from one
  that never arrived, pauses on an input the Workbench did not send, late evidence (applied / not applied); nothing is repeated.
- `tests/memory-judgement-0370m63.test.cjs`: the same windows for every process and both samplers, signed growth, trims, private bytes,
  a reused process id, the unchanged limits.
- `tests/raw-transport-0370m63.test.cjs`: raw frames over chunked replies, connections cut at every point, inconsistent replies,
  refusals, aborts and timeouts; a released pooled frame is detached.
- `tests/action-log-0370m63.test.cjs`: the Workbench keeps a table's newest log entries (3,000, unchanged), counts and hands on those it
  lets go (oldest first; a failing observer changes nothing); the cross-check of the Windows case (3,126 actions, 3,000 kept) finds nothing
  missed with the kept entries and exactly 126 without them (a gap never passes); inside the kept entries an applied action the Workbench
  did not confirm is still found and a flagged one is set against it; a simulated one-table cash run with `--log-keep 40` passes every check.
- `tests/dealer-record-0370m63.test.cjs`: the simulator's dealer keeps a window's newest 5,000 accepted actions and 2,000 clock actions
  (unchanged) and counts what it lets go; with `keepDropped` (the test tables) the full summary returns the whole record, oldest first, and
  the short summary is unchanged; the cross-check of a 5,600-action window finds nothing missed with the kept records and 600 actions
  confirmed but not applied without them (a gap never passes); `--dealer-keep` accepts 20 to 4999 only; a simulated one-table cash run
  with `--dealer-keep 30 --log-keep 40` passes every check (the same run with the records not kept fails `no missed state transition`).
- `src/fixture-dealer.js` (the dealer of the test tables): `summary()` also reports `acceptedDropped` and `timeoutsDropped`, and
  `acceptedKept` / `timeoutsKept` when the owner keeps what the dealer lets go (`keepDropped`); `summary(true).accepted` is then the
  whole record. `tools/test-table-035.cjs` and `tests/lifecycle-host-fixture.cjs` (the simulated host) keep it; a test can turn the
  simulated host's keeping off (`keepDropped: false`). Every earlier expectation of these summaries is unchanged.
- `tests/cross-check-0370m6.test.cjs`: a new test with the sequence of final run 47913764494 (hand 23: seat 3 raised to 1,750 on the
  turn at revision 455, acted again at 459, the press cut by the host outage): the earlier raise is not taken for the cut press; the
  press's own action after the reading would be; a record without the reading revision is matched as before; a known press time still
  applies. The earlier reconciliation tests are unchanged.
- `tests/m63-runner-0370.test.cjs`: the time limit of one gameplay run - a run planned for longer than the part limit (45 minutes,
  unchanged) gets 1.25 times its planned minutes plus 15 (option R 165 minutes, S 90, K 53); every shorter run keeps 45 minutes; a run
  stopped by its limit is never a pass. Found by final run 47913764494 (option R stopped after 45 of its 120 minutes). No check changed.
- `tests/m63-runner-0370.test.cjs`, `tools/m63-0370-tests.cjs`: the minimum cash hands of a **ten-table** run. Ten tables had no entry
  in the table of minimums and took the fallback, the one-table rate times ten (4 hands per table per 10 minutes): option P's 5-minute
  ten-table cash runs were asked for 20 hands, while five and eight tables are asked for 5 and 7. Final run 47927965823 (option P):
  both ten-table cash runs failed only that check, with 19 (6-max) and 12 (8-max) hands, every other check passed; with the same one
  mouse, five and eight tables completed 19 and 19 hands (6-max), 17 and 15 (8-max). Ten tables now have the eight-table minimum (40
  hands per 30 minutes, scaled down for a shorter run): 7 in 5 minutes, 20 in 15, 40 from 30 minutes up as before. **This lowers the
  ten-table minimum for runs shorter than 30 minutes** (5 minutes: 20 to 7; 15 minutes: 40 to 20). The check, the minimums for 1, 2, 5
  and 8 tables (options H, J, K, L, M and the CI matrix) and the fallback are unchanged; only option P plays ten cash tables for less
  than 30 minutes. Also: `tools/capacity-0370m63.cjs` names each run's table format in the capacity comparison (it printed the
  report's own format name); measurement only.
- `tests/fixture-buffers-0370m63.test.cjs` (with `tests/stand-in-table-window-0370m63.cjs`): the simulator fixture's memory when a table
  window is replaced. Found by PC run L of 10 December 2026 (ZIP `2883bf3f...5bd6` on the target computer): the one-table tournament run
  failed only the memory check of the simulator fixture process, +14.6 MB (allowed 77.3) but 3.893 MB/min over the second half (limit
  2). Its working set rose by about 3 MB with every new table window and fell only at a full garbage collection. A reopened window's
  dealer now takes over the closed dealer's frame buffers (`src/fixture-dealer.js` `adoptFrameBuffers`: only from a closed dealer, the
  frames byte-identical to a new dealer's, a buffer of another size replaced, never drawn into; eight windows in a row draw into the same
  buffers), and `tools/test-table-035.cjs` closes each window's oracle file when the window's process has closed (a later record is
  appended). The stand-in window speaks the window's protocol without opening a window, so the test runs the real fixture process on
  every system (`--exe FILE.cjs`, tests only; the open-file checks read `/proc` and run on Linux). No expectation changed; the memory
  limits are unchanged. On the code before the repair all five tests fail.
- `tests/capture-scenarios-0370m63.test.cjs`: whole gameplay scenarios with every fault (eliminations, seat changes, side pots, hand
  transitions, interrupted captures), the frame stamp on every frame, no frame leaked; once with the Milestone 6.2 PNG transport.
