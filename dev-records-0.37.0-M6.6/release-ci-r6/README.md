# Milestone 6.6 release CI, round r6 (run 49953024645): PASS (PASS 8)

Overlay head 5037b5d. Verdict `verdict.md`: overall PASS, every one of the 8 items PASS.

- package: ZIP `7651a71deb3db1c783a99ef0cd42cb7891c75fdeab91109a26d5a60826e8d40f` (95,653,371 bytes) and combined package
  `b2844aba110f7e7be50e6a9282c73feab2629dddd3c9303b233335026b3f3ca2` (95,722,739 bytes), each built twice byte-identical
  and verified; both equal to the local build of the same tree (package, combined, verify, verify-beside, combined verify: exit 0).
- clean folder (Windows, bundled runtime only): 2132 tests, 1947 pass, 0 fail, 185 skipped (`clean-suite-result.json`).
  The 185 skipped tests are not passes (Linux-only checks, checks needing Python or the real Linux engines, hardware checks).
- matrix: WB6.5+5.36, WB6.6+5.36, WB6.6+5.37, WB6.6+5.35 legacy, WB6.6+5.1 rollback: all PASS.

**Not the release tree.** Windows endurance round e4 (run 49940381417, same Workbench code except the r4-r6 fixes) found a
product defect in `analysis/strategy-store.cjs` (an entry folder left unindexed when Windows refused its removal for a moment;
see `../endurance-e4/`). The fix changes the Workbench tree, so the release is built and checked again in round r7.
The local full suite of 5037b5d was stopped part-way (the store fix was being made in the same working tree) and is NOT RUN
for this commit; the full suite runs on the r7 commit.
