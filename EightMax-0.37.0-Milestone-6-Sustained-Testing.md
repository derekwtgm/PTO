# EightMax Test Workbench 0.37.0 Milestone 6: sustained testing report

Sustained real-window workloads (brief §10) on GitHub-hosted Windows runners, judged against acceptance criteria C. The criteria were committed before any test ran (`docs/EightMax-0.37.0-Milestone-6-Acceptance-Criteria.md`). **Every attempt is listed, failures included.** No workload was dropped, shortened or relaxed after a failure.

## Machine and display

- **Runner:** GitHub-hosted `windows-latest`: AMD EPYC 9V74, 2 cores / 4 logical processors, 16 GB, Windows Server 2025 Datacenter 10.0.26100, no GPU. Each job had its own runner.
- **Display:** a virtual display at 1920 × 1080. Each job records the scaling it achieved, at 100 % or 125 %.
- **Not tested:** the target computer (Windows 11 Home, i7-13700F, 16 GB, RTX 4060 Ti, 3840 × 2160 at 125 %). The hosted display refuses 3840 × 2160.
- **Software:** only the bundled simulator (`EightMaxTestTable.exe`). No external poker application was started, driven or observed.

## Workloads

| id | format | tables | minutes | faults |
|---|---|---|---|---|
| t6 / t8-1x10, -2x10 | tournament six-max / eight-max (stability suite) | 1, 2 | 10 | all |
| t6 / t8-5x30, -8x30 | tournament six-max / eight-max (sustained suite) | 5, 8 | 30 | all |
| c6 / c8-1x10, -2x10, -5x30, -8x30 | cash six-max / eight-max | 1, 2, 5, 8 | 10, 30 | all |
| t6-time-2x40 | tournament six-max, standard time-based structure, a 180 s break after every level | 2 | 40 | all |
| t8-time-2x40 | tournament eight-max, turbo time-based structure, a 90 s break every 2 levels | 2 | 40 | all |
| t8-2x10-fast | as t8-2x10, Fast mouse speed (2,000 px/s) | 2 | 10 | all |
| c6-2x10-custom1600 | as c6-2x10, Custom mouse speed 1,600 px/s | 2 | 10 | all |
| ab-m5 / ab-m6-t8-5x30, -8x30 | the same eight-max tournament on the Milestone 5 and the Milestone 6 ZIP (Milestone 5 fault rotation) | 5, 8 | 30 | close + reopen, emergency stop |

"All" faults means close + reopen, move / resize, minimise, focus loss (two or more tables), host outage and emergency stop. Each one is injected and must be recovered from. The mouse speed of every run is recorded in its result and in the table below. Normal (1,200 px/s) is the default.

## Runs

| run | package (ZIP SHA-256) | what changed before it |
|---|---|---|
| [47412019320](https://github.com/derekwtgm/PTO/actions/runs/47412019320) | 1st (`986441b5...`) | none |
| [47416311301](https://github.com/derekwtgm/PTO/actions/runs/47416311301) | 3rd (`269fb782...`) | root causes 11–15 repaired. The 2nd package ran only the startup and dialog jobs (run 47413773310). |
| [47418151385](https://github.com/derekwtgm/PTO/actions/runs/47418151385) | Milestone 5 (`db524a4b...`) and 3rd | A/B comparison for root cause 16 |
| [47426575611](https://github.com/derekwtgm/PTO/actions/runs/47426575611) | 4th (`8b7fcda3...`) | root causes 17 and 18 repaired |
| [47435354153](https://github.com/derekwtgm/PTO/actions/runs/47435354153) | 5th, final (`28f366cb...`) | root cause 20 repaired |

## Every attempt

Outcome counts per run: rejected / unconfirmed / invalid target / planned interruption. "Rejected" means the press was delivered, the screen did not change, and the press was **not** repeated. The scheduling delay is the mean time an operation waited for the shared mouse.

| run | ZIP | workload | result | min | mouse | hands | confirmed | rejected / unconfirmed / invalid-target / planned | incorrect | sched. delay mean s | failed checks (violations) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 47412019320 | 1st | c6-1x10 | fail | 10.0 | Normal 1200 | 35 | 580 | 0 / 1 / 0 / 0 | 0 | 0.0 | no missed state transition |
| 47412019320 | 1st | c6-2x10-custom1600 | pass | 10.0 | Custom 1600 | 23 | 438 | 0 / 1 / 0 / 0 | 0 | 1.0 | - |
| 47412019320 | 1st | c6-2x10 | fail | 10.0 | Normal 1200 | 17 | 353 | 1 / 0 / 1 / 1 | 0 | 1.3 | stall / pause / violation (lost press (rejected) 1) |
| 47412019320 | 1st | c6-5x30 | fail | 30.1 | Normal 1200 | 133 | 2397 | 4 / 0 / 2 / 4 | 0 | 2.6 | no missed state transition; stall / pause / violation (lost press (rejected) 4) |
| 47412019320 | 1st | c6-8x30 | fail | 30.1 | Normal 1200 | 130 | 2393 | 1 / 1 / 2 / 5 | 0 | 4.8 | stall / pause / violation (lost press (rejected) 1) |
| 47412019320 | 1st | c8-1x10 | pass | 10.0 | Normal 1200 | 27 | 588 | 0 / 0 / 0 / 0 | 0 | 0.0 | - |
| 47412019320 | 1st | c8-2x10 | fail | 10.0 | Normal 1200 | 15 | 357 | 0 / 0 / 2 / 1 | 0 | 1.3 | no missed state transition |
| 47412019320 | 1st | c8-5x30 | fail | 30.1 | Normal 1200 | 104 | 2470 | 1 / 0 / 3 / 1 | 0 | 2.6 | stall / pause / violation (lost press (rejected) 1) |
| 47412019320 | 1st | c8-8x30 | fail | 30.2 | Normal 1200 | 98 | 2362 | 1 / 0 / 3 / 6 | 0 | 4.8 | no missed state transition; stall / pause / violation (lost press (rejected) 1) |
| 47412019320 | 1st | t6-1x10 | pass | 10.0 | Normal 1200 | 93 | 529 | 0 / 1 / 0 / 1 | 0 | 0.0 | - |
| 47412019320 | 1st | t6-2x10 | pass | 10.1 | Normal 1200 | 38 | 350 | 0 / 1 / 1 / 1 | 0 | 1.3 | - |
| 47412019320 | 1st | t6-5x30 | fail | 30.1 | Normal 1200 | 313 | 2474 | 8 / 0 / 2 / 4 | 0 | 2.4 | stall / pause / violation (lost press (rejected) 5) |
| 47412019320 | 1st | t6-8x30 | fail | 30.2 | Normal 1200 | 284 | 2417 | 2 / 1 / 2 / 4 | 0 | 4.7 | stall / pause / violation; every action that was sent was confirmed (lost press (rejected) 2) |
| 47412019320 | 1st | t6-time-2x40 | fail | 40.0 | Normal 1200 | 211 | 1624 | 0 / 0 / 0 / 0 | 0 | 0.8 | stall / pause / violation; the table played again after every injected fault (not recovered after fault 1, stall 3) |
| 47412019320 | 1st | t8-1x10 | pass | 10.0 | Normal 1200 | 90 | 520 | 0 / 0 / 0 / 0 | 0 | 0.0 | - |
| 47412019320 | 1st | t8-2x10-fast | pass | 10.0 | Fast 2000 | 64 | 505 | 0 / 1 / 2 / 0 | 0 | 0.8 | - |
| 47412019320 | 1st | t8-2x10 | pass | 10.0 | Normal 1200 | 39 | 353 | 0 / 0 / 2 / 1 | 0 | 1.3 | - |
| 47412019320 | 1st | t8-5x30 | fail | 30.1 | Normal 1200 | 299 | 2413 | 3 / 1 / 2 / 2 | 0 | 2.5 | stall / pause / violation (lost press (rejected) 3) |
| 47412019320 | 1st | t8-8x30 | fail | 30.2 | Normal 1200 | 250 | 2385 | 1 / 0 / 2 / 5 | 0 | 4.7 | stall / pause / violation (lost press (rejected) 1) |
| 47412019320 | 1st | t8-time-2x40 | warning | 40.0 | Normal 1200 | 202 | 1593 | 0 / 1 / 1 / 1 | 0 | 0.8 | every action that was sent was confirmed |
| 47416311301 | 3rd | c6-1x10 | pass | 10.0 | Normal 1200 | 29 | 574 | 0 / 0 / 0 / 0 | 0 | 0.0 | - |
| 47416311301 | 3rd | c6-2x10-custom1600 | pass | 10.0 | Custom 1600 | 23 | 436 | 0 / 1 / 1 / 0 | 0 | 1.0 | - |
| 47416311301 | 3rd | c6-2x10 | pass | 10.1 | Normal 1200 | 19 | 354 | 0 / 0 / 1 / 0 | 0 | 1.3 | - |
| 47416311301 | 3rd | c6-5x30 | fail | 30.1 | Normal 1200 | 135 | 2433 | 2 / 0 / 2 / 3 | 0 | 2.6 | stall / pause / violation (lost press (rejected) 2) |
| 47416311301 | 3rd | c6-8x30 | fail | 30.2 | Normal 1200 | 132 | 2376 | 1 / 0 / 2 / 6 | 0 | 4.8 | stall / pause / violation (lost press (rejected) 1) |
| 47416311301 | 3rd | c8-1x10 | pass | 10.0 | Normal 1200 | 24 | 581 | 0 / 0 / 1 / 0 | 0 | 0.0 | - |
| 47416311301 | 3rd | c8-2x10 | pass | 10.0 | Normal 1200 | 15 | 353 | 0 / 0 / 1 / 0 | 0 | 1.3 | - |
| 47416311301 | 3rd | c8-5x30 | fail | 30.1 | Normal 1200 | 100 | 2453 | 5 / 0 / 2 / 2 | 1 | 2.6 | incorrect action; stall / pause / violation (lost press (rejected) 5) |
| 47416311301 | 3rd | c8-8x30 | pass | 30.2 | Normal 1200 | 96 | 2356 | 0 / 0 / 3 / 5 | 0 | 4.9 | - |
| 47416311301 | 3rd | t6-1x10 | fail | 10.0 | Normal 1200 | 90 | 530 | 0 / 0 / 2 / 0 | 0 | 0.0 | bounded memory [memory: harness node slope 2.451 MB/min] |
| 47416311301 | 3rd | t6-2x10 | pass | 10.1 | Normal 1200 | 45 | 353 | 0 / 0 / 1 / 0 | 0 | 1.2 | - |
| 47416311301 | 3rd | t6-5x30 | fail | 30.1 | Normal 1200 | 292 | 2454 | 2 / 0 / 1 / 4 | 0 | 2.5 | stall / pause / violation (lost press (rejected) 2) |
| 47416311301 | 3rd | t6-8x30 | fail | 30.1 | Normal 1200 | 242 | 2364 | 1 / 1 / 1 / 4 | 0 | 4.8 | stall / pause / violation; every action that was sent was confirmed (lost press (rejected) 1) |
| 47416311301 | 3rd | t6-time-2x40 | fail | 40.0 | Normal 1200 | 214 | 1626 | 0 / 1 / 1 / 1 | 0 | 0.8 | stall / pause / violation; the table played again after every injected fault (not recovered after fault 1, stall 3) |
| 47416311301 | 3rd | t8-1x10 | pass | 10.0 | Normal 1200 | 87 | 518 | 0 / 0 / 3 / 0 | 0 | 0.0 | - |
| 47416311301 | 3rd | t8-2x10-fast | warning | 10.0 | Fast 2000 | 66 | 510 | 1 / 1 / 1 / 0 | 0 | 0.7 | every press and release on an enabled button raised its clic |
| 47416311301 | 3rd | t8-2x10 | pass | 10.0 | Normal 1200 | 39 | 351 | 0 / 1 / 1 / 0 | 0 | 1.3 | - |
| 47416311301 | 3rd | t8-5x30 | fail | 30.1 | Normal 1200 | 291 | 2456 | 7 / 1 / 2 / 4 | 0 | 2.5 | stall / pause / violation; bounded memory (lost press (rejected) 5) [memory: node 7012: +12.9 MB (allowed 93.1), 2.092 MB/min] |
| 47416311301 | 3rd | t8-8x30 | fail | 30.2 | Normal 1200 | 251 | 2394 | 2 / 0 / 2 / 5 | 0 | 4.7 | stall / pause / violation (lost press (rejected) 2) |
| 47416311301 | 3rd | t8-time-2x40 | warning | 40.0 | Normal 1200 | 195 | 1529 | 0 / 0 / 2 / 0 | 0 | 0.9 | every action that was sent was confirmed |
| 47418151385 | AB | ab-m5-t8-5x30 | fail | 30.1 | Normal 1200 (Milestone 5 default) | 329 | 2450 | n/a (Milestone 5) | 0 | 2.5 | stall / pause / violation; a press that reached another window (misdirected press 1) |
| 47418151385 | AB | ab-m5-t8-8x30 | fail | 30.1 | Normal 1200 (Milestone 5 default) | 305 | 2445 | n/a (Milestone 5) | 0 | 4.6 | stall / pause / violation (lost press (rejected) 1) |
| 47418151385 | AB | ab-m6-t8-5x30 | fail | 30.1 | Normal 1200 | 325 | 2504 | 2 / 0 / 2 / 5 | 1 | 2.5 | incorrect action; stall / pause / violation (lost press (rejected) 2, incorrect-action detail 1) |
| 47418151385 | AB | ab-m6-t8-8x30 | fail | 30.1 | Normal 1200 | 307 | 2418 | 1 / 0 / 2 / 5 | 1 | 4.7 | incorrect action; stall / pause / violation (incorrect-action detail 1) |
| 47426575611 | 4th | c6-1x10 | pass | 10.0 | Normal 1200 | 29 | 569 | 0 / 0 / 1 / 0 | 0 | 0.0 | - |
| 47426575611 | 4th | c6-2x10-custom1600 | pass | 10.0 | Custom 1600 | 23 | 435 | 0 / 0 / 1 / 0 | 0 | 1.0 | - |
| 47426575611 | 4th | c6-2x10 | pass | 10.1 | Normal 1200 | 17 | 350 | 0 / 0 / 1 / 1 | 0 | 1.3 | - |
| 47426575611 | 4th | c6-5x30 | fail | 30.1 | Normal 1200 | 141 | 2436 | 1 / 0 / 2 / 3 | 0 | 2.6 | stall / pause / violation (lost press (rejected) 1) |
| 47426575611 | 4th | c6-8x30 | fail | 30.1 | Normal 1200 | 129 | 2371 | 2 / 0 / 2 / 6 | 0 | 4.8 | stall / pause / violation (lost press (rejected) 2) |
| 47426575611 | 4th | c8-1x10 | pass | 10.0 | Normal 1200 | 24 | 588 | 0 / 1 / 1 / 0 | 0 | 0.0 | - |
| 47426575611 | 4th | c8-2x10 | pass | 10.0 | Normal 1200 | 14 | 354 | 0 / 0 / 2 / 1 | 0 | 1.3 | - |
| 47426575611 | 4th | c8-5x30 | pass | 30.1 | Normal 1200 | 103 | 2428 | 0 / 1 / 2 / 3 | 0 | 2.6 | - |
| 47426575611 | 4th | c8-8x30 | pass | 30.2 | Normal 1200 | 101 | 2417 | 0 / 0 / 2 / 5 | 0 | 4.8 | - |
| 47426575611 | 4th | t6-1x10 | pass | 10.0 | Normal 1200 | 90 | 530 | 0 / 0 / 2 / 0 | 0 | 0.0 | - |
| 47426575611 | 4th | t6-2x10 | pass | 10.0 | Normal 1200 | 43 | 350 | 0 / 1 / 1 / 0 | 0 | 1.3 | - |
| 47426575611 | 4th | t6-5x30 | fail | 30.1 | Normal 1200 | 306 | 2443 | 2 / 1 / 2 / 3 | 0 | 2.5 | stall / pause / violation (lost press (rejected) 2) |
| 47426575611 | 4th | t6-8x30 | fail | 30.1 | Normal 1200 | 238 | 2407 | 0 / 2 / 2 / 5 | 0 | 4.7 | stall / pause / violation (click refused host-busy (root cause 20) 1) |
| 47426575611 | 4th | t6-time-2x40 | warning | 40.0 | Normal 1200 | 226 | 1656 | 0 / 1 / 1 / 0 | 0 | 0.7 | every action that was sent was confirmed |
| 47426575611 | 4th | t8-1x10 | pass | 10.0 | Normal 1200 | 86 | 525 | 0 / 0 / 1 / 0 | 0 | 0.0 | - |
| 47426575611 | 4th | t8-2x10-fast | pass | 10.0 | Fast 2000 | 67 | 519 | 0 / 0 / 3 / 1 | 0 | 0.7 | - |
| 47426575611 | 4th | t8-2x10 | pass | 10.0 | Normal 1200 | 38 | 352 | 0 / 0 / 1 / 1 | 0 | 1.3 | - |
| 47426575611 | 4th | t8-5x30 | fail | 30.1 | Normal 1200 | 326 | 2482 | 1 / 0 / 3 / 3 | 0 | 2.5 | stall / pause / violation; every action that was sent was confirmed (lost press (rejected) 1) |
| 47426575611 | 4th | t8-8x30 | fail | 30.2 | Normal 1200 | 281 | 2452 | 2 / 2 / 2 / 4 | 0 | 4.6 | stall / pause / violation; every action that was sent was confirmed (click fetch failed 1, click refused host-busy (root cause 20) 1, lost press (rejected) 2) |
| 47426575611 | 4th | t8-time-2x40 | pass | 40.0 | Normal 1200 | 194 | 1542 | 0 / 0 / 1 / 0 | 0 | 0.9 | - |
| 47435354153 | 5th | c6-1x10 | pass | 10.0 | Normal 1200 | 29 | 575 | 0 / 0 / 1 / 0 | 0 | 0.0 | - |
| 47435354153 | 5th | c6-2x10-custom1600 | pass | 10.0 | Custom 1600 | 22 | 439 | 0 / 0 / 1 / 1 | 0 | 1.0 | - |
| 47435354153 | 5th | c6-2x10 | pass | 10.0 | Normal 1200 | 18 | 349 | 0 / 0 / 2 / 0 | 0 | 1.3 | - |
| 47435354153 | 5th | c6-5x30 | fail | 30.1 | Normal 1200 | 143 | 2447 | 2 / 1 / 2 / 2 | 0 | 2.6 | stall / pause / violation (lost press (rejected) 1) |
| 47435354153 | 5th | c6-8x30 | pass | 30.2 | Normal 1200 | 136 | 2378 | 0 / 1 / 2 / 6 | 0 | 4.8 | - |
| 47435354153 | 5th | c8-1x10 | pass | 10.0 | Normal 1200 | 23 | 583 | 0 / 0 / 1 / 0 | 0 | 0.0 | - |
| 47435354153 | 5th | c8-2x10 | pass | 10.0 | Normal 1200 | 15 | 356 | 1 / 0 / 2 / 0 | 0 | 1.3 | - |
| 47435354153 | 5th | c8-5x30 | fail | 30.1 | Normal 1200 | 108 | 2449 | 5 / 1 / 1 / 5 | 0 | 2.6 | stall / pause / violation (lost press (rejected) 5) |
| 47435354153 | 5th | c8-8x30 | pass | 30.2 | Normal 1200 | 101 | 2390 | 0 / 0 / 2 / 6 | 0 | 4.8 | - |
| 47435354153 | 5th | t6-1x10 | pass | 10.0 | Normal 1200 | 92 | 547 | 0 / 0 / 1 / 0 | 0 | 0.0 | - |
| 47435354153 | 5th | t6-2x10 | pass | 10.1 | Normal 1200 | 45 | 354 | 0 / 0 / 1 / 0 | 0 | 1.2 | - |
| 47435354153 | 5th | t6-5x30 | fail | 30.1 | Normal 1200 | 329 | 2471 | 4 / 2 / 3 / 3 | 0 | 2.5 | stall / pause / violation (lost press (rejected) 4, click fetch failed 1) |
| 47435354153 | 5th | t6-8x30 | fail | 30.1 | Normal 1200 | 249 | 2392 | 2 / 0 / 2 / 4 | 0 | 4.7 | stall / pause / violation; every action that was sent was confirmed (lost press (rejected) 2) |
| 47435354153 | 5th | t6-time-2x40 | warning | 40.0 | Normal 1200 | 224 | 1583 | 1 / 0 / 1 / 1 | 0 | 0.7 | every press and release on an enabled button raised its clic |
| 47435354153 | 5th | t8-1x10 | pass | 10.0 | Normal 1200 | 92 | 527 | 0 / 1 / 1 / 0 | 0 | 0.0 | - |
| 47435354153 | 5th | t8-2x10-fast | pass | 10.0 | Fast 2000 | 66 | 510 | 0 / 0 / 2 / 1 | 0 | 0.7 | - |
| 47435354153 | 5th | t8-2x10 | pass | 10.0 | Normal 1200 | 40 | 354 | 0 / 0 / 1 / 0 | 0 | 1.3 | - |
| 47435354153 | 5th | t8-5x30 | pass | 30.1 | Normal 1200 | 328 | 2482 | 0 / 0 / 2 / 3 | 0 | 2.5 | - |
| 47435354153 | 5th | t8-8x30 | fail | 30.1 | Normal 1200 | 313 | 2416 | 1 / 0 / 2 / 5 | 0 | 4.7 | stall / pause / violation (lost press (rejected) 1) |
| 47435354153 | 5th | t8-time-2x40 | warning | 40.0 | Normal 1200 | 204 | 1594 | 1 / 1 / 0 / 0 | 0 | 0.8 | every press and release on an enabled button raised its clic; every action that was sent was confirmed |


## Totals (Milestone 6 ZIPs)

| run | workloads | passed (incl. warning) | confirmed actions | rejected presses | rejected presses the simulator applied | incorrect actions |
|---|---|---|---|---|---|---|
| 47412019320 | 20 | 8 | 27,101 | 22 | 0, see note | 0 |
| 47416311301 | 20 | 11 | 27,001 | 21 | 0 | 1 (root cause 18) |
| 47418151385 (Milestone 6 half) | 2 | 0 | 4,922 | 3 | 0 | 2 (root cause 18) |
| 47426575611 | 20 | 14 | 27,206 | 8 | 0 | 0 |
| 47435354153 (final) | 20 | 15 | 27,196 | 17 | 0 | 0 |

**Note on run 47412019320.** That run's harness reported 3 rejected presses as applied. It used the oracle reconciliation that root cause 14 later found defective: it took an earlier street's action of the same seat as proof. Rechecked with the repaired rule (same street, recorded at or after the press), none of the 3 was applied. Every later run used the repaired rule and reported 0.

"Warning" is the advisory check "every action that was sent was confirmed". It is a warning by design: an operation that a fault or stop left flagged, with its evidence kept, is counted there. Every such operation is classified and reconciled.

## Criteria C, judged on the final run 47435354153

- **1 and 2 tables, 10 minutes; tournament and cash; six-max and eight-max; Normal, Fast and Custom speeds:** all 10 passed.
- **Time-based tournaments with breaks, 40 minutes:** both passed, with warnings. Breaks were taken, no hand was dealt during one, and play resumed at the next level.
- **5 and 8 tables, 30 minutes:** 3 of 8 passed (t8-5x30, c6-8x30, c8-8x30). The other 5 failed "no stall, no unexpected pause". Each failure was a press the table never received (root cause 16): classified `rejected`, never applied, never repeated, the table safety-paused for the operator. One of them (`t6-5x30`) also had a click whose host connection failed ("fetch failed"). It was classified as possibly delivered and paused, and the simulator shows it was not applied.
- **Memory (≤ 25 % + 64 MB growth, slope < 2 MB/min over the second half):** every judged process passed in the final run. Two attempts in run 47416311301 failed on the slope of the test harness's own process (root cause 19). They are recorded above.
- **Hard limits A:** 0 incorrect actions, 0 invalid wagers, 0 presses outside the registered windows and 0 misdirected presses in the final run.

**Root cause 16 is not repaired, and its cause is not established.** The A/B run shows the Milestone 5 baseline loses presses the same way under the same load. One Milestone 5 press even reached another window, which the Milestone 6 interlock now prevents. The runner has 4 logical processors and no GPU, and operations wait 2.5 s (5 tables) and 4.7 s (8 tables) on average for the shared mouse. Whether this happens on the target computer is a deferred physical test (P3).

## Evidence

`m370m6-evidence/windows-ci-<run>/sustained-<id>/` holds, for each attempt:
- the command, the machine, the display;
- the result (`sustained.json`) and log;
- the evidence record of every unconfirmed operation.

The machine-readable table is `m370m6-evidence/sustained-attempts.json`. The raw simulator logs (`*.jsonl`) and screenshots are on the result branches `m6-0370-results/<run>-sustained-<id>`. The Windows user name of the runner is redacted.
