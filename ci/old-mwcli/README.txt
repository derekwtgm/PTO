Unchanged earlier Windows mwcli.exe programs for the 5.36 Windows regression job (.github/workflows/eightmax-5.36-windows.yml).
Outside EightMax/: not part of the 5.36 build fingerprint (source/tools/fingerprint.js) and not shipped.
Each file is EightMax/mwcli.exe of the delivered EightMax-Windows-<version>.zip, byte for byte; its SHA-256 is the one in
that archive's SHA256SUMS.txt and is checked again by the workflow before use.
  5.13  EightMax-Windows-5.13.zip (sha256 e9ce4400488f42e6d53c5de6a259486bc8eb65238e3572c1d3664660dce9ef7c)  -> EM_TEST_MWCLI_513 (v514.test.js)
  5.14  EightMax-Windows-5.14.zip (sha256 434e05cd2b137f9fbd9896c004f1185b95f5b89e41a0236d96b199fe3d163485)  -> EM_TEST_MWCLI_514 (v515.test.js)
  5.15  EightMax-Windows-5.15.zip (sha256 dbf88659928da424651349798f5913164490850398b68e10470a6d7a72c9cf7a)  -> EM_TEST_MWCLI_515 (v516.test.js)
5.16 and 5.17 are not here on purpose: v517/v518 copy the old program to a temporary name without an extension, which
Windows (libuv) never starts, so EM_TEST_MWCLI_516/517 cannot help; those tests need a test change.
