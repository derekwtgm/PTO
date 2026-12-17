# EightMax Workbench 0.37.0 • Milestone 6.9

17 December 2026 • Windows x64 • EightMax Solver 5.39

## Release assessment

**Verified in a controlled Windows test** on hosted Windows Server 2025 using the extracted ZIP. Automation started the packaged desktop executable in headless mode and operated the dashboard in Microsoft Edge. The run included the local screen application. It did not exercise an interactive double-click installation on a consumer PC. The integrated tournament mode, independent-hand mode and separate test window all ran through one live controller. The tournament and local-window tests exercised 1, 2, 5 and 10 tables. The fixed-stack integrated check used one table. The package has no approved connection to an outside client.

**Awaiting your private environment.** The supplied reference environment implements v1 through a local JSON-lines pipe. Replace it only after mapping your application's own seats, state, deadlines and acknowledgements. Its actual latency, rendering, authorization, disconnects and action confirmations have not been tested. The eight-seat fixture owns all seats and advances only on a valid command. Asynchronous games and single-seat authorization need a protocol extension. See the integration guide in m69/INTEGRATION.md and the example trace in the logs.

## Execution evidence

In the main matrix, the controller requested 1,307 decisions. All 1,289 sends had matching target confirmations. Across all normal sessions, 20 requests were cancelled before dispatch during Pause or Stop. Both ten-table groups reached all four streets. Each separate-window table exercised all eight acting seats. The additional stack, prize and timed tests are separated below. Deliberate failures and direct scripted protocol checks are excluded from these totals.

| Path | Requested | Sent | Confirmed | Blocked | Failures | Unknown |
|---|---:|---:|---:|---:|---:|---:|
| Tournament | 551 | 543 | 543 | 8 | 0 | 0 |
| Independent | 40 | 40 | 40 | 0 | 0 | 0 |
| Local window | 716 | 706 | 706 | 10 | 0 | 0 |
| Stack and ICM probes | 36 | 36 | 36 | 0 | 0 | 0 |
| Ten-table stability | 3644 | 3642 | 3642 | 2 | 0 | 0 |
| Combined | 4987 | 4967 | 4967 | 20 | 0 | 0 |

| Run | Tables | Hands | Requested | Sent | Confirmed | Blocked | Failures | Unknown | p95 ms | Max ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| windows-1 | 1 | 2 | 25 | 25 | 25 | 0 | 0 | 0 | 203.9 | 209 |
| windows-2 | 2 | 4 | 52 | 52 | 52 | 0 | 0 | 0 | 204.4 | 240.5 |
| windows-5 | 5 | 10 | 154 | 152 | 152 | 2 | 0 | 0 | 197.3 | 437.4 |
| windows-10 | 10 | 22 | 320 | 314 | 314 | 6 | 0 | 0 | 502.4 | 840.7 |
| local-1 | 1 | 2 | 40 | 40 | 40 | 0 | 0 | 0 | 232.6 | 236.9 |
| local-2 | 2 | 5 | 78 | 77 | 77 | 1 | 0 | 0 | 250 | 260.7 |
| local-5 | 5 | 13 | 202 | 199 | 199 | 3 | 0 | 0 | 269.6 | 451.7 |
| local-10 | 10 | 28 | 396 | 390 | 390 | 6 | 0 | 0 | 489.1 | 821.6 |
| fixed-1 | 1 | 2 | 40 | 40 | 40 | 0 | 0 | 0 | 192.3 | 214 |
| minimum | 1 | 1 | 12 | 12 | 12 | 0 | 0 | 0 | 192.3 | 192.3 |
| maximum | 1 | 0 | 12 | 12 | 12 | 0 | 0 | 0 | 210.8 | 210.8 |
| payout | 1 | 1 | 12 | 12 | 12 | 0 | 0 | 0 | 293.8 | 293.8 |
| stability | 10 | 270 | 3644 | 3642 | 3642 | 2 | 0 | 0 | 488.3 | 895.9 |

Windows rows use tournament mode. Local rows use the separate Windows application. Minimum and maximum rows use 2.1 and 10,000 BB stacks. The payout row uses 2.1, 7, 10, 25, 75, 100, 300 and 10,000 BB stacks with payouts of 50, 30 and 20 units. A hand can end before the turn or river. A row includes completed hands plus actions on the last unfinished hand.

### Target-confirmed decision coverage

| Run | Fold | Check | Call | Raise | All-in | Re-raise | Preflop | Flop | Turn | River | 32,768 samples | Exact river |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Tournament | 170 | 32 | 220 | 121 | 103 | 68 | 472 | 53 | 14 | 4 | 137 | 0 |
| Independent | 7 | 6 | 20 | 7 | 7 | 4 | 26 | 8 | 6 | 0 | 12 | 0 |
| Local window | 248 | 42 | 288 | 128 | 142 | 65 | 607 | 67 | 28 | 4 | 184 | 0 |
| Stack and ICM probes | 12 | 0 | 18 | 6 | 8 | 3 | 36 | 0 | 0 | 0 | 12 | 0 |
| Ten-table stability | 1216 | 185 | 1293 | 948 | 737 | 584 | 2972 | 373 | 96 | 201 | 823 | 2 |

All-ins include short calls and raises. Re-raises are a subset of raises. Requested counts include work cancelled before sending. Blocked includes requests cancelled during Pause or Stop. Unknown indicates unresolved delivery. Latency runs from the scheduled due time through receipt validation, excluding the deliberate 150 ms pacing between turns. Each test checked the 1,500 ms deadline, action identity and uniqueness. The time values are from the hosted runner. Your PC has not been benchmarked.

The integrated simulator checks a new action-history entry, chips, payout and independent hand ledger. The tournament replay reran 543 native decisions and compared the wire request, decision, EV, sample count, error and game state. The separate window owns a game child process. DesktopHost captures the visible state strip, checks the window identity and frame checksum, runs the pinned solver, captures again and consumes a single-use ticket. The broker passes the input to that child. Only a new matching receipt and validated transition count as confirmation. This verifies the controlled screen protocol. A separate Linux replay passed all 4,384 recorded screen actions through fresh reference subprocesses over the documented pipe. Every observed frame and all 64 fields of every resulting receipt matched. This replay checks reproducibility with the same game code. It adds no new Windows sends. The existing physical cursor calibration tools were preserved and were not used as proof.

## Stability and faults

The ten-table window test sampled 180.4 seconds of continuous operation with mixed stacks. Including Stop and final log collection, the run took 188.7 seconds and completed 270 hands. The result covers that interval only. No multi-hour endurance, target-PC, GPU or third-party client claim is made.

A separate headless durability run drove 1,000,000 scripted actions over ten tables, completing 46,682 hands with independent rule audits and per-action receipts. This tests the protocol in process, without the solver, GUI or screen reader. The shorter interface suite also checked 3,600 scripted actions including 300 all-ins and 40 re-raises at the lower, middle and upper stack settings.

| Fault injection | Requested | Sent | Confirmed | Blocked | Failures | Unknown |
|---|---:|---:|---:|---:|---:|---:|
| changed-hand | 4 | 3 | 3 | 1 | 1 | 0 |
| worker-refusal | 4 | 3 | 3 | 1 | 1 | 0 |
| missing-confirmation | 4 | 4 | 3 | 0 | 1 | 0 |
| emergency-in-flight | 1 | 0 | 0 | 1 | 0 | 0 |
| target-crash | 1 | 0 | 0 | 1 | 2 | 0 |

Fault rows include the unaffected second table where present. An error count can overlap a block. A target crash can be seen both as a table fault and a lost session. The lost-confirmation test deliberately withheld the reply after dispatch. The affected table paused without resending. Windows worker tests observed processes 3436 and 7856, stopped one during a solve and killed the other, verified exit and rejected reuse of the closed session. The direct host smoke test issued four valid solves and confirmed four sends. It blocked four duplicate solve requests, four wrong-table commits and four repeated commits. It also refused a retired session. The guard suite exercised stale state, illegal size, epoch changes, expiry and bad receipts.

An earlier [test run](https://github.com/derekwtgm/PTO/actions/runs/50139268717) encountered a lost loopback solve response at ten tournament tables. The first candidate paused the affected table without sending. The revised controller now requires an acknowledged cancellation, a fresh state check and time left under the original deadline before it submits a new solve. The controller blocked 1 of 3 requests in the dropped-response test and confirmed the other 2 actions. It never retries a dispatched input. Prior run evidence is retained separately in the logs.

A [second candidate](https://github.com/derekwtgm/PTO/actions/runs/50139945549) passed the table matrix. At 94.8 seconds in the ten-table soak, after 2,404 confirmations, Edge reported ERR_NO_BUFFER_SPACE on a commit. The controller isolated table 8 with one unknown delivery and did not replay that command. The release allows authenticated requests to reuse a connection for up to 256 messages, with a three-second idle limit and at most four persistent slots. The final run recorded 7,437 requests over reused connections. No delivery remained unresolved in that run.

Windows compatibility selection • tests 44 • pass 27 • fail 0 • skipped 17. The same selection on Linux with Node 24.24.0 had 39 passes, zero failures and five skips. The Windows ZIP did not preserve execute permissions on the Linux shell fixtures. Three tests initially failed. Restoring execute permission on those fixtures allowed the rerun to pass without changing package contents. The test logs include both attempts. Three historical Linux engine integrations required binaries that were unavailable. Skips are excluded from passes. This targeted suite does not certify every older offline study or graphics feature.

## Solver changes and measurements

The 5.39 live model evaluates a legal check or call, fold when facing a bet, and distinct raise-to candidates at minimum, one-third pot, half pot, pot and the effective stack cap. Legal re-raises are supported at each new decision. The four range weights apply per combination and can differ by opponent. Joint samples reject card collisions. All alternatives share a deal. Close sampled decisions go from 16,384 to 32,768 deals. Identical state and options give a repeatable result independent of the request ID. Two-player rivers enumerate the eligible opponent combinations. Optional ICM evaluates final stacks under a single-table prize schedule.

For 12 heads-up rivers, the reference ranked all 990 opposing combinations with a separate JavaScript evaluator. These were call/fold positions under matching uniform assumptions. Mean absolute continue-EV error was **0.470739 chips for 5.38** and **5.61e-11 chips for 5.39**. The 5.39 weighted reference error was 5.27e-11 chips. Mean elapsed time including process startup was 15.01 ms and 12.54 ms respectively. This measures the numerical accuracy of river enumeration only.

### Eight-player timing probes

| Street | 5.38 ms | 5.39 chips ms | 5.39 ICM ms |
|---|---:|---:|---:|
| Preflop | 3.63 | 46.28 | 126.63 |
| Flop | 3.58 | 48.62 | 62.63 |
| Turn | 3.57 | 54.09 | 52.11 |
| River | 3.45 | 54.95 | 58.8 |

Each row is one synthetic position using solver-reported time. The richer 5.39 model cost more computation. The probe compares different action sets and priors. It cannot establish which multiway strategy is stronger. The model still assumes a simplified fold or call response and a check-down thereafter. It does not search full future re-raise trees. Range priors are operator inputs. No global GTO, profit, exploitable-leak or accuracy percentage follows from these tests.

The 5.39 ICM helper matched 143 ordered-finish and simultaneous-elimination cases within 6 × 10⁻¹³ prize units. The side-pot helper matched an independent chip-by-chip reference on 12,000 synthetic settlements for two through eight live seats, including ties, short calls and dead money. These two helper checks used Linux C++ builds. Windows separately tested actual native outputs and the ICM path.

## Process coverage

The package records 366 launcher, service, profile, worker and support entries in evidence/M69-inventory.json. Desktop launchers share the authenticated host. Tournament, independent hands and the eight-seat test use the same controller. The browser shows host availability, native verification, busy solver slots, target connection, errors and delivery counts. Offline analysis, study and replay have no live input route. Legacy input calibration and manual practice are separate. The inventory records routing and hashes. Individual execution of every auxiliary launcher and calibration tool was outside the Windows test selection.

## Build records

- [Workbench source used for the package](https://github.com/derekwtgm/PTO/tree/bb3a07fece5fe5dde32842e03a66a34ba7477082) and [Windows validation](https://github.com/derekwtgm/PTO/actions/runs/50141068222).
- [Solver source](https://github.com/derekwtgm/PTO/tree/e4d88cb963220609b23d6acbee1f083689258aa8) and [native build](https://github.com/derekwtgm/PTO/actions/runs/50137999558).
- Baselines were Workbench de9cc102a971eef5774b91ab9953d9320db748b4 and Solver 2ec6dbdaf968a59979e397bedc7da590ff140554.
- Build host • Windows: Microsoft Windows Server 2025 Datacenter 10.0.26100 build 26100. Solver build d93991ba8df8340a, API 1.2.0. Study defaults remain on 5.38. Live mode uses native/live539/mwcli.exe.
- Solver SHA-256 • c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d.
- ZIP SHA-256 • 3f81d56135d1dac21cbaf3bf6166e337545d33b5566b23cca0c8213413c08fe1. All 2,740 sealed files were checked independently. The package workflow uses the archived 6.8 and solver artifacts, which are subject to GitHub retention. The distributed ZIP runs without those downloads.
- Build evidence, inventory, raw decisions, screenshots, benchmark data, fault results and independent checks are in the test logs. Screenshots may show a session still in progress. Use the final JSON for totals.
