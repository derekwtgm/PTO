# EightMax Test Workbench 0.37.0 Milestone 6.1: validation report

Milestone 6.1 is a focused reliability release. Its baseline is the Milestone 6 local acceptance (`EightMax-0.37.0-Milestone-6-Local-Acceptance.md`) and the final Milestone 6 Windows CI run [47435354153](https://github.com/derekwtgm/PTO/actions/runs/47435354153).

**Acceptance status: OPEN.** Required workloads still fail on CI: 6 of the 20 sustained workloads, and both launcher H runs on their two-table tournament. In addition, the runs at 3840 × 2160 / 125 % on the target PC have not been done; see `EightMax-0.37.0-Milestone-6.1-PC-Test-Instructions.md`. Nothing in this report was run on the user's PC. Every Windows result comes from GitHub-hosted `windows-latest` (Windows Server 2025 Datacenter, 4 logical processors, 16 GB, one virtual display at 1920 × 1080). That display cannot show 3840 × 2160.

## 1. The release

| | |
|---|---|
| ZIP | `EightMax-Test-Workbench-0.37.0-Milestone-6.1.zip` (this branch) |
| SHA-256 | `3fec6b614a1bd889970398f699ac59869684a553970bcc655861f9e36de2b47c` |
| entries | 1,724 (1,723 listed in `SHA256SUMS.txt` + the manifest); strict verification passed (`ZIP-VERIFICATION-0.37.0-Milestone-6.1.json`) |
| source | complete inside the ZIP; the Milestone 6.1 changes against Milestone 6 are also in `m370m61-overlay/` |
| rebuilt on Windows | `EightMaxWorkbench.exe` (0.37.0.7, `0.37.0-m6.1`), `EightMaxInput.exe` (`0.37.0-m6.1`), `EightMaxTestTable.exe`. Built in CI run [47716995407](https://github.com/derekwtgm/PTO/actions/runs/47716995407) (job `build`), from the shipped sources (`evidence/0.37.0-m61/build/`) |
| unchanged | EightMax 5.1 `native/mwcli.exe` (`b3e675bf…`), `src/engine.js`, `EightMaxCapture.exe`, `EightMaxWgc.exe`, Node.js |
| safety | press interlock, emergency stop, process-ownership checks and the rule that a rejected or uncertain press is never repeated: unchanged and tested. Input only to the bundled simulator; solver decision execution disabled; no acceptance limit changed |
| previous | Milestone 6 ZIP `28f366cb…3947`, branch `workbench-0370-milestone-6` |

## 2. CI runs

Every run is listed; no attempt was discarded. Results branches: `m61-0370-results/<run>-<job>`.

| run | what | result |
|---|---|---|
| [47716995407](https://github.com/derekwtgm/PTO/actions/runs/47716995407) | development build on Windows, host contention probe, targeted reproductions, 13 workloads (dev tree = the release sources) | build and probe passed. Targeted: the old-invocation reproduction passed; the corrected 2-minute run failed (its fault spacing was 60 s, too wide to fit every fault into 2 minutes; spacing set to 15 s in the release). Workloads: 3 passed, 10 failed (sections 3.4–3.6) |
| [47720783184](https://github.com/derekwtgm/PTO/actions/runs/47720783184) | **final**: the exact release ZIP: package, Linux suites, launcher I and H, dialog, startup, full acceptance (Milestone 6.1 and Milestone 6), profile, probe, the original 20-workload matrix | **failure**. Every non-sustained job passed except the two launcher H jobs; sustained 14 of 20 passed (section 4) |

Linux container, release tree: complete suite 1,368 tests, 1,291 passed, 4 failed, 73 skipped.
- Three failures were the component-metadata tests. They pass after `desktop/COMPONENT-VERSIONS.json` was regenerated from the new build evidence; the ZIP contains the regenerated file.
- The fourth (`windows-repairs-028`) needs the `openbox` window manager. The container does not have it; the Linux CI job installs it.

## 3. The six issues

### 3.1 Option H sustained cash invocation: FIXED AND VERIFIED ON CI. The packaged launcher at 4K is not yet verified.

- Cause: confirmed in the launcher source. The Milestone 6 option H cash runs passed `--hands 1000000` without `--full-duration`. A 10-minute run could never reach that target, so it failed on that check alone.
- Fix: cash runs now use `--hands 4` (1 table) or `--hands 8` (2 tables) with `--max-minutes 10 --full-duration`, the Windows CI minimum hand counts. The Milestone 6 launcher in the package uses the same arguments (`tools/m6-0370-tests.cjs`). Covered by `tests/m61-runner-0370.test.cjs`.
- Run 47716995407, same arguments:
  - one table (`c6-1x10`): played the whole 10 minutes, 30 hands, 589 confirmed actions. Its only failed check was the harness memory slope (3.4).
  - two tables (`c6-2x10`): **passed**, 18 hands, 352 confirmed.
- **Through the packaged launcher** (final run 47720783184, `RUN-0370-MILESTONE6.1-TESTS.cmd H`, Normal speed):
  - 1,920 × 1,080 at 100 %: one cash table **PASS** (28 hands), two cash tables **PASS** (17 hands);
  - 1,920 × 1,080 at 125 %: one cash table **PASS** (28 hands), two cash tables **PASS** (17 hands).
  - Both launcher jobs still failed, on the two-table eight-max tournament (sections 3.4 and 3.5).
- At 3840 × 2160 / 125 % on the target PC: not run (instruction run 1).

### 3.2 Two-table cash fixture timeout at 350 s: DIAGNOSTICS ADDED AND VERIFIED; the timeout was NOT REPRODUCED

- A fixture wait that times out now records:
  - the event awaited;
  - the table, window handle and process identity (id and start time);
  - the last fixture output;
  - the active fault.
- The run is then a FAILED run with `abort-*.json`, kept in the diagnostic ZIP, which now holds the whole results folder.
- Verified on Windows (run 47716995407, targeted): the old two-table invocation with an injected fixture timeout ended FAILED, with its abort record and diagnosis.
- Same configuration and fault order: two six-max cash tables, every fault, run on CI in run 47716995407 (`c6-2x10`, passed) and again in the final matrix.
- The 350 s timeout did not occur on CI. The original local diagnostic named no event, so its cause is unknown.
- **Open until option H on the target PC either passes or returns an abort record.**

### 3.3 Eight-max tournament, hand 13 → 14, seat 7 eliminated after 630 chips: NOT REPRODUCED; OPEN

- New instrumentation: a hand-boundary trace (`src/boundary-trace.js`, `tests/boundary-trace-0370m61.test.cjs`). It keeps the frames, accepted observations and tracker state around each hand boundary. A seating contradiction, such as a seat reported eliminated after a positive settled stack, writes a dump with PNG frames. Recovery is traced too.
- Reproduction attempts:
  - 3 offline seeds with the fault order of the local run;
  - Windows run 47716995407: three one-table eight-max runs, the 20-minute two-table run and two eight-table runs.
  - Together those Windows runs played 908 eight-max hands and recorded 354 eliminations.
- Result: **0 boundary dumps**, 0 reconstruction failures, and the independent audit found 0 problems. There was no divergence to locate.
- One hypothesis was checked and rejected: that a forced all-in was read as an elimination. The tracker reports "eliminated" only for a folded seat with 0 stack, 0 bet and 0 total.
- No defect was confirmed, so no regression test was added. That would need a reproduced failure.
- What to send if it happens again: a target-PC run (option H) that hits it will dump the boundary window: frames, observations and tracker state.

### 3.4 Memory: the process is identified; the limits are unchanged; OPEN

Changes:
- Every sampled process is labelled by role:
  - the desktop host, the input driver, each simulator window (table and generation);
  - each Node process by the script it runs: gameplay harness, simulator fixture, test runner.
- Raw samples are kept (`memory-samples-*.json`); the first sample is at t = 0, and every span is recorded in milliseconds.
- Limits unchanged: growth ≤ 25 % of the first third + 64 MB, and slope < 2 MB/min over the second half, judged from 10 minutes of samples.

Run 47716995407:

| workload | judged | result |
|---|---|---|
| two-table eight-max tournament, **20 min** (`t8-2x20-memory`) | all 6 long-lived processes (driver, host, harness, fixture, 2 table windows) | **PASS**: harness −9.5 MB, 0.34 MB/min; fixture −13.3 MB, −0.41 MB/min; host 0.03 MB/min; driver 0.00 MB/min |
| one- and two-table runs, 10 min (`t8-1x10-a/b/c`, `c6-1x10`, `c6-2x10`) | the harness's own samples (602.5–606.0 s). The external samples end 1–8 s short of 10 minutes and are recorded but not judged | harness slope 3.78, −5.66, 3.14, 2.83, −2.14 MB/min; growth −8 to −34 MB (the last third always lower than the first). 3 of 5 FAIL the slope |
| eight-table eight-max tournament, 30 min (`t8-8x30`) | 12 processes | **FAIL**: harness slope 2.10 MB/min, growth +20.7 MB (allowed 108.2); every other process passed |

Findings:
- In the 10-minute runs the slope failures come from a 95–130 MB resident-memory (RSS) sawtooth. In the same runs the harness's V8 heap grows 0.3–0.6 MB/min and levels off (20 → 30 MB over 20 minutes).
- At 8 tables for 30 minutes the harness grows +20.7 MB (177 → 198 MB between the first and last thirds). That is within the growth allowance but above the slope limit. It is not excused.
- **Final run 47720783184**:
  - 19 of 20 sustained workloads passed the memory check. Every 30- and 40-minute run passed with all of its processes judged (4–12 each), including both eight-table runs: harness slope 0.81–1.52 MB/min.
  - It failed in three places:
    - `c6-1x10`: harness 5.44 MB/min, growth −26.4 MB;
    - the launcher H two-table tournament at 100 %: 3.78 MB/min, −19.1 MB;
    - the same run at 125 %: 4.74 MB/min, −13.8 MB.
  - Every failure was a 10-minute harness slope with negative growth.
- The Milestone 6 local failure (Node PID 33324, 2.975 MB/min) predates the role labels. The CI evidence points to the gameplay harness, not the simulator fixture. It is confirmed only when option J on the target PC labels it.

### 3.5 Lost clicks: REPRODUCED and traced to its first divergence; root cause OPEN; not fixed

- What is now traced:
  - the driver's press trace: hit checks, the raise, the foreground and active window before mouse-down, before mouse-up and after;
  - the simulator window's own message trace on the same system clock: activation, mouse activation, button down/up, capture lost, cancel mode, click receipt;
  - the simulator's action record.
- **The common signature of all 11 rejected presses** in the six heavy workloads (5 and 8 tables, tournament and cash, run 47716995407):
  1. The target window was covered by another table. `SetForegroundWindow` returned true but left the foreground window empty (0x0). The fallback (`BringWindowToTop` + a second `SetForegroundWindow`) made the target foreground. The window recorded its activation 22–30 ms before the press. The hit check and the pre-press check both saw the target.
  2. **2–3 ms after mouse-down**, the window received `WM_ACTIVATE` (inactive, `other=0x0`). The foreground window stayed empty through the release.
  3. The window recorded **no** mouse-activation, button-down or button-up. The press never reached it. The simulator applied nothing.
- How the existing safety handled it: each press was classified `rejected`, reconciled against the simulator record, never repeated, and its table safety-paused.
- **Final run 47720783184**: all 10 rejected presses in the failed 5- and 8-table workloads have the same signature (deactivation 1.7–3.0 ms after mouse-down, no click received). That makes **21 of 21** across both runs.
- **Comparison with the local warnings** (a release that produced no click near another table's minimize/restore fault):
  - **Reproduced** in the final run, through the packaged launcher (option H), in two runs:
    - the two-table eight-max tournament at 125 %;
    - the two-table cash run at 100 %, which passed because the cash suite has no lost-click check.
  - In both, table 1's button received mouse-down. 26–49 ms later table 1 got `WM_CANCELMODE`, lost capture and was deactivated. Within 1 ms, **table 2, which the minimize fault was restoring, became the active window**.
  - The release then raised no click. Each press was rejected, reconciled with the simulator (not applied), never repeated and excused as an effect of the fault.
  - In this variant the activation goes to the restored window. In the heavy-load variant it goes to no window. Both are the same failure: the target loses activation during the press.
  - In the eight-table run with raise settle, one press on table 6 during table 4's minimize received its button-down and button-up. 26 ms after the down the window got `WM_CANCELMODE`, lost capture and was deactivated with `other=0x0`. The release raised no click. This is the local signature.
  - Shared cause: the target loses activation to no window during the press. It happens after a raise. At one or two tables, raises are needed only after faults such as minimize/restore and close/reopen. At five or eight tables almost every press needs one: about 2,400 raises per 30-minute run.
  - The local Milestone 6 runs had no trace. The CI reproduction above matches their signature (a lost release next to another table's minimize/restore).
- Frequency, from the window traces:
  - target deactivated after a raise and before its press: 6–18 times per 2,400 raises;
  - most of those were refused before input by the interlock (`safety-refusal`), as designed;
  - the 11 rejections were the cases where deactivation came after the down.
  - Time from activation to press: median 26–27 ms for the presses that worked as for those that did not, so a fixed delay is not the cause.
- **Candidate repair tested, not adopted**: raise settle (`--raise-settle`; driver: wait until the raised window has processed the raise, then check foreground and topmost again, otherwise refuse before input). The window settled in 0.06–0.11 ms in every case, and the run still had 2 rejections and 1 lost release (vs. 1 rejection without it). The repair ships but stays off.
- **Open**: what deactivates the target 2–3 ms after the down. No window recorded the activation; `other=0x0` points outside the simulator's process. Milestone 6.1 cannot fix it without the cause.

### 3.6 `fetch failed` and host connection contention: REPRODUCED, FIXED AND VERIFIED ON CI

- **Cause, reproduced on real Windows** (probe, run 47716995407; `tools/host-contention-probe-0370m61.cjs`; read-only health requests):
  1. The Milestone 6 host held a connection slot through the 500 ms drain after each reply. Concurrent clients therefore found every slot occupied long before 8 requests were really in flight.
  2. A connection that found no free slot was closed without its request being read. The client saw a reset (ECONNRESET, "fetch failed"), which the adapter must treat as possibly delivered.

| host | 4 clients | 6 | 7 | 8 | 9 | 12 (beyond the client's own maximum of 8) |
|---|---|---|---|---|---|---|
| Milestone 6 | 76 / 129 resets | 340 / 261 | 214 / 443 | 328 / 354 | 4,133 / 4,282 | 11,954 / 12,056 |
| Milestone 6.1 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 0 |

(two runs each; about 15,000–24,000 requests per level and run)

- **Fix** (`desktop/DesktopHost.cs`):
  - the slot is released as soon as the reply has been sent;
  - a connection that finds no slot waits up to 250 ms for one;
  - otherwise its request is read and answered `503 host-busy`, readable and never executed;
  - listen backlog 32;
  - `GET /api/desktop/requests` reports the connection counters.
- Unchanged: the client's 6 + 1 priority connections, the emergency stop (needs no slot), the press interlock, and no automatic repeat of a rejected or uncertain press.
- **Under sustained load** (host request trace `tools/host-trace-0370m61.cjs` in every gameplay run: timing, occupancy, host responses, reconciliation with the simulator):
  - In run 47716995407, the five-table six-max tournament made 16,746 host requests and the six heavy workloads about 99,000 in all: **0 `fetch failed`, 0 host-busy, 0 HTTP errors**. Every failure was one of the injected host-outage failures.
  - Peak open requests: 6 at five tables, 7 at eight.
  - Milestone 6 CI had recorded one `fetch failed` in the five-table six-max tournament.
  - **Final run 47720783184**, all 20 sustained workloads plus both launcher H runs: 211,345 host requests, **0 `fetch failed`, 0 host-busy, 0 HTTP errors**. Only the 2,631 injected outage failures appear.
  - The probe on the release ZIP repeated the result: Milestone 6 host 21–9,132 resets per level; Milestone 6.1 host 0 at every level from 4 to 9 clients in both runs, and 1 reset at 12 clients in one of them.

## 4. Final run against the exact ZIP

Run [47720783184](https://github.com/derekwtgm/PTO/actions/runs/47720783184), ZIP `3fec6b61…b47c` (SHA-256 checked in every job). Results branches `m61-0370-results/47720783184-<job>`.

| job | result | detail |
|---|---|---|
| package | PASS | strict verification from a fresh extraction; the Milestone 6 ZIP matches its recorded SHA-256 |
| linux | PASS | Milestone 6.1 suite: 1,368 tests, 1,317 passed, **0 failed**, 51 skipped. Milestone 6 suite (baseline): 1,285 passed, 1 failed (`windows-repairs-028`, which then passed alone 3 of 3 in both trees). Milestone 6.1 runner `all`: PASS (its real-window part is NOT RUN on Linux) |
| launcher I, 1,920 × 1,080 at 100 %, Normal | PASS | every part: startup, safety, state, faults, performance, regression, targeted (both Milestone 6.1 reproductions), windows (process ownership + 2 real tables with every fault) |
| launcher I, 1,920 × 1,080 at 125 %, Normal | PASS | the same; Windows reported 125 % |
| launcher H, 1,920 × 1,080 at 100 %, Normal | **FAIL** | tournament 1 table PASS; **tournament 2 tables FAIL** (harness memory slope 3.78 MB/min); cash 1 table PASS; cash 2 tables PASS (one lost release during a minimize fault on the other table, rejected and not repeated) |
| launcher H, 1,920 × 1,080 at 125 %, Normal | **FAIL** | tournament 1 table PASS; **tournament 2 tables FAIL** (one lost release during a minimize fault on the other table, plus harness memory slope 4.74 MB/min); cash 1 and 2 tables PASS |
| dialog | PASS | Milestone 6 setup dialog and the Milestone 5 structure group (regression) |
| startup | PASS | 115 passed, 0 failed, 0 warnings, 5 skipped |
| full acceptance, Milestone 6.1 | PASS | 144 passed, 0 failed, 0 warnings, 5 skipped; complete suite inside it 1,312 passed, 0 failed |
| full acceptance, Milestone 6 (baseline) | PASS | 144 passed, 0 failed, 0 warnings, 5 skipped |
| profile | PASS | offline per-frame profile, Milestone 6.1 and Milestone 6 code on the same runner |
| probe | PASS | section 3.6 |

**The original 20-workload sustained matrix** (Normal speed except its two mouse-speed workloads; every fault): **14 PASS, 0 warning, 6 FAIL, 0 skipped, 0 timed out.**

| workload | result | failed checks / cause |
|---|---|---|
| t6-1x10, t6-2x10, t8-1x10, t8-2x10 | PASS | |
| t6-5x30 | PASS | |
| t6-8x30 | FAIL | table 7: 1 rejected press (lost click, 3.5); 1 uncertain operation (classified, not repeated) |
| t8-5x30 | FAIL | tables 3 and 4: 2 rejected presses (3.5); 1 uncertain operation |
| t8-8x30 | FAIL | table 4: 1 rejected press (3.5); table 1: 1 press **misdirected**, refused by the safety checks (the target was no longer under the cursor at the instant of the press, so the press reached another window and was released outside any control: no click); 2 uncertain operations |
| c6-1x10 | FAIL | harness memory slope 5.44 MB/min over 10 min (growth −26.4 MB) (3.4); 30 hands, 584 confirmed |
| c6-2x10, c8-1x10, c8-2x10 | PASS | |
| c6-5x30 | PASS | |
| c6-8x30 | FAIL | table 6: 1 rejected press (3.5) |
| c8-5x30 | FAIL | tables 3 and 4: 3 rejected presses (3.5) |
| c8-8x30 | PASS | |
| t8-time-2x40, t6-time-2x40 | PASS | time-based levels and breaks checked by the audit |
| t8-2x10-fast | PASS | Fast, 2,000 px/s |
| c6-2x10-custom1600 | PASS | Custom 1,600 px/s |

Across all 20 workloads:
- 0 incorrect actions and 0 boundary dumps (no seating contradiction);
- 0 `fetch failed` in 211,345 host requests;
- every rejected or uncertain press was classified, kept its evidence and was never repeated.

Compared with the final Milestone 6 run (13 PASS, 2 warnings, 5 FAIL): the same 5- and 8-table rejected-press failures remain (3.5), and one 10-minute memory failure appears (3.4). The memory failure is new because Milestone 6.1 now judges the harness at 10 minutes, where Milestone 6 left it unjudged.

## 5. Target-PC runs (3840 × 2160, 125 %, Normal speed)

**Not run.** Exact commands, durations and what to return: `EightMax-0.37.0-Milestone-6.1-PC-Test-Instructions.md`.

| order | option | time | purpose |
|---|---|---|---|
| 1 | H | 45–55 min | the corrected one- and two-table runs (3.1, 3.2, 3.3) |
| 2 | K | 65–75 min | five and eight tables, the Milestone 6 CI failures (3.5, 3.6) |
| 3 | J | 25–30 min | memory of every process, labelled (3.4) |
| 4 | I | 45–75 min | the complete acceptance |

`SUMMARY.txt` and `display.json` record the display as Windows reports it. Milestone 6.1 acceptance stays open until these ZIPs come back and every required workload passes.
