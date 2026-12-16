# EightMax 5.37: build identity

Machine-readable copy: `BUILD-IDENTITY-5.37.json` (`validation/5.37/release537.py` checks that it agrees with the
program SHA-256 constants of the release script).

## Build

| item | value | source |
|---|---|---|
| version | 5.37 | `source/VERSION` |
| build id | **`7f6da16c6019e6a4`** | `source/tools/fingerprint.js` over `source/` (VERSION, native, web, wasm, tools, tests, studies, `.github/workflows`); `build/build-info.json` |
| development commit | `559fd0d` (branch dev-5.37); its fingerprinted source is identical to commit `fe4726e70e2034dcd76f38f2ca0df6fd438abf44` of branch eightmax-5.37 | the main thread's record |
| Solver API | `1.2.0` (MINOR additions to 1.0.0; see API-COMPATIBILITY-5.37.md) | `mwcli --capabilities` |
| resultCompatibleWith | `["7f8469d8a33cab7f", "2e68f567199245a4"]` (the 5.36 release build, then 5.35's) | `mwcli --capabilities`; evidence below |

## Programs

| file in the release | SHA-256 | bytes | taken from |
|---|---|---:|---|
| `EightMax.exe` | `d0e5d98a02bc0aa98708e0b4242b0f7bf60ede2cb5d1a0437f568736bfc99c5a` | 7,437,824 | `build/windows/EightMax.exe` |
| `mwcli.exe` | `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96` | 5,364,736 | `build/windows/mwcli.exe` |
| `eqtime.exe` | `ef5e4c73d8cb4e2e407aa712d709700000ffdc03a4fe3c27e85b58d1889c4ab3` | 2,989,056 | `build/windows/eqtime.exe` |
| `gpustress.exe` | `cacef9506de6d3b5b5dc5bdea25d03fa600ca9225867e198876474b6c80cb749` | 2,841,088 | `build/windows/gpustress.exe` |
| `EightMax-Offline.html` | `506c791b0f8401d3a29b2dbac9d74272f8902cc0f743be39c993fd457ae7f92f` | 2,869,935 | `build/EightMax-Offline.html` |
| `BUILD-INFO.json` | `ba704f55b864fa0bc9f61f5897c6dd2abfdfc4b6a432072544b14ea54b2031c8` | 46,219 | `build/build-info.json` |
| `validation/5.37/linux-bin/mwcli` (Linux x86-64) | `f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3` | 4,641,712 | `build/linux/mwcli` |

The release script takes these files from the build folder and refuses any other bytes. The `*.exe` files, the
`BUILD-INFO.json` and the `EightMax-Offline.html` committed at the development tree root are the 5.36 programs (byte-identical to the
5.36 release archive); they are not 5.37 and are never packaged.

**Reproduced on CI:** the pinned-toolchain build of 5.37 Windows CI round 4 (run 49815438673) gave the Linux `mwcli`
and the Windows `mwcli.exe` above byte for byte (WINDOWS-CI-5.37-ROUND-4.md names these two); the main thread's
comparison of that run's program hashes found the other three Windows programs identical as well.

## Toolchain

| target | compiler | command |
|---|---|---|
| Linux x86-64 | gcc-13 / g++-13 `13.3.0-6ubuntu2~24.04.1` | `CC=gcc-13 CXX=g++-13 sh source/native/build.sh linux build/native.html build/linux` |
| Windows x64 | MinGW-w64 GCC 13.2 posix cross compiler (`x86_64-w64-mingw32-gcc-posix`, `-g++-posix`) | `CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix sh source/native/build.sh windows build/native.html build/windows` |
| interface bundle | Node v22.23.5 | `node source/tools/build.js build` |

Pinned package versions (the `env` block of `.github/workflows/eightmax-5.37-windows.yml`, branch eightmax-5.37):
`PIN_MINGW_GCC` 13.2.0-6ubuntu1+26.1, `PIN_MINGW_W64` 11.0.1-3build1, `PIN_BINUTILS_MINGW` 2.41.90.20240122-1ubuntu1+11.4,
`PIN_LIBZ_MINGW` 1.3.1+dfsg-1, `PIN_GCC13` 13.3.0-6ubuntu2~24.04.1, `PIN_NODE` 22.23.5. The development machine has
the same package versions installed (`dpkg-query`, checked for this record).

**The compiler matters.** The heads-up AVX2 core is compiled without `-ffp-contract=off`, so GCC decides where to fuse
multiply-add operations. With the runner's default gcc 15.2 the AVX2 float32 heads-up results differ from 5.36 (T
round 2, run 49826063202); with gcc 13.3 they are identical (probe run 49843117542, 16 of 16 cases on one AMD runner).
Build 5.37 only with the pinned toolchain above; another compiler gives another program and possibly other heads-up
bits (WINDOWS-REGRESSION-FIXES-5.37.md section 8; T-CI-5.37-ROUND-2.md).

## Evidence for resultCompatibleWith

| check | Linux | Windows | source |
|---|---|---|---|
| compatibility suite (70 checks: states, node outputs, EV and gain bits) | PASS 70/70 (local; T round 2; T round 3, run 49849110349, pinned gcc-13 runner build byte-identical to `f2ba4d20...`) | PASS 70/70 (T rounds 2 and 3, the MSYS2 runner build, not the shipped mwcli.exe); shipped mwcli.exe: compat job exit 0, no count recorded (Windows CI round 4) | `validation/5.37/T/compat-linux-T.json`; T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md; WINDOWS-CI-5.37-ROUND-4.md |
| the same suite under Wine with `mwcli.exe` | 70/70 (functional evidence only, not a Windows result) | - | `validation/5.37/T/compat-wine-T.json` |
| `--ev` identity with the 5.36 release program | PASS: 15 requests, 0 differences outside timing and memory fields (local, T round 2 and T round 3) | NOT RUN | `validation/5.37/T/ev-identity-T.json`; T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md |
| heads-up identity with the 5.36 release program | identical for the pinned toolchain only: 40 cases, 120 comparisons (local gcc 13.3 build); probe 49843117542 16/16 | NOT RUN | `validation/5.37/T/hu-identity-T.json`; T-CI-5.37-ROUND-2.md |
| heads-up identity on CI with the runner's gcc 15.2 | **FAIL** (all AVX2 float32 cases) | - | T-CI-5.37-ROUND-2.md (kept on record, not re-labelled) |
| heads-up identity on CI with the pinned gcc-13 (T round 3, run 49849110349; runner `mwcli` byte-identical to `f2ba4d20...`) | **PASS**: 40 cases, 120 comparisons, all identical | NOT RUN (the shipped mwcli.exe has no heads-up identity run) | T-CI-5.37-ROUND-3.md |

## Open

- c1d520 with the automatic AVX2 core on Windows: FAIL, OPEN (raked 8.674472795149324e-3 against the bound 6.450e-3;
  WINDOWS-REGRESSION-FIXES-5.37.md sections 4 and 8). The bound is not widened.
- T round 3 (run 49849110349, pinned gcc-13) is no longer open: PASS 21, BLOCKED 9 (GPU), FAIL 0 (T-CI-5.37-ROUND-3.md).
  Still NOT RUN: the heads-up identity with 5.36 of the shipped Windows mwcli.exe.
- GPU: BLOCKED on CI (no GPU on hosted runners); the PC test is NOT RUN.
- Thread defaults: unchanged from 5.36 and provisional until the PC results exist.
