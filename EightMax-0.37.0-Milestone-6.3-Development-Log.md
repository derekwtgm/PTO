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
| P1 | Captured frames as raw pixels: a new host route returns the window's pixels (no PNG, no base64, no JSON), read by the Node client into a reusable buffer pool. Frames that are kept are reference-counted, and a released buffer is detached, so a stale reference fails loudly instead of reading another frame. | in progress |
| P1 | The simulator reuses its render and PNG buffers. | planned |
| P1 | Memory judgement: the same run window for every process and both samplers (judged when the run is at least 10 minutes), the sampler cadence corrected, signed growth figures, the slope's standard error and the trim reported. Limits unchanged. | planned |
| P1 | Working-set trim probe on the runner (CI only). | round 0 |
| P2 | One request that waits on the host until the status strip changes, then returns the whole frame. An action journal drawn by the simulator (the last action accepted from the window: count, hand, type, amount) confirms a press after the hand has moved on and detects an input the Workbench did not account for. An outcome that is still uncertain keeps the safe pause. | planned |
| P3 | A second revision stamp at the top of the frame, so a frame combined from two renders is refused. Scenario tests for seat changes, hand transitions, eliminations, side pots and interrupted captures. | planned |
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
