# Milestone 6.2 development round 7 (not part of the release candidate)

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
