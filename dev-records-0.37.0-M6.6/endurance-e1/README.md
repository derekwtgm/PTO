# M6.6 endurance, round e1 (run 49815970913, Workbench tree 2972d2a, Linux engine 5.37 build 7f6da16c6019e6a4 + 5.36 as engine B)

| item | class | detail |
|---|---|---|
| linux 1h | PASS | every rule judged and passed: 1397 jobs, 0 unexpected, 0 skipped; service RSS growth 52.7 MB (allowed 104.6), slope 1.275 MB/min: within the rule but about half the allowance; the separate 4 h run (below) grew far less (12.4 MB over 240 min, slope 0.005 MB/min), which is consistent with warm-up but does not prove it (linux-1h-summary.md) |
| linux 4h | PASS | 240 min of samples, 7269 jobs of 20 kinds, 0 unexpected, 0 skipped; service RSS growth 12.4 MB (allowed 123.5), slope 0.005 MB/min; fds and threads bounded; no orphan process, no temp file left; per-job time drift none (calc-ref 1419.6 -> 1418.3 ms) (linux-4h-summary.md) |
| windows 1h | NOT RUN | workflow defect: the job stopped at the archive extraction (Git Bash tar read the runner's D:\ temp path as a remote host); the tool never started |
| windows 4h | NOT RUN | same defect |
| windows 8h | BLOCKED | hosted jobs stop at 6 h; 8 h is the PC test (RUN-ENDURANCE-0370M66.cmd) |

Also fixed: the cleanup step ran PowerShell inside bash double quotes, so bash expanded `$_` (errors, no effect on results).
Round e2 repeats Windows 1h and 4h with the fixes (tree 075a79a). VERDICT.md / VERDICT.json are the job's own verdict.
"insufficiently-trained" outcomes in the job kinds are the EXPECTED outcomes of the short endurance budgets (a soak test of the
service, not a strategy-quality test); each kind's expected outcome is defined in tools/endurance-0370m65.cjs.
