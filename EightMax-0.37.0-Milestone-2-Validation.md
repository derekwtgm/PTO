# EightMax Test Workbench 0.37.0 Milestone 2 - Validation

This is the **repository copy**, which includes the Windows CI evidence. The copy inside the ZIP
(`docs/EightMax-0.37.0-Milestone-2-Validation.md`) records only the validation before packaging, because a ZIP cannot
contain the results of tests run on itself.

**Release ZIP tested:** `EightMax-Test-Workbench-0.37.0-Milestone-2.zip`, SHA-256
`ef5db07c55d15ab8c823ff2002388ebe510a5a0c85680f61b6014c9d9030fa08`, 1,523 entries. Every CI job checked this hash
before using the ZIP.

**Where the tests ran**

* **Linux:** a cloud container (Node 22, no display), and GitHub-hosted `ubuntu-latest` with Mono, Xvfb and Openbox.
* **Windows:** GitHub-hosted `windows-latest` virtual machines (Windows Server 2025, 2 cores, 16 GiB, one virtual
  display). These are not your computer.
* **Your PC:** nothing has run on it. The target PC (Windows 11 Home, i7-13700F, 16 GB, RTX 4060 Ti, 3840 x 2160 at
  125 %) has **not** run this release. **3840 x 2160 is not available on the hosted runners** (section 4.2).

## 0. Summary

All results below are from run [47181183788](https://github.com/derekwtgm/PTO/actions/runs/47181183788), which tested
the final ZIP. Every job of that run passed.

| Area | Result | Where |
|---|---|---|
| Package verification (fresh extraction, manifest, integrity, executables identical to Milestone 4.0, no 5.24 file) | PASS | Linux, job `package` |
| Setup dialog, six-max: `START-POKER-SIMULATOR.cmd`, the real dialog, format and autoplay chosen, Start | PASS: the simulator started with `--format tournament-6max --autoplay`; a table window opened; 14 hands, every one with 6 seats; 64 simulator actions; 0 audit problems | **Windows**, job `dialog (tournament-6max)` |
| Setup dialog, eight-max | PASS: `--format tournament-8max --autoplay`; 9 hands, every one with 8 seats; 57 actions; 0 audit problems | **Windows**, job `dialog (tournament-8max)` |
| Workbench plays six-max tables, real windows, capture and input (gameplay campaign, 60+ hands) | PASS: 63 hands, 5 tournaments played to the end, 24 eliminations recognised, no incorrect action, no invalid wager, no stall; audit of 64 hands in 6 tournaments: 0 problems | **Windows**, job `gameplay (tournament-6max)`, 1920 x 1080 at 100 % |
| Workbench, six-max, 2 tables, 180 s stability with faults | PASS: confirmed actions on both tables (53, 50), closure + reopen 2, emergency stop 1, no violation; audit 12 hands: 0 problems | same job |
| Workbench plays eight-max tables (campaign) | PASS: 66 hands, 6 tournaments, 42 eliminations; audit of 67 hands: 0 problems | **Windows**, job `gameplay (tournament-8max)` |
| Workbench, eight-max, 2 tables, 180 s stability with faults | PASS: actions (56, 51), closure + reopen 2, emergency stop 1; audit 12 hands: 0 problems | same job |
| `RUN-0370-MILESTONE2-TESTS.cmd F` at 1920 x 1080, 100 % | PASS: startup 7/7; Node suites 297 passed, 0 failed, 1 skipped (31 files); real simulator windows, six-max and eight-max, 2 tables each, autoplay: PASS; 0 files created or changed in the application folder | **Windows**, job `launcher (1920x1080-100)` |
| `RUN-0370-MILESTONE2-TESTS.cmd F` at 1920 x 1080, 125 % | PASS (same counts) | **Windows**, job `launcher (1920x1080-125)` |
| `RUN-0370-MILESTONE2-TESTS.cmd F`, requested 3840 x 2160 at 125 % | PASS (same counts), **but at 1024 x 768 at 125 %**: the virtual display refused 3840 x 2160 (`DISP_CHANGE_BADMODE`) | **Windows**, job `launcher (3840x2160-125)` |
| Engine processes during the launcher runs | only the bundled EightMax 5.1 `native\mwcli.exe` (SHA-256 `b3e675bf...2f72`), 2 processes started by the unchanged Milestone 4.0 `solver-tree` suite; **no other engine, no EightMax 5.24** | **Windows**, launcher jobs |
| Application startup (`RUN-0362-MILESTONE3.1-TESTS.cmd B`) | PASS: environment 9, integrity 10, dependencies 6, host start 86 (5 skipped), cleanup 3 | **Windows**, job `startup` |
| Full acceptance (`RUN-0362-MILESTONE3.1-TESTS.cmd C`), Milestone 2 | **PASS: 143 passed, 0 failed, 0 warnings, 5 skipped**. Unit 1,114 / 0 / 48 skipped; lifecycle 13/13; gameplay T1-T6 + T5P 9/9; multi-table 6/6 | **Windows**, job `full (m2)` |
| Full acceptance, Milestone 1 ZIP (baseline, separate machine, same run) | PASS: 143 / 0 / 0 / 5. Unit 1,084 / 0 / 47 skipped | **Windows**, job `full (m1)` |
| Linux complete suite (Mono + Xvfb), Milestone 2 vs Milestone 1, same machine | M2: 1,162 tests, 1,103 passed, **1 failed**, 58 skipped; M1: 1,131 / 1,073 / 0 / 58. The failing file (`input-driver-035`, not changed in Milestone 2) then passed 3 of 3 times alone in both trees | Linux, job `linux` |
| Milestone 2 runner, mode `all`, from the ZIP | PASS (windows part NOT RUN on Linux) | Linux, job `linux` |

**Results** are on the branches `m2-0370-results/47181183788-<job>` (result files, TAP, oracle files of the dialog
jobs, screenshots, display records, engine-process records) and in the job logs on github.com/derekwtgm/PTO/actions.

## 1. Tests executed (Linux, development tree, before packaging)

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

* The release and integrity test files, run again after `SHA256SUMS.txt` and the documents were written: 80 tests,
  79 passed, 0 failed, 1 skipped (the skipped test needs Windows). For the final package (third, see 4.1), the same
  files plus `sim-window-0370m2`: 90 tests, 89 passed, 0 failed, 1 skipped.
* The Milestone 2 runner, mode `all`, on the development tree: **PASS**. Startup, gameplay (2 suites), Workbench (1
  suite) and regression (28 suites) passed; the windows part is reported **NOT RUN** (needs Windows), not passed.
  Evidence: `m370m2-evidence/linux-runner-all.log` and `linux-runner-all.zip`.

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

## 4. Windows evidence

The workflow `.github/workflows/windows-0370-m2.yml` validates the exact committed ZIP (SHA-256 checked) with these
jobs:

* package verification;
* the Linux suite of Milestone 2 and Milestone 1 on the same machine (files that fail are rerun alone, three times, in
  both trees);
* `RUN-0370-MILESTONE2-TESTS.cmd F` on three requested desktops, watching engine processes and files written inside
  the application folder;
* the setup dialog driven like a person (`tests\windows\M2-Setup-Dialog.ps1`), six-max and eight-max;
* Workbench gameplay with real windows: a campaign of 60+ hands and a 2-table stability run with faults, six-max and
  eight-max (`tools\gameplay-acceptance-0362m3.cjs --format`);
* application startup and full acceptance of Milestone 2 and of the Milestone 1 ZIP.

### 4.1 The CI runs

| Run | Package (SHA-256) | Outcome | What it found | Fix |
|---|---|---|---|---|
| 47171331569 | first, `52acb847...` | the workflow did not start | duplicated `M2_ZIP` key in the workflow (a rename also hit the Milestone 1 line) | workflow only |
| 47171746515 | first, `52acb847...` | launcher x3, startup, full m2, full m1, linux: PASS. **Dialog x2: FAIL. Gameplay x2: FAIL** | **Dialog:** the CI helper looked controls up by name and found the label "Table format" instead of the list. **Gameplay:** every gameplay check passed (same numbers as in section 0), but the result file could not be written. In the workflow, `@('--out', '"' + path + '"')` binds the comma before the `+` in PowerShell, so the path arrived as `" D:\...json "` | gameplay: workflow only; dialog: CI helper (in the ZIP) -> second package |
| 47180260899 | second, `a3b818d4...` | startup: PASS; **dialog x2: FAIL**; the rest cancelled when the third package was pushed | the managed UI Automation client exposes **every** WinForms control of the dialog as a plain `Pane` (the tree is now recorded in `setup-dialog.json`). No combo box, check box or button pattern is available | CI helper: keyboard fallback in tab order -> third package |
| **47181183788** | **third, `ef5db07c...`** (the release) | **every job PASS** | - | - |

The second and third packages differ from the first only in `tests\windows\M2-Setup-Dialog.ps1` (a CI helper, never
used by the launchers) and `SHA256SUMS.txt`. No product file changed after the first package.

**How the dialog job drives the dialog** (third package).

* It starts `START-POKER-SIMULATOR.cmd` and waits for the window "EightMax controlled tournament setup".
* It first tries UI Automation patterns. Because they are not exposed (above), it activates the dialog, checks that
  the keyboard focus is inside it (no key is sent otherwise), and types as a person would: the format list
  (Home, and Down for six-max), six Tab presses to the autoplay box, Space, Enter (Start is the dialog's accept
  button).
* **What proves the result is not the keys but what the dialog launched:** the simulator process command line must
  contain `--format <chosen format>` and `--autoplay`, a table window must open, and the oracle must show hands with
  the format's seat count and no audit problem.
* The pressing of keys is confined to the setup dialog of this application on a disposable runner.

**Finding for accessibility:** screen readers and other UI Automation clients see the dialog's fields only as
unnamed panes when they are read through the managed client of Windows PowerShell 5.1. The Milestone 4.0 dialog is
built the same way (WinForms from Windows PowerShell). It is recorded for a later milestone, not fixed here.

### 4.2 Display configurations

`tests\windows\M32-Display.ps1` sets the requested desktop and records what it achieved:

| Job | Requested | Achieved |
|---|---|---|
| launcher (1920x1080-100), gameplay x2 | 1920 x 1080, 100 % | 1920 x 1080, 100 % |
| launcher (1920x1080-125) | 1920 x 1080, 125 % | 1920 x 1080, 125 % (120 dpi) |
| launcher (3840x2160-125) | 3840 x 2160, 125 % | **1024 x 768**, 125 %: `ChangeDisplaySettings` returned `DISP_CHANGE_BADMODE` (the virtual display offers no 3840 x 2160 mode) |

**3840 x 2160 at 125 % is therefore NOT tested.** Only your computer can test it (deferred-tests list, items 1-4).

### 4.3 Full acceptance, Milestone 2 compared with Milestone 1 (same run, same runner type)

| Stage | Milestone 2 | Milestone 1 |
|---|---|---|
| environment / integrity / dependencies | 9 / 10 / 6 pass | 9 / 10 / 6 pass |
| unit (complete suite on Windows) | 1,114 passed, 0 failed, 48 skipped | 1,084 passed, 0 failed, 47 skipped |
| host start | 86 pass, 5 skipped | 86 pass, 5 skipped |
| lifecycle A-K | 13 pass | 13 pass |
| gameplay T1-T6, T5P | 9 pass | 9 pass |
| multi-table 1, 2, 5, 8 tables | 6 pass | 6 pass |
| cleanup | 3 pass | 3 pass |
| **total** | **143 / 0 / 0 / 5** | **143 / 0 / 0 / 5** |

* The 30 additional unit tests passed are the new Milestone 2 tests that run on Windows.
* The additional skipped test is "the windows part is reported NOT RUN off Windows". On Windows it is skipped because
  the real windows part runs instead (launcher jobs).
* In run 47171746515 (first package, same product code) the Milestone 2 full acceptance had 142 / 0 / **1 warning** /
  5: the cleanup stage stopped a Windows `WmiPrvSE` (WMI provider host) process left over from the session. It did not
  recur in run 47181183788. The Milestone 1 job of that run had no warning.

### 4.4 Linux complete suite (GitHub-hosted Ubuntu, Mono, Xvfb, Openbox, concurrency 4)

| Run | M2: tests / pass / fail / skip | failing (M2) | M1: tests / pass / fail / skip | failing (M1) |
|---|---|---|---|---|
| 47171746515 | 1,162 / 1,102 / 2 / 58 | http-029 corpus; windows-repairs-028 authenticated shutdown | 1,131 / 1,071 / 2 / 58 | http-029 corpus; input-driver-035 cancel |
| 47181183788 | 1,162 / 1,103 / 1 / 58 | input-driver-035 cancel | 1,131 / 1,073 / 0 / 58 | - |
| 47181183788, files run alone | input-driver-035: 3 of 3 pass | - | input-driver-035: 3 of 3 pass | - |

These are the same timing-sensitive desktop-host and input-driver tests as in Milestone 1 (Milestone 1 validation
report, section 4.3). They fail in both trees at a similar rate, and Milestone 2 changed none of the files they test.
They are not counted as Milestone 2 regressions, and they are not claimed fixed.

## 5. New regressions

**None found.**

* On Windows, the Milestone 2 full acceptance equals the Milestone 1 result on the same run (143 / 0 / 0 / 5).
* On Linux, the only failures are the intermittent ones in 4.4. They occur in the Milestone 1 tree too, and the
  failing file passes alone.

### 5.1 Known Milestone 4.0 defects

* seat-state contradictions;
* untracked-hand refusals;
* unconfirmed input;
* the cross-window mouse press;
* deadline misses.

**None of them is repaired.** The full-acceptance stability scenarios record related counters. In these runs they
were (Milestone 2 / Milestone 1, same run):

| Counter (sum over the stability scenarios) | Run 47171746515 | Run 47181183788 |
|---|---|---|
| deadline misses | 2 / 2 | 1 / 0 |
| uncertain or unconfirmed input | 5 / 11 | 6 / 8 |
| clean refusals | 36 / 33 | 33 / 32 |
| untracked hands; misdirected (cross-window) presses | 0 / 0 | 0 / 0 |

* The scenarios passed with these counts, because the Milestone 4.0 checks accept flagged, unconfirmed or refused
  actions as long as no wrong action is applied.
* Deadline misses and unconfirmed input therefore **still occur** on hosted Windows, in both Milestone 2 and
  Milestone 1. The differences between the two trees are within the run-to-run variation seen here.
* Correction to the Milestone 1 validation report, section 5: it says none of these defects occurred in its CI runs.
  The same counters were not examined there; on the evidence above, deadline misses and unconfirmed input were most
  likely present then too.
* The seat-state contradictions and the cross-window press were not observed in these runs. The CI does not run the
  long 30-minute multi-table workloads in which Milestone 4.0 observed them, so this is not evidence that they are
  repaired.
* In the Milestone 2 gameplay campaign (six-max) the Workbench met 2 untracked hands: hands that were first seen
  finished and needed no decision. They are allowed by the check, are a known Milestone 4.0 behaviour, and had no
  effect on the result.

## 6. Remaining work

1. Run `RUN-0370-MILESTONE2-TESTS.cmd` (F) on the target PC and send back the diagnostic ZIP. This is the first test
   at 3840 x 2160 / 125 %.
2. The other tests that need your computer: `EightMax-0.37.0-Milestone-2-Deferred-Tests.md`.
3. Keep the known Milestone 4.0 defects under observation (5.1).
