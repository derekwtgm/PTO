# Milestone 6.6 release CI, round r7 (run 49964783825): PASS (PASS 8) - the published build

Overlay head 1cd9a8e (Workbench dev commit 1cd9a8e8a62d6b0ca00b4116ca08fc86841e22e9: the r4-r6 fixes and the strategy-store fix
of endurance round e4 with its review fixes). Verdict `verdict.md`: overall PASS, every one of the 8 items PASS.

- package: ZIP `5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9` (95,675,811 bytes; 2696 entries, the longest
  120 characters), built twice byte-identical, verified from a fresh extraction; evidence-beside archive
  `6185343f55134dec98ef946fb4f1fc7a4bbdcfa3c0472ecdb56ac3e23d596d8b` (13,240,511 bytes, 55 files); ZIP + beside archive = the tree manifest.
- combined package: `abfc6716a61353207241de1ebd80a4ae198ff880f5032f9abed9653bd1b4471c` (95,745,180 bytes), built twice
  byte-identical, verified.
- Both equal, byte for byte, to the local build of the same tree (package, combined, verify, verify-beside, combined verify: exit 0).
  The published files are those local files; their SHA-256s are the CI SHA-256s above.
- clean folder (Windows, a path with spaces and a non-ASCII character, bundled Node.js runtime only, no Python): 2158 tests,
  1973 pass, 0 fail, 0 cancelled, 185 skipped (`clean-suite-result.json`). The 185 skipped tests are **not passes**; their reasons,
  counted, are in `clean-skip-reasons.txt` (Linux-only fakes and /proc checks, the Linux real engines, Python, Mono, FFmpeg,
  Playwright, PowerShell 7 not present on the clean machine by design). Among the tests that RAN and passed on Windows:
  "M6.6 R-W1 REAL Windows: the bundled 5.37 verifies (build, --capabilities 1.2.0) and is the default; the launcher identity names it;
  5.36 selectable" and "M6.6 P REAL Windows: the bundled 5.37, 5.36, 5.35 and 5.1 rollback engines - chunked, paused + resumed,
  store-continued, killed + recovered == uninterrupted".
- matrix: WB6.5+5.36, WB6.6+5.36, WB6.6+5.37, WB6.6+5.35 legacy, WB6.6+5.1 rollback: all PASS.

Local full suite of the same commit (Linux, real Linux engines 5.36 and 5.37 set): 2154 tests, 2008 pass, 0 fail, 146 skipped.

Release CI history: r1 FAIL, r2 FAIL, r3 CANCELLED, r4 FAIL, r5 CANCELLED, r6 PASS (superseded tree), r7 PASS. Every round is
recorded in its folder. A PASS of the release CI is not full acceptance: endurance and the PC hardware tests are separate.
