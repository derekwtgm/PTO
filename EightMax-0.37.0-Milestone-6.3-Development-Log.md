# EightMax Test Workbench 0.37.0 Milestone 6.3: development log

This log is the checkpoint of Milestone 6.3. Each entry says what was done, where the evidence is and what comes next, so the work can
resume from the branch alone. Results are reported only when a run has produced them.

Starting point: branch `workbench-0370-milestone-6.2` at `d8c0b91b`. The Milestone 6.2 release ZIP (release candidate 2,
`EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip`, SHA-256 `2cc004723445d39b213f8c5c816a3f29ac9a0cc112e8aeca4366cc6be45aefed`)
is the "before" of every comparison. The EightMax 5.1 engine (`native/mwcli.exe`, SHA-256 `b3e675bf…2f72`) is not changed.

## Open items carried from Milestone 6.2 (EightMax-0.37.0-Milestone-6.2-Validation.md)

1. One-table 10-minute memory slope. 3 of 10 one-table 10-minute runs failed in each final run (RC1 and RC2). The decomposition
   (sections 4.5–4.8 of the 6.2 report) gave three parts: V8's committed heap, captured frames in flight (external memory swings
   of 27–58 MB between 5-second samples) and the working-set "rest". The rest contains a Windows trim of every process 2–5 minutes
   into the run, which then refills through the judged half.
2. Inconsistent memory measurement. The system sampler judges a process only if its samples span 600,000 ms. A 10-minute run reaches
   that by chance, so it judged six processes in one RC2 run and none in RC1's final run. The two samplers of the harness's working
   set gave 1.587 and 2.676 MB/min for the same minutes. Negative growth is printed as `+-29.8 MB`.
3. Applied but not confirmable. A press that ends a hand can be applied by the simulator but not confirmed before the next hand
   appears. The table is then paused for review, nothing is repeated, and the run fails its pause check.
4. 3840 × 2160 at 125 %. Never run: not on the target PC, and not on the hosted runner, whose display offers at most 1920 × 1080.

## Plan

| priority | change | state |
|---|---|---|
| P1 | Captured frames as raw pixels: a new host route returns the window's pixels (no PNG, no base64, no JSON), read by the Node client into a reusable buffer pool. Frames that are kept are reference-counted, and a released buffer is detached, so a stale reference fails loudly instead of reading another frame. | in the release; final run: every frame back in the pool in 65 of 65 gameplay runs, 0 fallbacks to PNG |
| P1 | The simulator reuses its render and PNG buffers. | in the release (checkpoint 1) |
| P1 | Memory judgement: the same run window for every process and both samplers (judged when the run is at least 10 minutes), the sampler cadence corrected, signed growth figures, the slope's standard error and the trim reported. Limits unchanged. | in the release; final run: every judged process within the unchanged limits, one-table 10-minute harness slopes −1.749 to 0.475 MB/min |
| P1 | Working-set trim probe on the runner (CI only). | round 0 |
| P2 | One request that waits on the host until the status strip changes, then returns the whole frame. An action journal drawn by the simulator (the last action accepted from the window: count, hand, type, amount) confirms a press after the hand has moved on and detects an input the Workbench did not account for. An outcome that is still uncertain keeps the safe pause. | in the release; final run: 2 actions confirmed by the journal after their hand had ended, 0 disagreements; every uncertain press paused its table and was not repeated |
| P3 | A second revision stamp at the top of the frame, so a frame combined from two renders is refused. Scenario tests for seat changes, hand transitions, eliminations, side pots and interrupted captures. | in the release; final run: three frames combined from two renders (torn: P's five-table tournament 8-max run, c8-1x120, t6-8x30) and one damaged stamp (t6-8x30) refused, 0 missing, 0 reconstruction failures |
| P4 | 1, 2, 5, 8 and 10 tables; tournament and cash; six- and eight-max; CPU, RAM, latency and errors; endurance. | rounds 0 to 2 and the final run: P 20 of 20 runs (ten-table cash minimum lowered, checkpoint 11), R, S and the two 120-minute cash runs passed |
| P5 | Regression suites, a 6.2 comparison, a 3840 × 2160 / 125 % attempt through a virtual display driver, the release, reports and checksums. | final run 47951355570: 44 of 45 jobs at the first attempt, launcher V at its second; the runs on your PC: not run |

## Rounds

### Round 0: baseline on the Milestone 6.2 ZIP (workflow `windows-0370-m63-dev.yml`, request `dev-request-0370m63.json`)

- One table, 20 and 60 minutes, tournament 8-max and cash 6-max (memory).
- 10 tables, 30 minutes, tournament 8-max and cash 6-max (capacity).
- Trim probe (`m370m63-ci/trim-probe-0370m63.ps1`): probe processes that hold memory in known ways, two of them started 120 s later.
- 4K attempt (`m370m63-ci/display-4k-0370m63.ps1`): the runner's own display first, then the Amyuni usbmmidd_v2 virtual display. If
  3840 × 2160 at 125 % is measured, two 10-minute gameplay runs are played on that desktop.
- Results: branches `m63-0370-results/<run id>-*`.

#### Round 0 results (run 47875774403, tree rc2; the two 60-minute jobs were still running when round 1 was requested)

| workload | verdict | harness working set: growth / slope (MB, MB/min) | harness private bytes: growth / slope |
|---|---|---|---|
| rc2-t8-1x20 | PASS | −12.4 / 0.696 | +10.1 / 0.171 |
| rc2-c6-1x20 | PASS | −6.5 / 0.103 | +15.3 / 0.659 |
| rc2-t8-10x30 | WARNING (one unconfirmed action kept as evidence) | +4.1 / 0.729 | +22.6 / 0.777 |
| rc2-c6-10x30 | PASS | +1.7 / 0.648 | +23.9 / 0.767 |

Growth and slope above are the Milestone 6.3 judgement (same run window for every process); the 6.2 judgement gives the same verdicts on
these runs. Every judged process passed; the working set of 52 of 73 process series shows a Windows trim.

- Trim probe: Windows trims the untouched pages of every process gradually between about minute 2 and minute 8, whatever the process's
  age; a process that then touches its memory again refills, which gives a positive second-half slope with negative growth. The 6.3
  judgement reports the trim and the private bytes beside the working set; the limits are unchanged and still apply to the working set.
- 4K: **not achieved.** The runner display (Microsoft Hyper-V Video) offers at most 1920 × 1080; 3840 × 2160 was refused
  (DISP_CHANGE_BADMODE). 125 % scaling was set. The script's success test was wrong (a log line returned from a function made the
  result look true), so it reported success and never tried the virtual display driver. The gameplay runs therefore ran at 1024 × 768
  at 125 %: the cash run passed; in the two-table run the second table did not fit on that desktop and its clicks were refused as
  outside the desktop (safety refusal, nothing pressed). Fixed in the script for round 1; these runs are not 4K evidence.

#### Milestone 6.3 judgement replayed on the Milestone 6.2 samples

All 167 saved raw sample files of 6.2 runs of at least 9 minutes were judged again with the 6.3 judgement: 1,095 judged process
series instead of 776. Ten runs change from pass to fail and none from fail to pass: the 6.2 judgement skipped processes whose samples
did not happen to span 600,000 ms. Every working-set failure of a simulator or host process shows a Windows trim, and their private
bytes are flat; the harness's private bytes grow 2–5 MB/min in 33 series, which is the committed growth the repairs below address.

### Development checkpoint 1 (source tree, not yet a release)

- `tools/resource-sampler-040.cjs`: the system sampler keeps a fixed cadence and stamps each sample with the time its processes were
  read; growth and slope are taken over the run's own windows (time-weighted means), a process present through the run is judged over
  the same windows as the others, a reused process id is a second process; trims and private bytes are reported. Limits unchanged.
- `src/raw-capture.js`, `src/frame-pool.js`, `desktop/CaptureService.cs`, `desktop/DesktopHost.cs`: `POST /api/capture/raw`
  (EMR1 frames: header, metadata, RGBA pixels; the host's pixel buffers are pooled) with `waitChange`: the host captures until the
  status strip's checksum changes, then returns that frame. The Node client reads frames into a reference-counted pool; a released
  frame is detached. The host's checksum (C#) and the client's (JS) agree on 24 rectangles of 6 frame sizes (Mono harness).
- `src/frame-stamp.js`, `src/fixture-dealer.js`, `src/simulator-controls.js`: the simulator draws a frame stamp at the top edge (the
  revision, and a journal of the window actions it accepted and refused). A capture whose top and bottom revisions differ is refused as
  torn. A press that ends a hand is confirmed from the journal after the next hand is on the screen; a refused press, a duplicate and a
  different action are told apart; an input the Workbench did not send pauses the table; nothing is repeated. Tables narrower than
  540 px carry no stamp and keep the 6.2 behaviour.
- Linux suite: 1,439 tests, 23 failures: 20 release-integrity checks that fail on any development tree (versions, manifest,
  START.html record; they are re-run on the packaged ZIP), one environment failure (no window manager), and two tests that time out
  only under full-suite load and pass when run alone (the Mono host's busy-slot test; the QA client's acknowledgement timeout, after
  which that API client re-sends with the same idempotency key by design).

### Round 1 (request `dev-request-0370m63.json`, round 1)

The m63 tree (6.2 ZIP + `m370m63-overlay/`, host rebuilt) beside rc2 on the same day: build; 35 targeted tests; one-table memory
(four 10-minute runs per format on m63, two on rc2, one per format on m63 with the 6.2 PNG transport, 20 and 60 minutes on m63);
10 tables for 30 minutes; 125 % at 1920 × 1080; the 4K attempt with the virtual display driver.

#### Round 1 results so far (run 47888449702; the 20- and 60-minute runs, 10 tables, 125 % and the 4K attempt were still running)

Build: `EightMaxWorkbench.exe` rebuilt (file version 0.37.0.9); the other executables unchanged. Targeted tests on Windows (m63 tree):
257 tests, 254 passed, 0 failed, 3 skipped.

One table, 10 minutes, every fault kind (memory judged with the 6.3 judgement for both trees, limits unchanged):

| tree | runs | memory verdict | harness working-set slope (MB/min) | harness external memory p5–p95 (MB) | confirmation p95 (ms) | confirmed actions / min |
|---|---|---|---|---|---|---|
| m63 (raw frames) tournament 8-max | 4 | 4 pass | −0.38 … −0.16 | 23.5–25.8 | 52.8–54.5 | 53.9–54.3 |
| m63 (raw frames) cash 6-max | 4 | 4 pass | −0.19 … 0.35 | 30.4–32.6 | 53.6–56.2 | 60.2–61.1 |
| m63 with `--capture png` tournament 8-max | 1 | pass | −1.15 | 20.4–44.4 | 146 | 51.9 |
| m63 with `--capture png` cash 6-max | 1 | **fail** (harness 2.57 MB/min) | 2.57 | 27.2–51.2 | 146 | 58.4 |
| rc2 (6.2 ZIP) tournament 8-max | 2 | 1 pass, **1 fail** (harness 2.31, simulator fixture 2.33 MB/min) | −0.65, 2.31 | 20.4–48.2 | 140–146 | 51.5–52.6 |
| rc2 (6.2 ZIP) cash 6-max | 2 | 2 pass | 0.55, 0.80 | 27.2–51.2 | 139–148 | 57.7–58.1 |

- The failing rc2 run passed under the 6.2 judgement only because its samples spanned 598,277 ms (< 600,000 ms), so the 6.2 judgement
  skipped every process: the inconsistent measurement of open item 2.
- With the 6.2 transport (PNG) the 6.3 tree fails the same way as rc2, with raw frames none of eight runs fails: the slope came from the
  captured frames in flight (external memory swinging by 24 MB between samples), which the raw route and the frame pool hold flat
  (swing about 2 MB). Harness private bytes still rise 0.6–1.1 MB/min over 10 minutes (the 20- and 60-minute runs show whether they level).
- Confirmations: 2 presses that ended a hand were confirmed from the journal after the next hand was on the screen (6.2 would have
  paused the table). No state/journal disagreement, no unaccounted input, no torn or damaged stamp in any run. Every action that stayed
  unconfirmed was caused by an injected fault (the window minimised during the confirmation, or the host outage cutting the click's
  reply) and paused the table for review as before; the simulator's record shows the host-outage press applied.

### Development checkpoint 2

- `src/simulator-controls.js`: late journal evidence. An action left unconfirmed without a journal verdict (no frame in time) gets the
  journal of the first stamped frame of the same window read afterwards (before any further input): applied or not applied (or
  refused, duplicate, a different action, unclear, another window). It is added to the action's entry, its unconfirmed-input record and,
  if applied, to the action history (marked late). The outcome class, the safety pause and the no-repeat rule are unchanged.
- `tools/gameplay-acceptance-0362m3.cjs`: every run checks that every captured frame went back to the frame pool after the tables were
  stopped; the late evidence is compared with the simulator's own record (a disagreement fails the run).
- New tests: `tests/raw-transport-0370m63.test.cjs` (6: chunked replies, connections cut at every point, inconsistent replies,
  refusals, aborts and timeouts, detached released frames), `tests/capture-scenarios-0370m63.test.cjs` (3 gameplay scenarios with every
  fault: tournament 6-max eliminations, cash 8-max seat changes and side pots on two tables, the PNG transport) and a seventh
  `confirmation-journal-0370m63` test (late evidence: applied and not applied). Linux: 90 of 90 in the ten related test files, 3 of 3
  scenarios.

### Round 2 (request `dev-request-0370m63.json`, round 2)

The m63 tree with checkpoint 2: build; the round 1 targeted list plus the two new test files; capacity at 1, 2, 5, 8 and 10 tables for
tournament 6-max, tournament 8-max, cash 6-max and cash 8-max (15 minutes each, every fault kind); endurance: one table for 120 minutes
(tournament 8-max, cash 6-max) and five tables for 90 minutes (tournament 6-max, cash 8-max).

#### Round 1 final results (run 47888449702, complete)

| run (one table unless stated) | verdict | confirmed actions | confirmation p95 (ms) | harness working set growth (MB) / slope (MB/min) | harness private bytes growth (MB) / slope (MB/min) |
|---|---|---|---|---|---|
| m63 tournament 8-max, 20 min | pass | 1,111 | 53.1 | −10.9 / 0.314 | 7.1 / 0.549 |
| m63 cash 6-max, 20 min | pass | 1,228 | 53.5 | −14.6 / −0.192 | 8.6 / 0.089 |
| m63 tournament 8-max, 60 min | pass | 3,437 | 54.7 | −1.3 / −0.085 | 8.7 / −0.017 |
| m63 cash 6-max, 60 min | **fail** (one check, see checkpoint 4); memory within the limits | 3,648 | 55.0 | 3.5 / 0.374 | 13.2 / 0.366 |
| m63 cash 6-max at 125 %, 10 min | pass | 604 | 54.5 | −29.7 / −0.097 | 8.1 / 0.837 |
| m63 tournament 8-max, two tables at 125 %, 10 min | pass | 359 | 52.0 | −18.0 / −0.033 | 10.8 / 0.812 |
| m63 cash 6-max, ten tables, 30 min | pass | 2,508 | 52.3 | −0.9 / 0.548 | 18.5 / 0.565 |
| m63 tournament 8-max, ten tables, 30 min | pass with one warning | 2,511 | 53.8 | −0.8 / 0.220 | 14.9 / 0.383 |

Round 0 (the 6.2 ZIP, same runner image) for comparison: tournament 8-max 20 min −12.4 / 0.696 and 60 min −0.3 / 0.076; cash 6-max
20 min −6.5 / 0.103 and 60 min 7.8 / 0.481; confirmation p95 134–154 ms; ten tables 8.2–8.3 confirmed actions per table per minute.

- The harness's private bytes, which rose 0.6–1.1 MB/min over 10 minutes, level off: 0.09–0.55 MB/min over 20 minutes and −0.02 to
  0.37 MB/min over 60 minutes (limits unchanged: 2 MB/min). The working set slope is below 0.4 MB/min in every 20- and 60-minute run.
- The warning of the ten-table tournament run: the injected close-and-reopen fault closed a table window 0.3 s after a press was sent
  (`target-lost`). The action stayed unconfirmed, the table paused for review, nothing was repeated, and the simulator's record shows
  the call applied. Expected by design; reported, not hidden. (The warning of the 6.2 ten-table run in round 0 is the other kind: a press
  that ended a hand, applied but not confirmable before the next hand, "hand changed (18 -> 19) with no record of the action".)
- The 4K attempt (CI hosted runner with a virtual display driver; NOT the target PC): the Hyper-V display offers no 3840 × 2160 mode
  (`DISP_CHANGE_BADMODE`), the virtual display driver does (3840 × 2160 set, 125 % set, 120 DPI). On it: cash 6-max one table 10 min
  pass (628 confirmed), tournament 8-max two tables 10 min pass (360 confirmed). Two actions of the cash run stayed unconfirmed, both
  during injected faults (close-and-reopen `target-lost`; no reliable reading within 4 s after the reopen) and both paused the table.

#### Round 2 results: capacity (run 47893586525; 15 minutes each, every fault kind, m63 tree)

| format | tables | verdict | confirmed actions | per table per min | confirmation p95 (ms) | action p95 (ms) | system CPU mean / p95 (%) | peak working set, all table windows / harness (MB) | harness growth (MB) / slope (MB/min) | lowest free RAM (MB of 16,379) | safety refusals | unconfirmed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| tournament 6-max | 1 | pass | 851 | 56.73 | 54.12 | 1904.69 | 6.9 / 26 | 52 / 157 | -20.7 / -1.478 | 13249 | 1 | 2 |
| tournament 6-max | 2 | pass | 531 | 17.68 | 53.06 | 4515.49 | 7.6 / 22 | 93 / 138 | -21.9 / -0.899 | 13237 | 3 | 1 |
| tournament 6-max | 5 | pass | 1268 | 16.87 | 52.78 | 5276.63 | 7.6 / 23 | 232 / 173 | -18.6 / 0.11 | 13130 | 9 | 0 |
| tournament 6-max | 8 | pass | 1242 | 10.25 | 52.78 | 7672.86 | 9 / 25 | 359 / 201 | -15.8 / 0.334 | 12986 | 36 | 0 |
| tournament 6-max | 10 | pass | 1254 | 8.26 | 54.48 | 8206.65 | 10.6 / 31 | 446 / 221 | -9.6 / 0.66 | 12985 | 98 | 0 |
| tournament 8-max | 1 | pass | 831 | 55.34 | 51.72 | 1883.88 | 4.9 / 20 | 48 / 123 | -16.1 / -0.194 | 13240 | 0 | 3 |
| tournament 8-max | 2 | pass | 520 | 17.31 | 53.65 | 4613.89 | 8.4 / 23 | 93 / 123 | -11.8 / -0.05 | 13262 | 2 | 2 |
| tournament 8-max | 5 | pass with one warning | 1257 | 16.7 | 54.66 | 5230.78 | 11.1 / 29 | 234 / 159 | -10.4 / -0.093 | 13121 | 10 | 1 |
| tournament 8-max | 8 | pass | 1234 | 10.22 | 54.19 | 7725.5 | 9.9 / 29 | 361 / 187 | -7.1 / 1.283 | 13058 | 30 | 0 |
| tournament 8-max | 10 | pass | 1251 | 8.27 | 53.98 | 8184.54 | 9.4 / 29 | 440 / 204 | -7.4 / 0.657 | 13018 | 98 | 0 |
| cash 6-max | 1 | pass | 921 | 61.4 | 53.7 | 1986.06 | 5.2 / 23 | 47 / 134 | -20.1 / -0.593 | 13318 | 0 | 2 |
| cash 6-max | 2 | pass | 527 | 17.55 | 51.92 | 4538.09 | 6.7 / 19 | 93 / 140 | -22.6 / 0.182 | 12792 | 4 | 1 |
| cash 6-max | 5 | pass | 1260 | 16.76 | 53.06 | 5992.97 | 7.4 / 22 | 233 / 172 | -15.6 / 0.978 | 13090 | 9 | 1 |
| cash 6-max | 8 | pass | 1249 | 10.35 | 52.3 | 7697.64 | 7.7 / 25 | 358 / 199 | -14.1 / 0.773 | 12706 | 37 | 2 |
| cash 6-max | 10 | pass | 1255 | 8.22 | 53.96 | 8225.26 | 10.9 / 26 | 445 / 218 | -11.1 / 0.993 | 12920 | 110 | 0 |
| cash 8-max | 1 | pass | 931 | 62.07 | 54.71 | 1986.59 | 4.4 / 13 | 48 / 120 | -11.4 / 0.337 | 13303 | 1 | 1 |
| cash 8-max | 2 | pass | 522 | 17.36 | 54.84 | 4653.56 | 7.6 / 20 | 93 / 126 | -13.8 / 0.532 | 13265 | 3 | 1 |
| cash 8-max | 5 | pass | 1246 | 16.54 | 54.36 | 5332.92 | 8.3 / 18 | 233 / 158 | -9.4 / 0.722 | 13183 | 7 | 2 |
| cash 8-max | 8 | pass | 1235 | 10.22 | 53.07 | 7766.26 | 8 / 25 | 358 / 181 | -4.8 / -0.411 | 13063 | 37 | 0 |
| cash 8-max | 10 | pass | 1250 | 8.19 | 52.32 | 8178.32 | 7.5 / 26 | 443 / 204 | -5.5 / 0.969 | 13028 | 112 | 1 |

- All 20 runs pass; one has a warning (tournament 8-max, five tables): the same close-and-reopen fault catching a press in flight as
  above (unconfirmed, paused, not repeated, applied according to the simulator).
- Confirmation p95 is 52–55 ms at every table count (6.2: 134–154 ms). The time from decision to confirmed action grows with the table
  count because all tables share one mouse (5–8 s p95 at 8–10 tables, as in 6.2); confirmed actions per table per minute fall from
  55–62 (one table) to 8.2–8.3 (ten tables); throughput in total stays about 1,250 confirmed actions per 15 minutes from five tables up.
- Memory by role (peak of all processes of the role together, from the raw samples): each table window about 44–52 MB (ten windows
  440–446 MB), the harness 120–157 MB with one table and 204–221 MB with ten, the desktop host 38–39 MB, the input driver 35 MB and the simulator
  fixture 49–79 MB.
- System CPU mean 4–11 % (p95 at most 31 %); lowest free memory 12,706 MB of 16,379 MB; harness memory within the limits in every run (slope
  at most 1.28 MB/min); every captured frame went back to the frame pool after the tables stopped; no torn frame, no fallback from the raw
  route, no state/journal disagreement and no unaccounted input in any run.
- Safety refusals grow with the table count (0–4 at one or two tables, 7–10 at five, 30–37 at eight, 98–112 at ten). A safety refusal
  is an action refused before anything was pressed. At eight and ten tables most are deadline misses (16–23 of 30–37 at eight tables,
  79–92 of 98–112 at ten; none at five or fewer): the action's decision deadline passed while it waited for the one mouse (scheduling
  delay p50 about 5.8 s at ten tables), so it was not sent; the simulator's own clock never ran out for the hero (0 hero timeouts). The
  rest were refused by the other checks before input. None was repeated. Ten tables for 30 minutes: 167–196 in 6.3 against 155–186 for
  the 6.2 ZIP in round 0, about the same rate.

#### Round 3 (run 47896621050): Windows build and targeted tests

`EightMaxWorkbench.exe` 0.37.0.9 (SHA-256 8c880ae4…543c) and the capture tool 0.35.0.0 (9ed2256c…9fd2) built; input driver and test
table unchanged from 6.2. Targeted tests on Windows: 289, 283 passed, 0 failed, 6 skipped.

### Development checkpoint 3: release adopted

The round 3 build, the 6.3 release record `release-0370-m63.json`, the release maker, release tests and documents were adopted; the
release ZIP (SHA-256 6017b9f1…6aea), its verification, build identity, overlay and the final workflow were committed (2d51bde1). The
final workflow did not start: two attempts (push run 47900285715 and manual run 47900343089) ended in `startup_failure` with GitHub's
"An unexpected error has occurred" annotation and no workflow message. The 6.2 workflow it was derived from started normally.

### Development checkpoint 4: a harness defect found by the 60-minute cash run

The 60-minute cash 6-max run failed one check, "no missed state transition", with `[126, 0]`: 126 actions applied by the table and not
found confirmed or flagged. Every one of them was confirmed: a simulator table keeps its newest 3,000 action-log entries (the 6.2 bound,
unchanged), the window had logged 3,126 entries, and the acceptance cross-check read only the kept part (3,126 − 3,000 = 126). The tables
were right; the harness was wrong for any window with more than 3,000 entries.

- `src/simulator-controls.js`: unchanged behaviour (still 3,000 entries); the table now counts the entries it lets go (`logDropped`,
  in its report) and can tell an observer each one as it goes (`onLogDrop`).
- `tools/cross-check-0370m6.cjs`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/gameplay-acceptance-0362m3.cjs`: the harness keeps a
  compact copy of every entry a table lets go (time, hand, seat, street, status, action, outcome, reason when it matters) and every
  check reads the whole log; a gap between what the table let go and what the harness kept is reported (`actionLog.gap`).
- New `tests/action-log-0370m63.test.cjs` (8 tests): bound and order; the 3,126-entry case gives 0 missed with the kept entries and
  exactly 126 without them; unconfirmed, flagged and wrong-type entries among the kept ones are still found; `--log-keep` (test option, 20
  to 2,999) makes a short run exercise the drop path end to end. Added to the 6.3 targeted list.
- Checked first that no acceptance threshold changed: the check, its tolerance (0) and the memory limits are unchanged.

### Development checkpoint 5: release ZIP with the harness repair

- Linux, complete suite on the source tree (this container): 1,487 tests, 1,413 passed, 1 failed, 73 skipped. The failure is the
  environment-only one known from 6.2: `windows-repairs-028` needs the `openbox` window manager, which this container does not have
  (`spawn openbox ENOENT`). The two browser tests need a short temporary path here (Chromium's socket path limit) and pass with one.
- Release ZIP re-packaged: SHA-256 3a093ce8c807a5ae45f9a5a74b5a80b179375bccc9b5ff6e855ff28b90fd0c6b (83,229,483 bytes, 1,771 entries);
  strict verification from a fresh extraction into a path with spaces passes (1,770 of 1,770 listed files, executables accounted for,
  `mwcli.exe` unchanged, no newer engine program). It replaces ZIP 6017b9f1…6aea, which never reached a Windows run.
- Overlay `m370m63-overlay/` refreshed (56 files: every file that differs from the 6.2 ZIP except the two executables rebuilt on
  Windows); build identity and ZIP verification updated.
- Final workflow retried with a shorter workflow name (217 characters before; the 6.2 workflow, which started normally, had 205) and a
  shorter step name; no job, step or check was removed.

### Final run 47904944269 on ZIP 3a093ce8…0c6b (cancelled at 20:37 UTC; every job that had ended passed)

The run started at 19:54 UTC. When it was cancelled, 22 of its 43 jobs had ended, all with success: plan, package (1,770 of 1,770
files), startup (115 passed, 0 failed, 5 skipped), profile, probe, dialog, full acceptance on the 6.2 ZIP (144 passed, 0 failed,
5 skipped; complete suite inside it 1,380 passed, 0 failed, 59 skipped), launcher I and H at 100 %, launcher J (two tables, 20
minutes, 0.712 MB/min), launcher L (one table, 10 minutes: tournament −0.206, cash −1.434 MB/min), launcher V (3840 × 2160 at 125 % on
the CI virtual display: three runs passed) and the sustained workloads t6-1x10, t6-2x10, t6-5x30, t6-8x30 (pass with one warning: a
press caught by the injected host outage, which the journal shows was not applied), t8-1x10, t8-2x10, t8-8x30, c6-1x10, c6-2x10 and
c8-2x10. The other 21 were cancelled. The results are on the branches `m63-0370-results/47904944269-*` and in the validation report
(section 7.5).

### Development checkpoint 6: the per-role figures of the capacity summary

Option L's summary of that run printed, for a one-table tournament, "simulator table window 22.8 % 501 MB (11 processes)". A one-table
tournament run opens a new table window whenever a tournament ends and at the close / reopen fault: 11 windows over 10 minutes, never
more than one at once. `tools/capacity-0370m63.cjs` (new in 6.3) added each process's last working set and its CPU rate over its own
lifetime over every process of a role, which counted windows that never ran together.

- `tools/capacity-0370m63.cjs`: per role, the CPU seconds of all the role's processes over the sampled span of the run (% of one
  core), the largest sum of working set and of private bytes in one sample (the peak at one moment), the processes over the run and
  the most alive at once. The same run now reads "simulator table window 2.9 % 48 MB (11 processes over the run, at most 1 at once)".
  Measurement only: no verdict, check or limit depends on it.
- `tests/m63-runner-0370.test.cjs`: a new test with table windows that follow one another and one overlap (95 MB peak, not 195; 30 %
  of one core, not 120 %), and a run too short for a rate (none printed rather than an invented one).
- Changelog and the test read-me say what the line means.
- Release ZIP re-packaged: SHA-256 eeab520fdf80f361b6740d074bce3d65ce3b95413d0570b8be78994829f127c6 (83,231,126 bytes, 1,771 entries);
  strict verification from a fresh extraction into a path with spaces passes (1,770 of 1,770 listed files). Overlay (5 files), build
  identity and ZIP verification updated.
- The run on ZIP 3a093ce8…0c6b was cancelled so that the final run validates the ZIP that is published; the final workflow runs again,
  every job, on ZIP eeab520f…27c6.
- Linux, complete suite on the release tree (this container): 1,488 tests, 1,413 passed, 2 failed, 73 skipped. One failure is the
  environment-only `windows-repairs-028` (`spawn openbox ENOENT`, as at checkpoint 5). The other is `http-029`, which compiles the
  desktop host with Mono and replays the HTTP corpus into it: under the parallel suite the Mono step exceeded its 110-second limit
  (`spawnSync mono ETIMEDOUT`); alone it passed, 3 of 3. The release tests and the runner tests (16 of 16) passed before packaging.
- Final run [47913764494](https://github.com/derekwtgm/PTO/actions/runs/47913764494) started at 20:38 UTC.

#### Round 2 results: the two 120-minute one-table runs (run 47893586525, the round-2 tree)

| run | result | hands | actions attempted / confirmed | confirmation p95 (ms) | harness growth (MB) / slope (MB/min) | harness private bytes slope (MB/min) | processes judged |
|---|---|---|---|---|---|---|---|
| tournament 8-max, 120 min | PASS | 1,111 | 6,908 / 6,905 | 53.7 | 1.5 / 0.013 | 0.065 | 4, all within the limits |
| cash 6-max, 120 min | **FAIL** (3 checks) | 418 | 7,422 / 7,419 | 54.3 | 8.9 / 0.006 | 0.079 | 5, all within the limits |

The cash run confirmed 7,419 actions in two table windows (the close / reopen fault replaced one); the longer-lived window accepted at
least 5,000. Its three failed checks are one finding of the oracle cross-check, which that tree read from two cut records of that
window: the Workbench's action log (its newest 3,000 entries; the repair of checkpoint 4 was not in the round-2 tree) and the
simulator dealer's accepted list (its newest 5,000 at most). "No missed state transition"
`[2000, 0]` is 5,000 − 3,000; "no incorrect action" `[1, 0]` is one pair matched in order at the edge of the cuts (hand 193, seat 1,
preflop: the Workbench's fold set against the same seat's raise earlier in that hand, entry 1,994 of the dealer's 5,000 - inside the
2,000 that the cut Workbench log could not cover); "no stall or unexpected pause" lists the same
cross-check record as its violation. 0 unexpected pauses, 0 actions confirmed but not applied, 0 host communication failures, every
frame back in the pool. The memory of both runs stayed within the unchanged limits over 120 minutes. The dealer's bound is repaired at
checkpoint 7; the final run repeats both 120-minute cash formats.

### Development checkpoint 7: the whole dealer record

- `src/fixture-dealer.js`: the dealer keeps a window's newest 5,000 accepted actions and 2,000 clock actions (unchanged); it now counts
  what it lets go (`acceptedDropped`, `timeoutsDropped`) and, when its owner asks (`keepDropped`), keeps it; the full summary is then
  the whole record, oldest first. The short summary is unchanged.
- `tools/test-table-035.cjs` (the Windows test tables; `START-TEST-TABLES.cmd` starts it too) and `tests/lifecycle-host-fixture.cjs`
  (the simulated host): their dealers keep what they let go - about 110 bytes per action past the first 5,000 of a window, under
  0.5 MB per table-hour.
- `tools/cross-check-0370m6.cjs`: reads the whole record and reports `dealerRecord` (entries, let go, kept, gap). Records let go and
  not kept are a gap: the Workbench's confirmed actions in it count as confirmed but not applied (never a pass).
  `tools/gameplay-acceptance-0362m3.cjs` sums them per report (`metrics.dealerRecord`).
- `--dealer-keep N` (20 to 4999; testing only, recorded as `dealerKeep`): the dealers keep only their newest N, so a short run lets
  records go as a 120-minute table does.
- `tests/dealer-record-0370m63.test.cjs` (5 tests): the bound and the count; a 5,600-action window has nothing missed with the kept
  records and 600 confirmed-but-not-applied without them; a simulated one-table cash run with `--dealer-keep 30 --log-keep 40`
  passes every check; the same run with the records not kept fails "no missed state transition" (negative control).

### Final run 47913764494 on ZIP eeab520f…27c6 (cancelled at 21:52 UTC)

The run started at 20:38 UTC. When it was cancelled, 41 of its 43 jobs had ended: 37 passed and 4 failed; launcher S (60-minute memory) and P (capacity) were cancelled.

- **sustained c6-1x10 (cash 6-max, one table, 10 minutes): one check failed**, "the late journal evidence of every action left
  unconfirmed agrees with the simulator's own record": a harness defect, checkpoint 8.
- **launcher R (endurance, 120 minutes): TIMED OUT** after 45 minutes: a runner defect, checkpoint 9. Launcher S's results branch
  (pushed when the run was cancelled) shows the same limit: its 60-minute tournament run TIMED OUT after 2,700 s; its cash run was
  cut after 1,639 s by the cancellation.
- **sustained b62-t8-1x10 and b62-c6-1x10 (the Milestone 6.2 ZIP in the same run): the memory check failed**, as in 6.2: harness
  slope 3.358 and 3.585 MB/min by the 6.2 judgement (2.638 and 2.357 by the 6.3 judgement; limit 2). The 6.3 ZIP's same workloads in
  the same run: −0.482 and 0.215 MB/min.
- Passed: plan, package, startup (115 passed, 0 failed, 5 skipped), profile, probe, dialog, full acceptance on the 6.3 ZIP and on the
  6.2 ZIP (144 passed, 0 failed, 5 skipped each), linux (complete suite on the 6.3 tree: 1,488 tests, 1,435 passed, 2 failed under
  the parallel load - the Mono timing test of `host-slots-0370m62` and the capture self-test of `windows-repairs-028` - both files
  passed alone 3 of 3; on the 6.2 tree 1,439 tests, 1,388 passed, 0 failed; the runner in mode all: PASS), launcher I and H at 100 % and
  125 %, J, K (5 and 8 tables, 30 minutes), L, M, V (3840 × 2160 at 125 % on the CI virtual display), and 19 of the 20 workloads of the Milestone 6 matrix (t6-5x30 and t8-time-2x40 with a warning each: three and two presses that the
  injected close / reopen fault caught in flight, all applied by the simulator, none repeated).
- The 20-workload matrix (20 of 20 ended): 28,081 actions attempted, 27,719 confirmed (6.2 release candidate 2: 27,830 and 27,448).

### Development checkpoint 8: the reconciliation of an action left unconfirmed (c6-1x10 of run 47913764494)

In hand 23 seat 3 raised to 1,750 on the turn (simulator revision 455) and was re-raised; at revision 459 the Workbench decided to raise
to 13,060 and the injected host outage cut the click before the press (`host-error: fetch failed`): outcome unconfirmed, the table
paused for review, nothing repeated. The simulator applied nothing more for seat 3 in that hand, and the Workbench's late journal
evidence said "not applied". The harness check compared that evidence with the simulator's record through `appliedEventFor`, which
for a press without a driver reply (no press time) took the first simulator action of the same hand, seat, street and type: seat 3's
EARLIER raise at revision 455. It reported "applied" against the Workbench's "not applied" and failed the run.

- `tools/cross-check-0370m6.cjs` `appliedEventFor`: an action is also required to be applied after the frame the decision read
  (`rec.frames.before.revision`); a record without that revision is matched as before; a known press time still applies.
- `tests/cross-check-0370m6.test.cjs`: a new test with the sequence of that run (revisions 455 to 459): the earlier raise is not taken;
  the press's own action after the reading would be; the other reconciliation tests are unchanged.
- Replayed on the run's own records: "not applied", in agreement with the Workbench. The Workbench, its classification and its
  evidence were right and are unchanged; no check or limit changed.

### Development checkpoint 9: the time limit of a long run (launcher R of run 47913764494)

`tools/m63-0370-tests.cjs` gave every gameplay run the part limit (`--part-timeout-min`, default 45 minutes). Options R (120 minutes)
and S (two runs of 60 minutes), both new in 6.3, could therefore never finish: R was stopped after 45 minutes and reported TIMED OUT,
and so was S's first 60-minute run (tournament, 2,700 s).

- A run planned for longer than the part limit now gets 1.25 times its planned minutes plus 15 (R 165 minutes, S 90, K 53; the
  Windows CI gameplay runs took 1.00 to 1.01 times their planned minutes); every shorter run, and a run whose arguments give no
  length, keeps 45 minutes. A run stopped by its limit is still TIMED OUT and never a pass; SUMMARY.txt names the limit.
- `tests/m63-runner-0370.test.cjs`: a new test (planned minutes from `--max-minutes` / `--seconds`; R 165, S 90, K 53, 20 minutes
  and less 45; never shorter than the run; a larger `--part-timeout-min` is kept). The runner's fake-desktop fault part ran through
  the changed path here: 3 of 3 passed.
- The final workflow's sustained job: 165 minutes (was 150), its run step 145 (was 130), for the two 120-minute cash runs.

### Development checkpoint 10: release ZIP 861d09bd…22df

- Release ZIP: SHA-256 861d09bdaecece3569ab908eabc461fc83cdf0c56b916df13e03d0a0799622df (83,243,801 bytes, 1,772 entries); strict
  verification from a fresh extraction into a path with spaces passes (1,771 of 1,771 listed files). It differs from
  `eeab520f…27c6` only in the test tools, tests and records of checkpoints 7 to 9 (and the test read-me, changelog and
  test-expectation changes) and in the dealer's record count and keeping (`src/fixture-dealer.js`, which `START.html` embeds; how
  the dealer plays is unchanged, and only the test tables keep records); the Workbench, the desktop host, the input driver and
  every executable are unchanged.
- Overlay `m370m63-overlay/` refreshed: 59 files (adds `tools/test-table-035.cjs`, `tests/dealer-record-0370m63.test.cjs`,
  `tests/cross-check-0370m6.test.cjs`). Build identity and ZIP verification updated.
- Linux, on this tree: the runner, release (6.3, 6.2, 6.1, 6), cross-check and dealer-record tests: 57 of 57 passed. Complete
  suite on this tree (this container): 1,495 tests, 1,420 passed, 2 failed, 73 skipped: the environment-only `windows-repairs-028` (`spawn openbox ENOENT`) and the Mono timing test of
  `host-slots-0370m62` under the parallel load, which passed alone, 9 of 9.
- The run on ZIP eeab520f…27c6 was cancelled so that the final run validates the ZIP that is published; the final workflow runs
  again, every job, on ZIP 861d09bd…22df: run [47927965823](https://github.com/derekwtgm/PTO/actions/runs/47927965823), started at 21:53 UTC.

### Final run 47927965823 on ZIP 861d09bd…22df (44 of 45 jobs passed)

The run started at 21:53 UTC on 7 December and ended at 00:21 UTC on 8 December (the last job, the 120-minute cash 6-max run).

- **launcher P (capacity, 1, 2, 5, 8 and 10 tables in four formats, 5 minutes each): failed.** 18 of its 20 runs passed (three with a
  warning); the two ten-table cash runs failed one check, "at least 20 cash hands completed", with 19 (6-max) and 12 (8-max) hands.
  Every other check of both passed. A defect of the runner's minimum: checkpoint 11.
- Passed: plan, package (1,771 of 1,771 listed files), startup (115 passed, 0 failed, 5 skipped), profile, probe, dialog (14 of 14),
  full acceptance on the 6.3 ZIP and on the 6.2 ZIP (144 passed, 0 failed, 5 skipped each), linux (complete suite on the 6.3 tree:
  1,495 tests, 1,444 passed, 0 failed, 51 skipped; on the 6.2 tree 1,439 tests, 1,387 passed, 1 failed under the parallel load - the
  Mono step of `http-029` - which passed alone 3 of 3; the runner in mode all: PASS), launcher I and H at 100 % and 125 %, J, K (a
  warning in each run), L, M, V (3840 × 2160 at 125 % on the CI virtual display), R (120 minutes: 6,925 of 6,928 confirmed, harness
  0.046 MB/min), S (60 minutes: tournament −0.003, cash 0.075 MB/min), the 20 matrix workloads (t6-8x30 and t8-time-2x40 with a
  warning each), c8-1x120 (7,608 of 7,610 confirmed, 0.004 MB/min) and c6-1x120 (7,443 of 7,446, 0.059 MB/min).
- The two 120-minute cash runs read the whole record with the repairs of checkpoints 4 and 7: the harness kept every Workbench log
  entry the tables let go (3,522 and 3,375) and every simulator record the dealers let go (1,522 and 1,374), gap 0 in both; all 19
  checks of each passed.
- Warnings (seven runs): one or two presses each left uncertain by an injected fault: caught in flight by the close / reopen fault
  (K five tables: two; P tournament five tables 6-max and 8-max; t6-8x30), interrupted by the emergency stop (K eight tables), or with
  no reliable reading within 4 s while the injected minimise had the window minimised (P tournament 8-max eight tables;
  t8-time-2x40). The simulator applied all of them; each paused its table and none was repeated.
- Evidence of every action left unconfirmed where the simulator's record was read (6.3 ZIP): 19 presses cut by the host outage, none
  applied, late journal evidence "not applied" for each; 34 with no reliable reading while minimised, all applied, late evidence
  "applied" for each; 5 interrupted by the emergency stop, all applied, "applied"; 54 caught in flight by the close / reopen fault,
  all applied (no late evidence: the window was gone). 0 disagreements.
- The 6.2 baselines passed the 6.2 judgement this time (harness 0.316 and 1.551 MB/min on its own samples; the 6.2 system sampler
  judged no process, the samples spanning 592,131 and 598,452 ms); the 6.3 judgement of the same samples gives 0.307 and 2.563 MB/min,
  the cash run over the limit.
- Totals: 65 gameplay runs of the 6.3 ZIP on real windows, 79,587 actions attempted, 78,606 confirmed (4 by the journal after their
  hand had ended), 294,560 raw frames, 0 fallbacks, 0 torn, damaged or missing stamps, every frame back in the pool in 65 of 65 runs,
  0 host communication failures, 0 unexpected pauses. The 20-workload matrix: 28,271 attempted, 27,906 confirmed (6.2 release
  candidate 2: 27,830 and 27,448).
- Tables: `EightMax-0.37.0-Milestone-6.3-Validation.md` sections 6.1 (P), 6.3 (R, S, 120 minutes) and 7.2.

### Development checkpoint 11: the minimum cash hands of a ten-table capacity run (launcher P of run 47927965823)

`CASH_MIN_HANDS` in `tools/m63-0370-tests.cjs` scales a reference per table count (1: 4 hands per 10 minutes; 2: 8 per 10; 5: 30
per 30; 8: 40 per 30). Ten tables had no entry and took the fallback, the one-table rate times ten: 20 hands in a 5-minute run, while
five and eight tables are asked for 5 and 7. The five- and eight-table runs of the same run completed 19 and 19 (cash 6-max) and 17
and 15 (cash 8-max) hands with the same one mouse; from five tables up the mouse bounds the total (round 2: about 1,250 confirmed
actions per 15 minutes at 5, 8 and 10 tables; this run: 413 to 435 per 5-minute run at 5, 8 and 10 tables).

- Ten tables get the eight-table entry (40 hands per 30 minutes; 7 in 5 minutes). This **lowers** the ten-table minimum for runs
  shorter than 30 minutes (5 minutes: 20 to 7; 15 minutes: 40 to 20); 30 minutes or more still need 40. The entries for 1, 2, 5 and 8
  tables, the fallback and the check are unchanged. Recorded as a lowered minimum in
  `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md`, in `release-0370-m63.json` (`cashMinimumHandsTenTables`) and in the changelog.
- `tools/capacity-0370m63.cjs`: the capacity comparison's format column printed the game type ("cash"); it now prints the table
  format ("cash-8max"). Measurement only.
- Tests: `tests/m63-runner-0370.test.cjs` (the entries for 1, 2, 5 and 8 tables equal 6.2's; ten tables equal eight tables for 5,
  15, 30 and 120 minutes; explicit values; the format column) and `tests/release-0370m63.test.cjs` (the release record of the change).

### Development checkpoint 12: release ZIP 2883bf3f…5bd6

- Release ZIP: SHA-256 2883bf3f5c5d55a24e6616d97e524b43f73482b73a8f4951789583f07dc95bd6 (83,246,069 bytes, 1,772 entries); strict
  verification from a fresh extraction into a path with spaces passes (1,771 of 1,771 listed files). It differs from
  `861d09bd…22df` only in `tools/m63-0370-tests.cjs`, `tools/capacity-0370m63.cjs`, `tests/m63-runner-0370.test.cjs`,
  `tests/release-0370m63.test.cjs`, `release-0370-m63.json`, `docs/CHANGELOG.md`, `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md`,
  `READ-ME-MILESTONE-0.37.0-M6.3-TESTS.txt` and `SHA256SUMS.txt`. The Workbench, the simulator, the desktop host, the input driver and
  every executable are unchanged.
- Overlay `m370m63-overlay/` refreshed (59 files, 9 of them updated); build identity and ZIP verification updated.
- Linux, on this tree: the runner, release (6.3, 6.2, 6.1, 6), cross-check and dealer-record tests: 57 of 57 passed. Complete suite
  (this container): 1,495 tests, 1,421 passed, 1 failed, 73 skipped; the failure is the environment-only `windows-repairs-028`
  (`spawn openbox ENOENT`), which passed in the CI `linux` job of run 47927965823.
- The final workflow runs again, every job, on ZIP 2883bf3f…5bd6: run [47951355570](https://github.com/derekwtgm/PTO/actions/runs/47951355570), started at 00:10 UTC on 8 December.

### Final run 47951355570 on the release ZIP 2883bf3f…5bd6 (44 of 45 jobs passed at the first attempt; launcher V at its second)

The run started at 00:10 UTC on 8 December; its first attempt ended at 02:43 UTC with the last 120-minute cash run.

- **launcher V (3840 × 2160 at 125 % on the CI virtual display): not played at the first attempt.** The 4K script could not download
  the virtual display driver (`WebException: Unable to connect to the remote server`), Windows kept its own 1024 × 768 display, and the
  runner refused to play on it, as designed ("NOT PLAYED … This is not a pass", exit code 1). It failed before any play, for a reason
  outside the package, so this job alone was run again once the run had ended (attempt 2, ended at 03:15 UTC): Windows reported
  3840 × 2160 at 125 % and all three runs passed: tournament one table 561 of 566 confirmed (0.009 MB/min), cash one table 637 of 640
  (−1.749), tournament two tables 368 of 376 (0.278); press to confirmation p95 21.3, 25.1 and 18 ms. No other job was run again.
- Passed at the first attempt: plan, package (1,771 of 1,771 listed files), startup (115 passed, 0 failed, 5 skipped), profile, probe,
  dialog (14 of 14), full acceptance on the 6.3 ZIP and on the 6.2 ZIP (144 passed, 0 failed, 5 skipped each), linux (6.3 tree: 1,495
  tests, 1,443 passed, 1 failed under the parallel load - `http-029`, `Address already in use` on the desktop host's port 48713 - which
  passed alone 3 of 3; 6.2 tree: 1,439 tests, 1,388 passed, 0 failed; the runner in mode all: PASS), launcher I and H at 100 % and
  125 %, J (700 of 707 confirmed, 0.075 MB/min), K (a warning in the five-table run), L, M, P (20 of 20 runs, three with a warning), R
  (120 minutes: 6,892 of 6,894 confirmed, harness 0.03 MB/min), S (60 minutes: tournament 0.207, cash −0.022 MB/min), the 20 matrix
  workloads (t6-5x30, t6-time-2x40, t8-time-2x40 with a warning each), c8-1x120 (7,517 of 7,520, 0.213 MB/min), c6-1x120 (7,437 of
  7,441, 0.093 MB/min) and the two 6.2 baselines.
- **P with the lowered ten-table minimum (checkpoint 11):** the ten-table cash runs completed 20 (6-max) and 12 (8-max) hands against
  the minimum of 7. Under the earlier minimum of 20 the eight-max run would have failed again: the lowering is what lets P pass in this
  run, and it stays recorded as a lowering (validation report 9.6). The five- and eight-table cash runs completed 19 and 19 (6-max) and
  15 and 14 (8-max) hands; from five tables up every run confirmed 413–437 actions.
- The two 120-minute cash runs read the whole record (entries let go by the tables and kept by the harness, Workbench log; simulator
  record): 8-max 3,449 of 3,449; 1,448 of 1,448 (gap 0; the longest window logged 6,449); 6-max 3,373 of 3,373; 1,371 of 1,371 (gap 0;
  the longest window logged 6,373).
- Warnings (seven runs): K (5 tables, tournament 6-max, 30 minutes): 1 press caught in flight by the injected close / reopen and 1
  press with no reliable reading within 4 s while the injected minimise fault had the window minimised; P (10 tables, tournament 6-max,
  5 minutes): 1 press interrupted by the injected emergency stop; P (5 tables, tournament 6-max, 5 minutes): 1 press caught in flight
  by the injected close / reopen; P (5 tables, tournament 8-max, 5 minutes): 1 press caught in flight by the injected close / reopen;
  t6-5x30: 2 presses caught in flight by the injected close / reopen; t6-time-2x40: 1 press caught in flight by the injected close /
  reopen; t8-time-2x40: 1 press with no reliable reading within 4 s while the injected minimise fault had the window minimised and 1
  press interrupted by the injected emergency stop. The simulator applied all of them; each paused its table and none was repeated.
- Evidence of every action left unconfirmed where the simulator's record was read (6.3 ZIP, real windows): 16 presses cut by the host
  outage, none applied, late journal evidence "not applied" for each; 28 with no reliable reading within 4 s, all applied, "applied"
  for each; 5 interrupted by the emergency stop, all applied, "applied"; 53 caught in flight by the close / reopen fault, all applied
  (no late evidence: the window was gone). 0 disagreements.
- The 6.2 baselines passed the 6.2 judgement (harness 0.114 and 1.931 MB/min on its own samples; its system sampler judged no process,
  the samples spanning 592,922 and 597,767 ms); the 6.3 judgement of the same samples gives −0.061 and 1.961 MB/min, both within the
  limit.
- Totals: 65 gameplay runs of the 6.3 ZIP on real windows, 79,511 actions attempted, 78,510 confirmed (2 by the journal after their
  hand had ended), 295,901 raw frames, 0 fallbacks; three frames combined from two renders (torn: P's five-table tournament 8-max run,
  c8-1x120, t6-8x30) and one damaged stamp (t6-8x30), refused; 0 missing stamps; every frame back in the pool in 65 of 65 runs; 0 host
  communication failures, 0 unexpected pauses. The 20-workload matrix: 28,311 attempted, 27,926 confirmed (6.2 release candidate 2:
  27,830 and 27,448). The 12 one-table 10-minute runs of the 6.3 ZIP: harness slopes −1.749 to 0.475 MB/min.
- Tables: `EightMax-0.37.0-Milestone-6.3-Validation.md` sections 6.1 (P), 6.3 (R, S, 120 minutes) and 7.1.

### The offline profile of tournament 6-max (final runs)

The profile job (`tools/profile-0370m6.cjs`, the simulator's renderer and dealer in the same process as the screen reader, offline
fixtures only) gave the 6.3 tree a higher mean per-frame time than the 6.2 tree for tournament 6-max in three of the four final runs:
+12.6 % (run on `3a093ce8…0c6b`), +9.6 % (`eeab520f…27c6`), +0.4 % (`861d09bd…22df`) and +10.1 % (`2883bf3f…5bd6`); the other three
formats stayed within −0.7 to +3.8 %. Tournament 6-max is the shortest sequence (137 measured frames; the cash formats 800). In the
final run on `2883bf3f…5bd6` the difference sits in the slow frames of the recognise stage: median 1.089 against 1.070 ms (+1.8 %),
p95 3.241 against 2.581 ms (+25.6 %), means of the three repetitions.

Local investigation (this container, the release tree against the 6.2 ZIP's tree, the same frame sequence, seed 11):

- Per frame, the median of 15 fresh repetitions: 6.3 1.043 ms, 6.2 1.042 ms on average over the 137 frames; the largest difference of
  any frame 0.033 ms. The 6.3 reader does the same work per frame.
- Memory allocated by one recognition: 906 KB (6.3) against 914 KB (6.2) on average; the 6.3 simulator renderer allocates 94 KB per
  frame against 46 KB (it draws the frame stamp).
- Warm repetitions in one process (the second and third of three), mean per-frame time over six repetitions: 1.340 ms (6.3) against
  1.240 ms (6.2) with Node's default young generation; 1.268 against 1.264 ms with a larger young generation
  (`--max-semi-space-size=64`), which makes garbage collections rarer.
- Full garbage collections (`--trace-gc`) in three passes of the profile's loop: 124 to 127 in each of three 6.3 processes against
  47 to 75 in three 6.2 processes (about 1.5 ms each). The count moves between identical repetitions (a reduced loop of renderer, status
  strip and reader gave the 6.3 tree 59 in one process and 128 in the next).

The difference is garbage-collection time that lands inside the measured frames of the shortest sequence, in a loop where the
simulator's renderer and the Workbench's reader share one process; it is not extra work of the 6.3 recognition, which costs and
allocates the same per frame. In the Workbench the simulator runs in its own processes: on real windows the 6.3 harness uses
2.7–3.1 % of one core at ten tables against 13.2–15.0 % for 6.2 (section 6.2 of the validation report), and its confirmations are
about 80 ms faster. Nothing was changed; why the 6.3 process collects more often in this loop is left open (section 11).

### Development checkpoint 13: the final results published

- The validation report gives the final run's results (sections 2, 3.4, 3.5, 4.2, 5, 6.1, 6.3, 7.1, 8 and 11), every figure read from
  the run's result branches `m63-0370-results/47951355570-*` (launcher V:
  `m63-0370-results/47951355570-launcher-3840x2160-125-normal-V-attempt2`).
- No code or package change since checkpoint 12: the release ZIP stays `2883bf3f…5bd6`. `DELIVERABLES-0.37.0-Milestone-6.3.sha256`
  lists the SHA-256 of the ZIP and of the records published with it.
- Open (validation report section 11): the runs on your PC (V first, then L, H and K); why the 6.3 profile process collects garbage
  more often in the offline loop; the isolation of `tests/http-029.test.cjs` (port 48713); safety refusals at 8 and 10 tables and the
  throughput of one mouse.

### Development checkpoint 14: Microsoft Defender flagged the release ZIP on your PC

- After publication, Microsoft Defender on your PC flagged the release ZIP as a trojan while it was being downloaded. Protection
  history names the threat `Trojan:Script/Ulthar.A!ml`: a verdict of Defender's machine learning (`!ml`) on a script file
  (JavaScript, PowerShell, batch or HTML), not on one of the programs and not a signature of known malware. Which file inside the
  ZIP it names is not known yet. 44 script files are new or changed since 6.2 (15 new, 29 changed).
- Run 48648070405 (`.github/workflows/windows-0370-m63-defender.yml` with `m370m63-ci/defender-scan-0370m63.ps1`; CI only, never part
  of the package) scanned the committed 6.3 ZIP `2883bf3f…5bd6` and the 6.2 ZIP `2cc00472…efed` on a GitHub-hosted Windows runner:
  Defender platform 4.18.26100.4, engine 1.1.26110.6, definitions 1.465.36.0 of 10 December 2026, 17:17 UTC.
  - Pass A, local definitions and models only, and pass B, with the cloud lookup of a default PC (file samples never sent): each ZIP
    and each extracted tree, archives scanned, nothing quarantined. **No threats in any of the eight scans.**
  - Pass C, the download path of a browser: real-time and download protection on, the runner's exclusions removed, each ZIP saved
    through the Windows Attachment Services as a browser saves a download. The save returned 0 (no virus), both files were kept with
    their SHA-256 unchanged, and Defender recorded no detection and no detection event.
  - Each ZIP holds 13 files named `.exe`. `runtime\node\node.exe` is signed by the OpenJS Foundation; the EightMax programs and
    `native\mwcli.exe` are not signed. Two programs differ from 6.2: `desktop\bin\EightMaxCapture.exe` (`9ed2256c…`) and
    `desktop\bin\EightMaxWorkbench.exe` (`8c880ae4…`). Three of the `.exe` files in `evidence\0.36.2-m3` are 58-byte text test
    fixtures ("not an executable").
- So the detection was not reproduced. The runner never sends file samples, so it cannot repeat a verdict that Microsoft's cloud
  gives after it has analysed a sample, which a home PC sends automatically by default. Open: the file the verdict names, and
  Microsoft's answer to a report of an incorrect detection.
- Advised on your PC: allow this one detection, download the ZIP again, check its SHA-256 before extracting it, report the ZIP to
  Microsoft as incorrectly detected, and remove the allowance once Microsoft has cleared it. No file of the release is changed to
  avoid the detection: the release ZIP and the application stay as validated.

### Development checkpoint 15: your PC runs, and the simulator fixture's frame buffers (release ZIP `9c2d8243…acf5`)

- **Your PC ran V, L, H and K** on ZIP `2883bf3f…5bd6` on 10 December 2026. Every run's display line said 3840 × 2160 at 125 %
  (primary), mouse speed Normal. V passed 3 of 3, H 4 of 4, K 2 of 2 (one warning: an action interrupted by a fault). L passed its
  cash run and **failed its one-table eight-max tournament run** on one check only: the memory of the **simulator fixture**
  (`tools/test-table-035.cjs`, the Node process that runs the test tables): +14.6 MB (allowed 77.3), but 3.893 MB/min over the second
  half (limit 2 MB/min, unchanged). Everything else in that run passed: 557 of 561 actions confirmed, 90 hands, harness +7.7 MB and
  0.256 MB/min. The table of the eleven runs is in the PC instructions; the diagnostic ZIPs stay with you.
- **Cause.** Every tournament end closes the table window and opens a new one (about ten per 10-minute one-table run). Each new window's
  dealer allocated its own frame buffers: the render buffer (1.6 MB at 800 px) and the PNG scratch (1.6 MB). The closed window's
  buffers were freed only by a full garbage collection. The fixture's working set therefore rose about 3.1–3.2 MB per new window on your
  PC (2.8–3.0 MB on CI, independent of the display size) and fell only when a full collection ran: −9 MB at 165 s of L, −22 MB at 575 s
  of V's one-table tournament, −21 MB at 435 s of H's. L had five new windows in its second half (380, 415, 455, 530 and 550 s) and no
  full collection in it. A scratch experiment confirmed it: eight dealers in a row added 3.1 MB of buffers each, and all of it was freed
  by a full collection (no permanent leak). With the buffers handed over, nothing was added.
- Fixture slopes on your PC: one-table tournament −2.306 (H), 0.792 (V), 3.893 (L); two-table tournament 1.669 (V), 0.763 (H); cash
  0.75 to 0.84; the 30-minute K runs 0.225 and 0.185. In CI final run 47951355570 the fixture's growth was negative in every run (−3 to
  −25 MB: Windows on the CI machines trims its working set), and its one-table tournament slopes reached 1.743 (launcher H at 100 %). The
  CI machines did not show the failure, but they showed the same pattern.
- **Repair** (simulator side only; the Workbench, its capture and input, and the desktop programs are unchanged):
  - `src/fixture-dealer.js` `adoptFrameBuffers(prev)`: a dealer that replaces a **closed** one takes over its render, padding and PNG
    scratch buffers (3,200,500 bytes at 800 px). Only a closed dealer gives them up, and it keeps no reference to them. A buffer the new
    dealer already has is kept. Every buffer is still checked against the frame size before it is drawn into.
  - `tools/test-table-035.cjs`: a reopened table's dealer adopts the closed window's buffers, and the `reopened` reply reports
    `frameBuffersReused`. Each window's oracle file is now closed when the window's process has closed (its `close` event, after the
    last output is read); a later record is appended to the file. Before, every reopened window left one file open until the fixture
    ended. `--exe FILE.cjs` (tests only) starts a stand-in window program with the fixture's own Node.
  - Tests: `tests/fixture-buffers-0370m63.test.cjs` (five tests) with `tests/stand-in-table-window-0370m63.cjs`, the window's line
    protocol without a window. They check that adoption happens only from a closed dealer, that the frames are byte-identical to a new
    dealer's, that a buffer of another size is replaced, and that eight windows in a row draw into the same buffers. They also start the
    real fixture process, close and reopen its table, and check the reuse (3,200,500 bytes), the closed oracle file (read from `/proc`
    on Linux) and the appended record. On the code before the repair all five fail; the process test fails on "the closed window's oracle
    file is closed". Also updated: the runner's targeted list, the runner and release tests, the packager's list of milestone files,
    the release record (`fixtureFrameBuffers`), CHANGELOG, test-expectation changes and the M6.3 read-me. `START.html` was rebuilt: it
    differs only in its embedded copy of the dealer. No expectation changed, and the memory limits are unchanged.
- **Before and after on Linux** (scratch driver, never part of the package). The real fixture process ran with stand-in windows on
  option L's tournament workload: stacks 120/120/400/120/120/400/120/120, blinds 50/100, ante 10, hand gap 1.2 s. Every seat was played
  by the dealer after 0.8 s, and a new window opened at every tournament end. The resident set was sampled every 5 s and judged with
  the 6.3 judgement (`growthOf`, limits unchanged). Old and new code ran side by side with the same seeds:

  | 12 minutes | new windows | growth (allowed) | slope over the second half | resident set at the end | open files at the end |
  |---|---|---|---|---|---|
  | old code, seed 1 | 23 | +50.2 MB (79.0) | **5.415 MB/min: over** | 114.3 MB | 47 (24 oracle files) |
  | new code, seed 1 | 23 | +1.1 MB (77.3) | 0.113 MB/min | 54.5 MB | 24 (1 oracle file) |
  | old code, seed 2 | 16 | +31.6 MB (78.8) | **4.018 MB/min: over** | 96.4 MB | 40 (17 oracle files) |
  | new code, seed 2 | 16 | +0.8 MB (77.4) | 0.048 MB/min | 54.4 MB | 24 (1 oracle file) |

  The Linux resident set is not the Windows working set (no trimming here, and these windows open more often than on your PC: every
  seat is played at once), so the figures are a comparison of the two codes, not a forecast for your PC.
- Release ZIP `9c2d82436d2128357b3865316766fada9a5f64ca4d14c84eed452eb69cb5acf5` (83,255,827 bytes, 1,774 entries); strict
  verification from a fresh extraction into a path with spaces: OK, 1,773 of 1,773 listed files, `mwcli.exe` unchanged, every
  executable as recorded. It replaces `2883bf3f…5bd6`; its 15 changed or new files are in the overlay. The final workflow runs every
  job again on it.

### Development checkpoint 16: the final run on `9c2d8243…acf5` started; Defender scan of it; local results

- Final run [48689053177](https://github.com/derekwtgm/PTO/actions/runs/48689053177) started at 01:18 UTC on 11 December on the
  committed release ZIP `9c2d8243…acf5`, with the jobs of run 47951355570. Launcher V failed without playing at its first attempt,
  exactly as in 47951355570: the CI machine could not download the virtual display driver from the vendor's site (`WebException:
  Unable to connect to the remote server`), the display stayed at 1024 × 768 at 125 %, and the runner refused to play ("This is not a
  pass"). It will be run again alone once the other jobs have ended. The other jobs are running.
- Defender run [48689176681](https://github.com/derekwtgm/PTO/actions/runs/48689176681) (`defender-request-0370m63.json`, the workflow
  of checkpoint 14 pointed at the new SHA-256) scanned `9c2d8243…acf5` and the 6.2 ZIP. Definitions 1.465.37.0 (10 December, 17:49
  UTC), engine 1.1.26110.6, platform 4.18.26100.4. In passes A (local) and B (cloud lookup, samples never sent), each ZIP and each
  extracted tree, archives scanned, exclusions ignored: 0 threats in 8 scans. In pass C (real-time and download protection on, the
  runner's exclusions removed, each ZIP saved through the Windows Attachment Services as a browser saves a download), the save
  returned 0, both files were kept with their SHA-256 unchanged, and there were no detections and no detection events.
- Linux, on the release tree: the runner's targeted mode passed (36 test files, 234 passed, 0 failed, 0 skipped, with
  `tests/fixture-buffers-0370m63.test.cjs` 5 of 5; three gameplay runs on the in-process simulator passed, the injected-timeout one
  failing as designed).
- The 22-minute before/after runs of the fixture (seed 3, the scratch driver of checkpoint 15) ended:

  | 22 minutes | new windows | growth (allowed) | slope over the second half | resident set at the end (peak) | open files at the end |
  |---|---|---|---|---|---|
  | old code, seed 3 | 35 | +44.5 MB (80.1) | −0.175 MB/min | 106.3 MB (112.3) | 59 (36 oracle files) |
  | new code, seed 3 | 35 | +1.8 MB (77.5) | 0.155 MB/min | 56.2 MB (56.5) | 24 (1 oracle file) |

  The old code passed the slope check this time. Its resident set rose from 60 MB at 2 minutes to 109 MB at 12 minutes and then stayed
  there: once full collections freed the closed windows' buffers, the allocator reused their memory, and the second half fell on that
  plateau. Whether the old code passed depended on where the collections fell, as on your PC (L against H and V). The new code stayed
  between 53.7 and 56.5 MB from the second minute onward in all three of its runs.
- In run 47951355570 (CI, the previous ZIP) the fixture's private bytes, which Windows does not trim, showed the growth that its
  trimmed working set hid. In the one-table tournament runs of 10 minutes they grew +9.7 to +14.3 MB, and 2.1 to 3.4 MB/min over the
  second half (L 3.414, t8-1x10 2.219, V 2.147). The same figures from the new final run will show the repair on Windows.
- **A 6.3 regression.** The per-table render and PNG buffers came with 6.3 ("the simulator reuses one render image and one PNG row
  buffer per table"; the 6.2 `src/fixture-dealer.js` has none and allocates both per frame). Run 47951355570 shows it in a same-run
  control with 9 table windows each: the 6.2 ZIP's b62-t8-1x10 fixture's private bytes grew +3.0 MB (−0.295 MB/min), and the 6.3
  ZIP's t8-1x10 grew +12.0 MB (2.219 MB/min). The repair keeps the 6.3 reuse and hands the buffers on from window to window.
- Validation report: the PC results (section 8), the repair (9.7), the new section 7.1 (the subsections of section 7 renumbered: the
  run on `2883bf3f…5bd6` is now 7.2), sections 1, 2, 10 and 11.

### Round 4 (request `dev-request-0370m63.json`, round 4): the CI 4K script's download retry

- Launcher V failed before any play at the first attempt of final runs 47951355570 and 48689053177: the CI machine could not download
  the virtual display driver from the vendor's site (`WebException: Unable to connect to the remote server`), and the job had to be run
  again by hand each time. `m370m63-ci/display-4k-0370m63.ps1` (CI only, never part of the package) now makes up to four attempts at
  the download, 20, 40 and 80 s apart, records each failed attempt in `display-4k.json`, and records the attempt that succeeded. The
  fourth failure ends the virtual display attempt as before: exit code 3, and option V plays nothing on another display.
- Run [48701355778](https://github.com/derekwtgm/PTO/actions/runs/48701355778) ran only the display4k job, on the Milestone 6.2 ZIP's
  tree, with no build and no gameplay: **success**. The download succeeded at its first attempt (199,309 bytes, SHA-256
  `629b51e9…4f51`, the file of the earlier runs) and the record names the attempt; with the virtual display as the only active display,
  Windows reported 3840 × 2160 at 125 % (120 DPI). No attempt failed, so the retry itself has not run yet: the first failure on a
  CI machine will show it.
- A job that is run again keeps its run's commit, so the second attempt of launcher V in final run 48689053177 still used the script
  without the retry.

### Final run 48689053177 on the release ZIP 9c2d8243…acf5 (44 of 45 jobs passed at the first attempt; launcher V at its second)

The run started at 01:18 UTC on 11 December; its first attempt ended at 03:45 UTC with the last 120-minute cash run (c6-1x120).

- **launcher V (3840 × 2160 at 125 % on the CI virtual display): not played at the first attempt**, for the reason it had in run
  47951355570: the CI machine could not download the virtual display driver (`WebException: Unable to connect to the remote server`),
  Windows kept its 1024 × 768 display, and the runner refused to play on it ("NOT PLAYED … This is not a pass", exit code 1). This job
  alone was run again once the run had ended (attempt 2, ended at 04:17 UTC): Windows reported 3840 × 2160 at 125 % and all three runs
  passed: tournament one table 569 of 572 confirmed (−0.683 MB/min), cash one table 634 of 638 (−1.573), tournament two tables 368 of
  374 (−0.223); press to confirmation p95 22.1, 25.4 and 17.9 ms. No other job was run again.
- Passed at the first attempt: plan, package (1,773 of 1,773 listed files), startup (115 passed, 0 failed, 0 warnings, 5 skipped),
  profile, probe, dialog (14 of 14), full acceptance on the 6.3 ZIP and on the 6.2 ZIP (144 passed, 0 failed, 0 warnings, 5 skipped
  each), linux (6.3 tree: 1,500 tests, 1,449 passed, 0 failed, 51 skipped; `http-029` did not fail this time; 6.2 tree: 1,439 tests,
  1,388 passed, 0 failed, 51 skipped; the runner in mode all: PASS), launcher I and H at 100 % and 125 %, J (702 of 708 confirmed,
  −0.418 MB/min), K (a warning in the five-table and the eight-table run), L, M, P (20 of 20 runs, three with a warning), R (120
  minutes: 6,911 of 6,913 confirmed, harness 0.075 MB/min), S (60 minutes: tournament −0.033, cash 0.122 MB/min), the 20 matrix
  workloads (t6-5x30, t6-8x30 and t8-time-2x40 with a warning each), c8-1x120 (7,624 of 7,627, 0.055 MB/min), c6-1x120 (7,370 of 7,373,
  0.021 MB/min) and the two 6.2 baselines.
- **The simulator fixture on Windows, before and after the repair of checkpoint 15.** The fixture's private bytes (which Windows does
  not trim) in the one-table tournament runs of this run and of run 47951355570, read from the samples of each run with the package's
  growth report (`tools/resource-sampler-040.cjs`; table windows counted by process start time; validation report 9.7):

  | run (one table, tournament) | table windows opened | private bytes: growth (MB) / slope (MB/min), `2883bf3f…5bd6` | the same, `9c2d8243…acf5` | working-set slope (MB/min), `2883bf3f…5bd6` / `9c2d8243…acf5` |
  |---|---|---|---|---|
  | L, 125 %, 10 min | 11 | +14.3 / 3.414 | +1.4 / 0.095 | 1.067 / −0.058 |
  | V, 3840 × 2160 at 125 %, 10 min | 12 / 11 | +13.4 / 2.147 | +1.4 / 0.101 | 0.468 / −0.205 |
  | t8-1x10, 10 min | 9 | +12 / 2.219 | +1.5 / 0.126 | 0.162 / −0.299 |
  | H, 125 %, 10 min | 11 | +9.7 / 0.623 | +1.4 / 0.109 | 0.049 / −0.02 |
  | H, 100 %, 10 min | 11 | +3.8 / −1.091 | +1.2 / 0.235 | 1.14 / 0.054 |
  | t6-1x10 (6-max), 10 min | 7 | +5.8 / −1.775 | +2 / 0.058 | −0.012 / −0.258 |
  | M, 125 %, 20 min | 19 / 17 | +1.9 / 0.3 | +1.7 / 0.095 | 1.09 / 0.058 |
  | S, 100 %, 60 min | 57 | +4.5 / 0.301 | +4.5 / 0.119 | 0.039 / −0.061 |
  | R, 100 %, 120 min | 97 | +4 / −0.015 | +5.9 / 0.015 | −0.021 / −0.044 |
  | b62-t8-1x10: the 6.2 ZIP in the same run, 10 min | 9 | +3 / −0.295 | +3.2 / −0.094 | 1.454 / −0.01 |

  Over every judged fixture series (43 in this run, 43 in 47951355570): private bytes at most 0.348 MB/min over the second half (3.414
  before), working set at most 0.57 MB/min (1.743 before). The 6.2 ZIP's b62-t8-1x10 and the 6.3 ZIP's t8-1x10 ran in the same run with
  9 table windows each: +3.2 MB / −0.094 MB/min and +1.5 / 0.126 (before the repair, in 47951355570: +3 / −0.295 and +12 / 2.219). L on
  your PC is the check that remains (PC instructions).
- **P with the lowered ten-table minimum (checkpoint 11):** the ten-table cash runs completed 19 (6-max) and 13 (8-max) hands against
  the minimum of 7; under the earlier minimum of 20 the six-max and eight-max runs would have failed, so P passes only with the lowered
  minimum. It stays recorded as a lowering (validation report 9.6).
- The two 120-minute cash runs read the whole record (entries let go by the tables and kept by the harness, Workbench log; simulator
  record): 8-max 3,537 of 3,537; 1,535 of 1,535 (gap 0; the longest window logged 6,537); 6-max 3,319 of 3,319; 1,319 of 1,319 (gap 0;
  the longest window logged 6,319).
- Warnings (eight runs): K (5 tables, tournament 6-max, 30 minutes): 1 press caught in flight by the injected close / reopen; K (8
  tables, tournament 8-max, 30 minutes): 1 press caught in flight by the injected close / reopen; P (5 tables, tournament 6-max, 5
  minutes): 1 press caught in flight by the injected close / reopen and 1 press with no reliable reading within 4 s while the injected
  minimise fault had the window minimised; P (8 tables, tournament 6-max, 5 minutes): 1 press with no reliable reading within 4 s while
  the injected minimise fault had the window minimised; P (5 tables, tournament 8-max, 5 minutes): 1 press with no reliable reading
  within 4 s while the injected minimise fault had the window minimised; t6-5x30: 1 press caught in flight by the injected close /
  reopen and 1 press with no reliable reading within 4 s while the injected minimise fault had the window minimised; t6-8x30: 1 press
  caught in flight by the injected close / reopen and 1 press with no reliable reading within 4 s while the injected minimise fault had
  the window minimised; t8-time-2x40: 1 press caught in flight by the injected close / reopen. The simulator applied all of them; each
  paused its table and none was repeated.
- Evidence of every action left unconfirmed where the simulator's record was read (6.3 ZIP, real windows): 19 presses cut by the host
  outage, none applied, late journal evidence "not applied" for each; 34 with no reliable reading within 4 s, all applied, "applied"
  for each; 7 interrupted by the emergency stop, all applied, "applied"; 57 caught in flight by the close / reopen fault, all applied
  (no late evidence: the window was gone). 0 disagreements.
- The 6.2 baselines passed the 6.2 judgement (harness 1.28 and 1.724 MB/min on its own samples; its system sampler judged no process,
  the samples spanning 593,344 and 599,705 ms); the 6.3 judgement of the same samples gives 0.231 and 3.15 MB/min, the cash run over
  the limit (its private bytes grew 2.668 MB/min).
- Totals: 65 gameplay runs of the 6.3 ZIP on real windows, 79,505 actions attempted, 78,521 confirmed (4 by the journal after their
  hand had ended), 294,989 raw frames, 0 fallbacks; no torn frame and no damaged stamp; 0 missing stamps; every frame back in the pool
  in 65 of 65 runs; 0 host communication failures, 0 unexpected pauses. The 20-workload matrix: 28,209 attempted, 27,833 confirmed. The
  12 one-table 10-minute runs of the 6.3 ZIP: harness slopes −1.679 to 0.161 MB/min.
- The offline profile (6.3 / 6.2 means): tournament 6-max +15.0 %, tournament 8-max +8.6 %, cash 6-max +2.4 %, cash 8-max +2.8 %;
  without the first repetition, which runs first on a fresh machine and was the slowest of the three 6.3 repetitions in three of the
  four formats: +12.5, +0.4, +1.3 and +2.5 %. The tournament 8-max repetitions of the 6.3 tree took 1.728, 1.369 and 1.320 ms per
  frame.
- Tables: `EightMax-0.37.0-Milestone-6.3-Validation.md` sections 6.1 (P), 6.3 (R, S, 120 minutes), 7.1 and 9.7.

### Development checkpoint 17: the final results published

- Final run 48689053177 ended (above): 44 of 45 jobs passed at the first attempt, and launcher V, which could not play there because
  the CI machine could not download the virtual display driver, passed at its second attempt (3840 × 2160 at 125 % on the CI virtual
  display). The run's conclusion is success.
- Validation report: the status header, section 2 (this run; development round 4), 3.4 and 3.5 (the one-table 10-minute runs a fourth
  time), 4.2 (the evidence of every action left unconfirmed), 5 (frames), 6.1 (P), 6.3 (R, S and the 120-minute cash runs), 7.1 (the
  jobs, the matrix and its notes), 8 (V at its second attempt), 9.7 (the fixture before and after the repair, on Windows) and 11. The
  PC instructions name this run's result in their opening paragraph. `DELIVERABLES-0.37.0-Milestone-6.3.sha256` regenerated.
- Checked before writing that every press an injected minimise, emergency stop or close / reopen left uncertain paused its table: each
  press with no reliable reading while the minimise fault had the window minimised has its safety pause (cause `unconfirmed-input`) in
  the run's fault log, as many pauses as presses in every job (49 presses on real and in-process windows); each press cut by the
  emergency stop recorded `SAFETY_PAUSED`; each press caught in flight by the close / reopen fault recorded `TARGET_LOST`, and the
  controller pauses a table whose window is lost (`src/simulator-controls.js`). None was repeated: the journal counted no duplicate
  (`journalDuplicates` 0 in all 275 records of the 6.3 ZIP's runs).
- **A reporting defect, found in this analysis and not repaired.** The capacity summary (`tools/capacity-0370m63.cjs`, in the package)
  takes a process to be its name and its id. Windows gave a new table window the id of a closed one in R and in S's tournament run of
  every final run, and the summary counted the two windows as one: R opened 97 table windows each time (the summary: 94 in round 2, 95,
  93 and 95 in the three final runs) and S's tournament run 57 (the summary: 54, 54 and 56). No other run of the three final runs had a
  reused id. The summary's CPU time per role leaves out the earlier window of each reused id, 1.8 to 7 % of the table windows' CPU time
  in these runs (R in the last run: 163.3 of 166.3 CPU seconds; the summary printed 2.3 % of one core, which the right count also gives
  to one decimal). Peak working set and the most windows at once are summed per sample and are right. The memory judgement keys a
  process by its start time as well and is not affected. The defect changes no verdict and was found after the release ZIP and its
  final run, so the ZIP was not rebuilt for it; validation report 6.3 and 11. Recommended next: key the summary's processes by their
  start time too.
- The first count of R's windows for 9.7 gave 98: the growth report keeps a sample without a start time (a window that was exiting) as
  a process lifetime of its own. It is one sample long and never judged, so no verdict depends on it; 9.7 counts the windows opened,
  97.
- Open: L and then V on your PC on the release ZIP `9c2d8243…acf5` (PC instructions); Microsoft's answer to a report of the Defender
  verdict as an incorrect detection, and code signing, which is your decision; the test isolation of `tests/http-029.test.cjs` on
  Linux; why the 6.3 profile process collects garbage more often in the offline profile of tournament 6-max; the 4K script's retry,
  which has not had to retry yet; the capacity summary's count above.

### Development checkpoint 18: L and V on your PC with the release ZIP

- Your PC ran L and then V on the release ZIP `9c2d8243…acf5` on 11 December 2026, at 3840 × 2160 and 125 % (the display line of every
  run): all five runs passed. L: tournament 8-max one table 560 of 563 confirmed, harness 0.185 MB/min; cash 6-max one table 628 of
  632, −0.916. V: tournament one table 561 of 563, 0.163; cash one table 624 of 629, −0.014; tournament two tables 353 of 360, 0.256.
  Every judged process within the unchanged limits (5, 5, 5, 5 and 6 judged).
- The simulator fixture: L's tournament run +1.7 MB and 0.247 MB/min (10 December, on `2883bf3f…5bd6`: +14.6 MB and 3.893 MB/min, the
  failure); all five series judged and within the limits; private bytes +1.6 to +2.3 MB, at most 0.269 MB/min. Windows did not trim the
  fixture's working set on your PC.
- Which ZIP ran: the results record the application version (0.37.0) and the EightMax 5.1 build (`7d08acc7eb4577ee`), both the same in
  the previous ZIP, and not the ZIP's checksum. The fixture's behaviour identifies the release ZIP's code: at each of the ten window
  reopens of a one-table tournament run its private bytes rose 3.17 MB on average in your L of 10 December, 3.11 in your V of 10
  December and 3.11 in CI's L on `2883bf3f…5bd6` (one set of frame buffers is 3,200,500 bytes), and −0.02 (your L), 0.17 (your V) and
  −0.07 (CI's L on `9c2d8243…acf5`) with the release ZIP.
- Evidence: 21 operations not confirmed. 6 were refused before any press (5 safety refusals, 1 invalid target). 15 were presses inside
  injected faults, each consistent with the simulator's record: 7 caught in flight by the close / reopen fault (applied), 5 with no
  reliable reading while the window was minimised (applied; 5 safety pauses with cause `unconfirmed-input` in the fault logs, one per
  press), 1 interrupted by the emergency stop (applied; `SAFETY_PAUSED`) and 2 cut by the host outage (not applied; the late journal
  evidence agrees; the fault log records each table's safety pause, cause `unconfirmed-input`). `journalDuplicates` 0 in every run.
- Frames: 10,209 raw, 0 fallbacks, 0 missing stamps, every frame back in the pool (5 of 5). 3 torn frames and 1 damaged stamp were
  refused: `src/simulator-controls.js` returns `torn-frame` and `stamp-damaged` for them as refused readings, and confirmation skips a
  torn frame. Your runs of 10 December had 12 torn frames; the three CI final runs, on their virtual displays, had 0, 3 and 0
  (validation report, section 5).
- Your diagnostic ZIPs stay with you: only these figures are in the records. Validation report: the status, section 8 (the block of 11
  December), 9.7, section 11 (now "Open") and its closing line. The status line says that every required check passed and, in the same
  sentence, that launcher P's ten-table cash hands passed only against the minimum lowered in 9.6. PC instructions: the opening
  paragraph and the results of 11 December. `DELIVERABLES-0.37.0-Milestone-6.3.sha256` regenerated.
