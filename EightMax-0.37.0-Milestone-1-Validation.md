# EightMax Test Workbench 0.37.0 Milestone 1 - Validation

This copy ships inside the release ZIP. It records the validation done **before** packaging, on Linux.

A ZIP cannot contain the results of tests that were run on that same ZIP. The Windows results (GitHub Actions on
`windows-latest`) of the packaged ZIP are therefore recorded in the repository copy of this report. That copy is
`EightMax-0.37.0-Milestone-1-Validation.md` at the root of branch `workbench-0370-milestone-1` in
github.com/derekwtgm/PTO, together with the result branches `m1-0370-results/<run id>-*`.

**Where the tests ran**

* Everything below ran on Linux (a cloud container: Node 22, no Windows, no .NET runtime, no display).
* Nothing here ran on Windows.
* Nothing ran on your own computer. The target PC (Windows 11 Home, i7-13700F, 16 GB, RTX 4060 Ti, 3840 x 2160 at
  125 %) has **not** run this release yet.

## 1. Tests executed (Linux, development tree, before packaging)

| Suite | Tests | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Complete Node regression suite, Milestone 4.0 baseline tree (unmodified) | 1,091 | 994 | 0 | 97 |
| Complete Node regression suite, 0.37.0 Milestone 1 tree (first run) | 1,131 | 1,033 | **1** | 97 |
| `tests/release-0370m1.test.cjs` after the fix below | 5 | 5 | 0 | 0 |
| Milestone 1 runner, mode `all` (startup verification) | 6 checks | 6 | 0 | 0 |
| Milestone 1 runner, mode `all` (architecture: 5 suites) | 40 | 40 | 0 | 0 |
| Milestone 1 runner, mode `all` (backward compatibility: 19 Milestone 4.0 suites) | 192 | 191 | 0 | 1 |

### 1.1 The one failure and its fix

The one failure in the first full run was the new test "runner: positions mode writes SUMMARY.txt...".

* **Cause:** the Milestone 1 runner, when itself started from inside `node --test`, passed `NODE_TEST_CONTEXT` to the
  suites it starts. Node then skips their files ("node:test run() is being called recursively"), so every suite
  reported no result.
* **Fix:** the runner now removes `NODE_TEST_CONTEXT` from the environment of the suites it starts.
* **What was not changed:** no test expectation was changed. The test now passes.
* **Effect on the Windows launcher:** none. The launcher never sets this variable, so it was not affected.

### 1.2 Windows CI run 47153209422 (first package) and its fix

On Windows, the same test failed in a different way. `os.tmpdir()` is on drive C: and the extracted application was on
drive D:.

* `path.relative` across drives returns an absolute path, not one starting with `..`. The test's "outside the
  application folder" assertion was therefore false, although the results **were** outside.
* The runner itself already treated a cross-drive path correctly.
* The assertion now also accepts an absolute relative path, which means another drive. Its meaning is unchanged: the
  results must not be inside the application folder.
* The ZIP was rebuilt with this one change and validated again (repository copy of this report).

### 1.3 Skipped tests

The 97 skipped tests are exactly the same tests that are skipped on the Milestone 4.0 baseline on the same machine.
The lists were compared by name and are identical. They need Windows, .NET or Mono, or a display. The one skipped
compatibility test (`solver-tree`) is skipped on the baseline as well.

No test was deleted, converted to skipped, or had its expected result changed. The 40 new tests are additions.

## 2. Baseline comparison

* All 994 tests that pass on the Milestone 4.0 baseline still pass.
* There are 0 new failures. The one first-run failure was in a new test and is fixed (section 1.1).
* All seven executables are byte-identical to Milestone 4.0. `make-release-0370m1.py record` refuses anything else.
* The EightMax 5.1 engine is unchanged.

## 3. What the new tests establish (Linux)

* **Configuration**
  * All four formats validate.
  * Malformed, contradictory and unsupported configurations are refused with specific error codes.
* **Starting pot**
  * The starting pot is computed: eight-max tournament 2.3 BB, six players 2.1 BB.
* **Persistence**
  * Save/load round-trips.
  * Corrupted and wrong-schema files are refused.
  * Legacy settings migrate without modifying the input.
* **Positions**
  * Positions, blinds, button, heads-up and the preflop and postflop orders agree with the independent hand ledger for
    every dealer position at 6-max and 8-max.
  * This holds with empty, eliminated, folded and all-in seats, and over button rotation.
  * The big blind is never omitted.
  * The 5.24 label mapping is explicit for 2 to 8 players and refuses malformed tables.
* **Game state**
  * Random hands in all four formats pass state and transition validation.
  * Serialization is deterministic and round-trips.
  * Invalid and stale states are refused.
* **Engine separation**
  * No process, file or network access in the new modules.
  * They start without EightMax 5.24.
  * No 5.24 file is shipped.
  * Native decision execution is disabled and frozen.
  * Adapters are selected by version and build.
  * Mock adapters work.
  * Solver files are unchanged.
* **Dashboard**
  * Browser check (Chromium, Playwright, Linux): the Game format panel opens, switches format, handles empty seats
    (7 players: 2.2 BB), saves and reloads, with no console error.

## 4. Windows evidence

See the repository copy of this report. The Windows CI workflow `.github/workflows/windows-0370-m1.yml` validates the
exact committed ZIP (SHA-256 checked) with these jobs:

* package verification;
* the Linux suite of 0.37.0 and of Milestone 4.0 on the same machine;
* `RUN-0370-MILESTONE1-TESTS.cmd F` at 100 % and 125 % display scaling, watching for engine processes and for files
  written inside the application folder;
* application startup (`RUN-0362-MILESTONE3.1-TESTS.cmd B`);
* full acceptance of 0.37.0 and of the Milestone 4.0 ZIP (`RUN-0362-MILESTONE3.1-TESTS.cmd C`).

## 5. New regressions

None found on Linux. For Windows, see the repository copy.

## 6. Remaining work

1. Run `RUN-0370-MILESTONE1-TESTS.cmd` (F) on the target PC and send back the diagnostic ZIP.
2. Keep the known Milestone 4.0 defects under observation. They were not reproduced or repaired in this milestone (see
   the development report, section 9).
3. Complete the deferred items in the development report, section 8.
