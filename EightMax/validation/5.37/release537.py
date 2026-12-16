"""EightMax 5.37: one canonical release ZIP and the record that ties the shipped download to the tested artifact.

  python3 -I validation/5.37/release537.py <release root> <out dir> [--build-dir DIR] [--wine] [--evidence <the 5.12 evidence archive>] [--draft] [--work-dir DIR]
  python3 -I validation/5.37/release537.py --self-check <release root> [--build-dir DIR] [--work-dir DIR]
  python3 -I validation/5.37/release537.py --help

Release preparation (package R-S, m66-design 8.1; supersedes the root placement of package T):
  * the programs are taken from the BUILD folder (<release root>/build, or --build-dir), never from the tree root (the
    tree root still holds the 5.36 programs, an earlier build): build/windows/{EightMax,mwcli,eqtime,gpustress}.exe,
    build/EightMax-Offline.html, build/build-info.json (shipped as BUILD-INFO.json) and build/linux/mwcli (shipped as
    validation/5.37/linux-bin/mwcli). Each is checked against the SHA-256 constants of this script (EXPECTED537,
    which release-inputs-537.json must repeat exactly); any other bytes stop the script in every mode, --draft and
    --self-check included. build-info.json must name the release build, which must equal the fingerprint of
    <release root>/source; source/tools/verify_build.js runs on a staging folder (the tree's source and .github, the
    build's programs, interface and build-info.json), not on the tree root;
  * SHA256SUMS.txt is written to that staging folder: the script writes nothing into the release tree;
  * the identity record (.identity.json) carries "identities": build id, version, apiVersion, resultCompatibleWith,
    the SHA-256 and size of every program, the interface and build-info.json, the toolchain and the CI evidence of
    release-inputs-537.json; BUILD-IDENTITY-5.37.json in the tree must agree with the constants;
  * the archive is deterministic: members in sorted order, one fixed date, fixed modes, deflate level 9; the same
    inputs give the same ZIP bytes (validation/5.37/R-S/ records two runs);
  * published files hide local paths: a member (of either archive) whose bytes differ from the same member of the 5.36
    archive (the tracked SHA256SUMS.txt of the tree root, pinned by its SHA-256) and that names a local folder (a home
    folder, the agent temp folder or the root home; LOCAL_PATH) stops the script in every mode (R-S fix);
  * the staging and check folders go under --work-dir DIR (default $TMPDIR, else the out dir, else the system temp
    folder) and are removed on every exit, a failed check included; the members carry the fixed date 2026-12-16;
  * --self-check runs every check that comes before the archive is written (inputs, programs, fingerprint,
    verify_build, the documents, entry paths at most 120 characters, files below 100 MiB) plus the document checks of
    a release on the tree files, writes nothing, and prints one JSON line: exit 0 = ready for a release, 3 = the tool
    checks pass but a release would refuse (the refusals are listed), any other exit = a check failed.

(release536.py with the 5.37 changes; package T of m66-design 8.1. 5.37 is the solver release of the build named in
validation/5.37/release-inputs-537.json (the main thread records the final build there after the CI; the file names a
provisional build until then). What changes against release536.py:
  * the release build, the root programs (EightMax.exe, mwcli.exe, eqtime.exe, gpustress.exe, EightMax-Offline.html),
    the 5.37 Linux mwcli (validation/5.37/linux-bin/mwcli, a copy of the release build's build/linux/mwcli), the
    documents and the regression record are READ from validation/5.37/release-inputs-537.json instead of being constants
    of the script; every check of them is unchanged in kind (fingerprint recomputed on the extracted source, SHA-256 of
    each root program in the files and in SHA256SUMS.txt, the Linux mwcli run on Linux);
  * the Linux mwcli and the shipped mwcli.exe must report version 5.37, apiVersion 1.2.0 and resultCompatibleWith
    ["7f8469d8a33cab7f", "2e68f567199245a4"] (the 5.36 release build first; proved by the compatibility suite:
    validation/5.37/T/compat-linux-T.json 70 of 70, ev-identity-T.json, hu-identity-T.json);
  * beside the archive (validation/5.37/beside-the-archive.txt): the files 5.36 delivered beside its archive go beside
    again where this tree still holds them (it was made from the development history, not from the 5.36 archive); a
    listed file the tree does not hold is recorded as absent. validation/5.36/linux-bin/mwcli STAYS in the archive: it
    is the 5.36 reference program of source/tests/v537_hu.test.js and of the identity tools of validation/5.37 (S2,
    S3, T); validation/5.35/linux-bin/mwcli stays beside, as in 5.36;
  * --draft: for a trial before the release inputs are final. Checks whose input is not recorded yet (the regression
    record, RELEASE-5.37.md not draft, root programs of the recorded build) are reported as NOT CHECKED instead of
    stopping the script, the archive is named EightMax-Windows-5.37-DRAFT.zip and the record says draft. A draft is
    never a release.
The 5.36 checks are kept otherwise.)
From 5.36:
(release535.py with the 5.36 changes. 5.36 is the solver release of build 7f8469d8a33cab7f (package S4, BUILD-5.36.md):
no page, chart model or chart library changes. The archive and its extracted copy are checked for:
  * the build id 7f8469d8a33cab7f (BUILD-INFO.json, and source/tools/fingerprint.js recomputed on the extracted source);
  * the five root programs (EightMax.exe, mwcli.exe, eqtime.exe, gpustress.exe, EightMax-Offline.html) at the SHA-256
    of the 5.36 tree root (package S4, the SHA256SUMS.txt of commit 19f1ac8), in the files and in SHA256SUMS.txt;
  * the 5.36 Linux mwcli, validation/5.36/linux-bin/mwcli (a copy of the release build's build/linux/mwcli), at its
    SHA-256; where step 3 runs on Linux it is run (--build-id, --capabilities, the known-game study and --selftest49);
  * SOLVER-API-1.0.md and TEST-EXPECTATION-CHANGES-5.36.md present; the package S4 records in validation/5.36/S4 present,
    with the full regression run recorded there (1033 top-level tests, 995 PASS, 0 FAIL, 38 SKIPPED);
  * RELEASE-5.36.md not marked draft; README.txt starting with 5.36;
  * every ZIP entry path, the top folder EightMax/ included, at most 120 characters (both archives; checked before
    writing and again on the written archives), and every file written to <out dir> and every member below 100 MiB.
Beside the archive (validation/5.36/beside-the-archive.txt, EightMax-5.36-evidence-beside.zip): the Linux mwcli of
5.35 (the previous release's, as each release since 5.27 moved its predecessor's), the Linux eightmax and gpustress of
5.8, 5.9 and 5.10 (no test, self-test or 5.36 packaging check reads them; the tests read only the old Linux mwcli;
only the historical Linux fallbacks of release59.py and release510.py and write_reports510.py name them) and the two
flop-solve tarballs of the 5.19 charts (nothing reads them; as 5.26's benchmark tarballs). The files of the earlier lists
(validation/5.35/beside-the-archive.txt, delivered beside the 5.26 to 5.35 archives, and validation/5.35/evidence-moved.txt,
the 5.12 evidence archive) are not in this tree any more (it was made from the 5.35 archive): the script requires that
none of them is in the archive, and rebuilds the 5.12 evidence archive only if its files are present, as before.
SHA256SUMS.txt lists every member of the release archive except itself (the rule of release535.py); the files beside
are listed in SHA256SUMS-beside.txt inside the beside archive.
Step 3 without Windows: the Linux fallback of release535.py ran the whole chain with validation/5.35/linux-bin, which
holds no eightmax, so it could not pass; release536.py runs the chain only natively on Windows or with --wine, and
otherwise runs the Linux mwcli checks above and records the Windows execution as NOT RUN. Without Windows, the
whole step-3 chain of 5.3 to 5.35 is NOT RUN, its static checks included, except the two keep files of 5.34 and 5.35
(validation/5.34/keep-5.33.json, validation/5.35/keep-5.34.json), whose byte checks run everywhere (staticKeepChecks). The 5.35 check of the R2
chart state compares same.json with the SHA-256 of 5.35 (0a99a5f4..., validate_windows535.ps1 and CONVERGENCE-5.35.md)
and with the state at the release root where that state is present (it went beside the 5.35 archive).
The identity record and EightMax-Windows-5.36.sha256 (sha256sum format, both archives) are written beside the archive.
The 5.35 checks are kept.)
From 5.35:
(release534.py with the 5.35 changes: step 3 also checks that the page carries exactly one new chart library,
source/web/lib_deeplib535.js (EM.DEEP_LIB535, the chart model pf-5.31-fs-v1-r2: chart R2 of round 2, six-max 25 bb, 8
pots, shown first exactly as validation/5.35/chart/decision.json says), at the SHA-256 this release measured, with the
three-way chart choice on the page; that every other chart library keeps its bytes (lib_deeplib531.js included); that
the 5.34 chart-check kit, the 5.33 round-2 kit, their launchers and tools keep their bytes (validation/5.35/keep-5.34.json);
that the validation launcher runs the busy check of 5.34; that the plan has no amendment; and that the records of R2 (the
preconditions, the table, the two solves, the rules, the decision, the changes, the browser check) and the reports are in
the folder. The checks of 5.30 and 5.34 that list the chart libraries now allow exactly that library. The Linux mwcli of
5.34 moves beside the archive. The 5.34 checks are kept.)
From 5.34:
(release533.py with the 5.34 changes: step 3 also checks that the page carries no chart library other than those of 5.33
(5.34 builds no chart), that the library of pf-5.31-fs-v1 keeps its bytes, that the chart-check kit (source/tools/kit534c)
matches its manifest, holds the 8 pots (the 7 corrected pots of part 1, then UTG Raise 2, BB Call 1) and refset-5.34-v1
(164 flops, none of the 5.26 reference and none of flopset-5.32-v1), that its launcher runs the busy check of 5.34 and
takes the lock, that the validation launcher runs the busy check of 5.34, that the round-2 kit of 5.33 and the kits of
5.32 keep their bytes (validation/5.34/keep-5.33.json), that the plan has no amendment and that the reports of the three
parts are in the folder. The Linux mwcli of 5.33 moves beside the archive. The 5.33 checks are kept.)
From 5.33:
(release532.py with the 5.33 changes: step 3 also checks that the shipped interface carries the library of the chart model
pf-5.31-fs-v1 (source/web/lib_deeplib531.js, six-max 25 bb, not shown first) at the SHA-256 this release measured and
that the other chart libraries keep their bytes, that the round-2 kit (source/tools/kit533r) matches its manifest, that
its launcher runs the busy check and takes the lock, that the validation launcher runs the busy check, that the Stage A
and three-way kits of 5.32 and their launchers keep their bytes, and that the reports of steps 1 to 6 are in the folder.
The checks of 5.30 to 5.32 that the page carries no chart of 5.31 or 5.32 now allow exactly that library. The Linux
mwcli of 5.32 and the Stage B chart states move beside the archive. The 5.32 checks are kept.)
From 5.32:
(release531.py with the 5.32 changes: step 3 also checks that the shipped interface carries no library, chart model or
value of 5.32 and that the chart libraries keep their bytes, that the flop set source/tools/kit532/flopset.json
(flopset-5.32-v1, texture by high-card group) is two disjoint sets of 64 flops, each stratum at its allocation and its raw
weight, 22,100 in all, none of the 164 reference flops of 5.26, that the Stage A kit and the three-way test kit match
their manifests and that Stage A uses the set decision D532 kept, that both PC launchers take the lock of
tools/pclock532.ps1, that flopset-5.30-v1, flopset-5.31-v1, their tools and the 5.29 three-way kit keep their bytes, and
that the reports of the three parts are in the folder. The Linux mwcli of 5.31 moves beside the archive. The 5.31 checks
are kept.)
From 5.31:
(release530.py with the 5.31 changes: step 3 also checks that the shipped interface carries no library, chart model or
value of 5.31 and that the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes, that the stratified flop set
source/tools/kit531/flopset.json (flopset-5.31-v1) is two disjoint sets of 64 flops, 11 paired, 3 monotone, 30 two-tone
and 20 rainbow, each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops of 5.26, that
flopset-5.30-v1, tools/pf530.js and the 5.29 three-way kit keep their bytes, that the plan has no amendment, and that the
reports of items 1 to 5 are in the folder. The Linux mwcli of 5.30 moves beside the archive. The 5.30 checks are kept.)
From 5.30:

  python3 validation/5.30/release530.py <release root> <out dir> [--wine] [--evidence <the 5.12 evidence archive>]

(release529.py with the 5.30 changes: step 3 also checks that the shipped interface carries no library, chart model or
value of 5.30 and that the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes, that the fixed flop set
source/tools/kit530/flopset.json (flopset-5.30-v1) is two disjoint sets of 64 flops with weights adding up to 22,100 and
none of the 164 reference flops of 5.26, that the 5.29 three-way kit keeps its bytes, that the plan has no amendment, and
that the reports of items 10 and 11 are in the folder. validation/5.29/linux-bin and validation/5.30/item10/equity.bin
move beside the archive. The 5.29 checks are kept.)
From 5.29:

  python3 validation/5.29/release529.py <release root> <out dir> [--wine] [--evidence <the 5.12 evidence archive>]

(release528.py with the 5.29 changes: step 3 also checks that the shipped interface carries the chart model
pf-5.29-3w-v1 and no library 5.29, that the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes, that the
shipped mwcli trains the three-way flop of validation/5.29/windows/three (per-deal action streams of plan amendment 1:
the same state on 1 and on 2 threads) and gives the per-hand values of the first seat to act, that the plan carries
amendment 1, and that the PC kit of items 7 to 9 is complete. validation/5.28/linux-bin moves beside the archive. The
5.28 checks are kept.)
From 5.28:

  python3 validation/5.28/release528.py <release root> <out dir> [--wine] [--evidence <the 5.12 evidence archive>]

(release527.py with the 5.28 changes: step 3 also checks that the shipped interface carries the trainer rule
trainer-rule-5.28-v1, the chart model cash-5.28-pt-v1 and its library EM.DEEP_LIB528 with the library shown first as
recorded, that every chart library keeps its bytes, that the shipped mwcli trains the page-made raked heads-up flop rbes
study of validation/5.28/windows/rf, and that the thread limit files are present. validation/5.27/linux-bin moves beside
the archive. The 5.27 checks are kept.)
From 5.27:

  python3 validation/5.27/release527.py <release root> <out dir> [--wine] [--evidence <the 5.12 evidence archive>]

(release526.py with the 5.27 changes: step 3 also checks that the shipped interface writes potInputs and carries the
measurement model cash-5.27-sl-v1, that the shipped mwcli refuses the item 16 study written without potInputs with its
reason and trains it with them, that the chart libraries keep their bytes, and that the PC kit of items 12 and 14 is
complete. The 5.26 checks are kept.)
From 5.26 (release525.py with the 5.26 changes: step 3 also checks that the shipped interface carries the read-only three-way
estimate estShare3, that the four chart libraries of the extracted copy keep the bytes of 5.25, and that the PC kit of
items 9 and 10 is complete. The 5.25 checks are kept.)
From 5.25 (release524.py with the 5.25 changes: step 3 also checks that the shipped interface shows BB in the First in row as a
disabled seat with the note "BB wins if everyone folds", and that the extracted folder carries WINDOWS-CI-5.24.md and
DEFENDER-REPORT-5.25.md. The 5.24 checks are kept, including allow_defender524.ps1 -CheckOnly where PowerShell is
available.)
From 5.24 (release523.py with the 5.24 changes: step 3 also trains the Automatic study at 2,048 MiB (5.24 chooses rbes for it;
its spec is source/tools/kit523/specs/turn8-all-rbes.json) through the shipped mwcli.exe, 40 updates with 1 and 4 threads,
and requires the state recorded on Linux (validation/5.24/windows/data524.json); the shipped interface carries
EM.RBES_AUTO_MAX_BUDGET_MIB=2048; and, where PowerShell is available, source/tools/allow_defender524.ps1 -CheckOnly
finds the four programs of the extracted copy equal to its SHA256SUMS.txt.
From 5.23 (release522.py with the 5.23 changes: step 3 also runs mwcli --memory523 through the shipped mwcli.exe on the four
studies of measurement B (source/tools/kit523/specs, 48 MiB, one thread) and requires the states recorded on Linux
(validation/5.23/windows/data523.json) and the same state from --monitor (G1).
From 5.22: step 3 also trains the reference study of validation/5.22/windows with rbes and
with the default trainer through the shipped mwcli.exe to the states of the Linux build, checks that a frozen rbes batch writes
one state for 1 and 4 threads, that the shipped mwcli.exe names the six seats of a six-seat preflop study UTG ... BB in its
exported report, that eqtime.exe rbes-long --quick passes its self-check L1, and that the shipped interface carries the
one table of position names and the trainer rule.
From 5.21: step 3 also checks that the shipped interface carries the 5.21 import of the
host state (EM.hostStudyId, exportForHost), the Compact warning and the Fast preset with Detailed. (The new route
/api/check64 of fix 4 is exercised through EightMax.exe by validate_windows521.ps1, section "fixes 5.21".)
From 5.20: step 3 also runs mwcli --selftest520 through the shipped mwcli.exe on
validation/5.20/windows/cash, and checks that the shipped interface file carries the cash chart library of model
cash-5.20-v1 (EM.DEEP_LIB520).
From 5.19: step 3 also checks that the shipped interface file and the interface the
shipped host serves carry the chart library of model pf-5.19-v1.
From 5.18: step 3 also runs mwcli --selftest518 through the shipped mwcli.exe.
From 5.17: step 3 also runs mwcli --selftest517 cpu through the shipped mwcli.exe and asks it
for one exact-hu result with the bits of the Linux build.
From 5.16: step 3 also runs mwcli --selftest516, trains the two reference studies of the
Ranked grouping through the shipped mwcli.exe to the states of the Linux build, and checks that a Ranked state is
refused by the Compact study.
From 5.15: step 3 also runs mwcli --selftest515, prints the bits of the tournament payoff
model tour-5.15-v1 for the recorded requests, trains a bounty study and a future-hands study through the shipped mwcli.exe
to the states of the Linux build, and checks that a state of the model is refused by the plain ICM study.
From 5.14: eqtime.exe is the fourth executable, and step 3 also runs mwcli --selftest514,
trains with both pruning algorithms through the shipped mwcli.exe, and runs the quick trials of eqtime.exe.
From 5.13: (a) the files of validation/5.20/evidence-moved.txt - the list of 5.12 - stay
out of the release ZIP. The second archive is NOT made again: the script rebuilds it in memory order and requires
that its SHA-256 is the one of EightMax-5.12-evidence-2.3-to-5.8.zip as delivered with 5.12 (given with --evidence),
then records that archive in the identity file. (b) step 3 also runs mwcli --selftest513, prints the bits of the
satellite-field payoff model for the three reference requests, trains the two satellite reference states of
validation/5.13/windows/satellite on 1 and 4 threads, checks that a satellite-field state is refused by the ordinary
ICM, and runs a study of the large-field satellite fixture through the shipped mwcli.exe.)

1. Builds the deterministic ZIP from the release root: root *.md, *.bat, README.txt, BUILD-INFO.json, the three
   executables, EightMax-Offline.html and everything under source/, validation/, studies/ and .github/.
   SHA256SUMS.txt lists every member except itself.
2. Computes the SHA-256 of that exact file.
3. Extracts THAT file into a new empty directory and, from the extracted copy only: verifies every manifest entry and
   that nothing unlisted exists, verifies executables / interface / source fingerprint (verify_build.js), hashes the
   executables, and smoke-tests them (natively on Windows, with --wine elsewhere).
4. Writes <out dir>/EightMax-Windows-<version>.identity.json. The record cannot be inside the archive it describes;
   it is delivered next to it.
"""
import hashlib, json, os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request, zipfile
# 5.37 R-S: options with a value are skipped when the two positional arguments are read
OPTS_WITH_VALUE = {'--evidence', '--build-dir', '--work-dir'}
def _positional(argv):
    out, i = [], 1
    while i < len(argv):
        if argv[i] in OPTS_WITH_VALUE: i += 2; continue
        if not argv[i].startswith('--'): out.append(argv[i])
        i += 1
    return out
def _opt(name):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv and sys.argv.index(name) + 1 < len(sys.argv) else None
selfcheck = '--self-check' in sys.argv
POS = _positional(sys.argv)
if '--help' in sys.argv or '-h' in sys.argv or len(POS) < (1 if selfcheck else 2):
    print(__doc__.split('\nFrom 5.36:')[0].rstrip())
    sys.exit(0 if ('--help' in sys.argv or '-h' in sys.argv) else 2)
root = pathlib.Path(POS[0]).resolve(); outdir = pathlib.Path(POS[1]).resolve() if not selfcheck else None; wine = '--wine' in sys.argv
if outdir is not None:
    assert outdir != root and root not in outdir.parents, 'the out dir must be outside the release tree'
    outdir.mkdir(parents=True, exist_ok=True)
version = (root / 'source/VERSION').read_text().strip()
LIB535_SHA = hashlib.sha256((root / 'source/web/lib_deeplib535.js').read_bytes()).hexdigest()   # 5.35: the library of pf-5.31-fs-v1-r2 this release made; B0 and the tests check it
LIB531_SHA = hashlib.sha256((root / 'source/web/lib_deeplib531.js').read_bytes()).hexdigest()   # 5.33: the library of pf-5.31-fs-v1 this release made; B0 and the tests check it
LIB528_SHA = hashlib.sha256((root / 'source/web/lib_deeplib528.js').read_bytes()).hexdigest()   # the library this release made; B0 and the tests check it
# 5.37: the release build, the programs of the tree root, the Linux mwcli, the documents and the regression record come
# from validation/5.37/release-inputs-537.json (recorded by the main thread for the final build)
draft = '--draft' in sys.argv
INPUTS = json.loads((root / 'validation/5.37/release-inputs-537.json').read_text())
BUILD537 = INPUTS['build']
PROGRAMS537 = INPUTS['rootPrograms']
LINUX_MWCLI537 = (INPUTS['linuxMwcli']['path'], INPUTS['linuxMwcli']['sha256'])
COMPAT537 = INPUTS['resultCompatibleWith']; API537 = INPUTS['apiVersion']
notChecked = []   # 5.37 --draft: checks whose input is not final (listed in the record; never in a release)
def check(cond, what):
    if cond: return True
    if draft or selfcheck: notChecked.append(what); return False
    raise AssertionError(what)
BUILD536 = '7f8469d8a33cab7f'   # the 5.36 release build (resultCompatibleWith of 5.37)
R2_STATE535 = '0a99a5f499bd59e825d794289a5e97a21a705a1e749c9abfc22d1e88755143a0'   # 5.35: the SHA-256 of chart-R2.state (same.json; validate_windows535.ps1)
PROGRAMS536 = {'EightMax.exe': 'fd4e01a2bb93b33d3f5435e94973d458977a65115e681966addb9ede8bfdeb9b', 'mwcli.exe': '3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd',
               'eqtime.exe': 'ee2ef0b80d54b0be66409467ca997538d1964505bd48e00bb68606094c2d2a0c', 'gpustress.exe': '8d4ad9113318c6b4d40ecd9439647b89428df6492f77c109d080ed567fca8c01',
               'EightMax-Offline.html': '116953934c2fb8c561c01dbfb82b0cdf6c8bd67ee622ed006c38a2ac44ec99ce'}
LINUX_MWCLI536 = ('validation/5.36/linux-bin/mwcli', '66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34')   # 5.37: the 5.36 reference program (kept in the archive)
ZIP_DATE = (2026, 12, 16, 0, 0, 0)   # 5.37 R-S fix: the one fixed member date of the 5.37 archives (5.36 used 2026-11-25)
# 5.37 R-S fix: published files hide local paths. Any archive member whose bytes are not those of the same member of the
# 5.36 archive (its SHA256SUMS.txt is the tracked SHA256SUMS.txt of the tree root, pinned here) must not show a local path.
REF536_MANIFEST = ('SHA256SUMS.txt', '6e25e55f6c2e81c7095234c7243cc949f05c18e9af2e2deebaefe5e156f4bb47')
LOCAL_PATH = re.compile(b'/' + b'home/|/' + b'tmp/claude|(?<![A-Za-z0-9_.<>-])/' + b'root/')   # split so this file does not match itself
MAX_ENTRY = 120          # 5.36: Windows "path too long": every entry path, the top folder EightMax/ included
LIMIT = 100 * 1024 * 1024   # the 100 MiB file limit of the repository that distributes the release
# ---- 5.37 R-S: the programs come from the build folder and must be these bytes (all modes) ----
EXPECTED537 = {'build': '7f6da16c6019e6a4', 'version': '5.37',
               'EightMax.exe': 'd0e5d98a02bc0aa98708e0b4242b0f7bf60ede2cb5d1a0437f568736bfc99c5a',
               'mwcli.exe': '15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96',
               'eqtime.exe': 'ef5e4c73d8cb4e2e407aa712d709700000ffdc03a4fe3c27e85b58d1889c4ab3',
               'gpustress.exe': 'cacef9506de6d3b5b5dc5bdea25d03fa600ca9225867e198876474b6c80cb749',
               'linuxMwcli': 'f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3'}
WINDOWS_PROGRAMS = ['EightMax.exe', 'mwcli.exe', 'eqtime.exe', 'gpustress.exe']
def _sha(p):
    with open(p, 'rb') as f: return hashlib.file_digest(f, 'sha256').hexdigest()
assert version == EXPECTED537['version'], ('source/VERSION', version)
assert BUILD537 == EXPECTED537['build'], ('release-inputs-537.json build', BUILD537)
assert LINUX_MWCLI537 == ('validation/5.37/linux-bin/mwcli', EXPECTED537['linuxMwcli']), ('release-inputs-537.json linuxMwcli', LINUX_MWCLI537)
assert set(PROGRAMS537) == set(WINDOWS_PROGRAMS) | {'EightMax-Offline.html'}, sorted(PROGRAMS537)
for n in WINDOWS_PROGRAMS: assert PROGRAMS537[n] == EXPECTED537[n], ('release-inputs-537.json names other bytes for', n)
build_dir = pathlib.Path(_opt('--build-dir') or (root / 'build')).resolve()
OVERLAY = {**{n: build_dir / 'windows' / n for n in WINDOWS_PROGRAMS}, 'EightMax-Offline.html': build_dir / 'EightMax-Offline.html',
           'BUILD-INFO.json': build_dir / 'build-info.json', LINUX_MWCLI537[0]: build_dir / 'linux' / 'mwcli'}
for n, p in OVERLAY.items(): assert p.is_file(), ('missing in the build folder', n)
overlay_sha = {n: _sha(p) for n, p in OVERLAY.items()}
for n in [*WINDOWS_PROGRAMS, 'EightMax-Offline.html']:
    assert overlay_sha[n] == PROGRAMS537[n], ('REFUSED: %s of the build folder is not the recorded program' % n, overlay_sha[n])
assert overlay_sha[LINUX_MWCLI537[0]] == LINUX_MWCLI537[1], ('REFUSED: build/linux/mwcli is not the recorded program', overlay_sha[LINUX_MWCLI537[0]])
build_info = json.loads(OVERLAY['BUILD-INFO.json'].read_text())
assert build_info['build'] == BUILD537 and build_info['version'] == version, ('build-info.json', build_info['build'], build_info['version'])
fp_tree = subprocess.run(['node', '-e', 'process.stdout.write(require(process.argv[1])(process.argv[2]).build)', str(root / 'source/tools/fingerprint.js'), str(root / 'source')], capture_output=True, text=True, check=True).stdout
assert fp_tree == BUILD537, ('the fingerprint of the tree source is not the release build', fp_tree)
# 5.37 R-S fix: the temporary folders go under --work-dir (default: $TMPDIR, else the out dir, else the system temp
# folder) and are removed on every exit, a failed check included
import atexit
work_base = pathlib.Path(_opt('--work-dir') or os.environ.get('TMPDIR') or (outdir if outdir is not None else tempfile.gettempdir()))
work_base.mkdir(parents=True, exist_ok=True)
stage = pathlib.Path(tempfile.mkdtemp(prefix='EightMax-release-stage-', dir=work_base))
atexit.register(shutil.rmtree, stage, True)
(stage / 'source').symlink_to(root / 'source', target_is_directory=True)
if (root / '.github').is_dir(): (stage / '.github').symlink_to(root / '.github', target_is_directory=True)
for n in [*WINDOWS_PROGRAMS, 'EightMax-Offline.html', 'BUILD-INFO.json']: shutil.copyfile(OVERLAY[n], stage / n)
subprocess.run(['node', str(root / 'source/tools/verify_build.js'), str(stage)], check=True)
ident_doc = root / 'BUILD-IDENTITY-5.37.json'
if ident_doc.is_file():   # the identity document of the tree must agree with the constants
    idd = json.loads(ident_doc.read_text())
    assert idd['build'] == BUILD537 and idd['version'] == version, 'BUILD-IDENTITY-5.37.json build/version'
    assert {n: idd['programs'][n]['sha256'] for n in WINDOWS_PROGRAMS} == {n: EXPECTED537[n] for n in WINDOWS_PROGRAMS}, 'BUILD-IDENTITY-5.37.json programs'
    assert idd['linuxMwcli']['sha256'] == EXPECTED537['linuxMwcli'] and idd['resultCompatibleWith'] == COMPAT537, 'BUILD-IDENTITY-5.37.json linuxMwcli / resultCompatibleWith'
IDENTITIES = {'build': BUILD537, 'version': version, 'apiVersion': API537, 'resultCompatibleWith': COMPAT537,
              'programs': {n: {'sha256': overlay_sha[n], 'bytes': OVERLAY[n].stat().st_size, 'from': '<build>/windows/' + n} for n in WINDOWS_PROGRAMS},
              'interface': {'EightMax-Offline.html': {'sha256': overlay_sha['EightMax-Offline.html'], 'bytes': OVERLAY['EightMax-Offline.html'].stat().st_size, 'from': '<build>/EightMax-Offline.html'}},
              'buildInfo': {'BUILD-INFO.json': {'sha256': overlay_sha['BUILD-INFO.json'], 'from': '<build>/build-info.json'}},
              'linuxMwcli': {'path': LINUX_MWCLI537[0], 'sha256': overlay_sha[LINUX_MWCLI537[0]], 'bytes': OVERLAY[LINUX_MWCLI537[0]].stat().st_size, 'from': '<build>/linux/mwcli'},
              'fingerprintOfTheTreeSource': fp_tree, 'toolchain': INPUTS.get('toolchain'), 'ciEvidence': INPUTS.get('ciEvidence')}
ROOT_NAMES = {'README.txt', 'BUILD-INFO.json', 'BUILD-IDENTITY-5.37.json', 'EightMax.exe', 'mwcli.exe', 'gpustress.exe', 'eqtime.exe', 'EightMax-Offline.html', 'plan-5.26.json', 'plan-5.27.json', 'plan-5.28.json', 'plan-5.29.json', 'plan-5.30.json', 'plan-5.31.json', 'plan-5.32.json', 'plan-5.33.json', 'plan-5.34.json', 'plan-5.35.json'}
files = [p for p in root.iterdir() if p.is_file() and (p.suffix.lower() in {'.md', '.bat'} or p.name in ROOT_NAMES)]
# 5.20: launchers/make_script520.py writes the Windows script and the launchers (tests/v520_win.test.js reads it there);
# 5.21: launchers/make_script521.py writes validate_windows521.ps1 and the one launcher; 5.22: make_script522.py; 5.23: make_script523.py; 5.24: make_script524.py
for folder in ['source', 'validation', 'studies', '.github', 'launchers']:
    files.extend(p for p in (root / folder).rglob('*') if p.is_file() and not {'build', '__pycache__', 'node_modules'}.intersection(p.relative_to(root).parts) and p.suffix != '.pyc')
items = {p.relative_to(root).as_posix(): p for p in files}
# 5.37 R-S: the build folder's programs replace whatever the tree root holds under these names (the 5.36 programs)
items.update(OVERLAY)
# 5.12: evidence of old releases that nothing of 5.12 reads goes into a second archive
moved_list = root / 'validation/5.35/evidence-moved.txt'   # 5.36: the list of 5.12 as 5.35 carried it (unchanged)
moved_all = [n for n in moved_list.read_text().split('\n') if n] if moved_list.exists() else []
# 5.36: this tree was made from the 5.35 archive, so the moved files are not in it; they stay in the 5.12 evidence archive.
# Present ones are handled as before (the 5.12 archive rebuilt and compared with --evidence); none may enter the release archive.
moved = [n for n in moved_all if n in items]; moved_absent = len(moved_all) - len(moved)
evidence = {n: items.pop(n) for n in moved}
# 5.26 (kept in 5.27): the archive would pass the 100 MiB limit of the repository that distributes it. Files that nothing in the archive
# reads (the Linux mwcli of 5.18 to 5.25, which Windows cannot run, and the two large tarballs of the 5.26 benchmark)
# go into a second archive delivered BESIDE it; validation/5.35/beside-the-archive.txt lists them.
# 5.36: the list of 5.35 names files delivered beside the 5.26 to 5.35 archives; they are not in this tree and may not
# enter the archive. validation/5.36/beside-the-archive.txt lists what goes beside the 5.36 archive.
earlier_beside_list = root / 'validation/5.35/beside-the-archive.txt'
earlier_beside = [n for n in earlier_beside_list.read_text().split('\n') if n] if earlier_beside_list.exists() else []
present = [n for n in earlier_beside if n in items and n not in (root / 'validation/5.37/beside-the-archive.txt').read_text().split('\n')]
assert not present, ('delivered beside an earlier archive, in the tree and not listed beside again', present[:5])
# 5.37: the list of 5.37 (the 5.36 files again); as in release536.py a listed file absent from the tree stops a
# release (--draft: recorded as NOT CHECKED and listed in the record)
beside_list = root / 'validation/5.37/beside-the-archive.txt'
beside_names_all = [n for n in beside_list.read_text().split('\n') if n and not n.startswith('#')]
beside_names = [n for n in beside_names_all if n in items]; beside_absent = [n for n in beside_names_all if n not in items]
check(not beside_absent, 'every file listed beside is in the tree (listed as beside but not in the tree: %s)' % beside_absent[:5])
beside = {n: items.pop(n) for n in beside_names}
assert LINUX_MWCLI536[0] in items, 'the 5.36 Linux mwcli (the reference of the 5.37 identity tests) is not in the tree'
check(LINUX_MWCLI537[0] in items, 'the 5.37 Linux mwcli %s is in the tree' % LINUX_MWCLI537[0])
# 5.36: entry paths at most 120 characters (top folder included) and members below 100 MiB, before anything is written
too_long = sorted(n for n in [*items, 'SHA256SUMS.txt', *beside, 'SHA256SUMS-beside.txt'] if len('EightMax/' + n) > MAX_ENTRY)
assert not too_long, ('entry paths longer than %d characters' % MAX_ENTRY, too_long[:5])
too_big = sorted(n for n, p in [*items.items(), *beside.items()] if p.stat().st_size >= LIMIT); assert not too_big, ('files of 100 MiB or more', too_big)
def digest(p):
    with open(p, 'rb') as f: return hashlib.file_digest(f, 'sha256').hexdigest()
hashes = {n: digest(p) for n, p in sorted(items.items())}
ref536 = root / REF536_MANIFEST[0]
assert ref536.is_file() and digest(ref536) == REF536_MANIFEST[1], ('the 5.36 archive manifest (tree root SHA256SUMS.txt) is not the pinned one', REF536_MANIFEST)
SUMS536 = dict(reversed(l.split('  ', 1)) for l in ref536.read_text().split('\n') if l)
leaks = sorted(n for n, p in [*items.items(), *beside.items()] if SUMS536.get(n) != (hashes.get(n) or digest(p)) and LOCAL_PATH.search(p.read_bytes()))
assert not leaks, ('REFUSED: %d new or changed members show a local path (published files hide local paths)' % len(leaks), leaks[:10])
manifest = stage / 'SHA256SUMS.txt'   # 5.37 R-S: never written into the release tree
if selfcheck:
    # 5.37 R-S: --self-check stops here (nothing is written); the release's document checks run on the tree files
    rel = (root / 'RELEASE-5.37.md').read_text(); check(rel.splitlines()[0] == '# EightMax 5.37' and not re.search(r'draft', rel, re.I), 'RELEASE-5.37.md is titled "# EightMax 5.37" and not marked draft')
    readme = (root / 'README.txt').read_text(); check(readme.splitlines()[0] == 'EightMax 5.37' and 'RELEASE-5.37.md' in readme.split('-----')[0], 'README.txt starts with EightMax 5.37 and names RELEASE-5.37.md')
    for f in INPUTS['documents']: check(f in items, 'document %s present in the archive' % f)   # what the archive will hold, not only the tree
    if not INPUTS.get('regression'): check(False, 'the 5.37 regression record (release-inputs-537.json "regression" is null until the CI run is recorded)')
    longest = max(['EightMax/' + n for n in [*items, 'SHA256SUMS.txt']], key=len)
    out = {'selfCheck': 'release537.py', 'toolChecks': 'PASS', 'build': BUILD537, 'version': version, 'fingerprint': fp_tree,
           'programs': {n: overlay_sha[n] for n in OVERLAY}, 'archiveMembers': len(items) + 1, 'besideMembers': len(beside) + 1,
           'longestEntry': {'path': longest, 'characters': len(longest), 'limit': MAX_ENTRY},
           'largestMemberBytes': max(p.stat().st_size for p in items.values()), 'memberLimitBytes': LIMIT,
           'releaseReadiness': 'READY' if not notChecked else 'NOT READY', 'refusals': notChecked}
    shutil.rmtree(stage, ignore_errors=True)
    print(json.dumps(out)); sys.exit(0 if not notChecked else 3)
manifest.write_bytes(''.join(h + '  ' + n + '\n' for n, h in hashes.items()).encode())
items[manifest.name] = manifest
zip_path = outdir / f'EightMax-Windows-{version}{"-DRAFT" if draft else ""}.zip'
tmp_zip = outdir / (zip_path.name + '.tmp')
with zipfile.ZipFile(tmp_zip, 'w') as z:
    for name, p in sorted(items.items()):
        info = zipfile.ZipInfo('EightMax/' + name, ZIP_DATE); info.create_system = 3
        info.external_attr = (0o100755 if name.endswith(('.sh', '.exe')) or name in (LINUX_MWCLI536[0], LINUX_MWCLI537[0]) else 0o100644) << 16   # 5.37: both Linux mwcli executable
        info.compress_type = zipfile.ZIP_DEFLATED
        info._compresslevel = 9   # 5.9: the strongest deflate level (the archive is kept below the 100 MiB limit of the repository that distributes it)
        if hasattr(info, 'compress_level'): info.compress_level = 9
        with z.open(info, 'w') as dst, p.open('rb') as src: shutil.copyfileobj(src, dst, 1 << 20)
tmp_zip.replace(zip_path)
archive_sha = digest(zip_path)
beside_record = None
if beside:
    bz = outdir / f'EightMax-{version}-evidence-beside{"-DRAFT" if draft else ""}.zip'; bh = {n: digest(p) for n, p in sorted(beside.items())}
    with zipfile.ZipFile(bz, 'w') as z:
        z.writestr(zipfile.ZipInfo('EightMax/SHA256SUMS-beside.txt', ZIP_DATE), ''.join(h + '  ' + n + '\n' for n, h in bh.items()))
        for name, p in sorted(beside.items()):
            info = zipfile.ZipInfo('EightMax/' + name, ZIP_DATE); info.create_system = 3
            info.external_attr = (0o100755 if name.endswith('mwcli') else 0o100644) << 16; info.compress_type = zipfile.ZIP_DEFLATED
            with z.open(info, 'w') as dst, p.open('rb') as src: shutil.copyfileobj(src, dst, 1 << 20)
    with zipfile.ZipFile(bz) as z: assert z.testzip() is None and len(z.namelist()) == len(beside) + 1 and max(map(len, z.namelist())) <= MAX_ENTRY
    assert bz.stat().st_size < LIMIT, ('the beside archive is 100 MiB or more', bz.stat().st_size)
    beside_record = {'archive': bz.name, 'archiveBytes': bz.stat().st_size, 'archiveSha256': digest(bz), 'members': len(beside) + 1, 'files': bh,
                     'what': 'files that no test, self-test or 5.37 packaging check reads (only the historical Linux fallbacks of release59.py and release510.py and write_reports510.py name the old Linux eightmax and gpustress); it extracts into the same EightMax folder and carries its own SHA256SUMS-beside.txt',
                     'notInTheReleaseArchive': True, 'listedIn': 'validation/5.37/beside-the-archive.txt', 'listedButNotInThisTree': beside_absent,
                     'recombine': 'extract both archives into the same folder: the beside archive adds its files under EightMax/ and replaces nothing'}
evidence_record = None
if evidence:
    ev_path = outdir / 'EightMax-5.12-evidence-2.3-to-5.8.rebuilt.zip'; ev_hashes = {n: digest(p) for n, p in sorted(evidence.items())}
    ev_manifest = outdir / 'SHA256SUMS-evidence.tmp'; ev_manifest.write_bytes(''.join(h + '  ' + n + '\n' for n, h in ev_hashes.items()).encode())
    with zipfile.ZipFile(ev_path, 'w') as z:
        for name, p in [('SHA256SUMS-evidence.txt', ev_manifest), *sorted(evidence.items())]:
            info = zipfile.ZipInfo('EightMax/' + name, ZIP_DATE); info.create_system = 3; info.external_attr = (0o100755 if name.endswith(('.sh', '.exe')) else 0o100644) << 16
            info.compress_type = zipfile.ZIP_DEFLATED; info._compresslevel = 9
            if hasattr(info, 'compress_level'): info.compress_level = 9
            with z.open(info, 'w') as dst, p.open('rb') as src: shutil.copyfileobj(src, dst, 1 << 20)
    ev_manifest.unlink()
    with zipfile.ZipFile(ev_path) as z: assert z.testzip() is None and len(z.namelist()) == len(evidence) + 1
    given = pathlib.Path(sys.argv[sys.argv.index('--evidence') + 1]) if '--evidence' in sys.argv else None
    assert given and digest(given) == digest(ev_path), 'the evidence archive rebuilt from this tree is not the archive delivered with 5.12'
    ev_path.unlink(); ev_path = given
    evidence_record = {'archive': 'EightMax-5.12-evidence-2.3-to-5.8.zip', 'deliveredWith': '5.12 (release-5.12/); unchanged, not delivered again', 'rebuiltFromThisTreeWithTheSameSha256': True, 'archiveBytes': ev_path.stat().st_size, 'archiveSha256': digest(ev_path), 'members': len(evidence) + 1,
                       'what': 'validation evidence of releases 2.3 to 5.8 that no test, self-test, validation script or packaging check of this release reads; it extracts into the same EightMax folder (validation/<release>/...) and carries its own SHA256SUMS-evidence.txt',
                       'notInTheReleaseArchive': True, 'listedIn': 'validation/5.35/evidence-moved.txt'}
else:
    evidence_record = {'archive': 'EightMax-5.12-evidence-2.3-to-5.8.zip', 'deliveredWith': '5.12 (release-5.12/); unchanged, not delivered again', 'rebuiltFromThisTree': False,
                       'why': 'none of the %d files of validation/5.35/evidence-moved.txt is in this tree (it was made from the 5.35 archive); none is in the release archive (checked below)' % moved_absent}
# ---- everything below reads only the extracted copy of that file ----
clean = pathlib.Path(tempfile.mkdtemp(prefix='EightMax-release-check-', dir=work_base)); atexit.register(shutil.rmtree, clean, True)
assert zip_path.stat().st_size < LIMIT, ('the release archive is 100 MiB or more', zip_path.stat().st_size)
record = {'archive': zip_path.name, **({'draft': True, 'draftNote': 'a trial with release inputs that are not final; never a release'} if draft else {}), 'archiveBytes': zip_path.stat().st_size, 'archiveSha256': archive_sha, 'version': version, **({'evidenceArchive': evidence_record} if evidence_record else {}), **({'besideArchive': beside_record} if beside_record else {})}
try:
    with zipfile.ZipFile(zip_path) as z:
        assert z.testzip() is None
        names536 = z.namelist(); longest536 = max(names536, key=len)
        assert all(n.startswith('EightMax/') for n in names536) and len(longest536) <= MAX_ENTRY, longest536   # 5.36
        assert all(i.file_size < LIMIT for i in z.infolist())
        z.extractall(clean)
    assert digest(zip_path) == archive_sha
    x = clean / 'EightMax'
    listed = dict(line.split('  ', 1)[::-1] for line in (x / 'SHA256SUMS.txt').read_text().splitlines())
    present = {p.relative_to(x).as_posix() for p in x.rglob('*') if p.is_file()} - {'SHA256SUMS.txt'}
    assert present == set(listed), sorted(present ^ set(listed))[:10]
    assert not (set(moved) & present), 'a moved evidence file is in the release archive'
    assert not (set(beside_names) & present), 'a file listed as beside is in the release archive'
    assert not (set(moved_all) & present) and not (set(earlier_beside) & present), 'a file moved by an earlier release is in the release archive'   # 5.36
    bad = [n for n, h in listed.items() if digest(x / n) != h]
    assert not bad, bad[:10]
    subprocess.run(['node', str(x / 'source/tools/verify_build.js'), str(x)], check=True)
    info = json.loads((x / 'BUILD-INFO.json').read_text())
    # ---- 5.37: the release build, the root programs, the Linux mwcli, the documents and records, from the extracted copy ----
    fp = subprocess.run(['node', '-e', 'process.stdout.write(require(process.argv[1])(process.argv[2]).build)', str(x / 'source/tools/fingerprint.js'), str(x / 'source')], capture_output=True, text=True, check=True).stdout
    assert fp == info['build'], (fp, info['build'])
    check(fp == BUILD537, 'the build %s is the recorded release build %s' % (fp, BUILD537))
    rootOk = {n: digest(x / n) == h == listed[n] for n, h in PROGRAMS537.items()}
    for n, ok in rootOk.items(): check(ok, 'root program %s at the recorded SHA-256' % n)
    linuxOk = (x / LINUX_MWCLI537[0]).is_file() and digest(x / LINUX_MWCLI537[0]) == LINUX_MWCLI537[1] == listed.get(LINUX_MWCLI537[0])
    check(linuxOk, 'the 5.37 Linux mwcli at the recorded SHA-256')
    assert digest(x / LINUX_MWCLI536[0]) == LINUX_MWCLI536[1] == listed[LINUX_MWCLI536[0]]   # the 5.36 reference program, unchanged
    for f in INPUTS['documents']: check((x / f).is_file(), 'document %s present' % f)
    reg = INPUTS.get('regression')
    if reg:
        regText = (x / reg['record']).read_text()
        for k in ['tests', 'PASS', 'SKIPPED']: assert ('%s %d' % (reg['tapCounts'][k], reg[k])) in regText, (k, reg)
        assert reg['FAIL'] == 0 and '# fail 0' in regText, reg
    else: check(False, 'the 5.37 regression record (release-inputs-537.json "regression" is null until the CI run is recorded)')
    rel = (x / 'RELEASE-5.37.md').read_text(); check(rel.splitlines()[0] == '# EightMax 5.37' and not re.search(r'draft', rel, re.I), 'RELEASE-5.37.md is titled "# EightMax 5.37" and not marked draft')
    readme = (x / 'README.txt').read_text(); check(readme.splitlines()[0] == 'EightMax 5.37' and 'RELEASE-5.37.md' in readme.split('-----')[0], 'README.txt starts with EightMax 5.37 and names RELEASE-5.37.md')
    record['checks537'] = {'build': BUILD537, 'fingerprintRecomputedFromTheExtractedSource': fp, 'rootPrograms': PROGRAMS537, 'rootProgramsMatch': rootOk, 'linuxMwcli': {LINUX_MWCLI537[0]: LINUX_MWCLI537[1], 'match': linuxOk},
                           'referenceProgram536': {LINUX_MWCLI536[0]: LINUX_MWCLI536[1]}, 'documents': INPUTS['documents'], 'regression': reg, 'resultCompatibleWith': COMPAT537, 'apiVersion': API537,
                           'maxEntryPath': {'limit': MAX_ENTRY, 'longest': longest536, 'characters': len(longest536)},
                           'largestMemberBytes': max(p.stat().st_size for p in x.rglob('*') if p.is_file()), 'memberLimitBytes': LIMIT, 'inputsStatus': INPUTS.get('status')}
    record.update({'build': info['build'], 'sourceFingerprint': info['build'], 'sourceFingerprintNote': 'the build identifier is the first 16 hex digits of the SHA-256 over source/VERSION and every file of source/native, web, wasm, tools, tests, studies and the CI workflow (%d files); verify_build.js recomputed it from the extracted source and found it in the four executables (EightMax.exe, mwcli.exe, gpustress.exe, eqtime.exe) and the interface' % len(info['files']),
                   'manifestEntries': len(listed), 'archiveMembers': len(listed) + 1, 'manifestVerifiedInExtractedCopy': True,
                   'manifestSha256': digest(x / 'SHA256SUMS.txt'),
                   'executables': {n: {'bytes': (x / n).stat().st_size, 'sha256': digest(x / n)} for n in ['EightMax.exe', 'mwcli.exe', 'gpustress.exe', 'eqtime.exe']},
                   'interfaceSha256': digest(x / 'EightMax-Offline.html'), 'studyFixtures': sorted(p.name for p in (x / 'studies').glob('*.emfix.json'))})
    native = os.name == 'nt'
    linux = not native and not wine and sys.platform.startswith('linux') and (x / LINUX_MWCLI537[0]).exists()
    smoke = {'ran': native or wine, 'how': 'natively on Windows' if native else ('Windows executables under Wine' if wine else 'NOT RUN: no Windows and no --wine; the Windows programs were not executed'), 'windowsExecution': native or wine}
    if not linux and not native and not wine: smoke['linuxMwcli'] = 'NOT RUN: %s is not in the archive or this is not Linux' % LINUX_MWCLI537[0]
    if linux:
        # 5.37: the Linux mwcli of the release build, from the extracted copy (the Windows programs are NOT run here)
        lm = x / LINUX_MWCLI537[0]; lm.chmod(0o755); lw = clean / 'linux-work'; lw.mkdir()
        lrun = lambda *a: subprocess.run([str(lm), *map(str, a)], capture_output=True, text=True, cwd=str(x), env=dict(os.environ, EIGHTMAX_GPU='off'))
        r = lrun('--build-id'); assert r.returncode == 0, r.stderr; lid = r.stdout.strip(); check(lid == 'EightMaxBuild=' + BUILD537, 'the Linux mwcli prints the recorded build (%s)' % lid)
        r = lrun('--capabilities'); cap = json.loads(r.stdout)
        assert r.returncode == 0 and cap['version'] == version == '5.37' and cap['build'] == info['build'] and cap['apiVersion'] == API537 and cap['platform'] == 'linux-x64', cap
        assert cap['resultCompatibleWith'] == COMPAT537 == [BUILD536, '2e68f567199245a4'], cap['resultCompatibleWith']
        assert {'--capabilities', '--ranges', '--hardware', '--hu-estimate', '--hu-solve', '--hu-node', '--hu-check64'} <= set(cap['verbs'])
        r = lrun('--study', x / 'studies/known-akq-river.emfix.json', lw / 'known.json', 'quiet=1', 'seeds=3', 'budgets=1000,100000,1000000'); assert r.returncode == 0, r.stderr
        doc = json.loads((lw / 'known.json').read_text()); b = doc['variants'][0]['budgets'][-1]; call = [a for a in b['actions'] if a['label'] == 'Call 10'][0]
        assert doc['build'] == info['build'] and abs(call['frequency']['mean'] - 0.5) < 0.03 and abs(b['gap']['mean']) < 0.05, b
        r = lrun('--selftest49', x / 'validation/4.9/fixtures', lw / 'st49'); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-400:])
        smoke['linuxMwcli'] = {'program': LINUX_MWCLI537[0], 'buildId': lid, 'capabilities': {k: cap[k] for k in ['apiVersion', 'version', 'build', 'platform', 'resultCompatibleWith']},
                               'studyKnownGame': {'callFrequency': call['frequency']['mean'], 'evGapBB': b['gap']['mean'], 'closedForm': 'call 1/2, EV gap 0'},
                               'selftest49': {'passed': st['passed'], 'failed': st['failed']}, 'passed': True}
        smoke['notRun'] = ('the whole step-3 chain of 5.3 to 5.35 (the checks that run a Windows program and the static checks of that chain: files present, kits, '
                           'flop sets, page strings, launchers) and the 5.37 mwcli.exe check: NOT RUN; only the keep-file byte checks below ran')
    # 5.36: the byte checks of the two keep files run everywhere (they run no program)
    keepRun = {}
    for kf in ['validation/5.34/keep-5.33.json', 'validation/5.35/keep-5.34.json']:
        kd = json.loads((x / kf).read_text()); bad = [f_ for f_, h_ in kd.items() if digest(x / f_) != h_]
        assert not bad, (kf, bad[:5]); keepRun[kf] = {'entries': len(kd), 'bad': 0}
    smoke['staticKeepChecks'] = keepRun
    if native or wine:
        # Wine 9.0 aborts at start-up when given this container's very large environment (BUILD-5.5.md): a minimal one is used.
        env = {'HOME': os.environ.get('EM_WINE_HOME', os.environ.get('HOME', '/tmp')), 'PATH': '/usr/bin:/bin', 'WINEDEBUG': '-all', 'EIGHTMAX_GPU': 'off', 'LC_ALL': 'C.UTF-8', **({'WINEPREFIX': os.environ['WINEPREFIX']} if 'WINEPREFIX' in os.environ else {})} if wine else dict(os.environ, EIGHTMAX_GPU='off')
        binaryRoot = x   # 5.36: the chain runs only with Windows execution (natively or under Wine)
        mapping={'mwcli.exe':'mwcli','EightMax.exe':'eightmax','gpustress.exe':'gpustress','eqtime.exe':'eqtime'}
        def executable(n):
            p=binaryRoot/(mapping[n] if linux else n)
            if linux:p.chmod(0o755)
            return p
        def run(args, **kw):
            args=list(args)
            if pathlib.Path(args[0]).name in mapping:args[0]=executable(pathlib.Path(args[0]).name)
            kw.setdefault('env', env); return subprocess.run((['wine'] if wine else []) + [str(a) for a in args], capture_output=True, text=True, cwd=str(x), **kw)
        ids = {}
        for n in ['mwcli.exe', 'EightMax.exe']:
            r = run([x / n, '--build-id']); ids[n] = r.stdout.strip(); assert ids[n] == 'EightMaxBuild=' + info['build'], (n, r.stdout, r.stderr)
        g = run([x / 'gpustress.exe']); ids['gpustress.exe'] = 'usage printed, exit ' + str(g.returncode); assert 'usage: gpustress' in (g.stdout + g.stderr)
        smoke['buildIds'] = ids
        work = clean / 'work'; work.mkdir()
        r = run([x / 'mwcli.exe', '--study', x / 'studies/known-akq-river.emfix.json', work / 'known.json', 'quiet=1', 'seeds=3', 'budgets=1000,100000,1000000']); assert r.returncode == 0, r.stderr
        doc = json.loads((work / 'known.json').read_text()); b = doc['variants'][0]['budgets'][-1]; call = [a for a in b['actions'] if a['label'] == 'Call 10'][0]
        assert doc['build'] == info['build'] and abs(call['frequency']['mean'] - 0.5) < 0.03 and abs(b['gap']['mean']) < 0.05, b
        smoke['studyKnownGame'] = {'build': doc['build'], 'callFrequency': call['frequency']['mean'], 'evGapBB': b['gap']['mean'], 'verdict': b['verdict'], 'closedForm': 'call 1/2, EV gap 0'}
        r = run([x / 'mwcli.exe', '--selftest49', x / 'validation/4.9/fixtures', work / 'st49']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0, (r.returncode, r.stdout[-400:], r.stderr[-400:])
        smoke['selftest49'] = {'passed': st['passed'], 'failed': st['failed'], 'build': st['build']}
        s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
        host = subprocess.Popen((['wine'] if wine else []) + [str(executable('EightMax.exe')), '--no-browser', f'--port={port}'], env=dict(env, USERPROFILE=str(work)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=str(x))
        try:
            api = None
            for _ in range(400):
                try: api = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/api/info', timeout=2).read()); break
                except Exception: time.sleep(0.05)
            assert api and api['build'] == info['build'] and api['version'] == version and api.get('studyApi') == 1 and api.get('studyCheckpoints') == 1, api
            saved = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/api/study/checkpoints', timeout=5).read()); assert saved['checkpoints'] == [], saved
            page = urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=5).read().decode()
            assert 'data-tab="study"' in page and info['build'] in page and 'Study accuracy and recovery' in page
            smoke['host'] = {'build': api['build'], 'version': api['version'], 'studyApi': api['studyApi'], 'studyCheckpoints': api['studyCheckpoints'], 'studyTabServed': True, 'recoveryPanelInPage': True, 'savedStudyListAnswered': True}
        finally:
            host.kill(); host.wait()
            if wine: subprocess.run(['wineserver', '-k'], capture_output=True)
        # ---- 5.5: calibration fields, automatic checkpoint, interruption and resume, through the SHIPPED executables ----
        opts = ['variants=baseline', 'seeds=101,102', 'budgets=4000,16000', 'evaluationSamples=1000', 'qualitySamples=128', 'threads=2', 'quiet=1']; fx6 = x / 'studies/flop6-jack.emfix.json'
        r = run([x / 'mwcli.exe', '--study', fx6, work / 'ref.json', *opts, 'checkpoint=off']); assert r.returncode == 0, r.stderr
        r = run([x / 'mwcli.exe', '--study', fx6, work / 'res.json', *opts, 'checkpoint=' + str(work / 'ck'), 'checkpointSeconds=0.05', 'timeLimitSeconds=0.5']); assert r.returncode == 0, r.stderr
        part = json.loads((work / 'res.json').read_text()); assert part['completion']['complete'] is False and part['run']['checkpoint']['resumable'] is True, part['completion']
        r = run([x / 'mwcli.exe', '--study', fx6, work / 'res.json', *opts, 'checkpoint=' + str(work / 'ck')]); assert r.returncode == 5, ('an existing checkpoint must be refused without resume', r.returncode)
        r = run([x / 'mwcli.exe', '--study', fx6, work / 'res.json', *opts, 'checkpoint=' + str(work / 'ck'), 'resume=1']); assert r.returncode == 0, r.stderr
        eqv = subprocess.run([sys.executable, str(x / 'source/tools/study_equivalence55.py'), str(work / 'ref.json'), str(work / 'res.json')], capture_output=True, text=True)
        res = json.loads((work / 'res.json').read_text()); bud = res['variants'][0]['budgets'][-1]
        assert eqv.returncode == 0, eqv.stdout[-600:]
        assert res['calculationVersion'] == 'study-5.5-bounded-eb-v1' and res.get('replicationCalculation') == 'study-5.6-replication-v1' and res['completion']['complete'] is True and res['run']['checkpoint']['resumed'] is True and res['run']['checkpoint']['warnings'] == [], res['run']['checkpoint']
        assert bud['confidence']['evaluationCalibrated'] is True and all(p['evSamplesWithinBound'] for s_ in res['variants'][0]['perSeed'] for p in s_['budgets'])
        smoke['studyResume'] = {'interruptedByTimeLimit': True, 'pointsBeforeResume': part['completion']['pointsCompleted'], 'resumedEqualsUninterrupted': True, 'canonicalSha256': eqv.stdout.split()[0], 'existingCheckpointRefusedWithoutResume': True,
                            'calculationVersion': res['calculationVersion'], 'evaluationCalibrated': True, 'verdict': bud['verdict'], 'engineStateWrites': res['run']['checkpoint']['engineStateWrites']}
        # ---- 5.6, through the SHIPPED executables ----
        s56 = {}
        gdir = x / 'validation/5.7/windows/golden'; gold = json.loads((gdir / 'golden.json').read_text()); same = 0; gt = time.time()
        for c in gold['cases']:
            st = work / (c['name'] + '.state'); r = run([x / 'mwcli.exe', gdir / c['spec'], c['updates'], c['threads'], st, c['memoryMiB']]); assert r.returncode == 0, (c['name'], r.stderr[-300:])
            assert digest(st) == c['stateSha256'], ('golden state differs from 5.5', c['name']); same += 1
        s56['goldenStatesIdenticalTo55'] = {'checked': len(gold['cases']), 'identical': same, 'seconds': round(time.time() - gt, 1)}
        # experimental estimators: a river game walked once per deal; candidates coincide there; a state of another trainer is refused
        def body(p):
            b = pathlib.Path(p).read_bytes(); return hashlib.sha256(b[12 + int.from_bytes(b[8:12], 'little'):]).hexdigest()
        base = json.loads((gdir / 'g00-hu-river.spec.json').read_text()); infos = {}
        for m in ['river', 'river-shared', 'river-cross']:
            sp = work / (m + '.json'); sp.write_text(json.dumps({**base, 'opponentEnumeration': m, 'studyId': hashlib.sha256(('smoke-' + m).encode()).hexdigest()[:16]})); r = run([x / 'mwcli.exe', sp, 4000, 1, work / (m + '.state'), 128]); assert r.returncode == 0, r.stderr[-300:]; infos[m] = json.loads(r.stdout)
        assert infos['river-shared']['stateVisits'] * 2 == infos['river']['stateVisits'] and body(work / 'river-shared.state') == body(work / 'river-cross.state') and infos['river-cross']['trainer']['experimental'] is True
        r = run([x / 'mwcli.exe', work / 'river-cross.json', 10, 1, work / 'no.state', 128, work / 'river.state']); assert r.returncode != 0 and 'different study' in r.stderr and not (work / 'no.state').exists(), r.stderr
        s56['experimentalEstimators'] = {'riverSharedVisitsPerDeal': infos['river-shared']['stateVisits'] / 4000, 'riverVisitsPerDeal': infos['river']['stateVisits'] / 4000, 'candidatesCoincideOnRiverGame': True, 'stateOfAnotherTrainerRefused': True}
        # exact evaluation: 32 MiB and 1,024 MiB caches give the same NashConv (compact tables); passive runouts agree with the 5.5 path
        ev = {}
        for name in ['g04-bubble4', 'g05-flop6']:
            vals = {}
            for mem, extra in [(32, {}), (1024, {}), (1024, {'EM_EV_KEEP_SCORES': '1', 'EM_EV_NO_PASSIVE': '1'})]:
                q = work / ('q%d.json' % mem); q.write_text(json.dumps({'method': 'exact', 'device': 'cpu', 'threads': 1, 'timeLimitMs': 900000, 'maxVisits': 2000000000, 'memoryMiB': mem})); t0 = time.time()
                r = run([x / 'mwcli.exe', '--gain', gdir / (name + '.spec.json'), work / (name + '.state'), q, 128], env={**env, **extra}); assert r.returncode == 0, r.stderr[-300:]
                vals[(mem, bool(extra))] = (json.loads(r.stdout)['nashConv'], round(time.time() - t0, 2))
            a, b, c = vals[(32, False)], vals[(1024, False)], vals[(1024, True)]; assert a[0] == b[0] and abs(b[0] - c[0]) <= 1e-9 * max(1.0, abs(c[0])), (name, vals)
            ev[name] = {'nashConv': b[0], 'seconds32MiB': a[1], 'seconds1024MiB': b[1], 'seconds55Paths1024MiB': c[1], 'relativeDifferenceFrom55Paths': abs(b[0] - c[0]) / max(1e-300, abs(c[0]))}
        s56['exactEvaluation'] = ev
        # replication statistics and warnings in a study document; nine agreeing exact trainings can declare, two cannot
        doc = json.loads((work / 'known.json').read_text()); b3 = doc['variants'][0]['budgets'][-1]; rep = b3['confidence']['replication']
        assert rep['trainings'] == 3 and rep['sufficient'] is False and b3['bestAction']['declared'] is False and any(w['code'] == 'insufficientReplication' for w in doc['statisticalWarnings']), rep
        s56['replication'] = {'trainings': rep['trainings'], 'minimumTrainings': rep['minimumTrainingsForStatementAboutTypicalTraining'], 'verdict': rep['verdict'], 'bestActionDeclared': b3['bestAction']['declared'], 'warnings': [w['code'] for w in doc['statisticalWarnings']]}
        # checkpoint lock: a second process is refused while the first runs; the killed study resumes to the uninterrupted result
        ko = ['seeds=2', 'budgets=20000,400000,6000000', 'threads=1', 'quiet=1']; fxk = x / 'studies/known-akq-river.emfix.json'
        r = run([x / 'mwcli.exe', '--study', fxk, work / 'lref.json', *ko, 'checkpoint=off']); assert r.returncode == 0, r.stderr
        first = subprocess.Popen((['wine'] if wine else []) + [str(executable('mwcli.exe')), '--study', str(fxk), str(work / 'lock.json'), *ko, 'checkpoint=' + str(work / 'lck'), 'checkpointSeconds=0.05'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=str(x))
        for _ in range(600):
            if (work / 'lck/manifest.json').exists() or first.poll() is not None: break
            time.sleep(0.05)
        refused = None
        if first.poll() is None:
            r = run([x / 'mwcli.exe', '--study', fxk, work / 'second.json', *ko, 'checkpoint=' + str(work / 'lck'), 'resume=1'])
            if first.poll() is None: refused = r.returncode != 0 and 'in use' in (r.stderr + r.stdout); assert refused, (r.returncode, r.stderr[-300:])
        killed = first.poll() is None; first.kill(); first.wait()
        if wine: subprocess.run(['wineserver', '-k'], capture_output=True, env=env)
        r = run([x / 'mwcli.exe', '--study', fxk, work / 'lock.json', *ko, 'checkpoint=' + str(work / 'lck'), 'resume=1']); assert r.returncode == 0, r.stderr[-300:]
        eq2 = subprocess.run([sys.executable, str(x / 'source/tools/study_equivalence55.py'), str(work / 'lref.json'), str(work / 'lock.json')], capture_output=True, text=True); assert eq2.returncode == 0, eq2.stdout[-600:]
        s56['checkpointLock'] = {'secondProcessRefusedWhileFirstRuns': refused, 'firstProcessKilled': killed, 'resumedEqualsUninterrupted': True, 'lockFileRemoved': not (work / 'lck/study.lock').exists()}
        smoke['checks56'] = s56
        # ---- 5.7, through the SHIPPED executables ----
        s57 = {}
        t57 = time.time(); r = run([x / 'mwcli.exe', '--selftest57', x / 'validation/5.7/fixtures', work / 'st57']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('passed', 0) >= 28 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-800:])
        rep57 = json.loads((work / 'st57/selftest57.json').read_text())
        s57['selftest57'] = {'passed': st['passed'], 'failed': st['failed'], 'build': st['build'], 'seconds': round(time.time() - t57, 1), 'checks': [c['name'] for c in rep57['checks']]}
        # frozen-batch training on 1 and 4 threads (every update on all of them): the state the 5.6 binary wrote
        g57 = json.loads((x / 'validation/5.7/fixtures/golden57.json').read_text()); c = [t for t in g57['training'] if t['name'] == 'flop3-kings-compact-batch64'][0]; th = {}
        for threads in (1, 4):
            st2 = work / ('thr%d.state' % threads); r = run([x / 'mwcli.exe', x / 'validation/5.7/fixtures' / c['spec'], c['updates'], threads, st2, c['memoryMiB']], env={**env, 'EIGHTMAX_THREAD_CHOICE': 'fixed'}); assert r.returncode == 0, r.stderr[-300:]
            i57 = json.loads(r.stdout); assert digest(st2) == c['stateSha256'] and i57['threads'] == threads, (threads, i57['threads']); th[str(threads)] = {'threadsUsed': i57['threads'], 'wallSeconds': i57['wallSeconds'], 'identicalToThe56State': True}
        s57['frozenBatchThreads'] = th
        # CPU-only mode and GPU-Preferred mode without a GPU give the same measurements, on the CPU
        fxi = x / 'studies/icm8-bb-call-small.emfix.json'; mo = ['seeds=2', 'budgets=2000,8000', 'threads=2', 'quiet=1', 'checkpoint=off']; paths = {}; pts = {}
        for mode in ('cpu', 'gpu', 'auto', 'hybrid'):
            r = run([x / 'mwcli.exe', '--study', fxi, work / ('mode-%s.json' % mode), *mo, 'processingMode=' + mode]); assert r.returncode == 0, (mode, r.stderr[-300:])
            paths[mode] = json.loads((work / ('mode-%s.json' % mode)).read_text())['variants'][0]['perSeed'][0]['budgets'][0]['trainingDevicePath']; assert paths[mode].startswith('CPU'), paths
            pts[mode] = [(v['name'], s_['seed'], p['budgetDeals'], p['deals'], p['rows'], p.get('frequency'), p.get('ev'), p.get('evStdErr'), p.get('quality'), p.get('seatGain')) for v in json.loads((work / ('mode-%s.json' % mode)).read_text())['variants'] for s_ in v['perSeed'] for p in s_['budgets']]
            assert pts[mode] == pts['cpu'] and len(pts[mode]) >= 4, (mode, 'measurements differ from CPU-only')   # every per-seed measurement; the requested mode itself is recorded in the document and differs by design
        s57['cpuFallback'] = {'modes': sorted(paths), 'allOnTheCpu': True, 'sameMeasurementsAsCpuOnly': True, 'measurementPointsCompared': len(pts['cpu']), 'trainingDevicePath': paths['gpu']}
        # invalid configurations: refused with the documented exit status, a message, and nothing written
        bad = work / 'bad spec.json'; bad.write_text('{"protocol":4,"n":99}'); inv = {}
        r = run([x / 'mwcli.exe', bad, 10, 1, work / 'bad.state', 64]); assert r.returncode == 1 and 'error' in r.stderr and not (work / 'bad.state').exists(), (r.returncode, r.stderr); inv['invalidSpec'] = {'exit': r.returncode, 'message': r.stderr.strip()[:120]}
        r = run([x / 'mwcli.exe', work / 'no such.json', 10, 1, work / 'bad.state', 64]); assert r.returncode == 2 and not (work / 'bad.state').exists(), (r.returncode, r.stderr); inv['unreadableSpec'] = {'exit': r.returncode}
        r = run([x / 'mwcli.exe', '--study', x / 'studies/known-akq-river.emfix.json', work / 'opt.json', 'nonsense=1', 'quiet=1']); assert r.returncode == 2 and 'unknown option' in r.stderr and not (work / 'opt.json').exists(), (r.returncode, r.stderr); inv['unknownStudyOption'] = {'exit': r.returncode, 'message': r.stderr.strip()[:120]}
        r = run([x / 'mwcli.exe', '--study', x / 'studies/known-akq-river.emfix.json', work / 'opt.json', 'seeds=0', 'quiet=1']); assert r.returncode == 1 and 'seeds' in r.stderr and not (work / 'opt.json').exists(), (r.returncode, r.stderr); inv['invalidStudyOptionValue'] = {'exit': r.returncode, 'message': r.stderr.strip()[:120]}
        r = run([x / 'mwcli.exe', '--selftest57']); assert r.returncode == 2, r.returncode; inv['selftestWithoutArguments'] = {'exit': r.returncode}
        s57['invalidConfigurations'] = inv
        smoke['checks57'] = s57
        # ---- 5.7.1, through the SHIPPED executables ----
        t571 = time.time(); r = run([x / 'mwcli.exe', '--selftest571', x / 'studies', work / 'st571', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 24 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-1500:])
        rep571 = json.loads((work / 'st571/selftest571.json').read_text()); assert all(c['status'] == 'passed' and c['exercised'] for c in rep571['checks'])
        ev = {c['section'] + ' ' + c['id']: c['evidence'] for c in rep571['checks']}
        r2 = run([x / 'mwcli.exe', '--selftest571', x / 'studies', work / 'st571-fault', 'checkpoint'], env={**env, 'EM_TEST_SAVE_FAULT': 'create'})   # nothing can be saved: nothing may pass
        bad571 = json.loads((work / 'st571-fault/selftest571.json').read_text()); assert r2.returncode == 1 and bad571['passed'] == 0 and bad571['failed'] + bad571['untested'] == len(bad571['checks']), (r2.returncode, bad571['passed'])
        smoke['checks571'] = {'selftest571': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'platform': rep571.get('platform'), 'seconds': round(time.time() - t571, 1), 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep571['checks']]},
                              'whiteSpaceAccepted': ev['checkpoint A']['manifestUsed'] == 'manifest.json' and ev['checkpoint A']['finalStateEqualsReference'],
                              'alteredDataFallsBackToThePreviousGeneration': ev['checkpoint B1']['fallbackGenerationUsed'] and ev['checkpoint B1']['finalStateEqualsReference'],
                              'bothManifestsDamagedRefusedWithExit': ev['checkpoint B2']['engineExitCode'],
                              'previousGenerationKeptIntactByAKilledFirstCommit': ev['checkpoint E2']['previousGenerationKeptIntact'],
                              'memoryStop': {'stoppedByProcessMemory': ev['memory A']['stoppedByProcessMemory'], 'budgetMiB': ev['memory A']['processMemoryBudgetMiB'], 'peakRssMiB': ev['memory A']['processPeakRssMiB'], 'stoppedPoint': ev['memory A']['stoppedPoint'],
                                             'resumedEqualsControl': ev['memory B']['finalStateEqualsReference'], 'controlStoppedByProcessMemory': ev['memory E']['stoppedByProcessMemory']},
                              'failureReporting': {'withEverySaveFailing': {'exit': r2.returncode, 'passed': bad571['passed'], 'failed': bad571['failed'], 'untested': bad571['untested']}}}
        # ---- 5.8, through the SHIPPED executables ----
        t58 = time.time(); r = run([x / 'mwcli.exe', '--selftest58', x / 'studies', work / 'st58', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 33 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-1500:])
        rep58 = json.loads((work / 'st58/selftest58.json').read_text()); assert all(c['status'] == 'passed' for c in rep58['checks'])
        s58 = {'selftest58': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t58, 1), 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep58['checks']]}}
        # the reference responses recorded by the Linux build: the shipped program must give the same bits
        rdir = x / 'validation/5.8/windows/response'; gold58 = json.loads((rdir / 'golden58.json').read_text()); same58 = 0; t0 = time.time()
        for c in gold58['cases']:
            st = work / (c['name'] + '.r58.state'); r = run([x / 'mwcli.exe', rdir / c['spec'], c['updates'], 1, st, c['memoryMiB']]); assert r.returncode == 0 and digest(st) == c['stateSha256'], (c['name'], r.stderr[-300:])
            # 5.9: the 5.8 references are the bits of the 5.8 evaluation streams, drawn on request
            r = run([x / 'mwcli.exe', '--response', rdir / c['spec'], st, x / 'validation/5.9/windows/response/request-58-streams.json', c['memoryMiB']]); assert r.returncode == 0, (c['name'], r.stderr[-300:])
            got = ['%d:%s:%s:%s' % (q['seat'], q['sampled']['gain']['gainBits'], q['exact']['gainBits'], q['exact']['bestResponseGainBits']) for q in json.loads(r.stdout)['seats']]
            assert got == c['seatBits'], ('5.8 reference response differs', c['name'], got, c['seatBits']); same58 += 1
        s58['referenceResponses'] = {'checked': len(gold58['cases']), 'identicalToThe58LinuxBuildWithThe58Streams': same58, 'recordedBy': gold58['recordedBy'], 'seconds': round(time.time() - t0, 1)}
        # a study budget above the limit: refused when it is configured, nothing written
        t0 = time.time(); r = run([x / 'mwcli.exe', '--study', x / 'studies/known-akq-river.emfix.json', work / 'over.json', 'quiet=1', 'seeds=1', 'budgets=1000,10000001', 'trainingStreams=5.10', 'checkpoint=' + str(work / 'over-ck')])
        assert r.returncode == 1 and '10 million iteration limit' in r.stderr and 'Nothing was trained' in r.stderr and not (work / 'over.json').exists() and not (work / 'over-ck').exists(), (r.returncode, r.stderr[-300:])
        s58['overLimitBudget'] = {'exit': r.returncode, 'seconds': round(time.time() - t0, 2), 'resultWritten': False, 'checkpointCreated': False, 'message': r.stderr.strip()[:260]}
        smoke['checks58'] = s58
        # ---- 5.9, through the SHIPPED executables ----
        t59 = time.time(); r = run([x / 'mwcli.exe', '--selftest59', x / 'studies', work / 'st59', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 32 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-1500:])
        rep59 = json.loads((work / 'st59/selftest59.json').read_text()); assert all(c['status'] == 'passed' for c in rep59['checks'])
        s59 = {'selftest59': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t59, 1), 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep59['checks']]}}
        rdir = x / 'validation/5.9/windows/response'; gold59 = json.loads((rdir / 'golden59.json').read_text()); same59 = 0; t0 = time.time()
        for c in gold59['cases']:
            st = work / (c['name'] + '.r59.state'); r = run([x / 'mwcli.exe', rdir / c['spec'], c['updates'], 1, st, c['memoryMiB']]); assert r.returncode == 0 and digest(st) == c['stateSha256'], (c['name'], r.stderr[-300:])
            for request in (c['request'], c['parallelRequest']):
                r = run([x / 'mwcli.exe', '--response', rdir / c['spec'], st, rdir / request, c['memoryMiB']]); assert r.returncode == 0, (c['name'], r.stderr[-300:]); d59 = json.loads(r.stdout); S59 = d59['summary']
                got = ['%d:%s:%s:%s:%s' % (q['seat'], q['sampled']['gain']['gainBits'], q['sampled']['statistics']['sampleVarianceBits'], q['exact']['gainBits'], q['exact']['bestResponseGainBits']) for q in d59['seats']]
                sums = [S59['simultaneous']['bits']['sumOfResponseGainsLowerBound'], S59['simultaneous']['bits']['nashConvLowerBound'], S59['pooledIndependent']['bits']['sumOfResponseGainsLowerBound'], S59['pooledIndependent']['bits']['bestSubset']]
                assert got == c['seatBits'] and sums == c['summaryBits'], ('5.9 reference response differs', c['name'], request, got, sums)
                a59 = S59['againstExact']; assert a59['simultaneousHolds'] and a59['simultaneousNashConvBoundHolds'] and a59['pooledAllSeatsHolds'] and a59['pooledBestSubsetHolds'] and a59['seatBoundsHolding'] == a59['seatBoundsChecked'], (c['name'], a59)
            same59 += 1
        s59['referenceResponses'] = {'checked': len(gold59['cases']), 'identicalToTheLinuxBuild': same59, 'summaryBoundsIdentical': same59, 'parallelSeatsIdentical': same59, 'everyStatementHoldsAgainstExactValues': True, 'recordedBy': gold59['recordedBy'], 'seconds': round(time.time() - t0, 1)}
        # the desktop host: a refused study leaves no folder behind
        s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); prof = work / 'profile59'; prof.mkdir()
        host = subprocess.Popen((['wine'] if wine else []) + [str(executable('EightMax.exe')), '--no-browser', f'--port={port}'], env=dict(env, USERPROFILE=str(prof), HOME=env.get('HOME', str(prof)) if wine else str(prof)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=str(x))
        try:
            def call(path, body=None):
                rq = urllib.request.Request(f'http://127.0.0.1:{port}/api/' + path, data=None if body is None else json.dumps(body).encode(), headers={'X-EightMax': '1'} if body is not None else {})
                return json.loads(urllib.request.urlopen(rq, timeout=60).read())
            for _ in range(600):
                try: call('info'); break
                except Exception: time.sleep(0.05)
            fx59 = json.loads((x / 'studies/flop6-jack-small.emfix.json').read_text(encoding='utf-8-sig')); sdir = pathlib.Path(call('study/checkpoints')['directory'].replace('\\', '/')) if not wine else None
            def wait():
                for _ in range(6000):
                    s_ = call('study/status')
                    if not s_['running']: return s_
                    time.sleep(0.02)
            t0 = time.time(); started = call('study/start', {'fixture': fx59, 'options': {'variants': 'baseline', 'seeds': [1, 2], 'budgets': [1000, 20000000], 'threads': 2, 'trainingStreams': '5.10'}}); stt = wait(); ms = round((time.time() - t0) * 1000)
            listed59 = call('study/checkpoints')['checkpoints']
            assert 'study budget too large' in (stt['error'] or '') and 'Nothing was trained' in stt['error'] and stt['refusedStudyFolder'] == 'removed' and stt['checkpointId'] is None and listed59 == [], stt
            if sdir is not None: assert not sdir.exists() or list(sdir.iterdir()) == [], list(sdir.iterdir())
            ok59 = call('study/start', {'fixture': fx59, 'options': {'variants': 'baseline', 'seeds': [1, 2], 'budgets': [1000, 4000], 'threads': 2, 'evaluationSamples': 256, 'qualitySamples': 64}}); st2 = wait(); done59 = call('study/result')
            assert not st2['error'] and done59['completion']['complete'] is True and st2['refusedStudyFolder'] is None and len(call('study/checkpoints')['checkpoints']) == 1, st2
            s59['refusedStudy'] = {'refusedAfterMilliseconds': ms, 'refusedStudyFolder': stt['refusedStudyFolder'], 'foldersLeft': 0, 'message': stt['error'][:200], 'ordinaryStudyAfterwardsComplete': True}
        finally:
            host.kill(); host.wait()
            if wine: subprocess.run(['wineserver', '-k'], capture_output=True)
        smoke['checks59'] = s59
        # ---- 5.10, through the SHIPPED executables ----
        t510 = time.time(); r = run([x / 'mwcli.exe', '--selftest510', x / 'studies', work / 'st510', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed', 0) >= 21 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-1500:])
        rep510 = json.loads((work / 'st510/selftest510.json').read_text()); assert all(c['status'] == 'passed' for c in rep510['checks'])
        s510 = {'selftest510': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t510, 1), 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep510['checks']]}}
        # the reference state of the experimental estimator (recorded by the Linux build), on 1 and 4 threads
        edir = x / 'validation/5.10/windows/estimator'; ref510 = json.loads((edir / 'reference.json').read_text()); T = ref510['threads']; th = {}
        for threads in (1, 4):
            st2 = work / ('rbes%d.state' % threads); r = run([x / 'mwcli.exe', edir / T['spec'], T['updates'], threads, st2, T['memoryMiB']], env={**env, 'EIGHTMAX_THREAD_CHOICE': 'fixed'}); assert r.returncode == 0, r.stderr[-300:]
            i510 = json.loads(r.stdout); assert digest(st2) == T['stateSha256'] and i510['threads'] == threads and i510['trainer']['algorithm'] == 'rbes-5.10-v1' and i510['trainer']['experimentalEstimator'] is True and i510['rows'] == T['rows'], (threads, i510['threads'], i510['trainer'])
            th[str(threads)] = {'threadsUsed': i510['threads'], 'wallSeconds': i510['wallSeconds'], 'identicalToTheLinuxReferenceState': True, 'sampledDeals': i510['trainingDeals']}
        s510['rbesReferenceState'] = {'spec': T['spec'], 'stateSha256': T['stateSha256'], 'algorithm': 'rbes-5.10-v1', 'threads': th}
        # the exact check of the estimator (every sampling outcome of the first deals against a full walk), through the shipped program
        E = ref510['exactCheck']; r = run([x / 'mwcli.exe', '--estimator-check', edir / E['spec'], E['updates'], E['deals']]); assert r.returncode == 0, r.stderr[-300:]; ck = json.loads(r.stdout)
        assert ck['passed'] is True and ck['estimator'] == 'rbes-5.10-v1' and ck['largestDifferenceOverScale'] <= ck['tolerance'] and ck['largestOutcomeProbabilityError'] < 1e-9 and ck['entriesCompared'] > 1000, ck
        s510['exactEstimatorCheck'] = {k: ck[k] for k in ('estimator', 'walk', 'players', 'deals', 'seatDeals', 'traversalOutcomesEnumerated', 'entriesCompared', 'largestDifferenceOverScale', 'largestProductionReferenceDifferenceOverScale', 'largestOutcomeProbabilityError', 'tolerance', 'passed')}
        # a state of one trainer is refused by the other; nothing is written
        dsp = edir / ref510['throughput'][0]['defaultSpec']; rsp = edir / ref510['throughput'][0]['rbesSpec']
        r = run([x / 'mwcli.exe', dsp, 5, 1, work / 'd510.state', 512]); assert r.returncode == 0, r.stderr[-300:]
        r = run([x / 'mwcli.exe', rsp, 5, 1, work / 'r510.state', 512]); assert r.returncode == 0, r.stderr[-300:]
        r1 = run([x / 'mwcli.exe', rsp, 5, 1, work / 'no1.state', 512, work / 'd510.state']); r2 = run([x / 'mwcli.exe', dsp, 5, 1, work / 'no2.state', 512, work / 'r510.state'])
        assert r1.returncode != 0 and 'default trainer' in r1.stderr and not (work / 'no1.state').exists() and r2.returncode != 0 and 'experimental training algorithm' in r2.stderr and not (work / 'no2.state').exists(), (r1.stderr[-300:], r2.stderr[-300:])
        r3 = run([x / 'mwcli.exe', rsp, 5, 1, work / 'r510b.state', 512, work / 'r510.state']); r4 = run([x / 'mwcli.exe', rsp, 10, 1, work / 'r510c.state', 512]); assert r3.returncode == 0 and r4.returncode == 0 and digest(work / 'r510b.state') == digest(work / 'r510c.state'), 'a continued rbes training must equal the uninterrupted one'
        s510['checkpointRules'] = {'defaultStateRefusedByRbes': True, 'rbesStateRefusedByDefault': True, 'nothingWritten': True, 'continuedEqualsUninterrupted': True, 'messageToTheDefault': r2.stderr.strip()[-200:]}
        smoke['checks510'] = s510
        # ---- 5.11, through the SHIPPED executables ----
        t511 = time.time(); r = run([x / 'mwcli.exe', '--selftest511', x / 'studies', work / 'st511', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 26, (r.returncode, r.stdout[-400:], r.stderr[-1200:])
        rep511 = json.loads((work / 'st511/selftest511.json').read_text()); assert all(c['status'] == 'passed' for c in rep511['checks'])
        s511 = {'selftest511': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t511, 1), 'studyDefaultStreams': rep511['studyDefaultStreams'], 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep511['checks']]}}
        # the philox64 reference state (recorded by the Linux build), on 1 and 4 threads
        sdir = x / 'validation/5.11/windows/streams'; ref511 = json.loads((sdir / 'reference.json').read_text()); T = ref511['threads']; th = {}
        for threads in (1, 4):
            st2 = work / ('wide%d.state' % threads); r = run([x / 'mwcli.exe', sdir / T['spec'], T['updates'], threads, st2, T['memoryMiB']], env={**env, 'EIGHTMAX_THREAD_CHOICE': 'fixed'}); assert r.returncode == 0, r.stderr[-300:]
            i511 = json.loads(r.stdout); assert digest(st2) == T['stateSha256'] and i511['threads'] == threads and i511['trainingStreams'] == ref511['algorithm'] and i511['rows'] == T['rows'], (threads, i511['threads'], i511.get('trainingStreams'))
            th[str(threads)] = {'threadsUsed': i511['threads'], 'wallSeconds': i511['wallSeconds'], 'identicalToTheLinuxReferenceState': True, 'sampledDeals': i511['trainingDeals']}
        s511['philox64ReferenceState'] = {'spec': T['spec'], 'stateSha256': T['stateSha256'], 'algorithm': ref511['algorithm'], 'threads': th}
        # a state continues only under the streams that trained it
        K = [t for t in ref511['throughput'] if not t['batch']][0]; lsp = sdir / K['streams510Spec']; wsp = sdir / K['philox64Spec']
        r = run([x / 'mwcli.exe', lsp, 500, 1, work / 'l511.state', 512]); assert r.returncode == 0, r.stderr[-300:]
        r = run([x / 'mwcli.exe', wsp, 500, 1, work / 'w511.state', 512]); assert r.returncode == 0, r.stderr[-300:]
        r1 = run([x / 'mwcli.exe', wsp, 5, 1, work / 'no3.state', 512, work / 'l511.state']); r2 = run([x / 'mwcli.exe', lsp, 5, 1, work / 'no4.state', 512, work / 'w511.state'])
        assert r1.returncode != 0 and '5.10 training streams' in r1.stderr and not (work / 'no3.state').exists() and r2.returncode != 0 and 'counter-based training streams' in r2.stderr and not (work / 'no4.state').exists(), (r1.stderr[-300:], r2.stderr[-300:])
        r3 = run([x / 'mwcli.exe', wsp, 500, 1, work / 'w511b.state', 512, work / 'w511.state']); r4 = run([x / 'mwcli.exe', wsp, 1000, 1, work / 'w511c.state', 512]); assert r3.returncode == 0 and r4.returncode == 0 and digest(work / 'w511b.state') == digest(work / 'w511c.state'), 'a continued philox64 training must equal the uninterrupted one'
        s511['checkpointRules'] = {'state510RefusedByPhilox64': True, 'philox64StateRefusedByThe510Streams': True, 'nothingWritten': True, 'continuedEqualsUninterrupted': True, 'messageToThe510Streams': r2.stderr.strip()[-220:]}
        # the update limit: kept by the 5.10 streams, absent for philox64
        t0 = time.time(); r5 = run([x / 'mwcli.exe', lsp, 10000001, 1, work / 'no5.state', 512]); assert r5.returncode == 2 and '10,000,000' in r5.stderr and not (work / 'no5.state').exists(), (r5.returncode, r5.stderr[-300:])
        r6 = run([x / 'mwcli.exe', wsp, 10000064, 1, work / 'big511.state', 512]); assert r6.returncode == 0, r6.stderr[-300:]; big = json.loads(r6.stdout)
        assert big['iterations'] == 10000064 and big['trainingDeals'] == 10000064 and big['maxUpdates'] == 140737488355327, big
        s511['updateLimit'] = {'streams510Refuse10000001Updates': True, 'philox64Updates': big['iterations'], 'philox64MaxUpdates': big['maxUpdates'], 'seconds': round(time.time() - t0, 1)}
        smoke['checks511'] = s511
        # ---- 5.12, through the SHIPPED executables ----
        t512 = time.time(); r = run([x / 'mwcli.exe', '--selftest512', x / 'studies', work / 'st512', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 8, (r.returncode, r.stdout[-400:], r.stderr[-1200:])
        rep512 = json.loads((work / 'st512/selftest512.json').read_text()); assert all(c['status'] == 'passed' for c in rep512['checks'])
        s512 = {'selftest512': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t512, 1), 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep512['checks']]}}
        # the two six-handed reference states (recorded by the Linux build), on 1 and 4 threads
        sdir = x / 'validation/5.12/windows/sixmax'; ref512 = json.loads((sdir / 'reference.json').read_text()); cases = {}
        for C in ref512['cases']:
            th = {}
            for threads in (1, 4):
                st2 = work / ('six-%s-%d.state' % (C['name'], threads)); r = run([x / 'mwcli.exe', sdir / C['spec'], C['updates'], threads, st2, C['memoryMiB']], env={**env, 'EIGHTMAX_THREAD_CHOICE': 'fixed'}); assert r.returncode == 0, r.stderr[-300:]
                i512 = json.loads(r.stdout); assert digest(st2) == C['stateSha256'] and i512['threads'] == threads and i512['trainingStreams'] == ref512['algorithm'] and i512['rows'] == C['rows'], (C['name'], threads, i512.get('rows'))
                th[str(threads)] = {'threadsUsed': i512['threads'], 'wallSeconds': i512['wallSeconds'], 'identicalToTheLinuxReferenceState': True, 'sampledDeals': i512['trainingDeals']}
            cases[C['name']] = {'spec': C['spec'], 'stateSha256': C['stateSha256'], 'threads': th}
        s512['sixMaxReferenceStates'] = cases
        # the library: the four lines of the Linux build, in the delivered page and in the page compiled into EightMax.exe
        page512 = (x / 'EightMax-Offline.html').read_text(encoding='utf-8'); exe = (x / 'EightMax.exe').read_bytes(); a = exe.index(b'<!DOCTYPE html>'); native512 = exe[a:exe.index(b'\0', a)].decode('utf-8'); lib = {}
        for n, want in ref512['library'].items():
            for label, text in (('file', page512), ('executable', native512)):
                m = re.findall(re.escape(n) + r' = \{[^\n]+\};', text); assert len(m) == 1 and hashlib.sha256(m[0].encode('utf-8')).hexdigest() == want['sha256'], (n, label, len(m))
            lib[n] = want['sha256']
        needles = ['id="table-size"', 'data-table="8"', 'data-table="6"', 'id="table-label"', 'function setTable('] + ['"id":"%s"' % f for f in ref512['fixtures6max']]
        assert all(s in page512 and s in native512 for s in needles), [s for s in needles if s not in page512 or s not in native512]
        s512['library'] = {'linesIdenticalInTheFileAndInTheExecutable': lib, 'switchAndSixMaxStudiesInBoth': True, 'studyFixtures6max': ref512['fixtures6max']}
        # a decision study of a six-handed fixture through the shipped executable
        r = run([x / 'mwcli.exe', '--study', x / 'studies/icm6-bb-call-small.emfix.json', work / 'six.json', 'quiet=1', 'seeds=2', 'budgets=2000,8000', 'checkpoint=off']); assert r.returncode == 0, r.stderr[-300:]
        six = json.loads((work / 'six.json').read_text()); b6 = six['variants'][0]['budgets'][-1]
        assert six['build'] == info['build'] and six['fixture']['id'] == 'icm6-bb-call-small' and six['completion']['complete'] is True and [a['label'] for a in b6['actions']] == ['Fold', 'Call 17.9'], six['completion']
        s512['study6max'] = {'fixture': six['fixture']['id'], 'complete': True, 'variants': len(six['variants']), 'trainingStreams': six['run']['trainingStreams']['streams'], 'legalActions': [a['label'] for a in b6['actions']], 'verdictAtTheLastBudget': b6['verdict']}
        smoke['checks512'] = s512
        # ---- 5.13, through the SHIPPED executables ----
        t513 = time.time(); r = run([x / 'mwcli.exe', '--selftest513', x / 'studies', work / 'st513', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 14, (r.returncode, r.stdout[-400:], r.stderr[-1200:])
        rep513 = json.loads((work / 'st513/selftest513.json').read_text()); assert all(c['status'] == 'passed' for c in rep513['checks'])
        s513 = {'selftest513': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t513, 1), 'payoffModel': rep513['payoffModel'], 'checks': [c['section'] + ' ' + c['id'] + ': ' + c['name'] for c in rep513['checks']]}}
        tdir = x / 'validation/5.13/windows/satellite'; ref513 = json.loads((tdir / 'reference.json').read_text()); vals = {}
        for v in ref513['values']:
            r = run([x / 'mwcli.exe', '--satfield', tdir / v['request']]); assert r.returncode == 0, r.stderr[-300:]; got = json.loads(r.stdout); assert got['bits'] == v['bits'] and got['model'] == ref513['payoffModel'], (v['request'], got['bits'], v['bits'])
            vals[v['request']] = {'values': got['values'], 'bitsIdenticalToTheLinuxBuild': True}
        s513['satfieldValues'] = vals; cases = {}
        for C in ref513['cases']:
            th = {}
            for threads in (1, 4):
                st2 = work / ('sat-%s-%d.state' % (C['name'], threads)); r = run([x / 'mwcli.exe', tdir / C['spec'], C['updates'], threads, st2, C['memoryMiB']], env={**env, 'EIGHTMAX_THREAD_CHOICE': 'fixed'}); assert r.returncode == 0, r.stderr[-300:]
                i513 = json.loads(r.stdout); assert digest(st2) == C['stateSha256'] and i513['threads'] == threads and i513.get('payoffModel', '') == C['payoffModel'] and i513['rows'] == C['rows'], (C['name'], threads)
                th[str(threads)] = {'threadsUsed': i513['threads'], 'wallSeconds': i513['wallSeconds'], 'identicalToTheLinuxReferenceState': True, 'sampledDeals': i513['trainingDeals']}
            cases[C['name']] = {'spec': C['spec'], 'stateSha256': C['stateSha256'], 'payoffModel': C['payoffModel'] or 'ordinary ICM with equal prizes', 'threads': th}
        s513['satelliteReferenceStates'] = cases
        # a satellite-field state is not continued by the ordinary ICM, and nothing is written
        fs_, os_ = [tdir / c['spec'] for c in ref513['cases']]
        r1 = run([x / 'mwcli.exe', os_, 5, 1, work / 'no513.state', 512, work / 'sat-satfield-bb-call-1.state'])
        assert r1.returncode != 0 and 'satellite-field payoff model' in r1.stderr and not (work / 'no513.state').exists(), r1.stderr[-300:]
        s513['checkpointRule'] = {'satelliteFieldStateRefusedByTheOrdinaryIcm': True, 'nothingWritten': True, 'message': r1.stderr.strip()[-200:]}
        r = run([x / 'mwcli.exe', '--study', x / 'studies/satfield-bb-call-small.emfix.json', work / 'sat.json', 'quiet=1', 'variants=baseline', 'seeds=2', 'budgets=2000,8000', 'checkpoint=off']); assert r.returncode == 0, r.stderr[-300:]
        sat = json.loads((work / 'sat.json').read_text()); bs = sat['variants'][0]['budgets'][-1]
        assert sat['build'] == info['build'] and sat['fixture']['id'] == 'satfield-bb-call-small' and sat['completion']['complete'] is True and [a['label'] for a in bs['actions']] == ['Fold', 'Call 17.9'], sat['completion']
        s513['studySatelliteField'] = {'fixture': sat['fixture']['id'], 'complete': True, 'legalActions': [a['label'] for a in bs['actions']], 'evUnit': sat['variants'][0]['utility']['unit'], 'verdictAtTheLastBudget': bs['verdict']}
        page513 = (x / 'EightMax-Offline.html').read_text(encoding='utf-8'); needles = ['id="sat-card"', 'function satelliteField(', 'satfield-5.13-v1', 'value="satfield"'] + ['"id":"%s"' % f for f in ('sat5-bubble-bb-call', 'satfield-bb-call', 'known-sat-akq-river', 'sat3-fold-aces')]
        assert all(n in page513 and n in native512 for n in needles), [n for n in needles if n not in page513 or n not in native512]
        s513['interface'] = {'satelliteCardAndFixturesInTheFileAndInTheExecutable': True}
        smoke['checks513'] = s513
        # ---- 5.14, through the SHIPPED executables ----
        t514 = time.time(); r = run([x / 'mwcli.exe', '--selftest514', x / 'studies', work / 'st514', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 7, (r.returncode, r.stdout[-400:], r.stderr[-400:])
        s514 = {'selftest514': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t514, 1)}}
        base514 = json.loads((x / 'studies/flop3-kings-small.emfix.json').read_text(encoding='utf-8-sig'))['variants'][0]['nativeSpec']; pr = {}
        for alg in ['nrp-5.14-v1', 'nrpc-5.14-v1']:
            sp = work / (alg + '.json'); sp.write_text(json.dumps({**base514, 'pruning': alg})); r = run([x / 'mwcli.exe', sp, 20000, 1, work / (alg + '.state'), 512]); assert r.returncode == 0, r.stderr[-300:]; i514 = json.loads(r.stdout)['trainer']
            assert i514['pruning']['identifier'] == alg and i514['pruning']['skipped'] > 0 and i514['algorithm'].encode() in (work / (alg + '.state')).read_bytes()[:900]; pr[alg] = {'algorithmInTheStateHeader': i514['algorithm'], 'candidates': i514['pruning']['candidates'], 'skipped': i514['pruning']['skipped'], 'stateSha256': digest(work / (alg + '.state'))}
        sp = work / 'default514.json'; sp.write_text(json.dumps(base514)); r = run([x / 'mwcli.exe', sp, 5, 1, work / 'no514.state', 512, work / 'nrp-5.14-v1.state'])
        assert r.returncode != 0 and 'experimental training algorithm' in r.stderr and not (work / 'no514.state').exists(), r.stderr[-300:]
        s514['pruning'] = pr; s514['checkpointRule'] = {'prunedStateRefusedByTheDefaultTrainer': True, 'nothingWritten': True}
        r = run([x / 'eqtime.exe', '--build-id']); assert r.stdout.strip() == 'EightMaxBuild=' + info['build'], (r.stdout, r.stderr); eqs = {'buildId': r.stdout.strip()}
        for part in ['pruning', 'threads']:
            r = run([x / 'eqtime.exe', part, '--quick', '--jobs', '2', '--out', work / ('eq-' + part)]); assert r.returncode == 0, (part, r.stdout[-500:], r.stderr[-300:])
            sm = json.loads((work / ('eq-' + part) / 'summary.json').read_text()); assert sm['quick'] is True and sm['errors'] == 0 and sm['equalDealsCheck']['passed'] is True and sm['engineBuild'] == info['build'], sm['equalDealsCheck']
            eqs['quick-' + part] = {'rows': sm['rows'], 'equalDealsValuesIdenticalToTheLinuxBuild': '%d of %d' % (sm['equalDealsCheck']['identical'], sm['equalDealsCheck']['compared'])}
        s514['eqtime'] = eqs; smoke['checks514'] = s514
        # ---- 5.15, through the SHIPPED executables ----
        t515 = time.time(); r = run([x / 'mwcli.exe', '--selftest515', x / 'studies', work / 'st515', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 12 and st.get('build') == info['build'], (r.returncode, r.stdout[-400:], r.stderr[-300:])
        s515 = {'selftest515': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t515, 1)}}
        d515 = x / 'validation/5.15/windows/tournament'; ref515 = json.loads((d515 / 'reference.json').read_text()); bits = 0
        for v in ref515['values']:
            r = run([x / 'mwcli.exe', '--tour515', d515 / v['request']]); assert r.returncode == 0, r.stderr[-300:]; got = [b for o in json.loads(r.stdout)['outcomes'] for b in o['bits']]; assert got == v['bits'], (v['request'], got, v['bits']); bits += len(got)
        s515['model'] = {'payoffModel': ref515['payoffModel'], 'requests': len(ref515['values']), 'valuesWithTheBitsOfTheLinuxBuild': bits}; states = {}
        for c in ref515['cases']:
            for threads in (1, 3):
                stf = work / ('t515-%d.state' % threads); r = run([x / 'mwcli.exe', d515 / c['spec'], c['updates'], threads, stf, c['memoryMiB']]); assert r.returncode == 0, r.stderr[-300:]
                i515 = json.loads(r.stdout); assert i515['payoffModel'] == 'tour-5.15-v1' and i515['payoffKey'] == c['payoffKey'] and hashlib.sha256(stf.read_bytes()).hexdigest() == c['stateSha256'], (c['name'], threads)
            states[c['name']] = {'stateSha256': c['stateSha256'], 'threads': [1, 3], 'equalsTheLinuxBuild': True, 'payoffKey': c['payoffKey']}
        s515['referenceStates'] = states
        fx515 = json.loads((x / 'studies/pko6-bb-call-small.emfix.json').read_text(encoding='utf-8-sig')); spm = work / 'pko515.json'; spp = work / 'plain515.json'; spm.write_text(json.dumps(fx515['variants'][0]['nativeSpec'])); spp.write_text(json.dumps(fx515['variants'][2]['nativeSpec']))
        r = run([x / 'mwcli.exe', spm, 2000, 1, work / 'pko515.state', 512]); assert r.returncode == 0 and b'"payoffModel":"tour-5.15-v1"' in (work / 'pko515.state').read_bytes()[:900], r.stderr[-300:]
        r = run([x / 'mwcli.exe', spp, 5, 1, work / 'no515.state', 512, work / 'pko515.state']); assert r.returncode != 0 and 'cannot be continued by a study without it' in r.stderr and not (work / 'no515.state').exists(), r.stderr[-300:]
        s515['checkpointRule'] = {'modelStateNamesTheModel': True, 'refusedByThePlainIcmStudy': True, 'nothingWritten': True}
        r = run([x / 'mwcli.exe', '--study', x / 'studies/fgs4-bubble-bb-call-small.emfix.json', work / 'fgs515.json', 'quiet=1', 'seeds=2', 'budgets=2000,8000', 'variants=baseline,plain-icm', 'checkpoint=off']); assert r.returncode == 0, (r.stdout[-300:], r.stderr[-300:])
        res515 = json.loads((work / 'fgs515.json').read_text()); s515['study'] = {'fixture': 'fgs4-bubble-bb-call-small', 'completion': res515.get('completion')}
        page515 = (x / 'EightMax-Offline.html').read_text(encoding='utf-8'); needles515 = ['function tour515(', 'tour-5.15-v1', 'id="rv-bounty"', '"id":"pko6-bb-call"', '"id":"fgs4-bubble-bb-call"']
        assert all(n in page515 for n in needles515), [n for n in needles515 if n not in page515]; s515['interface'] = {'modelAndFixturesInTheFile': True}
        smoke['checks515'] = s515
        # ---- 5.16, through the SHIPPED executables ----
        t516 = time.time(); r = run([x / 'mwcli.exe', '--selftest516', x / 'studies', work / 'st516', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('passed') == 6 and st.get('build') == info['build'], (r.returncode, st, r.stderr[-300:])
        s516 = {'selftest516': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t516, 1)}}
        d516 = x / 'validation/5.16/windows/grouping'; ref516 = json.loads((d516 / 'reference.json').read_text()); states = {}
        for c in ref516['cases']:
            for threads in (1, 3):
                stf = work / ('t516-%d.state' % threads); r = run([x / 'mwcli.exe', d516 / c['spec'], c['updates'], threads, stf, c['memoryMiB']]); assert r.returncode == 0, r.stderr[-300:]
                i516 = json.loads(r.stdout); assert i516['handGroups']['abstraction'] == 'ranked' and hashlib.sha256(stf.read_bytes()).hexdigest() == c['stateSha256'], (c['name'], threads)
            states[c['name']] = {'threads': [1, 3], 'stateSha256': c['stateSha256'], 'equalsTheLinuxBuild': True}
        s516['grouping'] = ref516['grouping']; s516['referenceStates'] = states
        b516 = json.loads((x / 'studies/flop3-kings.emfix.json').read_text(encoding='utf-8-sig'))['variants'][0]['nativeSpec']; rk516 = dict(b516, abstraction='ranked', groupKeys=dict(b516['groupKeys'], abstraction='ranked'))
        spr = work / 'ranked516.json'; spc = work / 'compact516.json'; spr.write_text(json.dumps(rk516)); spc.write_text(json.dumps(b516))
        r = run([x / 'mwcli.exe', spr, 2000, 1, work / 'ranked516.state', 512]); assert r.returncode == 0 and b'"grouping":"ranked-5.16-v1"' in (work / 'ranked516.state').read_bytes()[:900], r.stderr[-300:]
        r = run([x / 'mwcli.exe', spc, 5, 1, work / 'no516.state', 512, work / 'ranked516.state']); assert r.returncode != 0 and 'hand grouping this study does not use' in r.stderr and not (work / 'no516.state').exists(), r.stderr[-300:]
        s516['checkpointRule'] = {'rankedStateNamesTheGrouping': True, 'refusedByTheCompactStudy': True, 'nothingWritten': True}
        page516 = (x / 'EightMax-Offline.html').read_text(encoding='utf-8'); needles516 = ['ranked-5.16-v1', 'function rankedGroup(', "['ranked','Ranked (5.16)']"]
        assert all(n in page516 for n in needles516), [n for n in needles516 if n not in page516]; s516['interface'] = {'groupingInTheFile': True}
        smoke['checks516'] = s516
        # ---- 5.17, through the SHIPPED executables ----
        t517 = time.time(); d517 = x / 'validation/5.17/windows/brhu'; r = run([x / 'mwcli.exe', '--selftest517', d517, x / 'studies', work / 'st517', 'cpu']); st = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
        assert r.returncode == 0 and st.get('passed') == 7 and st.get('failed') == 0 and st.get('untested') == 0 and st.get('build') == info['build'], (r.returncode, st, r.stderr[-300:])
        s517 = {'selftest517cpu': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t517, 1)}}
        ref517 = json.loads((d517 / 'reference.json').read_text()); c517 = [c for c in ref517['cases'] if c['name'] == 'wr-turn-compact'][0]
        r = run([x / 'mwcli.exe', d517 / c517['spec'], c517['deals'], 1, work / 'b517.state', 2048]); assert r.returncode == 0 and hashlib.sha256((work / 'b517.state').read_bytes()).hexdigest() == c517['stateSha256'], r.stderr[-300:]
        rq517 = work / 'rq517.json'; rq517.write_text(json.dumps({'method': 'exact-hu', 'threads': 2, 'memoryMiB': 2048}))
        r = run([x / 'mwcli.exe', '--gain', d517 / c517['spec'], work / 'b517.state', rq517, 2048]); assert r.returncode == 0, r.stderr[-300:]; g517 = json.loads(r.stdout)
        assert g517['algorithm'] == ref517['algorithm'] == 'brhu-5.17-v1' and g517['nashConvBits'] == c517['nashConvBits'] and [s['gainBits'] for s in g517['seats']] == [s['gainBits'] for s in c517['seats']], (g517['nashConvBits'], c517['nashConvBits'])
        s517['wholeRangeTurn'] = {'case': c517['name'], 'handsASeat': 1128, 'stateOfTheLinuxBuild': True, 'nashConvBits': g517['nashConvBits'], 'bitsOfTheLinuxBuild': True}
        r = run([x / 'mwcli.exe', '--opencl-info']); assert r.returncode == 0, r.stderr[-300:]; o517 = json.loads(r.stdout); s517['openclHere'] = {'usable': o517.get('usable'), 'why': o517.get('why'), 'chosenIsGpu': o517.get('chosenIsGpu')}
        smoke['checks517'] = s517
        # ---- 5.18, through the SHIPPED executables ----
        t518 = time.time(); r = run([x / 'mwcli.exe', '--selftest518', x / 'validation/5.18/windows/offtree', work / 'st518', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1])
        assert r.returncode == 0 and st['failed'] == 0 and st['untested'] == 0 and st['passed'] == 8, (r.returncode, r.stdout[-300:], r.stderr[-300:])
        smoke['checks518'] = {'selftest518': {'passed': st['passed'], 'failed': st['failed'], 'untested': st['untested'], 'build': st['build'], 'seconds': round(time.time() - t518, 1)}}
        # ---- 5.19: the shipped interface carries the chart library of the model ----
        page = (x / 'EightMax-Offline.html').read_text(encoding='utf-8', errors='replace'); lib = (x / 'source/web/lib_deeplib519.js').read_text()
        assert 'EM.DEEP_LIB519' in page and 'pf-5.19-v1' in page and 'pf-5.19-v1' in lib and 'Unknown preflop model' in (x / 'source/web/lib_deep.js').read_text()
        smoke['checks519'] = {'interfaceFileCarriesTheChartLibrary': True, 'model': 'pf-5.19-v1', 'libraryBytes': len(lib)}
        # ---- 5.20: the cash self-test through the SHIPPED mwcli.exe; the cash chart library in the interface ----
        t520 = time.time(); r = run([x / 'mwcli.exe', '--selftest520', x / 'validation/5.20/windows/cash', work / 'st520', 'all']); st = json.loads(r.stdout.strip().splitlines()[-1])
        assert r.returncode == 0 and st['failed'] == 0 and st['passed'] >= 100, (r.returncode, r.stdout[-300:], r.stderr[-300:])
        lib20 = (x / 'source/web/lib_deeplib520.js').read_text()
        assert 'EM.DEEP_LIB520' in page and 'cash-5.20-v1' in page and 'cash-5.20-v1' in lib20 and 'cash-5.20-v1' in (x / 'source/web/lib_deep.js').read_text()
        smoke['checks520'] = {'selftest520': {'passed': st['passed'], 'failed': st['failed'], 'build': st['build'], 'seconds': round(time.time() - t520, 1)}, 'interfaceFileCarriesTheCashLibrary': True, 'model': 'cash-5.20-v1', 'libraryBytes': len(lib20)}
        # ---- 5.21: the fixes in the SHIPPED interface; /api/check64 through the SHIPPED EightMax.exe ----
        assert 'EM.hostStudyId=function' in page and 'function exportForHost(engine)' in page and 'g.exportForHost(init.engine)' in page
        assert 'id="rv-compact-warning"' in page and "fast:[1,48,'detailed',1000]" in page and "fast:[1,48,'compact',1000]" not in page
        smoke['checks521'] = {'interfaceCarriesTheImportFix': True, 'interfaceCarriesTheCompactWarningAndFastPreset': True}
        # ---- 5.22: the trainer (item 1), the long-run self-check (item 2), six-max names (item 3), through the SHIPPED programs ----
        d22 = x / 'validation/5.22/windows'; ref = json.loads((d22 / 'data522.json').read_text()); got = {}
        for k in ['rbes', 'default']:
            f = work / ('ref522-' + k + '.state'); r = run([x / 'mwcli.exe', d22 / (k + '.spec.json'), '400', '1', f, '256']); assert r.returncode == 0, (k, r.stderr[-300:])
            got[k] = digest(f); assert got[k] == ref['trainer']['states'][k]['sha256'], (k, got[k])
        for n in ['1', '4']:
            f = work / ('ref522-batch-' + n + '.state'); r = run([x / 'mwcli.exe', d22 / 'rbes-batch.spec.json', '100', n, f, '256']); assert r.returncode == 0, r.stderr[-300:]
            assert digest(f) == ref['trainer']['states']['rbesBatch1']['sha256'], ('batch', n)
        r = run([x / 'mwcli.exe', '--monitor', d22 / 'six-seat.spec.json', work / 'mon522', 'updates=200', 'first=200', 'threads=2', 'eval=sampled', 'samples=300', 'keep=last']); assert r.returncode == 0, r.stderr[-300:]
        names = [s['position'] for s in json.loads((work / 'mon522/analytics.json').read_text())['evaluations'][-1]['evaluation']['seats']]
        assert names == ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], names
        t522 = time.time(); r = run([x / 'eqtime.exe', 'rbes-long', '--quick', '--jobs', '2', '--out', work / 'rq522']); sm = json.loads((work / 'rq522/summary.json').read_text())
        assert r.returncode == 0 and sm['selfCheck']['passed'] and sm['selfCheck']['identical'] == 12 and sm['errors'] == 0 and sm['engineBuild'] == info['build'], (r.returncode, sm.get('selfCheck'))
        assert 'const POSITION_NAMES = Object.freeze({' in page and "6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']" in page and 'EM.chooseTrainer=function' in page and 'id="rv-trainer"' in page
        smoke['checks522'] = {'referenceStates': got, 'frozenRbesBatchOneStateFor1And4Threads': True, 'sixSeatNamesInTheExportedReport': names,
                              'rbesLongQuickSelfCheck': {'identical': sm['selfCheck']['identical'], 'compared': sm['selfCheck']['compared'], 'seconds': round(time.time() - t522, 1)},
                              'interfaceCarriesThePositionTableAndTheTrainerRule': True}
        # ---- 5.23: --memory523 through the SHIPPED mwcli.exe: the Linux states of measurement B, and G1 against --monitor ----
        d23 = x / 'validation/5.23/windows'; ref23 = json.loads((d23 / 'data523.json').read_text()); got23 = {}
        for k in ['turn8-all-default', 'turn8-all-rbes', 'river8-all-default', 'river8-all-rbes']:
            spec = x / 'source/tools/kit523/specs' / (k + '.json'); f = work / ('mem523-' + k + '.state'); res = work / ('mem523-' + k + '.json'); mon = work / ('mon523-' + k)
            r = run([x / 'mwcli.exe', '--memory523', spec, res, 'memory=48', 'threads=1', 'seconds=3600', 'save=' + str(f)]); assert r.returncode == 0, (k, r.stderr[-300:])
            got23[k] = digest(f); assert got23[k] == ref23['states'][k]['sha256'], (k, got23[k])
            r = run([x / 'mwcli.exe', '--monitor', spec, mon, 'updates=10000000', 'seconds=3600', 'threads=1', 'memory=48', 'eval=none', 'keep=last']); assert r.returncode == 0, (k, r.stderr[-300:])
            a = json.loads((mon / 'analytics.json').read_text()); ck = mon / a['finalCheckpoint'].replace('\\', '/').split('/')[-1]
            assert digest(ck) == got23[k], ('G1', k)
        smoke['checks523'] = {'memory523States': got23, 'g1MonitorSameState': True}
        # ---- 5.24: the Automatic study at 2,048 MiB (rbes) through the SHIPPED mwcli.exe; the constant in the interface; the Defender check ----
        ref24 = json.loads((x / 'validation/5.24/windows/data524.json').read_text()); st24 = ref24['state']; got24 = {}
        assert ref24['trainer'] == 'rbes' and st24['memoryMiB'] == 2048 and st24['updates'] == 40
        for th in ['1', '4']:
            f = work / ('auto2048-t' + th + '.state'); r = run([x / 'mwcli.exe', x / st24['spec'], str(st24['updates']), th, f, str(st24['memoryMiB'])]); assert r.returncode == 0, (th, r.stderr[-300:])
            got24['threads' + th] = digest(f); assert got24['threads' + th] == st24['sha256'], (th, got24['threads' + th])
        assert 'EM.RBES_AUTO_MAX_BUDGET_MIB=2048;' in page and 'EM.RBES_AUTO_MAX_BUDGET_MIB=1536;' not in page
        pw = shutil.which('pwsh') or shutil.which('powershell')
        if pw:
            r = subprocess.run([pw, '-NoProfile', '-NonInteractive', '-File', str(x / 'source/tools/allow_defender524.ps1'), '-CheckOnly', '-Root', str(x)], capture_output=True, text=True)
            assert r.returncode == 0 and '4 of 4 programs match SHA256SUMS.txt' in r.stdout, (r.returncode, r.stdout[-500:], r.stderr[-300:])
            defender = {'ran': True, 'exit': 0, 'line': '4 of 4 programs match SHA256SUMS.txt', 'with': pw}
        else:
            defender = {'ran': False, 'why': 'no PowerShell on this machine'}
        smoke['checks524'] = {'auto2048RbesStates': got24, 'recorded': st24['sha256'], 'interfaceCarriesTheBudget2048': True, 'allowDefenderCheckOnly': defender}
        # ---- 5.25: BB in the First in row of the SHIPPED interface; the files of item 6 in the extracted folder ----
        assert 'id="dp-first-bb" disabled aria-disabled="true" title="BB wins if everyone folds"' in page and 'id="dp-first-bb-note">BB wins if everyone folds</span>' in page
        assert (x / 'WINDOWS-CI-5.24.md').exists() and 'wdsi/filesubmission' in (x / 'DEFENDER-REPORT-5.25.md').read_text()
        smoke['checks525'] = {'interfaceShowsBbDisabledInFirstIn': True, 'windowsCi524AndDefenderReportInTheFolder': True}
        # ---- 5.26: estShare3 in the SHIPPED interface; the chart libraries keep their bytes; the PC kit ----
        assert 'function estShare3(id, reach)' in page and 'estShare, estShare3, setSolved' in page
        libs = {'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65',
                'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'}
        for f, h in libs.items(): assert digest(x / 'source/web' / f) == h, f
        for f in ['Run 5.26 preflop fit on this PC.bat', 'source/tools/pf526.js', 'source/tools/pc526.js', 'source/tools/kit526/run.ps1', 'source/tools/kit526/flops-check.json', 'source/tools/kit526/benchmark-compare.json', 'plan-5.26.json', 'CONVERGENCE-5.26.md', 'WINDOWS-CI-5.25.md']:
            assert (x / f).exists(), f
        assert '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3' in (x / 'source/tools/kit526/run.ps1').read_text()
        smoke['checks526'] = {'interfaceCarriesEstShare3': True, 'chartLibrariesKeepTheir525Bytes': True, 'pcKitComplete': True}
        # ---- 5.27: potInputs and cash-5.27-sl-v1 in the SHIPPED interface; item 16 through the SHIPPED mwcli; the PC kit ----
        assert 'spec.potInputs={prior:rules.prior.slice()' in page and "const MODEL27SL = 'cash-5.27-sl-v1'" in page
        i16 = x / 'validation/5.27/windows/i16'; w16 = pathlib.Path(tempfile.mkdtemp(prefix='em527-i16-'))
        try:
            ro = run([x / 'mwcli.exe', i16 / 'old.json', 20, 1, w16 / 'old.state', 1024]); rn = run([x / 'mwcli.exe', i16 / 'new.json', 20, 1, w16 / 'new.state', 1024])
            assert ro.returncode == 1 and 'the earlier contributions are not in the spec (written before 5.27)' in (ro.stdout + ro.stderr) and not (w16 / 'old.state').exists(), (ro.returncode, ro.stderr[-300:])
            assert rn.returncode == 0 and (w16 / 'new.state').exists(), (rn.returncode, rn.stderr[-300:])
        finally: shutil.rmtree(w16, ignore_errors=True)
        for f in ['Run 5.27 cash checks on this PC.bat', 'source/tools/pf527.js', 'source/tools/pc527.js', 'source/tools/hu527.js', 'source/tools/kit527/run.ps1', 'source/tools/kit527/refs.json', 'source/tools/kit527/flops.json',
                  'validation/5.27/c14/rghuflop-rungs.sh', 'plan-5.27.json', 'CONVERGENCE-5.27.md', 'WINDOWS-CI-5.26.md', 'Run 5.11 to 5.27 validation.bat']:
            assert (x / f).exists(), f
        assert '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3' in (x / 'source/tools/kit527/run.ps1').read_text()
        smoke['checks527'] = {'interfaceWritesPotInputsAndCarriesSlModel': True, 'mwcliRefusesTheOldItem16SpecAndTrainsTheNew': True, 'chartLibrariesKeepTheirBytes': True, 'pcKitComplete': True}
        # ---- 5.28: the trainer rule, the per-type cash model and its library in the SHIPPED interface; libraries keep their bytes; the raked flop rbes study through the SHIPPED mwcli; the thread limit ----
        assert "EM.TRAINER_RULE='trainer-rule-5.28-v1'" in page and "const MODEL28PT = 'cash-5.28-pt-v1'" in page and 'EM.DEEP_LIB528 = ' in page
        shown = re.search(r"const CASH_SHOWN_FIRST = '(528|520)';", page); assert shown, 'CASH_SHOWN_FIRST'
        libs28 = dict(libs); libs28['lib_deeplib528.js'] = LIB528_SHA
        for f, h in libs28.items(): assert digest(x / 'source/web' / f) == h, f
        rf = x / 'validation/5.28/windows/rf'; wrf = pathlib.Path(tempfile.mkdtemp(prefix='em528-rf-'))
        try:
            rr = run([x / 'mwcli.exe', rf / 'rbes.json', 20000, 1, wrf / 'rf.state', 512])
            assert rr.returncode == 0 and (wrf / 'rf.state').exists(), (rr.returncode, rr.stderr[-300:])
            rfState = digest(wrf / 'rf.state')
        finally: shutil.rmtree(wrf, ignore_errors=True)
        for f in ['plan-5.28.json', 'CONVERGENCE-5.28.md', 'WINDOWS-CI-5.27.md', 'Run 5.11 to 5.28 validation.bat', 'source/tools/threadlimit-lib.ps1', 'source/tools/threadlimit.ps1',
                  'source/tools/validate_windows528.ps1', 'source/tools/gen_deep528.js', 'validation/5.28/c3/h3-result.json']:
            assert (x / f).exists(), f
        assert 'Set-EightMaxThreadLimit $Threads' in (x / 'source/tools/kit527/run.ps1').read_text()
        smoke['checks528'] = {'interfaceCarriesTrainerRuleAndPtModelAndLib528': True, 'cashLibraryShownFirst': shown.group(1), 'chartLibrariesKeepTheirBytes': True,
                              'rakedFlopRbesStudyTrains': {'updates': 20000, 'memoryMiB': 512, 'stateSha256': rfState}, 'threadLimitFilesPresent': True}
        # ---- 5.29: pf-5.29-3w-v1 in the SHIPPED interface and no library 5.29; the libraries keep their bytes; one three-way flop of the kit through the SHIPPED mwcli; the PC kit ----
        assert "const MODEL29 = 'pf-5.29-3w-v1'" in page and 'EM.DEEP_MODEL29 = MODEL29;' in page and 'EM.DEEP_LIB529' not in page
        assert not (x / 'source/web/lib_deeplib529.js').exists()
        libs29 = dict(libs28); libs29['lib_deeplib528.js'] = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928'
        for f, h in libs29.items(): assert digest(x / 'source/web' / f) == h, f
        th = x / 'validation/5.29/windows/three'; w3 = pathlib.Path(tempfile.mkdtemp(prefix='em529-three-'))
        try:
            rt = run([x / 'mwcli.exe', th / 'spec.json', 2000, 1, w3 / 'three.state', 512], env=dict(env, EIGHTMAX_THREAD_CHOICE='fixed'))
            assert rt.returncode == 0 and (w3 / 'three.state').exists() and '"trainingDeals":64000' in rt.stdout, (rt.returncode, rt.stderr[-300:])
            re3 = run([x / 'mwcli.exe', '--ev', th / 'spec.json', w3 / 'three.state', th / 'req.json', 512]); ev3 = json.loads(re3.stdout)
            assert re3.returncode == 0 and ev3['status'] == 'completed' and len(ev3['hands']) == 4 and all(isinstance(h['mixed'], (int, float)) for h in ev3['hands']), (re3.returncode, re3.stderr[-300:])
            threeState = digest(w3 / 'three.state')
            # amendment 1: per-deal action streams; the state trained on 2 threads is the state trained on 1
            assert json.loads((th / 'spec.json').read_text())['actionStreams'] == 'deal'
            r2 = run([x / 'mwcli.exe', th / 'spec.json', 2000, 2, w3 / 'three2.state', 512], env=dict(env, EIGHTMAX_THREAD_CHOICE='fixed'))
            assert r2.returncode == 0 and digest(w3 / 'three2.state') == threeState, (r2.returncode, r2.stderr[-300:])
        finally: shutil.rmtree(w3, ignore_errors=True)
        am29 = json.loads((x / 'plan-5.29.json').read_text())['amendments']; assert len(am29) == 1 and am29[0]['change'].startswith('100,000,000 sampled deals a flop')
        for f in ['plan-5.29.json', 'CONVERGENCE-5.29.md', 'WINDOWS-CI-5.28.md', 'Run 5.11 to 5.29 validation.bat', 'Run 5.29 three-way check on this PC.bat', 'source/tools/validate_windows529.ps1',
                  'source/tools/pf529.js', 'source/tools/pc529.js', 'source/tools/kit529/run.ps1', 'source/tools/kit529/flops.json', 'validation/5.29/pipeline/three-report-5.29.json']:
            assert (x / f).exists(), f
        k529 = (x / 'source/tools/kit529/run.ps1').read_text(); assert '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3' in k529 and 'Set-EightMaxThreadLimit $Threads' in k529
        fl529 = json.loads((x / 'source/tools/kit529/flops.json').read_text()); assert fl529['seed'] == 5290001 and len({f['text'] for f in fl529['flops']}) == 64
        smoke['checks529'] = {'interfaceCarriesPf529ModelAndNoLibrary529': True, 'chartLibrariesKeepTheirBytes': True,
                              'threeWayFlopTrainsAndGivesValues': {'updates': 2000, 'deals': 64000, 'memoryMiB': 512, 'stateSha256': threeState, 'hands': len(ev3['hands']), 'sameStateOn1And2Threads': True}, 'planAmendment1': True, 'pcKitComplete': True}
        # ---- 5.30: values only (no library, chart model or value of 5.30 in the SHIPPED interface; the libraries keep their bytes); the fixed flop set; the 5.29 kit unchanged ----
        assert 'EM.DEEP_LIB530' not in page and 'set-5.30-v1' not in page and 'flopset-5.30-v1' not in page and not (x / 'source/web/lib_deeplib530.js').exists()
        assert sorted(p.name for p in (x / 'source/web').glob('lib_deeplib*.js')) == sorted([*libs29, 'lib_deeplib531.js', 'lib_deeplib535.js'])   # 5.33: its library of pf-5.31-fs-v1; 5.35: that of pf-5.31-fs-v1-r2
        assert digest(x / 'source/web/lib_deeplib531.js') == LIB531_SHA
        for f, h in libs29.items(): assert digest(x / 'source/web' / f) == h, f
        fs30 = json.loads((x / 'source/tools/kit530/flopset.json').read_text()); ref164 = set(json.loads((x / 'source/tools/kit526/flops-check.json').read_text())['flops'])
        assert fs30['method'] == 'flopset-5.30-v1' and fs30['K'] == 64 and fs30['criterionMet'] is False and len(fs30['sets']) == 2 and len(ref164) == 164
        seen30 = set()
        for st in fs30['sets']:
            texts = [f['text'] for f in st['flops']]; assert len(texts) == 64 and len(set(texts)) == 64 and not (set(texts) & ref164) and not (set(texts) & seen30), st['set']
            assert sum(f['weight'] for f in st['flops']) == 22100 and all(f['weight'] == int(f['weight']) and f['weight'] > 0 for f in st['flops']); seen30 |= set(texts)
        kit29 = {'source/tools/kit529/flops.json': '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727', 'source/tools/kit529/run.ps1': '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee',
                 'source/tools/pc529.js': '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4', 'source/tools/pf529.js': '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b',
                 'Run 5.29 three-way check on this PC.bat': '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e'}
        for f, h in kit29.items(): assert digest(x / f) == h, f
        assert json.loads((x / 'plan-5.30.json').read_text())['amendments'] == []
        for f in ['plan-5.30.json', 'CONVERGENCE-5.30.md', 'WINDOWS-CI-5.29.md', 'PC-RESULTS-CHECK-5.30.md', 'Run 5.11 to 5.30 validation.bat', 'source/tools/validate_windows530.ps1', 'source/tools/pf530.js',
                  'source/tools/kit530/flopset.json', 'validation/5.30/item10/item10.json', 'validation/5.30/item10/check-P10.json', 'validation/5.30/item11/bench.json', 'validation/5.30/item11/bias.json', 'validation/5.30/item11/flop-results.tar.gz', 'validation/5.30/baseline-5.29.txt']:
            assert (x / f).exists(), f
        assert json.loads((x / 'validation/5.30/item10/check-P10.json').read_text())['pass'] is True
        bench30 = json.loads((x / 'validation/5.30/item11/bench.json').read_text()); assert bench30['p11']['pass'] is True and bench30['verdict'] in ('PASS', 'FAIL')
        assert (x / 'EXTENSION-PROPOSAL-5.30.md').exists() == (bench30['verdict'] == 'PASS')
        smoke['checks530'] = {'interfaceCarriesNoLibraryModelOrValueOf530': True, 'chartLibrariesKeepTheirBytes': True, 'flopSetShipped': {'K': fs30['K'], 'sets': 2, 'criterionMet': fs30['criterionMet']},
                              'kit529Unchanged': True, 'planWithoutAmendment': True, 'item11Verdict': bench30['verdict'], 'extensionProposalOnlyIfItem11Passes': True}
        # ---- 5.31: values only (no library, chart model or value of 5.31 in the SHIPPED interface); the stratified flop set; flopset-5.30-v1, pf530.js and the 5.29 kit unchanged ----
        assert 'flopset-5.31-v1' not in page   # 5.33: EM.DEEP_LIB531 and pf-5.31-fs-v1 are the chart of 5.33 (checked below)
        fs31 = json.loads((x / 'source/tools/kit531/flopset.json').read_text())
        assert fs31['method'] == 'flopset-5.31-v1' and fs31['K'] == 64 and fs31['totalWeight'] == 22100 and len(fs31['sets']) == 2
        alloc31 = {'paired': 11, 'monotone': 3, 'two-tone': 30, 'rainbow': 20}; raw31 = {'paired': 3796, 'monotone': 1144, 'two-tone': 10296, 'rainbow': 6864}
        assert fs31['allocation'] == alloc31
        def stratum31(t): return 'paired' if t['paired'] != 'Unpaired' else {'Monotone': 'monotone', 'Two-tone': 'two-tone'}.get(t['suits'], 'rainbow')
        seen31 = set()
        for st in fs31['sets']:
            texts = [f['text'] for f in st['flops']]; assert len(texts) == 64 and len(set(texts)) == 64 and not (set(texts) & ref164) and not (set(texts) & seen31), st['set']
            assert sum(f['weight'] for f in st['flops']) == 22100 and all(f['weight'] == int(f['weight']) and f['weight'] > 0 for f in st['flops']); seen31 |= set(texts)
            for s_, k_ in alloc31.items():
                fl_ = [f for f in st['flops'] if f['stratum'] == s_]; assert len(fl_) == k_ and sum(f['weight'] for f in fl_) == raw31[s_], (st['set'], s_)
            assert all(f['stratum'] == stratum31(f['tags']) for f in st['flops'])
        assert digest(x / 'source/tools/kit530/flopset.json') == '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe' and digest(x / 'source/tools/pf530.js') == '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4'
        assert json.loads((x / 'plan-5.31.json').read_text())['amendments'] == []
        for f in ['plan-5.31.json', 'CONVERGENCE-5.31.md', 'WINDOWS-CI-5.30.md', 'Run 5.11 to 5.31 validation.bat', 'source/tools/validate_windows531.ps1', 'source/tools/pf531.js', 'source/tools/kit531/flopset.json',
                  'validation/5.31/item10/item10.json', 'validation/5.31/item10/check-P10.json', 'validation/5.31/item10/general.json', 'validation/5.31/item10/spotcheck-benchmark.json', 'validation/5.31/item10/spotcheck-generality.json',
                  'validation/5.31/item11/bench.json', 'validation/5.31/item11/bias.json', 'validation/5.31/item11/same530.json', 'validation/5.31/item11/decision.json', 'validation/5.31/item11/flop-results.tar.gz', 'validation/5.31/baseline-5.30.txt']:
            assert (x / f).exists(), f
        assert json.loads((x / 'validation/5.31/item10/check-P10.json').read_text())['pass'] is True
        bench31 = json.loads((x / 'validation/5.31/item11/bench.json').read_text()); assert bench31['p11']['pass'] is True and bench31['verdict'] in ('PASS', 'FAIL') and bench31['flopset'] == 'flopset-5.31-v1'
        dec31 = json.loads((x / 'validation/5.31/item11/decision.json').read_text()); assert dec31['retained'] in ('flopset-5.31-v1', 'flopset-5.30-v1')
        smoke['checks531'] = {'interfaceCarriesNoLibraryModelOrValueOf531': True, 'stratifiedFlopSetShipped': {'K': fs31['K'], 'sets': 2, 'allocation': alloc31, 'criterionMet': fs31['criterionMet']},
                              'flopset530AndPf530Unchanged': True, 'planWithoutAmendment': True, 'item4Verdict': bench31['verdict'], 'retained': dec31['retained']}
        # ---- 5.32: no chart (no library, chart model or value of 5.32 in the SHIPPED interface); flopset-5.32-v1; the two PC kits and their lock; the sets and kits of 5.29 to 5.31 unchanged ----
        assert 'EM.DEEP_LIB532' not in page and 'pf-5.32-3r-v1' not in page and not (x / 'source/web/lib_deeplib532.js').exists()   # 5.33: the library of 5.33 names flopset-5.32-v1
        fs32 = json.loads((x / 'source/tools/kit532/flopset.json').read_text())
        assert fs32['method'] == 'flopset-5.32-v1' and fs32['K'] == 64 and fs32['totalWeight'] == 22100 and len(fs32['sets']) == 2
        want32 = {t['texture'] + '/' + g['name']: (g['K'], g['rawWeight']) for t in fs32['strata'] for g in t['groups']}
        assert sum(k for k, _ in want32.values()) == 64 and sum(w for _, w in want32.values()) == 22100
        for t_, w_ in raw31.items(): assert sum(w for n, (_, w) in want32.items() if n.split('/')[0] == t_) == w_
        seen32 = set()
        for st in fs32['sets']:
            texts = [f['text'] for f in st['flops']]; assert len(texts) == 64 and len(set(texts)) == 64 and not (set(texts) & ref164) and not (set(texts) & seen32), st['set']
            assert sum(f['weight'] for f in st['flops']) == 22100 and all(f['weight'] == int(f['weight']) and f['weight'] > 0 for f in st['flops']); seen32 |= set(texts)
            for n_, (k_, w_) in want32.items():
                fl_ = [f for f in st['flops'] if f['stratum'] == n_]; assert len(fl_) == k_ and sum(f['weight'] for f in fl_) == w_, (st['set'], n_)
            assert all(f['texture'] == stratum31(f['tags']) and f['stratum'].split('/')[0] == f['texture'] for f in st['flops'])
        assert json.loads((x / 'plan-5.32.json').read_text())['amendments'] == []
        dec32 = json.loads((x / 'validation/5.32/item11/decision.json').read_text()); assert dec32['retained'] in ('flopset-5.32-v1', 'flopset-5.31-v1')
        for kd_, n_ in [('kit532a', 4), ('kit532t', 3)]:
            man_ = json.loads((x / 'source/tools' / kd_ / 'manifest.json').read_text()); assert len(man_) == n_
            for f_, h_ in man_.items(): assert digest(x / 'source/tools' / kd_ / f_) == h_, (kd_, f_)
        ka32 = json.loads((x / 'source/tools/kit532a/flopset.json').read_text()); assert ka32['method'] == dec32['retained']
        full32 = json.loads((x / ('source/tools/kit532/flopset.json' if dec32['retained'] == 'flopset-5.32-v1' else 'source/tools/kit531/flopset.json')).read_text())
        assert ka32['sets'] == [{'set': st['set'], 'flops': [{'index': f['index'], 'text': f['text'], 'cards': f['cards'], 'weight': f['weight']} for f in st['flops']]} for st in full32['sets']]
        assert len(json.loads((x / 'source/tools/kit532a/pots.json').read_text())['pots']) == 7 and len(json.loads((x / 'source/tools/kit532a/devtimes.json').read_text())['pots']) == 7
        assert len(json.loads((x / 'source/tools/kit532t/pots.json').read_text())['pots']) == 8 and len(json.loads((x / 'source/tools/kit532t/flops.json').read_text())['flops']) == 32 and json.loads((x / 'source/tools/kit532t/fit.json').read_text())['model'] == 'pf-5.32-3r-v1'
        for r_ in ['source/tools/kit532a/run.ps1', 'source/tools/kit532t/run.ps1']: assert 'Enter-EightMax532Lock' in (x / r_).read_text()
        for b_, k_, z_ in [('Run 5.32 Stage A on this PC.bat', 'kit532a', 'EightMax-5.32-stageA-results.zip'), ('Run 5.32 three-way test on this PC.bat', 'kit532t', 'EightMax-5.32-threeway-results.zip')]:
            bt_ = (x / b_).read_bytes(); assert b'\r\n' in bt_ and not re.search(rb'[^\r]\n', bt_) and ('source\\tools\\' + k_ + '\\run.ps1').encode() in bt_ and z_.encode() in bt_ and b'ESTIMATE' in bt_
        for f_, h_ in {'source/tools/kit531/flopset.json': '56ff94ec95af8c93a2e12d6cc2721c5f181771bdb628195a1d0aab189bd93c24', 'source/tools/pf531.js': '63dcccd5bcbfdb83fb03e25710adb2844e5b0b76c48d4e9081f16cadf4176607', **kit29}.items(): assert digest(x / f_) == h_, f_
        for f in ['plan-5.32.json', 'CONVERGENCE-5.32.md', 'WINDOWS-CI-5.31.md', 'Run 5.11 to 5.32 validation.bat', 'source/tools/validate_windows532.ps1', 'source/tools/pf532.js', 'source/tools/pf532a.js', 'source/tools/pc532a.js', 'source/tools/pf532t.js', 'source/tools/pc532t.js', 'source/tools/pclock532.ps1',
                  'validation/5.32/item10/item10.json', 'validation/5.32/item10/check-P10.json', 'validation/5.32/item10/general.json', 'validation/5.32/item10/spotcheck-benchmark.json', 'validation/5.32/item10/spotcheck-generality.json',
                  'validation/5.32/item11/bench.json', 'validation/5.32/item11/bias.json', 'validation/5.32/item11/same531.json', 'validation/5.32/item11/flop-results.tar.gz', 'validation/5.32/threeway/fit.json', 'validation/5.32/threeway/EightMax-5.29-pc-results.zip', 'validation/5.32/baseline-5.31.txt']:
            assert (x / f).exists(), f
        assert json.loads((x / 'validation/5.32/item10/check-P10.json').read_text())['pass'] is True
        bench32 = json.loads((x / 'validation/5.32/item11/bench.json').read_text()); assert bench32['p11']['pass'] is True and bench32['verdict'] in ('PASS', 'FAIL') and bench32['flopset'] == 'flopset-5.32-v1'
        smoke['checks532'] = {'interfaceCarriesNoLibraryModelOrValueOf532': True, 'flopSet532Shipped': {'K': fs32['K'], 'sets': 2, 'strata': len(want32), 'criterionMet': fs32['criterionMet']},
                              'item11Verdict': bench32['verdict'], 'retained': dec32['retained'], 'stageAKitMatchesManifestAndRetainedSet': True, 'threeWayKitMatchesManifest': True, 'bothPcLaunchersTakeTheLock': True, 'setsAndKitsOf529To531Unchanged': True, 'planWithoutAmendment': True}
        # ---- 5.33: the chart pf-5.31-fs-v1 (its library on the page, not shown first); round 2 for the PC; the busy check; the 5.32 kits unchanged ----
        lib31 = (x / 'source/web/lib_deeplib531.js').read_text()
        assert digest(x / 'source/web/lib_deeplib531.js') == LIB531_SHA and 'EM.DEEP_LIB531' in page and 'pf-5.31-fs-v1' in page and 'data-dp-src6' in page
        assert '"model":"pf-5.31-fs-v1"' in lib31 and '"engineModel":"pf-5.19-v1"' in lib31 and '"depths":[25]' in lib31 and lib31.count('"shareOfDeals":') == 8
        dec33 = json.loads((x / 'validation/5.33/chart/decision.json').read_text()); first33 = '"first":true' in lib31
        assert first33 == dec33['shownFirst'] and ('"first":false' in lib31) == (not dec33['shownFirst'])
        assert json.loads((x / 'plan-5.33.json').read_text())['amendments'] == []
        f6_33 = json.loads((x / 'validation/5.33/stageA-check/f6check.json').read_text()); assert f6_33['allPass'] is True
        man33 = json.loads((x / 'source/tools/kit533r/manifest.json').read_text()); assert list(man33) == ['pots.json', 'flopset.json', 'times.json']
        for f_, h_ in man33.items(): assert digest(x / 'source/tools/kit533r' / f_) == h_, f_
        assert len(json.loads((x / 'source/tools/kit533r/pots.json').read_text())['pots']) == 7 and json.loads((x / 'source/tools/kit533r/flopset.json').read_text())['method'] == 'flopset-5.32-v1'
        r33 = (x / 'source/tools/kit533r/run.ps1').read_text(); assert "pcbusy533.ps1') -Check" in r33 and 'Enter-EightMax533Lock' in r33 and 'pc533r.js' in r33
        assert "'EightMax-5.32-pc.lock'" in (x / 'source/tools/pclock533.ps1').read_text() and 'Win32_Process' in (x / 'source/tools/pcbusy533.ps1').read_text()
        bt_ = (x / 'Run 5.33 round 2 on this PC.bat').read_bytes(); assert b'\r\n' in bt_ and not re.search(rb'[^\r]\n', bt_) and b'source\\tools\\kit533r\\run.ps1' in bt_ and b'EightMax-5.33-round2-results.zip' in bt_
        bv_ = (x / 'Run 5.11 to 5.33 validation.bat').read_bytes(); assert b'\r\n' in bv_ and not re.search(rb'[^\r]\n', bv_) and b'pcbusy533.ps1" -Check' in bv_ and b'if errorlevel 3 goto :em_busy' in bv_
        kits532 = {'source/tools/kit532a/flopset.json': '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba', 'source/tools/kit532a/pots.json': '55b7b480d26acc3d90ce40ae055adc74f2b4b7b90c8f5824c36edf4fde56588c',
                   'source/tools/kit532a/run.ps1': 'b4bdeb0d9026661bfdd79bae371f1075c9cc2fc6fc8a14c0bd3266b03335db9d', 'source/tools/kit532t/fit.json': 'a2850b5d0d6ea980f181111856d086877c3af86b2e9f2b46a004e365f7a5a671',
                   'source/tools/kit532t/run.ps1': '763d3e9712ceabd06063384dc79320d854006adec13b466d112d309cbe938ea6', 'source/tools/pc532a.js': '6ea9f568d1489ab7165eceb00bd056b9c884f03a3ca958598bec2caa77d3ae18',
                   'source/tools/pc532t.js': '2bda06a6972f9a397f689d1c37ba87cda2e6dbde151088e5803aec7e8615559f', 'source/tools/pf532t.js': 'c736fdba65c8cd8a6c13f0756119357a6a255b39ffc167e39fa74a8c96dc45ad',
                   'source/tools/pclock532.ps1': '267ef325b258dd7ef24c3b4ab46cbd24aef4a92a5f47946cd3c60c21a201c352',
                   'Run 5.32 Stage A on this PC.bat': '7fe5366e08f5975e8c9c3c49dac2fbfda9aa4d09392b8e5329089216ca970bc4', 'Run 5.32 three-way test on this PC.bat': '8f2b7ec9daaaf9701663a15fe9a06a59d8ec505566f6068b5c689853e02b26e7'}
        for f_, h_ in kits532.items(): assert digest(x / f_) == h_, f_
        for f in ['plan-5.33.json', 'CONVERGENCE-5.33.md', 'WINDOWS-CI-5.32.md', 'Run 5.11 to 5.33 validation.bat', 'Run 5.33 round 2 on this PC.bat', 'source/tools/validate_windows533.ps1', 'source/tools/pf533.js', 'source/tools/pf533r.js',
                  'source/tools/pc533r.js', 'source/tools/pcbusy533.ps1', 'source/tools/pclock533.ps1', 'source/tools/pf_ui533.js', 'validation/5.33/stageA/stageA-report.json', 'validation/5.33/stageA/stageA-values.json',
                  'validation/5.33/stageA-check/f6check.py', 'validation/5.33/chart/rules.json', 'validation/5.33/chart/decision.json', 'validation/5.33/chart/changes.json', 'validation/5.33/chart/round2-estimate.json',
                  'validation/5.33/stageB/stageB.json', 'validation/5.33/round2-quick/EightMax-5.33-round2-quick-results.zip', 'validation/5.33/baseline-5.32.txt']:
            assert (x / f).exists(), f
        rules33 = json.loads((x / 'validation/5.33/chart/rules.json').read_text())
        smoke['checks533'] = {'library531OnThePage': True, 'shownFirst': dec33['shownFirst'], 'why': dec33['why'], 'F2': rules33['F2']['pass'], 'F3': rules33['F3']['pass'], 'F4': rules33['F4']['pass'],
                              'F6StageARecomputed': True, 'round2KitMatchesManifest': True, 'busyCheckInBothLaunchers': True, 'kitsOf532Unchanged': True, 'planWithoutAmendment': True}
        # ---- 5.34: no chart; the chart check of pf-5.31-fs-v1 for the PC (G534, the retest); its lock and busy check; the 5.33 and 5.32 kits unchanged ----
        assert sorted(p.name for p in (x / 'source/web').glob('lib_deeplib*.js')) == sorted([*libs29, 'lib_deeplib531.js', 'lib_deeplib535.js'])   # no new library in 5.34; 5.35: that of pf-5.31-fs-v1-r2
        assert json.loads((x / 'plan-5.34.json').read_text())['amendments'] == []
        man34 = json.loads((x / 'source/tools/kit534c/manifest.json').read_text()); assert list(man34) == ['pots.json', 'refflops.json', 'flopset.json', 'times.json', 'devtimes.json']
        for f_, h_ in man34.items(): assert digest(x / 'source/tools/kit534c' / f_) == h_, f_
        pots34 = json.loads((x / 'source/tools/kit534c/pots.json').read_text())['pots']
        assert len(pots34) == 8 and [int(p_['part']) for p_ in pots34] == [1] * 7 + [2] and pots34[7]['key'] == '0:Raise 2|5:Call 1'
        pots33 = json.loads((x / 'source/tools/kit533r/pots.json').read_text())['pots']
        strip_ = lambda p_: {k_: v_ for k_, v_ in p_.items() if k_ not in ('order', 'part', 'refChart')}
        assert [p_['key'] for p_ in pots34[:7]] == [p_['key'] for p_ in pots33]
        ref34 = json.loads((x / 'source/tools/kit534c/refflops.json').read_text()); assert ref34['identifier'] == 'refset-5.34-v1' and len(ref34['flops']) == 164
        key_ = lambda c_: tuple(sorted(c_))
        old26 = {key_(f_['cards']) for f_ in json.loads((x / 'source/tools/kit532a/refflops.json').read_text())['flops']}
        set32 = {key_(f_['cards']) for s_ in json.loads((x / 'source/tools/kit533r/flopset.json').read_text())['sets'] for f_ in (s_['flops'] if isinstance(s_, dict) else s_)}
        new34 = [key_(f_['cards']) for f_ in ref34['flops']]
        assert len(set(new34)) == 164 and not (set(new34) & old26) and not (set(new34) & set32) and len(old26) == 164 and len(set32) == 128
        r34 = (x / 'source/tools/kit534c/run.ps1').read_text(); assert "pcbusy534.ps1') -Check" in r34 and 'Enter-EightMax534Lock' in r34 and 'pc534c.js' in r34
        assert "'EightMax-5.32-pc.lock'" in (x / 'source/tools/pclock534.ps1').read_text() and 'Win32_Process' in (x / 'source/tools/pcbusy534.ps1').read_text() and 'pc533r' in (x / 'source/tools/pcbusy534.ps1').read_text()
        bt_ = (x / 'Run 5.34 chart check on this PC.bat').read_bytes(); assert b'\r\n' in bt_ and not re.search(rb'[^\r]\n', bt_) and b'source\\tools\\kit534c\\run.ps1' in bt_ and b'EightMax-5.34-chart-check-results.zip' in bt_ and b'ESTIMATE' in bt_
        bv_ = (x / 'Run 5.11 to 5.34 validation.bat').read_bytes(); assert b'\r\n' in bv_ and not re.search(rb'[^\r]\n', bv_) and b'pcbusy534.ps1" -Check' in bv_ and b'if errorlevel 3 goto :em_busy' in bv_
        keep34 = json.loads((x / 'validation/5.34/keep-5.33.json').read_text())
        for f_, h_ in keep34.items(): assert digest(x / f_) == h_, f_
        assert digest(x / 'source/web/lib_deeplib531.js') == keep34['source/web/lib_deeplib531.js'] == LIB531_SHA
        for f in ['plan-5.34.json', 'CONVERGENCE-5.34.md', 'WINDOWS-CI-5.33.md', 'Run 5.11 to 5.34 validation.bat', 'Run 5.34 chart check on this PC.bat', 'source/tools/validate_windows534.ps1', 'source/tools/pf534.js',
                  'source/tools/pc534c.js', 'source/tools/pcbusy534.ps1', 'source/tools/pclock534.ps1', 'validation/5.34/power/power534.json', 'validation/5.34/power/power534.py', 'validation/5.34/check/g534check.py',
                  'validation/5.34/check/synth534.js', 'validation/5.34/chart-check-quick/EightMax-5.34-chart-check-quick-results.zip', 'validation/5.34/chart-check-quick/wine-vs-linux.txt', 'validation/5.34/baseline-5.33.txt',
                  'validation/5.34/b0/summary.txt']:
            assert (x / f).exists(), f
        pw34 = json.loads((x / 'validation/5.34/power/power534.json').read_text())
        smoke['checks534'] = {'noNewLibrary': True, 'chartCheckKitMatchesManifest': True, 'pots': 8, 'refset': 'refset-5.34-v1', 'refsetDistinctFromThe526ReferenceAndFlopset532': True,
                              'busyCheckAndLockInTheChartCheckLauncher': True, 'busyCheckInTheValidationLauncher': True, 'round2KitAnd532KitsUnchanged': True, 'planWithoutAmendment': True}
        # ---- 5.35: the round-2 chart R2 of pf-5.31-fs-v1 (library pf-5.31-fs-v1-r2, shown first as decided); the 5.34 and 5.33 kits unchanged ----
        assert sorted(p.name for p in (x / 'source/web').glob('lib_deeplib*.js')) == sorted([*libs29, 'lib_deeplib531.js', 'lib_deeplib535.js'])   # one new library in 5.35
        lib35 = (x / 'source/web/lib_deeplib535.js').read_text()
        assert digest(x / 'source/web/lib_deeplib535.js') == LIB535_SHA and 'EM.DEEP_LIB535' in page and 'pf-5.31-fs-v1-r2' in page and 'data-dp-src6="535"' in page and '5.35 flop solves, round 2' in page
        assert '"model":"pf-5.31-fs-v1-r2"' in lib35 and '"engineModel":"pf-5.19-v1"' in lib35 and '"depths":[25]' in lib35 and lib35.count('"shareOfDeals":') == 8 and '"chart":"R2","round":2' in lib35
        dec35 = json.loads((x / 'validation/5.35/chart/decision.json').read_text()); first35 = '"first":true' in lib35
        assert dec35['chart'] == 'R2' and first35 == dec35['shownFirst'] and ('"first":false' in lib35) == (not dec35['shownFirst'])
        assert json.loads((x / 'plan-5.35.json').read_text())['amendments'] == []
        same35 = json.loads((x / 'validation/5.35/chart/same.json').read_text()); assert same35['same'] is True and same35['stateSha256'] == R2_STATE535 and '0a99a5f4' in (x / 'CONVERGENCE-5.35.md').read_text() and (same35['stateSha256'] == digest(root / 'validation/5.35/chart/chart-R2.state') if (root / 'validation/5.35/chart/chart-R2.state').exists() else True) and not (x / 'validation/5.35/chart/chart-R2.state').exists()   # the state goes beside the archive (the 100 MiB limit)
        pre35 = json.loads((x / 'validation/5.35/chart/pre.json').read_text()); p2_35 = json.loads((x / 'validation/5.35/chart/p2.json').read_text()); assert pre35['allPass'] is True and p2_35['allPass'] is True
        rules35 = json.loads((x / 'validation/5.35/chart/rules.json').read_text()); assert isinstance(dec35['F4'], bool) and isinstance(dec35['F3'], bool) and rules35['F4']['pass'] == dec35['F4'] and rules35['F3']['pass'] == dec35['F3']   # decision.json holds F3 and F4 as booleans
        ui35 = json.loads((x / 'validation/5.35/ui535.json').read_text()); assert ui35['failed'] == 0 and ui35['passed'] >= 15
        bv_ = (x / 'Run 5.11 to 5.35 validation.bat').read_bytes(); assert b'\r\n' in bv_ and not re.search(rb'[^\r]\n', bv_) and b'pcbusy534.ps1" -Check' in bv_ and b'if errorlevel 3 goto :em_busy' in bv_ and b'validate_windows535.ps1' in bv_
        keep35 = json.loads((x / 'validation/5.35/keep-5.34.json').read_text())
        for f_, h_ in keep35.items(): assert digest(x / f_) == h_, f_
        assert digest(x / 'source/web/lib_deeplib531.js') == keep35['source/web/lib_deeplib531.js'] == LIB531_SHA and LIB531_SHA.startswith('874dd0e8')
        for f in ['plan-5.35.json', 'CONVERGENCE-5.35.md', 'WINDOWS-CI-5.34.md', 'Run 5.11 to 5.35 validation.bat', 'Run 5.34 chart check on this PC.bat', 'Run 5.33 round 2 on this PC.bat', 'source/tools/validate_windows535.ps1',
                  'source/tools/pf535.js', 'source/tools/pf_ui535.js', 'validation/5.35/inputs/round2-values.json', 'validation/5.35/inputs/g534.json', 'validation/5.35/chart/tables-R2.json', 'validation/5.35/chart/tables-R2-sizes.json',
                  'validation/5.35/chart/chart-R2.json', 'validation/5.35/chart/same.json', 'validation/5.35/chart/pre.json', 'validation/5.35/chart/p2.json', 'validation/5.35/chart/rules.json', 'validation/5.35/chart/dcheck.json', 'validation/5.35/chart/decision.json', 'validation/5.35/chart/changes.json',
                  'validation/5.35/chart/changes-R2-R1.json', 'validation/5.35/check/p2check.py', 'validation/5.35/check/dcheck.py', 'validation/5.35/ui535.json', 'validation/5.35/baseline-5.34.txt', 'validation/5.35/b0/summary.txt']:
            assert (x / f).exists(), f
        smoke['checks535'] = {'library535OnThePage': True, 'chart': 'R2', 'shownFirst': dec35['shownFirst'], 'why': dec35['why'], 'F3': rules35['F3']['pass'], 'F4': rules35['F4']['pass'],
                              'preconditionsP1ToP4': True, 'twoSolvesSame': True, 'browserCheck': ui35['passed'], 'library531KeepsItsBytes': True, 'kitsOf534And533Unchanged': True, 'planWithoutAmendment': True}
        # ---- 5.37: the solver API through the SHIPPED mwcli.exe ----
        r = run([x / 'mwcli.exe', '--capabilities']); cap = json.loads(r.stdout)
        assert r.returncode == 0 and cap['version'] == version and cap['build'] == info['build'] and cap['apiVersion'] == API537 and cap['platform'].startswith('win'), cap
        assert cap['resultCompatibleWith'] == COMPAT537, cap['resultCompatibleWith']
        check(cap['build'] == BUILD537, 'the shipped mwcli.exe is the recorded build')
        assert {'--capabilities', '--ranges', '--hardware', '--hu-estimate', '--hu-solve', '--hu-node', '--hu-check64'} <= set(cap['verbs'])
        smoke['checks537'] = {'capabilities': {k: cap[k] for k in ['apiVersion', 'version', 'build', 'platform', 'resultCompatibleWith']}, 'newVerbsListed': True}
        smoke['passed'] = True
    record['smokeTest'] = smoke
    vs = x / 'validation/5.37/validation-summary.json'
    record['validationStatus'] = json.loads(vs.read_text()) if vs.exists() else {'note': 'validation/5.37/validation-summary.json is not in the archive; the development records are validation/5.37/S1, S2, S3 and T'}
    if draft: record['notChecked'] = notChecked
finally:
    shutil.rmtree(clean, ignore_errors=True)
    shutil.rmtree(stage, ignore_errors=True)
record['identities'] = IDENTITIES   # 5.37 R-S
record['note'] = 'Every check after the hash was made on a copy extracted from this exact file into a new empty directory.'
(outdir / f'EightMax-Windows-{version}{"-DRAFT" if draft else ""}.identity.json').write_text(json.dumps(record, indent=1) + '\n')
# 5.36: the archives' SHA-256 in sha256sum format, beside them (an archive cannot hold its own hash)
sums = f'{archive_sha}  {zip_path.name}\n' + (f"{beside_record['archiveSha256']}  {beside_record['archive']}\n" if beside_record else '')
D = '-DRAFT' if draft else ''
(outdir / f'EightMax-Windows-{version}{D}.sha256').write_text(sums)
written = [zip_path, outdir / f'EightMax-Windows-{version}{D}.identity.json', outdir / f'EightMax-Windows-{version}{D}.sha256'] + ([outdir / beside_record['archive']] if beside_record else [])
for p in written: assert p.stat().st_size < LIMIT, (p.name, p.stat().st_size)
print(json.dumps(record, indent=1))
print(sums, end='')
