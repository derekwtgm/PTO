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
| P1 | Captured frames as raw pixels: a new host route returns the window's pixels (no PNG, no base64, no JSON), read by the Node client into a reusable buffer pool. Frames that are kept are reference-counted, and a released buffer is detached, so a stale reference fails loudly instead of reading another frame. | implemented; round 1 measures it |
| P1 | The simulator reuses its render and PNG buffers. | planned |
| P1 | Memory judgement: the same run window for every process and both samplers (judged when the run is at least 10 minutes), the sampler cadence corrected, signed growth figures, the slope's standard error and the trim reported. Limits unchanged. | implemented; replayed on the 6.2 samples (below) |
| P1 | Working-set trim probe on the runner (CI only). | round 0 |
| P2 | One request that waits on the host until the status strip changes, then returns the whole frame. An action journal drawn by the simulator (the last action accepted from the window: count, hand, type, amount) confirms a press after the hand has moved on and detects an input the Workbench did not account for. An outcome that is still uncertain keeps the safe pause. | implemented; tested on the simulated host; round 1 on Windows |
| P3 | A second revision stamp at the top of the frame, so a frame combined from two renders is refused. Scenario tests for seat changes, hand transitions, eliminations, side pots and interrupted captures. | stamp implemented (with the journal); scenario tests planned |
| P4 | 1, 2, 5, 8 and 10 tables; tournament and cash; six- and eight-max; CPU, RAM, latency and errors; endurance. | round 0: 10 tables on 6.2 |
| P5 | Regression suites, a 6.2 comparison, a 3840 × 2160 / 125 % attempt through a virtual display driver, the release, reports and checksums. | round 0: 4K attempt |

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
