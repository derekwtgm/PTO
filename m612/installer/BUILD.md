# How to build EightMax Workbench

One command makes every file of a release from this source package. This page says what you need, where each input comes
from, and how to check that you got the same files. All paths are relative to the folder `m612`.

## 1. The computer

Ubuntu 24.04 with these packages, and Node.js 22.2 or later from <https://nodejs.org> (the one in Ubuntu is too old):

```
sudo apt install g++-mingw-w64-x86-64-posix libz-mingw-w64-dev nsis python3 unzip
```

Nothing is downloaded during the build, and Windows is not needed.

## 2. The input files

Five files are not compiled here. Put them into a folder `inputs/windows`. The build compares each one with its SHA-256
in `tools/inputs.json` and stops when one is different.

| File | Where it comes from |
|---|---|
| `node.exe`, `LICENSE` | <https://nodejs.org/dist/v22.23.5/node-v22.23.5-win-x64.zip>, unchanged. SHA-256 of the ZIP: `4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3` |
| `PROVENANCE.json` | `app/runtime/PROVENANCE.json` of any released portable ZIP. It only records where `node.exe` was taken from |
| `mwcli.exe`, `EightMax.exe` | the EightMax solver 5.39: take them from a released portable ZIP (`app/solver`), or compile them as below |

### Compiling the solver

Its source is `EightMax-solver-5.39-source.zip`, which belongs to every release of this app. (In the Git repository of the
project it is the folder `EightMax` of the branch `eightmax-5.39`, commit `b50e2efc33994a8072d5712c1c34c2f9ccfd99c6`.)
Unpack it into an empty folder. The two commands take three to four minutes:

```
cd EightMax
node source/tools/build.js build
CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix \
  sh source/native/build.sh windows "$PWD/build/native.html" "$PWD/build/windows"
```

`build/windows` then holds both programs. With GCC 13.2.0-6ubuntu1+26.1 and zlib 1.3.1+dfsg-1 they are the pinned files,
byte for byte.

## 3. The build

```
bash tools/build.sh --inputs <folder that contains "windows"> --out <new folder> --manual "<the manual>.pdf"
```

It takes about two minutes. Without `--manual` it uses `docs/User Manual.pdf`. A release is refused when there is no
manual; `--test-build` puts a page marked PLACEHOLDER in its place and adds `TEST` to every file name. Test builds must
not be published.

The manual is printed from `docs/manual` with a browser, and the browser writes the time into the PDF. To repeat a published
build, use the `User Manual.pdf` of that release.

| Step | Made by | Result |
|---|---|---|
| Program folder | `tools/tree.js` | `program/app` with `build.json`. The build id is a hash over all files in `app` |
| Texts | `tools/release.js texts` | `READ ME FIRST.txt` and `User Manual.pdf` |
| File list | `tools/pack.js manifest` | `work/manifest.txt`: SHA-256, size and path of every file |
| Launcher | `launcher/build.sh` | `EightMax Workbench.exe`, which carries the file list and checks the files at every start |
| Packed copy | `tools/pack.js repair` | `repair.dat`, from which the launcher puts back missing or changed files |
| Setup | `installer/setup.nsi` | `...-Setup.exe` with a solid LZMA archive. Installs for one user, without administrator rights |
| Portable ZIP | `tools/zip.js` | `...-portable.zip` with one folder, `EightMax Workbench` |
| Texts to read first | `tools/build.sh` | the manual and `READ ME FIRST.txt` once more beside the packages, because they explain how to install |
| Source ZIP | `tools/release.js source` | `...-source.zip`: this folder without anything a build made, and without the test results, which have a ZIP of their own |
| Build record | `tools/release.js identity` | `BUILD-IDENTITY.json`: versions, tools, and size and SHA-256 of every program, input and release file |
| Check sums | `tools/release.js sums` | `SHA256SUMS.txt` over all release files |

`release` is the folder to publish, `program` the finished program folder, `work` the file list and the logs.

If you add a file to the `release` folder afterwards, renew the check sums: `node tools/release.js sums <release folder>`.

## 4. Checking the result

```
cd <new folder>/release && sha256sum -c SHA256SUMS.txt
```

Two builds from the same source and inputs give the same bytes, wherever the folders are: every file gets one fixed time
(2026-12-22 00:00 UTC), lists are sorted, and no path of the building computer goes into a file. To get the bytes of the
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
