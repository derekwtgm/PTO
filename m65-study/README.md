# m65-study: EightMax Test Workbench 0.37.0 Milestone 6.5, package M2 study runs on GitHub Actions

Never part of the Workbench package. Workflow: `.github/workflows/m65-study.yml` (push of `m65-study-request.json` to this branch, or manual dispatch).

- `tree.tar.gz`: `git archive` of the committed M2 Workbench tree (analysis, src, tools, tests/fixtures, examples, engine-profiles, solvers, vendor). The commit is `workbenchCommit` in the request, and the SHA-256 is `tree.sha256` in the request. Every shard checks it before it runs.
- `bin/mwcli`: EightMax 5.36 Linux build `4ad76a7d1c929d0c`. `bin/mwcli535`: the pinned 5.35 Linux build (used by the limit check). The `.sha256` files are checked before anything runs.
- `cfgs/`: the DCFR cfgs for the thread sweep (`--hu-solve` input).
- `ci.cjs`: `plan` (the matrix from the request), `run` (one shard: verify, extract, run the tool, write log and meta), and `merge` (concatenate, dedupe by key, run the report commands, write SUMMARY.json).
- `resume/`: optional earlier JSONL outputs. A set with `resume` copies the file into each shard output first, so entries already done are skipped by their key.

Results are pushed only to a new branch `m65-study-results/<run id>`.
