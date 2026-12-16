EightMax 5.37 package S2 (m66-design 3.1): evidence for build 94e4ca4f56a7eba9 (Linux build/linux/mwcli, Windows build/windows/*.exe).
The build after the adversarial review of S2 (earlier S2 builds: 91bd2b4c5153b6e3, 2c03b20574616669).

offpath-ev-537.cjs / .json / .log   reference-game validation of policy averageThenCurrent (MATHEMATICAL-VALIDATION-5.37.md sections 3-4);
                                    tool version 2: adds the own-model references refOwnBestResponse / refOwnEquilibriumContinuation
ev-identity-537.cjs / .json / .log  15 --ev requests 5.36 completes: new program vs the 5.36 RELEASE program 7f8469d8a33cab7f
                                    (validation/5.36/linux-bin/mwcli): 0 differences outside timing and memory fields
compat-linux-S2.json / .log         the 5.36 compatibility suite with --ranges, 70 of 70 PASS
rerun-evidence.sh                   the commands of the three items above (solver runs at most 2 threads)
memory-64M.txt, memory-537.sh,      peak memory and time of sampled --ev on the deep reference game at 2M (5.36 release and new),
  rss.py, moments-sizeof.cpp        16M and 64M samples (new); the 5.36 accumulator size used for the computed (not measured) 64M figure
linux-tests/                        final.sh (the commands), self-tests (selftest/), regression TAP: regress-S2-touched (v537_ev, v536),
                                    regress-S2-ev (16 files that call --ev or the EV routes); *-91bd: the same on the first S2 build
                                    91bd2b4c5153b6e3 (v41 FAIL there, the reason for the v41 expectation change).
wine/                               Wine functional evidence only (not a Windows result): --build-id, --capabilities, two averageThenCurrent
                                    requests (exact with foldCheck, sampled) on a ladder state that reaches current rows: same bits as Linux
build-linux.log, build-windows.log  build output (6 and 4 warnings, as before); programs-sha256.txt, programs-sizes.txt, linux-build-id.txt
