# EightMax compatibility suite (Solver API 1.0, m65 design 2.5)

The proof behind `resultCompatibleWith: ["2e68f567199245a4"]` in `mwcli --capabilities` (SOLVER-API-1.0.md 3.5):
for every case below, 5.36 must reproduce the 5.35 Linux build's state file, node outputs, EV bits and gain bits
byte for byte.

| File | What |
|---|---|
| `suite.json` | the 10 cases: spec, fixed deals, threads, memory, and the `--node` / `--ev` / `--gain` requests (43) |
| `specs/` | the specs (`*.spec.json`) and requests (`*.req.json`), fixed inputs |
| `expected.json` | the expected values, recorded with the 5.35 Linux mwcli (build `2e68f567199245a4`, `producedBy`) |
| `ranges.json` | the `--ranges` checks (5.36 only): every reach equals `--node`'s, bit for bit |
| `run-compat.cjs` | the runner |
| `make-specs.cjs` | how `specs/` and `suite.json` were written; re-running it reproduces them byte for byte (it needs the first-integration specs of the 6.4 translator, `EM_COMPAT_FI`, which are not in the release tree) |

Cases: AKQ river, ICM fixture `icm8-bb-call-small`, `btn25-open`, first-integration default and light menus (6.4
Workbench translator), a flop-rooted heads-up spec with weighted ranges, a turn-rooted three-way spec, a river-rooted
heads-up spec, a cash straddle spec (protocol 5) and a deal-stream spec (`actionStreams:"deal"`, batch 8). Every
case trains to completion (`limitReached:false`) and every `--ev` ends `status:"completed"`.

## Running

```sh
node source/tests/compat/run-compat.cjs build/linux/mwcli --ranges --out compat-5.36-linux.json
node source/tests/compat/run-compat.cjs /path/to/5.35/mwcli --out compat-5.35-linux.json          # check of the record
node source/tests/compat/run-compat.cjs build/windows/mwcli.exe --wine --ranges --out compat-wine.json
```

Exit 0: every check passed; 1: a check failed; 2: usage. Results are written to `--out` (default
`compat-results.json` in the current directory), never into this folder. Training runs use 2 threads and at most
1024 MiB. Node outputs are compared on raw bytes; Windows programs may print CRLF, and such a check passes as
"PASS (after CRLF->LF)" and says so. `--wine` runs a Windows program under Wine with the minimal environment of the
design (`EM_WINE_HOME`, default the home directory, and `EM_WINEPREFIX`, default `.wine` in it); a Wine result is functional evidence only, never a
Windows result.

`tests/v536.test.js` runs this suite against the mwcli under test. The design also keeps a copy of the suite in the
Workbench at `tests/fixtures/m65/compat/`.

## What this suite does not cover

Every case completes within its budget. Trainings that stop at the memory limit are covered by the small-budget
tests of `tests/v536.test.js` (5.36 never trains fewer deals than the 5.35 vectors, and gives the same state wherever
the vectors complete).
