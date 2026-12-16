Unchanged earlier Windows mwcli.exe programs for the 5.36 and 5.37 Windows regression jobs (.github/workflows/eightmax-5.36-windows.yml, eightmax-5.37-windows.yml).
Outside EightMax/: not part of the 5.36 build fingerprint (source/tools/fingerprint.js) and not shipped.
Each file is EightMax/mwcli.exe of the delivered EightMax-Windows-<version>.zip, byte for byte; its SHA-256 is the one in
that archive's SHA256SUMS.txt and is checked again by the workflow before use.
  5.13  EightMax-Windows-5.13.zip (sha256 e9ce4400488f42e6d53c5de6a259486bc8eb65238e3572c1d3664660dce9ef7c)  -> EM_TEST_MWCLI_513 (v514.test.js)
  5.14  EightMax-Windows-5.14.zip (sha256 434e05cd2b137f9fbd9896c004f1185b95f5b89e41a0236d96b199fe3d163485)  -> EM_TEST_MWCLI_514 (v515.test.js)
  5.15  EightMax-Windows-5.15.zip (sha256 dbf88659928da424651349798f5913164490850398b68e10470a6d7a72c9cf7a)  -> EM_TEST_MWCLI_515 (v516.test.js)
  5.16  EightMax-Windows-5.16.zip (sha256 e22eabf970d770897b7120339bfece276fc587bf0eaef7100d156fc83ef60c3e)  -> EM_TEST_MWCLI_516 (v517.test.js, 5.37 only)
  5.17  EightMax-Windows-5.17.zip (sha256 c46b7e821f01ebd9823020f4bcb9fe82842d36fd61ab392eed4abcac35ac8eb0)  -> EM_TEST_MWCLI_517 (v518.test.js, 5.37 only)
5.16 and 5.17 were added for 5.37: the 5.37 v517/v518 tests copy the old program to a name ending in .exe on Windows, so these
programs can start there. The 5.36 tests cannot use them (they copy to a name without .exe), and the 5.36 workflow does not set them.
