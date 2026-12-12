EightMax Test Workbench 0.37.0 Milestone 6.4 - solver performance (OFFLINE replay analysis)

performance-summary.json  A short summary of reports/0.37.0-m64/performance.json, written by
                          tools/solver-perf-0370m64.cjs perf: the machine it was measured on, the
                          solver identity (program SHA-256, build id), the training runs of the
                          first-integration spot (deals, threads requested and used, mwcli wall
                          time, peak RSS, state SHA-256), the stability verdict of the repeated
                          calculation, and the analysis service's peak RSS and memory slopes.

These numbers belong to the machine named in the file (a shared Linux development container for
Milestone 6.4), not to the user's PC. The solver's own earlier PC records are quoted in
reports/0.37.0-m64/performance.md, labelled as such; they were not measured in Milestone 6.4.

Regenerate (needs the EightMax 5.35 program; threads <= 2, memory 2048 MiB on this machine):
  node tools/solver-perf-0370m64.cjs perf --report-dir reports/0.37.0-m64 --examples-dir examples/solver-analysis/performance
Fault matrix (analyzer and service):
  node tools/solver-perf-0370m64.cjs faults --report-dir reports/0.37.0-m64

No percentage of GTO is stated. gtoClaim false, accuracyVerified false.
