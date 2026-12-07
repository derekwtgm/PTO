# EightMax Test Workbench 0.37.0 Milestone 6.2: validation report

**Acceptance status: OPEN.** The package is release candidate 2 (RC2, section 1): release candidate 1 (RC1) with development rounds 7 and 8, which keep less data per action in the harness (sections 4.5 and 4.7). RC2's final Windows run on its exact ZIP ([47805938096](https://github.com/derekwtgm/PTO/actions/runs/47805938096)) ended **failure** (section 6.1). Four 10-minute runs failed the memory check, three of them one-table runs on the harness's own slope, as in RC1's final run ([47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955), section 6.2). Option K and the 5- and 8-table workloads lost and misdirected no press. Every other job passed, except the Milestone 6.1 baseline acceptance, which reproduced the 6.1 misdirected press with the 6.1 code. The one-table memory failure is **not resolved**. Rounds 7 and 8 halved the harness's retained growth, which the 30-minute runs measure clearly. They did not lower the 10-minute one-table slope, which the working-set trim and the frames in flight decide (4.6, 4.8). The runs at 3840 × 2160 / 125 % on the target PC have not been done; see
`EightMax-0.37.0-Milestone-6.2-PC-Test-Instructions.md`. Nothing in this report was run on the user's PC. Every Windows result comes from
GitHub-hosted `windows-latest` (Windows Server 2025 Datacenter, 4 logical processors, 16 GB, one virtual display at 1920 × 1080, set to
100 % or 125 % scaling per job). That display cannot show 3840 × 2160.

## 1. Release

| | |
|---|---|
| ZIP | `EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip`, release candidate 2 (RC2), 83,075,379 bytes, 1,749 entries |
| SHA-256 | `2cc004723445d39b213f8c5c816a3f29ac9a0cc112e8aeca4366cc6be45aefed` |
| Replaces | release candidate 1 (RC1), `8f22dd424a9c374875be023e3bb8196f988e793425ddd4e50584d6dfa720af59` (83,056,697 bytes, 1,747 entries), whose final run [47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955) failed the one-table memory slope (6.2). RC2 adds development rounds 7 and 8 (4.5, 4.7): 11 files changed and 2 tests added, none removed. The changed files are `src/action-timeline.js`, `src/simulator-controls.js`, three harness tools, the targeted-test list and its test, `START.html`, `SHA256SUMS.txt`, `docs/CHANGELOG.md` and the release record. All 13 Windows executables are byte-identical to RC1's |
| Branch | `workbench-0370-milestone-6.2`, created from the head of `workbench-0370-milestone-6.1` |
| Source | `m370m62-overlay/`: every file that differs from the Milestone 6.1 ZIP (59 files besides the rebuilt executables; none deleted). The three rebuilt executables are in the ZIP, with their SHA-256 in `BUILD-IDENTITY-0.37.0-Milestone-6.2.json` |
| Baseline | Milestone 6.1 ZIP `3fec6b61…b47c`, CI run [47720783184](https://github.com/derekwtgm/PTO/actions/runs/47720783184), local acceptance report of 6 December 2026 |
| Version | application 0.37.0 (`src/engine.js` unchanged); desktop host assembly 0.37.0.8, `0.37.0-m6.2`; input driver `0.37.0-m6.2` |
| Rebuilt on Windows | `EightMaxWorkbench.exe` `239a7733…0785`, `EightMaxInput.exe` `bcf5096a…ae08`, `EightMaxTestTable.exe` `f0c32d70…783d` (CI run [47781843071](https://github.com/derekwtgm/PTO/actions/runs/47781843071), build job; record `evidence/0.37.0-m62/build/m62-build.json`). After round 2 the input driver's sources changed in rounds 3 and 4 (`Driver.cs`, `Platform.cs`) and the host's in round 6 (`DesktopHost.cs`). The .NET Framework compiler does not build reproducibly, so the test table has a new hash too |
| Unchanged | EightMax 5.1 `native/mwcli.exe` `b3e675bf…2f72`, `EightMaxCapture.exe`, `EightMaxWgc.exe`, the Node.js runtime, `src/engine.js` |
| Package check | `tools/make-release-0370m62.py verify` from a fresh extraction into a path with spaces: OK (`ZIP-VERIFICATION-0.37.0-Milestone-6.2.json`) |

Unchanged and verified by tests: no solver is connected, native decision execution stays disabled, imported strategies are not connected
to gameplay, input goes only to the bundled simulator windows, and no newer engine is in the package. The press interlock, the emergency
stop, the process ownership checks and the rule that a rejected or uncertain press is never repeated are unchanged. The memory limits are
unchanged.

## 2. CI runs

| run | what | result |
|---|---|---|
| [47751370319](https://github.com/derekwtgm/PTO/actions/runs/47751370319) | development round 1: Windows build; targeted regressions; capture tear probe at 100 % and 125 %; host probe; one-table runs on the Milestone 6.1 and the round-1 Milestone 6.2 code; 20-minute, heap-snapshot and two-table runs; the overlapping-faults control; 5 and 8 tables with the Milestone 6.1 raise and with two await variants | **failure**. Targeted: 196 of 199 passed, 1 skipped, 2 failed (an M6.1 test still expected the 6.1 version string; a new raise-mode test was wrong); both corrected. Probe: no result, because the real five-table load already held the single-instance host port. Workloads: 18 runs; results in sections 4 and 5 |
| [47759443354](https://github.com/derekwtgm/PTO/actions/runs/47759443354) | development round 2: Windows build of the 6.2 executables; targeted; probe beside a simulator-only eight-table load; one-table 10-minute runs, 3 with the harness young generation pinned and 2 without per format; 20-minute runs; heap snapshots; two tables; faults every 30 s; the overlapping-faults control; 8 tables with the await raise (twice) and with the 6.1 raise; 5 tables tournament and cash with the await raise | **failure**. Targeted: 205 of 206 passed, 1 skipped (by design: on Windows the real test window is covered elsewhere). Probe: 0 busy, 0 `fetch failed` under load (section 5.4). Workloads: 21 runs, 17 PASS, 4 FAIL: the two unpinned one-table control runs failed the memory slope (`c6-1x10-d1` 2.742, `t8-1x10-d1` 2.320 MB/min); `t6-5x30-a` (await) and `t8-8x30-fallback` (6.1 raise) each lost one press to the raise family, which safety-paused the table |
| [47769056464](https://github.com/derekwtgm/PTO/actions/runs/47769056464) | development round 3: Windows build of the driver with pointer re-arrival; targeted; the eight 5- and 8-table workloads of the 20-workload matrix (30 minutes, every fault) with the new default; four of them with re-arrival on top of the 6.1 raise | **failure**: 7 of 12 runs failed, each because of a press lost after a raise at the press point (8 lost: 4 in 19,648 actions with re-arrival on the await raise, 4 in 9,808 on the 6.1 raise). The re-arrival did not help (5.1, 5.3) |
| [47772715382](https://github.com/derekwtgm/PTO/actions/runs/47772715382) | development round 4: Windows build of the driver with the press-guard repair; targeted; the two-table controls with the most window changes at 125 % (overlapping faults twice, a fault every 30 s once) | **success**: 3 of 3 passed. The misdirected press that the overlapping-faults control provokes was refused, and play went on without a false manual override (5.3) |
| [47775072739](https://github.com/derekwtgm/PTO/actions/runs/47775072739) | development round 5: the round-4 build with raise before the motion (await raise, no re-arrival; every 5-table workload twice, two 8-table workloads) and a 30 ms stability check (two runs); 30 minutes, every fault | **failure**: 2 of 12 runs failed, each because an action the simulator had applied could not be confirmed before its hand ended (5.3). No press was lost (0 in 24,924 actions with raise before the motion). The 6.1 host refused 30 requests `host-busy` in 4 runs (5.4) |
| [47781843071](https://github.com/derekwtgm/PTO/actions/runs/47781843071) | development round 6: Windows build of the final sources (raise before the motion by default; host slot release, holder records, thread-pool minimum); targeted; host probe; the eight 5- and 8-table workloads at the release defaults | **failure**, in the targeted job only: 227 of 231 passed, 3 skipped by design, and 1 failed, the release-record check. The record still named the round-4 executables until this build was adopted; it passes on the release tree. Probe: 0 busy and 0 `fetch failed` at every level, beside the load and idle (5.4). Workloads: **8 of 8 PASS**, 0 lost presses in 20,043 attempted actions (5.3) |
| [47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955) | **final, RC1**: the exact ZIP of release candidate 1: package, Linux suites, launcher I, H, J, L, M and K, dialog, startup, full acceptance (Milestone 6.2 and 6.1), profile, probe, the original 20-workload matrix | **failure**: 3 of the 20 sustained workloads failed the harness memory slope (one table, 10 minutes: `t6-1x10` 2.795, `t8-1x10` 2.329, `c6-1x10` 3.137 MB/min); 17 passed, 4 of them with a warning for uncertain presses inside injected faults. 0 rejected and 0 misdirected presses in 27,639 actions. Every other job passed; the Linux job by its rule, with 1 failure in the parallel suite that passed alone 3 times of 3 (section 6) |
| [47796892409](https://github.com/derekwtgm/PTO/actions/runs/47796892409) | development round 7: RC1's ZIP (SHA-256 checked) with `m370m62-r7/` applied, which keeps the harness's whole-run stores as numbers (4.5); targeted tests; 12 one-table 10-minute runs beside 4 on the unchanged ZIP; two 20-minute runs | **failure**: 2 of 18 runs failed the memory slope, `r7-t6-1x10-c` (3.216, through captured frames in flight) and `rc1-c6-1x10` on the unchanged ZIP (2.258). Round 7 passed 11 of 12 runs at 10 minutes and 2 of 2 at 20 minutes, and halved the harness's committed growth (4.5). Targeted: 166 of 167 passed, 1 skipped (by design, as in every round), 0 failed |
| [47805938096](https://github.com/derekwtgm/PTO/actions/runs/47805938096) | **final, RC2**: the exact ZIP of release candidate 2 (rounds 7 and 8 adopted), with the same jobs as RC1's final run | **failure**. Four 10-minute runs failed the memory check: `t6-1x10` 3.055 and `c6-1x10` 2.808 MB/min in the matrix, and option H at 125 % (tournament, one table) 2.428, on the harness's own slope; option H at 100 % (tournament, two tables) through the system sampler's judgement, 2.676 (4.8). The Milestone 6.1 baseline acceptance reproduced the 6.1 misdirected press. 0 rejected and 0 misdirected presses in the 27,830 actions of the matrix and the 5,041 of option K. Every other job passed, the Linux suites with no failure (section 6.1) |

Development rounds run a tree assembled from the Milestone 6.1 ZIP and the overlay, with executables built in the same run. The final
run uses only the committed ZIP, checked against its SHA-256 in every job.

## 3. Seating contradiction, one-table tournament hand 22 → 23

### 3.1 Replay: where the values first diverge

The published sequence was replayed through rendering, capture, recognition and tracking (`tools/boundary-replay-0370m62.cjs`, synthetic
mode). The bundled simulator dealer plays hand 22 to its settlement and opens hand 23. Every frame is rendered as the window shows it
(table and status strip) and read by the production status-strip reader, table reader and hand tracker. Seats 3 and 5, the hand numbers
and the revisions are the published ones. The other seats are assumptions consistent with them, named in the tool.

- Revision 140 (hand 22 settled) and revision 141 (hand 23 opened) are each read correctly as whole frames: hand, revision and every seat.
- No single rendered frame produces the refused observation. A capture that combines the two frames does: the table rows of revision 141
  (hand 23) over the status strip of revision 140, read with revision 140's view seat. Its hand comes from the table (23), its revision
  from the strip (140), and its seats are revision 141's stacks rotated by the difference between the two view seats. That gives seat 3
  at 0 and seat 5 at 1,110, as published.
- **First divergence: the revision.** The strip names revision 140 while the table already shows hand 23. The seat values follow from it,
  because the seat rotation is taken from the strip's frame.
- The Milestone 6.1 tracker refused that reading as a seating contradiction (correct) and then abandoned hand 23. So the next, correct
  reading was refused too (`untracked-hand`). That turned one bad capture into a blocked recovery.

### 3.2 Repair

- `src/hand-state.js`, `src/boundary-trace.js`, `src/simulator-controls.js`: a reading is checked against the frame its status strip names
  before any other check. A revision accepted before and now read with other content, or a strip whose "hand in progress" bit disagrees
  with the table's hand-over banner, is refused as **`frame-mismatch`**. The hand is not made untracked, and a boundary trace is written.
  The same content read three times in a row is a stable picture and is checked like any other reading.
- A refused opening reading no longer abandons the hand at once: the next reading of the same hand is checked as its opening, and a
  second refusal confirms the contradiction.
- Genuine contradictions keep their codes and are still refused. Tests: a consistent frame whose seating disagrees with the settlement is
  refused on every reading, and a contradiction read twice is not reopened (`tests/seating-replay-0370m62.test.cjs`); the 6.1 hand 13 → 14
  elimination contradiction (`tests/boundary-trace-0370m61.test.cjs`); readings that contradict the rules (pot, controls, board, a folded
  seat coming back, wrong actor; `tests/hand-tracker.test.cjs`); a contradicting reading that was never accepted still becomes a
  persistent contradiction (`tests/late-frame-0370m6.test.cjs`).
- Two existing tests needed new expectations. `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md` lists both:
  - In `tests/hand-state.test.cjs`, each defective reading is now a reading of the next revision and is refused with the same code as
    before. Previously it carried the revision just accepted, which the frame check now refuses first. A new case covers the same
    revision read with other content (`frame-mismatch`).
  - `tests/windows-findings-0362m3.test.cjs` lists `frame-mismatch` among the unreadable codes.

### 3.3 Regression

`tests/seating-replay-0370m62.test.cjs` (deterministic, no window): the published event sequence; the combined observation is refused as
`frame-mismatch`; the next valid observation of hand 23 is accepted and the hand is tracked; a genuine seating contradiction in the same
transition is still refused; every capture that combines the two frames, at every tear row and in both directions, is refused and the next
correct reading accepted. `tests/tear-probe-0370m62.test.cjs` checks how a combined capture is recognised (rows, child control, strip).

### 3.4 Windows evidence

- Capture tear probe (`tools/tear-probe-0370m62.cjs`, run 47751370319; one bundled window repainted every 20 ms for 120 s; no input). Both
  capture methods returned combined frames at both scales. PrintWindow, the method the gameplay harness uses: 52 of 1,843 captures at
  100 % and 81 of 1,513 at 125 %. Screen copy: 151 of 2,096 and 193 of 1,694. Most disagreed only under the child controls, which paint
  the frame pixels under them themselves. 4 to 12 per method and scale also tore within the window's own rows. The status strip disagreed
  with the rows in 0 (PrintWindow, 100 %), 1 (PrintWindow, 125 %), 2 (screen copy, 100 %) and 1 (screen copy, 125 %, with a row tear)
  captures. The window changed far faster than in play, so these are rates under stress, not rates to expect in play. The probe confirms
  what the replay needs: one capture can combine two frames.
- A combined frame was **captured on Windows** in run 47759443354 (one-table tournament, `m62-t8-1x10-d2`, 125 %). The reading was refused as
  `frame-mismatch` (a warning by design) and the run went on to PASS. Exact replay of its boundary trace with the simulator's event log
  (`--trace … --oracle oracle-table-01.jsonl`):
  > first divergence at frame 104: hand: the strip revision 42 is hand 7 in the simulator, the table shows hand 6; the seats read are the
  > simulator's stacks of revision 40 (hand 6) moved 0 places (8 of 8 seats match)

  Here the strip came from the new frame and the table from the old one, the reverse of the 6.1 case. Both directions are refused.
- Rounds 1 to 5: 4 `frame-mismatch` refusals and 0 seating contradictions in 66 gameplay runs. They were in round 2 `m62-t8-1x10-d2`,
  round 3 `m62-t8-8x30-fr` (twice) and round 5 `m62-t8-5x30-pm1`. Each was refused, the next whole frame was accepted, and play went on.
  The round-5 one was also replayed exactly. First divergence at frame 183: the strip's revision 82 is hand 6 in the simulator, the
  table shows hand 5, and the seats read are revision 80's stacks (hand 5) moved 5 places (8 of 8 seats match). As in round 2, the
  strip came from the new frame and the table from the old one. Round 6: 0 `frame-mismatch` refusals and 0 seating contradictions in the eight heavy runs.

### 3.5 Trace files

The fix was built from the published event sequence. Exact replay of the 6.1 PC frame needs
`boundary-M1-1-t1-g5-h23-seating-contradiction.json` and `fx-1/oracle-table-01-g5.jsonl` from the 6.1 diagnostic ZIP. Those files
contain machine-local details and stay with the user. The PC instructions ask for them through a private channel, or give the one-line
command to run the replay locally and return only its result.

## 4. One-table harness memory

### 4.1 What is judged (unchanged)

The gameplay harness's own resident memory (RSS = working set on Windows), sampled every 5 s: growth (mean of the last third minus mean of
the first third) at most 25 % of the first third + 64 MB, and slope over the second half below 2 MB/min, judged from 10 minutes. The 10-
minute judgement, the limits and the raw samples are unchanged. Every run now also records the Node flags it ran with
(`memoryGrowth.harnessRuntime`).

### 4.2 Causes

| candidate | evidence | share of the failing slopes |
|---|---|---|
| **retained data** | Heap snapshots at 300 s and 900 s of a one-table 20-minute run (47759443354, `m62-t8-1x20-heap`): +5.04 MB in 10 min = 0.5 MB/min. By retaining path: timeline store 1.21 MB, card-template cache 0.30 MB, event log 0.65 MB, the raw memory samples 0.25 MB; 1.53 MB is one decision frame in flight at 900 s (not accumulation). Heap after each major collection: +0.24 to +0.39 MB/min in every run of rounds 1 and 2, one table or two; +0.37 to +0.57 MB/min in the one-table runs of RC1's final run, about 7–10 KB per action. | the underlying growth, in every run. Once the young generation was pinned it decided the slope: in the failing runs of RC1's final run V8's committed heap grew 2–3 times as fast as the live data (4.4) |
| **raw evidence frames** (6.1 code) | Each unconfirmed input kept its two raw frames to the end of the run: +3.05 MB each at 125 % (round 1, one-table cash: array buffers surviving a full collection rose 3.05 MB at each of 5 unconfirmed inputs). | up to 1.5 MB/min when they fall in the judged half |
| **diagnostics recorder** (6.1 code) | kept up to 50,000 events (every event of a 10- or 20-minute run, about 520 bytes each). Its only reader writes the last 1,500. | about 0.2 MB/min |
| **allocation pattern: V8 young generation** | In every failing 10-minute one-table run the committed heap dropped 33–40 MB at the minimise fault (235–240 s). For about 10 s nothing is captured, V8 measures a low allocation rate and shrinks the young generation from 32 MB to 1 MB at its next collection. It then regrows in steps over about 70 s (e.g. `m62-t8-1x10-d1`: 59.9 → 26.9 → 31.1 → 40.1 → 41.4 → 57.6 MB between 230 s and 310 s), into the judged half that starts at 300 s. | the main part of the 2.07–2.74 MB/min failures without the pinning (rounds 1 and 2). Pinned since round 2; 3 of 16 pinned runs still failed (4.4) |
| **working-set trimming** (RC1's final run) | In every one-table run of RC1's final matrix, Windows trimmed the working set of every process of the run between about 2 and 5 minutes into the run, with about 13 GB free (desktop host 39 → 17 MB, input driver 34 → 16 MB; harness 133 → 93 MB in `c6-1x10`). The harness's working set, which is the judged RSS, then regrew with its committed memory through the judged half. | with the sampling scatter, it decides whether a pinned 10-minute run crosses 2 MB/min (4.4) |
| **sampling** | Each sample catches 0–12 decoded frames in flight (array buffers 17–50 MB). Residual standard deviation of RSS around the trend 5.6–8.3 MB: standard error of the slope 0.5–0.7 MB/min for a 10-minute run, 0.2 MB/min for 20 minutes. | noise in both directions; it does not create the failures but widens the spread |

Two tables are not immune. The second table does not stop the shrink (round 1 `m62-t8-2x20` dropped 38 MB at 310 s too). It passed
because the drop and the regrowth both fell in the first half. The one two-table run that failed without the pinning confirms the
mechanism: the round-1 overlapping-faults control (`m62-t8-2x20-overlap`, 2.289 MB/min). At 7.5 minutes a press reached the desktop
because its table was minimised at that instant. The driver refused it (`press-misdirected`), but then read its own release move as
manual input, and both tables yielded (`manual-override`; a driver defect, repaired in round 4, section 5.2). For the remaining 12.5
minutes the harness sent no input: 263 confirmed actions in all (133 and 130), then 1,309 safety refusals made before any input. Its
committed heap then dropped and regrew three times in the judged half (−27 MB at 650 s, −37 MB at 765 s, −27 MB at 965 s, each regrown within
about 75 s). With the pinning, the same control passed in round 2 (0.956 MB/min).

### 4.3 Repairs

- Evidence frames are kept as the lossless PNG the evidence files always held, from the moment the record is made
  (`tools/evidence-frames-0370m62.cjs`). The bytes written are the same.
- The diagnostics recorder of a multi-table run keeps 2,000 events (its dump writes the last 1,500; counts unchanged).
- A finished table releases its frames when it retires.
- The harness is started with `--min-semi-space-size=16 --max-semi-space-size=16` (V8's default maximum, the size it has during play).
  V8 can still release the second semi-space (−16 to −24 MB) but recommits it at the next young collection, within 5 s
  (`m62-t8-1x10-p1`: −20 MB at 235 s, back by 240 s), instead of regrowing from 1 MB over a minute. Old space and external memory are not
  pinned, so retained growth is measured as before.
- **Not sufficient.** With all four changes in RC1, 3 of the 10 one-table 10-minute runs of its final run failed (4.4).
  Development rounds 7 (4.5) and 8 (4.7) keep less data per action; RC2 contains both. RC2's final run still failed 3 of its 10
  one-table 10-minute runs (4.8).

### 4.4 Repeated runs

1920 × 1080 at 125 %, Normal speed, every fault (faults every 75 s in 10 minutes and 150 s in 20 minutes, as option H spaces them; one
run every 30 s). Harness RSS growth / allowance in MB, slope over the second half in MB/min (limit 2). "default" is Node's own young
generation, "pinned" the 6.2 flags. Rounds 1 and 2 are runs 47751370319 and 47759443354. RC1's final run, 47787250955, ran its ZIP:
its launcher options H (at 100 % and 125 %), L, M and J, and the one-table workloads of the sustained matrix (at 100 %, a fault every 86 s).
Every final-run report records the pinned flags.

| run | workload | code | format | tables | min | growth / allowed | slope | young generation | memory |
|---|---|---|---|---|---|---|---|---|---|
| 47751370319 | m61-c6-1x10 | m61 | cash 6-max | 1 | 10 | -21.2 / 97 | 0.166 | default (round 1) | PASS |
| 47751370319 | m61-c6-1x20 | m61 | cash 6-max | 1 | 20 | -0.1 / 94 | 0.324 | default (round 1) | PASS |
| 47751370319 | m61-t8-1x10 | m61 | tournament 8-max | 1 | 10 | -14.6 / 95 | -0.488 | default (round 1) | PASS |
| 47751370319 | m61-t8-1x20 | m61 | tournament 8-max | 1 | 20 | 0.6 / 94 | 1.259 | default (round 1) | PASS |
| 47751370319 | m62-c6-1x10-a | m62 | cash 6-max | 1 | 10 | -30.4 / 97 | 0.671 | default (round 1) | PASS |
| 47751370319 | m62-c6-1x10-b | m62 | cash 6-max | 1 | 10 | -25.2 / 98 | 2.067 | default (round 1) | FAIL |
| 47751370319 | m62-c6-1x20 | m62 | cash 6-max | 1 | 20 | -2.0 / 94 | 1.793 | default (round 1) | PASS |
| 47751370319 | m62-t8-1x10-a | m62 | tournament 8-max | 1 | 10 | -19.4 / 92 | 2.405 | default (round 1) | FAIL |
| 47751370319 | m62-t8-1x10-b | m62 | tournament 8-max | 1 | 10 | -20.8 / 94 | -0.616 | default (round 1) | PASS |
| 47751370319 | m62-t8-1x20 | m62 | tournament 8-max | 1 | 20 | 0.1 / 91 | 1.930 | default (round 1) | PASS |
| 47751370319 | m62-t8-1x20-heap | m62 | tournament 8-max | 1 | 20 | 14.3 / 90 | 2.506 | default (round 1) | FAIL |
| 47751370319 | m62-t8-2x20 | m62 | tournament 8-max | 2 | 20 | -5.1 / 92 | 1.344 | default (round 1) | PASS |
| 47751370319 | m62-t8-2x20-overlap | m62 | tournament 8-max | 2 | 20 | -20.6 / 92 | 2.289 | default (round 1) | FAIL |
| 47759443354 | m62-c6-1x10-d1 | m62 | cash 6-max | 1 | 10 | -26.7 / 97 | 2.742 | default | FAIL |
| 47759443354 | m62-c6-1x10-d2 | m62 | cash 6-max | 1 | 10 | -25.6 / 97 | 1.626 | default | PASS |
| 47759443354 | m62-c6-1x10-p1 | m62 | cash 6-max | 1 | 10 | -20.8 / 95 | 0.290 | pinned | PASS |
| 47759443354 | m62-c6-1x10-p2 | m62 | cash 6-max | 1 | 10 | -17.1 / 96 | 1.184 | pinned | PASS |
| 47759443354 | m62-c6-1x10-p3 | m62 | cash 6-max | 1 | 10 | -24.8 / 97 | -0.139 | pinned | PASS |
| 47759443354 | m62-c6-1x20-p | m62 | cash 6-max | 1 | 20 | 1.2 / 93 | 1.016 | pinned | PASS |
| 47759443354 | m62-t8-1x10-d1 | m62 | tournament 8-max | 1 | 10 | -22.5 / 93 | 2.320 | default | FAIL |
| 47759443354 | m62-t8-1x10-d2 | m62 | tournament 8-max | 1 | 10 | -19.2 / 94 | 0.496 | default | PASS |
| 47759443354 | m62-t8-1x10-p1 | m62 | tournament 8-max | 1 | 10 | -19.8 / 92 | 1.805 | pinned | PASS |
| 47759443354 | m62-t8-1x10-p2 | m62 | tournament 8-max | 1 | 10 | -25.5 / 93 | -0.230 | pinned | PASS |
| 47759443354 | m62-t8-1x10-p3 | m62 | tournament 8-max | 1 | 10 | -16.2 / 92 | 0.300 | pinned | PASS |
| 47759443354 | m62-t8-1x20-heap | m62 | tournament 8-max | 1 | 20 | 8.8 / 90 | 1.501 | pinned | PASS |
| 47759443354 | m62-t8-1x20-p | m62 | tournament 8-max | 1 | 20 | -7.4 / 90 | 0.234 | pinned | PASS |
| 47759443354 | m62-t8-2x20-f30 | m62 | tournament 8-max | 2 | 20 | -1.1 / 92 | 1.085 | pinned | PASS |
| 47759443354 | m62-t8-2x20-overlap | m62 | tournament 8-max | 2 | 20 | -1.6 / 92 | 0.956 | pinned | PASS |
| 47759443354 | m62-t8-2x20-p | m62 | tournament 8-max | 2 | 20 | -9.6 / 92 | -0.178 | pinned | PASS |
| 47772715382 | m62-t8-2x20-overlap-a | m62 | tournament 8-max | 2 | 20 | -5.3 / 93 | 1.000 | pinned | PASS |
| 47772715382 | m62-t8-2x20-overlap-b | m62 | tournament 8-max | 2 | 20 | -7.4 / 92 | 0.319 | pinned | PASS |
| 47772715382 | m62-t8-2x20-f30-r4 | m62 | tournament 8-max | 2 | 20 | -4.5 / 92 | 0.685 | pinned | PASS |
| 47787250955 | launcher H 100 %, c6 1 table | RC1 ZIP | cash 6-max | 1 | 10 | -23.8 / 96 | -0.931 | pinned | PASS |
| 47787250955 | launcher H 100 %, t8 1 table | RC1 ZIP | tournament 8-max | 1 | 10 | -17.5 / 93 | 1.154 | pinned | PASS |
| 47787250955 | launcher H 125 %, c6 1 table | RC1 ZIP | cash 6-max | 1 | 10 | -23.7 / 96 | 0.571 | pinned | PASS |
| 47787250955 | launcher H 125 %, t8 1 table | RC1 ZIP | tournament 8-max | 1 | 10 | -22.6 / 93 | 1.483 | pinned | PASS |
| 47787250955 | launcher L, c6 1 table | RC1 ZIP | cash 6-max | 1 | 10 | -26.2 / 97 | 1.153 | pinned | PASS |
| 47787250955 | launcher L, t8 1 table | RC1 ZIP | tournament 8-max | 1 | 10 | -18.4 / 93 | -2.040 | pinned | PASS |
| 47787250955 | matrix c6-1x10 (100 %) | RC1 ZIP | cash 6-max | 1 | 10 | -21.2 / 95 | **3.137** | pinned | **FAIL** |
| 47787250955 | matrix c8-1x10 (100 %) | RC1 ZIP | cash 8-max | 1 | 10 | -15.5 / 93 | 0.477 | pinned | PASS |
| 47787250955 | matrix t6-1x10 (100 %) | RC1 ZIP | tournament 6-max | 1 | 10 | -30.5 / 97 | **2.795** | pinned | **FAIL** |
| 47787250955 | matrix t8-1x10 (100 %) | RC1 ZIP | tournament 8-max | 1 | 10 | -18.0 / 92 | **2.329** | pinned | **FAIL** |
| 47787250955 | launcher M, c6 1 table | RC1 ZIP | cash 6-max | 1 | 20 | -7.9 / 94 | 0.349 | pinned | PASS |
| 47787250955 | launcher M, t8 1 table | RC1 ZIP | tournament 8-max | 1 | 20 | -8.1 / 91 | 0.552 | pinned | PASS |
| 47787250955 | launcher H 100 %, c6 2 tables | RC1 ZIP | cash 6-max | 2 | 10 | -30.0 / 98 | -0.180 | pinned | PASS |
| 47787250955 | launcher H 100 %, t8 2 tables | RC1 ZIP | tournament 8-max | 2 | 10 | -19.4 / 94 | -0.380 | pinned | PASS |
| 47787250955 | launcher H 125 %, c6 2 tables | RC1 ZIP | cash 6-max | 2 | 10 | -28.1 / 97 | -0.739 | pinned | PASS |
| 47787250955 | launcher H 125 %, t8 2 tables | RC1 ZIP | tournament 8-max | 2 | 10 | -24.9 / 96 | 0.144 | pinned | PASS |
| 47787250955 | launcher J | RC1 ZIP | tournament 8-max | 2 | 20 | -5.5 / 92 | 0.589 | pinned | PASS |

- **Rounds 1 and 2:** without the pinning, the 6.2 code failed 4 of 8 ten-minute one-table runs (2.067–2.742 MB/min). With it, 6 of 6
  passed (−0.230 to 1.805). On the same CI machines the Milestone 6.1 code passed all 4 of its round-1 one-table runs, but failed `c6-1x10`
  in the 6.1 final run (5.44 MB/min).
- **RC1's final run: 3 of 10 one-table 10-minute runs failed** (`c6-1x10` 3.137, `t6-1x10` 2.795, `t8-1x10` 2.329
  MB/min), all three in the sustained matrix at 100 %. The other 7 passed (−2.040 to 1.483). In all, **3 of 16 pinned one-table
  10-minute runs failed**. The pinning does not resolve the one-table failures. Every 20-minute one-table run passed (4 of 4,
  0.234–1.016), and so did every pinned two-table run in this table (11 of 11, −0.739 to 1.085) and in RC1's final matrix (8 of 8,
  −1.533 to 1.449, section 6.2).
- **What RC1's failing final-run workloads show** (second half of the run, harness process):
  - Live heap after each major collection grew 0.37–0.57 MB/min, about 7–10 KB per action at 51–57 actions a minute. The passing
    `c8-1x10` of the same matrix grew as fast (0.53 MB/min).
  - V8's committed heap (`heapTotal`) grew 1.2–1.4 MB/min, 2–3 times the live data, and the process's private bytes grew 1.9–2.8 MB/min.
  - Between about 2 and 5 minutes into the run, Windows trimmed the working set of every process of the run, with about 13 GB free.
    The harness's working set, which is the judged RSS, then regrew through the judged half (`c6-1x10`, means per minute: 133 MB in the
    second minute, 93 MB in the sixth, 105 MB in the ninth). In the passing `c8-1x10` the trim fell in the fourth minute and the working
    set stayed flat through the judged half (100 → 99 MB).
  - Sampling: the standard error of the judged slope is 0.55–0.74 MB/min at 10 minutes and 0.2 at 20 minutes.

  So the growth is real: data that the harness keeps for every action, with V8 committing 2–3 times as much memory as that data. Where
  the trim falls, together with the sampling scatter, decides whether a 10-minute one-table run crosses 2 MB/min. At Normal speed a one-table run
  plays 51–58 actions a minute and a two-table run 35–36, so one table accumulates the per-action data faster.
- **Comparison with the passing two-table run:** on the PC the two-table run measured 0.591 MB/min (20 minutes). The per-process figures
  of the PC runs are in the user's diagnostic ZIPs, which stayed with the user, so they are compared through the CI equivalents. Two
  tables, 20 minutes: −0.178 MB/min with the pinning (`m62-t8-2x20-p`), 1.344 without (round 1), 0.589 in RC1's final run (option J).
- **Status: not resolved.** RC1's `docs/CHANGELOG.md` listed the one-table memory slope under "Repaired"; its final run
  disproved this. RC2's changelog lists it as "Changed, not resolved". Development rounds 7 (4.5) and 8 (4.7) keep the harness's
  per-action data compact. RC2, with both, failed 3 of 10 again (4.8). Whether 3840 × 2160 changes the margin is unknown until options L
  and M run on the PC.

### 4.5 Development round 7: the harness's whole-run stores kept as numbers

Run [47796892409](https://github.com/derekwtgm/PTO/actions/runs/47796892409). RC1's ZIP (SHA-256 checked), with the
files of `m370m62-r7/` copied over it. The memory judgement, its limits and the raw samples are unchanged.

- **Action timelines** (`src/action-timeline.js`): one row of numbers per action, about 320 bytes instead of about 1,500. The summary is
  the same, byte for byte (test against the old store).
- **Host request log** (`tools/lifecycle-acceptance-0362m2.cjs`): one row of numbers per request, about 26 bytes instead of 90–190. Every
  check reads the same entries.
- **Raw resource samples** (`tools/resource-sampler-040.cjs`): written to the run's work folder as they are taken and read back at the
  end, so the raw output is the same. The harness's own samples now also record V8's committed size per heap space.
- Not changed: the per-table product log, kept tournaments and the rest of the live growth that the heap snapshots did not attribute.

Targeted tests on this tree (23 files): 166 of 167 passed, 1 skipped (by design), 0 failed.

**Results.** The run concluded **failure**: 1 of the 12 round-7 runs and 1 of the 4 RC1 runs beside them failed the slope.
1920 × 1080 at 100 %, Normal speed, every fault (a fault every 86 s in 10 minutes), the young generation pinned in every run. Columns, all
over the judged second half of the harness process, in MB/min: **judged** = the slope the harness judges (limit 2); **live** = the heap
after each major collection; **heapTotal** = V8's committed heap; **external** = array buffers and other external memory (mostly captured
frames); **rest** = RSS minus heapTotal minus external (code, the native heap and working-set effects); **private** = private bytes from
the system sampler. The judged slope is the sum of heapTotal, external and rest.

| run | code | judged | live | heapTotal | external | rest | private | memory |
|---|---|---|---|---|---|---|---|---|
| r7-c6-1x10-a | round 7 | 1.924 | 0.455 | 1.28 | −0.39 | 1.04 | 1.78 | PASS |
| r7-c6-1x10-b | round 7 | 1.850 | 0.446 | 1.26 | 0.25 | 0.34 | 0.95 | PASS |
| r7-c6-1x10-c | round 7 | 1.913 | 0.480 | 1.38 | −0.02 | 0.55 | 2.55 | PASS |
| r7-c8-1x10-a | round 7 | 0.955 | 0.408 | 0.83 | −0.79 | 0.91 | 0.41 | PASS |
| r7-c8-1x10-b | round 7 | −0.288 | 0.432 | 0.97 | −0.87 | −0.38 | 0.75 | PASS |
| r7-c8-1x10-c | round 7 | 1.155 | 0.425 | 0.25 | 0.18 | 0.73 | 1.81 | PASS |
| r7-t6-1x10-a | round 7 | −0.846 | 0.183 | 0.54 | 0.45 | −1.84 | 1.20 | PASS |
| r7-t6-1x10-b | round 7 | 1.068 | 0.230 | 0.74 | 0.08 | 0.24 | 0.59 | PASS |
| r7-t6-1x10-c | round 7 | **3.216** | 0.172 | 0.30 | **2.02** | 0.90 | 0.48 | **FAIL** |
| r7-t8-1x10-a | round 7 | 0.630 | 0.116 | 0.46 | −0.90 | 1.07 | 0.84 | PASS |
| r7-t8-1x10-b | round 7 | 0.386 | 0.096 | 0.39 | −0.42 | 0.41 | 0.78 | PASS |
| r7-t8-1x10-c | round 7 | −0.723 | 0.153 | 0.19 | −0.81 | −0.10 | −0.06 | PASS |
| rc1-c6-1x10 | RC1 ZIP | **2.258** | 0.561 | 1.55 | −0.65 | 1.36 | 2.39 | **FAIL** |
| rc1-c8-1x10 | RC1 ZIP | 1.358 | 0.576 | 1.57 | −0.01 | −0.21 | 3.32 | PASS |
| rc1-t6-1x10 | RC1 ZIP | −2.768 | 0.404 | 1.10 | −1.14 | −2.73 | 1.56 | PASS |
| rc1-t8-1x10 | RC1 ZIP | −2.022 | 0.410 | 0.94 | 0.43 | −3.39 | 2.23 | PASS |
| r7-c6-1x20 (20 min) | round 7 | 0.300 | 0.385 | 0.71 | 0.00 | −0.41 | 0.95 | PASS |
| r7-t8-1x20 (20 min) | round 7 | 0.887 | 0.116 | 0.29 | 0.12 | 0.47 | −0.06 | PASS |

- **What round 7 changed:** the live growth fell from 0.40–0.41 to 0.10–0.23 MB/min in the tournaments and from 0.56–0.58 to 0.41–0.48
  in cash. V8's committed heap grew 0.72 MB/min on average instead of 1.29, and private bytes 1.01 instead of 2.38. This is real memory
  the harness no longer takes.
- **What it did not change:** the judged slope. Round 7 passed 11 of 12 runs at 10 minutes (−0.846 to 3.216, mean 0.94) and 2 of 2 at
  20 minutes. RC1 beside it passed 3 of 4 (−2.768 to 2.258).
- **The round-7 failure** (`r7-t6-1x10-c`, 3.216) came from the captured frames, not from retained data: external memory +2.02 MB/min in
  the judged half, against live +0.17 and private bytes +0.48.
- **Cash keeps more per action:** about 6.6 KB per action after each major collection in the 20-minute cash run (0.385 MB/min at 58
  actions a minute), against about 2.2 KB in the 20-minute tournament (0.116 MB/min at 52). A heap snapshot of a one-table cash run (in-
  process fixture, between 60 s and 230 s) attributes most of the table's part to its action log (4.7).

### 4.6 What decides a 10-minute one-table slope

The judged slope is a least-squares slope over about 60 samples, so it splits exactly into the slopes of its parts (columns as in 4.5).
In the 20 one-table 10-minute runs with these figures (the 4 of RC1's final matrix, the 12 of round 7 and the 4 RC1 runs
beside them):

- **V8's committed heap** follows the live data: 1.37–1.74 MB/min in cash and 0.94–1.15 in the tournaments with RC1,
  0.25–1.38 and 0.19–0.74 with round 7.
- **External memory** is mostly captured frames that are not yet collected. Within one run it swings between about 27 and 58 MB from one
  5-second sample to the next. Its slope over the judged half ranged from −1.14 to +2.02 MB/min and decided `r7-t6-1x10-c`.
- **The rest** (code, the native heap, working-set effects) ranged from −3.39 to +1.58 MB/min. It contains the trim. Between about 2 and 5
  minutes into each run, Windows trimmed the working set of every process of the run together, gradually over 2–3 minutes, with about
  13 GB free (`c6-1x10` of RC1's final run: desktop host 38 → 17 MB, input driver 33 → 16 MB, harness 137 → 87 MB). Trimmed pages that are
  touched again return to the working set without new memory being committed: in `r7-t6-1x10-c` the working set rose 1.95 MB/min over
  the judged half while private bytes rose 0.48.
- In the three failing one-table runs of RC1's final run, the committed heap (1.15–1.37) and the rest (1.03–1.58) both contributed, and
  private bytes grew 1.93–2.73 MB/min. That growth was real commitment as well as a working-set effect.
- **At 20 minutes** the trim falls in the first half, and the two noise terms shrink to about a third (the standard error of a slope over
  twice the time, sampled at the same rate). Every pinned 20-minute one-table run passed: **6 of 6** (0.234–1.016 MB/min; rounds 2 and 7
  and option M of RC1's final run).

**Consequence.** With RC1, a one-table 10-minute run commits about 1–1.7 MB/min, and the frames in flight and the
working-set effects add a spread of about ±1–1.5 MB/min. A run fails when they line up. Round 7 roughly halves the committed growth (4.5),
yet a single run can still cross 2 MB/min through the frames in flight alone. A final run has 8–10 one-table 10-minute runs, so even
round 7's rate (1 failure in 12) leaves a real chance that one of them fails. These figures come from the hosted runner at 1920 × 1080;
the PC at 3840 × 2160 captures larger frames.

Two ways to make the judgement measure retained growth rather than these swings. I have not applied either: the limits and the
10-minute judgement were to stay unchanged, so the decision is yours. One is to judge the one-table workloads over 20 minutes (every
pinned run so far passed). The other is to judge the heap after each major collection, which neither the trim nor the frames in flight
move. **Correction:** an earlier version of this paragraph also named private bytes. The trim does not move them, but they contain the
frames in flight, and in RC2's final run 3 of the 10 one-table 10-minute runs had private-bytes slopes above 2 MB/min (4.8).

### 4.7 Development round 8 and release candidate 2

**What a table keeps per action.** A heap snapshot pair of a one-table cash run (the in-process fixture, at 60 s and 230 s, 1,576 actions
in between) grew 11.57 MB. Of that, 4.10 MB was the fixture's own in-memory event log, which exists only in the in-process fixture; the
Windows fixture writes it to a file. The table's action log took 4.74 MB, of which 2.96 MB were the timeline durations and 1.30 MB the
driver replies; it keeps up to 3,000 entries, so in a cash session it grows for the whole run, while a tournament table starts a new log
with every table. The same pair showed about one more bound function per action (715 → 2,292). The per-action wrapper of
`adapter.submit` was put back as a bound copy of the function it replaced, so every later submission went through one more layer. That
costs little memory (about 48 bytes per action) but has no bound.

**Round 8** (`src/simulator-controls.js`):
- All but the newest 20 entries of a table's log keep the driver reply (with its press trace) and the timeline as JSON text. The
  diagnostics export writes exactly the same text, and every field a check reads stays as it was. An entry shaped like a Windows one
  takes about 2.5 KB instead of about 3.8 KB (`tests/log-compaction-0370m62.test.cjs`, 3,000 entries).
- The wrapper puts back the exact function it replaced: after any number of actions the adapter has no own `submit` left.
- Expected effect on the judged slope: small, about 0.07 MB/min less live growth in cash at 58 actions a minute. A full table log of
  3,000 entries shrinks from about 11 MB to about 7.5 MB.
- Verified locally: the 3 new tests, the 72 related controller and harness tests, and the full Linux suite on the RC2 tree (1,439
  tests: 1,364 passed, 2 failed, 73 skipped; both failures are host tests that need a free port or a window manager, section 7). Its
  first Windows runs are those of RC2's final run (4.8, 6.1).

**Release candidate 2** is RC1 with rounds 7 and 8: JavaScript, tests and release files only; the 13 Windows executables are
byte-identical to RC1's (section 1). Its `docs/CHANGELOG.md` lists the one-table memory slope as "Changed, not resolved". Its final
run is in section 6.1, and its memory results in 4.8.

### 4.8 Release candidate 2's final run

Run [47805938096](https://github.com/derekwtgm/PTO/actions/runs/47805938096) (section 6.1) ran RC2's ZIP. The judgement, its
limits and the raw samples are unchanged. The table holds every gameplay run of options H, L, M and J and the one-table workloads of
the sustained matrix. Columns as in 4.5, in MB/min over the judged second half of the harness process.

| run | tables | min | judged | live | heapTotal | external | rest | private | memory |
|---|---|---|---|---|---|---|---|---|---|
| matrix t6-1x10 (100 %) | 1 | 10 | **3.055** | 0.213 | 0.54 | 0.42 | 2.09 | 1.02 | **FAIL** |
| matrix t8-1x10 (100 %) | 1 | 10 | 0.943 | 0.199 | 0.57 | 0.77 | −0.40 | 0.87 | PASS |
| matrix c6-1x10 (100 %) | 1 | 10 | **2.808** | 0.368 | 1.32 | −0.07 | 1.56 | 2.64 | **FAIL** |
| matrix c8-1x10 (100 %) | 1 | 10 | 0.834 | 0.315 | 0.45 | 0.60 | −0.22 | 2.54 | PASS |
| launcher H 100 %, c6 1 table | 1 | 10 | −0.290 | 0.105 | −0.21 | 0.10 | −0.18 | 1.98 | PASS |
| launcher H 100 %, t8 1 table | 1 | 10 | −0.086 | 0.077 | 0.31 | −0.54 | 0.14 | 1.00 | PASS |
| launcher H 125 %, c6 1 table | 1 | 10 | 1.957 | 0.086 | 0.11 | 0.65 | 1.19 | 2.85 | PASS |
| launcher H 125 %, t8 1 table | 1 | 10 | **2.428** | 0.181 | 0.73 | 0.55 | 1.14 | 0.94 | **FAIL** |
| launcher L, c6 1 table | 1 | 10 | −1.379 | 0.096 | −0.04 | −0.74 | −0.60 | 1.54 | PASS |
| launcher L, t8 1 table | 1 | 10 | 0.874 | 0.140 | 0.59 | 0.62 | −0.34 | 1.40 | PASS |
| launcher M, c6 1 table | 1 | 20 | 0.458 | −0.021 | −0.04 | 0.04 | 0.46 | 0.89 | PASS |
| launcher M, t8 1 table | 1 | 20 | 0.755 | 0.069 | 0.17 | 0.26 | 0.32 | 0.13 | PASS |
| launcher H 100 %, c6 2 tables | 2 | 10 | 0.762 | 0.246 | 0.80 | 0.10 | −0.13 | 2.39 | PASS |
| launcher H 100 %, t8 2 tables | 2 | 10 | 1.587 | 0.289 | 0.83 | 0.06 | 0.69 | 2.74 | **FAIL** (system sampler, below) |
| launcher H 125 %, c6 2 tables | 2 | 10 | −2.457 | 0.274 | 0.37 | −0.20 | −2.63 | 1.36 | PASS |
| launcher H 125 %, t8 2 tables | 2 | 10 | −0.741 | 0.260 | 0.35 | −0.13 | −0.96 | 0.42 | PASS |
| launcher J | 2 | 20 | 0.928 | 0.042 | 0.15 | 0.16 | 0.62 | 0.66 | PASS |

- **One table, 10 minutes: 3 of 10 failed**: `t6-1x10` 3.055, `c6-1x10` 2.808, and option H at 125 %, tournament, 2.428 MB/min.
  RC1's final run also failed 3 of 10. The mean judged slope of the ten runs was 1.11 MB/min with RC2 and 1.01 with RC1.
- **What rounds 7 and 8 changed, in the same ten workloads** (means, RC1 → RC2):
  - live heap after each major collection: 0.40 → 0.18 MB/min;
  - V8's committed heap: 1.28 → 0.44.

  The judged slope did not fall with them. The external and rest terms rose by about as much as the committed heap fell
  (−0.03 → +0.24 and −0.23 → +0.44), and each varies by more than ±1 MB/min from run to run (4.6). Private bytes, which contain the
  frames in flight, also did not fall (1.71 → 1.68).
- **Where a run is long enough to measure retained growth, the reduction is clear.** The 5- and 8-table 30-minute workloads of the
  matrix, RC1 → RC2:
  - harness growth over the run: 8.0 to 20.3 MB → −3.3 to +8.4 MB;
  - judged slope: 0.763–1.398 → 0.305–0.703 MB/min;
  - live heap after each major collection: 0.550–0.642 → 0.245–0.322;
  - private bytes: 0.90–1.69 → 0.47–0.70.

  The two 40-minute two-table workloads show the same: growth 8.9 and 5.3 MB → 1.4 and −3.0 MB, slope 0.632 and 0.319 → 0.373 and
  0.079 MB/min. So does option K (5 and 8 tables, 30 minutes): growth 6.2 and 15.3 MB → −3.6 and 0.6 MB, slope 0.827 and 1.506 →
  0.238 and 0.456.
- **The three one-table failures.**
  - `t6-1x10` and option H at 125 % came mostly from the rest term (+2.09 and +1.14): the working set refilling after a trim. Their
    working set rose 2.78 and 2.33 MB/min, but their private bytes only 1.02 and 0.94.
  - `c6-1x10` was committed memory: the committed heap rose 1.32 MB/min against 0.37 of live data, and private bytes 2.64.
- **Option H at 100 %, two tables: failed by the system sampler's judgement.** The bounded-memory check also judges each long-lived
  process from the system sampler (about one sample every 6.3 s), but only when that process's samples span at least 600,000 ms.
  - Across the 22 ten-minute runs of each final run, the harness's span was 592.6–599.3 s with RC1 and 593.0–600.6 s with RC2. This
    judgement therefore applies to a 10-minute run only by chance. It never applied in RC1's final run.
  - Here it applied: the span was 600.6 s, and six processes were judged. The harness failed at 2.676 MB/min (growth −29.8 MB, 95.5
    allowed).
  - The harness's own samples of the same working set over the same minutes gave 1.587 MB/min. The two samplers read the same quantity
    at different instants. The difference is within about two standard errors of a 10-minute slope (0.5–0.7 MB/min, 4.2).
  - The failure message prints the growth as `+-29.8 MB`, a formatting defect. It is not repaired.
- **Minutes 5 to 10 of the six 20-minute runs** of the two final runs (options M and J, a fault every 150 s): judged-RSS slopes from
  −1.76 to +0.91 MB/min. The first ten minutes show no growth trend that a 20-minute run would also show in its first half. The
  10-minute runs, however, place a fault every 75–86 s.
- **The two ways to judge retained growth** (4.6):
  - 20 minutes: every pinned one-table 20-minute run without heap snapshots has passed, 8 of 8 (0.234–1.016 MB/min, with option M
    of both final runs). The pinned heap-snapshot run passed too (1.501).
  - The heap after each major collection: −0.02 to +0.37 MB/min in every run of the table above. It sees no growth outside V8's
    heap.
  - Private bytes are no alternative at 10 minutes. Three of the ten one-table runs had slopes of 2.54–2.85 MB/min, and two of those
    passed the judged slope.
- **Status: not resolved.** Rounds 7 and 8 reduce what the harness keeps, which the 30-minute runs measure clearly. They do not change
  the outcome of the 10-minute one-table judgement, which the trim and the frames in flight decide. I have not changed the judgement:
  the limits and the 10-minute duration were to stay unchanged.

## 5. Input delivery

### 5.1 The three failures compared

| failure | where | what the traces show | family |
|---|---|---|---|
| lost release next to another table's minimise / restore | 6.1 PC (H two tables, J), 6.1 CI launcher H | table 1's button got mouse-down. While it was held, the harness restored table 2 (fault). Table 2 became active within 1 ms, table 1 got `WM_CANCELMODE` and lost capture. The release raised no click | **window change** |
| eight-table misdirected press | 6.1 CI `t8-8x30`, table 1 | the minimise fault had minimised table 4 (window generation 1) 6.4 s before table 1's press started and restored it 633 ms into the press. The restored window covered table 1's target when the button went down: the press reached table 4's window (`0x402F2`) and was released off any control there, so nothing was clicked, and the safety checks refused it. Table 1's window was not closed | **window change** |
| five-table rejected action | 6.1 CI: 8 rejected in the eight 5- and 8-table workloads (19,678 attempted actions: `c8-5x30` 3, `t8-5x30` 2, `c6-8x30`, `t6-8x30` and `t8-8x30` 1 each) | the target was covered at the press point and was raised (the 6.1 raise: `SetForegroundWindow`, then `BringWindowToTop` and a second `SetForegroundWindow`). The hit check then saw it on top. Within 5 ms after mouse-down it was deactivated and its control never captured the mouse: no button-down, no click. All 8 match this (`rejclass.py`) | **raise** |

Activation, hit checks, mouse-down and mouse-up, capture changes and the simulator's click receipt come from the driver's press trace and
the simulator window's own message trace, on one clock.

- **Window-change family:** the harness's own window changes (restore, reopen, close) overlapped another table's press, and the fixture
  answered before the window had applied the change. The lost release and the misdirected press are this family.
- **Raise family:** with a raise at the press point, the development rounds recorded 17 lost presses with the full activation trace in
  49,117 attempted actions (rounds 1 to 3, five- and eight-table workloads). That covers every variant tried: the 6.1 raise, the await
  raise, and each of them with the pointer re-arriving after the raise. All 17 share two things:
  1. the driver raised the target at the press point, over the window that covered it, 25.7 to 45.5 ms before the button went down
     (successful raised presses: median 31.2 ms);
  2. 2 to 4 ms after mouse-down, Windows deactivated the target, the foreground became empty, and `WM_ACTIVATEAPP` named the thread
     of the window that had covered the point before the raise. That window received no button message and stayed inactive.

  In rounds 1 and 2 the pointer had also rested at the point since before the raise. Round 3 moved it one pixel aside and back after the
  raise (re-arrival), and the losses went on (8 in 29,456 attempted actions). So "a press routed by where the pointer last moved", the
  hypothesis behind the re-arrival, does not explain them. Also ruled out by the traces: the two-call raise (the one-call await raise
  lost presses too), the press point lying in the covering window's frame, and a busy covering thread. How Windows does this internally
  is not proven.

  Raising the target **before** the pointer moves lost none in 27,414 attempted actions (rounds 1 and 5).
  About 80 % of those presses needed a raise (77 to 83 % of the presses the diagnostics recorder kept, in the runs that kept them).
  The pointer then travels to the control over the raised window, and raise to button-down becomes a median 373 ms (p90 490 ms, 984
  traced presses in round 5). A 30 ms stability check after an at-point raise also lost none in 7,115 (rounds 1 and 5). Both leave more
  time between the raise and the press.

They are two causes with one symptom: the target loses activation while the button is down.

### 5.2 Repairs

- **Exclusive window changes** (`src/input-scheduler.js`, `tools/lifecycle-acceptance-0362m2.cjs`, `tools/gameplay-acceptance-0362m3.cjs`,
  `tools/test-table-035.cjs`, `desktop/testtable/EightMaxTestTable.cs`): a window change made by the harness holds an exclusive lease. No
  other table's press is in progress while it happens, and it waits for the window's own "applied" report. `--overlapping-faults` keeps
  the 6.1 behaviour as a control.
- **Raise mode `await`, now the default** (`desktop/input/Driver.cs`, `desktop/input/Platform.cs`, `src/windows-input-driver.js`): one
  `SetForegroundWindow`, then the driver waits until the window is foreground and active; otherwise the press is refused before any input
  (`raise-unsettled`, never repeated). `fallback` (the 6.1 raise) remains as a control. Await lowered the raise-family loss to about a
  third but did not end it: 5 lost in 29,469 attempted actions (rounds 2 and 3), against 20 in 39,326 with the 6.1 raise (the 6.1 final
  run and rounds 1 to 3).
- **Raise before the motion, now the default** (`src/windows-input-driver.js`, `src/simulator-controls.js`; the driver already offered it as
  `raiseBeforeMove`): a covered or inactive target is raised with the await raise before the pointer starts moving, so the whole motion
  lies between the raise and the press. If the target is covered again during the motion, the at-point raise and its checks still apply.
  The Milestone 6.1 order (`--raise-before-move off`) remains as a control. Round 5 lost no press with it (5.3).
- **Pointer re-arrival** (`desktop/input/Driver.cs`, `src/windows-input-driver.js`; `--raise-rearrive on`): after a raise at the press
  point the pointer moves to an adjacent pixel inside the control and back before the button goes down. It was the default in round 3
  only. It did not reduce the losses, so it is now an option for comparison runs. If no adjacent pixel inside the control belongs to the
  target, the press is refused before any input (`raise-unsettled`, never repeated).
- Activation trace around every press: foreground, active and capture windows, thread ids.
- **Press guard: the driver's own release move** (`desktop/input/Driver.cs`, round 4). This defect was found in 6.2 and was not one of the
  6.1 failures. In the round-1 overlapping-faults control, a press reached the desktop's full-screen list view because its table was
  minimised at that instant. That is the window-change family, reproduced on purpose. The guard refused the press as
  `press-misdirected` and moved the release off the control it had reached. It did not record that move as its own position. A control
  that covers the whole screen cannot be left: Windows clamped the move to the bottom row. The next operation, on either table, then read
  the pointer as moved by someone else, and both tables yielded (`manual-override`) for the rest of the run.
  - The release move is now the driver's commanded position, read back where Windows put the pointer.
  - The press record says whether the release really ended outside the control: true, false or unknown.
  - The message no longer claims a release off a control that covers the screen or whose size is unknown.
  - The press is still refused and never repeated, and a real manual move is still detected.
  - The new test in `tests/raise-modes-0370m62.test.cjs` fails on the round-3 driver with `manual-override` and passes with the repair.

### 5.3 Verification

Lost presses in the 5- and 8-table workloads (30 minutes, every fault, 1920 × 1080 at 100 %). "Rejected" means the simulator's own
record shows the press did not arrive. Unconfirmed presses that the injected host outage caused, and presses the simulator applied
before a close / reopen fault took the window away, are not counted as lost: they were classified, not repeated, and reconciled with
the simulator. "Actions attempted" counts every action the harness tried, including the ones the safety checks refused before any
input, so the number of presses is slightly lower.

| run | workloads | raise | actions attempted | rejected (raise family) | misdirected | other |
|---|---|---|---|---|---|---|
| 6.1 final 47720783184 | 8: t6, t8, c6, c8 × 5 and 8 tables | 6.1 (fallback) | 19,678 | 8 | 1 (window change) | 4 unconfirmed (the misdirected press, 1 host outage, 2 not analysed in 6.1) |
| round 1 47751370319 | c6-5x30, t6-5x30, t8-8x30 | 6.1 (fallback) | 7,353 | 7 | 0 | 2 unconfirmed (host outage) |
| round 1 47751370319 | t8-8x30 × 2 | await + raise before the motion / await + 30 ms stability check | 2,490 / 2,386 | 0 / 0 | 0 | 0 |
| round 2 47759443354 | c6-5x30, t6-5x30, t8-8x30 × 2 | await | 9,821 | 1 | 0 | 0 |
| round 2 47759443354 | t8-8x30 | 6.1 (fallback) | 2,487 | 1 | 0 | 0 |
| round 3 47769056464 | t6, t8, c6, c8 × 5 and 8 tables (8) | await + re-arrival (the round-3 default) | 19,648 | 4 | 0 | 2 unconfirmed (host outage) |
| round 3 47769056464 | c6-5x30, c8-5x30, t6-5x30, t8-8x30 | 6.1 (fallback) + re-arrival | 9,808 | 4 | 0 | 0 |
| round 5 47775072739 | t6, t8, c6, c8 × 5 tables × 2, t6-8x30, c8-8x30 (10) | **await + raise before the motion (now the default)** | 24,924 | **0** | 0 | 2 unconfirmed that the simulator applied before the hand ended (5.3, below); 4 unconfirmed (host outage) |
| round 5 47775072739 | t6-5x30, c6-5x30 | await + 30 ms stability check | 4,729 | 0 | 0 | 1 unconfirmed (host outage) |
| round 6 47781843071 | t6, t8, c6, c8 × 5 and 8 tables (8) | **the release defaults: await + raise before the motion** | 20,043 | **0** | 0 | 4 unconfirmed, all inside an injected host outage: 3 refused during it, and 1 applied by the simulator whose confirmation captures failed during it |
| **RC1 final 47787250955** | the original 20-workload matrix (1, 2, 5 and 8 tables, tournament and cash, three mouse speeds) and option K (5 and 8 tables, press trace on) | RC1 ZIP | 27,639 + 5,031 | **0** | **0** | all inside injected faults: 25 presses into a window the close / reopen fault took away, 5 interrupted by the emergency stop, 4 refused during the host outage before any input, 3 applied by the simulator whose confirmation captures failed during the host outage (6) |
| **RC2 final 47805938096** | the original 20-workload matrix and option K | RC2 ZIP | 27,830 + 5,041 | **0** | **0** | all inside injected faults: 20 presses into a window the close / reopen fault took away, 3 interrupted by the emergency stop, 5 refused during the host outage before any input, 4 applied by the simulator whose confirmation captures failed during the host outage (6.1) |

- **Injected fault:** the 6.1 behaviour (`--overlapping-faults`) reproduced the local lost release in round 2 with the local signature.
  Table 1 got mouse-down at +3.1 ms. Table 2, which the fault was restoring, became active at +3.6 ms, and table 1 was deactivated at
  +5.5 ms in favour of table 2's process. The release at +73 ms raised no click. It was classified rejected, reconciled and not repeated.
  With exclusive changes the same fault every 30 s (38 window changes in 20 minutes, `m62-t8-2x20-f30`) gave 0 rejected and 0 misdirected
  presses. Its 3 unconfirmed presses were 1 that the simulator applied just before its hand ended and 2 inside injected host outages.
- **Press guard under window changes:** round 4 (run 47772715382, the press-guard driver, two tables, 20 minutes, 125 %). With the 6.1 behaviour (`--overlapping-faults`, twice), one press reached another window when its target closed at the press. It was refused as `press-misdirected`, its release was recorded as the driver's own move, and both tables played on: no `manual-override`, both runs PASS. With exclusive window changes and a fault every 30 s: 0 rejected and 0 misdirected presses, PASS
- **Applied, but not confirmable (a separate class, handled strictly).** In round 5, two presses ended unconfirmed although the
  simulator received and applied them. Both runs then failed their stall check, because the table stays paused for review.
  - Both actions ended a hand: a river check, and a turn call into an all-in run-out.
  - The simulator shows a completed hand for 1.2 s before the next one starts.
  - The confirmation's strip poll saw the completed hand's revision. Its full-frame capture then arrived after the next hand had
    started, because of capture latency at five and eight tables (in one case the first strip poll took 850 ms).
  - With no record of the action in the new hand, `confirmAction` correctly reported it ambiguous. The table was paused for manual
    review, nothing was repeated, and the simulator's log confirmed afterwards that the action was applied.

  The same class appeared 4 times in rounds 1 and 2. There, an injected fault every 30 or 75 s disrupted the captures, or the harness
  paused in the heap-snapshot arm. That is about 0.08 per 1,000 actions with and without raise before the motion, so it is not a
  delivery fault. It is not repaired in 6.2. Two candidates: one capture request that returns the whole frame as soon as the strip
  shows a new revision (one round trip instead of two), or a priority lane for the confirmation's full-frame capture. Lengthening the
  simulator's pause between hands would hide it and is not done.
- **Sustained play:** raising the target before the pointer moves lost no press in 47,457 attempted actions (rounds 1, 5 and 6). Round 6 ran the release defaults on all eight 5- and 8-table workloads: 8 of 8 PASS, with 0 rejected and 0 misdirected presses. At the rate of the await raise at the press point (5 in 29,469), about 8 losses would have been expected in 47,457 actions. Seeing none by chance has a probability of about 0.03 % (Poisson). RC1's final run then lost and misdirected no press in 32,670 attempted actions: the 20-workload matrix and option K (section 6.2). RC2's final run lost and misdirected no press in 32,871 attempted actions (section 6.1).
- Unchanged and covered by tests: the press interlock, the emergency stop, process ownership checks, input only to the bundled simulator,
  no automatic repeat of a rejected or uncertain press, solver decision execution disabled.

### 5.4 Host contention under load (the 6.1 fix, retested)

- Probe (`tools/host-contention-probe-0370m61.cjs`, Milestone 6.2 result format, run 47759443354) on the Milestone 6.2 host: three probes
  beside a simulator-only eight-table workload, machine CPU 74–83 %, 4 to 12 concurrent clients, about 6,700–8,600 requests per level:
  **0 busy, 0 `fetch failed` at every level**. Idle probe after the load: 0 at 4–9 clients and 3 resets (ECONNRESET) at 12 clients,
  beyond the client's own maximum of 8 (6.1 final run: 0, and 1 in an earlier run).
- The probe cannot run beside a real workload, because the desktop host is single-instance. Real load is covered by the host request trace
  of every gameplay run:
  - rounds 1, 2 and 4: 0 busy and 0 `fetch failed` in 323,064 requests;
  - round 3: 13 `host-busy` replies in 193,807 requests, in 2 of 12 heavy runs, with no effect on play;
  - **round 5, the retest of the 6.1 host code under the same load:** 30 `host-busy` replies in 4 of 12 heavy runs, 1 connection reset
    and 2 other 503 replies, in 192,513 requests. At every refusal the harness had only 1 to 4 requests waiting for reply headers while
    all 8 host slots were taken. Every refused input command was refused before any input: nothing was sent and nothing was repeated.
    The host-log read made at each refusal was itself refused and recorded as an empty log, so what held the slots was not recorded.
    **The 6.1 fix does not prevent contention under heavy load.**
- Causes found and repairs (`desktop/DesktopHost.cs`, `tools/host-trace-0370m61.cjs`):
  - **The request-log write held the slot.** A slot was released only after the request-log line was written, under the log lock that
    appends to the file every 20 lines and on every error. The slot is now released first, and the write is timed
    (`requestLogMsMax`, `requestLogWritesOver100Ms`).
  - **Handlers waited for a thread while holding a slot.** Request handlers run on the thread pool, whose default minimum is one
    thread per processor (4 on the hosted runners), and a handler waiting for a thread holds its slot. Measured with the real host
    under Mono with all eight slots held, the busy reply to a ninth request came after **2,941 ms instead of the 250 ms wait**, with
    3 handlers not yet started. The minimum is now 32 worker and 32 I/O threads (raised only, set before the host accepts
    connections, written to the log). The same measurement then gives 257 ms, and the new check fails on the old code. Every
    handler's wait for a thread is recorded (`handlerQueueMsMax`, `handlersQueuedOver100Ms`, `poolBusyThreads`, and on every busy
    line).
  - **Evidence.** Every slot has a holder record (path, phase, age), and every busy reply logs the holders it saw. The trace re-reads a
    refused host log once after 1.5 s and records the refusal. It counts replies whose body the caller has not read apart from
    requests waiting for headers.
  - Unchanged: 8 slots, the busy pool of 8 and its 250 ms wait, a busy request is read but never executed, and the client's limits.
- Round 6 (this build, at the release defaults): 0 `host-busy`, 0 `fetch failed` and no other failure in 131,476 requests over the eight heavy runs, with at most 6 to 7 requests open. Probe beside the simulator-only eight-table load (machine CPU 81–85 %, three probes, 4 to 12 clients, about 9,800–11,300 requests per level) and idle afterwards (12,500–13,900 per level): **0 busy and 0 `fetch failed` at every level**. The host's own counters in the probe: pool minimum 32. The longest wait of a handler for a thread was 168 ms, with at most 15 waits over 100 ms in one probe; this is below the 250 ms busy wait, but not zero: at 81–85 % CPU, threads still wait for a processor. Request-log writes took up to 192 ms (up to 102 writes over 100 ms), and no slot is held during them now. The desktop host's memory stayed flat in every heavy run (working set −7.8 to −8.6 MB over the run, private bytes +0.6 to +0.9 MB).
- **RC1's final run:** 0 `host-busy` and 0 `fetch failed` in the 188,808 requests of the 20-workload matrix and the 34,059 of option K; the only failures were those the host-outage fault injects. Probe: 360,893 requests at 4 to 12 clients, idle and beside the load (CPU 80–84 %): 0 busy, 0 `fetch failed`; the longest wait of a handler for a thread was 103 ms, and request-log writes took up to 122 ms with no slot held.
- **RC2's final run:** 0 `host-busy` and 0 `fetch failed` in the 189,572 requests of the 20-workload matrix and the 34,040 of option K; the only failures were those the host-outage fault injects. Probe: 407,449 requests at 4 to 12 clients, idle and beside the load (CPU 78–85 %): 0 busy, 0 `fetch failed`; the longest wait of a handler for a thread was 55 ms, and request-log writes took up to 81 ms with no slot held.
- The load workload itself (`--fake`, about 8 times real speed) ended FAIL on its own memory check (harness 11.3 and 10.4 MB/min over 13 minutes, rounds 2 and 6; 10.8 and 6.26 MB/min over 10
  minutes in the final runs of RC1 and RC2).
  It is not a judged workload. At real speed, every 5- and 8-table harness slope in the development rounds was between 0.54 and
  1.73 MB/min, and every one passed its memory check (42 runs in rounds 1, 2, 3, 5 and 6; round 6: 0.70–1.28).

## 6. Final runs against the exact ZIP

### 6.1 Release candidate 2

Run [47805938096](https://github.com/derekwtgm/PTO/actions/runs/47805938096), 11:01–12:04 UTC, on the committed ZIP `2cc00472…efed`
(SHA-256 checked in every job), with the same jobs as RC1's final run (6.2). GitHub-hosted `windows-latest` at 1920 × 1080, Normal speed
(1,200 px/s) unless stated. **Result: failure.**
- Four 10-minute runs failed the memory check: two one-table workloads of the sustained matrix and one one-table run of option H, on
  the harness's own slope, and one two-table run of option H through the system sampler's judgement (4.8).
- The Milestone 6.1 baseline acceptance failed with the 6.1 misdirected press. That job runs the 6.1 ZIP for comparison.
- Every other job passed, including option K (5 and 8 tables: 0 rejected and 0 misdirected presses) and the Linux suites, which had
  no failure.

| job | result | detail |
|---|---|---|
| package | PASS | `tools/make-release-0370m62.py verify` on the committed ZIP: OK (1,748 of 1,748 listed files); EightMax 5.1 `native/mwcli.exe` unchanged |
| startup | PASS | 115 passed, 0 failed, 0 warnings, 5 skipped |
| dialog | PASS | Milestone 6 setup dialog and the Milestone 5 structure group (regression) |
| full acceptance, Milestone 6.2 | PASS | 144 passed, 0 failed, 0 warnings, 5 skipped; the complete suite inside it 1,380 passed, 0 failed, 59 skipped |
| full acceptance, Milestone 6.1 (baseline) | **FAIL**, the 6.1 defect | 143 passed, **1 failed**, 0 warnings, 5 skipped; the complete suite inside it 1,312 passed, 0 failed, 56 skipped. The failed check is the Milestone 5 five-table run (short-stack tournaments, a window closed and reopened, emergency stops). A press of table 3 found its target no longer under the cursor when the button went down. It reached `0x2025C`, the window of table 4, which the run was opening at that moment (its monitoring started 28 ms later). The 6.1 driver released it outside the control it reached, so nothing was clicked, and nothing was repeated. The table paused for review. This is the window-change family of 5.1, reproduced by the 6.1 code. The 6.2 ZIP passed the same check in the same run. In RC1's final run this baseline passed |
| profile | PASS | Offline per-frame time, 6.2 / 6.1 code on the same runner, three alternating repetitions. Means: tournament 6-max 2.296 / 2.097 ms, 8-max 2.294 / 2.284, cash 6-max 2.303 / 2.184, cash 8-max 2.610 / 2.575. Medians: 2.104 / 2.127, 2.205 / 2.231, 2.195 / 2.128, 2.581 / 2.645. The third 6.2 repetition was the slowest of all six in every format (2.57–2.74 ms), which makes the means differ by up to 9.5 %; the medians are within 3.2 %. The measured code is the same as RC1's, whose final run measured the two within 2.1 %. 0 refused readings |
| probe | PASS | 407,449 requests at 4–12 clients, idle and beside a simulator-only eight-table load (CPU 78–85 %): 0 busy, 0 `fetch failed`. Longest wait of a handler for a thread 55 ms; request-log writes up to 81 ms, with no slot held. The load workload (about 8 times real speed, not judged) failed its own memory check (6.26 MB/min over 10 minutes), as in rounds 2 and 6 and RC1's final run (5.4) |
| linux | PASS | Complete suite of the 6.2 ZIP (Node 22, Mono 6.14, Xvfb, Playwright): 1,439 tests, 1,388 passed, 0 failed, 51 skipped. The 6.1 ZIP on the same machine: 1,368 tests, 1,317 passed, 0 failed, 51 skipped. The 6.2 runner in mode `all`: PASS (its Windows part reported NOT RUN). Per-frame profile of both ZIPs, alternated three times: within 1.5 % in every format (means and medians) |
| launcher I, 100 % and 125 % | PASS, PASS | The complete acceptance with the 6.2 regressions (T): 405 passed, 0 failed, 11 skipped in the release regression; hand-state reconstruction 28 of 28; input safety and outcome classes 119 passed, 1 skipped. The old option H cash invocation with an injected fixture timeout ended FAILED after 48 and 45 s, as designed. Its abort record holds one injected timeout per run, with the awaited event, the table (none), the fixture's process identity, the table windows, recent fixture output and the active fault (none); three checks report it. The corrected invocation passed (2 tables, 1,658 and 1,399 actions). Window changes under faults passed |
| launcher H, 100 % | **FAIL** | tournament 8-max 1 table −0.086 MB/min; 2 tables 1.587 on the harness's own samples, but **failed** by the system sampler's judgement of the harness process (2.676 MB/min over 600.6 s; 4.8). Cash 6-max 1 table −0.290, 2 tables 0.762 |
| launcher H, 125 % | **FAIL** | tournament 1 table **2.428** (failed), 2 tables −0.741; cash 1 table 1.957, 2 tables −2.457 |
| launcher L, 125 % | PASS | one table, 10 minutes: tournament 0.874, cash −1.379 |
| launcher M, 125 % | PASS | one table, 20 minutes: tournament 0.755, cash 0.458 |
| launcher J, 125 % | PASS | two tables, 20 minutes: 0.928 |
| launcher K, 100 % | PASS | Press and activation trace on. Five tables (tournament 6-max, 30 minutes): 2,517 actions, 2,504 confirmed, 0 rejected, slope 0.238. Eight tables (tournament 8-max): 2,524 actions, 2,460 confirmed, 0 rejected, slope 0.456. The five-table run had a warning for one uncertain press inside an injected fault: a press into a window that the close / reopen fault took away, applied by the simulator before the window went. The eight-table run had no uncertain press; one press was refused during the host outage before any input. Host: 34,040 requests, every failure one injected by the host-outage fault |
| sustained matrix | **18 PASS (5 with a warning), 2 FAIL**, 0 skipped, 0 timed out | below |

**The original 20-workload sustained matrix** (1920 × 1080 at 100 %; Normal speed except its two mouse-speed workloads; every fault):

| workload | result | hands | actions attempted / confirmed | harness slope (MB/min) | failed check or warning |
|---|---|---|---|---|---|
| t6-1x10 | **FAIL** | 94 | 537 / 532 | **3.055** | memory: slope over the second half (growth −19.3 of 96.9 MB allowed) |
| t6-2x10 | PASS | 44 | 363 / 358 | −2.782 | |
| t8-1x10 | PASS | 88 | 524 / 519 | 0.943 | |
| t8-2x10 | PASS | 46 | 361 / 357 | 1.713 | |
| t6-5x30 | PASS, warning | 322 | 2,495 / 2,479 | 0.317 | 1 press applied by the simulator as the injected emergency stop latched (planned interruption) |
| t6-8x30 | PASS | 281 | 2,516 / 2,450 | 0.402 | |
| t8-5x30 | PASS, warning | 329 | 2,524 / 2,509 | 0.305 | 1 press applied by the simulator as the injected emergency stop latched |
| t8-8x30 | PASS, warning | 255 | 2,512 / 2,449 | 0.594 | 2 presses: 1 applied as the injected emergency stop latched, and 1 applied by the simulator whose confirmation captures failed in the injected host outage (91 of 92) |
| c6-1x10 | **FAIL** | 30 | 588 / 584 | **2.808** | memory (growth −31.3 / 96.9) |
| c6-2x10 | PASS | 18 | 357 / 351 | −0.809 | |
| c8-1x10 | PASS | 22 | 577 / 574 | 0.834 | |
| c8-2x10 | PASS | 15 | 360 / 355 | −0.054 | |
| c6-5x30 | PASS | 144 | 2,486 / 2,470 | 0.504 | |
| c6-8x30 | PASS | 133 | 2,469 / 2,400 | 0.310 | |
| c8-5x30 | PASS | 104 | 2,478 / 2,464 | 0.599 | |
| c8-8x30 | PASS | 96 | 2,489 / 2,421 | 0.703 | |
| t8-time-2x40 | PASS, warning | 202 | 1,572 / 1,567 | 0.079 | 2 presses applied just before the close / reopen fault took their window |
| t6-time-2x40 | PASS, warning | 235 | 1,663 / 1,660 | 0.373 | 2 presses: 1 applied just before the close / reopen fault took its window, and 1 applied by the simulator whose confirmation captures failed in the injected host outage (95 of 96) |
| t8-2x10-fast | PASS | 67 | 523 / 519 | 1.404 | Fast, 2,000 px/s |
| c6-2x10-custom1600 | PASS | 22 | 436 / 430 | −0.998 | Custom 1,600 px/s |

The warning is the tournament check "every action that was sent was confirmed" (6.2). Only the 30- and 40-minute tournament
workloads run it.

Across all 20 workloads (27,830 actions attempted, 27,448 confirmed):
- 0 incorrect actions, 0 invalid wagers, 0 confirmed actions the table did not apply;
- **0 rejected and 0 misdirected presses**, as in RC1's final run;
- 0 `frame-mismatch` refusals and 0 seating contradictions (no boundary dump), 0 fixture timeouts;
- host: 189,572 requests, 0 `host-busy`, 0 `fetch failed`, no failure other than those the host-outage fault injects;
- every uncertain or unconfirmed press came from an injected fault and was classified, kept its evidence, reconciled with the simulator
  and never repeated:
  - 19 presses into a window that the close / reopen fault took away (`invalid-target`);
  - 3 interrupted by the injected emergency stop, each applied by the simulator as the stop latched;
  - 4 refused before any input during the host outage (`host-error`);
  - 4 applied by the simulator whose confirmation captures failed during the host outage (`t6-1x10`, `t8-1x10`, `t8-8x30`,
    `t6-time-2x40`; 78 to 95 of their 79 to 96 captures failed). The host-outage record of each of these runs names the safety
    pauses it caused.

  None was of the kind seen in round 5 (5.3), where capture latency at heavy load delayed a confirmation.

**Compared with RC1's final run** (17 PASS, 3 FAIL): 18 PASS and 2 FAIL. Both failures are the one-table memory slope again
(`t6-1x10`, `c6-1x10`); `t8-1x10` passed this time (0.943 MB/min). The 5- and 8-table workloads again lost and misdirected no press.
The harness slopes of the 30- and 40-minute workloads fell from 0.319–1.398 to 0.079–0.703 MB/min (4.8).

### 6.2 Release candidate 1

Run [47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955), 09:10–10:15 UTC, on the committed ZIP `8f22dd42…af59`
(SHA-256 checked in every job). GitHub-hosted `windows-latest` at 1920 × 1080, Normal speed (1,200 px/s) unless stated. **Result:
failure.** Three one-table 10-minute workloads of the sustained matrix failed the harness memory slope; every other job passed.

| job | result | detail |
|---|---|---|
| package | PASS | `tools/make-release-0370m62.py verify` on the committed ZIP: OK; EightMax 5.1 `native/mwcli.exe` unchanged |
| startup | PASS | 115 passed, 0 failed, 0 warnings, 5 skipped |
| dialog | PASS | Milestone 6 setup dialog and the Milestone 5 structure group (regression) |
| full acceptance, Milestone 6.2 | PASS | 144 passed, 0 failed, 0 warnings, 5 skipped; the complete suite inside it 1,373 passed, 0 failed, 59 skipped |
| full acceptance, Milestone 6.1 (baseline) | PASS | 144 passed, 0 failed, 0 warnings, 5 skipped; the complete suite inside it 1,312 passed, 0 failed, 56 skipped |
| profile | PASS | offline per-frame mean, 6.2 / 6.1 code on the same runner: tournament 6-max 1.570 / 1.563 ms, 8-max 1.731 / 1.695, cash 6-max 1.601 / 1.595, cash 8-max 1.870 / 1.868; 0 refused readings |
| probe | PASS | 360,893 requests at 4–12 clients, idle and beside a simulator-only eight-table load (CPU 80–84 %): 0 busy, 0 `fetch failed`. Longest wait of a handler for a thread 103 ms; request-log writes up to 122 ms, with no slot held. The load workload (about 8 times real speed, not judged) failed its own memory check (10.8 MB/min), as in rounds 2 and 6 (5.4) |
| linux | PASS, by the job's rule | Complete suite of the 6.2 ZIP (Node 22, Mono 6.14, Xvfb, Playwright): 1,432 tests, 1,380 passed, **1 failed**, 51 skipped. The failure is the Mono host check of `tests/host-slots-0370m62.test.cjs`: the host it started wrote no ready file within 20 s while four test files ran in parallel. Run alone, the file passed 3 times of 3. That re-run is the job's rule for timing-sensitive host tests, documented since Milestone 4.0. The 6.1 ZIP on the same machine: 1,368 tests, 1,317 passed, 0 failed, 51 skipped. The 6.2 runner in mode `all`: PASS (its Windows part reported NOT RUN). Per-frame profile of both ZIPs, alternated three times: within 3 % in every format |
| launcher I, 100 % and 125 % | PASS, PASS | The complete acceptance with the 6.2 regressions (T): 405 passed, 0 failed, 11 skipped in the release regression; hand-state reconstruction 28 of 28; input safety and outcome classes 119 passed, 1 skipped. The old option H cash invocation with an injected fixture timeout ended FAILED after 48 and 47 s, as designed, and kept its abort record: one injected timeout per run, with the awaited event (the fixture's `oracle` reply), the table (none: that self-check addresses no table), the fixture's process identity, the table windows, recent fixture output and the active fault (none). Three checks report it. The corrected invocation passed (2 tables, 1,398 and 1,327 actions). Window changes under faults passed |
| launcher H, 100 % | PASS | tournament 8-max 1 table 1.154, 2 tables −0.380; cash 6-max 1 table −0.931, 2 tables −0.180 MB/min |
| launcher H, 125 % | PASS | tournament 1 table 1.483, 2 tables 0.144; cash 1 table 0.571, 2 tables −0.739 |
| launcher L, 125 % | PASS | one table, 10 minutes: tournament −2.040, cash 1.153 |
| launcher M, 125 % | PASS | one table, 20 minutes: tournament 0.552, cash 0.349 |
| launcher J, 125 % | PASS | two tables, 20 minutes: 0.589 |
| launcher K, 100 % | PASS | Press and activation trace on. Five tables (tournament 6-max, 30 minutes): 2,491 actions, 2,475 confirmed, 0 rejected, slope 0.827. Eight tables (tournament 8-max): 2,540 actions, 2,469 confirmed, 0 rejected, slope 1.506. Both had a warning for uncertain presses, all inside injected faults: in each, one press into a window that the close / reopen fault took away; in the eight-table run, also one press applied as the emergency stop latched. A host-outage refusal before any input is classified separately. Host: 34,059 requests, every failure one injected by the host-outage fault |
| sustained matrix | **17 PASS (4 with a warning), 3 FAIL**, 0 skipped, 0 timed out | below |

**The original 20-workload sustained matrix** (1920 × 1080 at 100 %; Normal speed except its two mouse-speed workloads; every fault):

| workload | result | hands | actions attempted / confirmed | harness slope (MB/min) | failed check or warning |
|---|---|---|---|---|---|
| t6-1x10 | **FAIL** | 89 | 530 / 528 | **2.795** | memory: slope over the second half (growth −30.5 of 97.2 MB allowed) |
| t6-2x10 | PASS | 48 | 359 / 352 | 1.072 | |
| t8-1x10 | **FAIL** | 86 | 516 / 512 | **2.329** | memory (growth −18.0 / 92.2) |
| t8-2x10 | PASS | 45 | 357 / 352 | 0.232 | |
| t6-5x30 | PASS | 326 | 2,493 / 2,477 | 1.398 | |
| t6-8x30 | PASS, warning | 279 | 2,493 / 2,431 | 1.085 | 1 press applied by the simulator but not confirmable: its confirmation captures failed in the injected host outage (82 of 83) |
| t8-5x30 | PASS, warning | 317 | 2,483 / 2,465 | 0.948 | 2 presses applied by the simulator just before the close / reopen fault took their window |
| t8-8x30 | PASS, warning | 281 | 2,522 / 2,460 | 0.887 | 1 press applied by the simulator as the injected emergency stop latched (planned interruption) |
| c6-1x10 | **FAIL** | 29 | 573 / 570 | **3.137** | memory (growth −21.2 / 95.4) |
| c6-2x10 | PASS | 18 | 356 / 349 | −0.397 | |
| c8-1x10 | PASS | 22 | 583 / 581 | 0.477 | |
| c8-2x10 | PASS | 15 | 364 / 359 | 1.449 | |
| c6-5x30 | PASS | 142 | 2,471 / 2,454 | 0.938 | |
| c6-8x30 | PASS | 132 | 2,455 / 2,391 | 0.763 | |
| c8-5x30 | PASS | 103 | 2,486 / 2,472 | 1.027 | |
| c8-8x30 | PASS | 96 | 2,473 / 2,409 | 1.025 | |
| t8-time-2x40 | PASS, warning | 174 | 1,509 / 1,505 | 0.319 | 2 presses applied just before the close / reopen fault took their window |
| t6-time-2x40 | PASS | 234 | 1,657 / 1,655 | 0.632 | |
| t8-2x10-fast | PASS | 66 | 519 / 513 | 0.185 | Fast, 2,000 px/s |
| c6-2x10-custom1600 | PASS | 22 | 440 / 434 | −1.533 | Custom 1,600 px/s |

The warning is the tournament check "every action that was sent was confirmed". It counts every press that ended uncertain or
unconfirmed, including those an injected fault caused. Only the 30- and 40-minute tournament workloads run it; the cash workloads and
the 10-minute workloads do not (corrected: this sentence first named only the cash workloads).

Across all 20 workloads (27,639 actions attempted, 27,269 confirmed):
- 0 incorrect actions, 0 invalid wagers, 0 confirmed actions the table did not apply;
- **0 rejected and 0 misdirected presses.** The 6.1 final had 8 rejected presses and 1 misdirected press in its eight 5- and 8-table
  workloads;
- 0 `frame-mismatch` refusals and 0 seating contradictions (no boundary dump), 0 fixture timeouts;
- host: 188,808 requests, 0 `host-busy`, 0 `fetch failed`, no failure other than those the host-outage fault injects;
- every uncertain or unconfirmed press came from an injected fault and was classified, kept its evidence, reconciled with the simulator
  and never repeated:
  - 23 presses into a window that the close / reopen fault took away (`invalid-target`);
  - 4 interrupted by the emergency stop;
  - 3 refused before any input during the host outage (`host-error`);
  - 3 applied by the simulator whose confirmation captures failed during the host outage (`t6-2x10`, `t8-2x10-fast`, `t6-8x30`). The
    host-outage record of each of these runs names the one safety pause it caused.

  None was of the kind seen in round 5 (5.3), where capture latency at heavy load delayed a confirmation.

**Compared with the 6.1 final run** (14 PASS, 6 FAIL): the five rejected-press failures are gone. The 10-minute memory failures went from
1 (`c6-1x10`, 5.44 MB/min) to 3 (`t6-1x10` 2.795, `t8-1x10` 2.329, `c6-1x10` 3.137; section 4.4).

## 7. Local runs (Linux container)

The container has 4 processors and 15 GB. It runs Node 22.23.5, and Mono 6.8 (C# compiler and runtime) with Xvfb. It has no window
manager: `openbox` is not installed, so the host-shutdown test that starts one fails here. That test runs in the CI `linux` job, which
installs it. Nothing here is Windows: no Windows window, capture or input was exercised locally.

Every complete run of the Node suite (`node --test tests/*.test.cjs`, files in parallel) on the Milestone 6.2 tree, in order (time = end of the run):

| time (UTC) | tree | tests | passed | failed | skipped | failures |
|---|---|---|---|---|---|---|
| 02:55 | the seating changes (frame identity, opening re-check), before commit; release files not regenerated | 1,378 | 1,288 | 17 | 73 | `hand-state.test.cjs` rejections: the first frame check refused a defective reading of an already accepted revision as a combined frame, before its own check could report it. The test was changed so that each defective reading belongs to the next frame and keeps its own code, and one case was added for a reading of the same revision (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md`). 15 checks failed because the release files had not been regenerated yet: the manifest, `START.html`, the versions, and the runner modes whose integrity step checks the manifest (correct refusals). 1 host shutdown failure (`openbox`) |
| 04:36 | memory diagnostics, tear probe and input-delivery changes; release files not regenerated | 1,400 | 1,305 | 22 | 73 | `input-driver-0362m40`: the driver build is now `0.37.0-m6.2` (expectation changed, same document). 19 checks of release files not yet regenerated, as above. 2 host shutdown failures: the first is `openbox`; in the second, the host it started wrote no ready file within 10 s (see below) |
| 06:02 | the first Windows build (round 2) adopted, release files regenerated | 1,419 | 1,343 | 3 | 73 | `memory-retention-0370m62`: the control arm (V8 default) did not shrink its young generation under the suite's load. The arm now forces a young collection before its quiet period, so it shows the shrink. Corrected at 06:21 and passed in every later run. 2 host shutdown failures, as at 04:36 |
| 07:25 | round-3 build adopted (pointer re-arrival driver) | 1,422 | 1,346 | 3 | 73 | `executor.test.cjs`, QA loopback client: the rig's 40 ms acknowledgement timeout ran out under the suite's load. The approved-client adapter then sent the action again with the same idempotency key, as it is designed to; visible input is never re-sent. The test and module are unchanged since Milestone 5, and the test passed in every other run. 2 host shutdown failures, as at 04:36 |
| 07:43 | round-4 build adopted (press-guard driver) | 1,423 | 1,349 | 1 | 73 | host shutdown (`openbox`) |
| 08:45 | round-6 sources (`c80fcae`), before the round-6 build was adopted | 1,432 | 1,347 | 12 | 73 | 11 release-record and manifest checks: the executables on disk were not yet built from these sources (correct refusals). Host shutdown (`openbox`) |
| 08:53 | release tree: the round-6 build adopted (T62 `af20df2`), the tree packaged into RC1's ZIP | 1,432 | 1,358 | 1 | 73 | host shutdown (`openbox`) |
| 10:51 | round 8 (T62 `78a382f`), release files not regenerated | 1,439 | 1,349 | 17 | 73 | 16 checks of release files not yet regenerated (`START.html` and the manifest; correct refusals). Host shutdown (`openbox`) |
| 11:00 | RC2: rounds 7 and 8 adopted, release files regenerated (T62 `6ffcd44`), the tree packaged into RC2's ZIP | 1,439 | 1,364 | 2 | 73 | host shutdown (`openbox`); `http-029.test.cjs`, the HTTP corpus replay (unchanged since 0.29): its own listener could not bind the host's fixed port 48713 (`Address already in use`), which the real hosts of other test files running in parallel also use. Run alone afterwards: 3 of 3 passed |

The 73 skips are the Windows-only tests (real windows, capture, input), which run in the CI `full` and `launcher` jobs.
The host shutdown tests (`tests/windows-repairs-028.test.cjs`, unchanged since 0.28) start a real host under Mono. The first one also
starts `openbox`, and fails at once without it. When the second one failed (3 of the 9 runs), the host it started wrote no ready file
within 10 s. The host is single-instance on one port, and the first test may have left its host running when it was aborted. This was
not investigated further. The second test passed in the other 6 runs, and both run in the CI `linux` job.

Other local checks:

- **Desktop host under Mono (Xvfb):** the real host (`desktop/DesktopHost.cs` compiled with `mcs`) with all eight slots held. A ninth
  request was refused `host-busy` 257 ms after it arrived, with all eight holders logged. With the default pool minimum the same
  check measured 2,941 ms, and the new test fails on the old code (5.4). This is Mono on Linux, not Windows.
- **Seating replay** (`tools/boundary-replay-0370m62.cjs`): the published 6.1 sequence (synthetic mode). The boundary traces from CI runs
  47759443354 (`m62-t8-1x10-d2`, frame 104) and 47775072739 (`m62-t8-5x30-pm1`, frame 183) were replayed exactly against their
  simulator event logs (3.4).
- **Package verification** of each release ZIP (RC1, RC2) from a fresh extraction into a path with spaces:
  `tools/make-release-0370m62.py verify`: OK.
- **RC2 against RC1, file by file:** 11 files changed and 2 added, none removed; all 13 Windows executables byte-identical.
- **Release checks after the RC2 rebuild** (`START.html` and the manifest regenerated): the 12 release test files, 92 passed, 0 failed,
  1 skipped (it needs the native EightMax CLI).

## 8. Open

- **One-table harness memory: not resolved** (4.4–4.8). RC2's final run failed 3 of its 10 one-table 10-minute runs (2.428 to 3.055
  MB/min), as RC1's did (2.329 to 3.137). Rounds 7 and 8 halved what the harness keeps: in the 30-minute runs the harness grew −3.3 to
  +8.4 MB instead of 8.0 to 20.3 MB. The 10-minute one-table slope is decided by the working-set trim and the frames in flight (4.6).
  The limits, the raw samples and the 10-minute judgement are unchanged. Two ways to judge retained growth instead: over 20 minutes
  (8 of 8 pinned one-table runs passed), or the heap after each major collection (4.6, 4.8). That decision is yours.
- **Per-process judgement at 10 minutes** (4.8): the system sampler judges a process only if its samples span 600,000 ms. A 10-minute
  run reaches that by chance: once in RC2's final run, where it failed a two-table run at 2.676 MB/min, and never in RC1's. Its failure
  message prints negative growth as `+-29.8 MB`. Neither is changed.
- **3840 × 2160 / 125 % on the target PC: not run.** In order: H, L, M, K, J, I (`EightMax-0.37.0-Milestone-6.2-PC-Test-Instructions.md`).
- **Applied but not confirmable** (5.3). A press that ends a hand can be applied by the simulator but not confirmed before the next hand
  appears. The table is then paused for review and nothing is repeated. The run then fails its pause check, unless an injected fault
  explains the pause; both round-5 cases were cash runs. This is not repaired in 6.2; two candidate repairs are named in 5.3. RC1's final
  run had none of this kind; its 3 applied-but-unconfirmed presses fell inside injected host outages (6.2). RC2's final run had none
  of this kind either: its 4 also fell inside injected host outages (6.1).
- **Host contention under load** (5.4): the final runs refused nothing. RC1's had 0 `host-busy` in the 188,808 requests of the matrix,
  the 34,059 of option K and the 360,893 of the probe; RC2's had 0 in the 189,572 of the matrix, the 34,040 of option K and the
  407,449 of the probe. Round 6 had 0 in 131,476. The PC runs show whether a 3840 × 2160 desktop changes this.
- **The 6.1 seating frame from the target PC:** the repair was built from the published event sequence and verified by replaying combined
  frames captured on CI. Exact replay of the PC frame needs the two trace files named in 3.5, sent privately, or the replay result from the
  one-line command in the PC instructions.
- **Linux suite:** in RC1's final run, the Mono host check of `tests/host-slots-0370m62.test.cjs` failed once in the parallel suite. The host
  wrote no ready file within 20 s. It passed alone 3 times of 3 (6.2). This was not investigated further. In RC2's final run the suite
  had no failure (6.1).

Acceptance stays open while any required check fails or remains unverified: the memory checks of RC2's final run on CI, and every run
on the target PC.
