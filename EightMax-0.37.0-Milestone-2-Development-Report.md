# EightMax Test Workbench 0.37.0 Milestone 2 - Development report

Six-max and eight-max tournament simulator modes.

## 1. Baseline

| | |
|---|---|
| Starting point | `EightMax-Test-Workbench-0.37.0-Milestone-1.zip`, SHA-256 `3db310e0979aafdd8e794589d6203515b485c30dac4b2a4cd347becba4042d8b` |
| Milestone 1 source | branch `workbench-0370-milestone-1`, commit `70d44a8` (github.com/derekwtgm/PTO) |
| Milestone 1 Windows evidence | CI run 47154649614: launcher at 100 % and 125 %, startup, full acceptance 143 / 0 / 0 / 5, equal to Milestone 4.0 |
| Development branch | `workbench-0370-milestone-2` |

**Baseline check before any change.**

* The Milestone 1 ZIP was extracted.
* Its SHA-256 matched.
* `tools/release-integrity.cjs` passed on it.

**EightMax 5.24 was used only as an architectural reference:**

* the position labels and the heads-up rule;
* the Milestone 1 compatibility report.

No 5.24 file is used, shipped or needed. The solver source is not modified. The embedded EightMax 5.1 engine
(`native/mwcli.exe`, build `7d08acc7eb4577ee`) is byte-identical. No Windows executable was rebuilt:
`tools/make-release-0370m2.py record` refuses any executable that differs from Milestone 4.0.

## 2. Design

The simulator already had the pieces needed for six-max play. They were not connected to the rest of the program:

* the engine (`engine.js`) plays 2 to 8 seats;
* the table picture (`sim-display.js`) and the recognition layouts (`vision-ocr.js`) exist for 2 to 8 seats;
* the hand-state engine accepts a seat count.

What was missing:

* a validated way to set up a six-max table;
* a simulator process that accepts a format;
* the dialog field;
* the Workbench controller's seat count;
* above all, **independent evidence** that six-max play is correct.

Milestone 2 therefore adds no second poker engine. It adds:

1. **`src/sim-tournament.js`: setup from the Milestone 1 game format.**
   * `setupFromOptions` / `simulatorSetup` turn a format, stacks (0 = empty seat), blinds and ante into a configuration
     validated by `game-format.js`. It is refused with a specific code when it cannot be played: cash format, wrong
     seat count, fewer than two players, sitting-out players, or a stack above 100,000.
   * `newTable` builds the engine table and places the first button.
   * `ScriptedPolicy` is a deterministic, seeded test policy. It produces every action: fold, check, call,
     min / two-thirds-pot / pot raises and all-ins. All-ins are more frequent for short stacks so that side pots and
     eliminations occur often. It is not a strategy.
   * `runTournament` plays complete tournaments headless.
2. **`src/sim-audit.js`: an independent rules audit attached to the engine table.** It wraps `startHand` / `execute`
   without changing their behaviour. Every hand is replayed in:
   * the independent rules engine `hand-ledger.js`, written separately from `engine.js` in earlier milestones;
   * the Milestone 1 position service `position-map.js`.

   It checks:
   * **Every hand:**
     * seat count;
     * chip conservation;
     * stack carry-over from the previous hand;
     * eliminated players never dealt in again;
     * empty seats never dealt in;
     * the moving button (next funded seat, over empty and eliminated seats);
     * small blind, big blind and their labels (the big blind is never omitted);
     * forced bets, including antes;
     * the first player to act preflop.
   * **Every action:**
     * street;
     * player to act;
     * pot;
     * amount to call;
     * check / raise availability;
     * the raise range;
     * the first player to act on every new street.
   * **Every settlement:**
     * fold-outs and showdowns, including split pots and odd chips;
     * side pots, with awards equal to the rules engine's;
     * the settlement check;
     * eliminations.
   * **Tournament end:**
     * exactly one player with chips;
     * every other player eliminated exactly once.

   Problems are reported with a code. The simulator writes them to its oracle (`audit-problem`) and its summary.
3. **The simulator process and its window.**
   * **`tools/test-table-035.cjs`:**
     * `--format` (validated before any window opens);
     * `--stacks` with the format's seat count;
     * `--autoplay` (the dealer plays every seat after `--bot-think-ms`);
     * `--check-setup` (prints the validated setup or the reason and exits).
   * **`src/fixture-dealer.js`:**
     * takes the setup;
     * attaches the audit;
     * draws the position labels;
     * reports format, seats and audit in its summary.
   * **`src/sim-display.js`:**
     * places a position label at every seat, in the first of five candidate places that overlaps nothing the Workbench
       reads;
     * adds the letters a label needs to the 5x7 pixel font.
   * **The Windows window (`EightMaxTestTable.exe`) is unchanged:** it only shows the pictures the dealer sends.
4. **The setup dialog (`windows\Configure-Simulator.ps1`):**
   * a table-format list and an autoplay box;
   * before closing, it runs `--check-setup` and shows the reason if the setup is refused.
5. **The Workbench.**
   * `SimulatorTable` takes `seats` (default 8) and optional `stakes`; the reader, the recognition check and the hand-state
     engine use them.
   * Simulator controls, step 1, has a "Table format" choice.
   * `gameplay-acceptance-0362m3.cjs --format` runs the stability, sustained and campaign suites on six-max or eight-max
     tables and adds the audit check.
   * The eight-seat acceptance scenarios (T1-T6) are eight-seat situations and refuse `--format`.

**Compatibility.**

* Without `--format`, the simulator table is the unchanged Milestone 4.0 table. This covers every existing launcher and
  test.
* The default seat count of the controller is still 8, with the same layout id.
* No safety mechanism was changed:
  * registration and identity checks;
  * the emergency stop;
  * the click guard;
  * the recognition gate;
  * input confined to the registered bundled simulator.

## 3. Files

**New**

* `src/sim-tournament.js`
* `src/sim-audit.js`
* `tools/m2-0370-tests.cjs`
* `tools/make-release-0370m2.py`
* `RUN-0370-MILESTONE2-TESTS.cmd`
* `READ-ME-MILESTONE-0.37.0-M2-TESTS.txt`
* `release-0370-m2.json`
* `tests/sim-tournament-0370m2.test.cjs`
* `tests/sim-window-0370m2.test.cjs`
* `tests/workbench-6max-0370m2.test.cjs`
* `tests/release-0370m2.test.cjs`
* `tests/windows/M2-Setup-Dialog.ps1` (Windows CI only)
* `docs/USER-GUIDE-0.37.0-Milestone-2.md`
* `docs/EightMax-0.37.0-Milestone-2-Deferred-Tests.md`
* this report and the validation report

**Changed**

* `src/fixture-dealer.js`
* `src/sim-display.js`
* `src/simulator-controls.js`
* `src/simulator-controls-ui.js`
* `src/game-format.js` (feature status: six-max tournament simulator implemented)
* `src/game-format-ui.js` (format list wording)
* `tools/test-table-035.cjs`
* `tools/gameplay-acceptance-0362m3.cjs`
* `tools/lifecycle-acceptance-0362m2.cjs`
* `tests/lifecycle-host-fixture.cjs`
* `windows/Configure-Simulator.ps1`
* `dashboard.html` (format choice; the Milestone 1 model modules now load before the dealer; panel text)
* `tools/build.py`
* `START.html` (rebuilt)
* `READ-ME-FIRST.txt`
* `docs/CHANGELOG.md`

**Changed test expectations.** Each change is justified in the validation report, section 3:

* `tests/fixture-dealer-0362m40.test.cjs`
* `tests/game-format-0370m1.test.cjs`
* `tests/release-0370m1.test.cjs`

**Unchanged**

* every executable;
* `engine.js`;
* `hand-ledger.js`;
* `hand-state.js`;
* `position-map.js`;
* the input driver, scheduler, capture and lifecycle code;
* EightMax 5.1.

## 4. Defects found and repaired during development

| Defect | Found by | Fix |
|---|---|---|
| Every big blind other than 100 chips was refused. `game-format.js` requires the chip denomination to equal the big blind, and the setup did not set it. Every dialog setup with a big blind other than 1 BB = 100 chips would have been refused. | new setup test | `setupFromOptions` sets the denomination to the big blind |
| The audit reported false stack-carry, not-dealt-in and dealer problems when the forced bets put every player all-in. The engine then finishes the hand inside `startHand`, so the stacks read afterwards were already the final ones. | headless tournaments (13,011 hands) | `attach` captures the stacks and the button before `startHand` |
| A Milestone 4.0 dealer test compared the window picture with a reference rendered without position labels | Milestone 4.0 regression | the reference is rendered with the same labels (validation report, section 3) |
| The first mutation test for "button skips a seat" injected nothing when the skipped seat was already empty (the engine moves to the next funded seat), and another fired after the tournament had ended | review of the mutation tests | every injected defect records that it fired (a test whose defect never fires fails), and the button moves two players on |

### 4.1 Defects found by Windows CI (repository copy)

| Defect | Found by | Fix |
|---|---|---|
| The workflow did not start: duplicated `M2_ZIP` key | run 47171331569 | workflow |
| The Windows gameplay jobs passed every check but could not write their result file: in PowerShell `@('--out', '"' + path + '"')` binds the comma first, so the path arrived split | run 47171746515 | workflow |
| The setup-dialog CI helper looked controls up by name and found the label instead of the format list; then, by control type, found nothing, because the managed UI Automation client exposes every WinForms control of the dialog as a plain pane | runs 47171746515 and 47180260899 | `tests\windows\M2-Setup-Dialog.ps1` records the UI Automation tree and, when no list is exposed, fills the focused dialog with the keyboard in tab order. The simulator command line proves what was launched. Second and third packages. |

No product defect was found on Windows. The final package passed every job of run 47181183788 (validation report).

The helper's header comment and the deferred-tests list inside the ZIP still say the dialog is driven "through UI
Automation". UI Automation finds and focuses the dialog, and the keyboard fills it. The repository copies give the
exact method.

## 5. Limitations

* **Cash games are not played.** They are configuration only, as in Milestone 1.
* **Sitting-out players** are refused by the simulator setup.
* **One blind level per tournament.** No rising blinds.
* **Ante types.** The game-format model has two: none and `per-player` (every dealt-in player), and the simulator
  plays both. A big-blind ante does not exist in the model yet.
* **The scripted policy is a test policy.** The Milestone 4.0 bot is unchanged and still used for `--hero-seats`.
* **The Workbench needs the format** chosen in Simulator controls. It does not detect it from the picture, and a
  mismatch is refused as an unrecognised layout.
* **Accessibility of the setup dialog.** UI Automation clients such as screen readers see its fields only as unnamed
  panes (Windows CI finding, 4.1).
* **The legacy eight-seat code** listed in the Milestone 1 report, section 2.1, is unchanged where Milestone 2 did not
  need it. One example is the structured test feed in `capture-manager.js`, which still requires eight seats and is not
  used by the simulator.

## 6. Deferred items

See `docs/EightMax-0.37.0-Milestone-2-Deferred-Tests.md` for the tests that need your computer.

Next milestones:

* cash-game play;
* rising blind levels;
* the big-blind ante;
* ICM;
* the 5.24 adapter, behind its own authorisation.

## 7. Known defects carried from Milestone 4.0

These defects are carried from Milestone 4.0:

* seat-state contradictions;
* refusals of untracked hands;
* unconfirmed input;
* a cross-window mouse press;
* deadline misses.

Milestone 2 does not change the input driver, scheduler, capture or lifecycle code where they occur. None of them is
claimed repaired. The Windows full-acceptance comparison with Milestone 1 on the same runner type shows whether
Milestone 2 changed their frequency. In runs 47171746515 and 47181183788, deadline misses and unconfirmed input occurred
in both trees at similar counts (validation report, section 5.1). They are not repaired.
