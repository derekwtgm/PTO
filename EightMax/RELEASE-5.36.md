# EightMax 5.36

5.36 succeeds 5.35 (build `2e68f567199245a4`). It is the first program of the **EightMax Solver API 1.0.0**
(`SOLVER-API-1.0.md`). **Release build `7f8469d8a33cab7f`** (package S4, BUILD-5.36.md): the S3 release-candidate
build `d8f1e24abf9235f4` with one test changed (`tests/v510.test.js`, TEST-EXPECTATION-CHANGES-5.36.md); its programs
differ from those of `d8f1e24abf9235f4` only in the embedded build id, and it reproduces its results on every output
that was compared (section "Package S4"). `d8f1e24abf9235f4` is the `--hardware` measured rule v2 on top of build
`4ad76a7d1c929d0c` (package S2 after its review fix pass), whose results it reproduces byte for byte on every output
that was compared (section "Package S3"; SOLVER-API-1.0.md 3.4 lists what was and was not compared). Superseded
builds: `d8f1e24abf9235f4` (S3, the release candidate), `4ad76a7d1c929d0c` (S2 fix pass), `5a3e3ca9760c913f` (S2),
`ef359583d4288fdc` (package S: the reserved tables and the three verbs), `683c99a5df15e7a1` and `87daa00fc7c7fc34`
(package S before its review); reasons in BUILD-5.36.md.

Which build each measurement below was made with: the reserved-table measurements (`validation/5.36/S/t1/`), the
package S compatibility records, the small-budget sweep and the first regression run were made in package S (its
release build `ef359583d4288fdc`, and the superseded builds where they are named); the heads-up measurements (a) to (c),
the repeatability table and the first memory figures with `5a3e3ca9760c913f` (the `det=1` cost with the first S2
session's development build of the committed source, as stated there); the S2 fix-pass records (load estimate, threads
clamp, determinism wording, full regression with the host tests) with `4ad76a7d1c929d0c`; the package S3 records with
`d8f1e24abf9235f4`; the package S4 records with `7f8469d8a33cab7f`. They carry over to the release build because each later build changed only what its package names
and was checked against the earlier results: package S2 re-ran the compatibility suite (70 of 70) and the self-tests
(247 of 247), the S2 fix pass showed the solve's bytes unchanged against `5a3e3ca9760c913f`, and package S3 shows every
compatibility-suite state, node output, EV and gain, the heads-up solution files, `--hu-node` and `--hu-check64` outputs
and two trainings' states, nodes and EVs to be those of `4ad76a7d1c929d0c` (section "Package S3"; besides the build id,
the timing, memory-peak and timing-driven counter fields, only `--hardware` `threadsDeal` and `basis` differ in what was
compared; the other verbs were not compared old vs new, SOLVER-API-1.0.md 3.4), and package S4 shows the same outputs
of `7f8469d8a33cab7f` to be those of `d8f1e24abf9235f4` (`--hardware` included, byte for byte). Timings belong to the build named and to a shared machine; they were not repeated.

* **The engine's tables no longer need twice their size to grow.** On the first-integration tree with 2048 MiB,
  5.36 completes 1,000,000 deals; 5.35 stopped at 731,132.
* **Same results as 5.35** for every training 5.35 completes. Every state, node output, EV and gain of the
  compatibility suite is byte for byte the one 5.35 produces (Linux; Windows under Wine after CRLF -> LF for text
  output), and a small-budget sweep finds no budget at which 5.35 completes and 5.36 does not. A training that 5.35
  stops at its memory limit may train further in 5.36 (design 2.1's only allowed difference).
* **Three new verbs:** `--capabilities`, `--ranges`, `--hardware`.
* **The heads-up DCFR solver of the desktop host in mwcli** (package S2): `--hu-estimate`, `--hu-solve`, `--hu-node`,
  `--hu-check64`, with the host's own solve schedule (shared code), a memory refusal, repeatable multi-thread solves
  (`det=1`) and full-precision node output (`precision=full`).

Nothing here is a claim of GTO accuracy. Trained strategies stay approximate.

## Release archive

Made by `validation/5.36/release536.py` (`release535.py` with the 5.36 changes; the docstring lists them), run as
`python3 -I validation/5.36/release536.py <repo> <out dir>` on the development machine (Linux, Python `zipfile`,
deflate level 9, every entry under the top folder `EightMax/`).

| File | What | SHA-256 |
|---|---|---|
| `EightMax-Windows-5.36.zip` | the release: root documents, launchers, the five programs below, `BUILD-INFO.json`, `SHA256SUMS.txt`, `source/`, `validation/`, `studies/`, `.github/`, `launchers/` (without the files beside) | in `EightMax-Windows-5.36.sha256` and `EightMax-Windows-5.36.identity.json`, both delivered beside the archive (an archive cannot hold its own hash, as in 5.35) |
| `EightMax-5.36-evidence-beside.zip` | the 9 files of `validation/5.36/beside-the-archive.txt` and their `SHA256SUMS-beside.txt` | `364ce9afb667700d8e818a3fbf82422d0d0fe3305942be8108d195444914fc84` (also in `EightMax-Windows-5.36.sha256`) |

**Build id** `7f8469d8a33cab7f` (BUILD-INFO.json; `source/tools/fingerprint.js` on `source/`). Programs (the tree root of
package S4, BUILD-5.36.md "The tree root"):

| Program | SHA-256 |
|---|---|
| `EightMax.exe` | `fd4e01a2bb93b33d3f5435e94973d458977a65115e681966addb9ede8bfdeb9b` |
| `mwcli.exe` | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` |
| `eqtime.exe` | `ee2ef0b80d54b0be66409467ca997538d1964505bd48e00bb68606094c2d2a0c` |
| `gpustress.exe` | `8d4ad9113318c6b4d40ecd9439647b89428df6492f77c109d080ed567fca8c01` |
| `EightMax-Offline.html` | `116953934c2fb8c561c01dbfb82b0cdf6c8bd67ee622ed006c38a2ac44ec99ce` |
| `validation/5.36/linux-bin/mwcli` (Linux, a copy of the release build's `build/linux/mwcli`) | `66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34` |

**Beside the archive** (`EightMax-5.36-evidence-beside.zip`), so that every delivered file stays under the 100 MiB limit
of the repository that distributes it (the whole tree as one ZIP would be 104.99 MiB, `validation/5.36/S4/zipsize.txt`):
the Linux mwcli of 5.35 (`validation/5.35/linux-bin/mwcli`; each release since 5.27 moved its predecessor's), the Linux
`eightmax` and `gpustress` of 5.8, 5.9 and 5.10 (`validation/5.{8,9,10}/linux-bin/`; no test, self-test or 5.36 packaging check reads them,
the tests read only the archived Linux `mwcli`; only the historical Linux fallbacks of `release59.py` and
`release510.py` and `write_reports510.py` name them) and the two flop-solve tarballs of the 5.19 charts
(`validation/5.19/charts/s25/` and `s100/flop-solves.tar.gz`; nothing reads them). **To recombine**, extract both
archives into the same folder: the beside archive adds its files under `EightMax/` and replaces nothing; its own
`SHA256SUMS-beside.txt` checks them. The files delivered beside the 5.26 to 5.35 archives and the 5.12 evidence
archive are not in this tree any more (it was made from the 5.35 archive) and are not delivered again.

`SHA256SUMS.txt` lists every file of the release archive except itself, sorted (the rule of `release535.py`); the files
beside are not in it. `sha256sum -c SHA256SUMS.txt` and `source/tools/verify_build.js` pass at the root of the archive.
Every entry path is at most 120 characters, the top folder included (the script checks it).

**Size margin.** The release archive is about 96.8 MiB (about 101.5 MB in decimal units; the exact byte count is in
`EightMax-Windows-5.36.identity.json`), about 3.2 MiB below the 100 MiB (104,857,600 bytes) limit the script checks.
A host that reads the limit as 100 MB decimal would refuse it; a later release that adds more than about 3 MiB must
move more unread files beside the archive.

What the script checked, and where: the record of its run (`EightMax-Windows-5.36.identity.json`, beside the archive)
holds the results of the checks on the extracted copy. **The Windows programs were not executed** (NOT RUN): this
machine has no Windows, and Wine aborts at start-up here (`free(): invalid pointer`), so the whole step-3 chain of 5.3 to 5.35 was not
run, its static checks included (files present, kits, flop sets, page strings, launchers), nor the 5.36 `--capabilities`
check of `mwcli.exe`. Of that chain only the byte checks of the two keep files (`validation/5.34/keep-5.33.json`,
`validation/5.35/keep-5.34.json`) run without Windows (`staticKeepChecks` in the identity record). The Linux mwcli of the
extracted copy was run (`--build-id`, `--capabilities`, the known-game study and `--selftest49`).

## Reserved tables

The six growable tables of the multiway engine (`vals`, `delta`, `rows`, `hkeys`, `hrow`, `touched`) were
`std::pmr::vector` in 5.35. A vector that grows allocates the new block while the old one is still live, so the
memory budget had to hold both. In 5.36 each table reserves address space once and commits pages as it grows (Linux
`mmap PROT_NONE` + `MAP_NORESERVE`, then `mprotect`; Windows `VirtualAlloc MEM_RESERVE`, then `MEM_COMMIT`). Only
a table charges the budget for at most the bytes the 5.35 vector would hold after the same calls (pages are
committed page-rounded; the slack of under one page per table is not charged). The element layout is unchanged, so
states and results are unchanged. If a reservation fails, the table falls back to the 5.35 behaviour
(`EIGHTMAX_RESERVED_TABLES=0` forces that).

Correction before release (review finding S-R1): build `683c99a5df15e7a1` charged whole 64 KiB granules from a table's
first commit. At very small budgets that stopped trainings 5.35 completes (AKQ river, 10 deals, 0.3 MiB: 5.35
completes with state `02ef74bad2394e4e...`, `683c` stopped at 0 deals). The charging rule above fixes it; the same
case gives 5.35's state with this build, and the small-budget tests below cover it.

First-integration default-menu tree (6.4 Workbench translator, `validation/5.36/S/fi/fi-default.spec.json`, spec SHA-256
`07aa001bd9171ef3...`), 2 threads, Linux, this machine (4 CPUs, shared). Records: `validation/5.36/S/t1/runs.jsonl`
(script `run-t1.sh`).

| Run | Deals asked | Deals reached | Rows | Table MiB | Table peak bytes | Peak RSS MiB | Wall s | State SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 5.35, 2048 MiB | 1,000,000 | 731,132 (limit) | 10,632,932 | 1157.469 | 1,660,697,952 | 1311.9 | 30.88 | `72beffb8fe9d2740...` |
| 5.35, 4096 MiB | 1,000,000 | 1,000,000 | 14,384,778 | 1421.927 | 2,280,434,976 | 1636.9 | 44.44 | `97a6be23aa077325...` |
| **5.36, 2048 MiB** | 1,000,000 | **1,000,000** | 14,384,778 | 1421.927 | 1,527,514,112 | 1468.8 | 42.28 | `97a6be23aa077325...` |

The 5.36 state at 2048 MiB is the 5.35 state at 4096 MiB byte for byte
(`97a6be23aa077325a40aa16e968d6415b61bcc9e0354e425d59dabd25fd357b9`, 846,208,395 bytes), and every counter of its
training line (rows, table MiB, `tableCapacityBytes` 1,836,347,840) is 5.35's; the measured table peak is 0.75 GB
lower. Wall seconds are the engine's `wallSeconds` on a shared machine (another agent was running tests); the outer
wall times are in the records.

**The largest deal count at 2048 MiB** (10,000,000 deals asked, so each run goes until it stops):

| Program | Stops at | Rows | Table MiB | Where and why |
|---|---:|---:|---:|---|
| 5.35 | 731,132 | 10,632,932 | 1157.469 | A vector reallocation needed its old and new block together and the 2048 MiB arena refused it (table peak 1,660,697,952 bytes charged before the refused block). |
| 5.36 | 1,178,385 | 16,777,208 | 1590.092 | The logical accounting of 5.35, kept unchanged: the hash would double from 2^25 to 2^26 slots and the rule charges 12 bytes per new slot on top of the bytes already counted (1590 MiB + 768 MiB > 2048 MiB). Committed at that point: 1,651,052,544 bytes (charged 1,651,049,472). |

Checks of these stops (`runs.jsonl`):

* 5.36 with `EIGHTMAX_RESERVED_TABLES=0` stops at 731,132 with the 5.35 state (`72beffb8...`) and 5.35's
  `tableCapacityBytes` (1,392,261,600; build `683c` reported 1,836,347,840 there, review finding S-R2).
* 5.36's stopped state at 1,178,385 is the state of an uninterrupted 5.36 run of 1,178,385 deals, and of 5.35 at
  4096 MiB with 1,178,385 deals (`c95fc73778359172...`, all three).
* Resume (`resume.jsonl`, script `run-resume.sh`): the 1,000,000-deal state resumed by 5.36 at 2048 MiB stops at the
  same 1,178,385 deals with the same state; peak RSS 1628.4 MiB, against 1636.1 MiB without the resume. 5.35 at
  2048 MiB refuses to load that state ("Native checkpoint exceeds the available solver RAM budget", status 503).

**Peaks that remain** (MW-PROTOCOL.md, section 5.36):

* The logical hash rule above decides where a training stops. It is kept so that every stop is decided by the
  rule of 5.35.
* A fallback table still needs old and new during a reallocation.
* Importing a state into a study that already holds tables (the host's import, a checkpoint restore into a staged
  copy) builds the staged tables while the old ones are alive. This was read in the code; it was NOT measured here,
  because the host is not started in this package. A fresh `mwcli ... in.state` resume starts from empty tables
  (measured above).

## New verbs

* `mwcli --capabilities`: one JSON line, `apiVersion` `1.0.0`, the verbs, features and limits;
  `resultCompatibleWith: ["2e68f567199245a4"]`.
* `mwcli --ranges spec.json state request.json [memoryMiB]`: the reach of every hand of every requested seat at
  one node, from one state load. Each reach is `--node`'s `hands.items[i].reach`, bit for bit. The same function
  computes both.
* `mwcli --hardware`: processors and memory, and a suggestion that is never applied: the measured hardware rule v2
  (package S3, review finding S-R4; the rule of the EightMax Test Workbench 0.37.0 M6.5 package M): threadsShared 1,
  threadsDeal min(2, processors), batchDeals 8, memoryMiB min(available x 0.5, 16384); `basis` states the rule, its
  measured points and that it is provisional until the PC thread sweep confirms it (SOLVER-API-1.0.md 3.2). Builds
  before `d8f1e24abf9235f4` printed the provisional heuristic threadsDeal min(processors, 8).

## Compatibility suite (`source/tests/compat/`)

Ten specs, fixed deals, 43 requests: AKQ river, ICM fixture, btn25, first-integration default and light menus, a
flop-rooted heads-up spec with weighted ranges, a turn-rooted three-way spec, a river-rooted heads-up spec, a cash
straddle spec and a deal-stream spec. Expected values are from the 5.35 Linux build (`source/tests/compat/expected.json`;
README there). `tests/v536.test.js` runs the suite. Result records: `validation/5.36/S/compat/`.

| Program | Checks | Result | File |
|---|---:|---|---|
| 5.35 Linux (check of the record) | 54 | 54 PASS | `results-5.35-linux.json` |
| 5.36 Linux, with `--ranges` | 70 | 70 PASS (node outputs byte for byte) | `results-5.36-linux.json` |
| 5.36 Windows under Wine 9.0, with `--ranges` | 70 | 70 PASS as functional evidence only (21 node outputs after CRLF -> LF; states byte for byte) | `results-5.36-windows-wine.json` |

The 16 `--ranges` checks compare every hand of every listed seat with `--node`. They cover preflop roots with
several seats, postflop roots, board-blocked hands and missing rows (uniform fallback). Wine results are functional
evidence only, not a Windows result. A Windows run on real Windows or a hosted runner was NOT RUN.

## Tests

* `tests/v536.test.js`: 12 tests, 12 passed against the mwcli of package S (`ef359583d4288fdc`), with `EM_TEST_MWCLI_535` set to the 5.35
  Linux mwcli (`validation/5.36/S/v536-release.tap`). Four tests were added for the review (small budgets, relocation, vector
  mode against 5.35 at memory-limited stops, compatibility suite). The two that target S-R1 and S-R2 were also run
  against build `683c99a5df15e7a1` and fail there, as they should (`validation/5.36/S/small-budget/v536-new-tests-against-683c99a5df15e7a1.tap`: "akq10 at 0.300000000 MiB: reserved 0
  < vector 10", and the `tableCapacityBytes` mismatch).
* Small-budget sweep (`validation/5.36/S/small-budget/`, `sweep.cjs`): 11 spec/deal pairs (the 10 compatibility specs, AKQ at
  10 and 2000 deals), 1 thread (2 for the deal-stream spec); for each, a bisection for the smallest budget at which
  5.35 completes (16-byte resolution), 24 budgets from 0.3 to 1.3 times it and that budget -16, +0, +16, +64, +4096
  bytes; 5.35, 5.36 and 5.36 with `EIGHTMAX_RESERVED_TABLES=0` at each. Build `ef359583d4288fdc`: 319 points, 0 problems (5.36
  never fewer deals than 5.35; the same state wherever 5.35 completes; a stopped 5.36 state equals an unstopped 5.35
  run of its length; vector mode equals 5.35 in deals, stop, state and `tableCapacityBytes`). 5.35 stopped at 198 of
  the points; 5.36 trained further at 90 of them and completed at 48 (`sweep-release.jsonl`). The same sweep finds the
  defect in build `683c` (`sweep-683c99a5df15e7a1.jsonl`, 13 problem points on AKQ and river-hu at the threshold).
* `tests/v523.test.js`: 6 of 6 passed against the mwcli of `ef359583d4288fdc` (`validation/5.36/S/v523-release.tap`).
* Self-tests (notes A section 4), mwcli of `ef359583d4288fdc`: 8 suites, 247 checks passed, 0 failed
  (`validation/5.36/S/selftests/out/`, build `ef359583d4288fdc`). Several suites contain their own short thread checks (1 to
  4 threads).
* Regression suite, release build `ef359583d4288fdc`, `node --test` with concurrency 2
  (`validation/5.36/S/regression/regression-5.36.tap`, classified in `regression-5.36.classified.json`): 1026 tests in
  3854 s (the machine was shared with another agent's test suite). PASS 887; BLOCKED 100 (tests that need the
  eightmax HTTP host, which this package may not start); the classifier reports 1 FAIL, `v520_hu` c1d520, which hands
  the guard host to `tools/c1d520.js` and so is also blocked by the host rule; SKIPPED 38 (missing environment, old
  sources, root user, no OpenCL, no PowerShell, and the new v536 test that needs `EM_TEST_MWCLI_535`, which this run
  did not set; that test passed in the `v536-release.tap` run above); NOT RUN 1 (the `v31` "native host: protocol 4
  init" test, left out by name pattern because it starts the host). Against the run of build `683c99a5df15e7a1`
  (`validation/5.36/S/superseded-683c99a5df15e7a1/regression/`), every test has the same class except the four new v536
  tests.
  Comparison with 5.35: the 28 test files that hold any BLOCKED or FAIL result were run again with the 5.35 tree
  and the 5.35 mwcli (`validation/5.36/S/regression/compare-5.35.tap`, `compare-5.35.classified.json`): 426 tests,
  PASS 320, BLOCKED 100, FAIL 1 (the same c1d520 test), SKIPPED 5. Every one of these 426 tests has the same class
  under 5.35 and under 5.36 build `ef359583d4288fdc` (matched by name). A timing-dependent `v510` hybrid scheduling failure was seen once, only in the run against
  the superseded build, under load; it passed in the final run. Archived old Linux binaries under
  `validation/*/linux-bin` lost their execute bit when unpacked (in the 5.35 tree as well); `v514`, `v515` and
  `v516` were run with byte-identical executable copies passed through `EM_TEST_MWCLI_513/514/515`.
  NOT RUN: the official one-file-at-a-time runner `tools/run_tests.js`, the host tests (run for builds `5a3e3ca9760c913f`, `4ad76a7d1c929d0c`,
  `d8f1e24abf9235f4` and `7f8469d8a33cab7f`: sections "Heads-up DCFR solver in mwcli", "Package S3", "Package S4"), a real Windows machine.
* Changed expectations of older tests: TEST-EXPECTATION-CHANGES-5.36.md (the version lists; `v523`, whose four
  memory-limited studies train further with reserved tables: `validation/5.36/S/regression/m523-compare.txt`).
* Found and fixed during validation: the first build (`87daa00fc7c7fc34`) reported a larger `tableCapacityBytes`
  (whole committed pages) than 5.35; `v56` and `v57` caught it against the archived 5.5 and 5.6 programs.
  `tableCapacityBytes` is again the 5.35 number in both modes; the committed pages are in `reservedTables`.

## Heads-up DCFR solver in mwcli (package S2)

The heads-up postflop solver of the desktop host (`native/solver.c`, `SolverVT`, `cfg.c`) is linked into mwcli on both
targets: Linux mwcli has the cores `gen` (the Linux host's object), `sse` and `avx2` (EightMax.exe's flags); mwcli.exe
has `avx2` and `sse`. `core=auto` is the host's choice (`hu_run536.h` `em_hu_host_core`: Windows AVX2 when the processor
has AVX2 and FMA, else SSE; Linux `gen`). No GPU. Verbs, options, outputs and exit codes: SOLVER-API-1.0.md 3.6 and
MW-PROTOCOL.md "Heads-up DCFR verbs". `--capabilities` gains `huSolver`.

**The host's schedule, shared.** `run_iterations` and `next_check` moved from `server.c` to `native/hu_run536.h`
unchanged (the host-specific statements became hooks); the host and `mwcli --hu-solve` call the same function. The host
is unchanged: `tools/hu_host_check536.sh` compiles the host's own schedule text cut from the 5.35 `server.c` (with the
5.35 `solver.c`) and from the 5.36 `server.c` (with `hu_run536.h` and the 5.36 `solver.c`) into a small C driver with a
fake clock, for each core, and compares every check (iteration, exploitability), the final figures, the saved solution
file, the node JSON at the root and at path [0], and check64. Re-run for this build: 9 of 9 comparisons identical
(river spot at 1 and 2 threads, turn spot at 1 thread, cores gen/sse/avx2; `validation/5.36/S2/reverify/hostcheck.txt`). The
host built from this source also passed its own HTTP tests (Tests, below). The host never calls the two new `SolverVT`
entries (`set_det`, `set_precision`); with both off the solver's code paths and its printed bytes are those of 5.35.

**Memory (finding T-1).** The host's solver did not enforce a budget (a flop solve given 2048 MiB peaked at 2235 MiB in
package T). `memMiB=N` (alias `memoryMiB`) refuses, exit 1, when `--hu-estimate`'s `stats.memMB` is above N, after the
tree is built and before the solver tables are allocated (nothing written, nothing on stdout; `tests/v536_hu.test.js`).
Estimate against the measured process peak (`processPeakRssMiB`, the same runs as the table below):

| Spot | Estimate `memMB` | Peak RSS MiB | Peak - estimate |
|---|---:|---:|---:|
| (a) flop, uniform, 2 threads | 2568.7 | 2584.4 | +15.7 MiB (+0.6 %) |
| (b) flop, weighted, 1 thread | 2055.3 | 2065.6 | +10.3 MiB (+0.5 %) |
| (c) turn, 1 thread | 16.0 | 22.7 | +6.7 MiB |
| (c) river, 1 thread | 0.4 | 7.3 | +6.9 MiB |

The difference is the program itself (about 6.5 MiB) plus the tree builder's temporary arrays, which the estimate does
not count. A caller budgets estimate + 32 MiB.

`--hu-node` and `--hu-check64` with `memMiB=N` (fix pass, finding S2-R2): build `5a3e3ca9760c913f` checked them
against the solve's estimate of the solution's tree with 16-bit tables (4 bytes per float: regrets and strategy),
about twice what loading allocates, so the uniform flop solution was refused at 2048 MiB. They now check
`SolverVT.load_mem_mb`: what `VT->load` allocates (the 16-bit average strategy only, 2 bytes per float, the tree, the
per-thread buffers, the iteration history), plus check64's double buffers for `--hu-check64`; the message says
`loading this solution needs an estimated X MiB (16-bit strategy, tree and thread buffers)` and no longer cites
`--hu-estimate`. Measured with build `4ad76a7d1c929d0c` (`validation/5.36/S2/fix/mem.sh`, `fix/mem/mem.txt`; figure = the
refusal at `memMiB=1`, peak = getrusage of the same verb without `memMiB`, threads 1):

| Solution | File bytes | `--hu-node` estimate / peak RSS MiB | `--hu-check64` estimate / peak RSS MiB |
|---|---:|---:|---:|
| uniform reference flop (1 iteration) | 1,323,285,951 | 1308.4 / 1311.9 | 1309.4 / 1312.1 |
| uniform turn (`turn-u`, 20 iterations) | 6,568,110 | 7.4 / 13.2 | 8.1 / 13.2 |
| river test spot (20 iterations) | 37,228 | below 1 (not refused at 1) / 13.2 | below 1 / 13.2 |

The peak is the estimate plus about 3.5 MiB on the flop and plus the program (about 6.5 MiB) on small trees. The flop
solution loads at `memMiB=2048` (`--hu-node` peak 1326.0 MiB, `--hu-check64` 1326.4, outputs identical to the runs
without `memMiB`) and is refused at `memMiB=1024` (exit 1, nothing on stdout). The solver's own guard on loading
(`EIGHTMAX_MEMORY_MIB`, 5.35 code, unchanged) still uses the compressed solve estimate (2568 MiB for this flop, under
its default 4096). The `--hu-solve` refusals were re-run by a script (`fix/mem.sh`): reference flop with `memMiB=2048`
and `memoryMiB=2048`, weighted flop with `memMiB=2048`: exit 1, the message above, 0 bytes on stdout, no file, peak RSS
44 to 50 MiB (the tree only). (Of the earlier records, `reverify/extra.log`'s "solve memMiB=2048 exit=127" was a
failed attempt that never started mwcli, `/usr/bin/time` is not installed, and `reverify/mem-refusal.txt` has no saved
script; both are annotated.)

`threads=` (finding S2-R6): clamped to the logical processor count (`--hardware` `logicalProcessors`) as the host clamps
`EIGHTMAX_THREADS`; `--hu-estimate` and `--hu-solve` print `threads` (the pool's) and `threadsRequested`. Build
`5a3e3ca9760c913f` started a 256-thread pool for `threads=256` on this 4-processor machine.

**Repeatability (finding T-2).** Cause, in `solver.c`: at a chance node (and at all-in runouts with 32 or more boards)
the pool hands the cards to the threads through an atomic counter (`run_items`); each thread adds the values of the cards
it took into its own partial vector (`c->part`), and the main thread then adds the per-thread vectors. Which card lands
in which partial sum depends on thread timing, so the float32 additions are grouped differently from run to run and the
regrets drift apart. A tree without chance nodes or runouts (river-rooted) never uses the pool and is repeatable at any
thread count. mwcli's fixed-order mode `det=1` (the default of every `--hu-*` verb; `det=0` gives the host's arithmetic)
keeps each card's vector in its own slot and adds the slots on the main thread in the single-thread loop's order, with
the suit twins at the same places: the result is the 1-thread result bit for bit at any thread count. The host never sets
it. Cost on the reference flop, 6 iterations at 2 threads, two runs each, shared machine (records `validation/5.36/S2/detcost/`,
run by the first S2 session with its development build of the committed source, `detcost/run.sh`; not repeated with the
delivered S2 build `5a3e3ca9760c913f`): `det=1` 4.69 and 5.02 s per iteration, `det=0` 5.54 and 5.79; no cost is visible above the machine's
noise. The `det=1` solution of those runs (`6271566b...`) is the one build `5a3e3ca9760c913f` gives at 1 thread (below). Measured with
the S2 mwcli (`5a3e3ca9760c913f`) (`validation/5.36/S2/reverify/extra.log`, `det/`; solution SHA-256 and the `precision=full` node at [0,0]):

| Tree | Runs | Solution and node bytes |
|---|---|---|
| turn (test cfg, 60 iterations, a check every 20) | `det=1`: threads 1 (twice), 2 (twice), 4 (labelled short check); `det=0` threads 1; core `sse` threads 2 (on Linux the `gen` source with the same flags: identical by construction, a build check rather than a measurement) | all identical (`9d215627...`) |
| same | `det=0`, threads 2, three runs | three different solutions and nodes (`279ccef1...`, `4d929b9c...`, `e00a8cb1...`) |
| same | core `avx2`, threads 1 and 2 | identical to each other (`08dc8e75...`), different from gen/sse (FMA) |
| river (no chance node, 120 iterations) | `det=0` threads 1, 2, 2; `det=1` threads 2 | all identical (`1b0296b1...`) |
| flop, weighted (6 iterations) | `det=1` threads 1 and 2 | identical (`b28d1d16...`) |
| flop, weighted (6 iterations) | `det=0` threads 2, twice (labelled short checks) | different (`6dae2585...`, `f7019fec...`) |
| flop, uniform (6 iterations) | `det=1` threads 1 (`5a3e3ca9760c913f`) and 2 (development build, `detcost/`, twice) | identical (`6271566b...`) |

What is identical (fixed core, `det=1`): with `checkEvery=K` the solution file, every check's iteration and figures
(`it`, `ex`, `chips`) and every node output are the same for every run and every thread count (measured: threads 1, 2
and 4 on the turn tree, threads 1 and 2 on the flop trees); with the host schedule (`checkEvery=0`, the default) a run
that ends at `maxIter` writes the same solution file (a check does not change the strategy), but the iterations at which
its checks fall, and so the printed checks, differ from run to run (`validation/5.36/S2/determinism/host-schedule.txt`: checks
at [3,12,26,39,58,70] and [3,13,26,39,58,70], the same solution; fix pass: `validation/5.36/S2/fix/det/det.txt`). Never
identical: the timing fields (`seconds...`, each check's `atSeconds`, `checkSeconds`, `iterSeconds`) and
`processPeakRssMiB`. `avx2` gives other bytes than `gen` (FMA contraction), the same on every run. On Linux `gen` and
`sse` are the same `solver.c` compiled with the same flags under another symbol suffix (`build.sh`), so their equality
is by construction, not a determinism measurement; the cross-object check of `sse` is the Wine comparison below.
What is not identical: with the host schedule two runs to the same target can stop at different iteration counts (and
then have different bytes); the solve is never stopped by the clock, but a caller that needs identical bytes passes
`checkEvery` (or a `maxIter` it will reach). Linux against mwcli.exe under Wine 9.0 (functional evidence only, not a Windows result;
`validation/5.36/S2/reverify/wine-compare.txt`): river spot, 120 iterations, a check every 10: core `sse` and core `avx2` give
the same solution file, the same checks and the same check64 on both; node outputs at the root and at [1] are identical
at the host's precision after CRLF -> LF, and with `precision=full` identical for `sse`; for `avx2`, 9 (root) and 92 ([1])
EV numbers of the `precision=full` output differ by one float32 step (at most 9e-07), from the EV computation of the
Windows `avx2` object (Linux mwcli reading the Wine solution prints the Linux bytes). `core=auto` differs by design
(Linux `gen`, Windows `avx2` on this processor).

**Precision (finding T-7).** `--hu-node` prints the host's `/api/node` JSON (strategy 4 decimals, EVs 3, reach 5, equity
4); `precision=full` prints the same JSON with every per-combo number of `reach`, `strategy`, `evActions`, `ev`,
`equity` as `%.9g` (the float32 exactly; checked by the tests), through a flag of mwcli's solver copy, so the host's
`/api/node` bytes are unchanged. At the measured roots, strategy entries above 0 that print as 0 at 4 decimals: uniform
flop 719 of 4665, weighted flop 37 of 4621, turn 39 of 2088, river 4 of 2685 (`measure/rootstats.py`). The saved
solution keeps the average strategy as 16-bit sums with a per-node scale, so the smallest probabilities are lost in the
file itself: at the turn and river roots 7 combos read back exactly uniform (all their sums 0); their reach mass share is
4.8e-7 and 2.4e-7.

**Measurements** (records `validation/5.36/S2/measure/`: `run-measure.sh`, `run-measure2.sh`, `*.out`, `summary.json`,
`table.py`; the S2 mwcli `5a3e3ca9760c913f`, core `gen`, `det=1`, the host schedule, `memMiB` 4096 for the flops and 2048 otherwise). (a)
is the design's reference flop (Ks8d5h, pot 5.7 bb, stack 22.7 bb, uniform ranges, flop bets 33/66/all-in, raises
3x/all-in, turn 66/all-in, river 75/all-in; 606,714 nodes) and was run at 2 threads while the machine was shared with
other agents. The load was recorded only from 22:04:52 (`measure/load.txt`, 1-minute load average 4.3 to 11.0), i.e.
during the 0.5 % run (22:04:36 to 22:19:38) but not during the 1 % run (21:48:10 to 22:04:36), for which there is no
load record (finding S2-R3); the two runs are the same spot, core and thread count, yet cost 11.86 and 6.75 s per
iteration, so the 1 % run's timings are unusable (only its iteration count and exploitability are results). (b) and
(c) were run at 1 thread (the limit of the resumed round), load average 1 to 3. (b) uses the reach of the first-integration light-menu preflop study (mwcli 5.36,
1,000,000 deals, `validation/5.36/S2/preflop/`: `--ranges` at path CO open 2.5 / BTN fold / SB fold / BB call, board Ks8d5h, BB
= OOP, CO = IP; every combo of both ranges equals `--ranges` reach) with the study's pot 6.3 bb and stack 22.4 bb and the
same sizes; the smaller stack-to-pot ratio gives a smaller tree (493,818 nodes). (c) follows the same line: flop
check/check, turn 2c (ranges = the (b) 0.5 % solution's reach at that chance node, `spot.py`), and turn check/check,
river 7s (from the turn 0.5 % solution).

| Spot | Target % | Threads | Iterations | Exploitability % pot | Seconds | s / iteration (iterating) | s checking (checks) | Solution SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| (a) flop uniform | 1 | 2 | 76 | 0.9989 | 978.5 | 11.86 | 76.9 (11) | `8a1917a4...` |
| (a) flop uniform | 0.5 | 2 | 123 | 0.4957 | 895.9 | 6.75 | 65.3 (16) | `44e96914...` |
| (b) flop weighted | 1 | 1 | 76 | 0.9863 | 665.5 | 8.05 | 53.4 (10) | `e00e56f4...` |
| (b) flop weighted | 0.5 | 1 | 131 | 0.4981 | 1151.1 | 8.13 | 85.9 (16) | `5521dd8f...` |
| (c) turn 2c | 1 | 1 | 47 | 0.9288 | 1.0 | 0.018 | 0.1 (6) | `6bc94c16...` |
| (c) turn 2c | 0.5 | 1 | 66 | 0.4762 | 1.4 | 0.020 | 0.1 (6) | `11a09f57...` |
| (c) river 7s | 1 | 1 | 37 | 0.8018 | 0.01 | 0.0002 | 0.001 (6) | `541a8c0c...` |
| (c) river 7s | 0.5 | 1 | 50 | 0.4473 | 0.01 | 0.0002 | 0.001 (6) | `fca8f616...` |

Double-precision check of the stored strategy (`--hu-check64`): (a) 0.5 %: 0.495739 (float32 0.495704); (b) 0.5 %:
0.498102; turn 0.476119; river 0.447222. Cost per flop iteration without load, 6-iteration labelled checks (a check at
6): uniform flop 7.73 s at 1 thread; weighted flop 6.37 s at 1 thread and 3.59 s at 2 threads (the first iterations are
cheaper: in the full 1-thread weighted runs every block after the first cost 8.0 to 8.4 s per iteration and each check
5.3 to 5.6 s). For budgets: a flop of this size to 1 % takes about 76 iterations and to 0.5 % 123 to 131, i.e. about
11 min (1 %) and 19 min (0.5 %) at 1 thread for the weighted flop; package T measured 5.8 s per iteration at 2 threads on
the uniform flop; the timings of (a) 1 % are unusable (no load record) and those of (a) 0.5 % were taken at a
1-minute load average of 4.3 to 11.0 on 4 processors. Turn and river spots of this line take
seconds or less. Solutions over 50 MB were deleted after use (their SHA-256 is in each `.out`).

**Tests and verification of build `4ad76a7d1c929d0c`** (S2 fix pass, one engine run at a time, threads 1 unless
labelled; records `validation/5.36/S2/fix/`, scripts `chain.sh` = `rebuild.sh`, `verify.sh`, `mem.sh`, `det.sh`,
`regression.sh`, then `wine-check64.sh`):

* Builds: two clean copies of commit `bc6a2c8` and the work tree, identical (BUILD-5.36.md); `verify_build.js` passed.
* `tests/v536_hu.test.js`: 6 of 6 passed against its mwcli (`fix/v536_hu-release.tap`; the four earlier tests
  and the raked/ICM and load-estimate/clamp tests; it includes its own short threads 2 and 4 runs).
* Host unchanged: `tools/hu_host_check536.sh`, 9 of 9 identical (river at 1 and 2 threads, the 2-thread rows a
  labelled short check; turn at 1 thread; cores gen/sse/avx2), with the iterations, figures and solution prefixes of
  the `5a3e3ca9760c913f` run (`fix/hostcheck.txt`); the host the suite built from this source is byte for byte
  `build/linux/eightmax` (`9983a453...`, `fix/regression/regression.exit`).
* Wine 9.0 (functional evidence only): `mwcli.exe --build-id` gives `4ad76a7d1c929d0c`; river spot, cores `sse` and
  `avx2`: the same solution files, checks and check64 (with `core=`; `fix/wine-check64.txt`) as Linux; node outputs
  as described above (`fix/wine-compare.txt`: host precision identical; `precision=full` `sse` identical, `avx2` 9 and
  92 EV numbers one float32 step apart); `core=auto` differs by design.
* Compatibility suite: Linux 70 of 70 PASS, Windows under Wine 70 of 70 PASS (`fix/compat-5.36-linux.json`,
  `fix/compat-5.36-windows-wine.json`; short labelled multi-thread checks inside the suite).
* Self-tests (the 8 suites of package S): 247 checks passed, 0 failed (`fix/selftests/`).
* Memory and determinism: `fix/mem/mem.txt`, `fix/det/det.txt` (above).
* Regression suite including the host tests (localhost), its mwcli, `node --test --test-concurrency=1`,
  `EM_TEST_MWCLI_535` set (`fix/regression/regression-5.36.tap`, `regression-5.36.classified.json`): 1033 top-level
  tests in 4736 s: PASS 995, FAIL 0, SKIPPED 38 (TAP footer 1034 tests / 39 skipped with one nested skip). Against the
  `5a3e3ca9760c913f` run (`fix/compare-prev.py`): 990 PASS -> PASS, 38 SKIPPED -> SKIPPED; the `v510` test that
  failed there (timing-dependent, above) passed; `v517` "the OpenCL path" ran and passed instead of being skipped
  because a PoCL OpenCL CPU platform was installed on the machine at 03:06 by other work (`/etc/OpenCL/vendors/pocl.icd`;
  not an S2 change); 3 new `v536_hu` tests passed (the determinism test was renamed). `v520_js` with `EM_TEST_HOST` =
  the suite's host: 29 passed, 3 skipped (5.19 web directory) (`fix/regression/v520_js-host-5.36.tap`).
* Not re-run for this build: the 5.35-tree comparison of the host tests (below, for `5a3e3ca9760c913f`; the fix pass
  changes no host code path: `load_mem_mb` is never called by the hosts) and the measurements (a) to (c).

**Tests and verification of build `5a3e3ca9760c913f`** (superseded; resumed S2 session; records `validation/5.36/S2/reverify/`,
`validation/5.36/S2/regression-host/`):

* `tests/v536_hu.test.js`: 4 of 4 passed against its mwcli (`reverify/v536_hu-release.tap`): usage (exit 2),
  refusals (exit 1: bad cfg, `memMiB` below the estimate with nothing written), unreadable solutions (exit 3), a failed
  save (exit 4), a river spot solved to 0.2 % with the action sets checked and every strategy row summing to 1 per combo
  (host decimals and `precision=full`), `precision=full` equal to the host JSON after rounding, check64 against the
  solve's figure, and the determinism facts above. Also in the full regression run below.
* Memory refusal on the reference flop (`reverify/mem-refusal.txt`): `memMiB=2048` (and `memoryMiB=2048`) -> exit 1,
  `error: memory: this solve needs an estimated 2568.0 MiB ... nothing was allocated`, no stdout, no file; the
  weighted flop (2055.3 MiB) is refused at 2048 as well.
* Host unchanged: `tools/hu_host_check536.sh`, 9 of 9 identical (above); the host the regression suite built from this
  source is byte for byte `build/linux/eightmax` (`6c9d71b9...`).
* Compatibility suite: Linux 70 of 70 PASS, Windows under Wine 70 of 70 PASS (`reverify/compat-5.36-linux.json`,
  `compat-5.36-windows-wine.json`; Wine is functional evidence only).
* Self-tests (the 8 suites of package S): 247 checks passed, 0 failed (`reverify/selftests/`).
* Builds: two more clean copies of commit `77bf4af` gave the delivered bytes (BUILD-5.36.md).
* Regression suite **including the host tests** (the eightmax HTTP host on localhost, allowed in this round), release
  mwcli, `node --test` one file at a time, `EM_TEST_MWCLI_535` set (`regression-host/run-regression-host.sh`,
  `regression-5.36.tap`, `regression-5.36.classified.json`): 1031 top-level tests in 4760 s: PASS 991, FAIL 1, SKIPPED 39.
  The FAIL is `v510` "rbes beside the CUDA scoring route (simulated driver)": the scheduling decision read `CUDA`
  where the test expects `CPU after measuring CUDA`; it is decided from measured times (the same timing-dependent
  failure package S saw once under load); `v510` passed 19 of 19 in two reruns alone (`v510-rerun1-5.36.tap`,
  `v510-rerun2-5.36.tap`) and 19 of 19 on 5.35. The SKIPPED are missing old trees or result archives, root user, no
  OpenCL, no PowerShell, and two `v520_js` desktop-host tests that need `EM_TEST_HOST`; `v520_js` was run again with
  `EM_TEST_HOST` = the suite's host: 29 passed, 3 skipped (5.19 web directory), the two host tests passed
  (`v520_js-host-5.36.tap`). All 100 tests that were BLOCKED in package S's run (host not allowed) and its one
  classified FAIL (`v520_hu` c1d520, also a host case) PASS now; the `v31` "native host: protocol 4" test, NOT RUN in
  package S, passed (`s-vs-s2.txt`).
* Against the 5.35 tree (scratch copy of `base535`, the 5.35 Linux mwcli, the host built from the 5.35 source,
  `regression-host/run-compare-535.sh`): the 16 test files that start the host, `v520_js` with that host, and `v510`:
  318 tests, PASS 314, SKIPPED 4; every one has the same class under 5.36 except the timing-dependent `v510` test above
  (PASS under 5.35, FAIL in the 5.36 full run, PASS in both 5.36 reruns) (`compare-classes.txt`).

## Package S4: the release build `7f8469d8a33cab7f`

Package S4 is the final 5.36 build. It changes one test, `tests/v510.test.js` (commit `c80d64e`), and nothing else
that is fingerprinted: no native, interface or tool source. The S3 fix pass had reported the v510 test "5.10 processing
modes: rbes beside the CUDA scoring route (simulated driver)" as an open intermittent FAIL (section "Package S3"). The
diagnosis (`validation/5.36/S4/v510/`, README.txt there) found that the old check required two separate mwcli
processes to reach the same measured Hybrid / GPU-Preferred decision, which the scheduler (`native/score_schedule.hpp`,
unchanged since 5.10) does not promise: with the CUDA test double the device route costs about what the CPU does, so
one stall in either process's ~10 us measurement flips that process's decision. The old check fails at similar rates
with 5.35 (rebuilt byte for byte) and 5.36, and in every one of the 1,040 calibrated trainings of the diagnosis' driver and the
60 iterations of the independent verification's driver the reported decision was the scheduler's rule applied to
that process's own measured values. The new check verifies exactly that rule for each trainer, keeps every other assertion, and forces
the trainers to agree where the costs decide it (the test-only costs of `v51`); a mutant scheduler passes the old test
5 of 5 and fails the new one 5 of 5. Old and new expectation, reasons and rates: TEST-EXPECTATION-CHANGES-5.36.md. The
product is unchanged; `tests/load_sensitive.json` is unchanged.

**Proof that the release build computes what `d8f1e24abf9235f4` computes** (records `validation/5.36/S4/`,
README.txt there; the scripts of S3 with the S4 folders: `rebuild.sh`, `root-place.sh`, `verify.sh`, `hu-paths.sh`,
`regression.sh`, `v510-30.sh`, `verify-compare.sh`; the old programs are copies of the S3 `mwcli` `d4b3d915...` and
`mwcli.exe` `051af4fe...`; Wine 9.0 results are functional evidence only, never a Windows result):

| Check | Outcome | Result | Record |
|---|---|---|---|
| Builds | PASS | work tree and two clean copies (G, H) byte-identical (8 programs, `native.html`, `EightMax-Offline.html`, `build-info.json`); `verify_build.js` passed; warnings as for `d8f1e24abf9235f4` (6 Linux, 4 Windows); 1-minute load 0.4 to 1.0 | `builds/` |
| Programs against `d8f1e24abf9235f4` | PASS | same sizes; after replacing the build id (same number of occurrences, no old id left) the Linux programs differ only in the 20 bytes of the GNU build-id note, the Windows programs only inside the PE `CheckSum` field (the recomputed checksum in both files); the pages and `build-info.json` are identical after the swap (BUILD-5.36.md) | `builds/bindiff-d8f1.txt` |
| Build id | PASS | `mwcli --build-id` `7f8469d8a33cab7f` on Linux and under Wine | `verify.log` |
| `--hardware` old vs new | PASS | identical byte for byte, Linux and Wine; `basis` begins with the Workbench's `ruleText(RULE)` | `verify/ids/` |
| `--capabilities` old vs new | PASS | Linux and Wine: only `build` differs | `verify/ids/` |
| (a) compatibility suite | PASS | Linux 70 of 70; Wine 70 of 70 (functional evidence only); against both S3 passes: the same 70 outcomes and 0 differences in the 10 states, 21 node outputs, 11 `--ev` and 11 `--gain` results | `verify/compat-*.json`, `verify-compare.txt` |
| (b) `v536_hu.test.js`, `v536.test.js` | PASS | 6 of 6; 12 of 12 with `EM_TEST_MWCLI_535` set | `verify/v536_hu.tap`, `verify/v536.tap` |
| (c) self-tests | PASS | the 8 suites: 247 passed, 0 failed | `verify/selftests/` |
| (d) host check | PASS | `tools/hu_host_check536.sh` 9 of 9 identical; the record byte-identical to the S3 fix pass's | `verify/hostcheck.txt` |
| (e) heads-up solutions | PASS | the seven solves of S3 (Linux `turn-u` at 1 and 2 threads, river, `flop-third`; Wine `turn-u`, river, `flop-third`), old and new: 7 of 7 solution files identical (the S3 hashes), 42 of 42 `--hu-node` outputs (root, [1], [0,0]; host precision and `precision=full`) identical, every call exit 0, 7 of 7 `--hu-check64` identical; the `--hu-solve` lines differ only in `build`, the timing fields and `processPeakRssMiB` | `hu-paths.log`, `hu/` |
| (f) MCCFR training | PASS | `turn-3way` and `deal-stream-b8`, Linux and Wine: the same states (the S3 hashes) and `--node` bytes old and new; `--ev` `evBits` and status identical old vs new and equal to the S3 fix pass; `--gain` identical apart from its elapsed times and `deadline.*`; the training lines differ only in timing fields, `processPeakRssMiB`, batch-stage timings and counters, the measured thread-choice counters and `gpuStageBound` | `verify/mccfr/`, `verify.log`, `verify-compare.txt` |
| (g) full regression with the host tests | PASS | as S3 ran it (`regression.sh`, 2026-12-15, 4711 s, load average 0.12 at the start and 3.74 at the end): 1033 top-level tests, PASS 995, FAIL 0, SKIPPED 38 (TAP footer 1034 tests, 995 pass, 0 fail, 39 skipped with one nested skip); test by test against the S3 first pass: no class changed (995 PASS, 38 SKIPPED); against the S3 fix pass: identical except the v510 test (FAIL there, PASS here); the same skip reasons as both; the host the suite built is `build/linux/eightmax` (`e1fe4c3b...`); `v520_js` with that host 29 passed, 3 skipped, as before | `regression/` |
| (g) the first start of the regression run | BLOCKED | cut off after 582 of 1033 top-level results by a restart of the worker (2026-12-13; no footer, no exit line); kept labelled, not counted; in those 582: 0 failures; replaced by the complete run above | `regression-interrupted-20261213/` |
| The v510 test alone, 30 runs | PASS | 30 of 30 passed, right after (g), load average 2.6 to 3.7 | `v510-30.log`, `v510-30/` |
| Tree root | PASS | the 5.36 programs and `BUILD-INFO.json` at the root; `verify_build.js` on the root: exit 1 before, "Verified the executables, interface and source: 7f8469d8a33cab7f" after (BUILD-5.36.md, "The tree root") | `root/root-place.txt` |
| `SHA256SUMS.txt` | PASS | regenerated last (every tracked file except itself, sorted); on a `git archive` copy of the final commit `sha256sum -c` and `verify_build.js` at its root (results in the package report and the commit message; BUILD-5.36.md, "The tree root") | `sums.sh` |

The measurements of the earlier builds therefore stand for the release build (top of this file: which build made
which measurement).

## Package S3: the release-candidate build `d8f1e24abf9235f4` (superseded by package S4)

Package S3 was the release candidate (superseded by package S4, below). It changes `--hardware` (review finding S-R4: the heuristic of package S was
provisional, with no measurement behind it) to the measured hardware rule v2 of the Workbench's package M
(SOLVER-API-1.0.md 3.2; `threadsDeal` = min(2, logicalProcessors), `basis` = the rule's text with its measured points
and its provisional status until the PC thread sweep, `RUN-0370-MILESTONE6.5-TESTS.cmd` choice T, confirms it). The JSON
keys and their order are unchanged. Commit `db361ce` before it removed development-machine paths from
`tests/compat/run-compat.cjs`, `make-specs.cjs`, `expected.json` (and `README.md`); those files are inside the
fingerprint, so the build id changed. The test change is in TEST-EXPECTATION-CHANGES-5.36.md.

**Proof that the release build computes what `4ad76a7d1c929d0c` computes** (records `validation/5.36/S3/`, scripts
`rebuild.sh`, `verify.sh`, `mccfr-repeat.sh`, `regression.sh`; the old programs are copies of the S2 fix pass's
`mwcli` `922ed2fb...` and `mwcli.exe` `d25dc3df...`; one engine run at a time, threads 1 unless labelled; Wine 9.0
results are functional evidence only, never a Windows result):

| Check | Outcome | Result | Record |
|---|---|---|---|
| Builds | PASS | work tree and two clean copies (G, H) byte-identical (8 programs, `native.html`, `EightMax-Offline.html`, `build-info.json`); `verify_build.js` passed; warnings as before (6 Linux, 4 Windows) | `builds/` |
| Build id | PASS | `mwcli --build-id` `d8f1e24abf9235f4` on Linux and under Wine | `verify.log` |
| `--hardware` old vs new | PASS | Linux and Wine: only `recommended.threadsDeal` (4 -> 2 on this 4-processor machine) and `basis` differ; `basis` begins with the Workbench's `ruleText(RULE)` exactly; keys and order unchanged | `ids/`, `verify.log` |
| `--capabilities` old vs new | PASS | Linux and Wine: only `build` differs | `ids/` |
| (a) compatibility suite | PASS | Linux 70 of 70; Wine 70 of 70 (functional evidence only); against the S2 fix-pass runs of `4ad76a7d1c929d0c`: the same 70 outcomes, the same 10 states, the same 21 node outputs (SHA-256 raw and after CRLF -> LF), the same status and `evBits` of the 11 `--ev` and `gainBits` of the 11 `--gain` requests, on both | `compat-linux.json`, `compat-wine.json`, `compat-compare.txt` |
| (b) `v536_hu.test.js` | PASS | 6 of 6 (its own short threads 2 and 4 runs) | `v536_hu.tap` |
| (b) `v536.test.js` | PASS | 12 of 12 with `EM_TEST_MWCLI_535` set, the changed `--hardware` test included | `v536.tap` |
| (c) self-tests | PASS | the 8 suites: 247 checks passed, 0 failed (as for `4ad76a7d1c929d0c`) | `selftests/count.txt` |
| (d) host check | PASS | `tools/hu_host_check536.sh`: 9 of 9 identical (river at 1 and 2 threads, the 2-thread rows a labelled short check; turn at 1 thread; cores gen/sse/avx2); every result line equal to the S2 fix pass's | `hostcheck.txt` |
| (e) heads-up solutions | PASS | old and new programs, the same cfgs and options: Linux `turn-u` (`det=1`, 60 iterations, a check every 20) at 1 thread and at 2 threads (labelled), the river spot (120 iterations, a check every 10), the Workbench's `flop-third` cfg (3 iterations, `det=1`); Wine `turn-u`, river and `flop-third` (2 iterations): every solution file identical (`turn-u` `9d215627...` Linux, `08dc8e75...` Wine; river `1b0296b1...` Linux, `09497a38...` Wine; `flop-third` 433,736,895 bytes, `8f74842b...` Linux, `cad1e626...` Wine), the `--hu-node` outputs asked for and every `--hu-check64` output identical byte for byte. First pass (`verify.sh`): `--hu-node` paths asked for per run: Linux `turn-u` root, [1], [0,0]; Linux `turn-u` 2 threads root, [0,0]; Linux river and `flop-third` root, [1]; Wine `turn-u` root, [1], [0,0]; Wine river root, [1]; Wine `flop-third` root only. Fix pass (`fix/hu-paths.sh`, finding S3-R4): all seven solves again with root, [1] and [0,0] in every run, host precision and `precision=full`: 42 of 42 `--hu-node` outputs identical (exit 0 for all 84 calls), the same 7 solution hashes, 7 of 7 `--hu-check64` identical. The `--hu-solve` lines differ only in `build`, the timing fields and `processPeakRssMiB` | `hu/`, `verify.log`, `fix/hu-paths.log`, `fix/hu/` |
| (f) MCCFR training | PASS | `turn-3way` (200,000 deals) and `deal-stream-b8` (20,000 deals), 2 threads as in the suite, Linux and Wine: the same state bytes old and new (`b6992908...`, `a7b2224a...`), the same `--node` bytes (4 outputs Linux, 3 Wine), the same `--ev` `evBits` and status (2 requests each), the same `--gain` output apart from its elapsed times and `deadline.*` (`deadline.checks`, `maxCheckGapMs`, `phasesMs`; `turn-3way` gain4, Linux; the fix pass's `fix/reverify-compare.txt` compares it without those fields); the training lines differ only in the timing fields, `processPeakRssMiB`, the batch-stage timings and counters, the measured thread-choice counters and `gpuStageBound` (timing shares) | `mccfr/`, `verify.log` |
| (f) `--ev` results | PASS | `evBits` and status identical in every run of both programs (12 runs of the first pass, 80 of the fix pass) | `mccfr/repeat.txt`, `fix/repeat2.txt` |
| (f) `--ev` work counters | PASS | the whole `--ev` output differs old vs new in `elapsedMs`, `deadline.*`, `work.treeVisits` and (2 threads) `execution.coverageMemory`. First pass, 3 runs of each program on one state (`mccfr-repeat.sh`; the field lines of `repeat.txt` were written by a script that was not recorded, recomputed identically by `fix/repeat-fields.py`): at 1 thread every old-vs-new difference also varies within one program; at 2 threads `deadline.checks` differed (old 29, 29, 29; new 31, 31, 31) and was constant within each program, which the first pass's README wrongly reported as varying (finding S3-R2). `deadline.checks` counts the adaptive clock checks of `Poller::slow` (`source/native/ev_control.hpp`: the countdown halves after a gap over 1 ms and doubles under 0.125 ms), so it depends on timing. Fix pass (`fix/mccfr-repeat2.sh`, 20 runs of each program per thread count, alternating, load average 0.12 to 0.19): at 2 threads `deadline.checks` takes 28 to 36 for the old and 28 to 32 for the new program, at 1 thread 22 to 24 and 22 to 26; every field that differs old vs new also varies within one program, at both thread counts | `mccfr/repeat.txt`, `fix/repeat-fields.py`, `fix/repeat2.txt` |
| (g) full regression with the host tests | PASS | run as the S2 fix pass ran it (`regression.sh`: `node --test --test-concurrency=1` over `tests/*.test.js`, the eightmax host on localhost, the release mwcli, `EM_TEST_MWCLI_535` and the archived 5.13 to 5.15 programs set): 1033 top-level tests in 4705 s, PASS 995, FAIL 0, SKIPPED 38 (TAP footer 1034 tests / 39 skipped with one nested skip), exactly the counts of `4ad76a7d1c929d0c`; test by test against its run (`compare-prev.py`): 994 PASS -> PASS, 38 SKIPPED -> SKIPPED with the same skip reasons, no class changed; the one unmatched pair is the renamed `--hardware` test (PASS under its old name, PASS under its new name; TEST-EXPECTATION-CHANGES-5.36.md); the host the suite built is byte for byte `build/linux/eightmax` (`ad7fc1ad...`); `v520_js` with `EM_TEST_HOST` = that host: 29 passed, 3 skipped (5.19 web directory), as before | `regression/` (`compare-4ad7.txt`, `skip-reasons-compare.txt`) |

The measurements of the earlier builds therefore stand for the release build (top of this file: which build made
which measurement).

### Review of package S3 and the fix pass

Findings S3-R1 to S3-R6 of the independent review of package S3, all minor, were addressed without changing a program
or a fingerprinted file (the build stays `d8f1e24abf9235f4`; records `validation/5.36/S3/fix/`, `fix/README.txt`):

* S3-R1 (SOLVER-API-1.0.md 3.4 claimed the same bytes "for every verb"): narrowed to the outputs that were compared,
  with the fields that differ; it now says that the other verbs were not compared old vs new. The same wording at the
  top of this file was narrowed.
* S3-R2 (`--ev` counters): the field script is recorded (`fix/repeat-fields.py`, which reproduces the 4 field lines of
  `mccfr/repeat.txt`); 20 more runs of each program (`fix/mccfr-repeat2.sh`) show `deadline.checks` varying within
  each program at 2 threads too; the (f) rows above and `S3/README.txt` say what each run showed. The label
  "PASS (explained)" is gone.
* S3-R3 (paths): `<dev>` now stands for the work folder, as the path rule says (it stood for its 5.36 subfolder, so
  the release tree is now written `<dev>/em536/src`); the self-test messages that a program had cut short inside the
  scratch folder (one line of `selftest511.err`, 7 files, 8 with the fix pass's re-run) now read `<scratch:cut>`; the README of `validation/5.36/` was corrected. `validation/5.36/` was
  copied again from the development records with these rules (`fix/sanitize.py`, which takes the paths as arguments).
* S3-R4 (`--hu-node` paths): all seven solves were run again with root, [1] and [0,0] in every run (row (e)).
* S3-R5 (the tree root): see "Not a releasable root state" below.
* S3-R6 (superseded builds): `87daa00fc7c7fc34` added to CHANGELOG.md and SOLVER-API-1.0.md 3.4.

The package's test set was run again on the final tree (`fix/reverify.sh`: `--hardware`, `--capabilities`, the
compatibility suite on Linux and Wine, `v536_hu`, `v536`, the 8 self-test suites, the host check, the MCCFR
comparison; results in `fix/README.txt`): all PASS (compatibility suite 70 of 70 on Linux and under Wine, functional
evidence only, with 0 state or result differences against the first S3 pass and against `4ad76a7d1c929d0c`; `v536_hu`
6 of 6; `v536` 12 of 12; self-tests 247 of 247; host check 9 of 9, byte-identical to the first pass's record; the MCCFR
states, `--node` outputs, `--ev` bits and `--gain` results identical old vs new). The full regression suite with the
host tests was run again too (`fix/regression.sh`): **FAIL**, 1033 tests, PASS 994, FAIL 1, SKIPPED 38 (part of the run
under load, load average up to 3.59). The failing test is v510 "5.10 processing modes: rbes beside the CUDA scoring
route (simulated driver)": in Hybrid mode the two trainers reached different measured scheduling decisions ('CPU after
measuring CUDA' vs 'Hybrid'). Every other test has the class of the first S3 pass and of `4ad76a7d1c929d0c`, with the
same skip reasons. No program changed in the fix pass, and the same test failed the same way in two earlier 5.36 runs
(`S/superseded-87daa00fc7c7fc34/`, `S2/regression-host/`); re-run (`fix/v510-rerun.sh`): `v510.test.js` alone 19 of 19,
then 18 of 19 (the same test, the same message), the test alone 10 of 10. It is an intermittent, timing-dependent
failure that predates the fix pass; it is reported as a FAIL and is open (the test and the program were not changed). Package S4
changed the test (section "Package S4"; TEST-EXPECTATION-CHANGES-5.36.md); the program stayed unchanged.

**Not a releasable root state** (resolved in package S4: BUILD-5.36.md, "The tree root"). At the commits of package S3 (from `c91b2e2` on, and the fix pass's), the tree root
holds the 5.36 `BUILD-INFO.json` (`d8f1e24abf9235f4`) but the 5.35 `EightMax.exe`, `mwcli.exe`, `eqtime.exe`,
`gpustress.exe` and `EightMax-Offline.html`, and `SHA256SUMS.txt` lists those 5.35 bytes: `verify_build.js` on the tree
root FAILS (`fix/root-dryrun.txt`). No release tag or ZIP may be made from it. The release packaging must first put
`build/windows/*.exe` and `build/EightMax-Offline.html` at the root, regenerate `SHA256SUMS.txt` with the 5.35 rule
(every file of the tree except itself, sorted) and run `verify_build.js` on the tree root. A dry run of exactly these
steps on a `git archive` copy (`fix/root-dryrun.sh`; the tree was not changed) passed: `Verified the executables,
interface and source: d8f1e24abf9235f4`, `sha256sum -c` OK.

## Independent review (before release) and what changed

Findings S-R1 (reserved tables could stop a training 5.35 completes: fixed, charging rule), S-R2 (`tableCapacityBytes`
at memory-limited stops in fallback mode: fixed), S-R3 (`v523` default mode now checks the stopped state against an
unstopped run), S-R5 (compatibility suite now in the tree, `source/tests/compat/`), S-R6 (hash rebuild wording
corrected) and S-R7 (relocation now tested with `EIGHTMAX_RESERVED_TABLES=small`) are addressed in this build. S-R4
(`--hardware` `threadsDeal`/`batchDeals` were a provisional heuristic, not the measured rule of design 2.2.3) was
closed in package S3 by the measured rule v2 (build `d8f1e24abf9235f4`, section "Package S3"; the rule itself stays
provisional until the PC thread sweep). Open: the S-R7 remainder: the host built with
reserved tables and `mw_import` into a study that already holds tables were not run in package S (host tests were
outside it). Package S2 ran the suite's host tests against this build (all passed, above), which import states through
the host (`v29`, `v31`); a dedicated measurement of the import peak with reserved tables was still not made.

### Review of package S2 (heads-up verbs) and the fix pass

Findings S2-R1 to S2-R7 of the independent review of build `5a3e3ca9760c913f`, all minor, are addressed in build
`4ad76a7d1c929d0c` (commit `bc6a2c8`, tests in `tests/v536_hu.test.js`, records `validation/5.36/S2/fix/`):

* S2-R1 (determinism wording): SOLVER-API-1.0.md 5 and MW-PROTOCOL.md now say that only `checkEvery=K` gives the same
  checks; the host schedule ending at `maxIter` gives the same solution bytes but other check iterations
  (`fix/det/det.txt`: threads 1 twice and 2 twice, checks at [3,15,26,39,58,60], [3,10,18,27,40,60],
  [3,10,17,25,37,55,60], one solution `9d215627...`; `checkEvery=20`: the same checks and figures in all four); the
  timing fields always differ; the flop was measured at threads 1 and 2 only. New test: the host schedule at maxIter,
  threads 1 and 2, the same solution.
* S2-R2 (load estimate of `--hu-node`/`--hu-check64`): fixed, `SolverVT.load_mem_mb` (Memory, above). New test.
* S2-R3 (evidence gaps): the exit=127 attempt and the script-less refusal record are annotated; the refusal was re-run
  by `fix/mem.sh`; the missing load record of measurement (a) 1 % is stated and its timings are called unusable.
* S2-R4 (gen = sse): stated as identical by construction on Linux (same source and flags), not a determinism result,
  here, in SOLVER-API-1.0.md, MW-PROTOCOL.md, `build.sh` and the test.
* S2-R5 (untested capabilities): new test with a raked river cfg (EM8SOL3 file, `raked:true`, the host's note, node
  rows, check64 `zeroSum:false`, the raked EVs differ from the unraked ones), an ICM-table cfg (EM8SOL2, node
  `icm:true`, solved to 0.5 %, check64 `zeroSum:false`) and rake + ICM refused; the determinism loop checks the pool's
  `threads` (and `threadsRequested`) of every run.
* S2-R6 (`threads=` not clamped): fixed (above). New test (`threads=256`).
* S2-R7 (temp dirs left after a failed test): every test removes its folder with `t.after`; the four leftovers of the
  S2 development session were deleted.

What the fix pass did not change: the solve's arithmetic. The host check (9 of 9 identical, the same iterations and
solution prefixes as for `5a3e3ca9760c913f`), the turn `det=1` solution (`9d215627...`, as before) and the Wine river
solutions (`1b0296b1...` sse, `09497a38...` avx2, Linux and Wine, `fix/wine-compare.txt`) are the bytes of
`5a3e3ca9760c913f`, so the measurements above, made with `5a3e3ca9760c913f`, stand for this build.

## What has not been run

The checks marked PC or CI below need a Windows PC, an NVIDIA GPU or the hosted runner; they are not blockers for the
source release and are left to the PC and CI rounds.

* PC / CI: a Windows run on Windows (only Wine 9.0 here, functional evidence only); a hosted Windows build (GitHub
  runner); the PC thread sweep that would confirm the `--hardware` rule (`RUN-0370-MILESTONE6.5-TESTS.cmd` choice T),
  so the rule stays provisional; a real CUDA device (here the CUDA route was tested only with the test double of
  `tests/cuda_driver_fixture.cpp`).
* The Windows execution checks of the release script (`release536.py` step 3 natively or with `--wine`): NOT RUN
  (no Windows here; Wine aborts at start-up in this container). The release archive itself was made and checked on its
  extracted copy (section "Release archive"); before it, the tree as one ZIP was 104.99 MiB
  (`validation/5.36/S4/zipsize.txt`, commit `b64c58f`).
* The official one-file-at-a-time runner `tools/run_tests.js` (the suite was run with `node --test
  --test-concurrency=1`, one file at a time, in packages S2, S3 and S4).
* An HTTP comparison of `/api/node` against `--hu-node` (the identity rests on the shared `VT->node_info` code path,
  the driver comparison of `hu_host_check536.sh` and the host tests).
* The host tests were not run for package S's build `ef359583d4288fdc`; they were run for builds `5a3e3ca9760c913f`,
  `4ad76a7d1c929d0c`, `d8f1e24abf9235f4` and the release build `7f8469d8a33cab7f` (above).
* The measurements (a) to (c), the memory figures and the reserved-table runs were not repeated with the release build
  (packages S3 and S4 show that it computes the bytes of `4ad76a7d1c929d0c` and `d8f1e24abf9235f4` on the outputs
  compared; timings were not re-measured).
* Not open any more: the tree root (placed in package S4; review finding S3-R5) and the intermittent v510 FAIL of the S3
  fix pass (package S4 changed the test; it passed in the full regression run and 30 of 30 times alone).
