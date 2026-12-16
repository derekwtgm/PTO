EightMax 5.37, package R-S fix pass (adversarial review of dc01222)

Tree: commit 06e300b of branch dev-5.37 (parents a2fa36e, dc01222; build 7f6da16c6019e6a4, fingerprint checked before
each commit). The trials below were made from 06e300b, BEFORE this folder was added, so the archive of a later commit
differs in bytes (expected; the claim is "same inputs, same bytes").

Findings and what was done:
1. MAJOR, local paths: 82 files of validation/5.37/S1 and S2 showed local paths; sanitized (a2fa36e). release537.py now
   refuses, in every mode, any member of either archive that is not byte-identical to the same member of the 5.36
   archive (its manifest is the tracked SHA256SUMS.txt of the tree root, pinned by SHA-256 6e25e55f...bb47) and names a
   local folder. refusal-local-path.txt: a probe file with a home path planted in validation/5.37 -> exit 1 "REFUSED"
   (the probe was removed). In the trial archive: 0 new or changed members with a local path; 426 members that are
   byte-identical to the 5.36 archive still show local paths (pre-existing, shipped in 5.36; not changed here).
2. MINOR: the Windows 70/70 and threads/checkpoints PASS of T round 2 are now labelled "the MSYS2 runner build, not the
   shipped mwcli.exe"; the shipped mwcli.exe evidence is Windows CI round 4 compat exit 0 (no count recorded) and 70/70
   under Wine (functional only).
3. MINOR: "a request 5.36 completes gives the same bytes" narrowed to the tested requests (70 compatibility checks, 15
   --ev requests, 40 heads-up cases on Linux); Windows heads-up identity with 5.36: NOT RUN.
4. MINOR: the staging and check folders go under --work-dir (default TMPDIR, else the out dir) and are removed on every
   exit (atexit), a failed check included: after the refusal probe the work folder was empty.
5. NIT: RELEASE-5.37.md states GPU BLOCKED in T round 2 and opencl-brhu FAIL (a job defect) in round 1.
6. NIT: the tree-root programs are described as the 5.36 programs (no "older mwcli.exe").
7. NIT: the member date is now 2026-12-16 (5.36 used 2026-11-25); R-S/self-check.txt refreshed; RELEASE-5.37.md says
   the development copy of the T workflow is not in the archive.

Trials (python3 -I validation/5.37/release537.py . <scratch>/runN --draft --work-dir <scratch>/work), two runs into
two new scratch folders (NOT the final location):
- run 1: exit 0, 35.7 s (trial-run1.log); run 2: exit 0, 35.7 s (trial-run2.log).
- EightMax-Windows-5.37-DRAFT.zip: 103,380,902 bytes (limit 104,857,600; margin 1,476,698), 11,107 entries, longest
  98 characters (limit 120), largest member 11,087,823 bytes, one date 2026-12-16.
  SHA-256 run 1 = run 2 = aeb872033aacce92cd1e5cac6adb85350a68250f3d73e3ae47dde74146a24e91 (cmp: identical).
- EightMax-5.37-evidence-beside-DRAFT.zip: 12,502,707 bytes, 11 entries, longest 57 characters.
  SHA-256 run 1 = run 2 = 35e326268d42b36d88c42242a6e242d482768b5f2067ac64ab484f9ea51cbd5b (cmp: identical).
- identity records and .sha256 identical across the runs (cmp). One NOT CHECKED item (draft): the regression record
  (release-inputs-537.json "regression" is null). The Windows programs were NOT RUN (no --wine).
- trial-run1-listing.txt.gz: size and path of every entry of run 1.
Tests: doc-tests.tap (node --test, pattern "capabilities|version is 5.36|launchers" over v537_ev, v536, v537_hu, v571):
5 tests, 5 pass, 0 fail, 0 skipped. --help: exit 0 (../help.txt). --self-check: exit 3, tool checks PASS, NOT READY
(the regression record) (../self-check.txt).
