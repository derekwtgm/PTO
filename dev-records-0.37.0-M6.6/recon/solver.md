# M6.6 reconnaissance: native solver internals (EightMax 5.36, build 7f8469d8a33cab7f)

Scope: `<em536>/source/native` (+ `source/tools`), with the Workbench call sites that set the limits.
All paths below are relative to `<em536>/source/native` unless they start with `/`. Workbench = `<dev65>`.
Labels: **[V]** verified by reading the code or by running something here, **[M]** measured here (only `--hu-estimate`: it builds the tree and allocates nothing, about 0.1 s), **[R]** taken from a 6.5 report or record, **[H]** hypothesis or projection.

Headline findings:
1. **The task's premise for item 2 is partly wrong [V/M].** The heads-up solver already stores regrets and strategy sums in **16-bit** (2+2 bytes per (node, action, hand)) for every tree whose float32 size is above 4000 MB, and it already has **suit isomorphism** (on by default). All 16 refused trees are already 16-bit. Moving to "float32 regrets/strategy sums" would **double** their memory (measured: 2568.0 -> 5087.4 MiB on the reference flop). "Shared board data" is already shared, and the board tables are about 16 MiB of a 2.5 GB tree.
2. **About 98 % of a heads-up flop tree's memory is the per-(node, action, hand) arrays, and at least 83-88 % of those floats are river nodes [M].** The levers that matter are the river data, the hand count per node, the bet tree width (maxBets 3 and 100 bb stacks) and the flop stage of the linked chain.
3. **9 of the 16 refused cells are turn or river decisions, and they were refused at "Stage 1 (flop)" [R/V].** The linked chain solves a full flop DCFR tree only to pass ranges forward. A turn-root tree is about 1/100 of the flop tree (26.1 vs 2568.0 MiB; 77.2 vs 11,490.2 MiB deep) [M].
4. The 8192 MiB ceiling is `EIGHTMAX_MEMORY_MIB` in `solver.c:592-597` (default 4096, accepted 32..8192). The 3,600 s limit is **not native**: it is the Workbench bridge timeout `huSolve: 3600000` (`analysis/mwcli-bridge.cjs:58`). `--hu-solve` itself is never stopped by the clock (`hu_run536.h:52-55`).

---

## 1. Multiway MCCFR (mw.cpp, mw_es.hpp, mw_es_impl.hpp, action_ev.hpp)

### 1.1 Sampling scheme [V]
- **External-sampling MCCFR** (spec protocol 4), header `mw_es.hpp:1-28`. The updating seat enumerates every action. Every other seat samples one action from `q = exploreKeep*sigma + exploreMix/k`, with defaults 0.9 and 0.1 (`mw_es.hpp:636`, applied in `mw_es_impl.hpp:292-293`; configurable at `mw.cpp:597`). Chance is sampled: one deal per update, and each chance state is followed with one child (`descendP(..., CHANCE_SLOT)`, `mw_es_impl.hpp:269`).
- An opponent node returns `sigma(a)/q(a)` times the child value (`mw_es_impl.hpp:318-324`). At the updating seat, regret increments are scaled by `opp/sp` (pi_-i/q_-i), and average increments by `own/sp` (stochastically weighted averaging).
- Opt-in variants:
  - 5.5 `enumerateFrom`: exact expectation over the opponent at late streets (`:279-289`);
  - 5.6 "river-cross" `learnAll`, a shared walk of an enumerated final street (`:191-245`);
  - 5.10 RB-ES Rao-Blackwellised estimator (`es_rbes510*.hpp`, `mergeRB` `:726`);
  - 5.14 pruning `nrp-5.14-v1` (`:329-345`);
  - terminal baselines (`:296-313`).
- The Workbench always sends: `weighting:'linear'`, `regretMatching:'standard'`, `actionStreams:'shared'`, `batchDeals:1` and abstraction `compact` (group keys) (`src/solver-translate-536.js:382`, `src/solver-translate-535.js:92`).

### 1.2 Regret update, regret matching, discounting, average [V]
- **Regret matching:** `policy()` at `mw_es_impl.hpp:90-97` gives `s[a] = max(0, R[a]) / sum`, and uniform when the sum is 0 or the row does not exist yet.
- **RM+** (opt-in `regretMatching:"plus"`, `mw.cpp:921`) clamps before and after the add (`merge`, `mw_es_impl.hpp:705-708`).
- **Weighting** (`mw.cpp:911-919`):
  - `linear` is the default when the field is absent. Regret step = avg step = iteration+1 (or deal-weighted with a batch schedule), `mw_es_impl.hpp:958-959`.
  - `uniform`.
  - `dcfr`: alpha 1.5, beta 0, **gamma 2** (`mw.cpp:918`; note the HU DCFR default gamma is 3). It uses lazy per-row discounting. `struct Dcfr` (`mw_es.hpp:69-108`) keeps prefix products as mantissa plus exponent, so that beta=0 (x1/2 per iteration) never underflows. `catchUp()` (`mw_es_impl.hpp:676-681`) brings a row from `rm.sync` to the current iteration. The average weight is t^gamma (`mw_es.hpp:107`, `:959`). The schedule tables cost 32 B per iteration, charged to the budget (`mw_es_impl.hpp:948-952`).
- **Storage:** each row holds `2k` doubles (k regrets, then k average sums) in `m.vals`.
  - Per new row: `2*k*8` bytes (x2 with batchDeals>1 for the `delta` buffer), plus `RowMeta` (32 B), plus the hash slot share (`mw.cpp:215, 265-279`).
  - The hash doubles when half full and is refused when `bytes + newSlots*12 > budget` (`mw.cpp:232-235`). That is why the 2048 MiB table stops at **2^24 rows** (16,777,206 to 16,777,208 rows observed) and 4096 MiB at 2^25 [V code, R numbers: CPU-GPU-Memory report 6.1; cov134 jsonl `rows 16777206, tableMiB 1711.1`].

### 1.3 EV and its confidence interval [V]
- `action_ev.hpp` (header `:1-80`) has two methods. `exact` is full enumeration. `sampled` is Monte Carlo from the exact posterior, drawn in blocks of 256 with per-block seeds and reduced in block order, so the result is the same for any thread count.
- The interval is `ci95 = ev +- 1.96*se` per action, unadjusted (`action_ev.hpp:1278`). Family-wise intervals and Holm p-values are under `multipleComparisons`.
- The interval measures **only the Monte-Carlo error of the EV evaluation of a fixed strategy**, not the training error.
- Workbench gate: `ev-ci95` half-width <= `EV_CI95_HALF_MAX_PCT_POT = 2` % of the starting pot (`analysis/quality.cjs:45,131`). DCFR EVs count as exact (`linked-analyzer.cjs:145`).

### 1.4 Determinism with threads [V]
- MCCFR: state identifiers are assigned at merge in deal order, so results never depend on the thread count (`mw_es.hpp:19-21`). The shared stream traverses one deal at a time, so it uses 1 traversal thread. Deal streams run batches in parallel. `EIGHTMAX_THREAD_CHOICE=fixed` disables the measured thread choice (`mw_es_impl.hpp:926`).
- HU DCFR: `set_det(1)` keeps per-card vectors and sums them in item order (`solver.c:148-160, 794-822`). mwcli defaults to `det=1` (`mwcli_hu536.hpp:52`). With `checkEvery` set, the solution is bit-identical at 1, 2 and 4 threads [R: CPU-GPU-Memory report 2.2, `linked-analyzer.cjs:89`]. The Windows dual build picks the avx2/FMA core automatically, so its bits differ from `gen` [R: WINDOWS-CI-REGRESSION-5.36 #11-12].

### 1.5 Checkpoints and state format [V]
- MCCFR state: `EMMW4` (cash: `EMMC4`) (`mw.cpp:1634-1635`; layout in `MW-PROTOCOL.md`). It holds the betting-state table, rows and float64 values.
- `EMZ1` is a lossless deflate container with byte-shuffled float64 blocks, per-block CRC-32 and a final SHA-256 (`emz.hpp:1-20`).
- Restore memory is estimated before allocation (`restoreEstimate`, `mw_es.hpp:113-130`). The independent verifier is `checkpoint_native.hpp` (EMMW4 oracle with an external sort). Atomic save: `state_file.hpp` (temp file, flush, rename, Windows retry).
- HU DCFR solution: `EM8SOL2` (raked: `EM8SOL3`) (`solver.c:1727-1810`). Layout: cfg JSON, iso flag, dataSize, nNodes, t, exploitability, a per-node f32 scale, then the **average strategy only, 16-bit**, then locks.
  - **No regrets are saved:** a loaded solution is `viewOnly` (`solver.c:1782`), so **a DCFR solve cannot be resumed or extended**.
  - `s_load` refuses when the full solve estimate `s_mem_mb` is above the guard (`solver.c:1779`), even though loading allocates only about half of it.

## 2. Heads-up DCFR (`solver.c`, `cfg.c`, `hu_run536.h`, `mwcli_hu536.hpp`)

### 2.1 Algorithm [V]
- Full-tree, vector-form (all hands at once) **Discounted CFR** with alternating updates (`s_iterate`, `solver.c:1353-1366`). Nothing is sampled: chance nodes enumerate every card, weight 1/45 (turn) or 1/44 (river) (`solver.c:807`).
- Defaults: alpha 1.5, beta 0, gamma 3 (`solver.c:1`; `cfg.c:72` gamma 3).
  - Positive regrets are multiplied lazily by `CUM[t-1]/CUM[last-1]`, where `CUM[k] = prod k^1.5/(k^1.5+1)` (`cum_grow` `:582-590`, `:860`).
  - Negative regrets are multiplied by `2^-(t-last)` (0 after 60 iterations) (`:861`).
  - The strategy sum is multiplied by `(last/t)^gamma` and gets `+ reach*sigma` (`:883-891`).
  - Plain RM in `regretMatch` (`:739-751`). The average is in `avgStrat` (`:753-765`).
- 16-bit mode re-quantizes every touched node after each update: regrets `i16` with per-node scale `RSC = max|r|/32767`, sums `u16` with `SSC = max/65535` (`:866-871`, `:887-891`).
- **Exploitability** = (BR_0 + BR_1)/2/Z, as % of the starting pot P0 (`s_exploit` `:1380-1397`; ICM and rake use the general-sum form). `--hu-check64` recomputes it in double precision.
- **Solve loop** (`hu_run536.h:56-82`): it stops at the first check with `ex <= target` and `it >= 10`, or at maxIter (at most 49,000, `mwcli_hu536.hpp:35`). The check schedule is `em_hu_next_check` (`:28-50`), or every `checkEvery`. There is **no time limit in native code**.
- Workbench defaults: target 0.5 %, maxIter 1000, checkEvery 10, core auto, threads auto (4), memMiB from the hardware rule (`linked-analyzer.cjs:69`). The result is 'insufficiently-trained' above 1 % of the pot (`:56`).
- Threads: the pool splits work at the top chance nodes (`chanceNode` `:805-840`).

### 2.2 Tree representation [V]
Built by `s_build` (`solver.c:413-536`) through `bAction` (`:320-393`) and `bStreetEnd` (`:272-311`).

**Struct-of-arrays per node** (`struct Game` `:164-187`; `newNode` `:192-205`):

| Field | Type | Bytes |
|---|---|---:|
| TY | u8 | 1 |
| ST | u8 | 1 |
| PL | i8 | 1 |
| NC0 | f32 | 4 |
| NC1 | f32 | 4 |
| BASE | f32 | 4 |
| CS | i32 | 4 |
| NN | i32 | 4 |
| NX | i32 | 4 |
| DO | i64 | 8 |
| RSC | f32 | 4 |
| SSC | f32 | 4 |
| LR | i32 | 4 |
| LS | i32 | 4 |
| LOCK pointer | | 8 |
| RK (rake only) | | 4 |

- The real total is about 58-62 B per node. `mem_bytes` uses 48 B per node.
- Per child edge: CHN i32, CHC i8, CHK u8, CHA f32, CHP u8, so 11 B (the estimate uses 10).
- Data arrays: a decision node of player q with nA actions owns `nA * N[q]` slots at offset `DO` (`:375-376`). N[q] is **every** combo with weight > 0 that does not touch the flop. It is **not** reduced at turn and river nodes for combos blocked by the turn and river cards.
- Boards: one `Board` (sorted hand order plus lt/le indexes, 6 B per hand) for each of the 1176 (turn, river) pairs of a flop, shared by all nodes (`mkBoard` `:216-246`).
- Suit isomorphism: `iso` (default 1, `cfg.c:64`). A chance child whose card is a suit-permutation twin shares the canonical subtree (`CHP`, `:285-302`). This applies only when the board **and both ranges** are invariant under the permutation within 1e-6 (`symOK`, `:487-505`).
- Hard limits:
  - 40,000,000 nodes (`:193`);
  - growth guard `capN*35 + capC*11 <= EIGHTMAX_MEMORY_MIB` (`:196, :209`);
  - 64 runout lists (`:256`);
  - maxBets 0..8 (`cfg.c:57`).

### 2.3 Memory estimator [V]
`mem_bytes` (`solver.c:539-545`), which `--hu-estimate` prints as `stats.memMB` and `--hu-solve memMiB=` compares against (`mwcli_hu536.hpp:194-195`):
```
dataSize * (16-bit ? 4 : 8) + nNodes*48 + nCh*10 + sum_boards (m0+m1)*6 + threads*(maxDepth+4)*maxN*4*(2+2*maxA)
```
- Bytes per (decision node, action, hand) "slot": **4 B in 16-bit mode, 8 B in float32 mode**. An information set (node x hand) with nA actions costs 4*nA or 8*nA B.
- The storage choice is `decide_comp` (`:556-562`). With `compress:-1` (the Workbench default, `src/solver-translate-536.js:75`) it picks 16-bit when `dataSize*8 > compressAboveMB` (default **4000 MB**, `cfg.c:61`). So float32 is used only for trees below about 4000 MiB at float32 (about 2000 MiB at 16-bit).
- `--hu-node` and `--hu-check64` use `s_load_mem_mb` (`:569-573`): 16-bit strategy only, plus check64 doubles.

Measured breakdown, reference flop `validation/5.36/S2/measure/flop-uniform.cfg.json` (Ks8d5h, pot 5.7, stack 22.7, 1176 combos each, maxBets 2) [M]. Total `memMB` 2568.0, of which floats = 2519 MiB (98.1 %).

| Item | Value |
|---|---:|
| nodes | 606,714 |
| decisions | 247,368 |
| floats | 660,422,784 |
| floats x 4 B | 2519.3 MiB |
| nodes x 48 B | 27.8 MiB |
| boards: 1176 x about 2350 hands x 6 B | about 16 MiB |
| per-thread buffers | a few MiB |

### 2.4 Why the studies need 6,800 to 22,700 MiB [M/H]
Variations of the reference cfg, `--hu-estimate` (inputs in `<scratch>/m66recon/cfg/`):

| cfg | floats | storage | memMB |
|---|---:|---|---:|
| reference (maxBets 2) | 660.4 M | 16-bit | 2568.0 |
| same, `compress:0` (float32) | 660.4 M | f32 | **5087.4** |
| maxBets 3, same sizes | 660.4 M | 16-bit | 2568.1 |
| maxBets 3, 3x raises on every street | 738.6 M | 16-bit | 2870.1 |
| **100 bb-like: pot 5, stack 97, maxBets 3, raises 3x/a every street** | 2,969.4 M | 16-bit | **11,490.2** |
| reference with river bets and raises removed (river check/check only) | 112.8 M | f32 | 883.3 |
| 100 bb-like, river bets and raises removed | 347.3 M | f32 | 2689.1 |
| rainbow, iso on (uniform ranges) | 660.4 M | 16-bit | 2568.0 (iso gives nothing) |
| two-tone Ks8s5h, iso on / off | 402.2 M / 660.4 M | f32 / 16-bit | 3104.5 / 2568.0 |
| monotone, iso on / off | 191.0 M / 660.4 M | f32 / 16-bit | 1481.9 / 2568.0 |
| turn root (reference + one turn card) | 3.27 M | f32 | 26.1 |
| turn root, 100 bb-like | 9.90 M | f32 | 77.2 |

Conclusions:
- The cost is driven by:
  - stack depth with maxBets 3: about 4.5x;
  - the recorded sizes added to the menus;
  - wide ranges: limped pots, about 1176 combos;
  - the river: **at least 83 % (reference) and 88 % (100 bb) of the floats are river nodes**.
- The refused cells are c6/c8 100 bb cash and t6/t8 25 bb limped pots. That matches.
- Note: iso moves trees between 2000 and 4000 MiB into float32 mode (the threshold is on the float32 size), so a two-tone iso tree can show a *larger* estimate (3104.5) than the non-iso 16-bit tree (2568.0). With a memory cap, forcing `compress:1` halves such trees [M].

### 2.5 hu-memory-refused path and thresholds [V]
1. The Workbench sets `EIGHTMAX_MEMORY_MIB = min(memMiB, 8192)` for the HU child (`analysis/mwcli-bridge.cjs:62-70`, `HU_GUARD`).
2. It runs `--hu-estimate` (`linked-analyzer.cjs:502`), then `--hu-solve ... memMiB=`.
3. `mwcli_hu536.hpp:115-121` `memRefused` gives exit 1 with `error: memory: this solve needs an estimated X MiB (--hu-estimate stats.memMB), above memMiB=...; nothing was allocated`.
4. Native second guard: `s_alloc` (`solver.c:598-601`) refuses above `memory_limit_mb()`, which is `EIGHTMAX_MEMORY_MIB` with default 4096, used only if 32 <= v <= **8192**, else 4096 (`solver.c:592-597`).
5. The analyzer labels the result `hu-memory-refused` (`linked-analyzer.cjs:510-520`). `aboveEngineMaximum` is set when the estimate is above 8192.
6. The memory setting comes from the hardware rule: `min(max(rule, min(3072, ceiling)), 8192)`. That is 6000 MiB on the 16 GB PC (`analysis/hardware-rule-0370m65.cjs:190-212`, `HU_MEMORY` `:198`).

The 3,600 s limit is defined in two places:
- **Workbench** `analysis/mwcli-bridge.cjs:58` `HU_DEFAULTS.timeoutMs.huSolve: 3600000`; the CPU-GPU-Memory report calls it "solve cap 3600 s, open issue" (section 3, section 6). Other 3600 s caps: `mwcli-bridge.cjs:38` (`train: 3600000`) and `src/convergence.js:13` (`timeLimitSeconds` 5..3600).
- Native maxima of 3,600,000 ms exist only for the MCCFR `--ev` `timeLimitMs` (`action_ev.hpp:1126`), `--gain` (`mwcli_response59.hpp:51`), `EM_CANCEL_AFTER_MS` (`mwcli.cpp:390`) and the host EV job (`ev_jobs.h:235`). They are not the DCFR limit.

Time per iteration [R]: 4.60 s at 4 threads on CI (flop-uniform, 2568 MiB). The 5.35 host reached 0.494 % at 123 iterations in 722 s. **[H]** Iteration time scales about linearly with floats:
- 13,792 MiB: about 25 s per iteration, so about 130 iterations in 3600 s with checks every 10;
- 22,669 MiB: about 40 s per iteration, so about 80 iterations.

Even with enough memory, the 3600 s cap would make the largest trees miss the 0.5 % target.

### 2.6 The 16 refused cells (6.5 defaults, `cov134-m65`) [R]
Source: `<dev65>/evidence/0.37.0-m65/m2-study/b1/cov134-m65/cov134-m65.jsonl.gz` (16 rows with `error hu-memory-refused`). Every refusal happened at **Stage 1 (flop)**: hu.memMiB 6000, source `hu.memMiB`. The memory and stage figures are from the jsonl. The 6819.2 MiB message is cut in the record, so its "under 8192" status is inferred. Boards, ranges and the cfg are **not recorded** in the jsonl.

| # | cell | street | estimate MiB | > 8192? |
|---|---|---|---:|---|
| 1 | B:c8:100bb:flop:3bet:facing-bet | flop | 6,819.2 | no (would fit 8192) |
| 2 | B:t8:25bb:river:limped:facing-bet | river | 8,362.2 | yes |
| 3 | B:c6:100bb:turn:single-raised:facing-bet | turn | 9,033.2 | yes |
| 4 | B:c6:100bb:river:single-raised:first | river | 9,033.2 | yes |
| 5 | B:c8:100bb:flop:single-raised:first | flop | 9,033.2 | yes |
| 6 | B:c8:100bb:river:single-raised:first | river | 9,033.2 | yes |
| 7 | B:t6:25bb:flop:limped:facing-bet | flop | 10,299.6 | yes |
| 8 | C:c8:100bb:rake:flop-facing-bet | flop | 10,879.5 | yes |
| 9 | B:c6:100bb:flop:limped:facing-bet | flop | 13,792.5 | yes |
| 10 | B:c6:100bb:river:limped:facing-bet | river | 13,792.5 | yes |
| 11 | B:c8:100bb:turn:limped:first | turn | 13,792.5 | yes |
| 12 | B:c8:100bb:turn:single-raised:facing-bet | turn | 14,837.7 | yes |
| 13 | B:c6:100bb:flop:single-raised:first | flop | 14,837.7 | yes |
| 14 | B:c8:100bb:flop:limped:facing-bet | flop | 22,668.7 | yes |
| 15 | B:c8:100bb:river:limped:facing-bet | river | 22,668.7 | yes |
| 16 | B:c6:100bb:turn:limped:first | turn | 22,668.7 | yes |

By street: flop 7, turn 4, river 5. Only 8 distinct estimates, so several cells probably share one flop tree [H].

### 2.7 What a more compact layout could save [H, computed from 2.3-2.4]
Baseline: 16-bit, 4 B per slot, floats about 98 % of the estimate.

| Change | Factor on the estimate | Notes |
|---|---:|---|
| float32 regrets and sums | **x2.0 (worse)** | measured, 5087.4 vs 2568.0 |
| 8-bit strategy sums (per-node scale, like the save file's 16-bit), 16-bit regrets | about x0.75 | 3 B per slot; average precision 1/255 of the node max (the save file keeps 1/65535); needs an accuracy check |
| store only unblocked hands per board at turn and river nodes | about x0.92 | 1176 -> about 1128 turn / 1081 river combos; needs per-street hand index maps |
| no strategy sums at river nodes (re-solve the river subgame from the saved turn average when queried) | about x0.58 | river >= 83-88 % of floats; algorithm change |
| shared board data | about x1.00 | already shared; boards about 16 MiB |
| iso on a two-tone or monotone flop | x0.61 / x0.29 | only if both ranges are suit-symmetric; rainbow flops: x1.0 |
| turn/river cells: no flop DCFR stage (MCCFR or a reduced flop tree for range propagation, labelled), then a turn-root DCFR | flop tree -> about 1 % | makes the 9 turn/river cells fit trivially (77 MiB for a 100 bb-like turn root) |

Projection with 8-bit sums and unblocked hands (about x0.69) on the 16 estimates:
- 6819 -> 4705 and 8362 -> 5770 fit 6000 MiB.
- 9033 -> 6233, 10300 -> 7107 and 10880 -> 7507 fit 8192 only.
- 13793 -> 9517, 14838 -> 10238 and 22669 -> 15641 still fit nothing.

Result: about 2 of 16 cells pass at 6000 MiB and 8 at 8192.

The biggest single lever is the linked-chain change for turn/river cells (9 of 16), then river-sum elimination. For the 7 flop cells, narrower menus at 100 bb (maxBets or recorded sizes) or range pruning of near-zero weights is needed [H].

## 3. Build system [V]
- **Build id:** `source/tools/fingerprint.js`.
  - It takes the SHA-256 over `VERSION` plus every source-like file (js/c/cpp/h/hpp/cu/cl/py/sh/ps1/css/html/json/yml/CMakeLists/Makefile) under `native`, `web`, `wasm`, `tools`, `tests`, `../.github/workflows` and `studies`.
  - Files are sorted; each is hashed as `name\0len\0bytes` with CRLF converted to LF. The id is the first 16 hex characters.
  - It also checks that `score_ptx.hpp` starts with the SHA-256 of `score.cu`.
  - Recomputed here: **7f8469d8a33cab7f, 1270 files** [M].
  - Root `*.md`, `validation/` and the root programs are outside the fingerprint.
- **Build:**
  - Order: `node source/tools/build.js build`, then `sh source/native/build.sh linux|windows <native.html> <outdir>` (BUILD-5.36.md:10-14).
  - `build.sh` refuses when the fingerprint is not the `build-info.json` build, or when the HTML disagrees (`build.sh:15-18`). It writes `EM_VERSION` and `EM_BUILD_ID` into `build_info.h`.
  - Linux: `solver.c` compiled 3 times, `-DSFX=gen|sse|avx2` (`-mavx2 -mfma` for avx2). `mwcli` is linked with `-DEM_HU536` and `-lz` (`build.sh:36-53`).
  - Windows: `CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix`, `-DEM_DUAL` (avx2 and sse cores), `-static -lz -lbcrypt -Wl,--no-insert-timestamp -s` (`build.sh:56-73`).
  - Toolchain: gcc 13.3.0, mingw 13-posix, Node v22.23.5. Reproducible byte for byte in 3 builds: 107 s Linux, 110-112 s Windows (BUILD-5.36.md:16-30).
- **SHA256SUMS.txt:** the S4 rule (`validation/5.36/S4/sums.sh`) lists every tracked file except itself, sorted with `LC_ALL=C`, in sha256sum format. `release536.py` rewrote it as "every member of the release archive except itself", and the beside files are listed in `SHA256SUMS-beside.txt` (BUILD-5.36.md:66-75).
- **Release script:** `validation/5.36/release536.py` (135 KB). It writes one canonical ZIP (deflate 9, top folder `EightMax/`, entry paths <= 120 characters, every file < 100 MiB) and moves the files in `beside-the-archive.txt` to `EightMax-5.36-evidence-beside.zip`. It checks:
  - the build id, recomputed on the extracted source;
  - the root program hashes;
  - the Linux mwcli `66869303...` (runs --build-id, --capabilities, a study and --selftest49);
  - the regression record (1033 top-level tests, 995 PASS, 38 SKIPPED).

  The Windows chain runs only on Windows or with `--wine`, otherwise it is NOT RUN. Usage: `python3 -I validation/5.36/release536.py <root> <out> [--wine]`.
- **Manifest/trust (Workbench):**
  - `tools/engine-manifest-0370m65.cjs` writes `solvers/<id>/ENGINE-MANIFEST.json` (files with sha256 and bytes, build, apiVersion, resultCompatibleWith).
  - `tools/trusted-engines-0370m65.cjs --out solvers/TRUSTED-ENGINES.json --manifest M --status supported|rollback|legacy [--merge]` re-hashes every listed file and records the manifest SHA-256.
  - The release install uses `engine-install/eightmax-5.36-release/ENGINE-MANIFEST.json` plus `TRUSTED-ENGINES-ADDITION-eightmax-5.36-release.json` (mwcli.exe `3f50fa09...`, manifest `1a58ef74...`).
  - Any new mwcli build means regenerating the manifest, then the trust entry, then the Workbench `SHA256SUMS.txt`.
- **Self-tests:** `--selftest47/48/49/57/571/58/59/510..518/520` (`mwcli.cpp`).
  - The 8 suites of the S4 verification took **about 315 s** in total [R `validation/5.36/S4/verify/selftests/summary.txt`]: 57 14.0 s, 518 57.7 s, 520 0.6 s, 511 17.3 s, 517cpu 44.9 s, 58 59.5 s, 59 64.4 s, 512 57.2 s. Result: 247 passed, 0 failed.
  - Full regression with host tests: **4711 s** (1033 tests, 995 PASS, 38 SKIPPED).
  - Windows CI round 5: 18 failures, all classified as test portability or test assumptions (`WINDOWS-CI-REGRESSION-5.36.md`).
  - `tests/v536_hu.test.js` has 6 tests. `tools/hu_host_check536.sh` compares mwcli with the host on 9 cases.

## 4. Multiway postflop MCCFR (`mw-mccfr-postflop`)
- **The 6-seat limit is a Workbench constant, not a native limit [V].** It is `MAX_POSTFLOP_SEATS = 6` (`src/solver-translate-536.js:57`, refused at `:290` with `unsupported-players`; design `<work>/m65-design.md:170, 249`).
  - Native accepts 2..8 seats (`mw.cpp:655`), with folded wagers plus live seats <= 8 (`mw.cpp:529`). Capabilities print `maxSeats:8`.
  - No document gives a reason for 6 [V: searched design and reports].
  - **[H]** Likely reasons for 7-8 live seats: rejection-sampled compatible deals and `--ev` exact enumeration blow up (`mw.cpp` "Compatible hands are too rare to sample reliably"), training is too short at 200k deals per stage for 7-8 seats, and the 2^24-row table cap at 2048 MiB.
  - 36 cells are refused for this reason (Coverage 3.4).
- Other refusals of the route (`solver-translate-536.js`):
  - payoff must be chip EV, so **no ICM postflop** (`:302-304`);
  - rake outside 0..25 % or a cap that is not whole chips: `unsupported-cash-feature` (`:309-311`);
  - straddles other than 2 bb, and rake without no-flop-no-drop (Coverage 3.4: 28 cells);
  - short individual antes: `unsupported-ante-side-pot` (`:318`);
  - folded + live > 8: `unsupported-dead-money`;
  - more than 5 sizes per menu or more than 8 raises: `unsupported-size` (`:423, :464`);
  - engine-rules mismatches (`:407-443`).
- Heads-up cells the MCCFR fallback cannot answer are `engine-feature-missing` (26 cells: ICM postflop, 3/5/10 bb straddle, flop-drop rake).
- 6.5 result: 13 cells on this route, 13 usable by the T rule, 6 with quality [R Coverage 2.1].
- Quality limits [R]:
  - the design addendum measured a compact-abstraction plateau of about 15 % of the pot (`m65-design.md:224-228`, HU spot);
  - range fallback above 0.25 gives 'insufficiently-trained' (`linked-analyzer.cjs:54`).

## Files written
- This report: `<scratch>/m66recon/solver.md`
- `--hu-estimate` input cfgs used in 2.4: `<scratch>/m66recon/cfg/*.json` (derived from `validation/5.36/S2/measure/flop-uniform.cfg.json`)
