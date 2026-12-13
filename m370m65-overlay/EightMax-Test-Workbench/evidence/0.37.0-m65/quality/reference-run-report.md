Run: 2026-12-12T19:05:01.779Z, linux, 4 CPUs, node v22.23.5. Units: frequency distances 0..1; values and exploitability in bb; % of the starting pot.
Exploitability = (gain of seat 0 + gain of seat 1) / 2, exact best response: MCCFR rows from `mwcli --gain exact` (equal to the independent best response of this tool, column "engine - indep."); DCFR rows from the solver's own exact best response within its bet-size tree. Distances: to the interval of each target frequency over all equilibria (0 inside). No GTO percentage.
DCFR exploitability in bb: "solver" is the figure the DCFR program printed (exploitabilityChips with 6 decimals: resolution 1e-6 bb, shown as printed); "double" is the `--hu-check64` double-precision exploitability of the stored strategy (full precision). The DCFR strategies are printed with 4 decimals, so DCFR distances have a floor of about 5e-5 and "DCFR - indep." differs by up to a few 1e-4 bb.
Summaries (checks and classes) recomputed 2026-12-12T19:58:57.372Z by tools/convergence-0370m65.cjs from the stored runs of the run file with JSON SHA-256 5db8a773e338f6593eb8d2ca722c7a8291fa20f0089db63cd5ed396b206d6156 (stability rows: default (reached)); every engine figure is from those stored runs, unchanged.

### akq-river

AKQ river (the 5.35 fixture): AA / QQ vs KK, pot 10, all-in bet 10 (1 pot); seat 1 may bet after a check. Known answer: closed form (clairvoyance, s = 1). Seat values (bb): 7.5000 / 2.5000; starting pot 10 bb.

Engine: MCCFR mwcli build 683c99a5df15e7a1 (sha256 a535f7426739...), threads 1, memory 256 MiB, 20.3950 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0165 (sd 0.0115; 0.0034..0.0325) | 0.0115 (sd 0.0060; 0.0027..0.0169) | -0.0034 (sd 0.0032; -0.0075..8.06e-4) | 0.0641 (sd 0.0383; 0.0174..0.1035) | 0.6412 (0.3826) | 4.44e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95, hu-exploitability) |
| 20000 | 5 | 0.0105 (sd 0.0029; 0.0063..0.0143) | 0.0078 (sd 0.0043; 0.0035..0.0143) | -0.0010 (sd 7.67e-4; -0.0019..-2.35e-4) | 0.0358 (sd 0.0090; 0.0221..0.0443) | 0.3580 (0.0901) | 8.88e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 40000 | 5 | 0.0106 (sd 0.0067; 0.0028..0.0200) | 0.0092 (sd 0.0065; 0.0028..0.0200) | -2.31e-4 (sd 4.11e-4; -8.17e-4..2.79e-4) | 0.0314 (sd 0.0177; 0.0080..0.0533) | 0.3137 (0.1769) | 4.44e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 80000 | 5 | 0.0057 (sd 0.0034; 0.0023..0.0104) | 0.0044 (sd 0.0035; 0.0012..0.0104) | -0.0013 (sd 0.0018; -0.0040..5.75e-5) | 0.0210 (sd 0.0162; 0.0065..0.0457) | 0.2103 (0.1624) | 6.66e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 160000 | 5 | 0.0043 (sd 0.0017; 0.0025..0.0065) | 0.0028 (sd 0.0018; 9.92e-4..0.0055) | -0.0013 (sd 0.0021; -0.0050..2.21e-4) | 0.0168 (sd 0.0068; 0.0087..0.0246) | 0.1679 (0.0680) | 4.44e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 320000 | 5 | 0.0036 (sd 0.0010; 0.0022..0.0047) | 0.0028 (sd 0.0013; 0.0015..0.0047) | -3.51e-4 (sd 2.87e-4; -7.77e-4..-1.20e-5) | 0.0114 (sd 0.0031; 0.0062..0.0144) | 0.1144 (0.0314) | 8.88e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 640000 | 5 | 0.0025 (sd 0.0011; 0.0015..0.0040) | 0.0015 (sd 4.83e-4; 8.24e-4..0.0020) | -2.01e-4 (sd 2.19e-4; -5.75e-4..-3.65e-6) | 0.0074 (sd 0.0038; 0.0041..0.0123) | 0.0739 (0.0381) | 1.11e-15 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 1280000 | 5 | 0.0018 (sd 6.63e-4; 0.0011..0.0029) | 0.0012 (sd 2.88e-4; 8.29e-4..0.0015) | -1.28e-4 (sd 1.53e-4; -3.02e-4..-9.06e-7) | 0.0067 (sd 0.0018; 0.0054..0.0098) | 0.0675 (0.0181) | 1.55e-15 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 2560000 | 5 | 8.77e-4 (sd 3.80e-4; 3.21e-4..0.0013) | 6.05e-4 (sd 2.70e-4; 3.19e-4..9.70e-4) | -3.31e-4 (sd 4.24e-4; -9.56e-4..1.42e-6) | 0.0030 (sd 9.46e-4; 0.0016..0.0039) | 0.0301 (0.0095) | 6.66e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 5120000 | 5 | 8.17e-4 (sd 9.64e-5; 7.02e-4..9.60e-4) | 6.58e-4 (sd 1.28e-4; 4.80e-4..8.30e-4) | -1.38e-4 (sd 1.76e-4; -3.48e-4..-1.26e-6) | 0.0033 (sd 4.11e-4; 0.0027..0.0038) | 0.0333 (0.0041) | 4.44e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |

Engine: MCCFR mwcli build 2e68f567199245a4 (sha256 28c32ebe60e1...), threads 1, memory 256 MiB, 18.7010 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0165 (sd 0.0115; 0.0034..0.0325) | 0.0115 (sd 0.0060; 0.0027..0.0169) | -0.0034 (sd 0.0032; -0.0075..8.06e-4) | 0.0641 (sd 0.0383; 0.0174..0.1035) | 0.6412 (0.3826) | 4.44e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95, hu-exploitability) |
| 20000 | 5 | 0.0105 (sd 0.0029; 0.0063..0.0143) | 0.0078 (sd 0.0043; 0.0035..0.0143) | -0.0010 (sd 7.67e-4; -0.0019..-2.35e-4) | 0.0358 (sd 0.0090; 0.0221..0.0443) | 0.3580 (0.0901) | 8.88e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 40000 | 5 | 0.0106 (sd 0.0067; 0.0028..0.0200) | 0.0092 (sd 0.0065; 0.0028..0.0200) | -2.31e-4 (sd 4.11e-4; -8.17e-4..2.79e-4) | 0.0314 (sd 0.0177; 0.0080..0.0533) | 0.3137 (0.1769) | 4.44e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 80000 | 5 | 0.0057 (sd 0.0034; 0.0023..0.0104) | 0.0044 (sd 0.0035; 0.0012..0.0104) | -0.0013 (sd 0.0018; -0.0040..5.75e-5) | 0.0210 (sd 0.0162; 0.0065..0.0457) | 0.2103 (0.1624) | 6.66e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 160000 | 5 | 0.0043 (sd 0.0017; 0.0025..0.0065) | 0.0028 (sd 0.0018; 9.92e-4..0.0055) | -0.0013 (sd 0.0021; -0.0050..2.21e-4) | 0.0168 (sd 0.0068; 0.0087..0.0246) | 0.1679 (0.0680) | 4.44e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 320000 | 5 | 0.0036 (sd 0.0010; 0.0022..0.0047) | 0.0028 (sd 0.0013; 0.0015..0.0047) | -3.51e-4 (sd 2.87e-4; -7.77e-4..-1.20e-5) | 0.0114 (sd 0.0031; 0.0062..0.0144) | 0.1144 (0.0314) | 8.88e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 640000 | 5 | 0.0025 (sd 0.0011; 0.0015..0.0040) | 0.0015 (sd 4.83e-4; 8.24e-4..0.0020) | -2.01e-4 (sd 2.19e-4; -5.75e-4..-3.65e-6) | 0.0074 (sd 0.0038; 0.0041..0.0123) | 0.0739 (0.0381) | 1.11e-15 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 1280000 | 5 | 0.0018 (sd 6.63e-4; 0.0011..0.0029) | 0.0012 (sd 2.88e-4; 8.29e-4..0.0015) | -1.28e-4 (sd 1.53e-4; -3.02e-4..-9.06e-7) | 0.0067 (sd 0.0018; 0.0054..0.0098) | 0.0675 (0.0181) | 1.55e-15 | insufficiently-trained (R4: seed-stability, ev-ci95) |
| 2560000 | 5 | 8.77e-4 (sd 3.80e-4; 3.21e-4..0.0013) | 6.05e-4 (sd 2.70e-4; 3.19e-4..9.70e-4) | -3.31e-4 (sd 4.24e-4; -9.56e-4..1.42e-6) | 0.0030 (sd 9.46e-4; 0.0016..0.0039) | 0.0301 (0.0095) | 6.66e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 5120000 | 5 | 8.17e-4 (sd 9.64e-5; 7.02e-4..9.60e-4) | 6.58e-4 (sd 1.28e-4; 4.80e-4..8.30e-4) | -1.38e-4 (sd 1.76e-4; -3.48e-4..-1.26e-6) | 0.0033 (sd 4.11e-4; 0.0027..0.0038) | 0.0333 (0.0041) | 4.44e-16 | insufficiently-trained (R4: seed-stability, ev-ci95) |

Engine: DCFR: SCRATCH harness tests/fixtures/m65/dcfr-tree/husolve.c linked against solver.c/cfg.c/json.c of em536 src 5218f7f (sha256 in dcfr/SOURCE-SHA256.txt); NOT mwcli --hu-solve (sha256 fe7a5b8f1038...), threads 1, 0.2020 s.

| iterations (run) | max distance | aggregate max distance | seat 0 value error (bb) | exploitability bb: solver (as printed) / double | % of pot: solver / double | DCFR - indep. (bb) | class (rule) |
|---|---|---|---|---|---|---|---|
| 10 (10) | 0.1614 | 0.1614 | -0.0782 | 0.459668 / 0.4597 | 4.5967 / 4.5967 | -0.000082 | insufficiently-trained (R4: hu-exploitability, budget-stability) |
| 20 (20) | 0.0751 | 0.0751 | -0.0088 | 0.204271 / 0.2043 | 2.0427 / 2.0427 | 0.000021 | insufficiently-trained (R4: hu-exploitability, budget-stability) |
| 40 (40) | 0.0392 | 0.0201 | 0.0076 | 0.148281 / 0.1483 | 1.4828 / 1.4828 | 0.000031 | insufficiently-trained (R4: hu-exploitability) |
| 80 (80) | 0.0178 | 0.0178 | 0.0019 | 0.071318 / 0.0713 | 0.7132 / 0.7131 | 0.000068 | insufficiently-trained (R4: budget-stability) |
| 160 (160) | 0.0067 | 0.0067 | -3.89e-4 | 0.031251 / 0.0313 | 0.3125 / 0.3125 | 0.000001 | approximate (R5) |
| 320 (320) | 0.0039 | 0.0025 | -9.75e-5 | 0.015955 / 0.0160 | 0.1596 / 0.1598 | -0.000045 | approximate (R5) |
| 640 (640) | 0.0024 | 0.0024 | -9.60e-6 | 0.007013 / 0.0070 | 0.0701 / 0.0700 | 0.000013 | approximate (R5) |
| 1280 (1280) | 0.0013 | 0.0013 | 3.90e-6 | 0.004000 / 0.0040 | 0.0400 / 0.0400 | -0.000000 | approximate (R5) |
| 2560 (2560) | 6.00e-4 | 6.00e-4 | -1.20e-6 | 0.002028 / 0.0020 | 0.0203 / 0.0203 | 0.000028 | approximate (R5) |
| 5120 (5120) | 3.00e-4 | 3.00e-4 | 6.00e-7 | 0.001225 / 0.0012 | 0.0123 / 0.0122 | -0.000025 | approximate (R5) |

Targets at 5120000 deals (akq-river:mccfr, 5 seeds):

| target | equilibrium interval | engine mean (sd; min..max) | distance, mean |
|---|---|---|---|
| node[] seat 0 bet (aggregate) | [0.7500, 0.7500] | 0.7497 (sd 3.03e-4; 0.7495..0.7502) | 4.00e-4 |
| node[] seat 0 QdQh bet | [0.5000, 0.5000] | 0.4994 (sd 5.74e-4; 0.4990..0.5005) | 7.41e-4 |
| node[] seat 0 AdAh bet | [1.0000, 1.0000] | 0.9999 (sd 7.92e-5; 0.9998..1.0000) | 6.34e-5 |
| node[0] seat 1 bet (aggregate) | [0, 0.5000] | 0.1072 (sd 0.1179; 0.0049..0.3081) | 0 |
| node[0] seat 1 KdKh bet | [0, 0.5000] | 0.1072 (sd 0.1179; 0.0049..0.3081) | 0 |
| node[1] seat 1 call (aggregate) | [0.5000, 0.5000] | 0.5003 (sd 6.47e-4; 0.4993..0.5008) | 5.88e-4 |
| node[1] seat 1 KdKh call | [0.5000, 0.5000] | 0.5003 (sd 6.47e-4; 0.4993..0.5008) | 5.88e-4 |


### clairvoyance-s050

clairvoyance river, half street: nuts (2 combos) and air (3 combos) vs a bluff catcher (2 combos), bet 0.5 pot. Known answer: closed form (clairvoyance, s = 0.5). Seat values (bb): 5.3333 / 4.6667; starting pot 10 bb.

Engine: MCCFR mwcli build 683c99a5df15e7a1 (sha256 a535f7426739...), threads 1, memory 256 MiB, 15.6810 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0195 (sd 0.0087; 0.0090..0.0276) | 0.0195 (sd 0.0087; 0.0090..0.0276) | -1.15e-4 (sd 0.0035; -0.0050..0.0043) | 0.0525 (sd 0.0230; 0.0229..0.0797) | 0.5252 (0.2296) | 9.78e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 20000 | 5 | 0.0096 (sd 0.0062; 0.0042..0.0193) | 0.0096 (sd 0.0062; 0.0042..0.0193) | -2.83e-4 (sd 4.38e-4; -9.68e-4..1.30e-4) | 0.0186 (sd 0.0094; 0.0059..0.0278) | 0.1860 (0.0941) | 7.11e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 40000 | 5 | 0.0086 (sd 0.0080; 0.0025..0.0221) | 0.0086 (sd 0.0080; 0.0025..0.0221) | 1.14e-4 (sd 2.60e-4; -1.63e-4..4.25e-4) | 0.0165 (sd 0.0101; 0.0070..0.0275) | 0.1653 (0.1012) | 5.34e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 80000 | 5 | 0.0055 (sd 0.0059; 0.0014..0.0158) | 0.0055 (sd 0.0059; 0.0014..0.0158) | -1.29e-4 (sd 3.29e-4; -7.13e-4..7.51e-5) | 0.0105 (sd 0.0079; 0.0042..0.0233) | 0.1051 (0.0791) | 8.00e-16 | insufficiently-trained (R4: seed-stability) |
| 160000 | 5 | 0.0024 (sd 0.0020; 4.19e-4..0.0058) | 0.0024 (sd 0.0020; 4.19e-4..0.0058) | -2.06e-5 (sd 5.10e-5; -1.02e-4..3.73e-5) | 0.0054 (sd 0.0034; 0.0020..0.0094) | 0.0544 (0.0341) | 8.88e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0025 (sd 0.0015; 7.33e-4..0.0044) | 0.0025 (sd 0.0015; 7.33e-4..0.0044) | -1.03e-5 (sd 2.33e-5; -3.89e-5..1.55e-5) | 0.0043 (sd 0.0016; 0.0015..0.0056) | 0.0433 (0.0164) | 8.88e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0015 (sd 6.09e-4; 8.19e-4..0.0021) | 0.0015 (sd 6.09e-4; 8.19e-4..0.0021) | -6.29e-6 (sd 2.51e-5; -4.96e-5..1.50e-5) | 0.0042 (sd 0.0021; 0.0011..0.0062) | 0.0416 (0.0214) | 5.33e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 1280000 | 5 | 8.43e-4 (sd 5.67e-4; 2.90e-4..0.0015) | 8.43e-4 (sd 5.67e-4; 2.90e-4..0.0015) | 7.51e-7 (sd 2.50e-6; -1.74e-6..3.62e-6) | 0.0021 (sd 9.29e-4; 9.17e-4..0.0034) | 0.0209 (0.0093) | 1.24e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 2560000 | 5 | 6.02e-4 (sd 3.74e-4; 1.68e-4..0.0010) | 6.02e-4 (sd 3.74e-4; 1.68e-4..0.0010) | 9.62e-8 (sd 8.27e-7; -1.13e-6..8.76e-7) | 0.0012 (sd 3.98e-4; 8.48e-4..0.0019) | 0.0120 (0.0040) | 3.55e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 5120000 | 5 | 5.57e-4 (sd 2.74e-4; 2.53e-4..9.85e-4) | 5.57e-4 (sd 2.74e-4; 2.53e-4..9.85e-4) | 3.09e-7 (sd 1.55e-6; -1.82e-6..1.80e-6) | 0.0014 (sd 6.03e-4; 7.60e-4..0.0023) | 0.0138 (0.0060) | 1.07e-15 | insufficiently-trained (R4: seed-stability) |

Engine: MCCFR mwcli build 2e68f567199245a4 (sha256 28c32ebe60e1...), threads 1, memory 256 MiB, 14.6590 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0195 (sd 0.0087; 0.0090..0.0276) | 0.0195 (sd 0.0087; 0.0090..0.0276) | -1.15e-4 (sd 0.0035; -0.0050..0.0043) | 0.0525 (sd 0.0230; 0.0229..0.0797) | 0.5252 (0.2296) | 9.78e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 20000 | 5 | 0.0096 (sd 0.0062; 0.0042..0.0193) | 0.0096 (sd 0.0062; 0.0042..0.0193) | -2.83e-4 (sd 4.38e-4; -9.68e-4..1.30e-4) | 0.0186 (sd 0.0094; 0.0059..0.0278) | 0.1860 (0.0941) | 7.11e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 40000 | 5 | 0.0086 (sd 0.0080; 0.0025..0.0221) | 0.0086 (sd 0.0080; 0.0025..0.0221) | 1.14e-4 (sd 2.60e-4; -1.63e-4..4.25e-4) | 0.0165 (sd 0.0101; 0.0070..0.0275) | 0.1653 (0.1012) | 5.34e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 80000 | 5 | 0.0055 (sd 0.0059; 0.0014..0.0158) | 0.0055 (sd 0.0059; 0.0014..0.0158) | -1.29e-4 (sd 3.29e-4; -7.13e-4..7.51e-5) | 0.0105 (sd 0.0079; 0.0042..0.0233) | 0.1051 (0.0791) | 8.00e-16 | insufficiently-trained (R4: seed-stability) |
| 160000 | 5 | 0.0024 (sd 0.0020; 4.19e-4..0.0058) | 0.0024 (sd 0.0020; 4.19e-4..0.0058) | -2.06e-5 (sd 5.10e-5; -1.02e-4..3.73e-5) | 0.0054 (sd 0.0034; 0.0020..0.0094) | 0.0544 (0.0341) | 8.88e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0025 (sd 0.0015; 7.33e-4..0.0044) | 0.0025 (sd 0.0015; 7.33e-4..0.0044) | -1.03e-5 (sd 2.33e-5; -3.89e-5..1.55e-5) | 0.0043 (sd 0.0016; 0.0015..0.0056) | 0.0433 (0.0164) | 8.88e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0015 (sd 6.09e-4; 8.19e-4..0.0021) | 0.0015 (sd 6.09e-4; 8.19e-4..0.0021) | -6.29e-6 (sd 2.51e-5; -4.96e-5..1.50e-5) | 0.0042 (sd 0.0021; 0.0011..0.0062) | 0.0416 (0.0214) | 5.33e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 1280000 | 5 | 8.43e-4 (sd 5.67e-4; 2.90e-4..0.0015) | 8.43e-4 (sd 5.67e-4; 2.90e-4..0.0015) | 7.51e-7 (sd 2.50e-6; -1.74e-6..3.62e-6) | 0.0021 (sd 9.29e-4; 9.17e-4..0.0034) | 0.0209 (0.0093) | 1.24e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 2560000 | 5 | 6.02e-4 (sd 3.74e-4; 1.68e-4..0.0010) | 6.02e-4 (sd 3.74e-4; 1.68e-4..0.0010) | 9.62e-8 (sd 8.27e-7; -1.13e-6..8.76e-7) | 0.0012 (sd 3.98e-4; 8.48e-4..0.0019) | 0.0120 (0.0040) | 3.55e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 5120000 | 5 | 5.57e-4 (sd 2.74e-4; 2.53e-4..9.85e-4) | 5.57e-4 (sd 2.74e-4; 2.53e-4..9.85e-4) | 3.09e-7 (sd 1.55e-6; -1.82e-6..1.80e-6) | 0.0014 (sd 6.03e-4; 7.60e-4..0.0023) | 0.0138 (0.0060) | 1.07e-15 | insufficiently-trained (R4: seed-stability) |

Engine: DCFR: SCRATCH harness tests/fixtures/m65/dcfr-tree/husolve.c linked against solver.c/cfg.c/json.c of em536 src 5218f7f (sha256 in dcfr/SOURCE-SHA256.txt); NOT mwcli --hu-solve (sha256 fe7a5b8f1038...), threads 1, 0.1420 s.

| iterations (run) | max distance | aggregate max distance | seat 0 value error (bb) | exploitability bb: solver (as printed) / double | % of pot: solver / double | DCFR - indep. (bb) | class (rule) |
|---|---|---|---|---|---|---|---|
| 10 (10) | 0.0222 | 0.0222 | 0.0025 | 0.060128 / 0.0601 | 0.6013 / 0.6013 | 0.000028 | approximate (R5) |
| 20 (20) | 0.0327 | 0.0327 | 0.0046 | 0.079653 / 0.0796 | 0.7965 / 0.7964 | 0.000053 | approximate (R5) |
| 40 (40) | 0.0143 | 0.0143 | 1.71e-4 | 0.018237 / 0.0182 | 0.1824 / 0.1823 | -0.000063 | approximate (R5) |
| 80 (80) | 0.0018 | 0.0018 | 1.87e-5 | 0.007950 / 0.0079 | 0.0795 / 0.0794 | -0.000000 | approximate (R5) |
| 160 (160) | 0.0011 | 0.0011 | 1.55e-5 | 0.005597 / 0.0056 | 0.0560 / 0.0559 | -0.000103 | approximate (R5) |
| 320 (320) | 3.67e-4 | 3.67e-4 | 9.17e-7 | 0.001531 / 0.0015 | 0.0153 / 0.0153 | -0.000169 | approximate (R5) |
| 640 (640) | 8.33e-4 | 8.33e-4 | -1.33e-6 | 0.001005 / 0.0010 | 0.0100 / 0.0101 | -0.000095 | approximate (R5) |
| 1280 (1280) | 1.33e-4 | 1.33e-4 | 1.47e-7 | 0.000585 / 5.93e-4 | 0.0058 / 0.0059 | 0.000085 | approximate (R5) |
| 2560 (2560) | 1.33e-4 | 1.33e-4 | 2.67e-8 | 0.000267 / 2.44e-4 | 0.0027 / 0.0024 | 0.000067 | approximate (R5) |
| 5120 (5120) | 4.67e-5 | 4.67e-5 | -2.33e-8 | 0.000063 / 6.44e-5 | 6.33e-4 / 6.44e-4 | -0.000087 | approximate (R5) |

Targets at 5120000 deals (clairvoyance-s050:mccfr, 5 seeds):

| target | equilibrium interval | engine mean (sd; min..max) | distance, mean |
|---|---|---|---|
| node[] seat 0 bet (aggregate) | [0.5333, 0.5333] | 0.5332 (sd 2.15e-4; 0.5329..0.5335) | 1.90e-4 |
| node[] seat 0 AdAh bet | [1.0000, 1.0000] | 1.0000 (sd 8.94e-13; 1.0000..1.0000) | 0 |
| node[] seat 0 AcAs bet | [1.0000, 1.0000] | 1.0000 (sd 3.61e-11; 1.0000..1.0000) | 0 |
| node[] seat 0 QcQd bet | [0, 0.6667] | 0.2072 (sd 0.2165; 0.0706..0.5891) | 0 |
| node[] seat 0 QhQs bet | [0, 0.6667] | 0.2827 (sd 0.2051; 0.0409..0.4963) | 0 |
| node[] seat 0 QdQh bet | [0, 0.6667] | 0.1762 (sd 0.1666; 0.0371..0.4463) | 0 |
| node[1] seat 1 call (aggregate) | [0.6667, 0.6667] | 0.6672 (sd 2.96e-4; 0.6669..0.6677) | 5.32e-4 |
| node[1] seat 1 KcKd call | [0.3333, 1.0000] | 0.6401 (sd 0.1354; 0.5036..0.8606) | 0 |
| node[1] seat 1 KhKs call | [0.3333, 1.0000] | 0.6942 (sd 0.1354; 0.4739..0.8302) | 0 |


### clairvoyance-s200

clairvoyance river, half street: nuts (2 combos) and air (3 combos) vs a bluff catcher (2 combos), bet 2 pot. Known answer: closed form (clairvoyance, s = 2). Seat values (bb): 6.6667 / 3.3333; starting pot 10 bb.

Engine: MCCFR mwcli build 683c99a5df15e7a1 (sha256 a535f7426739...), threads 1, memory 256 MiB, 15.5300 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0123 (sd 0.0063; 0.0057..0.0224) | 0.0123 (sd 0.0063; 0.0057..0.0224) | 0.0020 (sd 0.0025; -2.61e-4..0.0058) | 0.0914 (sd 0.0482; 0.0312..0.1466) | 0.9140 (0.4820) | 1.55e-15 | insufficiently-trained (R4: seed-stability, budget-stability, hu-exploitability) |
| 20000 | 5 | 0.0073 (sd 0.0040; 0.0033..0.0121) | 0.0073 (sd 0.0040; 0.0033..0.0121) | 7.35e-4 (sd 0.0011; -2.18e-4..0.0025) | 0.0568 (sd 0.0425; 0.0253..0.1303) | 0.5680 (0.4246) | 1.15e-15 | insufficiently-trained (R4: seed-stability, budget-stability, hu-exploitability) |
| 40000 | 5 | 0.0044 (sd 0.0032; 0.0013..0.0086) | 0.0044 (sd 0.0032; 0.0013..0.0086) | -3.06e-5 (sd 6.93e-4; -0.0011..8.92e-4) | 0.0355 (sd 0.0291; 0.0058..0.0782) | 0.3555 (0.2912) | 7.11e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 80000 | 5 | 0.0051 (sd 0.0020; 0.0024..0.0071) | 0.0051 (sd 0.0020; 0.0024..0.0071) | -2.14e-4 (sd 6.49e-4; -0.0013..3.45e-4) | 0.0371 (sd 0.0170; 0.0199..0.0655) | 0.3711 (0.1698) | 1.47e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 160000 | 5 | 0.0036 (sd 0.0021; 0.0010..0.0069) | 0.0036 (sd 0.0021; 0.0010..0.0069) | -8.12e-5 (sd 2.32e-4; -4.27e-4..1.61e-4) | 0.0276 (sd 0.0130; 0.0059..0.0378) | 0.2756 (0.1298) | 7.08e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0027 (sd 0.0017; 8.69e-4..0.0051) | 0.0027 (sd 0.0017; 8.69e-4..0.0051) | -8.75e-5 (sd 9.37e-5; -1.71e-4..3.30e-5) | 0.0200 (sd 0.0118; 0.0055..0.0308) | 0.1996 (0.1182) | 1.11e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0017 (sd 8.39e-4; 7.32e-4..0.0029) | 0.0017 (sd 8.39e-4; 7.32e-4..0.0029) | 5.94e-6 (sd 8.10e-5; -1.29e-4..7.20e-5) | 0.0134 (sd 0.0052; 0.0086..0.0220) | 0.1339 (0.0520) | 1.29e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 1280000 | 5 | 9.18e-4 (sd 6.04e-4; 4.67e-4..0.0020) | 9.18e-4 (sd 6.04e-4; 4.67e-4..0.0020) | 1.03e-5 (sd 1.70e-5; -5.82e-6..3.91e-5) | 0.0058 (sd 0.0031; 0.0034..0.0112) | 0.0582 (0.0312) | 7.99e-16 | insufficiently-trained (R4: seed-stability) |
| 2560000 | 5 | 7.91e-4 (sd 2.28e-4; 5.88e-4..0.0011) | 7.91e-4 (sd 2.28e-4; 5.88e-4..0.0011) | -1.69e-6 (sd 1.25e-5; -1.55e-5..1.81e-5) | 0.0058 (sd 0.0014; 0.0037..0.0072) | 0.0580 (0.0144) | 1.07e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 5120000 | 5 | 7.13e-4 (sd 2.29e-4; 3.56e-4..8.95e-4) | 7.13e-4 (sd 2.29e-4; 3.56e-4..8.95e-4) | 3.47e-6 (sd 9.18e-6; -3.20e-6..1.91e-5) | 0.0050 (sd 0.0015; 0.0030..0.0072) | 0.0496 (0.0152) | 2.44e-15 | insufficiently-trained (R4: seed-stability) |

Engine: MCCFR mwcli build 2e68f567199245a4 (sha256 28c32ebe60e1...), threads 1, memory 256 MiB, 15.5610 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0123 (sd 0.0063; 0.0057..0.0224) | 0.0123 (sd 0.0063; 0.0057..0.0224) | 0.0020 (sd 0.0025; -2.61e-4..0.0058) | 0.0914 (sd 0.0482; 0.0312..0.1466) | 0.9140 (0.4820) | 1.55e-15 | insufficiently-trained (R4: seed-stability, budget-stability, hu-exploitability) |
| 20000 | 5 | 0.0073 (sd 0.0040; 0.0033..0.0121) | 0.0073 (sd 0.0040; 0.0033..0.0121) | 7.35e-4 (sd 0.0011; -2.18e-4..0.0025) | 0.0568 (sd 0.0425; 0.0253..0.1303) | 0.5680 (0.4246) | 1.15e-15 | insufficiently-trained (R4: seed-stability, budget-stability, hu-exploitability) |
| 40000 | 5 | 0.0044 (sd 0.0032; 0.0013..0.0086) | 0.0044 (sd 0.0032; 0.0013..0.0086) | -3.06e-5 (sd 6.93e-4; -0.0011..8.92e-4) | 0.0355 (sd 0.0291; 0.0058..0.0782) | 0.3555 (0.2912) | 7.11e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 80000 | 5 | 0.0051 (sd 0.0020; 0.0024..0.0071) | 0.0051 (sd 0.0020; 0.0024..0.0071) | -2.14e-4 (sd 6.49e-4; -0.0013..3.45e-4) | 0.0371 (sd 0.0170; 0.0199..0.0655) | 0.3711 (0.1698) | 1.47e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 160000 | 5 | 0.0036 (sd 0.0021; 0.0010..0.0069) | 0.0036 (sd 0.0021; 0.0010..0.0069) | -8.12e-5 (sd 2.32e-4; -4.27e-4..1.61e-4) | 0.0276 (sd 0.0130; 0.0059..0.0378) | 0.2756 (0.1298) | 7.08e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0027 (sd 0.0017; 8.69e-4..0.0051) | 0.0027 (sd 0.0017; 8.69e-4..0.0051) | -8.75e-5 (sd 9.37e-5; -1.71e-4..3.30e-5) | 0.0200 (sd 0.0118; 0.0055..0.0308) | 0.1996 (0.1182) | 1.11e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0017 (sd 8.39e-4; 7.32e-4..0.0029) | 0.0017 (sd 8.39e-4; 7.32e-4..0.0029) | 5.94e-6 (sd 8.10e-5; -1.29e-4..7.20e-5) | 0.0134 (sd 0.0052; 0.0086..0.0220) | 0.1339 (0.0520) | 1.29e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 1280000 | 5 | 9.18e-4 (sd 6.04e-4; 4.67e-4..0.0020) | 9.18e-4 (sd 6.04e-4; 4.67e-4..0.0020) | 1.03e-5 (sd 1.70e-5; -5.82e-6..3.91e-5) | 0.0058 (sd 0.0031; 0.0034..0.0112) | 0.0582 (0.0312) | 7.99e-16 | insufficiently-trained (R4: seed-stability) |
| 2560000 | 5 | 7.91e-4 (sd 2.28e-4; 5.88e-4..0.0011) | 7.91e-4 (sd 2.28e-4; 5.88e-4..0.0011) | -1.69e-6 (sd 1.25e-5; -1.55e-5..1.81e-5) | 0.0058 (sd 0.0014; 0.0037..0.0072) | 0.0580 (0.0144) | 1.07e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 5120000 | 5 | 7.13e-4 (sd 2.29e-4; 3.56e-4..8.95e-4) | 7.13e-4 (sd 2.29e-4; 3.56e-4..8.95e-4) | 3.47e-6 (sd 9.18e-6; -3.20e-6..1.91e-5) | 0.0050 (sd 0.0015; 0.0030..0.0072) | 0.0496 (0.0152) | 2.44e-15 | insufficiently-trained (R4: seed-stability) |

Engine: DCFR: SCRATCH harness tests/fixtures/m65/dcfr-tree/husolve.c linked against solver.c/cfg.c/json.c of em536 src 5218f7f (sha256 in dcfr/SOURCE-SHA256.txt); NOT mwcli --hu-solve (sha256 fe7a5b8f1038...), threads 1, 0.1410 s.

| iterations (run) | max distance | aggregate max distance | seat 0 value error (bb) | exploitability bb: solver (as printed) / double | % of pot: solver / double | DCFR - indep. (bb) | class (rule) |
|---|---|---|---|---|---|---|---|
| 10 (10) | 0.0513 | 0.0513 | 0.0371 | 0.353144 / 0.3531 | 3.5314 / 3.5312 | 0.000244 | insufficiently-trained (R4: hu-exploitability, budget-stability) |
| 20 (20) | 0.0135 | 0.0135 | -0.0040 | 0.174307 / 0.1743 | 1.7431 / 1.7430 | -0.000093 | insufficiently-trained (R4: hu-exploitability) |
| 40 (40) | 0.0163 | 0.0163 | -0.0018 | 0.100004 / 0.1000 | 1.0000 / 1.0003 | -0.000096 | insufficiently-trained (R4: hu-exploitability) |
| 80 (80) | 0.0049 | 0.0049 | -3.64e-4 | 0.043977 / 0.0440 | 0.4398 / 0.4401 | -0.000423 | approximate (R5) |
| 160 (160) | 0.0030 | 0.0030 | 6.82e-5 | 0.017835 / 0.0179 | 0.1784 / 0.1785 | -0.000065 | approximate (R5) |
| 320 (320) | 0.0019 | 0.0019 | 1.93e-5 | 0.013254 / 0.0133 | 0.1325 / 0.1328 | 0.000254 | approximate (R5) |
| 640 (640) | 0.0013 | 0.0013 | 7.85e-6 | 0.006061 / 0.0061 | 0.0606 / 0.0605 | -0.000039 | approximate (R5) |
| 1280 (1280) | 2.67e-4 | 2.67e-4 | -1.23e-6 | 0.002773 / 0.0028 | 0.0277 / 0.0279 | 0.000173 | approximate (R5) |
| 2560 (2560) | 9.33e-5 | 9.33e-5 | 9.33e-8 | 0.001022 / 0.0011 | 0.0102 / 0.0105 | -0.000078 | approximate (R5) |
| 5120 (5120) | 8.67e-5 | 8.67e-5 | 1.73e-7 | 0.000966 / 9.82e-4 | 0.0097 / 0.0098 | 0.000266 | approximate (R5) |

Targets at 5120000 deals (clairvoyance-s200:mccfr, 5 seeds):

| target | equilibrium interval | engine mean (sd; min..max) | distance, mean |
|---|---|---|---|
| node[] seat 0 bet (aggregate) | [0.6667, 0.6667] | 0.6661 (sd 4.76e-4; 0.6658..0.6669) | 6.31e-4 |
| node[] seat 0 AdAh bet | [1.0000, 1.0000] | 1.0000 (sd 5.79e-11; 1.0000..1.0000) | 0 |
| node[] seat 0 AcAs bet | [1.0000, 1.0000] | 1.0000 (sd 3.72e-13; 1.0000..1.0000) | 0 |
| node[] seat 0 QcQd bet | [0, 1.0000] | 0.2940 (sd 0.1496; 0.0996..0.4861) | 0 |
| node[] seat 0 QhQs bet | [0, 1.0000] | 0.4513 (sd 0.1469; 0.2957..0.6881) | 0 |
| node[] seat 0 QdQh bet | [0, 1.0000] | 0.5852 (sd 0.1562; 0.4496..0.8554) | 0 |
| node[1] seat 1 call (aggregate) | [0.3333, 0.3333] | 0.3333 (sd 5.10e-4; 0.3327..0.3341) | 3.51e-4 |
| node[1] seat 1 KcKd call | [0, 0.6667] | 0.4402 (sd 0.0363; 0.3857..0.4870) | 0 |
| node[1] seat 1 KhKs call | [0, 0.6667] | 0.2264 (sd 0.0367; 0.1784..0.2810) | 0 |


### halfstreet-s050-r13

[0,1]-style half-street game with folding, 13 hand ranks (7 bettor, 6 caller, interleaved), bet 0.5 pot. Known answer: exact LP of the discrete game (showdown order by enumeration); continuous closed form as the limit. Seat values (bb): 5.7143 / 4.2857; starting pot 10 bb.

Engine: MCCFR mwcli build 683c99a5df15e7a1 (sha256 a535f7426739...), threads 1, memory 256 MiB, 15.8100 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0599 (sd 0.0409; 0.0219..0.1208) | 0.0294 (sd 0.0165; 0.0173..0.0570) | -0.0093 (sd 0.0066; -0.0190..-0.0011) | 0.0305 (sd 0.0133; 0.0086..0.0415) | 0.3048 (0.1327) | 9.30e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 20000 | 5 | 0.0434 (sd 0.0349; 0.0107..0.1030) | 0.0155 (sd 0.0133; 0.0018..0.0375) | -0.0055 (sd 0.0023; -0.0076..-0.0030) | 0.0269 (sd 0.0069; 0.0146..0.0309) | 0.2690 (0.0692) | 1.27e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 40000 | 5 | 0.0121 (sd 0.0078; 0.0071..0.0257) | 0.0074 (sd 0.0040; 9.05e-4..0.0117) | -0.0011 (sd 6.73e-4; -0.0021..-3.34e-4) | 0.0128 (sd 0.0024; 0.0108..0.0156) | 0.1283 (0.0244) | 4.23e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 80000 | 5 | 0.0335 (sd 0.0245; 0.0026..0.0655) | 0.0141 (sd 0.0074; 0.0026..0.0223) | -0.0025 (sd 0.0031; -0.0066..9.29e-4) | 0.0160 (sd 0.0086; 0.0065..0.0298) | 0.1601 (0.0858) | 7.42e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 160000 | 5 | 0.0236 (sd 0.0124; 0.0043..0.0344) | 0.0056 (sd 0.0041; 4.94e-4..0.0106) | -0.0034 (sd 0.0029; -0.0079..-4.20e-5) | 0.0084 (sd 0.0041; 0.0020..0.0122) | 0.0838 (0.0407) | 1.12e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0162 (sd 0.0136; 0.0082..0.0404) | 0.0041 (sd 0.0021; 0.0013..0.0072) | -0.0013 (sd 7.47e-4; -0.0023..-4.96e-4) | 0.0060 (sd 0.0029; 0.0033..0.0097) | 0.0600 (0.0293) | 6.77e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0120 (sd 0.0065; 0.0055..0.0218) | 0.0036 (sd 0.0036; 1.07e-5..0.0077) | -0.0010 (sd 8.37e-4; -0.0019..7.50e-5) | 0.0051 (sd 8.71e-4; 0.0039..0.0061) | 0.0510 (0.0087) | 5.92e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 1280000 | 5 | 0.0061 (sd 0.0030; 0.0015..0.0097) | 0.0029 (sd 0.0022; 8.24e-4..0.0065) | -8.80e-4 (sd 5.03e-4; -0.0016..-4.12e-4) | 0.0047 (sd 0.0024; 0.0013..0.0073) | 0.0465 (0.0242) | 8.25e-16 | insufficiently-trained (R4: seed-stability) |
| 2560000 | 5 | 0.0027 (sd 0.0013; 0.0014..0.0045) | 0.0014 (sd 0.0013; 4.51e-5..0.0034) | -2.66e-4 (sd 1.37e-4; -4.09e-4..-1.17e-4) | 0.0024 (sd 0.0017; 7.46e-4..0.0050) | 0.0243 (0.0175) | 1.14e-15 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 5120000 | 5 | 0.0023 (sd 0.0012; 8.12e-4..0.0036) | 6.49e-4 (sd 5.56e-4; 1.64e-4..0.0015) | -2.31e-4 (sd 1.71e-4; -4.17e-4..-1.49e-5) | 0.0018 (sd 6.88e-4; 0.0011..0.0028) | 0.0176 (0.0069) | 4.65e-16 | insufficiently-trained (R4: seed-stability) |

Engine: MCCFR mwcli build 2e68f567199245a4 (sha256 28c32ebe60e1...), threads 1, memory 256 MiB, 15.1390 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.0599 (sd 0.0409; 0.0219..0.1208) | 0.0294 (sd 0.0165; 0.0173..0.0570) | -0.0093 (sd 0.0066; -0.0190..-0.0011) | 0.0305 (sd 0.0133; 0.0086..0.0415) | 0.3048 (0.1327) | 9.30e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 20000 | 5 | 0.0434 (sd 0.0349; 0.0107..0.1030) | 0.0155 (sd 0.0133; 0.0018..0.0375) | -0.0055 (sd 0.0023; -0.0076..-0.0030) | 0.0269 (sd 0.0069; 0.0146..0.0309) | 0.2690 (0.0692) | 1.27e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 40000 | 5 | 0.0121 (sd 0.0078; 0.0071..0.0257) | 0.0074 (sd 0.0040; 9.05e-4..0.0117) | -0.0011 (sd 6.73e-4; -0.0021..-3.34e-4) | 0.0128 (sd 0.0024; 0.0108..0.0156) | 0.1283 (0.0244) | 4.23e-16 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 80000 | 5 | 0.0335 (sd 0.0245; 0.0026..0.0655) | 0.0141 (sd 0.0074; 0.0026..0.0223) | -0.0025 (sd 0.0031; -0.0066..9.29e-4) | 0.0160 (sd 0.0086; 0.0065..0.0298) | 0.1601 (0.0858) | 7.42e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 160000 | 5 | 0.0236 (sd 0.0124; 0.0043..0.0344) | 0.0056 (sd 0.0041; 4.94e-4..0.0106) | -0.0034 (sd 0.0029; -0.0079..-4.20e-5) | 0.0084 (sd 0.0041; 0.0020..0.0122) | 0.0838 (0.0407) | 1.12e-15 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0162 (sd 0.0136; 0.0082..0.0404) | 0.0041 (sd 0.0021; 0.0013..0.0072) | -0.0013 (sd 7.47e-4; -0.0023..-4.96e-4) | 0.0060 (sd 0.0029; 0.0033..0.0097) | 0.0600 (0.0293) | 6.77e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0120 (sd 0.0065; 0.0055..0.0218) | 0.0036 (sd 0.0036; 1.07e-5..0.0077) | -0.0010 (sd 8.37e-4; -0.0019..7.50e-5) | 0.0051 (sd 8.71e-4; 0.0039..0.0061) | 0.0510 (0.0087) | 5.92e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 1280000 | 5 | 0.0061 (sd 0.0030; 0.0015..0.0097) | 0.0029 (sd 0.0022; 8.24e-4..0.0065) | -8.80e-4 (sd 5.03e-4; -0.0016..-4.12e-4) | 0.0047 (sd 0.0024; 0.0013..0.0073) | 0.0465 (0.0242) | 8.25e-16 | insufficiently-trained (R4: seed-stability) |
| 2560000 | 5 | 0.0027 (sd 0.0013; 0.0014..0.0045) | 0.0014 (sd 0.0013; 4.51e-5..0.0034) | -2.66e-4 (sd 1.37e-4; -4.09e-4..-1.17e-4) | 0.0024 (sd 0.0017; 7.46e-4..0.0050) | 0.0243 (0.0175) | 1.14e-15 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95) |
| 5120000 | 5 | 0.0023 (sd 0.0012; 8.12e-4..0.0036) | 6.49e-4 (sd 5.56e-4; 1.64e-4..0.0015) | -2.31e-4 (sd 1.71e-4; -4.17e-4..-1.49e-5) | 0.0018 (sd 6.88e-4; 0.0011..0.0028) | 0.0176 (0.0069) | 4.65e-16 | insufficiently-trained (R4: seed-stability) |

Engine: DCFR: SCRATCH harness tests/fixtures/m65/dcfr-tree/husolve.c linked against solver.c/cfg.c/json.c of em536 src 5218f7f (sha256 in dcfr/SOURCE-SHA256.txt); NOT mwcli --hu-solve (sha256 fe7a5b8f1038...), threads 1, 0.1510 s.

| iterations (run) | max distance | aggregate max distance | seat 0 value error (bb) | exploitability bb: solver (as printed) / double | % of pot: solver / double | DCFR - indep. (bb) | class (rule) |
|---|---|---|---|---|---|---|---|
| 10 (10) | 0.1489 | 0.0545 | -5.71e-4 | 0.077588 / 0.0776 | 0.7759 / 0.7759 | -0.000001 | insufficiently-trained (R4: budget-stability) |
| 20 (20) | 0.0107 | 0.0107 | -0.0023 | 0.017950 / 0.0179 | 0.1795 / 0.1795 | -0.000002 | insufficiently-trained (R4: budget-stability) |
| 40 (40) | 7.00e-4 | 4.17e-4 | -8.25e-5 | 0.008036 / 0.0080 | 0.0804 / 0.0803 | 0.000018 | approximate (R5) |
| 80 (80) | 7.83e-4 | 7.83e-4 | -1.70e-5 | 0.003899 / 0.0039 | 0.0390 / 0.0390 | 0.000000 | approximate (R5) |
| 160 (160) | 2.00e-4 | 1.83e-4 | -8.88e-6 | 0.001455 / 0.0015 | 0.0145 / 0.0146 | -0.000027 | approximate (R5) |
| 320 (320) | 8.50e-4 | 8.50e-4 | -7.23e-6 | 0.000849 / 8.50e-4 | 0.0085 / 0.0085 | -0.000002 | approximate (R5) |
| 640 (640) | 8.33e-5 | 8.33e-5 | 1.61e-7 | 0.000420 / 4.20e-4 | 0.0042 / 0.0042 | 0.000009 | approximate (R5) |
| 1280 (1280) | 1.00e-4 | 1.00e-4 | -1.07e-7 | 0.000217 / 2.17e-4 | 0.0022 / 0.0022 | 0.000003 | approximate (R5) |
| 2560 (2560) | 1.33e-4 | 1.33e-4 | 4.76e-8 | 0.000123 / 1.21e-4 | 0.0012 / 0.0012 | 0.000016 | approximate (R5) |
| 5120 (5120) | 8.33e-5 | 8.33e-5 | -1.79e-8 | 0.000049 / 4.90e-5 | 4.91e-4 / 4.90e-4 | -0.000016 | approximate (R5) |

Targets at 5120000 deals (halfstreet-s050-r13:mccfr, 5 seeds):

| target | equilibrium interval | engine mean (sd; min..max) | distance, mean |
|---|---|---|---|
| node[] seat 0 bet (aggregate) | [0.3810, 0.5714] | 0.4555 (sd 0.0250; 0.4307..0.4912) | 0 |
| node[] seat 0 3c3d bet | [0.6667, 1.0000] | 0.7932 (sd 0.0465; 0.7453..0.8603) | 0 |
| node[] seat 0 6c6d bet | [0, 4.20e-9] | 0.0018 (sd 0.0017; 5.57e-7..0.0036) | 0.0018 |
| node[] seat 0 9c9d bet | [0, 2.10e-9] | 1.30e-4 (sd 2.68e-4; 5.82e-10..6.08e-4) | 1.30e-4 |
| node[] seat 0 JcJd bet | [0, 4.20e-9] | 4.26e-4 (sd 4.59e-4; 9.26e-6..0.0011) | 4.26e-4 |
| node[] seat 0 2d2h bet | [0, 1.0000] | 0.3931 (sd 0.1296; 0.2659..0.5775) | 0 |
| node[] seat 0 7c7d bet | [1.0000, 1.0000] | 1.0000 (sd 4.67e-10; 1.0000..1.0000) | 0 |
| node[] seat 0 AdAh bet | [1.0000, 1.0000] | 1.0000 (sd 1.77e-11; 1.0000..1.0000) | 0 |
| node[1] seat 1 call (aggregate) | [0.6667, 0.6667] | 0.6666 (sd 9.14e-4; 0.6652..0.6675) | 6.49e-4 |
| node[1] seat 1 5c5d call | [0, 0.5000] | 0.3126 (sd 0.1432; 0.0903..0.4816) | 0 |
| node[1] seat 1 8c8d call | [0, 1.0000] | 0.4592 (sd 0.2558; 0.1306..0.8165) | 0 |
| node[1] seat 1 TcTd call | [0, 1.0000] | 0.4677 (sd 0.2125; 0.1878..0.7374) | 0 |
| node[1] seat 1 QcQd call | [0.5000, 1.0000] | 0.7604 (sd 0.1509; 0.5627..0.9103) | 0 |
| node[1] seat 1 4c4d call | [1.0000, 1.0000] | 1.0000 (sd 3.40e-8; 1.0000..1.0000) | 1.49e-8 |
| node[1] seat 1 KcKh call | [1.0000, 1.0000] | 1.0000 (sd 3.20e-12; 1.0000..1.0000) | 0 |


### pushfold-5bb

heads-up push/fold, 5 bb stacks, SB 0.5 / BB 1, 4 SB combos vs 4 BB combos (AsKs and KsQh share a card). Known answer: exact LP with equities from exhaustive enumeration of every board. Seat values (bb): -0.4754 / 0.4754; starting pot 1.5 bb.

Engine: MCCFR mwcli build 683c99a5df15e7a1 (sha256 a535f7426739...), threads 1, memory 256 MiB, 114.5490 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.4514 (sd 0.4018; 0.0587..0.8946) | 0.1351 (sd 0.1363; 0.0093..0.2834) | -0.0061 (sd 0.0159; -0.0336..0.0037) | 0.0110 (sd 0.0111; 0.0024..0.0273) | 0.7324 (0.7393) | 6.25e-17 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95, hu-exploitability) |
| 20000 | 5 | 0.3284 (sd 0.2705; 0.0157..0.6479) | 0.0837 (sd 0.0811; 0.0021..0.1905) | -0.0058 (sd 0.0062; -0.0146..1.12e-4) | 0.0059 (sd 0.0056; 9.44e-4..0.0147) | 0.3945 (0.3722) | 1.05e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 40000 | 5 | 0.2549 (sd 0.1402; 0.1270..0.4414) | 0.0780 (sd 0.0569; 0.0328..0.1745) | -0.0031 (sd 0.0024; -0.0071..-0.0013) | 0.0039 (sd 0.0039; 8.40e-4..0.0100) | 0.2612 (0.2616) | 8.50e-17 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 80000 | 5 | 0.2089 (sd 0.0481; 0.1515..0.2637) | 0.0586 (sd 0.0175; 0.0356..0.0751) | -0.0015 (sd 0.0019; -0.0028..0.0018) | 0.0023 (sd 9.92e-4; 0.0012..0.0035) | 0.1507 (0.0661) | 9.45e-17 | insufficiently-trained (R4: seed-stability) |
| 160000 | 5 | 0.1678 (sd 0.1467; 0.0502..0.3397) | 0.0453 (sd 0.0384; 0.0158..0.0932) | -0.0014 (sd 0.0019; -0.0039..5.20e-4) | 0.0011 (sd 6.65e-4; 3.04e-4..0.0020) | 0.0753 (0.0444) | 7.76e-17 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0806 (sd 0.1137; 0.0126..0.2777) | 0.0210 (sd 0.0291; 0.0039..0.0715) | -6.81e-4 (sd 0.0011; -0.0026..1.56e-4) | 4.77e-4 (sd 5.71e-4; 7.55e-5..0.0015) | 0.0318 (0.0380) | 9.81e-17 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0205 (sd 0.0291; 0.0031..0.0710) | 0.0053 (sd 0.0074; 9.79e-4..0.0183) | -1.68e-4 (sd 2.82e-4; -6.49e-4..4.27e-5) | 1.21e-4 (sd 1.46e-4; 1.88e-5..3.77e-4) | 0.0081 (0.0097) | 7.77e-17 | insufficiently-trained (R4: seed-stability) |
| 1280000 | 5 | 0.0051 (sd 0.0073; 7.85e-4..0.0177) | 0.0013 (sd 0.0019; 2.46e-4..0.0046) | -4.15e-5 (sd 7.00e-5; -1.61e-4..1.06e-5) | 3.02e-5 (sd 3.64e-5; 4.71e-6..9.41e-5) | 0.0020 (0.0024) | 1.33e-16 | approximate (R5) |
| 2560000 | 5 | 0.0013 (sd 0.0018; 1.96e-4..0.0044) | 3.34e-4 (sd 4.66e-4; 6.13e-5..0.0011) | -1.04e-5 (sd 1.75e-5; -4.03e-5..2.69e-6) | 7.57e-6 (sd 9.13e-6; 1.18e-6..2.36e-5) | 5.05e-4 (6.09e-4) | 8.70e-17 | approximate (R5) |
| 5120000 | 5 | 3.21e-4 (sd 4.56e-4; 4.90e-5..0.0011) | 8.34e-5 (sd 1.17e-4; 1.53e-5..2.86e-4) | -2.60e-6 (sd 4.38e-6; -1.01e-5..6.75e-7) | 1.89e-6 (sd 2.28e-6; 2.94e-7..5.90e-6) | 1.26e-4 (1.52e-4) | 9.99e-17 | approximate (R5) |

Engine: MCCFR mwcli build 2e68f567199245a4 (sha256 28c32ebe60e1...), threads 1, memory 256 MiB, 116.3600 s. Stability rows: reached.

| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |
|---|---|---|---|---|---|---|---|---|
| 10000 | 5 | 0.4514 (sd 0.4018; 0.0587..0.8946) | 0.1351 (sd 0.1363; 0.0093..0.2834) | -0.0061 (sd 0.0159; -0.0336..0.0037) | 0.0110 (sd 0.0111; 0.0024..0.0273) | 0.7324 (0.7393) | 6.25e-17 | insufficiently-trained (R4: seed-stability, budget-stability, ev-ci95, hu-exploitability) |
| 20000 | 5 | 0.3284 (sd 0.2705; 0.0157..0.6479) | 0.0837 (sd 0.0811; 0.0021..0.1905) | -0.0058 (sd 0.0062; -0.0146..1.12e-4) | 0.0059 (sd 0.0056; 9.44e-4..0.0147) | 0.3945 (0.3722) | 1.05e-16 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 40000 | 5 | 0.2549 (sd 0.1402; 0.1270..0.4414) | 0.0780 (sd 0.0569; 0.0328..0.1745) | -0.0031 (sd 0.0024; -0.0071..-0.0013) | 0.0039 (sd 0.0039; 8.40e-4..0.0100) | 0.2612 (0.2616) | 8.50e-17 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 80000 | 5 | 0.2089 (sd 0.0481; 0.1515..0.2637) | 0.0586 (sd 0.0175; 0.0356..0.0751) | -0.0015 (sd 0.0019; -0.0028..0.0018) | 0.0023 (sd 9.92e-4; 0.0012..0.0035) | 0.1507 (0.0661) | 9.45e-17 | insufficiently-trained (R4: seed-stability) |
| 160000 | 5 | 0.1678 (sd 0.1467; 0.0502..0.3397) | 0.0453 (sd 0.0384; 0.0158..0.0932) | -0.0014 (sd 0.0019; -0.0039..5.20e-4) | 0.0011 (sd 6.65e-4; 3.04e-4..0.0020) | 0.0753 (0.0444) | 7.76e-17 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 320000 | 5 | 0.0806 (sd 0.1137; 0.0126..0.2777) | 0.0210 (sd 0.0291; 0.0039..0.0715) | -6.81e-4 (sd 0.0011; -0.0026..1.56e-4) | 4.77e-4 (sd 5.71e-4; 7.55e-5..0.0015) | 0.0318 (0.0380) | 9.81e-17 | insufficiently-trained (R4: seed-stability, budget-stability) |
| 640000 | 5 | 0.0205 (sd 0.0291; 0.0031..0.0710) | 0.0053 (sd 0.0074; 9.79e-4..0.0183) | -1.68e-4 (sd 2.82e-4; -6.49e-4..4.27e-5) | 1.21e-4 (sd 1.46e-4; 1.88e-5..3.77e-4) | 0.0081 (0.0097) | 7.77e-17 | insufficiently-trained (R4: seed-stability) |
| 1280000 | 5 | 0.0051 (sd 0.0073; 7.85e-4..0.0177) | 0.0013 (sd 0.0019; 2.46e-4..0.0046) | -4.15e-5 (sd 7.00e-5; -1.61e-4..1.06e-5) | 3.02e-5 (sd 3.64e-5; 4.71e-6..9.41e-5) | 0.0020 (0.0024) | 1.33e-16 | approximate (R5) |
| 2560000 | 5 | 0.0013 (sd 0.0018; 1.96e-4..0.0044) | 3.34e-4 (sd 4.66e-4; 6.13e-5..0.0011) | -1.04e-5 (sd 1.75e-5; -4.03e-5..2.69e-6) | 7.57e-6 (sd 9.13e-6; 1.18e-6..2.36e-5) | 5.05e-4 (6.09e-4) | 8.70e-17 | approximate (R5) |
| 5120000 | 5 | 3.21e-4 (sd 4.56e-4; 4.90e-5..0.0011) | 8.34e-5 (sd 1.17e-4; 1.53e-5..2.86e-4) | -2.60e-6 (sd 4.38e-6; -1.01e-5..6.75e-7) | 1.89e-6 (sd 2.28e-6; 2.94e-7..5.90e-6) | 1.26e-4 (1.52e-4) | 9.99e-17 | approximate (R5) |

Targets at 5120000 deals (pushfold-5bb:mccfr, 5 seeds):

| target | equilibrium interval | engine mean (sd; min..max) | distance, mean |
|---|---|---|---|
| node[] seat 0 allin (aggregate) | [0.5000, 0.5000] | 0.4999 (sd 1.17e-4; 0.4997..0.5000) | 8.34e-5 |
| node[] seat 0 AsKs allin | [1.0000, 1.0000] | 1.0000 (sd 1.62e-5; 1.0000..1.0000) | 1.41e-5 |
| node[] seat 0 7h2d allin | [0, 3.09e-9] | 8.37e-10 (sd 1.26e-9; 4.17e-11..3.04e-9) | 0 |
| node[] seat 0 QcJc allin | [0, 2.13e-8] | 1.03e-6 (sd 2.02e-6; 4.35e-8..4.64e-6) | 1.01e-6 |
| node[] seat 0 5d5c allin | [1.0000, 1.0000] | 0.9997 (sd 4.56e-4; 0.9989..1.0000) | 3.21e-4 |
| node[1] seat 1 call (aggregate) | [0.7500, 0.7500] | 0.7500 (sd 4.05e-6; 0.7500..0.7500) | 2.86e-6 |
| node[1] seat 1 AhAd call | [1.0000, 1.0000] | 1.0000 (sd 1.79e-11; 1.0000..1.0000) | 0 |
| node[1] seat 1 KsQh call | [1.0000, 1.0000] | 1.0000 (sd 1.85e-7; 1.0000..1.0000) | 9.18e-8 |
| node[1] seat 1 9s8s call | [1.0000, 1.0000] | 1.0000 (sd 1.40e-5; 1.0000..1.0000) | 1.01e-5 |
| node[1] seat 1 3c3h call | [0, 1.37e-8] | 2.52e-6 (sd 4.80e-6; 1.84e-9..1.10e-5) | 2.50e-6 |

Engine identity (same game, budget and seed): akq-river 50/50 identical state files; clairvoyance-s050 50/50 identical state files; clairvoyance-s200 50/50 identical state files; halfstreet-s050-r13 50/50 identical state files; pushfold-5bb 50/50 identical state files.
