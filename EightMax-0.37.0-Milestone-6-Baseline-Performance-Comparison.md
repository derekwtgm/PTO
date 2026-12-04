# EightMax Test Workbench 0.37.0 Milestone 6: baseline performance comparison

Milestone 5 (ZIP `db524a4b...8de829`, the baseline) compared with Milestone 6. Every measurement here used the bundled simulator or offline fixtures only (brief §7). No external program was profiled, driven or measured.

**Machines.** All Windows figures come from GitHub-hosted runners: AMD EPYC 9V74, 4 logical processors, 16 GB, Windows Server 2025 Datacenter (10.0.26100), no GPU, 1920 × 1080 virtual display. The Linux figures come from a 4-core Intel Xeon container. **None of this is the target computer** (Windows 11 Home, i7-13700F, RTX 4060 Ti, 3840 × 2160 at 125 %), which has not been tested. See the deferred physical tests.

## 1. Per-frame work, offline fixtures (`tools/profile-0370m6.cjs`)

The bundled simulator's renderer and dealer run in-process: no window and no input. The same frames go through the Milestone 5 and the Milestone 6 code: recognise, track, render, decide. Each format has 800 frames; the tournaments end earlier, at 137 and 68 frames. Each Windows run profiles both ZIPs three times on the same runner, and the table shows the median of the three runs' means. The frame counts and the refused readings are identical in both versions, so the same work was done and nothing was skipped.

### Windows CI run 47412019320 (job `profile`), median of 3

| format | stage | M5 mean ms (median of 3) | M6 mean ms | change | M5 p95 | M6 p95 | frames M5/M6 | refused M5/M6 |
|---|---|---|---|---|---|---|---|---|
| tournament-6max | recognise | 31.029 | 1.398 | -95 % | 39.361 | 2.563 | 137/137 | 0/0 |
| tournament-6max | track | 0.255 | 0.142 | -44 % | 0.345 | 0.210 | 137/137 | 0/0 |
| tournament-6max | render | 1.532 | 1.379 | -10 % | 1.630 | 1.486 | 137/137 | 0/0 |
| tournament-6max | decide | 0.010 | 0.004 | -59 % | 0.015 | 0.008 | 137/137 | 0/0 |
| tournament-6max | Workbench per frame | 31.288 | 1.546 | -95 % |  |  | 137/137 | 0/0 |
| tournament-8max | recognise | 13.301 | 1.639 | -88 % | 15.994 | 2.650 | 68/68 | 0/0 |
| tournament-8max | track | 0.226 | 0.151 | -33 % | 0.285 | 0.220 | 68/68 | 0/0 |
| tournament-8max | render | 1.461 | 1.420 | -3 % | 1.557 | 1.680 | 68/68 | 0/0 |
| tournament-8max | decide | 0.010 | 0.005 | -48 % | 0.011 | 0.006 | 68/68 | 0/0 |
| tournament-8max | Workbench per frame | 13.532 | 1.795 | -87 % |  |  | 68/68 | 0/0 |
| cash-6max | recognise | 55.675 | 1.500 | -97 % | 75.474 | 2.127 | 800/800 | 0/0 |
| cash-6max | track | 0.254 | 0.130 | -49 % | 0.311 | 0.184 | 800/800 | 0/0 |
| cash-6max | render | 1.521 | 1.441 | -5 % | 1.620 | 1.543 | 800/800 | 0/0 |
| cash-6max | decide | 0.007 | 0.003 | -61 % | 0.010 | 0.004 | 800/800 | 0/0 |
| cash-6max | Workbench per frame | 55.937 | 1.634 | -97 % |  |  | 800/800 | 0/0 |
| cash-8max | recognise | 19.882 | 1.795 | -91 % | 25.234 | 2.510 | 800/800 | 0/0 |
| cash-8max | track | 0.226 | 0.127 | -44 % | 0.288 | 0.183 | 800/800 | 0/0 |
| cash-8max | render | 1.526 | 1.467 | -4 % | 1.617 | 1.569 | 800/800 | 0/0 |
| cash-8max | decide | 0.005 | 0.002 | -55 % | 0.007 | 0.004 | 800/800 | 0/0 |
| cash-8max | Workbench per frame | 20.116 | 1.927 | -90 % |  |  | 800/800 | 0/0 |

### Windows CI run 47416311301 (job `profile`, the repeat), Workbench per frame, median of 3

| format | stage | M5 mean ms (median of 3) | M6 mean ms | change | M5 p95 | M6 p95 | frames M5/M6 | refused M5/M6 |
|---|---|---|---|---|---|---|---|---|
| tournament-6max | Workbench per frame | 22.559 | 1.206 | -95 % |  |  | 137/137 | 0/0 |
| tournament-8max | Workbench per frame | 9.746 | 1.428 | -85 % |  |  | 68/68 | 0/0 |
| cash-6max | Workbench per frame | 39.249 | 1.296 | -97 % |  |  | 800/800 | 0/0 |
| cash-8max | Workbench per frame | 14.101 | 1.506 | -89 % |  |  | 800/800 | 0/0 |

### Linux container, one run each

| format | stage | M5 mean ms (one run) | M6 mean ms | change | M5 p95 | M6 p95 | frames M5/M6 | refused M5/M6 |
|---|---|---|---|---|---|---|---|---|
| tournament-6max | Workbench per frame | 28.545 | 1.579 | -94 % |  |  | 137/137 | 0/0 |
| tournament-8max | Workbench per frame | 12.594 | 1.784 | -86 % |  |  | 68/68 | 0/0 |
| cash-6max | Workbench per frame | 49.103 | 1.743 | -96 % |  |  | 800/800 | 0/0 |
| cash-8max | Workbench per frame | 16.500 | 1.997 | -88 % |  |  | 800/800 | 0/0 |

**What changed.** Character classification (`TemplateSet.classify`) took 94 % of the Milestone 5 time per frame. Milestone 6 adds an exact cache, described in the development report §5:
- the key is a hash of the glyph pixels and contrast;
- every hit is confirmed pixel by pixel;
- it holds 512 entries, least recently used first out;
- it is invalidated when the templates change.

`tests/ocr-cache-0370m6.test.cjs` reads about 1,000 frames with the cache on and off, and the observations are identical.

**No validation was removed.** The tracker, the strip checks, the confirmation reads and the input safeguards are unchanged. The speed-up exposed one defect: late frames led the tracker to abandon the hand (development report §5, root cause 7). It was repaired with a regression test, and the Milestone 3 negative test passes unchanged.

## 2. End to end on real windows: the same workload on both ZIPs (Windows CI run 47418151385)

The workload is a sustained eight-max tournament under the stability suite, 30 minutes, Normal mouse speed (1,200 px/s), with the Milestone 5 fault rotation (close + reopen, emergency stop). Each ZIP ran on its own hosted runner in the same CI run.

| workload | ZIP | hands | confirmed actions | actions/min | scheduling delay mean / p95 ms | confirmation mean / p95 ms | action latency mean / p95 ms | rejected presses (never received) | result |
|---|---|---|---|---|---|---|---|---|---|
| t8-5x30 | Milestone 5 | 329 | 2450 | 81.49 | 2450 / 4289 | 143 / 176 | 3458 / 5408 | 0 (1 refused as misdirected) | fail |
| t8-5x30 | Milestone 6 | 325 | 2504 | 83.28 | 2459 / 4313 | 108 / 141 | 3401 / 5302 | 2 | fail |
| t8-8x30 | Milestone 5 | 305 | 2445 | 81.23 | 4635 / 6724 | 118 / 149 | 5591 / 7727 | 1 | fail |
| t8-8x30 | Milestone 6 | 307 | 2418 | 80.29 | 4702 / 6804 | 118 / 148 | 5660 / 7829 | 1 | fail |

**Reading.**
- **Throughput did not change** (80–83 confirmed actions a minute in all four runs). The frame-processing saving does not reach end-to-end throughput: the mouse is one shared device, operations are serialised by the input scheduler, and the time a table waits for its turn dominates. That wait was about 2.5 s (5 tables) and 4.7 s (8 tables) on average, in both versions.
- **Confirmation** was quicker with Milestone 6 on five tables (mean 108 ms against 143 ms) and the same on eight tables.
- **Lost presses (root cause 16)** occur in both versions under this load. It is not new in Milestone 6, and it is not repaired. All four runs therefore fail the acceptance criterion "no stall, no unexpected pause".
- Two Milestone 6 runs also reported an incorrect action. That was a cross-check defect, root cause 18, repaired after this run: the table applied exactly the action the Workbench intended.

## 3. Claims and limits (criteria D)

- The per-frame figures are measurements on hosted and container hardware, with identical inputs and outputs. They are not a forecast for the target computer.
- No speed-up was obtained by reducing validation coverage, ignoring contradictory states or weakening input safeguards.
- Mouse speed was Normal (1,200 px/s) for the A/B comparison, and each run's report records its speed.
