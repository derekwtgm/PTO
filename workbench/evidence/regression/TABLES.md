# Tables of the regression run

Written by `tests/regression/run.js`. The same numbers are in `results.json`.

## The modules of the engine

| Module | Bytes | SHA-256 | Same bytes in the 6.6 release and in the app |
| --- | --- | --- | --- |
| `engine.js` | 16768 | `ccfaa5af2be47ec1df970055b7adf3d4a07fddf0b05dc9ee21aba3421d12cbdb` | yes |
| `game-format.js` | 37118 | `a8e07e5a279353ff8b4675f2f6dc2edfbc3c376947573189a9bf05e4872655bc` | yes |
| `hand-ledger.js` | 28848 | `1b57e355cdafb90e5f8bdae2da2cdd58c3cf4f5f2a0c717e17f559e0c865bb3c` | yes |
| `position-map.js` | 12225 | `608e65062fb246d19f29a5eff4cf8544acfb90dab50707a2a85399701a248e23` | yes |
| `sim-audit.js` | 31038 | `661f138990cef48bda9ca7fb1568d1ed2bda351774ff84485ebc332f3da28625` | yes |
| `sim-cash.js` | 36229 | `baf9d94bf9611489b1e39669f1586fdce8aa2fb0d1a1d6238bf6ae5aaa18bf7f` | yes |
| `sim-tournament.js` | 44276 | `7af321ae1185e129b3a97cc72a8dedd868be16473aaf44d29e4e77112a089848` | yes |
| `tournament-structure.js` | 26583 | `11163ef4cdbf91820b2015d52e24c6c859281f92d538902c80555955f92b203f` | yes |

## Old tests, unchanged

Command for each file, started in a copy of the 6.6 folder: `node --test --test-reporter=tap tests/<file>`

- 6.6: with the modules of the 6.6 release, on Linux
- App: with the modules of `app/engine`, on Linux
- App, Wine: with the modules of `app/engine` and the shipped Windows Node.js, under Wine

On Linux the tests had no network, only the loopback address of the computer.

Each cell: passed / failed / skipped, exit code, seconds.

| Test file | Modules it uses | 6.6 | App | App, Wine |
| --- | --- | --- | --- | --- |
| `abstraction-031.test.cjs` | none | 6 / 0 / 0, exit 0, 5.3 s | 6 / 0 / 0, exit 0, 5.1 s | - |
| `abstraction-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 9 / 0 / 1, exit 0, 5 s | 9 / 0 / 1, exit 0, 5.4 s | - |
| `action-log-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 116 s | 8 / 0 / 0, exit 0, 115.2 s | - |
| `analysis-service-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map | 7 / 0 / 1, exit 0, 4 s | 7 / 0 / 1, exit 0, 3.9 s | - |
| `analyzer-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map | 13 / 0 / 2, exit 0, 23.9 s | 13 / 0 / 2, exit 0, 24.5 s | - |
| `approx-032.test.cjs` | engine, hand-ledger | 5 / 0 / 0, exit 0, 1.7 s | 5 / 0 / 0, exit 0, 2 s | - |
| `bench-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 18 / 0 / 0, exit 0, 264.6 s | 18 / 0 / 0, exit 0, 269.2 s | 18 / 0 / 0, exit 0, 109.5 s |
| `benchmark.test.cjs` | none | 3 / 0 / 0, exit 0, 0.7 s | 3 / 0 / 0, exit 0, 1 s | - |
| `boundary-trace-0370m61.test.cjs` | engine, hand-ledger | 2 / 0 / 0, exit 0, 0.4 s | 2 / 0 / 0, exit 0, 0.4 s | - |
| `cache.test.cjs` | none | 4 / 0 / 0, exit 0, 0.9 s | 4 / 0 / 0, exit 0, 0.9 s | - |
| `calibration.test.cjs` | engine, hand-ledger | 6 / 0 / 0, exit 0, 24.8 s | 6 / 0 / 0, exit 0, 25 s | 6 / 0 / 0, exit 0, 8.2 s |
| `capture-029.test.cjs` | engine, hand-ledger | 3 / 0 / 1, exit 0, 0.4 s | 3 / 0 / 1, exit 0, 0.4 s | 3 / 0 / 1, exit 0, 0.6 s |
| `capture-manager.test.cjs` | engine, hand-ledger | 11 / 0 / 0, exit 0, 1.3 s | 11 / 0 / 0, exit 0, 1.3 s | 11 / 0 / 0, exit 0, 0.9 s |
| `capture-scenarios-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 285.9 s | 3 / 0 / 0, exit 0, 285.1 s | - |
| `chart-source-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 18 / 0 / 0, exit 0, 45.7 s | 18 / 0 / 0, exit 0, 45.5 s | - |
| `ci-drafts-0370m66.test.cjs` | none | 10 / 0 / 0, exit 0, 1.1 s | 10 / 0 / 0, exit 0, 1.4 s | - |
| `confirmation-journal-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 44.7 s | 8 / 0 / 0, exit 0, 44.8 s | - |
| `consolidation-029.test.cjs` | engine, hand-ledger | 4 / 0 / 0, exit 0, 0.5 s | 4 / 0 / 0, exit 0, 0.5 s | - |
| `convergence.test.cjs` | engine | 4 / 0 / 7, exit 0, 1.1 s | 4 / 0 / 7, exit 0, 1.1 s | - |
| `convergence-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map | 8 / 0 / 3, exit 0, 0.5 s | 8 / 0 / 3, exit 0, 0.6 s | - |
| `core.test.cjs` | engine | 1 / 0 / 0, exit 0, 16.5 s | 1 / 0 / 0, exit 0, 15.9 s | 1 / 0 / 0, exit 0, 8.1 s |
| `coverage-matrix-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 12 / 0 / 0, exit 0, 191 s | 12 / 0 / 0, exit 0, 190.1 s | - |
| `cpu-checkpoints.test.cjs` | engine | 21 / 0 / 1, exit 0, 3.4 s | 21 / 0 / 1, exit 0, 3.3 s | - |
| `cross-check-0370m6.test.cjs` | none | 9 / 0 / 0, exit 0, 0.2 s | 9 / 0 / 0, exit 0, 0.2 s | - |
| `deadline-anchor-0362m40.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 4 / 0 / 0, exit 0, 15.8 s | 4 / 0 / 0, exit 0, 15.6 s | - |
| `dealer-record-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 105.8 s | 5 / 0 / 0, exit 0, 103.7 s | - |
| `dealer-trace-0370m61.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 0.2 s | 1 / 0 / 0, exit 0, 0.2 s | - |
| `decision-validator-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 7 / 0 / 0, exit 0, 0.8 s | 7 / 0 / 0, exit 0, 0.7 s | - |
| `decisions62-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 9 / 0 / 1, exit 0, 3.9 s | 9 / 0 / 1, exit 0, 3.8 s | - |
| `desktop-host.test.cjs` | engine | 20 / 0 / 0, exit 0, 0.3 s | 20 / 0 / 0, exit 0, 0.4 s | - |
| `desktop-recovery.test.cjs` | engine | 29 / 0 / 0, exit 0, 0.5 s | 29 / 0 / 0, exit 0, 0.5 s | - |
| `endurance-0370m65.test.cjs` | none | 16 / 0 / 3, exit 0, 0.6 s | 16 / 0 / 3, exit 0, 0.7 s | - |
| `endurance-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 13 / 0 / 1, exit 0, 0.9 s | 13 / 0 / 1, exit 0, 0.8 s | - |
| `engine-compat-0370m4.test.cjs` | game-format, position-map | 9 / 0 / 0, exit 0, 0.2 s | 9 / 0 / 0, exit 0, 0.2 s | 9 / 0 / 0, exit 0, 0.5 s |
| `engine-inspector-0370m4.test.cjs` | game-format, position-map | 7 / 0 / 1, exit 0, 0.3 s | 7 / 0 / 1, exit 0, 0.3 s | - |
| `engine-management-ui-0370m4.test.cjs` | none | 1 / 0 / 0, exit 0, 1.5 s | 1 / 0 / 0, exit 0, 1.5 s | - |
| `engine-manager-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map | 15 / 0 / 3, exit 0, 4.1 s | 15 / 0 / 3, exit 0, 4.1 s | - |
| `engine-manifest-537-0370m66.test.cjs` | none | 3 / 0 / 1, exit 0, 0.1 s | 3 / 0 / 1, exit 0, 0.1 s | - |
| `engine-separation-0370m1.test.cjs` | game-format, position-map | 7 / 0 / 0, exit 0, 0.7 s | 7 / 0 / 0, exit 0, 0.7 s | 7 / 0 / 0, exit 0, 1.5 s |
| `engines-537-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 10 / 0 / 2, exit 0, 0.8 s | 10 / 0 / 2, exit 0, 0.8 s | - |
| `ev-two-stage-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 18 / 0 / 1, exit 0, 2 s | 18 / 0 / 1, exit 0, 2 s | 12 / 0 / 7, exit 0, 0.8 s |
| `exclusive-window-0370m62.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 15.7 s | 5 / 0 / 0, exit 0, 15.7 s | - |
| `execution-adapters.test.cjs` | engine, hand-ledger | 6 / 0 / 0, exit 0, 0.1 s | 6 / 0 / 0, exit 0, 0.1 s | 6 / 0 / 0, exit 0, 0.5 s |
| `executor.test.cjs` | engine, hand-ledger | 14 / 0 / 0, exit 0, 6.3 s | 14 / 0 / 0, exit 0, 5.8 s | 14 / 0 / 0, exit 0, 17.2 s |
| `executor-024.test.cjs` | engine, hand-ledger | 8 / 0 / 0, exit 0, 0.2 s | 8 / 0 / 0, exit 0, 0.2 s | 8 / 0 / 0, exit 0, 0.6 s |
| `extended-ui.test.cjs` | none, it only looks at the files of engine | 11 / 0 / 0, exit 0, 0.5 s | 11 / 0 / 0, exit 0, 0.5 s | - |
| `first-integration-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map | 6 / 0 / 1, exit 0, 0.7 s | 6 / 0 / 1, exit 0, 0.7 s | - |
| `fixture-buffers-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 3.7 s | 5 / 0 / 0, exit 0, 3.6 s | 5 / 0 / 0, exit 0, 4.6 s |
| `fixture-dealer-0362m40.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 0.3 s | 3 / 0 / 0, exit 0, 0.3 s | - |
| `flop-033.test.cjs` | none | 7 / 0 / 0, exit 0, 122.7 s | 7 / 0 / 0, exit 0, 122.4 s | - |
| `forms.test.cjs` | none | 4 / 0 / 0, exit 0, 0.2 s | 4 / 0 / 0, exit 0, 0.2 s | - |
| `full-hand.test.cjs` | engine, hand-ledger | 14 / 0 / 0, exit 0, 15 s | 14 / 0 / 0, exit 0, 14.9 s | 14 / 0 / 0, exit 0, 13.8 s |
| `full-hands-036.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 4 / 0 / 0, exit 0, 8.2 s | 4 / 0 / 0, exit 0, 8.4 s | - |
| `game-format-0370m1.test.cjs` | game-format | 10 / 0 / 0, exit 0, 0.1 s | 10 / 0 / 0, exit 0, 0.1 s | 10 / 0 / 0, exit 0, 0.5 s |
| `game-state-0370m1.test.cjs` | engine, game-format, hand-ledger, position-map | 7 / 0 / 0, exit 0, 0.5 s | 7 / 0 / 0, exit 0, 0.5 s | 7 / 0 / 0, exit 0, 0.9 s |
| `hand-ledger.test.cjs` | engine, hand-ledger | 9 / 0 / 0, exit 0, 0.8 s | 9 / 0 / 0, exit 0, 0.8 s | 9 / 0 / 0, exit 0, 1.2 s |
| `hand-recorder-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 12 / 0 / 0, exit 0, 6 s | 12 / 0 / 0, exit 0, 6 s | 12 / 0 / 0, exit 0, 7.6 s |
| `hand-replay-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 10 / 0 / 0, exit 0, 1.9 s | 10 / 0 / 0, exit 0, 1.9 s | - |
| `hand-state.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 0.5 s | 10 / 0 / 0, exit 0, 0.5 s | 10 / 0 / 0, exit 0, 1 s |
| `hand-tracker.test.cjs` | engine, hand-ledger | 12 / 0 / 0, exit 0, 0.3 s | 12 / 0 / 0, exit 0, 0.3 s | 12 / 0 / 0, exit 0, 0.8 s |
| `hardware-report.test.cjs` | none | 5 / 0 / 0, exit 0, 0.1 s | 5 / 0 / 0, exit 0, 0.1 s | - |
| `host-port-lock-0370m65.test.cjs` | none | 4 / 0 / 0, exit 0, 2.2 s | 4 / 0 / 0, exit 0, 2.2 s | - |
| `host-probe-0370m62.test.cjs` | none | 4 / 0 / 0, exit 0, 0.5 s | 4 / 0 / 0, exit 0, 0.5 s | - |
| `host-slots-0370m62.test.cjs` | none | 7 / 0 / 2, exit 0, 0.1 s | 7 / 0 / 2, exit 0, 0.1 s | - |
| `host-trace-0370m61.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 0.5 s | 10 / 0 / 0, exit 0, 0.5 s | - |
| `http-029.test.cjs` | none | 2 / 0 / 1, exit 0, 0.1 s | 2 / 0 / 1, exit 0, 0.1 s | - |
| `hu-budgets-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 9 / 0 / 0, exit 0, 1.2 s | 9 / 0 / 0, exit 0, 1.2 s | - |
| `hu-cfg-export-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 7 / 0 / 1, exit 0, 0.2 s | 7 / 0 / 1, exit 0, 0.1 s | - |
| `hu-limits-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 6.1 s | 8 / 0 / 0, exit 0, 6.1 s | - |
| `icm-0370m5.test.cjs` | engine | 6 / 0 / 0, exit 0, 0.4 s | 6 / 0 / 0, exit 0, 0.4 s | 6 / 0 / 0, exit 0, 0.7 s |
| `image-codec.test.cjs` | none | 7 / 0 / 0, exit 0, 0.1 s | 7 / 0 / 0, exit 0, 0.1 s | - |
| `image-validation.test.cjs` | none, it only looks at the files of engine | 27 / 0 / 0, exit 0, 0.5 s | 27 / 0 / 0, exit 0, 0.5 s | - |
| `input-driver-035.test.cjs` | none | 2 / 0 / 7, exit 0, 0.1 s | 2 / 0 / 7, exit 0, 0.1 s | - |
| `input-driver-0362m40.test.cjs` | none | 1 / 0 / 9, exit 0, 0.1 s | 1 / 0 / 9, exit 0, 0.1 s | - |
| `input-driver-close-0370m66.test.cjs` | none | 2 / 0 / 0, exit 0, 0.9 s | 2 / 0 / 0, exit 0, 0.9 s | - |
| `input-safety-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 5, exit 0, 0.1 s | 1 / 0 / 5, exit 0, 0.2 s | - |
| `isolation-0370m4.test.cjs` | game-format, position-map | 5 / 0 / 0, exit 0, 0.2 s | 5 / 0 / 0, exit 0, 0.2 s | 5 / 0 / 0, exit 0, 0.6 s |
| `isolation-0370m64.test.cjs` | game-format, position-map | 4 / 0 / 0, exit 0, 0.5 s | 4 / 0 / 0, exit 0, 0.4 s | - |
| `isolation-0370m65.test.cjs` | game-format, position-map | 6 / 0 / 0, exit 0, 0.5 s | 6 / 0 / 0, exit 0, 0.6 s | 6 / 0 / 0, exit 0, 2.8 s |
| `late-frame-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 2.2 s | 3 / 0 / 0, exit 0, 2.3 s | 3 / 0 / 0, exit 0, 2.7 s |
| `launcher-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map | 4 / 0 / 0, exit 0, 0.8 s | 4 / 0 / 0, exit 0, 0.8 s | - |
| `library-031.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 9.6 s | 10 / 0 / 0, exit 0, 9.6 s | - |
| `library-routing-0361.test.cjs` | engine, hand-ledger | 3 / 0 / 0, exit 0, 0.1 s | 3 / 0 / 0, exit 0, 0.1 s | 2 / 0 / 1, exit 0, 0.5 s |
| `library-ui-030.test.cjs` | none | 3 / 0 / 0, exit 0, 0.3 s | 3 / 0 / 0, exit 0, 0.3 s | - |
| `lifecycle-0362m2.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 18 / 0 / 0, exit 0, 21.8 s | 18 / 0 / 0, exit 0, 22 s | - |
| `linked-032.test.cjs` | engine, hand-ledger | 8 / 0 / 0, exit 0, 6.7 s | 8 / 0 / 0, exit 0, 6.6 s | - |
| `linked-analysis-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 10 / 0 / 6, exit 0, 1.1 s | 10 / 0 / 6, exit 0, 1.1 s | - |
| `linked-quality-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 7 / 0 / 1, exit 0, 0.7 s | 7 / 0 / 1, exit 0, 0.7 s | - |
| `log-compaction-0370m62.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 10.1 s | 3 / 0 / 0, exit 0, 10.3 s | - |
| `m61-runner-0370.test.cjs` | none | 4 / 0 / 0, exit 0, 0.1 s | 4 / 0 / 0, exit 0, 0.1 s | - |
| `m62-runner-0370.test.cjs` | none | 4 / 0 / 0, exit 0, 0.2 s | 4 / 0 / 0, exit 0, 0.2 s | - |
| `m63-runner-0370.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 9 / 0 / 0, exit 0, 0.8 s | 9 / 0 / 0, exit 0, 0.8 s | - |
| `manifest-0370m66.test.cjs` | none | 2 / 0 / 0, exit 0, 0.4 s | 2 / 0 / 0, exit 0, 0.4 s | - |
| `memory-028.test.cjs` | engine, hand-ledger | 4 / 0 / 0, exit 0, 6.9 s | 4 / 0 / 0, exit 0, 7 s | - |
| `memory-compaction-0370m62.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 4 / 0 / 0, exit 0, 1.6 s | 4 / 0 / 0, exit 0, 1.5 s | - |
| `memory-growth-0370m6.test.cjs` | none | 2 / 0 / 0, exit 0, 0.1 s | 2 / 0 / 0, exit 0, 0.1 s | - |
| `memory-judgement-0370m63.test.cjs` | none | 7 / 0 / 0, exit 0, 0.1 s | 7 / 0 / 0, exit 0, 0.1 s | - |
| `memory-retention-0370m62.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 96.2 s | 8 / 0 / 0, exit 0, 96.2 s | - |
| `memory-roles-0370m61.test.cjs` | none | 3 / 0 / 0, exit 0, 0.1 s | 3 / 0 / 0, exit 0, 0.1 s | - |
| `movement-settings-036.test.cjs` | none | 3 / 0 / 0, exit 0, 0.2 s | 3 / 0 / 0, exit 0, 0.1 s | - |
| `multistreet-032.test.cjs` | none | 6 / 0 / 0, exit 0, 41.8 s | 6 / 0 / 0, exit 0, 41.7 s | - |
| `multitable.test.cjs` | engine, hand-ledger | 16 / 0 / 0, exit 0, 9.9 s | 16 / 0 / 0, exit 0, 9.7 s | 16 / 0 / 0, exit 0, 5.9 s |
| `multiway-033.test.cjs` | none | 7 / 0 / 1, exit 0, 1.9 s | 7 / 0 / 1, exit 0, 1.8 s | - |
| `mwcli-bridge-0370m64.test.cjs` | none | 13 / 0 / 5, exit 0, 10.8 s | 13 / 0 / 5, exit 0, 10.8 s | - |
| `mwcli-bridge-0370m66.test.cjs` | none | 8 / 0 / 0, exit 0, 6.4 s | 8 / 0 / 0, exit 0, 6.5 s | - |
| `native-archive.test.cjs` | engine | 26 / 0 / 2, exit 0, 0.5 s | 26 / 0 / 2, exit 0, 0.5 s | - |
| `native-management.test.cjs` | engine | 6 / 0 / 2, exit 0, 0.3 s | 6 / 0 / 2, exit 0, 0.3 s | - |
| `native-reviewed.test.cjs` | engine | 17 / 0 / 4, exit 0, 0.6 s | 17 / 0 / 4, exit 0, 0.6 s | - |
| `negative-0362m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 13.4 s | 8 / 0 / 0, exit 0, 13.1 s | - |
| `netfx-029.test.cjs` | none | 1 / 0 / 2, exit 0, 0.1 s | 1 / 0 / 2, exit 0, 0.1 s | - |
| `no-engine-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map | 3 / 0 / 0, exit 0, 0.9 s | 3 / 0 / 0, exit 0, 0.9 s | - |
| `observations.test.cjs` | engine | 11 / 0 / 0, exit 0, 0.2 s | 11 / 0 / 0, exit 0, 0.2 s | - |
| `ocr-cache-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 2 / 0 / 0, exit 0, 38.4 s | 2 / 0 / 0, exit 0, 39.3 s | 2 / 0 / 0, exit 0, 41.4 s |
| `outcome-classes-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 4 / 0 / 0, exit 0, 6.4 s | 4 / 0 / 0, exit 0, 6.4 s | - |
| `path-hygiene-0370m65.test.cjs` | none | 4 / 0 / 0, exit 0, 0.2 s | 4 / 0 / 0, exit 0, 0.2 s | - |
| `paused-window-0362m32.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 23 / 0 / 0, exit 0, 25.7 s | 23 / 0 / 0, exit 0, 25.8 s | 23 / 0 / 0, exit 0, 25.9 s |
| `paused-window-optimized-0362m40.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 24 / 0 / 0, exit 0, 27.2 s | 24 / 0 / 0, exit 0, 26.9 s | - |
| `performance-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 12 / 0 / 3, exit 0, 0.3 s | 12 / 0 / 3, exit 0, 0.3 s | - |
| `platform-profile.test.cjs` | engine, hand-ledger | 8 / 0 / 0, exit 0, 0.5 s | 8 / 0 / 0, exit 0, 0.5 s | 8 / 0 / 0, exit 0, 0.9 s |
| `platform-ui.test.cjs` | none | 1 / 0 / 0, exit 0, 6.2 s | 1 / 0 / 0, exit 0, 6.2 s | - |
| `play.test.cjs` | none | 5 / 0 / 0, exit 0, 0.6 s | 5 / 0 / 0, exit 0, 0.6 s | - |
| `positions-0370m1.test.cjs` | engine, game-format, hand-ledger, position-map | 11 / 0 / 0, exit 0, 0.1 s | 11 / 0 / 0, exit 0, 0.1 s | 11 / 0 / 0, exit 0, 0.5 s |
| `powershell-029.test.cjs` | none | 4 / 0 / 0, exit 0, 0.1 s | 4 / 0 / 0, exit 0, 0.1 s | - |
| `precompute-030.test.cjs` | engine, hand-ledger | 6 / 0 / 3, exit 0, 1.1 s | 6 / 0 / 3, exit 0, 1.1 s | 9 / 0 / 0, exit 0, 75.6 s |
| `preflop.test.cjs` | engine | 10 / 0 / 0, exit 0, 0.3 s | 10 / 0 / 0, exit 0, 0.2 s | 10 / 0 / 0, exit 0, 0.5 s |
| `preflop-032.test.cjs` | none | 1 / 0 / 7, exit 0, 0.1 s | 1 / 0 / 7, exit 0, 0.1 s | - |
| `preflop-033.test.cjs` | none | 1 / 0 / 4, exit 0, 0.2 s | 1 / 0 / 4, exit 0, 0.2 s | - |
| `press-trace-0370m61.test.cjs` | none | 1 / 0 / 2, exit 0, 0.6 s | 1 / 0 / 2, exit 0, 0.6 s | - |
| `python-detect-0370m65.test.cjs` | none | 2 / 0 / 2, exit 0, 0.1 s | 2 / 0 / 2, exit 0, 0.1 s | - |
| `quality-031.test.cjs` | engine, hand-ledger | 13 / 0 / 2, exit 0, 6.6 s | 13 / 0 / 2, exit 0, 6.5 s | - |
| `quality-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map | 9 / 0 / 0, exit 0, 0.1 s | 9 / 0 / 0, exit 0, 0.2 s | - |
| `queue.test.cjs` | none | 9 / 0 / 0, exit 0, 0.1 s | 9 / 0 / 0, exit 0, 0.1 s | - |
| `raise-modes-0370m62.test.cjs` | none | 1 / 0 / 11, exit 0, 1.5 s | 1 / 0 / 11, exit 0, 1.5 s | - |
| `range-engine-031.test.cjs` | engine, hand-ledger | 15 / 0 / 0, exit 0, 0.4 s | 15 / 0 / 0, exit 0, 0.4 s | - |
| `raw-transport-0370m63.test.cjs` | none | 6 / 0 / 0, exit 0, 0.8 s | 6 / 0 / 0, exit 0, 0.9 s | - |
| `recognition-check-0362m40.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 25 s | 8 / 0 / 0, exit 0, 24.7 s | - |
| `recorded-hand-0370m64.test.cjs` | position-map | 15 / 0 / 0, exit 0, 0.3 s | 15 / 0 / 0, exit 0, 0.4 s | - |
| `recovery-0362m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 38.5 s | 5 / 0 / 0, exit 0, 39.3 s | - |
| `reference-games-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map | 12 / 0 / 0, exit 0, 51.5 s | 12 / 0 / 0, exit 0, 50.1 s | - |
| `release-031.test.cjs` | engine | 6 / 0 / 0, exit 0, 0.9 s | 6 / 0 / 0, exit 0, 0.9 s | 5 / 0 / 1, exit 0, 0.4 s |
| `release-032.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 24.1 s | 10 / 0 / 0, exit 0, 23.6 s | 10 / 0 / 0, exit 0, 26.1 s |
| `release-033.test.cjs` | engine | 5 / 0 / 1, exit 0, 0.6 s | 5 / 0 / 1, exit 0, 0.6 s | 5 / 0 / 1, exit 0, 7.5 s |
| `release-035.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 6 / 0 / 0, exit 0, 0.5 s | 6 / 0 / 0, exit 0, 0.4 s | - |
| `release-0362m2.test.cjs` | none | 4 / 0 / 0, exit 0, 0.2 s | 4 / 0 / 0, exit 0, 0.2 s | - |
| `release-0362m3.test.cjs` | none, it only looks at the files of hand-ledger | 5 / 0 / 0, exit 0, 0.6 s | 5 / 0 / 0, exit 0, 0.6 s | - |
| `release-0362m32.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 9.6 s | 5 / 0 / 0, exit 0, 10 s | - |
| `release-0362m40.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 0.2 s | 5 / 0 / 0, exit 0, 0.2 s | - |
| `release-0370m1.test.cjs` | engine | 5 / 0 / 0, exit 0, 0.4 s | 5 / 0 / 0, exit 0, 0.4 s | 5 / 0 / 0, exit 0, 1.9 s |
| `release-0370m2.test.cjs` | none, it only looks at the files of game-format, position-map, sim-audit, sim-tournament | 7 / 0 / 0, exit 0, 22.2 s | 7 / 0 / 0, exit 0, 22.5 s | - |
| `release-0370m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 1.8 s | 8 / 0 / 0, exit 0, 1.7 s | 7 / 0 / 1, exit 0, 9.8 s |
| `release-0370m4.test.cjs` | game-format, position-map | 7 / 0 / 0, exit 0, 1.2 s | 7 / 0 / 0, exit 0, 1.1 s | 6 / 0 / 1, exit 0, 10.5 s |
| `release-0370m5.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 9 / 0 / 0, exit 0, 1.7 s | 9 / 0 / 0, exit 0, 1.8 s | 7 / 0 / 2, exit 0, 9.2 s |
| `release-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 1.6 s | 11 / 0 / 0, exit 0, 1.5 s | 10 / 0 / 1, exit 0, 9.6 s |
| `release-0370m61.test.cjs` | engine | 7 / 0 / 0, exit 0, 0.5 s | 7 / 0 / 0, exit 0, 0.5 s | 7 / 0 / 0, exit 0, 1.1 s |
| `release-0370m62.test.cjs` | engine | 8 / 0 / 0, exit 0, 0.5 s | 8 / 0 / 0, exit 0, 0.5 s | 8 / 0 / 0, exit 0, 1.1 s |
| `release-0370m63.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 0.5 s | 8 / 0 / 0, exit 0, 0.6 s | 8 / 0 / 0, exit 0, 1.5 s |
| `release-0370m64.test.cjs` | none, it only looks at the files of engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 6 / 0 / 0, exit 0, 0.6 s | 6 / 0 / 0, exit 0, 0.6 s | - |
| `release-0370m65.test.cjs` | none, it only looks at the files of engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 1.5 s | 8 / 0 / 0, exit 0, 1.4 s | - |
| `release-0370m66.test.cjs` | none, it only looks at the files of engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 8 / 0 / 2, exit 0, 2 s | 8 / 0 / 2, exit 0, 2 s | - |
| `release-consistency.test.cjs` | engine | 6 / 0 / 0, exit 0, 0.6 s | 6 / 0 / 0, exit 0, 0.6 s | 5 / 0 / 1, exit 0, 0.9 s |
| `release-integrity-0362m31.test.cjs` | none | 15 / 0 / 0, exit 0, 0.5 s | 15 / 0 / 0, exit 0, 0.5 s | - |
| `reliability-0361.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 6 / 0 / 0, exit 0, 0.4 s | 6 / 0 / 0, exit 0, 0.4 s | 6 / 0 / 0, exit 0, 0.8 s |
| `resource-monitor.test.cjs` | engine, hand-ledger | 11 / 0 / 0, exit 0, 0.7 s | 11 / 0 / 0, exit 0, 0.8 s | - |
| `review-session.test.cjs` | engine | 23 / 0 / 0, exit 0, 1.2 s | 23 / 0 / 0, exit 0, 1.1 s | 23 / 0 / 0, exit 0, 1.5 s |
| `reviewed-study.test.cjs` | engine | 20 / 0 / 1, exit 0, 1.1 s | 20 / 0 / 1, exit 0, 1.3 s | - |
| `round.test.cjs` | engine | 10 / 0 / 0, exit 0, 0.2 s | 10 / 0 / 0, exit 0, 0.2 s | 10 / 0 / 0, exit 0, 1 s |
| `run-abort-0370m61.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 26 s | 1 / 0 / 0, exit 0, 25.9 s | - |
| `runner-0362m31.test.cjs` | none | 5 / 0 / 15, exit 0, 0.1 s | 5 / 0 / 15, exit 0, 0.1 s | - |
| `runner-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 0, exit 0, 1.1 s | 5 / 0 / 0, exit 0, 1.1 s | - |
| `runner-0370m65.test.cjs` | none | 11 / 0 / 0, exit 0, 2 s | 11 / 0 / 0, exit 0, 2.1 s | - |
| `scheduler-0362m40.test.cjs` | none | 8 / 0 / 0, exit 0, 0.4 s | 8 / 0 / 0, exit 0, 0.4 s | - |
| `screen-capture.test.cjs` | engine, hand-ledger | 16 / 0 / 0, exit 0, 7.6 s | 16 / 0 / 0, exit 0, 7.9 s | 16 / 0 / 0, exit 0, 7.4 s |
| `seat-states-029.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 15.4 s | 10 / 0 / 0, exit 0, 15.4 s | 10 / 0 / 0, exit 0, 16 s |
| `seating-replay-0370m62.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 10 / 0 / 0, exit 0, 4.3 s | 10 / 0 / 0, exit 0, 4.5 s | - |
| `seats-027.test.cjs` | engine, hand-ledger | 13 / 0 / 0, exit 0, 32.2 s | 13 / 0 / 0, exit 0, 32.3 s | 13 / 0 / 0, exit 0, 32.9 s |
| `session.test.cjs` | engine | 5 / 0 / 0, exit 0, 1.2 s | 5 / 0 / 0, exit 0, 1.1 s | 5 / 0 / 0, exit 0, 1.4 s |
| `settlement.test.cjs` | engine | 20 / 0 / 0, exit 0, 0.5 s | 20 / 0 / 0, exit 0, 0.6 s | 20 / 0 / 0, exit 0, 0.8 s |
| `sim-cash-0370m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 20 / 0 / 0, exit 0, 40.8 s | 20 / 0 / 0, exit 0, 39.9 s | 20 / 0 / 0, exit 0, 41.4 s |
| `sim-tournament-0370m2.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 1.4 s | 11 / 0 / 0, exit 0, 1.6 s | 11 / 0 / 0, exit 0, 1.6 s |
| `sim-window-0370m2.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 10 / 0 / 0, exit 0, 25.1 s | 10 / 0 / 0, exit 0, 24.5 s | 10 / 0 / 0, exit 0, 21.1 s |
| `sim-window-0370m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 9 / 0 / 0, exit 0, 41.6 s | 9 / 0 / 0, exit 0, 41.6 s | 9 / 0 / 0, exit 0, 44.6 s |
| `simulator-controls-035.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 8.9 s | 11 / 0 / 0, exit 0, 8.9 s | - |
| `simulator-decision-036.test.cjs` | engine, hand-ledger | 3 / 0 / 0, exit 0, 0.2 s | 3 / 0 / 0, exit 0, 0.2 s | 3 / 0 / 0, exit 0, 0.5 s |
| `simulator-settings-dom-036.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 0.2 s | 1 / 0 / 0, exit 0, 0.2 s | - |
| `simulator-ui-035.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 8.5 s | 1 / 0 / 0, exit 0, 8.6 s | - |
| `simulator-ui-036.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 8.9 s | 1 / 0 / 0, exit 0, 9 s | - |
| `simulator-ui-0362m2.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 7.7 s | 1 / 0 / 0, exit 0, 7.6 s | - |
| `simulator-ui-0362m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 4.8 s | 1 / 0 / 0, exit 0, 4.9 s | - |
| `solver.test.cjs` | none | 5 / 0 / 1, exit 0, 0.4 s | 5 / 0 / 1, exit 0, 0.4 s | - |
| `solver-029.test.cjs` | engine, hand-ledger | 4 / 0 / 0, exit 0, 1.2 s | 4 / 0 / 0, exit 0, 1.2 s | 4 / 0 / 0, exit 0, 1.5 s |
| `solver-analysis-result-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map | 8 / 0 / 0, exit 0, 0.1 s | 8 / 0 / 0, exit 0, 0.2 s | - |
| `solver-analysis-ui-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 3 / 0 / 1, exit 0, 4.1 s | 3 / 0 / 1, exit 0, 3.9 s | - |
| `solver-analysis-ui-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 1, exit 0, 1.8 s | 5 / 0 / 1, exit 0, 1.7 s | 3 / 0 / 3, exit 0, 2 s |
| `solver-analysis-ui-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 5 / 0 / 1, exit 0, 3.4 s | 5 / 0 / 1, exit 0, 3.4 s | - |
| `solver-coverage-025.test.cjs` | engine, hand-ledger | 5 / 0 / 0, exit 0, 5 s | 5 / 0 / 0, exit 0, 4.8 s | 5 / 0 / 0, exit 0, 4.6 s |
| `solver-coverage-026.test.cjs` | engine, hand-ledger | 2 / 0 / 0, exit 0, 0.1 s | 2 / 0 / 0, exit 0, 0.1 s | - |
| `solver-coverage-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 4 / 0 / 1, exit 0, 19.7 s | 4 / 0 / 1, exit 0, 19.6 s | - |
| `solver-coverage-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 7 / 0 / 1, exit 0, 18.5 s | 7 / 0 / 1, exit 0, 18.9 s | - |
| `solver-explain-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map | 2 / 0 / 0, exit 0, 0.1 s | 2 / 0 / 0, exit 0, 0.1 s | - |
| `solver-faults-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map | 42 / 0 / 3, exit 0, 13 s | 42 / 0 / 3, exit 0, 20.4 s | - |
| `solver-identity-0370m64.test.cjs` | none | 10 / 0 / 1, exit 0, 2.9 s | 10 / 0 / 1, exit 0, 2.7 s | - |
| `solver-interface-0370m4.test.cjs` | game-format, position-map | 7 / 0 / 0, exit 0, 0.2 s | 7 / 0 / 0, exit 0, 0.3 s | 7 / 0 / 0, exit 0, 0.7 s |
| `solver-pool.test.cjs` | engine, hand-ledger | 8 / 0 / 0, exit 0, 5 s | 8 / 0 / 0, exit 0, 4.8 s | 8 / 0 / 0, exit 0, 5 s |
| `solver-pool-race-0370m66.test.cjs` | none | 9 / 0 / 0, exit 0, 0.8 s | 9 / 0 / 0, exit 0, 1 s | - |
| `solver-service.test.cjs` | engine, hand-ledger | 12 / 0 / 0, exit 0, 5.5 s | 12 / 0 / 0, exit 0, 5.7 s | 12 / 0 / 0, exit 0, 1.2 s |
| `solver-translate-0370m64.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 19 / 0 / 1, exit 0, 12.4 s | 19 / 0 / 1, exit 0, 12.3 s | - |
| `solver-translate-0370m65.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 17 / 0 / 1, exit 0, 77.7 s | 17 / 0 / 1, exit 0, 78.6 s | - |
| `solver-tree.test.cjs` | engine, hand-ledger | 9 / 0 / 1, exit 0, 6.5 s | 9 / 0 / 1, exit 0, 6.1 s | 10 / 0 / 0, exit 0, 9.2 s |
| `stability-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 6 / 0 / 0, exit 0, 0.7 s | 6 / 0 / 0, exit 0, 0.7 s | - |
| `start-desktop-0362m3.test.cjs` | none | 4 / 0 / 1, exit 0, 0.1 s | 4 / 0 / 1, exit 0, 0.1 s | - |
| `state-oracle-0370m6.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 8 / 0 / 0, exit 0, 20.5 s | 8 / 0 / 0, exit 0, 20.7 s | 8 / 0 / 0, exit 0, 22.3 s |
| `store-proof-ci-0370m66.test.cjs` | none | 4 / 0 / 0, exit 0, 0.1 s | 4 / 0 / 0, exit 0, 0.1 s | - |
| `strategy-import-0370m4.test.cjs` | game-format, position-map | 12 / 0 / 0, exit 0, 0.3 s | 12 / 0 / 0, exit 0, 0.3 s | - |
| `strategy-library-030.test.cjs` | engine, hand-ledger | 18 / 0 / 0, exit 0, 3.2 s | 18 / 0 / 0, exit 0, 3.2 s | - |
| `strategy-memory-026.test.cjs` | none | 6 / 0 / 7, exit 0, 0.2 s | 6 / 0 / 7, exit 0, 0.1 s | - |
| `strategy-store-0370m65.test.cjs` | none, it only looks at the files of engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 20 / 0 / 5, exit 0, 22.8 s | 20 / 0 / 5, exit 0, 22.8 s | - |
| `strategy-store-0370m66.test.cjs` | engine, game-format, hand-ledger, position-map | 34 / 0 / 4, exit 0, 7.3 s | 34 / 0 / 4, exit 0, 7.4 s | - |
| `tear-probe-0370m62.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 4 / 0 / 0, exit 0, 0.2 s | 4 / 0 / 0, exit 0, 0.2 s | - |
| `test-results-028.test.cjs` | engine | 5 / 0 / 0, exit 0, 0.1 s | 5 / 0 / 0, exit 0, 0.1 s | - |
| `tournament-0362m3.test.cjs` | engine, hand-ledger | 16 / 0 / 0, exit 0, 1.4 s | 16 / 0 / 0, exit 0, 1.4 s | 16 / 0 / 0, exit 0, 1.7 s |
| `tournament-campaign-0370m5.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 1 / 0 / 0, exit 0, 11.8 s | 1 / 0 / 0, exit 0, 11.9 s | - |
| `tournament-session-0370m5.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 11 / 0 / 0, exit 0, 0.8 s | 11 / 0 / 0, exit 0, 0.7 s | 11 / 0 / 0, exit 0, 1.1 s |
| `tournament-structure-0370m5.test.cjs` | tournament-structure | 7 / 0 / 0, exit 0, 0.1 s | 7 / 0 / 0, exit 0, 0.1 s | 7 / 0 / 0, exit 0, 0.5 s |
| `tournament-tracking-0370m5.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 16.9 s | 3 / 0 / 0, exit 0, 17.6 s | 3 / 0 / 0, exit 0, 17.9 s |
| `tournament-ui-0370m5.test.cjs` | tournament-structure | 1 / 0 / 0, exit 0, 1 s | 1 / 0 / 0, exit 0, 0.9 s | 0 / 0 / 1, exit 0, 0.5 s |
| `ui.test.cjs` | none | 0 / 0 / 1, exit 0, 0.2 s | 0 / 0 / 1, exit 0, 0.2 s | - |
| `ui-logic.test.cjs` | engine | 1 / 0 / 0, exit 0, 0.1 s | 1 / 0 / 0, exit 0, 0.1 s | 1 / 0 / 0, exit 0, 0.5 s |
| `version-0370m66.test.cjs` | none | 6 / 0 / 0, exit 0, 0.1 s | 6 / 0 / 0, exit 0, 0.1 s | - |
| `video-replay-026.test.cjs` | engine, hand-ledger | 7 / 0 / 0, exit 0, 7.1 s | 7 / 0 / 0, exit 0, 7.4 s | 1 / 0 / 6, exit 0, 0.5 s |
| `vision.test.cjs` | none | 5 / 0 / 0, exit 0, 0.1 s | 5 / 0 / 0, exit 0, 0.1 s | - |
| `vision-024.test.cjs` | engine, hand-ledger | 11 / 0 / 0, exit 0, 36.6 s | 11 / 0 / 0, exit 0, 35.8 s | 10 / 0 / 1, exit 0, 3.7 s |
| `vision-ocr.test.cjs` | engine, hand-ledger | 10 / 0 / 0, exit 0, 8.6 s | 10 / 0 / 0, exit 0, 9.7 s | 10 / 0 / 0, exit 0, 9.3 s |
| `wgc-027.test.cjs` | engine | 6 / 0 / 2, exit 0, 0.1 s | 6 / 0 / 2, exit 0, 0.1 s | 6 / 0 / 2, exit 0, 0.5 s |
| `wgc-028.test.cjs` | engine | 6 / 0 / 0, exit 0, 0.2 s | 6 / 0 / 0, exit 0, 0.2 s | 6 / 0 / 0, exit 0, 0.5 s |
| `windows-025.test.cjs` | none | 3 / 0 / 1, exit 0, 0.1 s | 3 / 0 / 1, exit 0, 0.1 s | - |
| `windows-findings-0362m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 7 / 0 / 0, exit 0, 9 s | 7 / 0 / 0, exit 0, 8.8 s | 7 / 0 / 0, exit 0, 8.8 s |
| `windows-release.test.cjs` | none | 6 / 0 / 1, exit 0, 0.2 s | 6 / 0 / 1, exit 0, 0.2 s | - |
| `windows-repairs-028.test.cjs` | none | 7 / 0 / 13, exit 0, 0.1 s | 7 / 0 / 13, exit 0, 0.1 s | - |
| `workbench-6max-0370m2.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-tournament, tournament-structure | 3 / 0 / 0, exit 0, 33.4 s | 3 / 0 / 0, exit 0, 33 s | - |
| `workbench-cash-0370m3.test.cjs` | engine, game-format, hand-ledger, position-map, sim-audit, sim-cash, sim-tournament, tournament-structure | 7 / 0 / 0, exit 0, 91.9 s | 7 / 0 / 0, exit 0, 93.5 s | 7 / 0 / 0, exit 0, 94 s |
| `worker.test.cjs` | engine | 11 / 0 / 0, exit 0, 1.1 s | 11 / 0 / 0, exit 0, 1.1 s | - |
| `workloads.test.cjs` | engine | 22 / 0 / 0, exit 0, 0.4 s | 22 / 0 / 0, exit 0, 0.4 s | - |
| `workspace.test.cjs` | engine | 18 / 0 / 0, exit 0, 0.7 s | 18 / 0 / 0, exit 0, 0.7 s | - |
| **Total** |  | **1975 / 0 / 179**, 243 of 243 files, 2627 s | **1975 / 0 / 179**, 243 of 243 files, 2636 s | **656 / 0 / 30**, 77 of 77 files, 773 s |

175 of these 243 files run at least one of these modules.

Test files in which every single test ended the same way with the 6.6 modules and with the modules of the app: 243 of 243.

### Failed tests

None.

### Skipped tests (a skipped test did not run: it is not a pass)

| Test file | Test | Reason given by the test | Run |
| --- | --- | --- | --- |
| `abstraction-0370m66.test.cjs` | M6.6 H abstraction REAL 5.37: river-bet decision 13, hu.memMiB 200, abstractUpstreamWhenOverMemory on -> approximate-abstracted (about 30-45 s, 2 threads) | EIGHTMAX_M66_MWCLI_537 (a Linux 5.37 mwcli) not set | 6.6; App |
| `analysis-service-0370m64.test.cjs` | real mwcli: a small native job through the service | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `analyzer-0370m64.test.cjs` | real mwcli: native calculation of the first-integration decision, cache hit, bit-identical recomputation | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `analyzer-0370m64.test.cjs` | real mwcli: cancel stops the training at once; the time limit ends it; no work folder is left | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `capture-029.test.cjs` | host keeps ONE helper session per window: newest frame served, unchanged content marked not fresh, sessions end and leave no process | Mono not installed | 6.6; App; App, Wine |
| `convergence.test.cjs` | heads-up exact convergence falls with training and reports exploitability | (none given) | 6.6; App |
| `convergence.test.cjs` | three-seat exact check reports per-seat gains and keeps training below an unmet target | (none given) | 6.6; App |
| `convergence.test.cjs` | auto falls back to a lower bound on trees too large for exact and never claims convergence | (none given) | 6.6; App |
| `convergence.test.cjs` | a check that cannot run is reported as unavailable without failing the study | (none given) | 6.6; App |
| `convergence.test.cjs` | training continues past the former 50,000-update cap through chunked checkpoints | (none given) | 6.6; App |
| `convergence.test.cjs` | tampered or inconsistent convergence blocks are refused | (none given) | 6.6; App |
| `convergence.test.cjs` | dashboard exports convergence controls, shows the verdict on import and keeps it in workspace backups | (none given) | 6.6; App |
| `convergence-0370m65.test.cjs` | M6.5 Q convergence: reference games through the real mwcli - engine exact best response == independent best response; convergence with the budget | no Linux mwcli (set EIGHTMAX_M65_MWCLI or EIGHTMAX_M64_MWCLI) | 6.6; App |
| `convergence-0370m65.test.cjs` | M6.5 Q convergence: a multiway cell - sampled deviation gain labelled as a lower bound, classes per budget | no Linux mwcli | 6.6; App |
| `convergence-0370m65.test.cjs` | M6.5 Q convergence: river reference games through the heads-up DCFR solver | no heads-up DCFR program with the design 7.1 verbs (set EIGHTMAX_M65_HU) | 6.6; App |
| `cpu-checkpoints.test.cjs` | exported CPU state also resumes through the independent native engine at the same policy | (none given) | 6.6; App |
| `decisions62-0370m65.test.cjs` | M6.5 C 62: REAL 5.36 - one preflop-rooted entry at 100,000 deals (1 thread, 2048 MiB) | EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 mwcli) not set | 6.6; App |
| `endurance-0370m65.test.cjs` | M6.5 endurance: a REAL 2-minute run (Linux mwcli): every job kind as expected, no orphan, no temp file, trend rules recorded only | needs Linux and EIGHTMAX_M64_MWCLI = the pinned 5.35 Linux mwcli (or EIGHTMAX_M65_MWCLI with a matching EIGHTMAX_M65_MWCLI_SHA256) | 6.6; App |
| `endurance-0370m65.test.cjs` | M6.5 endurance (fix E-3): a KILLED harness leaves no process and no temp folder (the service watchdog cancels, stops and removes it) | needs Linux and EIGHTMAX_M64_MWCLI = the pinned 5.35 Linux mwcli (or EIGHTMAX_M65_MWCLI with a matching EIGHTMAX_M65_MWCLI_SHA256) | 6.6; App |
| `endurance-0370m65.test.cjs` | M6.5 endurance (fix E-4): Ctrl+C (SIGINT to the foreground process group) is a graceful stop: the service is not hit, the end check runs | needs Linux and EIGHTMAX_M64_MWCLI = the pinned 5.35 Linux mwcli (or EIGHTMAX_M65_MWCLI with a matching EIGHTMAX_M65_MWCLI_SHA256) | 6.6; App |
| `endurance-0370m66.test.cjs` | M6.6 endurance REAL: the 9 new kinds, one after another, with their expected outcomes; no orphan, no temp file; engine-switch SKIPPED without a second engine | needs Linux and EIGHTMAX_M65_MWCLI with a matching EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 or later Linux mwcli with capabilities.huSolver) | 6.6; App |
| `engine-inspector-0370m4.test.cjs` | a real unpacked EightMax 5.25 release folder (EIGHTMAX_525_DIR) is verified by static inspection | EIGHTMAX_525_DIR does not name an unpacked 5.25 release folder here (the release is not part of the Workbench package) | 6.6; App |
| `engine-manager-0370m65.test.cjs` | M6.5 integration: a real training through the manager (5.35 Linux mwcli as a trusted linux-x64 engine and as the dev override) | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 (28c32ebe60e1...) | 6.6; App |
| `engine-manager-0370m65.test.cjs` | M6.5 integration 5.36: a trusted 5.36 engine (--capabilities); --ranges = the --node fallback bit for bit; the 5.35 numbers | EIGHTMAX_M65_MWCLI is not set to a Linux 5.36 mwcli | 6.6; App |
| `engine-manifest-537-0370m66.test.cjs` | M6.6 H P1: a REAL 5.37 Linux mwcli (temporary copy) gives the committed Linux manifest byte for byte | set EIGHTMAX_M66_MWCLI_537 to a Linux 5.37 mwcli | 6.6; App |
| `engines-537-0370m66.test.cjs` | M6.6 R-W1 REAL Linux 5.36 + 5.37 (temporary copies): default 5.37 verified by --build-id and --capabilities; 5.36 selected refuses averageThenCurrent before training | EIGHTMAX_M66_MWCLI_537 is not the Linux mwcli of the final 5.37 build (f2ba4d200cd1...) | 6.6; App |
| `engines-537-0370m66.test.cjs` | M6.6 R-W1 REAL Windows: the bundled 5.37 verifies (build, --capabilities 1.2.0) and is the default; the launcher identity names it; 5.36 selectable | Windows only: the bundled programs are windows-x64 | 6.6; App |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV REAL 5.37: the linked flop decision first-in-CO action 8 with policy auto = averageThenCurrent (2 threads, 20,000 deals per stage): shares recorded, runs never pooled | EIGHTMAX_M66_MWCLI_537 (a Linux 5.37 mwcli) not set | 6.6; App; App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): auto = averageThenCurrent; stage 1 FAIL -> second run 87,292 samples seed 8 PASS, judged alone; fallbackByAction everywhere | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): two identical analyses give the identical STABLE result (EV run times and output hashes are measurements) | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): the engine maximum below the needed N -> no second run, ev-ci95 FAIL records the needed N | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.37): a failed or partial second run -> the stage-1 FAIL stands | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked (fake 5.36 profile): auto = average (labelled), cap 2,000,000; explicit averageThenCurrent refused before any engine run | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `ev-two-stage-0370m66.test.cjs` | M6.6 Q EV linked: evTwoStage false and evPolicy average = the 6.5 one-run EV (the recorded 6.5 request bytes replay on fake-mw-chain.sh) | the fake engine is a /bin/sh wrapper (Linux CI) | App, Wine |
| `first-integration-0370m64.test.cjs` | real mwcli: the first integration test at the committed settings - Workbench == standalone == committed, bit for bit | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `host-slots-0370m62.test.cjs` | M6.2 desktop host: the sources compile with Mono at C\# 5 (cross-compilation only: NOT Windows execution) | Mono mcs not installed | 6.6; App |
| `host-slots-0370m62.test.cjs` | M6.2 desktop host (Mono): with all eight slots held, a request is refused host-busy and the refusal logs the eight holders; the counters are reported | Mono not installed | 6.6; App |
| `http-029.test.cjs` | every corpus request gets its expected status and structured code from the real host | Mono not installed | 6.6; App |
| `hu-cfg-export-0370m66.test.cjs` | M6.6 P hu-cfg-export REAL 5.36: one cell exported again gives the same cfg bytes as the evidence and passes every check | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `input-driver-035.test.cjs` | driver: wrong token is refused and the process ends; commands before hello are refused | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-035.test.cjs` | driver: input needs arming, a registered window and an executable-bound authorization | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-035.test.cjs` | driver: smooth movement follows the minimum-jerk plan, respects limits and ends exactly on target | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-035.test.cjs` | driver: move-click lands one click inside the region; stale layout, outside region and covering windows are refused | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-035.test.cjs` | driver: exact wager entry clears, types key by key and verifies; non-numeric text is refused | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-035.test.cjs` | driver: cancel stops a movement mid-way; nothing moves afterwards; emergency stop latches until reset | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-035.test.cjs` | driver: a person moving the mouse makes automation yield until an explicit resume; the queue is bounded | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: capabilities name the per-process guard, the input drain, phase timings and the inline queries | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: clickGuard "process" spaces clicks into the same process only; default and "global" space any two clicks (Milestone 3.2) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: drain confirms the target processed the click; phases are ordered; an unconfirmed drain keeps the global spacing for the next click | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: window-info is answered while another operation moves the cursor; queued:true waits behind it (Milestone 3.2) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: raiseWait "poll" raises a covered target window and clicks as soon as it is on top (the default keeps the fixed 30 ms wait) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: pressGuard - a target window that closes at the instant of the press: the press reaches the window beneath, is released OFF its control (no click there) and is reported press-misdirected; the Milestone 3.2 sequence clicks the other table | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: pressGuard on an ordinary click changes nothing but the reply (press seen, target under the cursor) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: capture barrier - the reply waits until the clicked control released the mouse capture (its thread processed the release; a busy table), bounded at 600 ms | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-driver-0362m40.test.cjs` | M4.0 driver: a straight move whose middle step lands exactly on .5 commands the pixels of the plan | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-safety-0370m6.test.cjs` | M6 driver: a window that covers the target at the instant before the press - the interlock refuses, nothing is pressed anywhere | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-safety-0370m6.test.cjs` | M6 driver: mouse-down and the second press of an authorised double-click go through the same interlock | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-safety-0370m6.test.cjs` | M6 driver: only the bundled simulator can be registered - another program is refused even with a matching authorisation record | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-safety-0370m6.test.cjs` | M6 driver: an emergency stop before the press is reported as pressed:false and the Workbench classifies it as no input sent | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `input-safety-0370m6.test.cjs` | M6 driver: reset-estop right after an emergency-stop reply is never refused as busy (reply sent after the operation is cleared) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `library-routing-0361.test.cjs` | native engine probe reports actual startup failure on non-Windows | (none given) | App, Wine |
| `linked-analysis-0370m65.test.cjs` | M6.5 T linked: REAL 5.35 linked preflop -> flop (ranges by --node per seat) | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `linked-analysis-0370m65.test.cjs` | M6.5 T linked: REAL 5.36 linked preflop -> flop (ranges by --ranges) | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 mwcli (absolute path) | 6.6; App |
| `linked-analysis-0370m65.test.cjs` | M6.5 T linked: 5.35 (--node) and 5.36 (--ranges) give the same stage-0 state and identical range weights | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `linked-analysis-0370m65.test.cjs` | M6.5 T linked: REAL heads-up turn with the MCCFR fallback: insufficiently-trained (range fallback), then the labelled override | neither EIGHTMAX_M64_MWCLI (pinned 5.35) nor EIGHTMAX_M65_MWCLI (5.36) is set | 6.6; App |
| `linked-analysis-0370m65.test.cjs` | M6.5 T linked: REAL 5.36 with capabilities.huSolver: huFallback mw-mccfr is not taken, the heads-up turn goes to DCFR (no mw-route-for-heads-up) | no EightMax 5.36 mwcli that lists capabilities.huSolver (the S2 verbs) is set in EIGHTMAX_M65_MWCLI | 6.6; App |
| `linked-analysis-0370m65.test.cjs` | M6.5 T linked: REAL heads-up DCFR (--hu-solve / --hu-node) linked preflop -> flop | no EightMax 5.36 mwcli that lists capabilities.huSolver (the S2 verbs) is set in EIGHTMAX_M65_MWCLI | 6.6; App |
| `linked-quality-0370m65.test.cjs` | M6.5 C quality: REAL 5.36 preflop at 20,000 deals: a failed one-run check is a warning under record and withholds the result under enforce | EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 mwcli) not set | 6.6; App |
| `multiway-033.test.cjs` | NashConv correctness: independent evaluator == native engine exact best response on a trained 3-player river study | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `mwcli-bridge-0370m64.test.cjs` | M6.4 bridge (real mwcli): build id, AKQ river 100k deals, node (KhKd facing all-in ~ 1/2 call), exact EV bits, exact gain | no runnable EightMax 5.35 mwcli here (No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)) | 6.6; App |
| `mwcli-bridge-0370m64.test.cjs` | M6.4 bridge (real mwcli): thread-count invariance (1 vs 2) and resume equality (50k + 50k == 100k) | no runnable EightMax 5.35 mwcli here (No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)) | 6.6; App |
| `mwcli-bridge-0370m64.test.cjs` | M6.4 bridge (real mwcli): streams "deal" batches of 8 - ITER = deals / 8, the state is identical with 1 and 2 threads (16000 deals) | no runnable EightMax 5.35 mwcli here (No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)) | 6.6; App |
| `mwcli-bridge-0370m64.test.cjs` | M6.4 bridge (real mwcli): cancellation and timeout stop a long training (10M deals) - no state, no process, no work dir | no runnable EightMax 5.35 mwcli here (No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)) | 6.6; App |
| `mwcli-bridge-0370m64.test.cjs` | M6.4 bridge (real mwcli): engine refusals map to codes (path not in the tree, missing input checkpoint, missing state) | no runnable EightMax 5.35 mwcli here (No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)) | 6.6; App |
| `native-archive.test.cjs` | a disk-saved native checkpoint reopens without mutation and explicitly resumes to matching policies | (none given) | 6.6; App |
| `native-archive.test.cjs` | sequential Linux native studies save distinct root/reviewed results accepted by archive readers | (none given) | 6.6; App |
| `native-management.test.cjs` | native checkpoint chunks/resume reproduce uninterrupted root policies and cumulative targets | (none given) | 6.6; App |
| `native-management.test.cjs` | native restore rejects an incompatible study without modifying the last completed checkpoint | (none given) | 6.6; App |
| `native-reviewed.test.cjs` | native chunked continuation preserves the non-root policy and full reviewed exchange | (none given) | 6.6; App |
| `native-reviewed.test.cjs` | native multi-street exchange retains exact history and excludes new-board blocked hands | (none given) | 6.6; App |
| `native-reviewed.test.cjs` | native linked preflop 2/6/8-seat roots reach the same reviewed flop actor | (none given) | 6.6; App |
| `native-reviewed.test.cjs` | native exchange preserves tiny explicit input weights instead of rounded printed weights | (none given) | 6.6; App |
| `netfx-029.test.cjs` | desktop/bin/EightMaxWorkbench.exe references no String.Split overload that .NET Framework 4.8 lacks | monodis (Mono) not installed | 6.6; App |
| `netfx-029.test.cjs` | desktop/bin/EightMaxCapture.exe references no String.Split overload that .NET Framework 4.8 lacks | monodis (Mono) not installed | 6.6; App |
| `performance-0370m65.test.cjs` | M6.5 M: real thread sweep (5.36, and 5.35 when given): threads 1 and 2, same state at every thread count and repeat, continuation, reference game | needs EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli) | 6.6; App |
| `performance-0370m65.test.cjs` | M6.5 M: real memory benchmark (small): deals ladder, a stop at the limit, heads-up river estimate against the measured peak | needs EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli) | 6.6; App |
| `performance-0370m65.test.cjs` | M6.5 M: real GPU bench without a GPU: CPU paths agree (CPU, JavaScript, recorded exact-hu bits), CPU-only training works, CUDA reported NOT RUN | needs EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli) | 6.6; App |
| `precompute-030.test.cjs` | persistent queue: a job interrupted mid-training resumes from its checkpoint after a restart (native engine) | native engine (EIGHTMAX_TEST_CLI) required for checkpointed training | 6.6; App |
| `precompute-030.test.cjs` | native training is deterministic for a given identity (repeated-seed reproducibility) | native engine required | 6.6; App |
| `precompute-030.test.cjs` | simulator: a Study Mode pass fills the library; the Decision Mode replay of the same seeded hands trains nothing and is answered entirely from the library | native engine required (linked preflop study) | 6.6; App |
| `preflop-032.test.cjs` | shared preflop snapshot answers every stored preflop row bit-for-bit like the lazy native reader | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-032.test.cjs` | native checkpoint determinism: continuing 10k -> 20k equals a straight 20k run (Continue Training resumes, never restarts) | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-032.test.cjs` | multiple seeds give different reproducible studies of the same game; each has its own fingerprint | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-032.test.cjs` | information-set coverage: exact counts agree with the state, per-position figures, missing branches listed by reach, incomplete flagged | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-032.test.cjs` | shared memory: worker threads read ONE SharedArrayBuffer (no copy) and answer identically; a crashed worker is replaced with the same snapshot | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-032.test.cjs` | snapshot corruption and identity: a flipped byte is refused on load; a different study is refused by fingerprint | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-032.test.cjs` | first-in nodes of all eight positions, and a sampled one-decision deviation gain with a 95% interval (lower-bound estimate) | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `preflop-033.test.cjs` | state anatomy and compact reader: Mode A has postflop rows in single-row contexts, Mode B none; class keys read back as 169 classes | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `preflop-033.test.cjs` | checkpoint continuation of a compact (class-keyed) study is bit-identical to an uninterrupted run; keyed states pass CRC verification and corruption is detected | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `preflop-033.test.cjs` | memory budget enforcement: a compact study is refused or stopped at its native budget, never silently reported complete | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `preflop-033.test.cjs` | class-keyed shared preflop snapshot (format 2): answers every combination with its class row, verifies its checksum, is labelled approximate in decisions | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `press-trace-0370m61.test.cjs` | M6.1 press trace: a click on a covered table records the raise, the hit checks and the GUI-thread state around the press | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `press-trace-0370m61.test.cjs` | M6.1 raise settle: a raised window that did not process the raise is refused BEFORE any input (raise-unsettled, nothing pressed); without the field the Milestone 6 behaviour is unchanged | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `python-detect-0370m65.test.cjs` | M6.5 R: the standalone run FAILS (exit 1) with an installed but unusable Python (Python 2); --spec-from committed is the explicit opt-in | EIGHTMAX_M64_MWCLI (Linux build of the EightMax 5.35 mwcli) not set: NOT RUN | 6.6; App |
| `python-detect-0370m65.test.cjs` | M6.5 R: the standalone run with a Python launcher that answers "No installed Python found!" (exit 112) uses the committed reference and passes | EIGHTMAX_M64_MWCLI (Linux build of the EightMax 5.35 mwcli) not set: NOT RUN | 6.6; App |
| `quality-031.test.cjs` | precompute queue: quality-targeted jobs store quality; Continue Training refines from the stored identity | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `quality-031.test.cjs` | native checkpoint continuation: adaptive training resumes from a kept checkpoint instead of starting again | native engine (EIGHTMAX_TEST_CLI) required | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 capabilities: raise modes, stability check, raise before move, activation trace and the driver threads are advertised (build 0.37.0-m6.2) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raise mode await: one call, then the driver waits for the activation (no fallback); the Milestone 6.1 fallback record is unchanged without the field | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raise mode await: a window that is not activated within raiseAwaitMs is refused BEFORE ANY INPUT (raise-unsettled, pressed:false) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raiseStableMs: the activation leaving the raised target before the press refuses the press before input; without the field the click proceeds | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 activation lost during the hold: the press no window received is reported with the windows at the point; one press, never repeated | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raiseBeforeMove: a covered target is raised before the pointer moves (Milestone 6.1 order without the field) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raiseRearrive: a press right after a raise at the point is lost under stale routing without the re-arrival (the round-3 model), and reaches the target with it | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raiseRearrive: no free adjacent point inside the control refuses the press BEFORE ANY INPUT (raise-unsettled, pressed:false, never repeated) | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 raiseBeforeMove under stale routing: the pointer moves after the raise, so the press reaches the target without a re-arrival | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 press guard: a press that reaches a control spanning the screen (the desktop under a table that vanished at the press) is reported as it was released, and the driver's own release move is not read as manual input; a real manual move still is | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `raise-modes-0370m62.test.cjs` | M6.2 malformed raise fields are refused before any input | needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux) | 6.6; App |
| `release-031.test.cjs` | range calculator works in a real browser without the desktop host | Playwright not installed | App, Wine |
| `release-033.test.cjs` | strategy-library ranges command runs end to end and writes ranges-latest.json beside the library (0.33 Windows CI regression) | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) | 6.6; App; App, Wine |
| `release-0370m3.test.cjs` | runner: the windows part is reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m4.test.cjs` | runner: the windows part is reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m5.test.cjs` | runner: the windows part is reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m5.test.cjs` | the real-window session tool reports NOT RUN off Windows and never a pass | runs for real on Windows | App, Wine |
| `release-0370m6.test.cjs` | runner: the real-window parts are reported NOT RUN off Windows - never as passed | runs the real windows on Windows | App, Wine |
| `release-0370m66.test.cjs` | M6.6 release tool: the ZIP twice from this tree - byte-identical, every limit, the identity file against the bytes, verify; the evidence-beside archive | NOT RUN: this is an extracted release ZIP (its evidence-beside files are not here); the ZIP is built from the development or assembled tree | 6.6; App |
| `release-0370m66.test.cjs` | M6.6 release tool: the combined standalone package - layout, the same Workbench entries, the 5.37 documents; refused when a named document is missing | NOT RUN: this is an extracted release ZIP; the combined package is built from the development or assembled tree | 6.6; App |
| `release-consistency.test.cjs` | standalone START.html is exactly what tools/build.py produces from the sources | NOT RUN: no Python 3 on this machine (tools/build.py runs on the build machine; this check runs in the development suite and the dev CI) | App, Wine |
| `reviewed-study.test.cjs` | mapped non-root policies match the separate native engine at the same action path | (none given) | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 runner: a test FILE that stopped without reporting its tests is named with its exit code (Windows CI run 1 shape) | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario D: the host starts -> a complete standalone report (12 operations, input driver, shutdown, port released) | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario E: the host cannot start -> the failure names the step and the host error; report and ZIP exist | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario F: the start-up script stops responding -> time-out at the exact step, its processes stopped, report produced | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario G: a PowerShell exception keeps type, message, script, line, stack and phase; dependent phases are SKIPPED, not passed | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario H: a test fails midway -> completed checks stay saved, the failed check is identified, the run continues | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario I: the runner is killed -> its checkpoint survives; it is detected and packaged INTERRUPTED without inventing results | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario J: a missing dependency gives a clear environment failure (exit 3) and a complete report | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario L: repeated runs use separate folders and do not interfere | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario M: application and results folders with spaces, parentheses and non-ASCII characters | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario N: the standalone start-up diagnostic runs by itself (no earlier phase or run needed) and reports every case | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1 scenario O: the operator's incomplete Milestone 3 run is packaged without running a test; nothing found -> exit 6 | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1: a results folder inside the application folder is refused (except test-results); the fallback is reported | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1: a results folder that cannot be created or written gives a clear note and the safe default is used | pwsh not installed | 6.6; App |
| `runner-0362m31.test.cjs` | M3.1: option D also packages a run whose status file is partial or from an older runner (missing fields are added, nothing invented) | pwsh not installed | 6.6; App |
| `solver.test.cjs` | native CLI root policies match the browser reference on three real studies | (none given) | 6.6; App |
| `solver-analysis-ui-0370m64.test.cjs` | real mwcli through the service: a small native calculation from the section (state SHA-256 as committed), another one cancelled | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `solver-analysis-ui-0370m65.test.cjs` | M6.5 U real engines in the browser (3840 x 2160 at 125 %): engines, hardware, pause / resume, result, linked stages, heads-up (by capabilities), store, select / roll back, compare, cancel, export | needs EIGHTMAX_M64_MWCLI (pinned Linux 5.35 mwcli) and EIGHTMAX_M65_MWCLI_536 / EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli) | 6.6; App; App, Wine |
| `solver-analysis-ui-0370m65.test.cjs` | M6.5 U endpoints (fake engines): token, compatibility with a rejected engine, hardware and GPU, run checks, heads-up DCFR refusal, one run at a time | the fake engines are /bin/sh scripts (Linux) | App, Wine |
| `solver-analysis-ui-0370m65.test.cjs` | M6.5 U one engine run at a time (fake engine whose training never ends): 409 for analyze, select, rollback, runs and hardware in both directions | the fake engines are /bin/sh scripts (Linux) | App, Wine |
| `solver-analysis-ui-0370m66.test.cjs` | M6.6 U browser with the REAL 5.37 engine (3840 x 2160 at 125 %): training ETA, pause / resume / cancel, linked result with EV judged, rates, convergence, explanations; database; report | needs EIGHTMAX_M66_MWCLI_537 (Linux 5.37 mwcli) | 6.6; App |
| `solver-coverage-0370m64.test.cjs` | real mwcli: two small native cells end to end, every result checked by the decision validator; an untrained (exactly uniform) row is refused, not shown | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `solver-coverage-0370m65.test.cjs` | M6.5 C 134: REAL 5.36 - one preflop cell at the 6.4 settings (20,000 deals, 1 thread, 1024 MiB) | EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 mwcli) not set | 6.6; App |
| `solver-faults-0370m64.test.cjs` | fault program-modified-real-copy: a copy of the real Linux mwcli with one byte changed | needs the real EightMax 5.35 program (EIGHTMAX_M64_MWCLI set to the pinned Linux mwcli build, or the bundled mwcli.exe on Windows) | 6.6; App |
| `solver-faults-0370m64.test.cjs` | fault real-timeout: the real mwcli training 2,000,000 deals (the service maximum) with an analysis time limit of 4 s | needs the real EightMax 5.35 program (EIGHTMAX_M64_MWCLI set to the pinned Linux mwcli build, or the bundled mwcli.exe on Windows) | 6.6; App |
| `solver-faults-0370m64.test.cjs` | fault real-cancel: the real mwcli training 2,000,000 deals (the service maximum), cancelled after 1.5 s (service: POST cancel) | needs the real EightMax 5.35 program (EIGHTMAX_M64_MWCLI set to the pinned Linux mwcli build, or the bundled mwcli.exe on Windows) | 6.6; App |
| `solver-identity-0370m64.test.cjs` | M6.4 identity (real mwcli): the located 5.35 mwcli passes hash + build id; a one-byte-changed copy is refused | no runnable EightMax 5.35 mwcli here (No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)) | 6.6; App |
| `solver-translate-0370m64.test.cjs` | REAL mwcli (small budgets): the quick scenarios and every first-integration decision reach the recorded line exactly | no real mwcli: No runnable EightMax 5.35 mwcli on linux: the bundled mwcli.exe is a Windows program; set EIGHTMAX_M64_MWCLI to a Linux mwcli built from the 5.35 source (SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58) | 6.6; App |
| `solver-translate-0370m65.test.cjs` | M6.5 T: REAL 5.35 flop-rooted MCCFR runs: the hero node is the recorded decision and the hero row is found | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `solver-tree.test.cjs` | native EightMax CLI trains an on-demand postflop study off-thread and the JS reader returns the same kind of answer | native CLI (EIGHTMAX_TEST_CLI) not available: native postflop training not verified in this run | 6.6; App |
| `start-desktop-0362m3.test.cjs` | M3 fallback source set compiles with the launcher options (Mono, .NET Framework 4.8 API); the Milestone 2 set does not | needs Mono (mcs) with the 4.8 reference assemblies | 6.6; App |
| `strategy-memory-026.test.cjs` | lazy store matches a full JavaScript import exactly, stays inside its cache bound and evicts | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-memory-026.test.cjs` | corrupt, truncated, trailing-data, wrong-magic and header-damaged states are refused with a code | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-memory-026.test.cjs` | memory exhaustion: a tiny budget stops as memory-limited (not complete); resuming at a larger budget reproduces the uninterrupted study byte for byte | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-memory-026.test.cjs` | ensureStudy: escalates a memory-limited study to the next permitted budget, reuses the cached result, refuses an unsafe budget | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-memory-026.test.cjs` | interrupted training leaves the previous state intact and no temporary files; a failed final write is reported and cleaned up | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-memory-026.test.cjs` | native training is deterministic: two runs of the same study have identical bytes | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-memory-026.test.cjs` | 0.25 synchronous trainer now refuses a truncated study instead of using it as if complete | native EightMax engine not available (set EIGHTMAX_TEST_CLI) | 6.6; App |
| `strategy-store-0370m65.test.cjs` | M6.5 P REAL 5.36: saved state bytes of chunked, paused + resumed, store-resumed and 2-thread-resumed runs == uninterrupted (shared and deal streams) | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m65.test.cjs` | M6.5 P REAL 5.36: interrupted recovery with the real mwcli (training process killed mid-chunk) == uninterrupted | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m65.test.cjs` | M6.5 P REAL 5.36: cancel kills mwcli mid-chunk and removes the partial state | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m65.test.cjs` | M6.5 P REAL 5.35 + 5.36: a 5.35 state is reused by 5.36 (resultCompatibleWith); a 5.36 entry is refused by 5.35 (incompatible build); 5.36 continues a 5.35 checkpoint == 5.35 uninterrupted | EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 | 6.6; App |
| `strategy-store-0370m65.test.cjs` | M6.5 P REAL 5.36: linked analysis with opts.store - stages stored, reused (stable result identical) and resumed to a larger budget (== fresh training) | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m66.test.cjs` | M6.6 P REAL 5.36: chunked, paused + resumed, store-continued and killed + recovered == uninterrupted (state bytes) | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m66.test.cjs` | M6.6 P REAL 5.37: chunked, paused + resumed, store-continued and killed + recovered == uninterrupted (state bytes) | EIGHTMAX_M66_MWCLI_537 is not set to an EightMax 5.37 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m66.test.cjs` | M6.6 P REAL 5.36 + 5.37: a 5.36 run continued by 5.37 == 5.36 uninterrupted, stored with both builds; 5.36 cannot continue a 5.37 run (refused) | EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path) | 6.6; App |
| `strategy-store-0370m66.test.cjs` | M6.6 P REAL Windows: the bundled 5.37, 5.36, 5.35 and 5.1 rollback engines - chunked, paused + resumed, store-continued, killed + recovered == uninterrupted | the bundled Windows engines (5.37, 5.36, 5.35, 5.1 rollback) run on Windows only (Windows CI) | 6.6; App |
| `tournament-ui-0370m5.test.cjs` | Tournament structure and ICM: presets, levels, payouts, preset files, ICM equities; offline | needs Playwright and START.html | App, Wine |
| `ui.test.cjs` | browser UI smoke test | Playwright/Chromium not available here (needs require("playwright") and /usr/bin/chromium) | 6.6; App |
| `video-replay-026.test.cjs` | probe reports size, codec and duration; a missing or non-video file is refused with a code | FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH) | App, Wine |
| `video-replay-026.test.cjs` | lossless replay returns exactly the encoded pixels, with timestamps on the requested interval and unique frame ids | FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH) | App, Wine |
| `video-replay-026.test.cjs` | frame interval selects frames: 2 s steps return every fourth frame at the right timestamps; range and maxFrames bound the replay | FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH) | App, Wine |
| `video-replay-026.test.cjs` | pause holds the replay without losing or repeating frames; resume continues; seek jumps and keeps frame ids increasing | FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH) | App, Wine |
| `video-replay-026.test.cjs` | recognition from video: lossless frames are read, any rejection is explicit, and false acceptances are counted separately (H.264 reported apart) | FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH) | App, Wine |
| `video-replay-026.test.cjs` | a corrupted video is reported, not silently treated as empty | FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH) | App, Wine |
| `vision-024.test.cjs` | REAL BROWSER RASTERISATION (Chromium): calibrate on labelled screenshots, read held-out play at several device pixel ratios, zero false acceptances | Chromium/Playwright is not installed here: browser-render recognition not measured in this run | App, Wine |
| `wgc-027.test.cjs` | the helper source compiles for win-x64 (cross-compiled; needs the .NET 8 SDK) | .NET SDK not installed: WGC compilation NOT verified in this run | 6.6; App; App, Wine |
| `wgc-027.test.cjs` | the PNG writer used by the helper is bit-exact (CRC-32 and every pixel verified here) | .NET SDK not installed | 6.6; App; App, Wine |
| `windows-025.test.cjs` | rebuilt Windows executables carry their component versions (host 0.37.0, capture 0.35.0) and are x64 PE32+; their sources compile with Mono at C\# 5 (cross-compilation only: NOT Windows execution) | Mono mcs not installed | 6.6; App |
| `windows-release.test.cjs` | C\# sources compile (Mono mcs, x64): host + capture service and the stand-alone capture tool | Mono mcs not installed: C\# compilation NOT verified in this run | 6.6; App |
| `windows-repairs-028.test.cjs` | all .NET Framework sources compile with Mono at C\# 5 (cross-compilation only: NOT Windows execution) | Mono mcs not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | protocol: HttpWebRequest POST with body is no longer refused as "framing"; every refusal has a code | Mono not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | capture self-test runs all stages to completion: create, capture, verify, resize, minimise, restore, close -> target-lost | Mono not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | capture self-test: an exception in a stage is recorded with its stage name and exit code 4 (no crash, result file written) | Mono not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | WinForms runtime confirms the 0.26 mechanism: Form.Handle after Close() of a shown form throws ObjectDisposedException | Mono not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | host: authenticated shutdown ends the message loop by itself (no forced kill, no watchdog) in idle, after-error and stalled-connection states | Mono not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | host: work is refused with 503 host-stopping once shutdown starts; double shutdown is harmless | Mono not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | all shipped PowerShell scripts parse (PowerShell 7 parser; Windows PowerShell 5.1 parse is re-checked by RUN-RELEASE-ACCEPTANCE) | pwsh not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | Common.ps1 reporting helpers: exact counts, never-empty messages, stderr captured not thrown, timeouts classified | pwsh not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | Test-Capture.ps1 replaying the 0.26 crash reports the exact failing stage with the crash text (not an empty detail) | pwsh not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | Test-Capture.ps1 with a passing 0.28 tool reports every self-test stage | pwsh not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | Test-Wgc.ps1 reports every WGC self-test stage plus refusals (stub tool; the real helper has not run on Windows) | pwsh not installed | 6.6; App |
| `windows-repairs-028.test.cjs` | results collector: reads the real 0.26 reports, never modifies originals, excludes session files, redacts tokens/names, writes portable ZIP paths | pwsh not installed | 6.6; App |

## Tournament campaign of the release

Command: `node tools/tournament-campaign-0370m5.cjs --per-format 1000`. A script plays complete tournaments with six and with eight seats, and the independent rule check looks at every hand: 2000 tournaments, 41144 hands, 0 problems.

| Run | Exit code | Seconds |
| --- | --- | --- |
| 6.6 | 0 | 17 |
| App | 0 | 17.2 |
| App, Wine | 0 | 12.4 |

| Compared | Values | Of these, numbers | Exactly equal | Largest difference |
| --- | --- | --- | --- | --- |
| Modules of 6.6 and of the app | 120 | 120 | 120 | 0 |
| Modules of the app: Linux and Windows Node.js under Wine | 120 | 120 | 120 | 0 |
| Modules of the app and the totals published with the release | 14 | 14 | 14 | 0 |

## The solver's own validation

The old side of `benchmark.cjs` was answered by the --live538 mode inside EightMax 5.39.

| Check | Build | Exit code | Result |
| --- | --- | --- | --- |
| `check-icm.py` | Linux build | 0 | 143 cases, largest error 5.968558980384842e-13 prize units |
| `check-icm.py` | Windows build, Wine | 0 | 143 cases, largest error 5.968558980384842e-13 prize units |
| `check-pots.cpp` | Linux build | 0 | 12000 settlements, 0 wrong |
| `check-pots.cpp` | Windows build, Wine | 0 | 12000 settlements, 0 wrong |
| `benchmark.cjs` | Linux build | 0 | every check in the script passed; 12 two-player river positions, mean error 5.39 5.6141757909244916e-11 chips, 5.38 0.4707388949494901 chips |
| `benchmark.cjs` | Windows build, Wine | 0 | every check in the script passed; 12 two-player river positions, mean error 5.39 5.6141757909244916e-11 chips, 5.38 0.4707388949494901 chips |
| `benchmark.cjs` | Windows build and Windows Node.js, Wine | 0 | every check in the script passed; 12 two-player river positions, mean error 5.39 5.6141757909244916e-11 chips, 5.38 0.4707388949494901 chips |

### Value by value

Everything the checks printed, except measured times.

| Compared | Values | Of these, numbers | Exactly equal | Largest difference |
| --- | --- | --- | --- | --- |
| Prize money helper: Linux and Windows build | 143 | 143 | 143 | 0 |
| Prize money check: Linux build and released record | 3 | 2 | 3 | 0 |
| Side pot check: Linux and Windows build | 12 | 12 | 12 | 0 |
| Side pot check: Linux build and released record | 12 | 12 | 12 | 0 |
| Benchmark: Linux and Windows build | 928 | 603 | 928 | 0 |
| Benchmark: Windows build started by Linux Node.js and by Windows Node.js | 928 | 603 | 928 | 0 |
| Benchmark: Linux build and released record | 912 | 603 | 912 | 0 |
| Benchmark: Windows build and released record | 912 | 603 | 912 | 0 |

## The same decisions asked of both builds

|  |  |
| --- | --- |
| Decisions | 400 (preflop 100, flop 100, turn 100, river 100) |
| Players still in the hand | 2 players: 35, 3 players: 53, 4 players: 61, 5 players: 66, 6 players: 88, 7 players: 47, 8 players: 50 |
| Valued as | chips 134, top3 133, winner 133 |
| Raising | allowed 330, not allowed 70 |
| Answers | call 44, fold 108, raise 113, check 135 |
| Deals counted | 16384: 329, 32768: 58, exact: 13 |
| Answers refused by the app's own check | 0 |
| Middle time, Linux build | 26.6 ms in the solver, 29.8 ms for the whole process |
| Middle time, Windows build, Wine | 29.8 ms in the solver, 2443.4 ms for the whole process |

| Compared | Values | Of these, numbers | Exactly equal | Largest difference |
| --- | --- | --- | --- | --- |
| Linux and Windows build | 10093 | 6062 | 10093 | 0 |

## Tests of the 6.10 preview, unchanged

Its modules are the same bytes as in the app; its Node.js is the pinned one.

| Test | Linux Node.js | Its own Windows Node.js, Wine | Linux Node.js, Chromium in the place of Edge, solver under Wine |
| --- | --- | --- | --- |
| `m610/test.cjs` | passed, exit 0, 0.2 s | passed, exit 0, 1 s | - |
| `m69/contract.cjs` | passed, exit 0, 0.2 s | passed, exit 0, 0.5 s | - |
| `m69/guards.cjs` | passed, exit 0, 0 s | passed, exit 0, 0.3 s | - |
| `m610/acceptance.cjs` | not run | passed, exit 0, 7.5 s | - |
| `m610/browser.cjs` | not run | not run | passed, exit 0, 1.7 s |

## Run again

On a busy computer a part can be disturbed, for example when Wine cannot start a program. What did not end well was run again. All results are kept: the tables above show the last one, and the output of the earlier ones is in the files with `.first` and `.second` in their names.

| Part | Run | Earlier results | What was wrong | Last result |
| --- | --- | --- | --- | --- |
| release-032.test.cjs | modules of the app, Wine | 9 passed, 1 failed, 0 skipped, exit 1 | shared memory scales: 10 worker threads viewing one 96 MB SharedArrayBuffer add far less memory than 10 private copies | 10 passed, 0 failed, 0 skipped, exit 0 |
| decision 57 | Windows build, Wine | exit 1 after 0 s | no answer | a correct answer |
