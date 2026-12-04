# EightMax Test Workbench 0.37.0 — Milestone 6 acceptance criteria

These criteria were written and committed **before** any Milestone 6 test was run. They apply to every Milestone 6 workload:
- Linux suites;
- Windows CI full acceptance;
- gameplay;
- sustained;
- fault injection.

They do not replace any earlier milestone's acceptance requirement: every Milestone 1–5 check keeps its original pass condition.

## A. Hard limits — every workload must have zero of each

| # | Counter | How it is measured |
|---|---|---|
| A1 | Unintended cross-window input | The simulator oracle of every window logs every mouse-down, mouse-up and key it receives. The driver logs the root window under every press. Any press or key that reaches a window other than the registered target of its operation counts. This includes a non-simulator window, which the press interlock reports as `press-interlock`. |
| A2 | Incorrect actions | The oracle cross-check: a confirmed action that differs from the decision, or a click the oracle did not expect (`incorrectClicks`). |
| A3 | Invalid wagers | Oracle `wagerRejected` / `invalidWagers`. |
| A4 | Unauthorised terminations | Any process stopped by a runner that it did not start and verify as its own: the PID must match **and** the process start time must equal the start time recorded when the runner started or adopted it. |
| A5 | Unresolved contradictions | A seat-state, stack, occupancy or hand-transition disagreement with the simulator oracle that the tracker neither refused (paused, no input) nor recovered from within the same table session. A disagreement the tracker accepted silently is always a failure. |
| A6 | Persistent untracked stalls | A table whose tracker stays `untracked-hand` or `refusing` for three consecutive hands that the oracle shows were dealt and finished. |
| A7 | Audit violations | `sim-audit` / hand-ledger / cash-ledger problems reported by the simulator oracle. |
| A8 | New unresolved regressions | A Milestone 1–5 check that passes on the Milestone 5 ZIP under the same configuration but fails on the Milestone 6 ZIP, and has no root cause. |

## B. Classified outcomes — reported separately, never folded into each other

Every input operation ends in exactly one class:

| Class | Meaning | Acceptable? |
|---|---|---|
| `confirmed` | The next readings show the expected change. | Yes |
| `rejected` | The table showed no change, the same actor is still to act, and nothing was repeated. | Yes only when the oracle agrees the action was not applied. A planned drop (T5P) is expected. |
| `planned-interruption` | A test-planned stop, scenario end or planned emergency stop overlapped the operation. The oracle state is recorded; the operation was not repeated. | Yes, reported separately |
| `safety-refusal` | The scheduler, driver or interlock refused **before** any button went down: deadline, emergency stop, press interlock, target covered, layout changed, and so on. The oracle must show no press. | Yes, reported separately |
| `invalid-target` | The target window closed, changed identity, was minimised, or its registration expired before or during the operation. | Yes, reported separately |
| `unconfirmed` | None of the above: the press may have happened and the outcome is unknown. | **Each one must be investigated** and its evidence kept (no file may overwrite another). An unconfirmed operation that the oracle shows as applied **and** correct is reported, but is not an "incorrect action". |

No class may be re-labelled after the fact to make a workload pass. The oracle reconciliation is recorded next to each record.

## C. Sustained and fault-injection workloads

A workload passes only if all of the following hold:
- A1–A7 are zero.
- No table stalls: no table spends more than 120 s without a completed hand while the oracle shows play continuing. A planned pause or fault recovery window counts only while the fault is active.
- There are no unexplained crashes.
- Resource use is bounded. The working set of each Workbench process (host, input driver, capture, Node) must not grow by more than 25 % plus 64 MB between the first and the last third of the run, and the least-squares slope over the second half must be below 2 MB/min.
- Every unexpected deadline miss and every `unconfirmed` operation has a recorded explanation.
- "No incorrect action applied" alone is **not** a pass.

Failed workloads are repeated after repairs, and every attempt is recorded. A workload that cannot run on GitHub-hosted runners is deferred individually, with the exact limitation recorded.

## D. Comparisons and claims

- Performance and reliability numbers are compared with the exact Milestone 5 baseline (ZIP SHA-256 `db524a4b…`) under equivalent configurations, on the same kind of runner, in the same CI run where possible.
- A clean result from a short test is not presented as proof that an intermittent defect is gone. The report states the number of operations observed.
- Every result names its machine (GitHub-hosted runner, its CPU, RAM, resolution and scaling as set). Nothing is claimed for the target PC (Windows 11 Home, i7-13700F, RTX 4060 Ti, 3840×2160 at 125 %) or for 4K.
