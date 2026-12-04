# EightMax Test Workbench 0.37.0 - Milestone 5 (advanced tournament functionality)

Development branch `workbench-0370-milestone-5`, created from `workbench-0370-milestone-4` (commit `f468198`, unchanged). Not merged into `main`.

- The solver repository was read only and not modified.
- No solver is connected. Native decision execution stays disabled.
- ICM is an offline calculator. It is never used by gameplay, capture, input or decisions.
- The rules engine `src/engine.js`, the embedded EightMax 5.1 and the Windows executables are byte-identical to Milestone 4.

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-5.zip` | the complete release (1,675 entries); SHA-256 `db524a4be0f8734bfb2ef7ebcd24e68350348f0c75d17629e990b9beb78de829` in `EightMax-Test-Workbench-0.37.0-Milestone-5.zip.sha256` |
| `RUN-0370-MILESTONE5-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M5-TESTS.txt` | the Milestone 5 test launcher and how to run it on your PC (both also inside the ZIP). Choices: A startup, B tournament rules, C ICM, D 1,000 tournaments per format, E regression, F simulator windows, G all. Diagnostics go under `%LOCALAPPDATA%`, never into the application folder. |
| `EightMax-0.37.0-Milestone-5-Development-Report.md` | features, files, defects found and repaired (including those found by Windows CI), the review of the carried defects, solver separation, limitations |
| `EightMax-0.37.0-Milestone-5-Validation.md` | Linux tests, the 1,000-tournament campaigns, Windows CI evidence of this ZIP, the counters of the carried defects, display and scaling achieved |
| `TOURNAMENT-RULES-0.37.0-M5.md` | the tournament rules: levels, breaks, antes (with the big-blind-ante payment order), eliminations, payouts, save and load |
| `EightMax-0.37.0-Milestone-5-ICM-Validation.md` | the ICM calculator against an exact rational reference: 12 cases |
| `EightMax-0.37.0-Milestone-5-Deferred-Tests.md` | the tests that need your computer, with what was tested instead (none is reported as passed) |
| `USER-GUIDE-0.37.0-Milestone-5.md`, `TEST-EXPECTATION-CHANGES-0.37.0-M5.md` | the user guide; the justified changes to earlier tests (also inside the ZIP under `docs/`) |
| `WINDOWS-VALIDATION-0.37.0-M5.json`, `BUILD-IDENTITY-0.37.0-Milestone-5.json`, `ZIP-VERIFICATION-0.37.0-Milestone-5.json`, `DELIVERABLES-0.37.0-Milestone-5.sha256` | CI evidence record, build identity, strict verification from a fresh extraction, SHA-256 of every deliverable |
| `m370m5-overlay/EightMax-Test-Workbench/` | every file Milestone 5 adds or changes relative to the Milestone 4 ZIP, byte-identical to the ZIP; `CHANGED.txt` lists them; `DELETED.txt`: none removed |
| `m370m5-evidence/` | the headless campaign (1,000 tournaments per format), fake-window gameplay runs, the Windows CI results of run 47359422143 and the failures of the two earlier runs |
| `.github/workflows/windows-0370-m5.yml`, `ci-request-0370m5.json` | Windows CI of the committed ZIP; results on the branches `m5-0370-results/<run id>-*` |

**Windows CI of this exact ZIP:** run [47359422143](https://github.com/derekwtgm/PTO/actions/runs/47359422143). Every job of the Milestone 5 ZIP passed:

- the launcher G at 1920 x 1080 / 100 % and 125 %. 3840 x 2160 could not be set; that job ran at 1024 x 768 / 125 %, so 4K is untested;
- tournament sessions in real windows (pause, resume, save, resume in a new process, refused damaged saves);
- the setup dialog's tournament group;
- progressive-blind gameplay with real windows, capture and input, in six-max and eight-max;
- the regressions;
- full acceptance: 143 / 0 / 0 / 5.

The Milestone 4 baseline's full acceptance lost its runner on the first attempt; the re-run of that job passed 143 / 0 / 0 / 5 (validation report, section 5). One Linux timing test (`http-029`) failed once and passed alone 3 of 3. Nothing was run on your PC.

---

# EightMax Test Workbench 0.37.0 - Milestone 4 (version-independent solver compatibility and offline strategy validation)

Development branch `workbench-0370-milestone-4`, created from `workbench-0370-milestone-3` (commit `870c8af`, unchanged). Not merged into `main`. The solver
repository was read only and not modified. No engine or imported strategy is connected to gameplay, an external poker application or mouse input; native decision
execution stays disabled; EightMax 5.24 and 5.25 programs are not shipped; the embedded EightMax 5.1 is byte-identical.

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-4.zip` | the complete release (1,649 entries), SHA-256 `5f962acb1f82810a4a4163491e9435a616f3c374b87b6c0453b285489624ab5d` in `EightMax-Test-Workbench-0.37.0-Milestone-4.zip.sha256` |
| `RUN-0370-MILESTONE4-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M4-TESTS.txt` | the Milestone 4 test launcher (A startup, B engine compatibility, C strategy import and validation, D solver interface, E regression, F engine folder, G all) and how to run it on your PC (both also inside the ZIP) |
| `EightMax-0.37.0-Milestone-4-Development-Report.md` | what was built, files, defects found and repaired, justified test expectation changes, limitations and unresolved items |
| `EightMax-0.37.0-Milestone-4-Engine-Compatibility-Report.md` | EightMax 5.25 (newest), 5.24 and the embedded 5.1: identification, capabilities beside what the Workbench represents, protocols and strategy formats, validation of all 113 strategy databases of the real 5.25 release, backward compatibility, known issues |
| `EightMax-0.37.0-Milestone-4-Validation.md` | Linux tests, Windows CI evidence of this ZIP, Milestone 4 vs Milestone 3 comparison |
| `EightMax-0.37.0-Milestone-4-Deferred-Tests.md` | the tests that need your computer, with what was tested instead (none is reported as passed) |
| `ENGINE-ADAPTER-INTERFACE-0.37.0-M4.md`, `STRATEGY-IMPORT-FORMATS-0.37.0-M4.md`, `SOLVER-INTERFACE-0.37.0-M4.md`, `USER-GUIDE-0.37.0-Milestone-4.md` | adapter interface, strategy import formats, the future solver interface 1.0, user guide (also inside the ZIP under `docs/`) |
| `WINDOWS-VALIDATION-0.37.0-M4.json`, `BUILD-IDENTITY-0.37.0-Milestone-4.json`, `ZIP-VERIFICATION-0.37.0-Milestone-4.json`, `DELIVERABLES-0.37.0-Milestone-4.sha256` | CI evidence record, build identity, strict verification from a fresh extraction, SHA-256 of every deliverable |
| `m370m4-overlay/EightMax-Test-Workbench/` | every file Milestone 4 adds (111) or changes (12) relative to the Milestone 3 ZIP, byte-identical to the ZIP; `CHANGED.txt` lists them; `DELETED.txt`: none removed |
| `m370m4-evidence/` | structural validation reports of the 113 real 5.25 databases, deep inspection of the real 5.25 folder, Linux full suite and runner results, Windows CI results |
| `.github/workflows/windows-0370-m4.yml`, `ci-request-0370m4.json` | Windows CI of the committed ZIP; results on the branches `m4-0370-results/<run id>-*` |

Structural validation is not a measure of accuracy, and no imported strategy is claimed to be GTO. Windows CI of this exact ZIP, run [47262300569](https://github.com/derekwtgm/PTO/actions/runs/47262300569), succeeded on every job: the launcher G passed at 1920 x 1080 / 100 % and 125 % (3840 x 2160 could not be set; that job ran at 1024 x 768 / 125 %, so 4K is untested); the Engine management section passed in Chromium on Windows and Ubuntu; full acceptance 143 / 0 / 0 / 5 for both the Milestone 4 and Milestone 3 ZIPs; six-max cash and eight-max tournament gameplay with real windows, capture and input passed. One Linux timing test (`http-029`) failed once and passed alone 3 of 3. Nothing was run on your PC.

---

# EightMax Test Workbench 0.37.0 - Milestone 3 (six-max and eight-max cash games)

Development branch `workbench-0370-milestone-3`, created from `workbench-0370-milestone-2` (commit `0da74f5`, unchanged). Not merged into `main`.

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-3.zip` | the complete release (1,538 entries: application, bundled runtime, source, launchers, documents, user guide `docs/USER-GUIDE-0.37.0-Milestone-3.md`); SHA-256 in `EightMax-Test-Workbench-0.37.0-Milestone-3.zip.sha256` |
| `RUN-0370-MILESTONE3-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M3-TESTS.txt` | the Milestone 3 test launcher (A startup, B cash simulator, C Workbench, D regression, E real windows, F all; diagnostics under `%LOCALAPPDATA%`, never in the application folder) and how to run it on your PC (both also inside the ZIP) |
| `EightMax-0.37.0-Milestone-3-Development-Report.md` | baseline, design, cash rules and rake allocation, files, defects found and repaired (including those found by Windows CI), limitations, known defects |
| `EightMax-0.37.0-Milestone-3-Validation.md` | headless cash audit, Linux tests, Windows CI evidence of the released ZIP, Milestone 3 vs Milestone 2 comparison, known Milestone 4.0 defect counters |
| `EightMax-0.37.0-Milestone-3-Deferred-Tests.md` | the 8 tests that need your computer, with what was tested instead |
| `WINDOWS-VALIDATION-0.37.0-M3.json`, `BUILD-IDENTITY-0.37.0-Milestone-3.json`, `ZIP-VERIFICATION-0.37.0-Milestone-3.json`, `DELIVERABLES-0.37.0-Milestone-3.sha256` | CI evidence record, build identity, strict verification from a fresh extraction, SHA-256 of every deliverable |
| `m370m3-overlay/EightMax-Test-Workbench/` | every file Milestone 3 adds or changes relative to the Milestone 2 ZIP, byte-identical to the same files in the ZIP; `m370m3-overlay/DELETED.txt`: none removed |
| `m370m3-evidence/` | headless cash coverage, Linux logs, and curated Windows CI results of runs 47204899646, 47212488885, 47226292434 and 47238995867 |
| `.github/workflows/windows-0370-m3.yml`, `ci-request-0370m3.json` | Windows CI of the committed ZIP; results on the branches `m3-0370-results/<run id>-*` |

Windows validation of this exact ZIP (SHA-256 `2624134513b9f77c11b65841d50b3cabaf800efc617bd76e3e140a1c6ebeae2a`) on GitHub-hosted runners, run
[47226292434](https://github.com/derekwtgm/PTO/actions/runs/47226292434): the Workbench played six-max and eight-max **cash** tables with real windows, capture and
mouse input, **120 hands each** (2 tables), no incorrect action, no invalid wager, no pause, session accounting reconciled, independent audit 0 problems; the real
setup dialog started all four formats; `RUN-0370-MILESTONE3-TESTS.cmd F` PASS at 1920 x 1080 / 100 % and 125 %; tournament campaigns as in Milestone 2; startup
and Linux PASS. The **full acceptance of the Milestone 3 ZIP failed one check** in that run (T4: one `controls-disagree` refused reading, a carried Milestone 4.0
defect; every action correct) and the Milestone 2 comparison job lost its runner; in the repeat run
[47238995867](https://github.com/derekwtgm/PTO/actions/runs/47238995867) both ZIPs passed **143 / 0 / 0 / 5**. Headless: 10,000 audited cash hands per format plus a
20,000-hand session, 0 problems. **3840 x 2160 could not be set on the hosted runners** (the job ran at 1024 x 768 / 125 %), so 4K is untested. The known
Milestone 4.0 defects are not repaired. All amounts are simulated chips; no payouts or ICM. The solver is not connected and EightMax 5.24 is not shipped or used.
On the target PC, `RUN-0370-MILESTONE3-TESTS.cmd F` **passed** (2026-12-03, 125 % scaling, resolution not recorded; validation report section 6); the other
deferred tests, including the Workbench playing cash tables with real mouse input there, are still open.

---

# EightMax Test Workbench 0.37.0 - Milestone 2 (six-max and eight-max tournament simulator modes)

Development branch `workbench-0370-milestone-2`, created from `workbench-0370-milestone-1` (commit `70d44a8`, unchanged). Not merged into `main`.

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-2.zip` | the complete release (1,523 entries: application, bundled runtime, source, launchers, documents); SHA-256 in `EightMax-Test-Workbench-0.37.0-Milestone-2.zip.sha256` |
| `RUN-0370-MILESTONE2-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M2-TESTS.txt` | the Milestone 2 test launcher (A startup, B gameplay, C Workbench, D regression, E real windows, F all) and how to run it on your PC (both also inside the ZIP) |
| `EightMax-0.37.0-Milestone-2-Development-Report.md` | baseline, design, files, defects found and repaired (including those found by Windows CI), limitations, deferred items, known defects |
| `EightMax-0.37.0-Milestone-2-Validation.md` | Linux tests, Windows CI evidence of the released ZIP, Milestone 2 vs Milestone 1 comparison, known Milestone 4.0 defect counters, remaining work |
| `EightMax-0.37.0-Milestone-2-Deferred-Tests.md` | the 8 tests that need your computer, with what was tested instead |
| `WINDOWS-VALIDATION-0.37.0-M2.json`, `BUILD-IDENTITY-0.37.0-Milestone-2.json`, `ZIP-VERIFICATION-0.37.0-Milestone-2.json`, `DELIVERABLES-0.37.0-Milestone-2.sha256` | CI evidence record, build identity (executables identical to Milestone 4.0), strict verification from a fresh extraction, SHA-256 of every deliverable |
| `m370m2-overlay/EightMax-Test-Workbench/` | every file Milestone 2 adds or changes relative to the Milestone 1 ZIP, byte-identical to the same files in the ZIP; `m370m2-overlay/DELETED.txt`: none removed |
| `m370m2-evidence/` | Linux suite TAP files, the Linux runner (mode all) log and diagnostic ZIP, the Windows setup-dialog results and screenshots |
| `.github/workflows/windows-0370-m2.yml`, `ci-request-0370m2.json` | Windows CI of the committed ZIP; results on the branches `m2-0370-results/<run id>-*` |

Windows validation of this exact ZIP (SHA-256 `ef5db07c55d15ab8c823ff2002388ebe510a5a0c85680f61b6014c9d9030fa08`) on GitHub-hosted runners, run
[47181183788](https://github.com/derekwtgm/PTO/actions/runs/47181183788), every job passed: the real setup dialog started six-max and eight-max
simulators (6 and 8 seats in every hand, audit clean); the Workbench played six-max (63 hands) and eight-max (66 hands) tournaments with real windows,
capture and input, no incorrect action, audit 0 problems, plus 2-table stability runs with closure, reopen and emergency stop; `RUN-0370-MILESTONE2-TESTS.cmd F`
PASS at 1920 x 1080 / 100 % and 125 % (only the bundled EightMax 5.1 engine ran; nothing written in the application folder); startup PASS; full acceptance
**143 / 0 / 0 / 5**, identical to the Milestone 1 ZIP on the same run. **3840 x 2160 could not be set on the hosted runners** (the job ran at 1024 x 768 / 125 %), so
4K is untested. The known Milestone 4.0 defects are not repaired: deadline misses and unconfirmed input still occur in both Milestone 2 and Milestone 1.
Cash games and native solver integration are not part of this milestone; EightMax 5.24 is not shipped or connected. The target PC has not run this release yet.

---

# EightMax Test Workbench 0.37.0 - Milestone 1 (dynamic game-format architecture: configurable player counts, tournament and cash profiles, position mapping, versioned game state, version-independent solver adapter boundary)

Development branch `workbench-0370-milestone-1`, created from `milestone-4.0-0362` (commit `ff04ca5`, preserved unchanged). Not merged into `main`.

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-1.zip` | the complete release (1,507 entries: application, bundled runtime, source, launchers, documents); SHA-256 in `EightMax-Test-Workbench-0.37.0-Milestone-1.zip.sha256` |
| `EightMax-0.37.0-Milestone-1-Development-Report.md` | baseline, eight-seat architecture audit, changes, modified files, architecture, position mapping, schemas, limitations, deferred items, known defects |
| `EightMax-5.24-Workbench-Compatibility-Report.md` | EightMax 5.24 (build `78d3759b04b55a3b`): version, source, formats, player counts, positions, configuration, protocol, checkpoints, requirements, unsupported features, confirmation of disconnection |
| `EightMax-0.37.0-Milestone-1-Validation.md` | tests executed / passed / failed / skipped, baseline comparison, Windows CI evidence, new regressions, remaining work |
| `READ-ME-MILESTONE-0.37.0-M1-TESTS.txt` | how to run `RUN-0370-MILESTONE1-TESTS.cmd` on your own PC (also inside the ZIP) |
| `BUILD-IDENTITY-0.37.0-Milestone-1.json`, `ZIP-VERIFICATION-0.37.0-Milestone-1.json`, `DELIVERABLES-0.37.0-Milestone-1.sha256` | build identity (executables identical to Milestone 4.0), strict verification of the ZIP from a fresh extraction, SHA-256 of every deliverable |
| `m370-overlay/EightMax-Test-Workbench/` | every file Milestone 1 adds or changes relative to the Milestone 4.0 ZIP, byte-identical to the same files in the ZIP; `m370-overlay/DELETED.txt`: none removed |
| `m370-evidence/` | the Linux suite TAP of the Milestone 4.0 baseline and of the first 0.37.0 run, and the diagnostic ZIP of the Milestone 1 runner (mode all) |
| `.github/workflows/windows-0370-m1.yml`, `ci-request-0370m1.json` | Windows CI of the committed ZIP; results on the branches `m1-0370-results/<run id>-*` |

Windows validation of this exact ZIP (SHA-256 `3db310e0979aafdd8e794589d6203515b485c30dac4b2a4cd347becba4042d8b`) on GitHub-hosted runners, run
[47154649614](https://github.com/derekwtgm/PTO/actions/runs/47154649614): `RUN-0370-MILESTONE1-TESTS.cmd F` PASS at 100 % and 125 % (startup 6/6,
architecture 40/40, compatibility 192/192; no engine process other than the bundled 5.1 `native\mwcli.exe`; nothing written in the application folder);
startup PASS; full acceptance **143 / 0 / 0 / 5**, identical to the Milestone 4.0 ZIP on the same run. Linux: intermittent host/driver test failures occur in
both the 0.37.0 and the 4.0 tree and pass when run alone (run [47158393195](https://github.com/derekwtgm/PTO/actions/runs/47158393195)); see the validation report.
EightMax 5.24 is described, not shipped and not connected; native decision execution is disabled; the embedded EightMax 5.1 engine and all seven
executables are byte-identical to Milestone 4.0. Only the eight-max tournament is played by the simulator. The target PC has not run this release yet.

---

# EightMax Test Workbench 0.36.2 - Milestone 4.0 (multi-table input performance, mouse speed control, recognition at display scaling, input-confirmation reliability, extended tests, ten-table feasibility)

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.36.2-Milestone-4.0.zip` | the complete release (1,487 entries); SHA-256 in `EightMax-Test-Workbench-0.36.2-Milestone-4.0.zip.sha256` |
| `REPORT-0.36.2-Milestone-4.0.md` | the development report: what changed, before/after on the same machines, lease composition, policies, mouse input, recognition, input-confirmation reliability, 30-minute runs, ten tables, safety, the twenty questions, validation status, known issues, Milestone 4.1 priorities |
| `TEN-TABLE-FEASIBILITY-4.0.md` | the ten-table question: method, measurements, criteria, model, limits |
| `SCHEDULER-PERFORMANCE-4.0.json`, `MOUSE-INPUT-PERFORMANCE-4.0.json`, `RECOGNITION-VALIDATION-4.0.json`, `MULTITABLE-STRESS-4.0.json`, `WINDOWS-VALIDATION-4.0.json`, `REGRESSION-4.0.json` | the evidence records (every number names its CI run, job and result file) |
| `READ-ME-MILESTONE4-TESTS.txt` | how to run `RUN-M4-PERFORMANCE-TEST.cmd` (modes A-E) on your own Windows PC (also inside the ZIP) |
| `m40-overlay/EightMax-Test-Workbench/` | every file Milestone 4.0 adds or changes relative to `EightMax-Test-Workbench-0.36.2-Milestone-3.2.zip` (the three executables rebuilt on Windows are in the ZIP); `m40-overlay/DELETED.txt` lists removed files (none) |
| `.github/workflows/windows-0362-m40.yml`, `ci-request-m40.json` | Windows CI of the committed ZIP; results on the branches `m40-results/<run id>-*` |
| `m40-evidence/` | the job log of the final run's Linux job, attempt 2 (its results-branch push was rejected because attempt 1 had created the branch; `REGRESSION-4.0.json` cites it) |

Windows validation of this exact ZIP (SHA-256 `ab85ee9215daedd5ad72d9bb4e10f1924b82dd719d8e6caf76f8dcf5d6b22f0e`): GitHub Actions run
[45441870852](https://github.com/derekwtgm/PTO/actions/runs/45441870852) (and [45451149720](https://github.com/derekwtgm/PTO/actions/runs/45451149720) for the repeated 5-table run) -
same-machine comparison of the Milestone 3.2 workload at 8 tables on three machines: scheduling delay **-20.4 / -22.0 / -21.4 %**, action latency -16.5 %,
0 incorrect actions; 30 minutes at 8 tables: 66.7 → 78.7 actions/min, missed deadlines 96 → 41; **ten tables validated** with one hero seat per
table and a 12 s or 15 s table clock (30 minutes each, every criterion met), not with an 8 s clock; recognition 0 wrong values in 1,620 dataset frames and
3,016 / 3,016 on real windows at 100-175 % (3840 x 2160 not available on CI); mouse motion at 400-2,800 px/s exact; full acceptance PASS (143 / 0 / 0 / 5);
T5 / T5P PASS on 5 machines (2 at 125 %); Linux suite PASS.
Open: about 1 in 1,400 optimized-pipeline actions (0-0.4 % per 30-minute run) is "delivered, not applied" (detected, never repeated, cause not established; never with the
Milestone 3.2 sequence on CI). Your own PC has not run Milestone 4.0 yet (`RUN-M4-PERFORMANCE-TEST.cmd`, modes A and B first). The EightMax 5.1
native solver (`native/mwcli.exe`, build `7d08acc7eb4577ee`) is byte-identical.

---

# EightMax Test Workbench 0.36.2 - Milestone 3.2 (input confirmation reliability, paused-window monitoring, target-loss recovery, multi-table isolation)

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.36.2-Milestone-3.2.zip` | the complete release (1,464 entries); SHA-256 in `EightMax-Test-Workbench-0.36.2-Milestone-3.2.zip.sha256` |
| `REPORT-0.36.2-Milestone-3.2.md` | the development report: root cause, changes, test results, Windows CI results, acceptance criteria, limitations, the next test |
| `T5-ROOT-CAUSE-ANALYSIS-3.2.md` | the T5 failure of 2026-11-24: evidence, timeline, root cause, the unconfirmed Call |
| `T5-WINDOWS-VALIDATION-3.2.json`, `INPUT-CONFIRMATION-VALIDATION-3.2.json`, `LIFECYCLE-REGRESSION-3.2.json`, `MULTITABLE-REGRESSION-3.2.json` | the validation records |
| `READ-ME-MILESTONE3.2-TESTS.txt` | how to run the standalone T5 test on your own Windows PC (also inside the ZIP) |
| `m32-overlay/EightMax-Test-Workbench/` | every file Milestone 3.2 adds or changes relative to `EightMax-Test-Workbench-0.36.2-Milestone-3.1.zip`, byte-identical to the same files in the ZIP; `m32-overlay/DELETED.txt` lists removed files (none) |
| `.github/workflows/windows-0362-m32.yml` | Windows CI of the committed ZIP: package verification, Linux suite, the standalone T5 test on separate machines (100 % and 125 % display scaling), full acceptance, Milestone 3.1 scenario suite; results on the branches `m32-results/<run id>-*` |
| `EightMax-Test-Workbench-0.36.2-Milestone-3.1.zip` and the earlier files | the baseline (unchanged) |

Windows validation of this exact ZIP (SHA-256 `740e9c1fe853d8db0a57722cabbba78a66ad20525b63a7569fe51658cabeb54d`): GitHub Actions run
[45311974352](https://github.com/derekwtgm/PTO/actions/runs/45311974352) - the standalone T5 test (`RUN-M3.2-T5-TEST.cmd`) on 10 separate Windows
machines, 5 of them at a measured 125 % display scaling: 10/10 PASS (T5 10/10, T5P 10/10); full acceptance PASS, exit 0 (143 PASS, 0 FAIL,
0 WARNING, 5 SKIPPED by design; complete regression suite 1029 tests: 982 passed, 0 failed, 47 skipped; lifecycle A-K 11/11; gameplay T1-T6 and
T5P 7/7; multi-table 1/2/5/8 PASS); Milestone 3.1 scenario suite 26/26; Linux suite 1029 tests: 950 passed, 0 failed, 79 skipped.
All 17 acceptance criteria are met on Windows CI and Linux; the three development runs are listed in the report.
Not established: why the one Call on the operator PC was not applied (the oracle and diagnostic files of that run were not available; not marked
as fixed). The operator's own PC has not run Milestone 3.2 yet (pending). The EightMax 5.1 native solver (`native/mwcli.exe`, build
`7d08acc7eb4577ee`) is byte-identical; no executable was rebuilt.

---

# EightMax Test Workbench 0.36.2 - Milestone 3.1 (Windows test-runner repair, startup diagnostics, crash recovery, reliable reports)

| File | Contents |
|---|---|
| `EightMax-Test-Workbench-0.36.2-Milestone-3.1.zip` | the complete release (1,444 entries); SHA-256 in `EightMax-Test-Workbench-0.36.2-Milestone-3.1.zip.sha256` |
| `REPORT-0.36.2-Milestone-3.1.md` | the development report: root causes, changes, test results, Windows CI results, what is not yet verified, the next test |
| `WINDOWS-TEST-RUNNER-VALIDATION-3.1.json`, `STARTUP-DIAGNOSTICS-VALIDATION-3.1.json`, `REGRESSION-3.1.json` | the validation records of this exact ZIP |
| `READ-ME-MILESTONE-3.1.txt` | how to run the Milestone 3.1 tests on your own Windows PC (also inside the ZIP) |
| `m31-overlay/EightMax-Test-Workbench/` | the Milestone 3.1 changes, browsable: every file Milestone 3.1 adds or changes relative to `EightMax-Test-Workbench-0.36.2-Milestone-3.zip`, byte-identical to the same files in the ZIP; `m31-overlay/DELETED.txt` lists removed files (none) |
| `.github/workflows/windows-0362-m31.yml` | Windows CI of the committed ZIP: package verification, the Windows scenario suite and the full acceptance (`RUN-0362-MILESTONE3.1-TESTS.cmd C`); results on the branches `m31-results/<run id>-scenarios` and `m31-results/<run id>-full` |
| `EightMax-Test-Workbench-0.36.2-Milestone-3.zip` and the Milestone 3 files | the baseline (unchanged; the Windows scenarios use it to reproduce the Milestone 3 failures) |

Windows validation of this exact ZIP: GitHub Actions run [45284015577](https://github.com/derekwtgm/PTO/actions/runs/45284015577) - scenario suite 26 of 26 passed, full acceptance PASS, exit 0 (`RUN-0362-MILESTONE3.1-TESTS.cmd C`; complete regression suite 1001 tests: 954 passed, 0 failed, 47 skipped).
Repetition of the scenario suite on the same ZIP: run [45284068127](https://github.com/derekwtgm/PTO/actions/runs/45284068127), 26 of 26 passed. All 15 acceptance criteria are met on Windows CI and Linux.
The operator's own PC has not run Milestone 3.1 yet (pending). The EightMax 5.1 native solver (`native/mwcli.exe`, build `7d08acc7eb4577ee`)
is byte-identical to Milestone 3; no executable was rebuilt.
