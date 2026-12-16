# EightMax 5.37 bundled in Workbench 0.37.0 Milestone 6.6 (package R-W1): checks at bundling

Program: `solvers/eightmax-5.37/mwcli.exe` = `build/windows/mwcli.exe` of the 5.37 final build `7f6da16c6019e6a4`
(5,364,736 bytes, SHA-256 `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96`, the program SHA-256 recorded
inside `../engine-manifest-537/windows-x64.ENGINE-MANIFEST.json`). Linux build of the same source: `build/linux/mwcli`
(SHA-256 `f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3`, not bundled).

| file | what | how |
|---|---|---|
| `windows-wine-build-id.txt` | `mwcli.exe --build-id` (CRLF), exit 0 | Wine 9.0, minimal environment of m65-design 0.2 (`env -i HOME=<scratch>/whome PATH=/usr/bin:/bin WINEPREFIX=<scratch>/wine2 WINEDEBUG=-all wine mwcli.exe --build-id`), on a temporary copy |
| `windows-wine-capabilities.json` | `mwcli.exe --capabilities`, exit 0 | the same Wine environment |
| `linux-capabilities.json` | `mwcli --capabilities` of the Linux build, exit 0 | run natively |

Wine output is functional evidence only, never a Windows PASS. The two capability documents are equal except
`platform` (windows-x64 / linux-x64) and `huSolver.cores` order / `huSolver.autoCore` (Windows under Wine: `["avx2","sse","gen"]`,
`avx2`; Linux: `["gen","sse","avx2"]`, `gen`). Both: apiVersion `1.2.0`, version `5.37`, build `7f6da16c6019e6a4`,
resultCompatibleWith `["7f8469d8a33cab7f","2e68f567199245a4"]`, `features.evPolicies` `["average","current","averageThenCurrent"]`.
