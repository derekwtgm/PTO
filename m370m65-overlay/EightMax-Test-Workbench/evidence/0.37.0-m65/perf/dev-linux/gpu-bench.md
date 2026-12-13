# GPU benchmark - EightMax Test Workbench 0.37.0 Milestone 6.5 (OFFLINE analysis)

Tool `tools/gpu-bench-0370m65.cjs`, 2026-12-13T04:17:42.282Z. Machine: development container (4 logical CPUs, shared; no GPU; pocl CPU OpenCL) - Intel(R) Xeon(R) Processor, 4 logical CPUs, linux. Load at start 1.28.

## EightMax 5.36 (5a3e3ca9760c913f)

- CUDA: `{"available":false,"reason":"NVIDIA driver library not found","name":"","computeCapability":"0.0","driverVersion":0,"image":"","totalMiB":0,"freeMiB":0,"reserveMiB":1024,"defaultBufferCapMiB":512}`
- OpenCL: `{"algorithm":"brhu-5.17-v1","devices":[{"index":0,"name":"cpu-skylake-avx512-Intel(R) Xeon(R) Processor","vendor":"GenuineIntel","driver":"5.0+debian","openclVersion":"OpenCL 3.0 PoCL HSTR: cpu-x86_64-pc-linux-gnu-skylake-avx512","platform":"Portable Computing Language","isGpu":false,"doublePrecision":true,"available":true,"memoryMiB":14039,"largestBufferMiB":4096}],"usable":false,"why":"no OpenCL GPU with double precision on this computer (1 OpenCL device(s) listed)"}`
- OpenCL with EM_BRHU_ALLOW_CPU_DEVICE=1 (OpenCL on CPU (pocl), not a GPU): `{"algorithm":"brhu-5.17-v1","devices":[{"index":0,"name":"cpu-skylake-avx512-Intel(R) Xeon(R) Processor","vendor":"GenuineIntel","driver":"5.0+debian","openclVersion":"OpenCL 3.0 PoCL HSTR: cpu-x86_64-pc-linux-gnu-skylake-avx512","platform":"Portable Computing Language","isGpu":false,"doublePrecision":true,"available":true,"memoryMiB":14039,"largestBufferMiB":4096}],"usable":true,"chosen":0,"chosenName":"cpu-skylake-avx512-Intel(R) Xeon(R) Processor","chosenIsGpu":false,"kernelCompiled":true,"arithmeticProbe":{"values":20480,"identicalToCpu":true}}`
- CPU-only training: PASS (first-integration, 20,000 deals, 1 thread, spec device cpu; requestedDevice cpu, gpuBufferPeakBytes 0, path "CPU (external sampling traversal; small batch or CPU scoring)")

### Equity (per hand: integer share units bitwise equal (and the board count))

| case | players | board | boards | CPU 1 thread s | CPU N threads s | CUDA used | CUDA s | hybrid | compared with | agree |
|---|---|---|---|---|---|---|---|---|---|---|
| eq01 | 2 | 0 | 1,712,304 | 2.0711 | 1.0418 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq02 | 3 | 3 | 903 | 0.0003 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq03 | 4 | 4 | 40 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq04 | 5 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq05 | 2 | 0 | 1,712,304 | 2.0602 | 1.0197 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq06 | 2 | 3 | 990 | 0.0004 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq07 | 3 | 4 | 42 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq08 | 4 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq09 | 2 | 0 | 1,712,304 | 2.0414 | 1.0402 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq10 | 6 | 3 | 666 | 0.0003 | 0.0003 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq11 | 2 | 4 | 44 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq12 | 3 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq13 | 2 | 0 | 1,712,304 | 2.07 | 1.0355 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq14 | 5 | 3 | 741 | 0.0003 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq15 | 6 | 4 | 36 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq16 | 2 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq17 | 2 | 0 | 1,712,304 | 2.0501 | 1.0297 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq18 | 4 | 3 | 820 | 0.0003 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq19 | 5 | 4 | 38 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq20 | 6 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq21 | 2 | 0 | 1,712,304 | 2.0557 | 1.0457 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq22 | 3 | 3 | 903 | 0.0004 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq23 | 4 | 4 | 40 | 0.0001 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq24 | 5 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |

### Exact heads-up best response (OpenCL on CPU (pocl), not a GPU; policy value, best-response value and gain of both seats and NashConv bitwise equal (CPU = reference.json bits recorded on Linux; device = CPU))

| case | deals | state = recorded | CPU ms | CPU = recorded bits | device | device ms | device items / batches | device = CPU | both: repeated on CPU / other bits | both = CPU |
|---|---|---|---|---|---|---|---|---|---|---|
| rg-hu-river-exact | 200,000 | true | 3.59 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 51.54 | 2 / 2 | true | 2 / 0 | true |
| rg-hu-turn-compact | 200,000 | true | 5.73 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 50.01 | 288 / 2 | true | 288 / 0 | true |
| rg-hu-flop-ranked | 200,000 | true | 130.82 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 224.69 | 42,336 / 8 | true | 42,336 / 0 | true |
| ho-hu-river-detailed | 200,000 | true | 3.6 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 49.23 | 2 / 2 | true | 2 / 0 | true |
| ho-hu-turn-detailed | 200,000 | true | 4.94 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 51.5 | 288 / 2 | true | 288 / 0 | true |
| mid-flop-compact | 200,000 | true | 483.01 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 766.91 | 42,336 / 8 | true | 42,336 / 0 | true |
| wr-river-compact | 200,000 | true | 9.58 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 118.12 | 2 / 2 | true | 2 / 0 | true |
| wr-turn-compact | 200,000 | true | 49.76 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 187.61 | 288 / 2 | true | 288 / 0 | true |
| wr-turn-wide-ranked | 200,000 | true | 246.67 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 373.81 | 864 / 4 | true | 864 / 0 | true |
| mx-turn-detailed | 200,000 | true | 90.92 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 196.92 | 672 / 4 | true | 672 / 0 | true |
| wr-flop-compact | 1,000,000 | true | 4,493.59 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 5,555.81 | 42,336 / 22 | true | 42,336 / 0 | true |
| wr-flop-allin-ranked | 1,000,000 | true | 6,336.55 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 8,691.98 | 61,152 / 31 | true | 61,152 / 0 | true |

### gpustress

- program `<scratch>/M1/eng/536/gpustress` (5a3e3ca9760c913f, `5c9ea2a47dac15d7c5fcd951582e7c13a0443ca3c80cca4e03dbd6220bdf73f6`): exit 0, 65.3 ms; checks: `null`

## EightMax 5.35 (2e68f567199245a4)

- CUDA: `{"available":false,"reason":"NVIDIA driver library not found","name":"","computeCapability":"0.0","driverVersion":0,"image":"","totalMiB":0,"freeMiB":0,"reserveMiB":1024,"defaultBufferCapMiB":512}`
- OpenCL: `{"algorithm":"brhu-5.17-v1","devices":[{"index":0,"name":"cpu-skylake-avx512-Intel(R) Xeon(R) Processor","vendor":"GenuineIntel","driver":"5.0+debian","openclVersion":"OpenCL 3.0 PoCL HSTR: cpu-x86_64-pc-linux-gnu-skylake-avx512","platform":"Portable Computing Language","isGpu":false,"doublePrecision":true,"available":true,"memoryMiB":14039,"largestBufferMiB":4096}],"usable":false,"why":"no OpenCL GPU with double precision on this computer (1 OpenCL device(s) listed)"}`
- OpenCL with EM_BRHU_ALLOW_CPU_DEVICE=1 (OpenCL on CPU (pocl), not a GPU): `{"algorithm":"brhu-5.17-v1","devices":[{"index":0,"name":"cpu-skylake-avx512-Intel(R) Xeon(R) Processor","vendor":"GenuineIntel","driver":"5.0+debian","openclVersion":"OpenCL 3.0 PoCL HSTR: cpu-x86_64-pc-linux-gnu-skylake-avx512","platform":"Portable Computing Language","isGpu":false,"doublePrecision":true,"available":true,"memoryMiB":14039,"largestBufferMiB":4096}],"usable":true,"chosen":0,"chosenName":"cpu-skylake-avx512-Intel(R) Xeon(R) Processor","chosenIsGpu":false,"kernelCompiled":true,"arithmeticProbe":{"values":20480,"identicalToCpu":true}}`
- CPU-only training: PASS (first-integration, 20,000 deals, 1 thread, spec device cpu; requestedDevice cpu, gpuBufferPeakBytes 0, path "CPU (external sampling traversal; small batch or CPU scoring)")

### Equity (per hand: integer share units bitwise equal (and the board count))

| case | players | board | boards | CPU 1 thread s | CPU N threads s | CUDA used | CUDA s | hybrid | compared with | agree |
|---|---|---|---|---|---|---|---|---|---|---|
| eq01 | 2 | 0 | 1,712,304 | 2.0562 | 1.0551 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq02 | 3 | 3 | 903 | 0.0003 | 0.0003 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq03 | 4 | 4 | 40 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq04 | 5 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq05 | 2 | 0 | 1,712,304 | 2.0451 | 1.0439 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq06 | 2 | 3 | 990 | 0.0004 | 0.0007 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq07 | 3 | 4 | 42 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq08 | 4 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq09 | 2 | 0 | 1,712,304 | 2.0639 | 1.0253 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq10 | 6 | 3 | 666 | 0.0003 | 0.0003 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq11 | 2 | 4 | 44 | 0.0001 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq12 | 3 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq13 | 2 | 0 | 1,712,304 | 2.0362 | 1.0249 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq14 | 5 | 3 | 741 | 0.0003 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq15 | 6 | 4 | 36 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq16 | 2 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq17 | 2 | 0 | 1,712,304 | 2.037 | 1.0372 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq18 | 4 | 3 | 820 | 0.0003 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq19 | 5 | 4 | 38 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq20 | 6 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq21 | 2 | 0 | 1,712,304 | 2.0494 | 1.0381 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN | true |
| eq22 | 3 | 3 | 903 | 0.0004 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq23 | 4 | 4 | 40 | 0.0001 | 0.0002 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |
| eq24 | 5 | 5 | 1 | 0.0001 | 0.0001 | false | NOT RUN (CUDA unavailable: NVIDIA driver library not found) | NOT RUN | cpuN, js | true |

### Exact heads-up best response (OpenCL on CPU (pocl), not a GPU; policy value, best-response value and gain of both seats and NashConv bitwise equal (CPU = reference.json bits recorded on Linux; device = CPU))

| case | deals | state = recorded | CPU ms | CPU = recorded bits | device | device ms | device items / batches | device = CPU | both: repeated on CPU / other bits | both = CPU |
|---|---|---|---|---|---|---|---|---|---|---|
| rg-hu-river-exact | 200,000 | true | 3.46 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 57.22 | 2 / 2 | true | 2 / 0 | true |
| rg-hu-turn-compact | 200,000 | true | 4.29 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 49.68 | 288 / 2 | true | 288 / 0 | true |
| rg-hu-flop-ranked | 200,000 | true | 127.38 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 195.9 | 42,336 / 8 | true | 42,336 / 0 | true |
| ho-hu-river-detailed | 200,000 | true | 3.42 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 48.13 | 2 / 2 | true | 2 / 0 | true |
| ho-hu-turn-detailed | 200,000 | true | 4.93 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 48.61 | 288 / 2 | true | 288 / 0 | true |
| mid-flop-compact | 200,000 | true | 470.56 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 720.87 | 42,336 / 8 | true | 42,336 / 0 | true |
| wr-river-compact | 200,000 | true | 8.65 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 116.83 | 2 / 2 | true | 2 / 0 | true |
| wr-turn-compact | 200,000 | true | 50.03 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 221.45 | 288 / 2 | true | 288 / 0 | true |
| wr-turn-wide-ranked | 200,000 | true | 208.82 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 385.8 | 864 / 4 | true | 864 / 0 | true |
| mx-turn-detailed | 200,000 | true | 101.04 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 212.47 | 672 / 4 | true | 672 / 0 | true |
| wr-flop-compact | 1,000,000 | true | 4,410.05 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 5,558.26 | 42,336 / 22 | true | 42,336 / 0 | true |
| wr-flop-allin-ranked | 1,000,000 | true | 6,248.23 | true | cpu-skylake-avx512-Intel(R) Xeon(R) Processor (not a GPU) | 8,907.25 | 61,152 / 33 | true | 61,152 / 0 | true |

### gpustress

- program `<scratch>/M1/eng/535/gpustress` (2e68f567199245a4, `988562eacdf96386c062f901173f7e2159d98b07268652828d0ca3a1484232a3`): exit 0, 76.14 ms; checks: `null`

## Not run by design

- GPU paths of the EightMax desktop host (HTTP server): never started by this tool (no program that listens on a port)
- eqtime: not a GPU program (its header: it uses no GPU)

## Checks

- PASS: 5.36: CPU-only training (device cpu) works and uses no GPU buffer
- PASS: 5.36: equity per hand bitwise equal on every device that ran (CPU 1 / N threads, JavaScript enumeration) (24 cases, 18 with the JavaScript enumeration)
- NOT RUN: 5.36: CUDA equity agreement (NVIDIA driver library not found)
- PASS: 5.36: exact-hu on the CPU = the bits recorded on Linux (reference.json), states = recorded SHA-256
- PASS: 5.36: exact-hu OpenCL (OpenCL on CPU (pocl), not a GPU) and both = CPU bits in every case (12 of 12 cases ran on the device)
- PASS: 5.36: gpustress exit 0 (its own checks) - without a CUDA device: functional only (exit 0)
- PASS: 5.35: CPU-only training (device cpu) works and uses no GPU buffer
- PASS: 5.35: equity per hand bitwise equal on every device that ran (CPU 1 / N threads, JavaScript enumeration) (24 cases, 18 with the JavaScript enumeration)
- NOT RUN: 5.35: CUDA equity agreement (NVIDIA driver library not found)
- PASS: 5.35: exact-hu on the CPU = the bits recorded on Linux (reference.json), states = recorded SHA-256
- PASS: 5.35: exact-hu OpenCL (OpenCL on CPU (pocl), not a GPU) and both = CPU bits in every case (12 of 12 cases ran on the device)
- PASS: 5.35: gpustress exit 0 (its own checks) - without a CUDA device: functional only (exit 0)

## Not run

- 5.36: CUDA equity (NVIDIA driver library not found) - PC test
- 5.35: CUDA equity (NVIDIA driver library not found) - PC test

Result: **NOT RUN (device paths missing; every check that ran passed)**.
