# Heads-up DCFR time model (m66-i-1)

Made by `tools/hu-time-model-0370m66.cjs fit` from 47 measured runs. Rules: nsPerFloatIteration = max over one-thread runs; speed-up = per source and cfg, best one-thread over best T-thread s/it, the LOWEST per T is used; checkCostIterations and fixedSeconds = max over runs.

| storage | ns per float and iteration (1 thread) | one-thread points | from |
|---|---:|---:|---|
| float32 | 14.946 | 9 | local, noriver.cfg.json (112764288 floats) |
| compressed16 | 18.052065 | 10 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C, flop-weighted.cfg.json (527657088 floats) |

checkCostIterations 1.109662, fixedSeconds 0.946.

| threads | speed-up | source | cfg |
|---:|---:|---|---|
| 2 | 1.875186 | local | turnroot.cfg.json |
| 2 | 1.785714 | local | turnroot_deep.cfg.json |
| 2 | 1.589824 | local | noriver.cfg.json |
| 2 | 1.741479 | local | noriver16.cfg.json |
| 2 | 1.512927 | local | flop-uniform.cfg.json |
| 2 | 1.923868 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json |
| 4 | 2.505064 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json |
| 2 | 1.935379 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json |
| 4 | 2.511533 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json |
| 2 | 1.84375 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json |
| 4 | 2.195349 | sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json |

| source | cfg | threads | floats | storage | measured s/it | predicted s/it | predicted / measured |
|---|---|---:|---:|---|---:|---:|---:|
| local | turnroot.cfg.json | 1 | 3271200 | float32 | 0.03245 | 0.048891 | 1.507 |
| local | turnroot.cfg.json | 2 | 3271200 | float32 | 0.018233 | 0.032316 | 1.772 |
| local | turnroot.cfg.json | 1 | 3271200 | float32 | 0.03155 | 0.048891 | 1.55 |
| local | turnroot.cfg.json | 2 | 3271200 | float32 | 0.016825 | 0.032316 | 1.921 |
| local | turnroot_deep.cfg.json | 1 | 9897072 | float32 | 0.0924 | 0.147922 | 1.601 |
| local | turnroot_deep.cfg.json | 2 | 9897072 | float32 | 0.05135 | 0.097772 | 1.904 |
| local | turnroot_deep.cfg.json | 1 | 9897072 | float32 | 0.091667 | 0.147922 | 1.614 |
| local | turnroot_deep.cfg.json | 2 | 9897072 | float32 | 0.051333 | 0.097772 | 1.905 |
| local | noriver.cfg.json | 1 | 112764288 | float32 | 1.685375 | 1.685375 | 1 |
| local | noriver.cfg.json | 2 | 112764288 | float32 | 1.03675 | 1.113983 | 1.074 |
| local | noriver.cfg.json | 1 | 112764288 | float32 | 1.64825 | 1.685375 | 1.023 |
| local | noriver.cfg.json | 2 | 112764288 | float32 | 1.047625 | 1.113983 | 1.063 |
| local | noriver16.cfg.json | 1 | 112764288 | compressed16 | 1.888375 | 2.035628 | 1.078 |
| local | noriver16.cfg.json | 2 | 112764288 | compressed16 | 1.07825 | 1.34549 | 1.248 |
| local | noriver16.cfg.json | 1 | 112764288 | compressed16 | 1.87775 | 2.035628 | 1.084 |
| local | noriver16.cfg.json | 2 | 112764288 | compressed16 | 1.079125 | 1.34549 | 1.247 |
| local | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 6.905 | 11.921995 | 1.727 |
| local | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 4.564 | 7.880086 | 1.727 |
| local | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 7.0015 | 11.921995 | 1.703 |
| local | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 4.576 | 7.880086 | 1.722 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 1 | 527657088 | compressed16 | 9.5253 | 9.5253 | 1 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 2 | 527657088 | compressed16 | 4.9212 | 6.295942 | 1.279 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 4 | 527657088 | compressed16 | 3.76435 | 4.338855 | 1.153 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 1 | 527657088 | compressed16 | 9.4866 | 9.5253 | 1.004 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 2 | 527657088 | compressed16 | 4.8856 | 6.295942 | 1.289 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 4 | 527657088 | compressed16 | 3.7521 | 4.338855 | 1.156 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 1 | 527657088 | compressed16 | 9.39925 | 9.5253 | 1.013 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 2 | 527657088 | compressed16 | 4.89535 | 6.295942 | 1.286 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-weighted.cfg.json | 4 | 527657088 | compressed16 | 3.76145 | 4.338855 | 1.154 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 11.55575 | 11.921995 | 1.032 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 5.98695 | 7.880086 | 1.316 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 4 | 660422784 | compressed16 | 4.5956 | 5.430569 | 1.182 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 11.5307 | 11.921995 | 1.034 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 5.99655 | 7.880086 | 1.314 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 4 | 660422784 | compressed16 | 4.5911 | 5.430569 | 1.183 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 1 | 660422784 | compressed16 | 11.5945 | 11.921995 | 1.028 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 2 | 660422784 | compressed16 | 5.95785 | 7.880086 | 1.323 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | flop-uniform.cfg.json | 4 | 660422784 | compressed16 | 4.5972 | 5.430569 | 1.181 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 1 | 1957760 | float32 | 0.0236 | 0.029261 | 1.24 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 2 | 1957760 | float32 | 0.01315 | 0.01934 | 1.471 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 4 | 1957760 | float32 | 0.01085 | 0.013328 | 1.228 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 1 | 1957760 | float32 | 0.0236 | 0.029261 | 1.24 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 2 | 1957760 | float32 | 0.0128 | 0.01934 | 1.511 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 4 | 1957760 | float32 | 0.0109 | 0.013328 | 1.223 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 1 | 1957760 | float32 | 0.02375 | 0.029261 | 1.232 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 2 | 1957760 | float32 | 0.01305 | 0.01934 | 1.482 |
| sweep 4ad76a7d1c929d0c INTEL(R) XEON(R) PLATINUM 8573C | turn-2c.cfg.json | 4 | 1957760 | float32 | 0.01075 | 0.013328 | 1.24 |
