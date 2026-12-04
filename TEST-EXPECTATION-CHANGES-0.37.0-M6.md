# EightMax Test Workbench 0.37.0 Milestone 6: changed test expectations

Milestone 6 changes the expectations of fourteen existing test files and the release-chain test helper, changes two test fixtures, and repairs three checks of the real-window gameplay harness (section 6). No test was disabled, skipped or removed, and no acceptance limit was lowered. Every change falls into one of four groups:

1. the application version is now 0.37.0 and three executables were rebuilt on Windows (sections 1 and 2);
2. READ-ME-FIRST.txt and the changelog now open with Milestone 6 (section 3);
3. a protection was moved or strengthened, and the test now checks the new, stronger form (section 4);
4. a test harness defect produced intermittent failures that were not product defects (section 5).

## 1. The application version is 0.37.0

Up to Milestone 5 the compiled version string stayed `0.36.2-dev`, so the Windows executables could stay byte-identical. Milestone 6 is asked to update the compiled application version. These tests pinned the literal current version:

| file | before | now |
|---|---|---|
| `tests/release-031.test.cjs` | `0.36.2-dev` in `src/engine.js`, `windows/Common.ps1`, `desktop/DesktopHost.cs` | `0.37.0` in the same three places |
| `tests/release-032.test.cjs` | `VERSION === '0.36.2-dev'` | `VERSION === '0.37.0'` |
| `tests/release-033.test.cjs` | version `0.36.2-dev`; a rebuilt host / driver / test table embeds `0.36.2` | version `0.37.0`; they embed `0.37.0` |
| `tests/release-0370m1.test.cjs` | `VERSION === '0.36.2-dev'` ("the version compiled into the unchanged executables") | Milestone 1's own record still states `0.36.2-dev`; `VERSION` equals the version of the Milestone 6 record, whose executables were rebuilt |
| `tests/windows-025.test.cjs` | `$WorkbenchVersion = '0.36.2-dev'`, `Version="0.36.2-dev"` in `DesktopHost.cs`; the shipped host embeds `0.36.2` | `0.37.0` in both; the host rebuilt on Windows CI embeds `0.37.0` (the capture tool still `0.35.0`) |
| `tests/pwsh/Common.Tests.ps1` | `$WorkbenchVersion -eq '0.36.2-dev'` | `$WorkbenchVersion -eq '0.37.0'` |
| `tests/input-driver-0362m40.test.cjs` | driver build `0.36.2-m40` | driver build `0.37.0-m6` |

`tests/release-consistency.test.cjs` ("one application version everywhere") is **unchanged**: it reads the version from `src/engine.js` and checks every other place against it.

The fixture `tests/fixtures/m31/fake-desktop-host.cjs` (a stand-in for the desktop host in the Milestone 3.1 runner self-checks) reported the literal `0.36.2-dev`. It now reports the version of `src/engine.js`, as the real host does, so the runner's version check keeps comparing two independent values.

## 2. Three executables were rebuilt on Windows

`EightMaxWorkbench.exe`, `EightMaxInput.exe` and `EightMaxTestTable.exe` were compiled on Windows by CI run 47404697392 (`.github/workflows/windows-0370-m6-build.yml`; record `evidence/0.37.0-m6/build/m6-build.json`).

- `tests/release-chain.cjs` (the helper Milestone 4.0 introduced for exactly this case) now also reads the 0.37.0 release records, so the release tests of Milestones 2 and 3 see the Milestone 6 rebuilds. As before, a later rebuild must replace **exactly** the binary the earlier milestone shipped, and the file on disk is then checked by the later milestone's own release test (`tests/release-0370m6.test.cjs`: CI build record, Windows build host, compiler, source hashes, file version).
- `tests/release-0370m5.test.cjs`, release record test: each executable Milestone 6 rebuilt must replace the Milestone 5 binary (through `release-chain.cjs`); every other executable must still be the Milestone 5 file. The recorded Milestone 5 values (equal to Milestone 4 and 4.0, not rebuilt in Milestone 5) are still checked.
- `tests/engine-separation-0370m1.test.cjs`, "no solver files are modified": the solver checks are unchanged (`native/mwcli.exe` hash, every vendored EightMax 5.1 file hash, no EightMax 5.2.4 connection). The last assertion required every Windows executable to be the Milestone 4.0 binary. Now an executable that a later milestone rebuilt is followed through its recorded rebuild chain: the first rebuild must replace exactly the Milestone 4.0 binary, each later rebuild must replace its predecessor, and the file on disk must be exactly the last rebuild. Executables nobody rebuilt must still be the Milestone 4.0 file.
- `tests/release-0370m5.test.cjs`, rules engine: before, `src/engine.js` had to be byte-identical to Milestone 4. Now its `VERSION` line is put back to the Milestone 4 value and the result must be byte-identical to Milestone 4, so no rule can have changed; only the version line may differ.

## 3. READ-ME-FIRST.txt and the changelog open with Milestone 6

`tests/release-0370m1.test.cjs` to `tests/release-0370m4.test.cjs` accept `MILESTONE 6` as the first line of READ-ME-FIRST.txt, as every milestone has done. Each still checks that its own changelog entry is present.

## 4. Protections moved or strengthened

- `tests/release-0370m5.test.cjs`, Milestone 3.1 runner: Milestone 5 required the stop step itself to skip Windows system processes. In Milestone 6 every stop goes through `Stop-M31OwnedProcess`, which skips system processes and other Windows sessions **and** requires the recorded process identity (id and start time). The test checks that the stop step goes through it and that it keeps both skips.
- `tests/windows-findings-0362m3.test.cjs` (test 106): the input driver now sends a failure reply after the operation is cleared (section 5), so the static pattern was updated to the new place of the same code. A second assertion checks that the failure reply still carries the failure code.

## 5. Harness defects behind intermittent failures

- `tests/http-029.test.cjs` and `tests/mono/HttpCorpusReplay.cs`: the Mono replay program returned from `Main` while its accept loop was blocked. Under load the Mono runtime then printed `abort_threads: Failed aborting id ...` on standard output, a non-JSON line that broke the test's parser. The replay program now stops its listener and exits at once. The test reports any non-JSON runtime line instead of parsing it. Every expected corpus case must still be present and every assertion is unchanged.
- `tests/input-driver-035.test.cjs` is **unchanged**. Its intermittent "cancel ... emergency stop latches until reset" failure was a driver ordering defect: the failure reply was sent before the operation was cleared, so an immediate `reset-estop` could be refused as busy. The driver was repaired (`desktop/input/Driver.cs`); the test now passes as written.

## 6. The real-window gameplay harness (found on Windows CI run 47412019320)

`tools/gameplay-acceptance-0362m3.cjs` is a test tool. Three of its checks were wrong in ways that the first Milestone 6 sustained runs exposed; each repair is as strict as before or stricter.

- **"no missed state transition (every action the table applied was confirmed or flagged)".** As its name says, an action the Workbench had itself flagged (`unconfirmed` / `uncertain`, evidence kept) was meant to be excluded. But only flagged actions at the very end of the log were set against the table's record; one in the middle was counted as missed. The cross-check moved unchanged to `tools/cross-check-0370m6.cjs`, with one repair. A dealer entry is excused only by a flagged entry of the **same hand, seat and street**, and each flagged entry only once. A flagged action of a different type from the one the table applied now counts as a **wrong action** (before, it was not checked at all). Everything else is still a missed state transition. Test: `tests/cross-check-0370m6.test.cjs`.
- **Oracle reconciliation of recorded operations.** It took any action of the same hand and seat as "applied", including an earlier street's. It now needs the same street and an action recorded at or after the press. New check: "no operation classified rejected that the simulator applied" (Milestone 6 criteria B; before, nothing checked this).
- **Pauses caused by a fault on another table.** A pause on the faulted table itself was already resumed by the operator after the fault. A pause on **another** table, whose press the fault disturbed (a window restored or opened changes the foreground window), counted as an unexpected pause. It is now recorded as the fault's effect and resumed by the operator, but **only** when the press lies inside that fault's time window and the simulator's own record agrees with the classification. Otherwise it is still a violation. New check: every such pause is listed with its evidence.
- **Faults on one table.** With `--faults all`, close + reopen is now injected on one-table runs too (before, it was skipped and an extra emergency stop was injected instead). Focus loss still needs two tables: the only windows the harness may focus are its own registered test tables.

