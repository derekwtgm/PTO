EightMax 5.37, package R-S (solver release preparation; m66-design 8.1)

Tree: commit 4017d8c of branch dev-5.37 (build 7f6da16c6019e6a4; the fingerprint was checked before each commit).
These trial runs were made from that commit, BEFORE this folder was added; the archive of any later commit holds this
folder too, so its bytes and SHA-256 differ from the trial below (expected; the determinism claim is "same inputs,
same bytes").

1. Release script trial (python3 -I validation/5.37/release537.py . <scratch>/runN --draft), two runs into two new
   scratch folders (NOT the final location):
   - --draft because release-inputs-537.json "regression" is null: the Windows CI regression of this build (round 4,
     run 49815438673) has 1 FAIL (c1d520, OPEN) and its TAP file is not in this tree. The ZIP contents do not depend
     on --draft (only the file names carry -DRAFT). The identity record lists the one refusal under notChecked.
   - run 1: exit 0, 32.7 s (trial-run1.log); run 2: exit 0, 32.4 s (trial-run2.log).
   - EightMax-Windows-5.37-DRAFT.zip: 103,285,369 bytes (limit 104,857,600), 11,095 entries (11,094 files +
     SHA256SUMS.txt), longest entry 98 characters (EightMax/validation/5.10/estimator/second-run/total/
     river3-chip-sampled-terminals.independent.json; limit 120), largest member 11,087,823 bytes.
     SHA-256 run 1 = run 2 = 198a1db5b8baa7379332459803892d434cec40bf558b325c3d40dc25ef615deb (cmp: identical).
   - EightMax-5.37-evidence-beside-DRAFT.zip: 12,502,707 bytes, 11 entries (10 files + SHA256SUMS-beside.txt), longest
     57 characters. SHA-256 run 1 = run 2 = 18fa07e727f6e15962cff78510d5a9c80d3005a56d0cc9329760ada06f88e0fc.
   - the identity records and .sha256 files of the two runs are byte-identical (cmp).
   - checks in the record (trial-run1.identity.json): the fingerprint recomputed on the extracted copy
     7f6da16c6019e6a4; the five root programs and the Linux mwcli at the recorded SHA-256 (in the files and in
     SHA256SUMS.txt); verify_build.js on the staging folder and on the extracted copy; the Linux mwcli of the
     extracted copy: --build-id 7f6da16c6019e6a4, --capabilities apiVersion 1.2.0 and resultCompatibleWith
     [7f8469d8a33cab7f, 2e68f567199245a4], the known AKQ game (call frequency 0.5008, EV gap 0.0118 bb),
     --selftest49 15 passed / 0 failed. The Windows programs were NOT RUN (no Windows, no --wine).
   - listings: trial-run1-listing.txt.gz (size and path of every entry), trial-run1-listing-beside.txt.
   - an earlier trial from commit 029d257 (not kept here) showed BUILD-IDENTITY-5.37.json missing from the archive
     (root files are taken by suffix or by name); fixed in 4017d8c. Its two runs were also byte-identical
     (0ebefd44...7669, 103,282,998 bytes).

2. Self-check: python3 -I validation/5.37/release537.py --self-check . -> exit 3 (self-check.txt): tool checks PASS,
   release readiness NOT READY, one refusal: the regression record. --help: exit 0 (help.txt).
   Refusal checks (not kept as files): an eqtime.exe of 5.36 in a copied build folder -> exit 1 "REFUSED: eqtime.exe
   of the build folder is not the recorded program"; one byte appended to the Linux mwcli -> exit 1 "REFUSED:
   build/linux/mwcli is not the recorded program"; no out dir -> usage, exit 2.

3. Solver tests touching the documents and capabilities (doc-tests.tap): node --test with the name pattern
   "capabilities|version is 5.36|launchers" over v537_ev, v536, v537_hu and v571: 5 tests, 5 pass, 0 fail,
   0 skipped (the release tree holds no test of release537.py itself).

Open: the regression record (main thread's decision: c1d520 is an OPEN FAIL); T round 3 PENDING / NOT RUN; the
Windows programs of the archive executed only by CI (not by this script here); GPU BLOCKED; PC tests NOT RUN.
