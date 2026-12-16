# B0 report: inputs and command

Rebuilt in the package B review fix pass (finding B-1) from the COMPLETE B0 results branch
`m65-study-results/49688348770-attempt-2` (GitHub Actions run 49688348770, attempt 2: every shard finished). Attempt 1
(`m65-study-results/49688348770`) misses shard decisions62-13 and is not used.

| input | file on the results branch | lines | SHA-256 |
|---|---|---:|---|
| 134 cells B0 | `cov134-m65/cov134-m65.jsonl` (the same bytes in attempt 1 and attempt 2) | 134 | `011b169a282cd59f1625ac3d3bb84d1341541d108680175fe29856d204b5d68f` |
| 62 decisions B0 | `decisions62/decisions62.jsonl` | 978 | `1fe3fc77015fbbc90d647b3549b3d1fd9462166f171e05322805c949a0845c00` |
| matrix B0 (static) | not a CI file: `node tools/coverage-matrix-0370m65.cjs --capabilities tests/fixtures/m66/bench/capabilities-5.36-7f8469d8a33cab7f.json --json <scratch>/mx-b0.json --quiet` (local, 38 s; the capabilities recorded from the 5.36 Linux release program 7f8469d8a33cab7f with `mwcli --capabilities`) | 2776 cells | `65b1ae3a560fe675685f9ade2dcb4ab3da450b96262502b21d64244981c8c22b` |
| planned decisions | `node tools/bench-ci-0370m66.cjs expected --request ci-drafts/m66-bench-request.json --out <scratch>/exp-b1.json`, reduced to the B0 inputs (cov134-b0, d62-b0) | | `4ffb6701b733162bd7e77decfa2684fddbcf85c9e7d05dcfdec8351dc8aba070` |

    node tools/bench-report-0370m66.cjs --cov134-b0 <scratch>/a2/cov134-m65.jsonl --d62-b0 <scratch>/a2/decisions62.jsonl \
         --matrix-b0 <scratch>/mx-b0.json --expected <scratch>/exp-b0.json --engine-b0 5.36:7f8469d8a33cab7f \
         --title "B0 (6.5 settings, EightMax 5.36 Linux, GitHub Actions run 49688348770 attempt 2) rebuilt by the 6.6 report" \
         --out <scratch>/b0-report.json --md b0-report.md
