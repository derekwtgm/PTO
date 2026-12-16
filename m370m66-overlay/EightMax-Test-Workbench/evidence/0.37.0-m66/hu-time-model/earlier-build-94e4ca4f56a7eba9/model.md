# Heads-up DCFR time model (m66-h-1)

Made by `tools/hu-time-model-0370m66.cjs fit` from 47 measured runs. Rules: nsPerFloatIteration = max over one-thread runs; speed-up = per source and cfg, best one-thread over best T-thread s/it, the LOWEST per T is used; checkCostIterations and fixedSeconds = max over runs.

| storage | ns per float and iteration (1 thread) | one-thread points | from |
|---|---:|---:|---|
| float32 | 14.658896 | 9 | local, noriver.cfg.json (112764288 floats) |
| compressed16 | 18.052065 | 10 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C, flop-weighted.cfg.json (527657088 floats) |

checkCostIterations 1.124319, fixedSeconds 0.888.

| threads | speed-up | source | cfg |
|---:|---:|---|---|
| 2 | 1.857143 | local | turnroot.cfg.json |
| 2 | 1.778469 | local | turnroot_deep.cfg.json |
| 2 | 1.614057 | local | noriver.cfg.json |
| 2 | 1.77106 | local | noriver16.cfg.json |
| 2 | 1.545051 | local | flop-uniform.cfg.json |
| 2 | 1.923868 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json |
| 4 | 2.505064 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json |
| 2 | 1.935379 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json |
| 4 | 2.511533 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json |
| 2 | 1.84375 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json |
| 4 | 2.195349 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json |

| source | cfg | threads | floats | storage | measured s/it | predicted s/it | predicted / measured |
|---|---|---:|---:|---|---:|---:|---:|
| local | turnroot.cfg.json | 1 | 3271200 | float32 | 0.033042 | 0.047952 | 1.451 |
| local | turnroot.cfg.json | 2 | 3271200 | float32 | 0.017792 | 0.031036 | 1.744 |
| local | turnroot.cfg.json | 1 | 3271200 | float32 | 0.033333 | 0.047952 | 1.439 |
| local | turnroot.cfg.json | 2 | 3271200 | float32 | 0.017842 | 0.031036 | 1.74 |
| local | turnroot_deep.cfg.json | 1 | 9897072 | float32 | 0.095267 | 0.14508 | 1.523 |
| local | turnroot_deep.cfg.json | 2 | 9897072 | float32 | 0.053667 | 0.0939 | 1.75 |
| local | turnroot_deep.cfg.json | 1 | 9897072 | float32 | 0.095283 | 0.14508 | 1.523 |
| local | turnroot_deep.cfg.json | 2 | 9897072 | float32 | 0.053567 | 0.0939 | 1.753 |
| local | noriver.cfg.json | 1 | 112764288 | float32 | 1.653 | 1.653 | 1 |
| local | noriver.cfg.json | 2 | 112764288 | float32 | 1.026625 | 1.069868 | 1.042 |
| local | noriver.cfg.json | 1 | 112764288 | float32 | 1.63625 | 1.653 | 1.01 |
| local | noriver.cfg.json | 2 | 112764288 | float32 | 1.01375 | 1.069868 | 1.055 |
| local | noriver16.cfg.json | 1 | 112764288 | compressed16 | 1.85275 | 2.035628 | 1.099 |
| local | noriver16.cfg.json | 2 | 112764288 | compressed16 | 1.046125 | 1.317515 | 1.259 |
| local | noriver16.cfg.json | 1 | 112764288 | compressed16 | 1.85875 | 2.035628 | 1.095 |
| local | noriver16.cfg.json | 2 | 112764288 | compressed16 | 1.060375 | 1.317515 | 1.242 |
| local | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 6.8805 | 11.921995 | 1.733 |
| local | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 4.45625 | 7.716247 | 1.732 |
| local | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 6.912 | 11.921995 | 1.725 |
| local | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 4.45325 | 7.716247 | 1.733 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 1 | 527657088 | compressed16 | 9.5253 | 9.5253 | 1 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 2 | 527657088 | compressed16 | 4.9212 | 6.165039 | 1.253 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 4 | 527657088 | compressed16 | 3.76435 | 4.338855 | 1.153 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 1 | 527657088 | compressed16 | 9.4866 | 9.5253 | 1.004 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 2 | 527657088 | compressed16 | 4.8856 | 6.165039 | 1.262 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 4 | 527657088 | compressed16 | 3.7521 | 4.338855 | 1.156 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 1 | 527657088 | compressed16 | 9.39925 | 9.5253 | 1.013 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 2 | 527657088 | compressed16 | 4.89535 | 6.165039 | 1.259 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 4 | 527657088 | compressed16 | 3.76145 | 4.338855 | 1.154 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 11.55575 | 11.921995 | 1.032 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 5.98695 | 7.716247 | 1.289 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 4 | 660422784 | compressed16 | 4.5956 | 5.430569 | 1.182 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 11.5307 | 11.921995 | 1.034 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 5.99655 | 7.716247 | 1.287 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 4 | 660422784 | compressed16 | 4.5911 | 5.430569 | 1.183 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 11.5945 | 11.921995 | 1.028 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 5.95785 | 7.716247 | 1.295 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 4 | 660422784 | compressed16 | 4.5972 | 5.430569 | 1.181 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 1 | 1957760 | float32 | 0.0236 | 0.028699 | 1.216 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 2 | 1957760 | float32 | 0.01315 | 0.018575 | 1.413 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 4 | 1957760 | float32 | 0.01085 | 0.013072 | 1.205 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 1 | 1957760 | float32 | 0.0236 | 0.028699 | 1.216 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 2 | 1957760 | float32 | 0.0128 | 0.018575 | 1.451 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 4 | 1957760 | float32 | 0.0109 | 0.013072 | 1.199 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 1 | 1957760 | float32 | 0.02375 | 0.028699 | 1.208 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 2 | 1957760 | float32 | 0.01305 | 0.018575 | 1.423 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 4 | 1957760 | float32 | 0.01075 | 0.013072 | 1.216 |
