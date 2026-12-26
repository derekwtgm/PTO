# How to build EightMax Workbench

One command makes every file of a release from this source package. This page says what you need, where each input comes
from, and how to check that you got the same files. All paths are relative to the folder `workbench`.

## 1. The computer

Ubuntu 24.04 with these packages, and Node.js 22.2 or later from <https://nodejs.org> (the one in Ubuntu is too old):

```
sudo apt install g++-mingw-w64-x86-64-posix libz-mingw-w64-dev nsis python3 unzip
```

Nothing is downloaded during the build, and Windows is not needed.

## 2. The input files

Seven files are not made by this build. Put them into a folder `inputs/windows`. The build compares each one with its SHA-256
in `tools/inputs.json` and stops when one is different.

| File | Where it comes from |
|---|---|
| `node.exe`, `LICENSE` | <https://nodejs.org/dist/v22.23.5/node-v22.23.5-win-x64.zip>, unchanged. SHA-256 of the ZIP: `4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3` |
| `PROVENANCE.json` | `app/runtime/PROVENANCE.json` of any released portable ZIP. It only records where `node.exe` was taken from |
| `mwcli.exe` | the live solver 5.41, which can also decide like 5.40 and 5.39: from the released portable ZIP (`app/solver`), or compiled as below |
| `live541.dat`, `live540.dat` | the strategies that 5.41 and 5.40 have learned: from the released portable ZIP. There they are only in `repair.dat`: `node tools/pack.js complete <unpacked folder>` puts them into `app/solver`, like the first start of the program. In the Git repository they lie packed in the folder `strategy` (chapter 6) |
| `EightMax.exe` | the complete solver 5.39 for the page "Solver study", unchanged since milestone 6.12: from the portable ZIP, or compiled as below |

### Making the live solver 5.41

It is the source of solver 5.39 with the files of the folder `solver` added. One command puts both together and compiles them:

```
bash solver/build.sh <EightMax-solver-5.39-source.zip> <new folder> windows source
```

`windows/mwcli.exe` is the program, `EightMax-solver-5.41-source.zip` the complete source as it is released. The strategy files
are not compiled: the programs `train541` and `train540` of the same source learned them by playing against themselves.
`solver/README.md` and `solver/README-5.40.md` say how. Learning again takes hours and gives a slightly different file, because
several threads learn at the same time.

### Compiling the complete solver 5.39

Its source is `EightMax-solver-5.39-source.zip` of release 6.12. (In the Git repository of the
project it is the folder `EightMax` of the branch `eightmax-5.39`, commit `b50e2efc33994a8072d5712c1c34c2f9ccfd99c6`.)
Unpack it into an empty folder. The two commands take three to four minutes:

```
cd EightMax
node source/tools/build.js build
CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix \
  sh source/native/build.sh windows "$PWD/build/native.html" "$PWD/build/windows"
```

`build/windows` then holds `EightMax.exe`. With GCC 13.2.0-6ubuntu1+26.1 and zlib 1.3.1+dfsg-1 it is the pinned file, byte for byte.
The `mwcli.exe` beside it is the old one of 6.12 and is not used any more.

## 3. The build

```
bash tools/build.sh --inputs <folder that contains "windows"> --out <new folder> --manual "<the manual>.pdf"
```

It takes about two minutes. Without `--manual` it uses `docs/User Manual.pdf`. A release is refused when there is no
manual, or when the title of the PDF names another version, milestone or solver than `build.json`; `--test-build` puts a page marked PLACEHOLDER in its place and adds `TEST` to every file name. Test builds must
not be published.

The manual is printed from `docs/manual` with a browser, and the browser writes the time into the PDF. To repeat a published
build, use the `User Manual.pdf` of that release.

| Step | Made by | Result |
|---|---|---|
| Program folder | `tools/tree.js` | `program/app` with `build.json`. The build id is a hash over all files in `app` |
| Texts | `tools/release.js texts` | `READ ME FIRST.txt` and `User Manual.pdf` |
| File list | `tools/pack.js manifest` | `work/manifest.txt`: SHA-256, size and path of every file |
| Launcher | `launcher/build.sh` | `EightMax Workbench.exe`, which carries the file list and checks the files at every start |
| Copy for repairs | `tools/pack.js repair` | `repair.dat`, from which the launcher puts back missing or changed files. The learned strategies are in it without packing, because the next two steps pack them |
| Setup | `installer/setup.nsi` | `...-Setup.exe` with a solid LZMA archive. Installs for one user, without administrator rights |
| Portable ZIP | `tools/release.js portable`, `tools/zip.js` | `...-portable.zip` with one folder, `EightMax Workbench`. Setup and ZIP hold the learned strategies only in `repair.dat`; the launcher unpacks them at the first start |
| Texts to read first | `tools/build.sh` | the manual and `READ ME FIRST.txt` once more beside the packages, because they explain how to install |
| Source ZIP | `tools/release.js source` | `...-source.zip`: this folder without anything a build made, and without the test results, which have a ZIP of their own. The PowerShell scripts of the tests are in it as text, with `.txt` added to their names (chapter 6) |
| Build record | `tools/release.js identity` | `BUILD-IDENTITY.json`: versions, tools, and size and SHA-256 of every program, input and release file |
| Check sums | `tools/release.js sums` | `SHA256SUMS.txt` over all release files |

`release` is the folder to publish, `program` the finished program folder, `work` the file list and the logs.

If you add a file to the `release` folder afterwards, renew the check sums: `node tools/release.js sums <release folder>`.

## 4. Checking the result

```
cd <new folder>/release && sha256sum -c SHA256SUMS.txt
```

Two builds from the same source and inputs give the same bytes, wherever the folders are: every file gets one fixed time
(2026-12-26 00:00 UTC), lists are sorted, and no path of the building computer goes into a file. To get the bytes of the
published files you also need the same tools, because another version of a compiler or of a compression library writes
other bytes for the same content. `BUILD-IDENTITY.json` of the release names them all. With other versions, compare
what is inside instead: `app/build.json` has the same build id when all files in `app` are the same.

The programs are not signed. That needs a paid certificate; Windows therefore shows a warning when a downloaded
Setup is opened for the first time, and `READ ME FIRST.txt` explains it.

## 5. The tests of the packages

```
bash tests/package/run.sh --inputs <folder that contains "windows"> [group ...]
```

The groups are `tools`, `files`, `repeat`, `setup`, `upgrade` and `windows`; without a name all of them run. The last three run
the real Setup and uninstaller under Wine, not under Windows, and also need the packages `wine64`, `xvfb` and
`imagemagick`. The first lines of `tests/package/run.sh` explain the options.

## 6. The tests on Windows itself

```
bash tests/windows/build.sh <new folder> <m614-windows-request.json>
```

makes a release from nothing but the Git repository of the project and nodejs.org: it takes `node.exe` from there, compiles both
solver programs, and puts the learned strategy files together. In the repository they lie packed below `strategy`, in parts of less
than 50 MB with a list of check sums. This source package does not have that folder; its strategy files are in the portable ZIP (chapter 1 says how to get them out). The two directions:

```
node tools/strategy.js pack <inputs>/windows/live540.dat strategy/live540
node tools/strategy.js unpack strategy/live540 <inputs>/windows/live540.dat
```

`.github/workflows/m614-windows.yml` of the repository does the same on a computer of GitHub and then tests the release on Windows
Server 2025 (2022 can be chosen in the request, but no round has used it): Setup, the app with ten tables, repair and uninstallation, the portable ZIP, a scan with Microsoft Defender,
and the long run. `tests/windows/run.js`, `long.js` and `read.js` explain in their first lines how it is started and read.
`tests/windows/in-wine.sh` runs the same test programs in Wine first; that proves the test programs, not Windows.

### The four PowerShell scripts

Four small scripts help the tests on Windows. A virus scanner may not like a ZIP with scripts in it, so this source package holds them
as text: each one has `.txt` added to its name. In the Git repository of the project they have their own names.

| Script | What it is for |
|---|---|
| `tests/system/processes.ps1` | The long run on a Windows PC (`tests/system/stability.js`): lists the processes of the tested program, ends a solver process or lets one stand still. It touches nothing else |
| `tests/windows/machine.ps1` | Writes down what kind of computer the tests ran on. On GitHub it also switches the virus protection on |
| `tests/windows/display.ps1` | Sets the size of the screen and of the letters, for the tests at 125 % |
| `tests/windows/defender.ps1` | The scan with Microsoft Defender. It changes the settings of the virus protection |

Only the first one is for your own PC. The other three change settings of Windows; they are made for a computer of GitHub that is
thrown away after the test. To use a script, give it its own name again. Windows Explorer may hide the added `.txt`, so type this into a
command window in the folder `workbench`:

```
ren tests\system\processes.ps1.txt processes.ps1
```

A test that needs a script and does not find it stops at once and shows this command. On Linux two tests of the long run need the first
script as well, with a stand-in for PowerShell. There the command is `mv tests/system/processes.ps1.txt tests/system/processes.ps1`.
