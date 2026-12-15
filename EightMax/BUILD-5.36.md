# EightMax 5.36: build

Build `7f8469d8a33cab7f` (`build/build-info.json`; the tree root's `BUILD-INFO.json`), version 5.36, **the 5.36 release
build** (package S4, the final 5.36 build: commit `c80d64e`, which changes only the test `tests/v510.test.js`, on top of
the S3 release-candidate build `d8f1e24abf9235f4`, commit `9d0aacd`), built on the development machine (Linux,
x86-64): gcc 13.3.0 (Ubuntu 13.3.0-6ubuntu2~24.04.1) for Linux, x86_64-w64-mingw32-g++-posix 13-posix for Windows,
Node v22.23.5 for the interface bundle. The toolchain is the one that rebuilt the shipped 5.35 Windows programs byte
for byte (`<dev>/em536/rb535/build/windows`, mwcli.exe `621f81b1...a841`).

```sh
node source/tools/build.js build
sh source/native/build.sh linux "$PWD/build/native.html" "$PWD/build/linux"
CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix sh source/native/build.sh windows "$PWD/build/native.html" "$PWD/build/windows"
```

## Reproducibility

Build `7f8469d8a33cab7f` (commit `c80d64e`) was built three times (`validation/5.36/S4/rebuild.sh`, the S3 procedure
with the S4 folders): in the work tree (`build/` removed first, after a copy of the `d8f1e24abf9235f4` `build/` was
kept outside the tree for the comparison below; `build/linux` and `build/windows` hold the delivered programs) and
twice from clean copies of the committed tree (`git archive HEAD` into an empty folder, copies G and H). All three gave
the same 8 programs byte for byte and the same `native.html`, `EightMax-Offline.html` and `build-info.json`
(`validation/5.36/S4/builds/work-sha256.txt`, `cleanG-sha256.txt`, `cleanH-sha256.txt`, `work-sizes.txt`; times in
`times.txt`: 107, 107 and 107 s Linux, 112, 110 and 111 s Windows, on a shared machine, 1-minute load average 0.4 to
1.0). The warnings are those of `d8f1e24abf9235f4` (6 Linux, 4 Windows; `builds/warnings-compare.txt`). The
documentation edits after that commit (`*.md`, the root programs, `validation/`) are outside the fingerprint
(`tools/fingerprint.js`), which still gives `7f8469d8a33cab7f`. `source/tools/verify_build.js` passed on a staging
folder holding the committed tree, `build/build-info.json` as `BUILD-INFO.json`, the four Windows programs and
`EightMax-Offline.html` ("Verified the executables, interface and source: 7f8469d8a33cab7f",
`validation/5.36/S4/builds/verify_build.txt`), and on the tree root itself (section "The tree root"). `mwcli
--build-id` prints `EightMaxBuild=7f8469d8a33cab7f` on Linux and, under Wine 9.0, for `mwcli.exe`
(`validation/5.36/S4/verify.log`).

| Program | SHA-256 | Bytes |
|---|---|---:|
| `build/linux/eightmax` | `e1fe4c3b016ccc17655aa717dc0634b10db4568864426658d6bc95de5a95a508` | 6,362,752 |
| `build/linux/mwcli` | `66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34` | 4,641,528 |
| `build/linux/eqtime` | `c08d6e49c2ecf8207df6a5ca9b576e4502b7e654f09d4fd8a42c043145c4d498` | 2,210,952 |
| `build/linux/gpustress` | `e2fba1e7392dc9d7dd2de707d4e67f218d73c929e1fcfc3ffb0255328b0b860c` | 2,033,712 |
| `build/windows/EightMax.exe` = root `EightMax.exe` | `fd4e01a2bb93b33d3f5435e94973d458977a65115e681966addb9ede8bfdeb9b` | 7,269,888 |
| `build/windows/mwcli.exe` = root `mwcli.exe` | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` | 5,188,608 |
| `build/windows/eqtime.exe` = root `eqtime.exe` | `ee2ef0b80d54b0be66409467ca997538d1964505bd48e00bb68606094c2d2a0c` | 2,982,912 |
| `build/windows/gpustress.exe` = root `gpustress.exe` | `8d4ad9113318c6b4d40ecd9439647b89428df6492f77c109d080ed567fca8c01` | 2,835,456 |
| `build/native.html` | `031a58060546f8ec8adf036473989abf300504f49cf8ca5df3b79e44922dd0fd` | 2,869,959 |
| `build/EightMax-Offline.html` = root `EightMax-Offline.html` | `116953934c2fb8c561c01dbfb82b0cdf6c8bd67ee622ed006c38a2ac44ec99ce` | 2,869,935 |
| `build/build-info.json` = root `BUILD-INFO.json` | `b4a46bff5c2432e231a9c33dbc8bdcf4000ad07c2cfd600680e2678ec6e144d4` | 46,086 |

What S4 changed against build `d8f1e24abf9235f4`: `tests/v510.test.js` only (the processing-modes test with rbes and
the CUDA test double checks each trainer's measured Hybrid / GPU-Preferred decision against the scheduler's rule for
its own measured values instead of requiring two separate processes to measure the same; TEST-EXPECTATION-CHANGES-5.36.md,
records `validation/5.36/S4/v510/`). `source/tests` is inside the fingerprint, so the build id changed and every
program was rebuilt; no native, interface or tool source changed. Every program has the size of its `d8f1e24abf9235f4`
counterpart and differs from it only where the build id is embedded (`validation/5.36/S4/builds/bindiff-d8f1.txt`,
`bindiff.py`): after replacing the 16-character id `d8f1e24abf9235f4` by `7f8469d8a33cab7f` (the same number of
occurrences in both: eightmax 3, eqtime 7, gpustress 1, mwcli 3 on both platforms; no old id left), the Linux programs
differ in exactly the 20 bytes of the GNU build-id note (offset 944, the linker's hash of the file) and the Windows
programs in 2 or 3 bytes inside the 4-byte PE `CheckSum` field of the optional header (offset 216), which in both the
old and the new file is the PE checksum recomputed over that file; `native.html`, `EightMax-Offline.html` and
`build-info.json` are identical after the id swap. The proof that the new build computes what `d8f1e24abf9235f4`
computes is in RELEASE-5.36.md, "Package S4" (`validation/5.36/S4/`).

## The tree root (package S4; closes review finding S3-R5)

The root now holds the 5.36 programs: `build/windows/EightMax.exe`, `mwcli.exe`, `eqtime.exe`, `gpustress.exe` and
`build/EightMax-Offline.html` are copied to the root, `build/build-info.json` is the root's `BUILD-INFO.json`
(`validation/5.36/S4/root-place.sh`, `root/root-place.txt`; `verify_build.js` on the root: exit 1 before, "Verified the
executables, interface and source: 7f8469d8a33cab7f" after). `SHA256SUMS.txt` is regenerated with the rule of 5.35 and
S3 (every tracked file of the release tree except itself, sorted with `LC_ALL=C`, `sha256sum` format;
`validation/5.36/S4/sums.sh`) in the last commit of the package, after every other file (after package S4, `release536.py` rewrote it with the rule
of `release535.py`: every member of the release archive except itself, so the 9 tracked files of
`validation/5.36/beside-the-archive.txt` are in `SHA256SUMS-beside.txt` of the beside archive instead); on a `git archive` copy of
that commit `sha256sum -c SHA256SUMS.txt` and `verify_build.js` at its root were run (the results are in that commit's
message and the package report; a record inside the tree would change the tree it checks). The root of the S3 commits
(`c91b2e2` to `6960dbb`) was not releasable (5.35 programs beside a 5.36 `BUILD-INFO.json`); the root of this
package's final commit passes `verify_build.js`.

**The 5.35 programs that were at the root** are replaced, as every release replaced its predecessor's (the 5.35 tree
holds only the 5.35 programs at its root; the previous release's programs are kept by that release's archive). They are
the bytes of the 5.35 release (BUILD-5.35.md, "Artifact fingerprints"; checked before the placement,
`root/root-place.txt`): `EightMax.exe` `931d54a3...8452`, `mwcli.exe` `621f81b1...a841`, `eqtime.exe` `e848839d...b525`,
`gpustress.exe` `67eaab9e...0c2b`, `EightMax-Offline.html` `77824476...84f7`. They remain available in the 5.35 release
archive (`EightMax-Windows-5.35.zip`), in this repository's history (from commit `e7d1ba5`, "5.35 baseline", to
`6960dbb`), and the 5.35 Linux mwcli stays in the tree as `validation/5.35/linux-bin/mwcli` (`28c32ebe...`, as 5.35
shipped it). (After package S4 the release archive moved that mwcli beside it, into
`EightMax-5.36-evidence-beside.zip`; it stays tracked in the repository.)

**Release archive (added after package S4).** The archive was made afterwards with `validation/5.36/release536.py`
(RELEASE-5.36.md, "Release archive"): `EightMax-Windows-5.36.zip`, with the files of
`validation/5.36/beside-the-archive.txt` in `EightMax-5.36-evidence-beside.zip` beside it; the 5.36 Linux mwcli is
`validation/5.36/linux-bin/mwcli` (`66869303...`). No fingerprinted file changed (build `7f8469d8a33cab7f`). The
paragraph below is the record of package S4 as it stood before that.

**Not done here (package S4): the release archive.** 5.33 to 5.35 made their ZIP with a release script
(`validation/5.35/release535.py`): it builds the one canonical archive (deflate level 9), extracts it into an empty
folder and checks it, and moves the files listed in `validation/<version>/beside-the-archive.txt` (among them the
previous release's Linux mwcli) into an archive delivered beside it, to keep the release archive under the 100 MiB
limit of the repository that distributes it; 5.34 and 5.35 each also kept their own Linux mwcli as
`validation/<version>/linux-bin/mwcli`. 5.36 has no such script yet and no ZIP was made: there is no
`validation/5.36/linux-bin/mwcli` (the 5.36 Linux mwcli is `build/linux/mwcli`, `66869303...`, table above) and no
5.36 beside list. The S4 tree (commit `b64c58f`, with its final `SHA256SUMS.txt`) as one ZIP, written with
Python `zipfile` at deflate level 9 under the top folder `EightMax/` as `release535.py` writes its archive, has
110,092,065 bytes (104.99 MiB), above the 100 MiB limit; the 5.35 tree (commit `e7d1ba5`) gives 103,834,382 bytes
(99.02 MiB) the same way (`validation/5.36/S4/zipsize.py` and `zipsize.txt`; Info-ZIP `zip -9` gives other sizes). So the packaging must move records beside the archive as 5.35 did. This is
release packaging, not a change of the build.

### Superseded: the S3 release-candidate build `d8f1e24abf9235f4`

The rest of this subsection is the record of package S3, unchanged apart from this heading; the build it describes is
superseded by `7f8469d8a33cab7f` (only `tests/v510.test.js` changed). The `build/...` paths in it name the S3 `build/`
folder, which the S4 rebuild replaced; its programs' hashes are kept below and in `validation/5.36/S3/builds/`.

Build `d8f1e24abf9235f4` (commit `9d0aacd`) was built three times (`validation/5.36/S3/rebuild.sh`): in the work tree
(`build/` removed first; `build/linux` and `build/windows` hold the delivered programs) and twice from clean copies of
the committed tree (`git archive HEAD` into an empty folder, copies G and H). All three gave the same 8 programs byte
for byte and the same `native.html`, `EightMax-Offline.html` and `build-info.json`
(`validation/5.36/S3/builds/work-sha256.txt`, `cleanG-sha256.txt`, `cleanH-sha256.txt`, `work-sizes.txt`; times in
`times.txt`: 107, 110 and 111 s Linux, 113, 114 and 115 s Windows, on a shared machine, 1-minute load average 1.6 to 4.5).
The documentation edits after that commit (`*.md`) are outside the fingerprint (`tools/fingerprint.js`), which still
gives `d8f1e24abf9235f4`. `source/tools/verify_build.js` passed on a staging folder holding the committed tree,
`build/build-info.json` as `BUILD-INFO.json`, the four Windows programs and `EightMax-Offline.html` ("Verified the
executables, interface and source: d8f1e24abf9235f4", `validation/5.36/S3/builds/verify_build.txt`). `mwcli --build-id`
prints `EightMaxBuild=d8f1e24abf9235f4` on Linux and, under Wine 9.0, for `mwcli.exe` (`validation/5.36/S3/verify.log`).

| Program | SHA-256 | Bytes |
|---|---|---:|
| `build/linux/eightmax` | `ad7fc1ad8d5f802973cc1e72f3a099003fec0dba3c00cb5e00f8971576e15db1` | 6,362,752 |
| `build/linux/mwcli` | `d4b3d915dfd2253db54c76bc4603483a1c4957ad71b9ca45d18555a5e3b9ed29` | 4,641,528 |
| `build/linux/eqtime` | `0df5ca0025ca64f0e2a689b08846e0b397d1d07d08bcae7ba19f4b4558058900` | 2,210,952 |
| `build/linux/gpustress` | `7fc962605b4726ecc8774bc89fe9277fa2bc64004850d69395babf3dd86eb599` | 2,033,712 |
| `build/windows/EightMax.exe` | `5b3b044cb4e76fbeeb9eb74be071a570ab3bdd8c36b954a4ddf0f8815631b936` | 7,269,888 |
| `build/windows/mwcli.exe` | `051af4fe72c5c00fd0b3908bb9e5e0b85101774f08cc6b0653814e6833930d38` | 5,188,608 |
| `build/windows/eqtime.exe` | `f118f14bb1f15de14bef2b469a21dd9869d5bdabbdaf1ca6f094685075fda1ac` | 2,982,912 |
| `build/windows/gpustress.exe` | `c6bfaf5750f79d728cc187391ccb9afec11450bc3af7c0eff11d42c2c754963c` | 2,835,456 |
| `build/native.html` | `b33bdc3493e93dc790cf452b464ca71938f0ca58e01b41a458bf770418da86cc` | |
| `build/EightMax-Offline.html` | `01d6b2d80f082c827d43019e2425d58b04b93bbdee3546d10db314d8db0fd08f` | |
| `build/build-info.json` | `6d7830db970451a37b002a9aa2f701a81c7cde58cf29d124386226e56b331253` | |

What S3 changed against build `4ad76a7d1c929d0c`: `native/mwcli.cpp` (`printHardware`: `threadsDeal` = min(2,
logicalProcessors) and the `basis` text of the measured rule v2), `tests/v536.test.js` (the `--hardware` test,
TEST-EXPECTATION-CHANGES-5.36.md), and, in commit `db361ce`, `tests/compat/run-compat.cjs`, `make-specs.cjs` and
`expected.json` (development-machine paths removed; the Wine folders now come from `EM_WINE_HOME` and `EM_WINEPREFIX`).
All of these are inside the fingerprint, so the build id changed and the programs were rebuilt. Only mwcli's bytes
differ in content (Linux +48 bytes, Windows +1,024 bytes: the longer `basis` text). The Linux eightmax, eqtime and
gpustress of `4ad76a7d1c929d0c` (the copies its regression suite built) differ from this build's only in the embedded
EightMax build identifier and the 20-byte GNU build-id note, the linker's hash of the file
(`validation/5.36/S3/builds/bindiff-4ad7-linux.txt`); the Windows EightMax.exe, eqtime.exe and gpustress.exe have the
sizes of `4ad76a7d1c929d0c` (their bytes were not compared: those copies were not kept). The proof that the new build computes what `4ad76a7d1c929d0c` computes is in RELEASE-5.36.md, "Package
S3" (`validation/5.36/S3/`).

### Superseded development builds

| Build | Package | Why superseded | Records |
|---|---|---|---|
| `d8f1e24abf9235f4` | S3 and its review fix pass (commit `9d0aacd`; release candidate) | S4 changed the test `tests/v510.test.js` (an intermittent FAIL of a timing assumption, TEST-EXPECTATION-CHANGES-5.36.md); no program changed beyond the embedded build id; results identical (RELEASE-5.36.md, "Package S4") | `validation/5.36/S3/` |
| `4ad76a7d1c929d0c` | S2 after its review fix pass (commit `bc6a2c8`) | S3 changed `--hardware` (finding S-R4) and `db361ce` removed development-machine paths from fingerprinted test files; results identical (RELEASE-5.36.md, "Package S3") | `validation/5.36/S2/fix/` |
| `5a3e3ca9760c913f` | S2 (commit `77bf4af`) | the S2 fix pass changed `solver.c`, `solver.h` (`SolverVT.load_mem_mb`), `mwcli_hu536.hpp` (load estimate of `--hu-node`/`--hu-check64`, `threads=` clamp, `threadsRequested`), a comment in `build.sh` and `tests/v536_hu.test.js` (findings S2-R1 to S2-R7) | `validation/5.36/S2/builds/`, `S2/builds/reverify/` |
| `ef359583d4288fdc` | S (reserved tables, three new verbs) | package S2 added the heads-up verbs | `validation/5.36/S/builds/` |
| `683c99a5df15e7a1` | S, before its review | reserved tables charged whole 64 KiB granules (finding S-R1); `tableCapacityBytes` advanced before a refused allocation in fallback mode (S-R2) | `validation/5.36/S/superseded-683c99a5df15e7a1/` |
| `87daa00fc7c7fc34` | S, first build | `tableCapacityBytes` no longer had its 5.35 value | `validation/5.36/S/superseded-87daa00fc7c7fc34/builds` |

Build `4ad76a7d1c929d0c` (commit `bc6a2c8`, the S2 review fix pass) was built three times
(`validation/5.36/S2/fix/rebuild.sh`, two clean copies E and F and the work tree; all identical,
`validation/5.36/S2/fix/builds/`; 103 and 106 s Linux, 108 and 110 s Windows). Its programs: eightmax `9983a453...`,
mwcli `922ed2fb46285b70e059890c9f4781af74322938bcb42af66fcd61daaf190b68`, mwcli.exe
`d25dc3df92f8894bf206de07016e9015d8b2b451d85e37d965e5d5e43fbf5cb3` (full list in `S2/fix/builds/work-sha256.txt`).
Build `5a3e3ca9760c913f` had five identical builds (`validation/5.36/S2/builds/`, `S2/builds/reverify/`). Package S2
changed `solver.c`, `solver.h`, `server.c`, `build.sh`, `mwcli.cpp`, `MW-PROTOCOL.md`, added `hu_run536.h`,
`hu_gpu_none536.c`, `mwcli_hu536.hpp`, `tools/hu_host_check536.c`/`.sh`, `tests/v536_hu.test.js` and changed
`tests/native_build.js`. The two earlier builds of package S were built the same way (three trees each, all identical);
after `683c99a5df15e7a1`, `es_reserved.hpp`, `mw.cpp`, the `--hardware` basis text, `tests/v536.test.js`,
`tests/v523.test.js` and the new `tests/compat/` changed and the release was built again as `ef359583d4288fdc`.

The development records (`<dev>/em536/evidence/S`, `S2`, `main`, `S3` and this package's `S4`; `<dev>` is the work folder) are in the release tree as
`validation/5.36/` (development-machine paths replaced: `validation/5.36/README.md`).

Native object changes of S2: on Linux, `solver.c` is compiled three times for mwcli (`gen` -O3 -march=x86-64, which is
also the Linux host's object; `sse` with the same flags under another symbol suffix, so on Linux `gen` and `sse` are
identical by construction; `avx2` -mavx2 -mfma), on Windows
twice (`avx2`, `sse`, the objects EightMax.exe already links); both link `hu_gpu_none536.c` (no OpenCL device) and are
compiled with `-DEM_HU536` (mwcli.exe also `-DEM_DUAL`). The hosts' own compile lines are unchanged.

Record of package S3 (superseded; the root was placed in package S4, section "The tree root"): not done in S3 (release packaging): the programs (`EightMax.exe`, `mwcli.exe`, `eqtime.exe`, `gpustress.exe`) and
`EightMax-Offline.html` at the top of the release folder are still those of 5.35 (`SHA256SUMS.txt` lists their 5.35
bytes); `BUILD-INFO.json` and `SHA256SUMS.txt` at the top are 5.36's (package S3). **This root is not a releasable
state** (review finding S3-R5): `verify_build.js` on the tree root fails (`validation/5.36/S3/fix/root-dryrun.txt`), so
no release tag or ZIP may be made from commit `c91b2e2` or the commits of the S3 fix pass. Before one, the release
packaging must put `build/windows/*.exe` and `build/EightMax-Offline.html` at the root, regenerate `SHA256SUMS.txt`
with the same rule and run `verify_build.js` on the tree root; a dry run of these steps on a `git archive` copy passed
(`validation/5.36/S3/fix/root-dryrun.sh`, `root-dryrun.txt`). A hosted Windows build (GitHub runner) was NOT RUN (S3, and still
not in S4).

## Warnings

No `-Werror` failure on either target. The Linux build prints 6 warnings and the Windows build 4
(`validation/5.36/S4/builds/*-warnings.txt` for `7f8469d8a33cab7f`, identical after the tree path to `validation/5.36/S3/builds/*-warnings.txt`, the same in all three trees and, after the tree path, the same warnings as
builds `4ad76a7d1c929d0c`, `5a3e3ca9760c913f` and `ef359583d4288fdc`),
all in files 5.36 does not change (`checkpoint_native.hpp`, `translate518.hpp`, `study_jobs.h`). None comes from
`es_reserved.hpp`, `es_memory.hpp`, `mw.cpp`, `explorer.hpp`, `mwcli.cpp`, `mwcli_hu536.hpp`, `hu_run536.h`,
`solver.c` or `server.c`.

## What changed against 5.35

**Native** (`source/native`):

* New `es_reserved.hpp`: `ReservedTable<T>`, reserved address space with on-demand commit (Linux `mmap PROT_NONE` +
  `MAP_NORESERVE`, `mprotect`; Windows `VirtualAlloc MEM_RESERVE` then `MEM_COMMIT`), charged to the study's
  `ScratchBudget` for at most the bytes the 5.35 vector would hold after the same calls; the 5.35 heap growth as
  fallback (`EIGHTMAX_RESERVED_TABLES=0|fail`; `small` forces relocation, tests only).
* `es_memory.hpp`: `ScratchBudget::limitBytes`, `tryCharge`, `refund`.
* `mw.cpp`: the six growable tables (`vals`, `delta`, `rows`, `hkeys`, `hrow`, `touched`) are reserved tables; the
  hash growth rebuilds the hash in place from the rows with reserved tables (5.35 re-inserted from the old slots into a
  new table; the slot layout may differ, lookups and results are identical) and is the 5.35 copy-rehash call for call
  in fallback mode; the training line adds `reservedTables`.
* `explorer.hpp`: `es::writeNode` and `es::seatReach` (moved unchanged out of `mw_node_query`), new
  `mw_ranges_query`; `mw.h` declares it.
* `mwcli.cpp`: `--capabilities`, `--hardware`, `--ranges`, and the usage text; S3: `--hardware` prints the measured
  rule v2 (`threadsDeal` = min(2, logicalProcessors), the rule's text in `basis`; review finding S-R4).
* `MW-PROTOCOL.md`: section 5.36 and "Heads-up DCFR verbs" (S2).
* S2: new `hu_run536.h` (the host's solve loop and `next_check`, moved out of `server.c` unchanged and given hooks;
  `em_hu_host_core`, `em_hu_cpu_has_avx2`), `server.c` keeps only its hooks (state, locks, memory stop, progress) and
  calls it; `solver.c`/`solver.h`: `SolverVT.load_mem_mb` (what `VT->load` allocates, for the `memMiB` check of
  `--hu-node`/`--hu-check64`; never called by the hosts), `SolverVT.set_det` (fixed-order sums at the parallel chance node and all-in runouts;
  never set by the hosts) and `SolverVT.set_precision` (`%.9g` node numbers; never set by the hosts); the solve's existing code
  paths are textually unchanged (the new branches run only with `set_det(1)`), and the node printer's number calls go
  through `numP`, which is 5.35's `jb_num` while the flag is off; new `hu_gpu_none536.c`, `mwcli_hu536.hpp` (the four `--hu-*` verbs and
  `capabilities.huSolver`); `mwcli.cpp` dispatches them.

**Interface, eqtime, gpustress:** no source change; only the embedded build identifier differs. **Hosts:** the solve schedule
moved to `hu_run536.h` (S2); the host's solve is unchanged (RELEASE-5.36.md, "Heads-up DCFR solver in mwcli").

**Tests:** S4: `tests/v510.test.js`, the processing-modes test with rbes and the CUDA test double (TEST-EXPECTATION-CHANGES-5.36.md); new `tests/v536.test.js` (S3: the `--hardware` test follows the measured rule), `tests/v536_hu.test.js` (S2) and the
compatibility suite `tests/compat/` (README there; S3: no development-machine paths, Wine folders from `EM_WINE_HOME`/`EM_WINEPREFIX`);
`tests/native_build.js` builds the test mwcli with the three solver cores (S2); 20 older tests accept
version 5.36, and `v523` checks its recorded memory-limited states with `EIGHTMAX_RESERVED_TABLES=0` and, in the default
mode, that the stopped state is an unstopped run of the same length (`TEST-EXPECTATION-CHANGES-5.36.md`).

**Version:** `source/VERSION` 5.36.
