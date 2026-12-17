# EightMax Workbench 0.37.0 • Milestone 6.8

17 December 2026 • Windows x64 • Native solver 5.38

## Release decision

The built-in simulator and dedicated play-chip test window recorded target confirmations across all four streets. The matrix used the extracted Windows package in Edge on a hosted Windows runner. No authorized third-party play-money client, credentials or approved adapter was available. External execution is blocked and **unverified**. These timings do not benchmark the operator's PC.

## Packaged execution

The normal matrix covered 84 completed hands. The controller requested 1,196 decisions and the targets confirmed all 1,184 sent actions. All 12 blocks were cancellations during deliberate Pause or Stop checks. No action was left with an unknown outcome in this matrix.

| Path | Requested | Sent | Confirmed | Blocked | Failures | Unknown | Preflop | Flop | Turn | River |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Tournament | 994 | 986 | 986 | 8 | 0 | 0 | 400 | 288 | 194 | 104 |
| Local window | 158 | 154 | 154 | 4 | 0 | 0 | 45 | 37 | 36 | 36 |
| Independent hands | 44 | 44 | 44 | 0 | 0 | 0 | 16 | 16 | 9 | 3 |

| Mode | Tables | Hands | Requested | Sent | Confirmed | Blocked | Failures | Unknown | p95 ms | Max ms | Streets observed |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Tournament | 1 | 2 | 39 | 39 | 39 | 0 | 0 | 0 | 61.3 | 71 | preflop / flop / turn / river |
| Tournament | 2 | 4 | 98 | 98 | 98 | 0 | 0 | 0 | 67.7 | 102.4 | preflop / flop / turn / river |
| Tournament | 5 | 13 | 280 | 278 | 278 | 2 | 0 | 0 | 71.2 | 106 | preflop / flop / turn / river |
| Tournament | 10 | 27 | 577 | 571 | 571 | 6 | 0 | 0 | 96.6 | 212.2 | preflop / flop / turn / river |
| Local window | 1 | 2 | 8 | 8 | 8 | 0 | 0 | 0 | 90.5 | 90.5 | preflop / flop / turn / river |
| Local window | 2 | 4 | 16 | 16 | 16 | 0 | 0 | 0 | 98.4 | 98.4 | preflop / flop / turn / river |
| Local window | 5 | 10 | 40 | 40 | 40 | 0 | 0 | 0 | 178.2 | 179 | preflop / flop / turn / river |
| Local window | 10 | 20 | 94 | 90 | 90 | 4 | 0 | 0 | 260.6 | 393.2 | preflop / flop / turn / river |
| Independent hands | 1 | 2 | 44 | 44 | 44 | 0 | 0 | 0 | 57.8 | 64.6 | preflop / flop / turn / river |

Counts cover the normal matrix, including intentional Pause, Resume and Stop. A request starts when the controller submits the state for a native decision. Sent means submitted to the target or dispatched by its broker. Confirmation requires a fresh matching target record. Blocked counts refusals before dispatch, including cancelled work. Failures count errors and may overlap blocks or unconfirmed sends. Unknown means that delivery could not be resolved. Latency includes queue time from the scheduled decision through confirmation. The 150 ms interval between actions is outside the 1,500 ms limit.

### What was verified

- Each tournament action was checked against the target's new action record, actor, hand, street, revision, amount, chips or payout and independent hand ledger. The Windows replay also invoked the pinned executable again for all 986 tournament records and checked native results and reconstructed transitions. Independent hands were exercised separately at one table with a new ledger for every hand.
- The local test uses a separate Windows Forms executable. The host uses PrintWindow to capture its rendered pixel strips, validates their checksum and reads table, cards, stakes, actor and revision. It captures again before sending a single-use command to the child through InputBroker. The target rechecks the deadline and sizing and paints its own receipt. A fresh capture must show the matching action, size, seat, prior hand, prior street, revision and next state. The test compares consecutive receipts and frames. This is a controlled visual protocol with private process input, without arbitrary client recognition or physical mouse clicks.
- The fixture uses 25 BB stacks and only seat 1. Six other seats have folded. A scripted small blind completes or raises preflop and calls bets. Each scenario resets after a fold or the river. The built-in eight-seat tournament runs all funded seats with stack carryover.
- Solver 5.38 uses 16,384 samples, uniform opponents, a call and check-down model, and one permitted opening size. No re-raises, ICM or GTO accuracy claim. No native source change was needed. The later 5.38 branch head changed its CI workflow only relative to the source used for the pinned build.

## Deliberate fault tests

Each row includes the unaffected table where present. These trials are separate from the normal matrix. A target crash can produce both a table error and a lost-session error.

| Scenario | Requested | Sent | Confirmed | Blocked | Failures | Unknown |
|---|---:|---:|---:|---:|---:|---:|
| changed-hand | 4 | 3 | 3 | 1 | 1 | 0 |
| worker-refusal | 4 | 3 | 3 | 1 | 1 | 0 |
| missing-confirmation | 4 | 4 | 3 | 0 | 1 | 0 |
| emergency-in-flight | 1 | 0 | 0 | 1 | 0 | 0 |
| target-crash | 1 | 0 | 0 | 1 | 2 | 0 |

The changed-hand and native-refusal tests rejected table 1 before dispatch. In the missing-confirmation case the test suppressed the receipt after sending, table 1 paused and table 2 continued. No retry was counted as success. Emergency Stop and the target crash left zero confirmed actions in those trials. The duplicate-request, duplicate-commit, wrong-table, retired-session and four-street smoke checks are in smoke.log. Controller guards and model checks are in guards.log and model.log.

### Native process interruption

- emergency • Windows PID 3092 • solver-refusal • subsequent attempt session-inactive
- kill-worker • Windows PID 8432 • solver-refusal • subsequent attempt session-inactive

The interruption harness observed a running process, verified termination and rejected reuse of the closed session. The full sequence, including any attempts that finished too early to prove the interruption, is in interruption.json.

### Regression checks

Windows selected compatibility tests • tests 44 • pass 27 • fail 0 • skipped 17. Skipped tests are excluded from passes. The Linux cross-check initially failed three fixture tests because the Windows archive removed the shell scripts' execute permissions. After restoring execute permission on those local test fixtures the selection passed 39 tests, with 5 skipped. The Windows archive was untouched.

## Build and reproduction

- [Source at build time](https://github.com/derekwtgm/PTO/tree/0412b2c85d461fb50b71fd545acdc2039ab39e2b) • [Windows workflow run](https://github.com/derekwtgm/PTO/actions/runs/50120698923)
- Workbench base `7ea672b9a533c43cefc712f9835e6d744dbb2c2a`. Solver branch reviewed at `2ec6dbdaf968a59979e397bedc7da590ff140554`.
- The workflow checks the 6.6 package hash, applies the 6.7 assembly and the 6.8 overlay, compiles the test application and desktop host, seals the files and tests a clean extraction. Rebuilding uses the solver538 artifact from [run 50091755190](https://github.com/derekwtgm/PTO/actions/runs/50091755190). That CI download is subject to GitHub artifact retention. The shipped ZIP already contains the executable.
- Solver build `87c58f3920659021` • SHA-256 `82a127965bc809b13cebf946e248a2d56295cd2370c457dd647511c0dba45617`.
- EightMax-M68-Windows-x64.zip • SHA-256 `09bb9f16ce92f52e8c750e3f3894e146be3a6ef805242cd9fef7ee6a9c7c3c93`. Independently checked 2720 manifest entries and verified the packaged overlay against the published source.
- Host and compiler details are in build-evidence.json. M68-inventory.json lists packaged launchers, workers, profiles, services and live eligibility. The test output and screenshots are retained in the evidence ZIP. Historical records in the program folder refer to their own versions.

| Compiled executable | SHA-256 |
|---|---|
| EightMaxWorkbench.exe | `3a5957f424086039e6e0c9836c97bc3942b9e2c547e78c19d668147d1e48e66b` |
| EightMaxCapture.exe | `9cb0d671405ea5685ba63575e93720dadbc2b0c8a7f1885c90231921c135cce6` |
| EightMaxInput.exe | `6b4ff8b1d63278f2c225977b72c33969295939a358f8f73d081b7370a2c75097` |
| EightMaxTestTable.exe | `512b9eca79836fab4b6128124b77fb91edbff98c722573fac4ea561611345aeb` |
| EightMaxScreenTable.exe | `c01dfab9f061a8b227c6657e6e9538ed66d2bbc53c488efded566d19486e9972` |

## Development record

The first Windows build failed to resolve the test application source path. The corrected compiler invocation passed the direct smoke test. An initial ten-table screen run exposed a duplicate guard that consumed a cancelled action key before broker dispatch. The controller now records sent actions at dispatch, cancels individual tickets and keeps the target available briefly for receipts already in flight. The subsequent matrix passed. The final Windows run also verified native interruption. The legacy practice interlock was reviewed in source and was not independently exercised with a physical input device. In local screen mode the disabled stack box can retain a previous simulator setting. The local window always uses 25 BB as indicated by the mode selector.

Study, imported profiles, replay and offline workers cannot arm the native session. Start the desktop launcher, select a profile and press Start once. Stop or an uncertain result requires inspection and a new session. See EightMax-M68-PC-Guide.txt for the operator steps.
