# EightMax Test Workbench 0.37.0 Milestone 6: reliability improvement report

This report compares Milestone 6 with the Milestone 5 baseline (ZIP `db524a4b...8de829`, CI run 47359422143). It covers what is more reliable or safer, how each change was proven, and what is still unreliable. The details are in the development report (shipped in the ZIP), the root cause analysis and the sustained-testing report.

Every result below comes from the bundled simulator, offline fixtures, a Linux container or GitHub-hosted Windows runners. **The target computer has not been tested.**

## 1. Input safety (brief §3)

| | Milestone 5 | Milestone 6 | proven by |
|---|---|---|---|
| last check before the press | full hit check a few steps before `SendInput` | **press interlock**: immediately before `SendInput`, under the emergency-stop lock, the driver checks again that the cursor is at the checked point, that the registered target is the top-level window under it, and that the window belongs to the registered process; otherwise nothing is pressed (`press-interlock`, never repeated) | driver tests; Windows CI full acceptance |
| which programs can be registered | the simulator by name | only `EightMaxTestTable.exe`, byte-identical to the shipped file (`not-bundled-simulator` otherwise) | registration tests |
| a refusal by an emergency stop already latched | could be classified "possibly delivered" | the driver reports whether any input reached Windows (`pressed`); `pressed: false` is a refusal before input | `tests/outcome-classes-0370m6.test.cjs` |
| faults exercised in real-window runs | Milestone 5 rotation (close + reopen, emergency stop) | close + reopen, move / resize, minimise, focus loss, host outage, emergency stop; every one must be injected and recovered from | sustained workloads, Windows CI |

**Result on Windows CI.** Across all Milestone 6 sustained runs, no press went to a window other than its registered target. The press guard reported no misdirected presses, and no press landed on another table. The one press refused as misdirected in the comparison runs was in the Milestone 5 baseline. Tables placed off the desktop received no input: on the 1024 × 768 fallback display, 10 safety refusals were recorded before any input.

## 2. Outcome classes (brief §5)

Milestone 6 classifies every operation into exactly one of six classes: confirmed, rejected, planned interruption, safety refusal, invalid target, unconfirmed. Every operation that was sent but not confirmed keeps an evidence record (window, identity, driver report, frames, timeline, screenshots before and after). The harness reconciles each record against the simulator's own record.

Two reproduced defects were repaired, each with a deterministic test:
- a planned harness stop left an applied action uncertain;
- a window minimised during confirmation stayed unclassified.

Nothing is repeated blindly. A `rejected` press is never re-sent: the table is safety-paused for the operator.

**Result on Windows CI.** In every Milestone 6 sustained run, each `rejected` press was checked against the simulator's record, and **none had been applied**. The new check "no operation classified rejected that the simulator applied" passed in every run.

## 3. Hand-state reconstruction (brief §4)

The state oracle compares the production reader and tracker with the simulator's truth on every frame (four formats, five sampling modes).

- **Repaired:** cash seats that were not dealt in had been reported as eliminated with stack 0. They are now `not-dealt-in` with an unknown stack.
- **With every frame read:** 0 silent contradictions and 0 untracked hands in all four formats.
- **Under sparse or gapped sampling:** the tracker refuses hands whose opening it never saw, instead of guessing. The Milestone 6 runner now requires 0 persistent stalls in the full-view modes; that requirement is stricter than before.

## 4. Process isolation (brief §6)

Runs record every process they start, with its start time. A process is stopped only if its id still has that start time, it is not a system process, and it is in the runner's own session. PID reuse and "children" older than their parent are refused and logged. `tests/windows/M6-Process-Ownership.ps1` proves this with real processes on Windows. The setup-dialog test stops only processes it saw start.

## 5. Intermittent failures carried from earlier milestones

| failure | Milestone 5 | Milestone 6 |
|---|---|---|
| `input-driver-035` (emergency-stop reset refused as busy) | intermittent | **repaired** in the driver: the reply now follows the clean-up; the test is unchanged and passes |
| `http-029` (parse failure) | failed in the Milestone 5 suite on Linux CI run 47412019320 (the baseline tree) | **repaired** (the test program exits cleanly, and a stray runtime line is reported, not parsed); every case still required |
| "fetch failed" (harness to local host) | ended a Milestone 4 scenario | cause **not established**. The harness now retries with back-off, and after that retires the table with a recorded violation; a click is never retried. 0 occurrences in the Milestone 6 sustained runs of runs 47412019320, 47416311301 and 47418151385; **4 in one workload of run 47426575611** (`t8-8x30`, under contention for the host's 8 connections, root cause 20) and **1 in the final run 47435354153** (`t6-5x30`, on a click). Each click was classified "possibly delivered" and paused the table; the simulator shows none was applied. Not repaired |

## 6. Sustained operation (brief §10)

Milestone 6 adds sustained real-window workloads: 1 and 2 tables for 10 minutes; 5 and 8 tables for 30 minutes; time-based tournaments with breaks for 40 minutes; tournament and cash; six-max and eight-max; all faults. Memory growth is judged for every long-lived process, and every attempt is recorded. The sustained-testing report lists each attempt.

What the sustained runs found, and what became of it, is in the root cause analysis:
- defects 11–15, 17 and 18 were test-tool or runner defects; they are repaired with tests;
- **16** is open: presses never received under 5- and 8-table load. The A/B run shows the Milestone 5 baseline does the same. It is handled safely: classified `rejected`, never applied, never repeated, the table paused. Each one still fails the sustained workload;
- **19** is open: the memory slope of the test harness's own process. The Workbench processes stayed flat.
- **20**: a click refused by the busy desktop host (`host-busy`, before the host read it) was classified "possibly delivered". It is now classified as a refusal before input. The contention for the host's 8 connections under 8 tables is not removed.

## 7. What is not claimed

- That press loss under heavy load is repaired: it is not.
- That the 1- to 8-table workloads pass on the target computer: it was not tested. The hosted runners have 4 logical processors and no GPU.
- That any 4K behaviour was verified: the hosted display refused 3840 × 2160.
