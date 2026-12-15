# First integration test - EightMax 5.35 (Workbench 0.37.0 Milestone 6.4)

Result: **PASS** - identical: 19/19 facts, 23/23 Workbench-vs-standalone comparisons, precomputed 12/12, committed expectations reproduced (66.1 s)

Decision: examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl, hand 1, action 7 (8-max tournament, 25 bb, BB 5d5h facing a CO open to 2.5 bb). Offline replay analysis; no GTO claim, accuracy not verified.

Settings: `{"deals":500000,"threads":2,"memMiB":2048,"evSamples":20000,"evSeed":7,"evMethod":"auto","seed":1899539349,"menus":"default","payoff":"chip"}`

Solver: EightMax 5.35 build 2e68f567199245a4, program SHA-256 621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841 (windows-5.35), identity verified: true

## Reconstructed facts (written down by hand vs Workbench replay / engine)

| fact | expected | reconstructed | |
|---|---|---|---|
| hero seat and position | `[2,"BB"]` | `[2,"BB"]` | ok |
| hero hole cards | `["5d","5h"]` | `["5d","5h"]` | ok |
| button, small blind, big blind seats | `[0,1,2]` | `[0,1,2]` | ok |
| positions by seat | `{"0":"BTN","1":"SB","2":"BB","3":"UTG","4":"UTG+1","5":"MP","6":"HJ","7":"CO"}` | `{"0":"BTN","1":"SB","2":"BB","3":"UTG","4":"UTG+1","5":"MP","6":"HJ","7":"CO"}` | ok |
| starting stacks (seats 0..7) | `[2500,2500,2500,2500,2500,2500,2500,2500]` | `[2500,2500,2500,2500,2500,2500,2500,2500]` | ok |
| blinds and antes | `{"sb":50,"bb":100,"ante":10,"anteType":"individual"}` | `{"sb":50,"bb":100,"ante":10,"anteType":"individual"}` | ok |
| opening pot (antes + blinds) | `230` | `230` | ok |
| betting history before the decision | `[["UTG","fold",null],["UTG+1","fold",null],["MP","fold",null],["HJ","fold",null],["CO","raise",250],["BTN","fold",null],["SB","fold",null]]` | `[["UTG","fold",null],["UTG+1","fold",null],["MP","fold",null],["HJ","fold",null],["CO","raise",250],["BTN","fold",null],["SB","fold",null]]` | ok |
| pot / current bet / to call | `[480,250,150]` | `[480,250,150]` | ok |
| hero stack and street bet | `[2390,100]` | `[2390,100]` | ok |
| effective stack (chips, street bets included) | `2490` | `2490` | ok |
| legal action kinds | `["fold","call","raise","all-in"]` | `["fold","call","raise","all-in"]` | ok |
| raise range (to) | `[400,2490]` | `[400,2490]` | ok |
| recorded hero action | `{"type":"call","to":250}` | `{"type":"call","to":250}` | ok |
| engine study: actor, pot, price (Python reference) | `[3,4.8,2.5]` | `[3,4.8,2.5]` | ok |
| engine study: chips behind and committed (Python reference) | `[[22.4,24.9,24.4,23.9],[2.5,0,0.5,1]]` | `[[22.4,24.9,24.4,23.9],[2.5,0,0.5,1]]` | ok |
| engine study: chips behind and committed (standalone node) | `[[22.4,24.9,24.4,23.9],[2.5,0,0.5,1]]` | `[[22.4,24.9,24.4,23.9],[2.5,0,0.5,1]]` | ok |
| engine history (standalone node) | `[[0,"Raise to",2.5],[1,"Fold",0],[2,"Fold",0.5]]` | `[[0,"Raise to",2.5],[1,"Fold",0],[2,"Fold",0.5]]` | ok |
| engine hero hand (standalone node, card numbers decoded here) | `["5d","5h"]` | `["5d","5h"]` | ok |

## Workbench vs standalone

| compared | Workbench | standalone | |
|---|---|---|---|
| engine actor / pot / price (Workbench node vs standalone node) | `[3,4.8,2.5]` | `[3,4.8,2.5]` | identical |
| engine effective stack (Workbench node vs standalone node) | `22.4` | `22.4` | identical |
| canonical spec SHA-256 (Workbench translation vs Python reference) | `"5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a"` | `"5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a"` | identical |
| canonical spec SHA-256 (Python spec bytes re-canonicalised) | `"5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a"` | `"5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a"` | identical |
| node request SHA-256 | `"f0a687c3086079b55f2206e1262587f9dda461690e5887517e96daa16cf9f182"` | `"f0a687c3086079b55f2206e1262587f9dda461690e5887517e96daa16cf9f182"` | identical |
| node request | `{"path":[2,0,0],"board":[],"rangeSeat":3,"offset":585,"limit":1}` | `{"path":[2,0,0],"board":[],"rangeSeat":3,"offset":585,"limit":1}` | identical |
| trained state SHA-256 | `"f69a794bab5473694ba3b92028ed1435d271b2623f96464e1bc7673ebd68aa98"` | `"f69a794bab5473694ba3b92028ed1435d271b2623f96464e1bc7673ebd68aa98"` | identical |
| trained state bytes | `437177588` | `437177588` | identical |
| node output SHA-256 (raw mwcli stdout) | `"b32c6963c711fe87cc5af49864ab6b1f4bde60062305501ebef8cfbb63683952"` | `"b32c6963c711fe87cc5af49864ab6b1f4bde60062305501ebef8cfbb63683952"` | identical |
| node stateId / path | `[10,[2,0,0]]` | `[10,[2,0,0]]` | identical |
| node history (seat, slot, action, to) | `[[0,2,"Raise to",2.5],[1,0,"Fold",0],[2,0,"Fold",0.5]]` | `[[0,2,"Raise to",2.5],[1,0,"Fold",0],[2,0,"Fold",0.5]]` | identical |
| node actions (slot, engine name, to) | `[[0,"Fold",1],[1,"Call",2.5],[2,"Raise to",7.5],[3,"All-in",24.9]]` | `[[0,"Fold",1],[1,"Call",2.5],[2,"Raise to",7.5],[3,"All-in",24.9]]` | identical |
| bet sizes (raise / all-in, bb) | `[7.5,24.9]` | `[7.5,24.9]` | identical |
| hero row and key | `[true,true,585]` | `[true,true,585]` | identical |
| hero frequencies (IEEE-754 bits) | `["3f6db0a36dd83370","3fa5aa9059ed8044","3fe33dc0b7c4f9e8","3fd693cb3e5cabc1"]` | `["3f6db0a36dd83370","3fa5aa9059ed8044","3fe33dc0b7c4f9e8","3fd693cb3e5cabc1"]` | identical |
| EV request SHA-256 | `"42982eff2a41416f092b3cf6191db593ebf77233fc1039850662018b6ccd70c3"` | `"42982eff2a41416f092b3cf6191db593ebf77233fc1039850662018b6ccd70c3"` | identical |
| EV request | `{"path":[2,0,0],"board":[],"hands":[585],"policy":"average","method":"auto","samples":20000,"seed":7,"timeLimitMs":600000,"threads":2}` | `{"path":[2,0,0],"board":[],"hands":[585],"policy":"average","method":"auto","samples":20000,"seed":7,"timeLimitMs":600000,"threads":2}` | identical |
| EV status / method | `["completed","sampled"]` | `["completed","sampled"]` | identical |
| EV bits | `["bff1999999999992","3fe253bce0a8112b","3fe1436dc72d0738","3fd561b559befae9"]` | `["bff1999999999992","3fe253bce0a8112b","3fe1436dc72d0738","3fd561b559befae9"]` | identical |
| EV values (bits of evBB) | `["bff1999999999992","3fe253bce0a8112b","3fe1436dc72d0738","3fd561b559befae9"]` | `["bff1999999999992","3fe253bce0a8112b","3fe1436dc72d0738","3fd561b559befae9"]` | identical |
| EV standard errors (bits) | `["3df156f1f1ee3362","3fb59d2102415ad2","3fc317b088e43ec8","3fc3b159b96423bb"]` | `["3df156f1f1ee3362","3fb59d2102415ad2","3fc317b088e43ec8","3fc3b159b96423bb"]` | identical |
| EV fallback shares and influence | `[["0000000000000000","3fddcedce72fecc6","3fb7206548026d0b","3f0a36e2eb1c432d"],"substantial"]` | `[["0000000000000000","3fddcedce72fecc6","3fb7206548026d0b","3f0a36e2eb1c432d"],"substantial"]` | identical |
| training: deals, rows, states | `[500000,7447111,132248]` | `[500000,7447111,132248]` | identical |

## Hero decision (native calculation, 500,000 deals)

| action | engine | frequency | EV (bb) | std err | fallback share | EV bits |
|---|---|---|---|---|---|---|
| Fold | Fold 1 | 0.36 % | -1.1000 | 0.0000 | 0.0 % | bff1999999999992 |
| Call 2.5 | Call 2.5 | 4.23 % | 0.5727 | 0.0844 | 46.6 % | 3fe253bce0a8112b |
| Raise to 7.5 | Raise to 7.5 | 60.13 % | 0.5395 | 0.1492 | 9.0 % | 3fe1436dc72d0738 |
| All-in 24.9 | All-in 24.9 | 35.28 % | 0.3341 | 0.1538 | 0.0 % | 3fd561b559befae9 |

Quality: `{"visited":true,"rowFound":true,"keyFound":true,"evStatus":"completed","evMethod":"sampled","influence":"substantial","maxFallbackShare":0.46575090958476684,"sampleFallbackShare":0.99995,"warnings":["model-assumption","model-assumption","model-assumption","model-assumption","model-assumption","model-assumption","threads-not-used","influence-substantial","fallback-share-high","not-in-tree"]}`

This is a budget-dependent sample of the engine's own model (500,000 deals, not converged), not a recommendation: the most frequent action is Raise to 7.5 (60.13 %), the action with the best EV is Call 2.5 (0.5727 +- 0.0844 bb, fallback share 46.6 %); their EV difference 0.0332 bb is within the combined standard error 0.1714 bb. Fallback influence: substantial. Other budgets give other samples; no claim of game-theory-optimal play.

## Hashes

- specSha256Workbench: `"07aa001bd9171ef384e74ca2a14c5ad8565d5272617f57a4c274a497cae2f7f6"`
- specSha256Python: `"d6c40c61ccf374c0f098b1bf529ea238a2ff542ec562a16ef844781e23909988"`
- specCanonicalSha256: `"5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a"`
- nodeRequestSha256: `"f0a687c3086079b55f2206e1262587f9dda461690e5887517e96daa16cf9f182"`
- stateSha256: `"f69a794bab5473694ba3b92028ed1435d271b2623f96464e1bc7673ebd68aa98"`
- stateBytes: `437177588`
- nodeOutputSha256: `"b32c6963c711fe87cc5af49864ab6b1f4bde60062305501ebef8cfbb63683952"`
- evRequestSha256: `"42982eff2a41416f092b3cf6191db593ebf77233fc1039850662018b6ccd70c3"`
- evBits: `["bff1999999999992","3fe253bce0a8112b","3fe1436dc72d0738","3fd561b559befae9"]`
- programSha256: `"621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841"`
- build: `"2e68f567199245a4"`

## Timings and resources

- Workbench: `{"identityMs":0.13,"trainMs":22915.83,"nodeMs":4135.19,"evMs":6050.53,"lookupMs":null,"replayMs":9.35,"cacheVerifyMs":null,"totalMs":33148.1}`
- standalone: `{"buildIdMs":15.27,"trainMs":21960.19,"stateShaMs":295.96,"nodeMs":4012.42,"evMs":5927.1,"totalMs":32250.03}`
- Workbench resources: `{"peakRssMiB":838.6,"stateBytes":437177588,"threadsRequested":2,"threadsUsed":1,"streams":"shared","batchDeals":1,"trainingDeals":500000,"tableMiB":740.108,"rows":7447111,"states":132248,"wallSeconds":18.532955}`
- standalone training: `{"iterations":500000,"threadsUsed":1,"rows":7447111,"states":132248,"tableMiB":740.108,"wallSeconds":18.301276,"processPeakRssMiB":838.7}`
- identity check: 30.13 ms; whole test: 66084.01 ms

## Precomputed path (2.0 bb open) and chart refusal (2.5 bb open)

Independent lookup: `{"kind":"stored output of the scratch script (tests/fixtures/m64/charts/scratch-bb-vs-open-8max-25bb-518.json)","outputSha256":"ca3d45c20e73d33cdd0089f65faa563b36d0b976638751a031a318455c560dfd","outputEqualsStoredFixture":true}`

- ok - 2.0 bb open: Workbench result is an exact precomputed strategy: EightMax 5.35 / chart 5.18 / 8-max classic ante 0.1 BB per dealt seat / 25 BB / chip EV / exploitability 0.00132 bb/hand of the model
- ok - 2.0 bb open: chart lookup with range
- ok - stored scratch output has its pinned SHA-256: ca3d45c20e73d33cdd0089f65faa563b36d0b976638751a031a318455c560dfd
- ok - scratch lookup has BB vs CO
- ok - action labels: ["Fold","Call 1","3-bet 7","All-in 24.9"] vs ["Fold","Call 1","3-bet 7","All-in 24.9"]
- ok - bet sizes (to, bb): [1,2,7,24.9]
- ok - range totals (|difference| < 1e-6 percentage points): max 4.7245485745861515e-8
- ok - all 169 classes: frequencies and EVs equal (the scratch output is rounded to 6 decimals): classes 169, max |freq diff| 4.7619047616187515e-7, max |EV diff| 5.000000000143778e-7
- ok - hero class 55 (Workbench result vs scratch): [[0,0],[1,1.703997459],[0,0.94839549],[0,1.459614658]] vs [[0,1,0,0],[0,1.703997,0.948395,1.459615]]
- ok - 2.5 bb open: refused by the charts (unsupported, no actions): unsupported
- ok - 2.5 bb open: the reason names the open size: No exact precomputed strategy for this decision: [8max-518] CO open size 2.5 BB not in chart (chart opens 2.0 BB); [8max-pushfold] CO raise to 2.5 BB is not all-in (push/fold model: first in is all-in 24.9 BB or fold)
- ok - 2.5 bb open with allowApproximation: labelled approximation, every action legal: approximate APPROXIMATION - EightMax 5.35 / chart 5.18 / 8-max classic ante 0.1 BB per dealt seat / 25 BB / chip EV / exploitability 0.00132 bb/hand of the model

## Committed expectations (examples/solver-analysis/first-integration)

same settings: true, same program: false

- ok - standalone spec bytes (Python reference, same record)
- ok - canonical spec SHA-256
- ok - node request SHA-256
- ok - EV request SHA-256
- ok - trained state SHA-256
- ok - node output SHA-256 (identical apart from the line ending (CRLF))
- ok - EV bits
- ok - EV output without elapsedMs, deadline, execution, work (identical)

## Differences

None.

## Explained (expected) differences

- standalone spec: Python not installed (py -3: not found; python: not found; python3: not found): the standalone run used the committed output of tools/standalone-spec-0370m64.py for this decision (bundled), compared below with the Workbench JavaScript translation (Workbench `"Workbench translation"`, standalone `"committed Python reference output"`)
- effective stack: two definitions: the Workbench counts the chips already bet this street (CO 22.4 behind + 2.5 bet = hero 23.9 + 1 = 24.9 bb); the engine node reports the smallest stack still behind among the live players (CO 22.4 bb). Both are shown, neither is altered (Workbench `"24.9 bb (Workbench: smaller of hero and largest live opponent, street bets included)"`, standalone `"22.4 bb (engine node: chips behind)"`)
- spec file bytes: number formatting only (Python writes 1.0 and 0.0 where JavaScript writes 1 and 0); the canonical form above, the trained state and every output are identical (Workbench `"07aa001bd9171ef384e74ca2a14c5ad8565d5272617f57a4c274a497cae2f7f6 (74053 bytes, JavaScript JSON.stringify)"`, standalone `"d6c40c61ccf374c0f098b1bf529ea238a2ff542ec562a16ef844781e23909988 (84667 bytes, Python json.dumps)"`)
- EV output bytes: the --ev output carries run times (elapsedMs, deadline, execution) and work counters (work.treeVisits and the others vary with the thread scheduling); every EV number is compared bit for bit above (Workbench `"3b0eab0bfd1f66c1560cd4406ec13002b4b45b1ba10322edd053d033962db9d8"`, standalone `"66e2974dead23af26f29bf9d80b1e2367c351c20c15f46c689da108036910d1a"`)
- threads used: mwcli reports 1 training thread(s) for this study although 2 were requested (its own choice; same on both paths) (Workbench `1`, standalone `1`)
