# Unseen validation set, B0 (6.5 settings, engine 5.36 build 7f8469d8a33cab7f)

Run 49765498716 (commit f8004bb2), branch m66-0370-results/49765498716-m66-b0-unseen. All 8 shards finished (exit 0, max 755 s).
64 planned decisions, 16 per street, never used in development. Copied here: SUMMARY.json, BENCH-REPORT.md/.json.

| street | produced (exact tree) | quality-approved |
|---|---:|---:|
| preflop | 8 / 16 | 0 / 16 |
| flop | 3 / 16 | 2 / 16 |
| turn | 1 / 16 | 1 / 16 |
| river | 5 / 16 | 3 / 16 |
| total | 17 / 64 (26.6 %) | 6 / 64 (9.4 %) |

Not run: 13 decisions are postflop with 7 or 8 live seats, outside every route by design (unsupported-players); they stay in the denominator.
Median continuation-fallback share 41.7 % over 35 decisions. This is the baseline the B1 (6.6 + 5.37) run of the same set is compared with.
Targets are shown with measured values; a target is not a test.
