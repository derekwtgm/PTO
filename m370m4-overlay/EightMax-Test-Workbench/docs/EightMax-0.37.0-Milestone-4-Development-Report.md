# EightMax Test Workbench 0.37.0 Milestone 4: development report

**Version-independent solver compatibility and offline strategy validation.**

- Branch: `workbench-0370-milestone-4`, created from `workbench-0370-milestone-3` (commit `870c8af`, unchanged). Not merged into `main`.
- Baseline: `EightMax-Test-Workbench-0.37.0-Milestone-3.zip` (SHA-256 `26241345…ae2a`).
- The solver repository (github.com/derekwtgm/pie) was read only and not modified.

## 1. What Milestone 4 delivers

| requirement | delivered by |
|---|---|
| engine version identification, build identity verification | `src/engine-inspector.js` (static: identity files, `EightMaxBuild=` strings in the programs, program SHA-256, `SHA256SUMS.txt`) and `identify()` in `src/engine-compat.js` |
| interface and protocol versions, capability discovery, game formats, strategy data formats | engine profiles (`engine-profiles/*.json`), `capability`, `assess`, `checkProtocol`, `strategyFormatStatus` |
| backward compatibility where verified | profile statements marked `verified-by-workbench` (5.24 ↔ 5.25 states are byte-identical) or `engine-claim` |
| explicit rejection | `CompatError` codes: unsupported-engine-version, build-identity-mismatch, program-hash-mismatch, conflicting-identity, no-identity, adapter-api-mismatch, adapter-not-available and the profile validation errors |
| replaceable adapters, no hard-coded versions | `AdapterFactory` (adapter API 2), profiles as data, a profile imported at run time (no rebuild); a test enforces that there are no hard-coded versions, builds or hashes |
| embedded 5.1 kept | `native/mwcli.exe` byte-identical; `LegacyEmbeddedAdapter`; the Milestone 1 adapters unchanged |
| Engine Management dashboard section | `src/engine-management-ui.js`: folder inspection, version, formats, stack depths, strategy types, compatibility, strategy databases, warnings, missing capabilities, register and remove several installations, select for offline study inspection, import or remove profiles |
| registration does not enable execution | `src/engine-registry.js`: execution flags are always false; a stored register claiming otherwise is repaired and the repair is saved |
| supported representations | `WORKBENCH_REPRESENTS` (from `game-format.js`) beside the engine's statuses; nothing unsupported is advertised (Engine Compatibility Report, section 2) |
| offline strategy import and inspection | `src/strategy-import.js` (originals preserved; availability map; no approximation) and `tools/engine-tools-0370m4.cjs import-strategies` (byte-for-byte copies, verified) |
| strategy validation, report per database | `src/strategy-validate.js`: 11 categories, verdicts, text and JSON reports; `gtoClaim: false`, `accuracyVerified: false`, the engine's accuracy statements quoted separately |
| future integration interface | `src/solver-interface.js` and `docs/SOLVER-INTERFACE-0.37.0-M4.md` (interface 1.0); 31 synthetic fixtures including future versions; offline fixtures from real 5.25 results |
| no native decision execution, no connection to gameplay or input | isolation test: no gameplay, capture, input, simulator or host module refers to the new modules; the new modules start no process, open no connection and write no file |

## 2. Files

### New

- `src/engine-compat.js`, `src/engine-inspector.js`, `src/engine-registry.js`, `src/strategy-import.js`, `src/strategy-validate.js`, `src/solver-interface.js`, `src/engine-management-ui.js`
- `engine-profiles/` (3 profiles)
- `examples/engine-fixtures/` (48 files, 3.0 MB, README) and `examples/solver-interface/` (31 fixtures)
- `tools/engine-tools-0370m4.cjs`, `tools/make-solver-interface-fixtures-0370m4.cjs`, `tools/m4-0370-tests.cjs`, `tools/make-release-0370m4.py`
- `RUN-0370-MILESTONE4-TESTS.cmd`, `READ-ME-MILESTONE-0.37.0-M4-TESTS.txt`, `release-0370-m4.json`
- Tests: `tests/engine-compat-0370m4`, `engine-inspector-0370m4`, `strategy-import-0370m4`, `solver-interface-0370m4`, `isolation-0370m4`, `engine-management-ui-0370m4`, `release-0370m4` (`.test.cjs`)
- Documents: user guide, engine adapter interface, strategy import formats, solver interface, this report, the engine compatibility report, deferred tests

### Changed

- `src/game-format.js`: exports five existing constants; no behaviour change.
- `dashboard.html`: the Engine management section and scripts.
- `tools/build.py`: embeds the new modules and the engine profiles, and refuses to build without profiles.
- `START.html`: rebuilt.
- `READ-ME-FIRST.txt` and `docs/CHANGELOG.md`.

No Windows executable is rebuilt. All seven are identical to Milestone 4.0 and 0.37.0 M3 (`release-0370-m4.json`).

## 3. Defects found and repaired during development

| # | defect | found by | repair |
|---|---|---|---|
| 1 | **Range notation.** The strategy reader understood only explicit combinations (`AsKd:0.5`). The engine's own fixtures use pairs and classes (`AA`, `22+`, `99:0.5`, `A5s-A2s`). 45 of the 113 databases in the real 5.25 release were therefore reported structurally invalid. The format document also claimed class notation was supported. | validating every database of the real 5.25 release | `parseRangeText` now mirrors the engine's `parseRange` (source/web/lib_cards.js, read only): overwrite semantics, percentages, single-precision weights, board-blocked combinations left out as the engine's hand list does. The weight-sum tolerance follows the engine's 4-decimal rounding. Now all 26 range-versus-spec cross-checks pass, and the parser has unit tests for every notation. |
| 2 | **Unprofiled writers.** A strategy file written by an engine version no profile describes was reported structurally invalid, although its structure was sound. This affected 12 study results that the 5.25 release ships from 5.2, 5.4 and 5.15. | same | Now a warning: "the writing engine is not supported or verified by this Workbench (import its engine profile to verify it)". A build that belongs to another version is still a failure. The verdict can no longer be plain structurally-valid when the writer is unverified. |
| 3 | **Repaired flag not saved.** The engine register repaired a stored `executionEnabled: true` in memory but did not save the repair. | isolation test | The repair is saved on load. |
| 4 | **Empty profiles.** `tools/build.py` would have embedded an empty profile list if `engine-profiles/` was missing. | release-consistency regression test (which copied only src, vendor and tools) | The build refuses to run without profiles; the regression test copies `engine-profiles/` (expectation change E4). |
| 5 | **Runner field names.** The runner's startup check read catalogue entries with the profile's field names. | runner startup mode | Fixed. |
| 6 | **Windows file URL.** The dashboard test built a `file://` URL that is invalid on Windows. | review before Windows CI | `pathToFileURL`. |

Earlier development fixes (before this report) are listed in the changelog. They include:

- the validator's postflop board source;
- the call amount rule min(price, stack + committed);
- EMZ1 "not-validated" instead of invalid;
- responder ambiguity detection;
- folded-seat stacks;
- ante limits.

## 4. Justified test expectation changes (no test was disabled or weakened)

| # | test | change | why |
|---|---|---|---|
| E1 | `release-0370m1`, `release-0370m2`, `release-0370m3` | READ-ME-FIRST.txt may open with Milestone 4; the earlier changelog sections are still required | the same change every milestone made |
| E2 | `engine-separation-0370m1` | the 5.24 identity record (`EightMax-Windows-5.24.identity.json`, hashes only) may ship as an inspection fixture | The archive and every 5.24 program are still refused. A new assertion pins the only allowed file. |
| E3 | `strategy-import-0370m4` | the parser unit test compares by combination, not by output order | the engine's own combination order is used now |
| E4 | `release-consistency` | the rebuild check also copies `engine-profiles/` | the build reads them |

## 5. Limitations and unresolved items

- **Not decoded.** EMZ1 compressed states and the legacy state formats (EMMW1, EMMW3, EMMWG, EMMC1, EMMC3, EMMCG) are recognised but not decoded; their verdict is not-validated. The EMCP36 training blocks are not decoded; only the envelope and checksums are read.
- **State attribution.** Native states record no engine version or build, so a state cannot be attributed to 5.24 or 5.25 from its bytes.
- **Interface coverage.** `known-sat-akq-river` does not name its seats, so its decision cannot be expressed as an interface request. It is reported, not guessed.
- **Reserved formats.** The Workbench game configuration still reserves big-blind antes and ICM, satellite and bounty payoffs, as it did in Milestone 1. Solver interface 1.0 can express big-blind antes and ICM. The engine supports all four.
- **No real engine folder in CI.** CI has no access to the real 5.25 release, so Windows CI inspects the shipped identity-only folder. The real folder was inspected on Linux; on Windows it is deferred (D1, D2).
- **Earlier defects not repaired.** The known Milestone 4.0 defects (for example the occasional `controls-disagree` refusal in full acceptance) are carried and not repaired. Milestone 4 changes no gameplay code.

## 6. Validation

See `EightMax-0.37.0-Milestone-4-Validation.md` (in the repository beside the ZIP): Linux suites, Windows CI evidence of the committed ZIP, and the Milestone 4 versus Milestone 3 comparison.
