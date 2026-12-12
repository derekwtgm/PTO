# Release run 5 (48947273685, commit aa5be198, release candidate 4 adb50299...): the 24 sustained jobs against the 6.3 release's final run (48689053177, 6.3 validation report, section 7.1). Values from sustained.json of each job's result branch m64-0370-results/48947273685-sustained-<workload>; rows made by sustained-table.py in this folder (this header line added afterwards).

| workload | 6.4 result | hands | actions attempted / confirmed | harness slope (MB/min) | confirmation p95 (ms) | 6.3 result | 6.3 hands | 6.3 attempted / confirmed | 6.3 slope | 6.3 p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| t6-1x10 | PASS | 94 | 574 / 571 | 0.677 | 54.49 | PASS | 95 | 574 / 571 | 0.006 | 53.5 |
| t6-2x10 | PASS | 41 | 360 / 356 | -2.329 | 52.46 | PASS | 39 | 357 / 351 | −2.773 | 52.5 |
| t8-1x10 | PASS | 92 | 540 / 538 | -0.108 | 55.07 | PASS | 91 | 546 / 545 | −0.69 | 51.8 |
| t8-2x10 | PASS | 45 | 358 / 352 | -0.54 | 55.13 | PASS | 47 | 362 / 357 | −0.504 | 53.4 |
| t6-5x30 | PASS | 333 | 2,513 / 2,499 | 0.448 | 54.25 | PASS, warning | 319 | 2,530 / 2,517 | 0.138 | 52 |
| t6-8x30 | PASS | 256 | 2,537 / 2,470 | 0.321 | 53.64 | PASS, warning | 267 | 2,508 / 2,454 | 0.168 | 51.9 |
| t8-5x30 | PASS | 334 | 2,552 / 2,541 | 0.302 | 52.09 | PASS | 334 | 2,535 / 2,522 | 0.376 | 53.5 |
| t8-8x30 | PASS | 290 | 2,509 / 2,442 | 0.449 | 54.55 | PASS | 272 | 2,552 / 2,478 | 0.372 | 52.8 |
| c6-1x10 | PASS | 31 | 615 / 613 | 0.241 | 53.49 | PASS | 31 | 612 / 610 | 0.161 | 53.5 |
| c6-2x10 | PASS | 18 | 362 / 357 | -1.154 | 51.94 | PASS | 18 | 357 / 351 | −1.311 | 55.1 |
| c8-1x10 | PASS | 24 | 619 / 615 | -0.058 | 55.55 | PASS | 25 | 623 / 620 | −0.224 | 55.3 |
| c8-2x10 | PASS | 15 | 365 / 360 | -0.33 | 53.08 | PASS | 16 | 361 / 355 | −0.34 | 54.6 |
| c6-5x30 | PASS | 145 | 2,503 / 2,488 | 0.522 | 54.14 | PASS | 146 | 2,489 / 2,474 | 0.566 | 54.7 |
| c6-8x30 | PASS | 137 | 2,506 / 2,433 | 0.318 | 52.05 | PASS | 134 | 2,478 / 2,408 | 0.487 | 54.4 |
| c8-5x30 | PASS | 106 | 2,518 / 2,505 | 0.415 | 54.15 | PASS | 107 | 2,532 / 2,518 | 0.608 | 54.3 |
| c8-8x30 | PASS | 100 | 2,515 / 2,445 | 0.624 | 54.25 | PASS | 102 | 2,491 / 2,421 | 0.708 | 54.2 |
| t8-time-2x40 | PASS, warning | 186 | 1,630 / 1,625 | 0.372 | 53.17 | PASS, warning | 205 | 1,629 / 1,625 | 0.281 | 52.2 |
| t6-time-2x40 | PASS, warning | 243 | 1,718 / 1,715 | 0.197 | 52.88 | PASS | 242 | 1,706 / 1,702 | 0.329 | 52 |
| t8-2x10-fast | PASS | 69 | 525 / 519 | 0.182 | 54.41 | PASS | 65 | 526 / 519 | −0.873 | 52.5 |
| c6-2x10-custom1600 | PASS | 22 | 442 / 436 | -1.564 | 54.55 | PASS | 23 | 441 / 435 | −2.713 | 54.5 |
| c6-1x120 | PASS | 416 | 7,389 / 7,385 | 0.084 | 54.62 |  |  |  |  |  |
| c8-1x120 | PASS | 322 | 7,563 / 7,560 | -0.022 | 53.7 |  |  |  |  |  |
| b63-c6-1x10 | PASS | 31 | 615 / 611 | 0.148 | 53.81 |  |  |  |  |  |
| b63-t8-1x10 | PASS | 91 | 541 / 539 | -0.226 | 55.52 |  |  |  |  |  |

Totals of the 20 workloads of the 6.3 matrix: 28,261 actions attempted, 27,880 confirmed; incorrect actions 0, invalid wagers 0.
