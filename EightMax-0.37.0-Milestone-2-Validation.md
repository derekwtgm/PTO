# EightMax Test Workbench 0.37.0 Milestone 2 - Validation

This copy ships inside the release ZIP. It records the validation done **before** packaging, on Linux.

A ZIP cannot contain the results of tests run on that same ZIP. The Windows results of the packaged ZIP (GitHub Actions,
`windows-latest`) are therefore in the repository copy of this report:

* `EightMax-0.37.0-Milestone-2-Validation.md` at the root of branch `workbench-0370-milestone-2`, github.com/derekwtgm/PTO;
* the result branches `m2-0370-results/<run id>-*`.

**Where the tests ran.**

* Everything below ran on Linux: a cloud container with Node 22, no Windows, no .NET runtime and no display.
* Nothing here ran on Windows.
* Nothing ran on your computer. The target PC has **not** run this release yet: Windows 11 Home, i7-13700F, 16 GB,
  RTX 4060 Ti, 3840 x 2160 at 125 %.

## 1. Tests executed (Linux, development tree)

| Suite | Tests | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Complete Node regression suite, Milestone 1 tree (baseline, same machine) | 1,131 | 1,033 | 1 * | 97 |
| Complete Node regression suite, Milestone 2 tree, before the manifest and documents existed | 1,162 | 1,061 | 4 ** | 97 |
| The four files of those failures, again after the manifest and documents were written | see 1.2 | | | |
| New: `tests/sim-tournament-0370m2.test.cjs` | 11 | 11 | 0 | 0 |
| New: `tests/sim-window-0370m2.test.cjs` | 10 | 10 | 0 | 0 |
| New: `tests/workbench-6max-0370m2.test.cjs` | 3 | 3 | 0 | 0 |
| New: `tests/release-0370m2.test.cjs` | 7 | 7 | 0 | 0 |

\* The Milestone 1 baseline row is the first Milestone 1 development run. Its one failure was fixed in Milestone 1:
it is the runner test, see the Milestone 1 validation report, section 1.1.

\*\* The four failures are the release-integrity and document checks:

* `checksum manifest covers every shipped file and verifies`;
* `M3 release: SHA256SUMS.txt lists every shipped file except itself`;
* `M3.1 integrity: this release passes ...`;
* `documents ship with the release ...`.

They fail by design while the tree has new files that `SHA256SUMS.txt` does not list yet, and while the reports are
not written. They are not gameplay or state defects.

### 1.1 Skipped tests

The 97 skipped tests are exactly the 97 skipped on the Milestone 1 tree on the same machine. The lists were compared by
name and are identical. They need Windows, .NET or Mono, or a display.

No test was deleted or converted to skipped. Section 3 lists every changed expectation.

### 1.2 After the manifest

See the repository copy of this report for the counts after `SHA256SUMS.txt` and the documents were written, and for
the Milestone 2 runner in mode `all`.

## 2. What the new tests establish (Linux)

* **Setup.**
  * Six-max and eight-max setups validate through the Milestone 1 game format with any blinds, ante and stacks.
  * Empty seats are skipped by the first button and never dealt in.
  * Refusals carry specific codes: cash format, unknown format, wrong seat count, too few players, bad blinds, stack too
    large, sitting out.
* **Rules, under the independent audit.**
  * 72 complete headless tournaments: six-max and eight-max, three scripted styles, 12 seeds, varied stacks, blinds,
    antes and empty seats.
  * All of them complete, with 0 audit problems.
  * Chips are conserved.
  * Every player but the winner is eliminated exactly once.
  * The test also requires the situations the audit must see: more than 20 side-pot hands, at least three side pots in
    one hand, more than 20 multi-way all-ins, split pots, more than 100 heads-up hands, more than 100 showdowns and
    fold-outs, and more than 300 street changes.
  * The development run before these tests: 150 tournaments, 4,533 hands, 234 side-pot hands, up to 5 side pots,
    855 eliminations, 0 problems.
* **Positions.**
  * Six-max positions for every button seat equal the Milestone 1 position service and the rules engine.
  * Heads-up: the button posts the small blind and acts first preflop; the big blind acts first after the flop.
  * The button rotation skips eliminated seats, checked hand by hand.
* **The audit detects defects.**
  * Injected into six-max and eight-max tables, each of these is detected:
    * a wrong payout;
    * chip creation;
    * a skipped button;
    * a wrong player asked to act;
    * a wrong big blind;
    * an eliminated player dealt in again.
  * Each injected defect must have fired, or the test fails.
  * The same seeds without a defect produce no problem (control).
* **Window side.**
  * Position labels: one place per seat for 2-8 seats, overlapping nothing the Workbench reads.
  * Labelled pictures are read exactly at 800, 960 and 1280 px for every hero seat (six and eight seats).
  * The dealer's autoplay plays complete six-max and eight-max tournaments through the window protocol, with 0 audit
    problems, and every sampled picture read back equals the table.
  * Operator button actions are applied and audited.
  * The eight-max table without a setup is unchanged.
* **Launcher and dialog.**
  * `--check-setup` accepts both formats and refuses bad setups with a reason.
  * The dialog offers both formats and validates before launch.
  * The dashboard has the format choice and loads the modules in order.
* **Workbench.**
  * The production table controller plays six-max and eight-max campaigns against the fake desktop host.
  * Tournaments run to the end, with no incorrect action, no invalid wager and a clean audit.
  * `--format` is refused for the eight-seat acceptance scenarios.

## 3. Changed test expectations (justified)

| Test | Before | Now | Why |
|---|---|---|---|
| `fixture-dealer-0362m40`, test 3 | reference picture rendered without labels | rendered with the same position labels as the window | the window now shows labels; the comparison is still exact |
| `game-format-0370m1`, feature matrix | only the eight-max tournament is simulator-implemented | the eight-max and six-max tournaments | six-max is now played (this milestone); cash formats still not |
| `release-0370m1`, test 1 | the five model modules load after the simulator controls; the panel says only eight-max is played | they load before the dealer, which now needs them, in the same order; the panel says six-max and eight-max | dependency order; true statement |
| `release-0370m1`, test 2 | the controller literally contains `seats: 8` | the default seat count is 8 and the same layout id is used | the controller takes a seat count; its default is unchanged |
| `release-0370m1`, test 5 | READ-ME-FIRST starts with "MILESTONE 1" | "MILESTONE 1" or "MILESTONE 2" | the release notes now open with Milestone 2; the Milestone 1 documents still ship |

No assertion was loosened to hide a failure. Each change follows a deliberate behaviour or wording change of this
milestone.

## 4. Remaining work

1. Windows CI of the packaged ZIP (repository copy of this report).
2. The tests that need your computer: `docs/EightMax-0.37.0-Milestone-2-Deferred-Tests.md`.
3. The Milestone 4.0 known defects stay under observation. They were not reproduced or repaired (development report,
   section 7).
