# 0.37.0 Milestone 6.2 - test expectation changes

Every expectation that changed in Milestone 6.2, why, and what still holds. No test was disabled, skipped or loosened in what it
protects; no acceptance limit changed (memory: growth <= 25 % of the first third + 64 MB and slope < 2 MB/min over the second half,
judged from 10 minutes of samples; the press interlock, the emergency stop, process ownership and the rule that a rejected or uncertain
press is never repeated are unchanged and tested).

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/hand-state.test.cjs` (explicit rejections) | each defective reading carried the revision that was just accepted | each defective reading is a reading of the NEXT frame (revision + 1) and is refused with the same code as before; one new case: a reading of the SAME revision with other content is refused as `frame-mismatch` | Milestone 6.2 repair of the hand 22 -> 23 seating contradiction: one rendered frame cannot show two different tables, so a reading that disagrees with the frame its status strip names is refused before any other check. Every earlier rejection code is still produced by its defect |
| `tests/windows-findings-0362m3.test.cjs` (unreadable codes) | eight unreadable codes | nine: `frame-mismatch` added | a combined capture says nothing about the hand; like a low-confidence frame it is refused without turning the hand untracked. The other eight codes and the test's 30-frame check are unchanged |
| `tests/input-driver-0362m40.test.cjs` | driver build `0.37.0-m6.1` | driver build `0.37.0-m6.2` | the input driver was changed and rebuilt (raise modes, stability check, raise before move, activation trace - all off unless a request asks for them) |
| `tests/host-trace-0370m61.test.cjs` (desktop host) | `AssemblyInformationalVersion("0.37.0-m6.1")` | `0.37.0-m6.N` (N = 1..9) | the host was rebuilt with its Milestone 6.2 version; its connection handling (8 slots, readable 503, slot released when the reply is sent, backlog 32), checked in the same test, is unchanged |
| `tests/release-0370m61.test.cjs` (release record) | the three executables Milestone 6.1 rebuilt are on disk with the Milestone 6.1 hashes, built from the sources on disk | for an executable that Milestone 6.2 rebuilt again: the Milestone 6.2 rebuild replaced exactly the Milestone 6.1 binary, and that binary is the one the Milestone 6.1 Windows CI build produced (file version 0.37.0.7). The file on disk, its build evidence and its sources are checked by `tests/release-0370m62.test.cjs`. Executables without a later rebuild: unchanged checks | the chain rule every earlier milestone uses (`tests/release-chain.cjs`) |
| `tests/release-0370m61.test.cjs` (versions) | assembly 0.37.0.7, `0.37.0-m6.1`, driver `0.37.0-m6.1`, READ-ME-FIRST / CHANGELOG start with Milestone 6.1 | assembly 0.37.0.7 or a later 0.37.0.x, `0.37.0-m6.N`, first entry Milestone 6.N | the application version stays 0.37.0; only the build of a later 0.37.0 milestone differs |
| `tests/release-0370m61.test.cjs` (Milestone 3.1 record list) | `release-0370-m61.json` first | a newer record (`release-0370-m62.json`) may come first, then `release-0370-m61.json`, `release-0370-m6.json` | the Milestone 3.1 identity check must read the newest record |
| `tests/release-0370m6.test.cjs` (Milestone 3.1 record list) | only `release-0370-m61.json` may come before `release-0370-m6.json` | `release-0370-m62.json` or `release-0370-m61.json` | as above |
| `tests/release-chain.cjs` | order ends with `release-0370-m61.json` | order ends with `release-0370-m62.json` | a new release record |
| `tools/m6-0370-tests.cjs`, `tools/m61-0370-tests.cjs` startup check "every executable is the one recorded" | read `release-0370-m61.json` (Milestone 6 launcher) / `release-0370-m61.json` (Milestone 6.1 launcher) | read the newest record present (`release-0370-m62.json`) | the earlier launchers still ship and must keep working in the Milestone 6.2 package |
| `windows/Test-Milestone31.ps1` (release record list) | `release-0370-m61.json` first | `release-0370-m62.json` first | as above |
| `tools/host-contention-probe-0370m61.cjs` (result format) | version 1; the file was written only when every level ran; a host the probe started that never became ready was left running | version 2: the file is written whatever happens (with `error` / `errorDetail`), each level adds `machineCpuPct` and `probeCpuS`, `--load` is recorded, a host already answering on port 48713 is reported as `another-host-running` (exit 3) instead of starting a second one, a host the probe started that never became ready is stopped by the probe's own handle | the 6.1 fix had to be retested under load: Windows CI run 47751370319 ran the probe beside a five-table workload, the single-instance host could not start and the probe left no file. The levels, the requests and the verdict (`refusedBelowEight`) are unchanged; `tests/host-trace-0370m61.test.cjs` still passes unchanged |

Corrections to NEW Milestone 6.2 tests (found by the Windows CI run 47751370319, before release):

| Test | First version | Corrected | Why |
|---|---|---|---|
| `tests/raise-modes-0370m62.test.cjs` (await mode) | the driver polled at least 5 times while it waited 25 ms for the activation | the driver waited at least 20 ms (the 25 ms activation lag) and polled at least once | the test judged the wait by the number of polls; on Windows `Thread.Sleep(1)` lasts one timer tick (up to 15.6 ms), so the Windows-built driver waited 35 ms in 3 polls. What the test protects - one SetForegroundWindow call, no fallback, the press only after the activation - is unchanged |
| `tests/raise-modes-0370m62.test.cjs` (client default) | a driver client without options asked for no raise mode (the Milestone 6.1 two-call raise) | a client without options asks for `await` when the driver offers it; `raiseMode: 'fallback'` asks for none (the 6.1 raise, kept as the control arm); a driver that does not offer raise modes is asked for none | Milestone 6.2 input repair: every rejected press of the five- and eight-table workloads of Windows CI runs 47720783184 (8) and 47751370319 (7, all with the 6.1 raise) followed the two-call raise and lost the activation within 5 ms after the button went down, before the control captured the press; the two `await` eight-table arms of run 47751370319 had none in 4 876 presses. An `await` raise that does not settle is refused before any input (`raise-unsettled`), never repeated |

Corrections to NEW Milestone 6.2 tests (found by the Windows CI run 47759443354, before release):

| Test | First version | Corrected | Why |
|---|---|---|---|
| `tests/raise-modes-0370m62.test.cjs` (capabilities, statistics) | the driver offers raise modes, the stability check, raise before move and the activation trace; statistics `activationLost`, `raiseAwait`, `stableChecks`, `preRaises` | the same, plus `raiseRearrive` and the statistic `rearrivals` (all still checked) | the pointer re-arrival after a raise at the press point (below; an option, off by default since round 5) |
| `tests/raise-modes-0370m62.test.cjs` (client default) | a client without options asks for `await` when the driver offers it | it also asks for raise before the pointer moves (`raiseBeforeMove`) when the driver offers it; `raiseBeforeMove: false` gives the Milestone 6.1 order and `raiseRearrive: true` the pointer re-arrival (comparison runs only); a driver that does not offer an option is not asked; a non-boolean value is refused when the client is made | the `await` default still lost one press in 9 821 (run 47759443354, five-table tournament) with the same signature; all 9 lost presses traced in runs 47751370319 and 47759443354 followed a raise made at the press point while the pointer rested there since before the raise, and the activation went to the thread of the window that had covered the point. The pointer re-arrival (the round-3 default) did not reduce the losses (run 47769056464: `await` with re-arrival 4 in 19 648 actions, the 6.1 raise with re-arrival 4 in 9 808). Raising before the motion lost none in 24 924 actions (run 47775072739, about 19 900 raised presses; about 8.6 were expected at the earlier rates) |
| `tests/m62-runner-0370.test.cjs`, `tools/m62-0370-tests.cjs` (repairs present) | the default raise mode is `await` | the default raise mode is `await`, the target is raised before the pointer moves, and the pointer re-arrival is off | as above |

New checks (Milestone 6.2): the hand 22 -> 23 transition replayed through recognition and tracking, the combined frame refused and the
next whole frame accepted (`tests/seating-replay-0370m62.test.cjs`); retired tables release their frames and the memory diagnostics
(private bytes, after-GC floor, retained counts) are reported without changing the judgement; the evidence frames of an unconfirmed input
are kept as lossless PNG (the same bytes the evidence files always held) and the raw frames released; the diagnostics recorder of a
multi-table run keeps 2 000 events in memory (its dump writes the last 1 500); the harness started with a pinned young generation keeps it
after a quiet period, while the default shrinks it, and the run records which it had (`tests/memory-retention-0370m62.test.cjs`);
the host contention probe's result is written when it cannot run, a running host is not started twice, each level records the machine's
CPU use (`tests/host-probe-0370m62.test.cjs`);
the desktop host releases a connection slot before it writes the request-log line, every slot has a holder record and every busy
reply logs the holders it saw, the connection policy (8 slots, busy pool of 8, 250 ms wait, backlog 32) is unchanged, and the host's
sources compile with Mono at C# 5; the host trace records a host-log read that the host refused as refused and reads the log once more,
and counts a reply whose body the caller has not read apart from requests waiting for headers; the thread pool's minimum (32) is set
before the host accepts connections and every handler's wait for a thread is recorded; the host itself, run under Mono on Linux with all
eight slots held, refuses a ninth request host-busy after the 250 ms wait and within 2 s (2,941 ms without the raised minimum on a
4-processor machine: that version fails this check), logs the eight holders and how long the busy handler waited for a thread, and
releases the slots of closed connections (skipped on Windows, where the built host runs in the probe and the workloads, and when Mono
or Xvfb is missing)
(`tests/host-slots-0370m62.test.cjs`; the Milestone 6.1 checks of the host in `tests/host-trace-0370m61.test.cjs` are unchanged and pass);
the capture tear probe's classification (`tests/tear-probe-0370m62.test.cjs`); the driver's raise modes, stability check, raise before
move (the default) and activation trace, every refusal before any input, and the pointer re-arrival (an option): on a virtual desktop
that routes a press by where the pointer last moved (`staleRouting`, the round-3 hypothesis, which Windows CI did not confirm: the losses
continued with the re-arrival) a press right after a raise at the point is lost without the re-arrival and reaches the target with it,
the re-arrival stays inside the control, and no free adjacent point refuses the press before any input
(`tests/raise-modes-0370m62.test.cjs`); a press that reaches a control spanning the screen (the desktop under a table that vanished at
the press, Windows CI run 47751370319) is reported with the point where it was released, the driver's own release move is not read as
manual input by the next operation, and a real manual move still is (`tests/raise-modes-0370m62.test.cjs`, press guard; the Milestone
4.0 press-guard test still finds `no click was completed there; the action is not repeated` for a press released off a control of
known size); harness window changes run alone and
wait for the window's applied report, the emergency stop still refuses them (`tests/exclusive-window-0370m62.test.cjs`); the Milestone 6.2
runner and launcher (`tests/m62-runner-0370.test.cjs`); the release (`tests/release-0370m62.test.cjs`).
