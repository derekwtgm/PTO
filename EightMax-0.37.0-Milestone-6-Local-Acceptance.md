# EightMax Test Workbench 0.37.0 Milestone 6 local acceptance

Both runs took place on December 6, 2026, on Windows x64 build 26300, with an Intel Core i7-13700F (24 logical processors), 15.8 GiB RAM, and bundled Node v22.23.5. The desktop host reported 3840 × 2160 at 125% scaling. Both runs used Normal mouse speed (1,200 px/s) and scripted decisions in the bundled simulator. The local release ZIP SHA-256 was `28f366cb211f1df545428ad7eebbe7f85bcc8b84ea91664602f9e469cdd43947`, matching the final CI package.

## Local acceptance, option I / Normal

Overall **PASS**, with one real-window scenario warning. The four reported suite groups total 549 passed, 0 failed and 12 skipped. Startup and integrity checks passed. The real-process ownership test recorded 8 passes. The short two-table Windows test ran for about three minutes, confirmed 106 actions (52 and 54), exercised all six fault types, and recorded zero incorrect actions, invalid wagers, misdirected presses, deadline misses or host communication failures.

One release on table 1 produced no click near table 2's minimize/restore fault. The simulator confirmed the action never applied. The harness recorded a rejection and resumed the paused table without repeating the action.

The offline state oracle recorded zero silent contradictions and zero untracked hands whose opening had been read. Its exit 1 reflected 88 persistent stalls under deliberate sparse/gapped sampling. Every-frame and late-frame sampling recorded zero persistent stalls.

## Sustained local acceptance, option H / Normal

Overall **FAIL**, 0 of 4 workloads passed.

| Workload | Runner time | Hands | Confirmed | Result |
| --- | ---: | ---: | ---: | --- |
| Eight-max tournament, 1 table | 602 s | 50 | 317 | A seating contradiction persisted during recovery after move/resize, focus loss and host outage. The tracker read seat 7 as eliminated in hand 14 after recording 630 chips at hand 13 settlement. The independent simulator audit passed. |
| Eight-max tournament, 2 tables | 604 s | 40 | 355 | Bounded-memory check failed. Sampled Node PID 33324 grew 23.5 MB with a slope of 2.975 MB/min against the <2 MB/min limit. A separate harness Node sample showed 2.516 MB/min and fell short of the minimum sample duration for judgment. One lost click near the other table's minimize/restore fault was rejected, reconciled against the simulator and recovered safely. One distinct unconfirmed operation was recorded with evidence. |
| Six-max cash, 1 table | 604 s | 30 | 614 | The sole failed check was the launcher's 1,000,000-hand target. The sustained cash invocation omits `--full-duration`. Every other reported check passed. |
| Six-max cash, 2 tables | 350 s | — | — | `Error: fixture timeout` in the fixture wait helper at `tools/lifecycle-acceptance-0362m2.cjs:138`. The scenario exited before reporting normal gameplay metrics. The diagnostic does not identify the missing event. |

The three scenarios with gameplay metrics recorded 1,286 confirmed actions and zero incorrect actions, invalid wagers, misdirected presses, deadline misses or host communication failures. Mean scheduling delay for the two-table tournament was 1.243 s (p95 2.656 s), versus 1.143 s in the short local two-table test.

## Comparison with Windows CI

[Final Windows CI run 47435354153](https://github.com/derekwtgm/PTO/actions/runs/47435354153) recorded 13 clean sustained passes, 2 warnings and 5 failures. The five failures were 30-minute runs at five or eight tables. It recorded 17 rejected presses against 27,196 confirmed actions and one `fetch failed` in the five-table six-max tournament. Earlier CI had harness memory slope failures. The local memory failure crossed the same threshold, but process identity and cause require investigation. Both local lost clicks were associated with a minimize/restore fault. The relationship to the heavy-load CI failures remains open.

## Evidence provenance

This report was transcribed from the two diagnostics' summaries, gameplay reports, state-oracle output and logs. The source ZIPs contain machine-local details and were retained locally. Their SHA-256 digests identify the source evidence.

| Diagnostic | SHA-256 |
| --- | --- |
| `Milestone0.37.0-M6-20261206-141617-all.zip` | `e01ab79161a07c7f84acb58b6a66cbdb17f3df95165296cc172b06022636de4c` |
| `Milestone0.37.0-M6-20261206-150208-sustained.zip` | `ca29bd6d7ebb1e7eb8d242eefb66f52b5027d1f7899691ac2a1c8b3275d9e38a` |
