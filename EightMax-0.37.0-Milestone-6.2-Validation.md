# EightMax Test Workbench 0.37.0 Milestone 6.2: validation report

**Acceptance status: OPEN.** The final Windows run on the exact ZIP ([47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955)) is in progress; section 6 is filled in when it completes. The runs at 3840 × 2160 / 125 % on the target PC have not been done; see
`EightMax-0.37.0-Milestone-6.2-PC-Test-Instructions.md`. Nothing in this report was run on the user's PC. Every Windows result comes from
GitHub-hosted `windows-latest` (Windows Server 2025 Datacenter, 4 logical processors, 16 GB, one virtual display at 1920 × 1080, set to
100 % or 125 % scaling per job). That display cannot show 3840 × 2160.

## 1. Release

| | |
|---|---|
| ZIP | `EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip`, 83,056,697 bytes, 1,747 entries |
| SHA-256 | `8f22dd424a9c374875be023e3bb8196f988e793425ddd4e50584d6dfa720af59` |
| Branch | `workbench-0370-milestone-6.2`, created from the head of `workbench-0370-milestone-6.1` |
| Source | `m370m62-overlay/`: every file that differs from the Milestone 6.1 ZIP (56 files besides the rebuilt executables; none deleted). The three rebuilt executables are in the ZIP, with their SHA-256 in `BUILD-IDENTITY-0.37.0-Milestone-6.2.json` |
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
| [47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955) | **final**: the exact release ZIP: package, Linux suites, launcher I, H, J, L, M and K, dialog, startup, full acceptance (Milestone 6.2 and 6.1), profile, probe, the original 20-workload matrix | in progress |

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
| **retained data** | Heap snapshots at 300 s and 900 s of a one-table 20-minute run (47759443354, `m62-t8-1x20-heap`): +5.04 MB in 10 min = 0.5 MB/min. By retaining path: timeline store 1.21 MB, card-template cache 0.30 MB, event log 0.65 MB, the raw memory samples 0.25 MB; 1.53 MB is one decision frame in flight at 900 s (not accumulation). Heap after each major collection: +0.24 to +0.39 MB/min in every run, one table or two. | small, the same with one or two tables |
| **raw evidence frames** (6.1 code) | Each unconfirmed input kept its two raw frames to the end of the run: +3.05 MB each at 125 % (round 1, one-table cash: array buffers surviving a full collection rose 3.05 MB at each of 5 unconfirmed inputs). | up to 1.5 MB/min when they fall in the judged half |
| **diagnostics recorder** (6.1 code) | kept up to 50,000 events (every event of a 10- or 20-minute run, about 520 bytes each). Its only reader writes the last 1,500. | about 0.2 MB/min |
| **allocation pattern: V8 young generation** | In every failing 10-minute one-table run the committed heap dropped 33–40 MB at the minimise fault (235–240 s). For about 10 s nothing is captured, V8 measures a low allocation rate and shrinks the young generation from 32 MB to 1 MB at its next collection. It then regrows in steps over about 70 s (e.g. `m62-t8-1x10-d1`: 59.9 → 26.9 → 31.1 → 40.1 → 41.4 → 57.6 MB between 230 s and 310 s), into the judged half that starts at 300 s. | the main part: the 2.07–2.74 MB/min failures on CI |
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

### 4.4 Repeated runs

1920 × 1080 at 125 %, Normal speed, every fault (faults every 75 s in 10 minutes and 150 s in 20 minutes, as option H spaces them; one
run every 30 s). Harness RSS growth / allowance in MB, slope over the second half in MB/min (limit 2). "default" is Node's own young
generation, "pinned" the 6.2 flags. Rounds 1 and 2 are runs 47751370319 and 47759443354.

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

- Without the pinning, the 6.2 code failed 4 of 8 ten-minute one-table runs (2.067–2.742 MB/min). With it: 6 of 6 passed (−0.230 to
  1.805 MB/min), the 20-minute runs 2 of 2 (0.234 and 1.016), and the heap-snapshot diagnosis run 1.501.
- On the same CI machines the Milestone 6.1 code passed all 4 of its round-1 one-table runs, but failed `c6-1x10` in the 6.1 final run
  (5.44 MB/min). The failure depends on where the minimise fault falls relative to V8's collections.
- **Comparison with the passing two-table run:** on the PC the two-table run measured 0.591 MB/min (20 minutes). The per-process figures
  of the PC runs are in the user's diagnostic ZIPs, which stayed with the user, so they are compared through the CI equivalents. Two
  tables, 20 minutes: −0.178 MB/min with the pinning (`m62-t8-2x20-p`), 1.344 without (round 1). The one-table runs above show what
  differs: the same retained growth (heap after collection +0.24 to +0.39 MB/min), and the young-generation drop and regrowth only in the
  failing runs.
- Remaining risk: with a sampling standard error of about 0.6 MB/min at 10 minutes, a one-table run can still come close to 2 MB/min
  by chance (the highest pinned result was 1.805). Whether 3840 × 2160 changes this is unknown until option L runs on the PC.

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
- **Sustained play:** raising the target before the pointer moves lost no press in 47,457 attempted actions (rounds 1, 5 and 6). Round 6 ran the release defaults on all eight 5- and 8-table workloads: 8 of 8 PASS, with 0 rejected and 0 misdirected presses. At the rate of the await raise at the press point (5 in 29,469), about 8 losses would have been expected in 47,457 actions. Seeing none by chance has a probability of about 0.03 % (Poisson). The final run's 20-workload matrix is in section 6.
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
- The load workload itself (`--fake`, about 8 times real speed) ended FAIL on its own memory check (harness 11.3 and 10.4 MB/min over 13 minutes, rounds 2 and 6).
  It is not a judged workload. At real speed, every 5- and 8-table harness slope in the development rounds was between 0.54 and
  1.73 MB/min, and every one passed its memory check (42 runs in rounds 1, 2, 3, 5 and 6; round 6: 0.70–1.28).

## 6. Final run against the exact ZIP

Run [47787250955](https://github.com/derekwtgm/PTO/actions/runs/47787250955) started at 09:10 UTC on the exact ZIP `8f22dd42…af59` (SHA-256 checked in every job). Its results are added here when it completes.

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
| 08:53 | release tree: the round-6 build adopted (T62 `af20df2`), the tree packaged into the release ZIP | 1,432 | 1,358 | 1 | 73 | host shutdown (`openbox`) |

The 73 skips are the Windows-only tests (real windows, capture, input), which run in the CI `full` and `launcher` jobs.
The host shutdown tests (`tests/windows-repairs-028.test.cjs`, unchanged since 0.28) start a real host under Mono. The first one also
starts `openbox`, and fails at once without it. When the second one failed (3 of the 7 runs), the host it started wrote no ready file
within 10 s. The host is single-instance on one port, and the first test may have left its host running when it was aborted. This was
not investigated further. The second test passed in the other 4 runs, and both run in the CI `linux` job.

Other local checks:

- **Desktop host under Mono (Xvfb):** the real host (`desktop/DesktopHost.cs` compiled with `mcs`) with all eight slots held. A ninth
  request was refused `host-busy` 257 ms after it arrived, with all eight holders logged. With the default pool minimum the same
  check measured 2,941 ms, and the new test fails on the old code (5.4). This is Mono on Linux, not Windows.
- **Seating replay** (`tools/boundary-replay-0370m62.cjs`): the published 6.1 sequence (synthetic mode). The boundary traces from CI runs
  47759443354 (`m62-t8-1x10-d2`, frame 104) and 47775072739 (`m62-t8-5x30-pm1`, frame 183) were replayed exactly against their
  simulator event logs (3.4).
- **Package verification** of the release ZIP from a fresh extraction into a path with spaces:
  `tools/make-release-0370m62.py verify`: OK.

## 8. Open

- **3840 × 2160 / 125 % on the target PC: not run.** In order: H, L, M, K, J, I (`EightMax-0.37.0-Milestone-6.2-PC-Test-Instructions.md`).
- **Applied but not confirmable** (5.3). A press that ends a hand can be applied by the simulator but not confirmed before the next hand
  appears. The table is then paused for review and nothing is repeated. The run then fails its pause check, unless an injected fault
  explains the pause; both round-5 cases were cash runs. This is not repaired in 6.2; two candidate repairs are named in 5.3.
- **Host contention under load** (5.4): round 6 refused nothing under heavy load (0 `host-busy` in 131,476 requests and at every probe level). The final run is the remaining CI check, and the PC runs show whether a 3840 × 2160 desktop changes this.
- **The 6.1 seating frame from the target PC:** the repair was built from the published event sequence and verified by replaying combined frames
  captured on CI. Exact replay of the PC frame needs the two trace files named in 3.5, sent privately, or the replay result from the
  one-line command in the PC instructions.
- **One-table memory at 4K:** the repair passed every pinned one-table run on CI (1920 × 1080). Whether 3840 × 2160 changes the margin is
  unknown until options L and M run on the PC.
- **The final Windows run on the exact ZIP** (section 6) is in progress.

Acceptance stays open until the PC runs come back and every required check passes.
