# Milestone 6.2 development round 7 (adopted into release candidate 2)

The files under `EightMax-Test-Workbench/` are copied over the release candidate ZIP
(`EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip`, SHA-256 `8f22dd42...af59`) by the development workflow
(`windows-0370-m62-dev.yml`, tree `rc1r7`). They change how the gameplay harness keeps its whole-run stores, nothing else:

- `src/action-timeline.js`: the action-timeline store keeps one row of numbers per action (summary unchanged);
- `tools/lifecycle-acceptance-0362m2.cjs`: the harness's host request log keeps one row of numbers per request (every check reads the
  same entries);
- `tools/resource-sampler-040.cjs`: raw resource samples are written to the run's work folder as they are taken and read back at the
  end (raw output unchanged); V8's committed size per space is recorded in the harness's own samples (diagnostic);
- `tools/gameplay-acceptance-0362m3.cjs`: uses the above;
- `tests/memory-compaction-0370m62.test.cjs`: compares each compact store with the object store it replaces;
- `SHA256SUMS.txt`: the manifest of the patched tree.

The memory judgement, its limits and the raw samples are unchanged.

Result (run 47796892409): validation report, section 4.5. These files, with development round 8 (the table log and the
per-action submit wrapper, section 4.7), are part of release candidate 2 (`m370m62-overlay/`); this folder is kept as the record of the
round as it ran.
