# EightMax 5.37 Windows CI round 4 (run 49815438673)

Development checkpoint 4, commit fe4726e7, build 7f6da16c6019e6a4 (the final 5.37 build). Results: eightmax-537-results/49815438673.

| job | outcome |
|---|---|
| build-linux (ubuntu-24.04, pinned gcc-13 13.3.0-6ubuntu2~24.04.1) | success; build id 7f6da16c6019e6a4 |
| build-windows (pinned MinGW-w64 GCC 13.2 posix cross build) | success |
| compat (Windows) | exit 0 |
| regression (Windows) | 933 passed, 1 failed, 113 skipped, 0 timed out (passed on retry: 0) |
| publish | the outcome gate failed because regression failed (results pushed) |

**The pinned-toolchain CI build reproduces the development builds byte for byte:** Linux mwcli
f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3 and Windows mwcli.exe
15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96 (sha256.txt). The "DIFFERENT" lines of sha256-vs-sums.txt
compare with the older Windows programs still committed in the tree (an earlier build), not with the 5.37 development build.

- The one failure is unchanged from rounds 2 and 3: v520_hu, tools/c1d520.js --presets Ks7d2c with the automatic AVX2+FMA
  heads-up core: raked difference 8.674472795149324e-3 against the bound 6.450e-3, the same number as before (deterministic).
  The bound is not widened. It remains an OPEN failure, not a pass (WINDOWS-REGRESSION-FIXES-5.37.md sections 4 and 8).
- v537_ev 4/4; v537_hu 7 pass, 1 skipped (the 5.36 reference program is a Linux program); v536 11 pass, 1 skipped; v536_hu 6/6.
- v52 and v55 diagnostics: exit 0.
