EightMax Test Workbench 0.37.0 Milestone 6.4 - solver coverage (OFFLINE replay only)

coverage-summary.json  The classification summary of the deterministic coverage matrix of
                       tools/solver-coverage-0370m64.cjs: cell count, the classification
                       fingerprint, the record-key SHA-256, the totals (exact / approximate /
                       unsupported, exact by chart / by native calculation), counts by format and
                       street, the list of cells of the native subset and the totals of the
                       native run (illegal recommendations, decision-validator verdicts).
                       tests/solver-coverage-0370m64.test.cjs recomputes the matrix and must get
                       the same fingerprint, record keys and totals.

The full report (every cell, the grids, the unsupported situations with reasons, the native
results) is reports/0.37.0-m64/coverage.json and coverage.md.

Regenerate (needs the EightMax 5.35 program for --native; threads <= 2, memory <= 2048 MiB here):
  node tools/solver-coverage-0370m64.cjs run --native --report-dir reports/0.37.0-m64 --examples-dir examples/solver-analysis/coverage
Offline classification only:
  node tools/solver-coverage-0370m64.cjs matrix

No percentage of GTO is stated. gtoClaim false, accuracyVerified false.
