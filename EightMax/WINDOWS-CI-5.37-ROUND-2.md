# EightMax 5.37 Windows CI round 2 (run 49735825938)

Development checkpoint 2, commit c8ab22f6. Build id 94e4ca4f56a7eba9 on Linux and Windows (both match the local build).

| job | outcome |
|---|---|
| build-windows | success |
| build-linux | success |
| compat (Windows) | exit 0 |
| regression (Windows) | 926 passed, 1 failed, 112 skipped, 0 timed out |
| publish | the outcome gate failed because regression failed (results pushed to eightmax-537-results/49735825938) |

- New and changed S2 tests on Windows: v537_ev 4/4 pass; v536 11 pass, 1 skipped; v41 13 pass, 2 skipped; v536_hu 6/6 pass.
- The one failure is unchanged from round 1: v520_hu "5.20 HU: tools/c1d520.js ... every check passes" with the automatic AVX2+FMA heads-up core (diagnostic: c1d520.js --presets Ks7d2c exit 1). The bound is unchanged; this remains an open item, not a pass. Wave 3 investigates the cause.
- v52 and v55 diagnostics: exit 0.
