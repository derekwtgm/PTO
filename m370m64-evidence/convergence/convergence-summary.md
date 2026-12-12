# Convergence of the native solution, BB facing a CO open (8-max tournament, 25 bb)

Linux build of the EightMax 5.35 source (mwcli SHA-256 28c32ebe...6e58, build 2e68f567199245a4), CPU, threads 2 requested (the default shared action stream trains on ONE thread, so the run is single-threaded). Each budget is trained by resuming the previous state. "range" is the BB range-weighted action distribution at the decision; "5d5h" the hero combo; L1 is the distance to the previous budget; gain is the sampled best-response gain of the BB seat (mean, standard error; not an exploitability bound); fallback is the largest share of EV probability mass that went through states with no stored strategy (uniform substitute).

## default

spec SHA-256 `5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a`

| deals | range fold | call | raise | all-in | range L1 | 5d5h fold/call/raise/all-in | combo L1 mean | BB gain (se) | EV status | max fallback | table MiB | train s |
|---:|---:|---:|---:|---:|---:|---|---:|---|---|---:|---:|---:|
| 100,000 | 0.432 | 0.218 | 0.123 | 0.227 | - | 0.09 / 0.17 / 0.21 / 0.53 | - | +0.0426 (0.0097) | completed | 0.687 | 171 | 3.1 |
| 300,000 | 0.565 | 0.167 | 0.090 | 0.178 | 0.266 | 0.01 / 0.01 / 0.69 / 0.29 | 0.695 | +0.0206 (0.0082) | completed | 0.561 | 537 | 7.9 |
| 1,000,000 | 0.716 | 0.135 | 0.052 | 0.096 | 0.302 | 0.00 / 0.34 / 0.26 / 0.41 | 0.502 | -0.0080 (0.0074) | completed | 0.438 | 1421 | 27.2 |
| 2,000,000 | 0.750 | 0.113 | 0.053 | 0.083 | 0.069 | 0.00 / 0.58 / 0.12 / 0.30 | 0.221 | -0.0001 (0.0082) | completed | 0.416 | 2717 | 48.0 |

## light

spec SHA-256 `9bf4fc89d0d67934b3aaa09cdbe9045bf634f13680d4c1c414d8a957dac90ed4`

| deals | range fold | call | raise | all-in | range L1 | 5d5h fold/call/raise/all-in | combo L1 mean | BB gain (se) | EV status | max fallback | table MiB | train s |
|---:|---:|---:|---:|---:|---:|---|---:|---|---|---:|---:|---:|
| 100,000 | 0.420 | 0.190 | 0.131 | 0.259 | - | 0.04 / 0.13 / 0.39 / 0.43 | - | +0.0558 (0.0090) | completed | 0.495 | 90 | 1.9 |
| 300,000 | 0.621 | 0.135 | 0.077 | 0.167 | 0.402 | 0.44 / 0.15 / 0.02 / 0.39 | 0.747 | +0.0257 (0.0084) | completed | 0.362 | 200 | 4.6 |
| 1,000,000 | 0.742 | 0.103 | 0.057 | 0.099 | 0.241 | 0.05 / 0.33 / 0.06 / 0.57 | 0.451 | -0.0003 (0.0074) | completed | 0.232 | 588 | 17.3 |
| 3,000,000 | 0.755 | 0.100 | 0.052 | 0.094 | 0.026 | 0.01 / 0.20 / 0.14 / 0.66 | 0.253 | -0.0097 (0.0110) | completed | 0.158 | 1341 | 59.9 |
| 10,000,000 | 0.730 | 0.118 | 0.042 | 0.110 | 0.069 | 0.00 / 0.23 / 0.12 / 0.65 | 0.217 | +0.0018 (0.0131) | completed | 0.171 | 3845 | 236.2 |

## o20-single

spec SHA-256 `7b974dd2b66577ea58d5900bf27e2fd9265ea3271496e6a4daae02b036e68537`

| deals | range fold | call | raise | all-in | range L1 | 5d5h fold/call/raise/all-in | combo L1 mean | BB gain (se) | EV status | max fallback | table MiB | train s |
|---:|---:|---:|---:|---:|---:|---|---:|---|---|---:|---:|---:|
| 100,000 | 0.476 | 0.199 | 0.125 | 0.200 | - | 0.07 / 0.33 / 0.06 / 0.54 | - | +0.0758 (0.0128) | completed | 0.483 | 56 | 1.0 |
| 300,000 | 0.679 | 0.125 | 0.082 | 0.114 | 0.407 | 0.10 / 0.22 / 0.43 / 0.24 | 0.647 | +0.0305 (0.0121) | completed | 0.326 | 151 | 2.4 |
| 1,000,000 | 0.735 | 0.114 | 0.066 | 0.086 | 0.111 | 0.05 / 0.34 / 0.51 / 0.10 | 0.351 | -0.0091 (0.0212) | completed | 0.222 | 384 | 12.5 |
| 3,000,000 | 0.708 | 0.147 | 0.057 | 0.088 | 0.071 | 0.01 / 0.36 / 0.30 / 0.33 | 0.256 | -0.0121 (0.0252) | completed | 0.182 | 1074 | 41.8 |
| 10,000,000 | 0.618 | 0.238 | 0.064 | 0.080 | 0.196 | 0.00 / 0.26 / 0.48 / 0.26 | 0.325 | -0.0727 (0.0301) | completed | 0.083 | 2443 | 180.7 |

## o25-single

spec SHA-256 `bb6c2c72116a75edc6ac99dd115011eb1ac037f086b02f6213d6410e88f1ae95`

| deals | range fold | call | raise | all-in | range L1 | 5d5h fold/call/raise/all-in | combo L1 mean | BB gain (se) | EV status | max fallback | table MiB | train s |
|---:|---:|---:|---:|---:|---:|---|---:|---|---|---:|---:|---:|
| 100,000 | 0.467 | 0.220 | 0.113 | 0.200 | - | 0.35 / 0.19 / 0.02 / 0.44 | - | +0.0529 (0.0131) | completed | 0.554 | 56 | 1.1 |
| 300,000 | 0.676 | 0.124 | 0.068 | 0.132 | 0.418 | 0.04 / 0.01 / 0.00 / 0.95 | 0.662 | +0.0218 (0.0132) | completed | 0.443 | 148 | 2.5 |
| 1,000,000 | 0.753 | 0.102 | 0.055 | 0.090 | 0.154 | 0.01 / 0.25 / 0.26 / 0.49 | 0.321 | +0.0138 (0.0154) | completed | 0.232 | 356 | 9.9 |
| 3,000,000 | 0.759 | 0.110 | 0.052 | 0.080 | 0.027 | 0.01 / 0.32 / 0.16 / 0.52 | 0.257 | -0.0149 (0.0210) | completed | 0.174 | 1005 | 34.3 |
| 10,000,000 | 0.698 | 0.160 | 0.046 | 0.095 | 0.132 | 0.00 / 0.13 / 0.09 / 0.78 | 0.266 | -0.0598 (0.0304) | completed | 0.104 | 2216 | 150.9 |

## Reference: the 5.18 precomputed chart (EM.DEEP_LIB, 8-max 25 bb) for the 2.0 bb open

BB vs CO open to 2.0 bb (analysis/chart-source.cjs, aggregate over the BB's whole range, reach-weighted): fold 0.368, call 0.502, 3-bet to 7 0.000, all-in 0.131. The chart is a different model (5.18 preflop solution with an equity-realization estimate for postflop play, menu fold / call / 3-bet 7 / all-in), so it is not expected to agree with the native calculation; the comparable native study is o20-single (open to 2.0 bb), which at 10,000,000 deals gives fold 0.618, call 0.238, raise 0.064, all-in 0.080 and is still moving (range L1 0.196 against 3,000,000 deals).

