# Milestone 6.6 release CI, round r5 (run 49949006792): CANCELLED (PASS 7, CANCELLED 1)

Overlay head aa44e6c (Windows install rename retry and its explanations). Verdict `verdict.md`: overall NOT PASS.

- package: ZIP `cdfd3af8c13251ef186f7c7b28892e2cfa1bf0963ab296c2975f42de26e92614` and combined package
  `e7a295221ae3093004e8821d6885ae22d87242f05718dfbf7dda1db95732d8af`, each built twice byte-identical and verified; both equal
  to the local build of the same tree (package, combined, verify, verify-beside and combined verify all exit 0).
- matrix: all five cells PASS.
- clean folder: **CANCELLED** by hand. The local full suite of aa44e6c (2128 tests, 1981 pass, **1 fail**, 146 skipped) found the
  standalone `START.html` stale: it embeds `src/solver-explain-0370m66.js`, changed in aa44e6c, and was not rebuilt
  (`tests/release-consistency.test.cjs`, "standalone START.html is exactly what tools/build.py produces"). That check needs
  Python and is NOT RUN in the clean folder (no Python there by design), so the clean job could not have caught it; the r5
  package would have shipped a START.html without the three new explanations. Not usable for the release.

Fixed in dev commit 5037b5d (START.html rebuilt with tools/build.py; docs; manifest). Round r6 runs on 5037b5d.
CANCELLED is not a pass, and nothing of r5 is used for the release.
