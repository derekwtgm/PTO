"""EightMax Test Workbench 0.37.0 Milestone 4 - release builder (the Milestone 3.1-4.0 / 0.37.0 M1-M3 packaging rules, unchanged).

  python3 -I tools/make-release-0370m4.py record            write release-0370-m4.json: every executable on disk, checked to be EXACTLY the
                                                            Milestone 4.0 / 0.37.0 M3 executable (no executable is rebuilt in Milestone 4)
  python3 -I tools/make-release-0370m4.py manifest          regenerate SHA256SUMS.txt from the immutable payload
  python3 -I tools/make-release-0370m4.py package OUT.zip   package every listed file (OUT outside the tree)
  python3 -I tools/make-release-0370m4.py verify ZIP [JSON] extract ZIP into a NEW folder whose path has spaces and verify it

The payload is defined by release-integrity-policy.json (unchanged). Packaging and verification are strict: every ZIP entry listed in
SHA256SUMS.txt with its SHA-256, no unlisted payload file, tools/release-integrity.cjs passes on the extracted copy, the EightMax 5.1 engine
native/mwcli.exe is byte-identical, every executable equals the one recorded in release-0370-m4.json (= Milestone 4.0 = 0.37.0 M3), and no
program of a newer engine is in the package: every program hash named by the 5.24 / 5.25 engine profiles (engine-profiles/*.json) is
refused, as is any .exe other than the seven recorded ones. Milestone 4 describes and inspects newer engines; it never ships or connects them."""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POLICY = json.loads((ROOT / 'release-integrity-policy.json').read_text(encoding='utf-8'))
STAMP = (2026, 12, 4, 22, 0, 0)
RECORD = 'release-0370-m4.json'
EXECUTABLES = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe', 'desktop/bin/EightMaxCapture.exe', 'desktop/bin/EightMaxWgc.exe', 'native/mwcli.exe', 'runtime/node/node.exe']
MWCLI = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'


def forbidden_programs(root):
    """Program hashes of every non-embedded engine profile (5.24, 5.25, ...): none of them may be in the package."""
    out = {}
    for f in sorted((root / 'engine-profiles').glob('*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        if d.get('adapterKind') == 'eightmax-legacy-embedded':
            continue
        for b in d['engine']['builds']:
            for name, p in b['programs'].items():
                out[p['sha256']] = d['engine']['version'] + ' ' + name
    return out


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def classify(rel):
    parts = rel.split('/')
    if parts[0] in POLICY['developmentMetadataFolders']:
        return 'development'
    if parts[-1] in POLICY['operatingSystemMetadataFiles']:
        return 'os-metadata'
    if parts[0] in POLICY['runtimeOutputFolders'] and len(parts) > 1:
        return 'runtime-output'
    return 'payload'


def payload_files():
    out = []
    for p in ROOT.rglob('*'):
        if p.is_symlink():
            raise SystemExit('Link in the package tree: ' + str(p))
        if p.is_file():
            rel = p.relative_to(ROOT).as_posix()
            if rel != 'SHA256SUMS.txt' and classify(rel) == 'payload':
                out.append(rel)
    return sorted(out)


def manifest():
    files = payload_files()
    (ROOT / 'SHA256SUMS.txt').write_text(''.join(sha(ROOT / f) + '  ' + f + '\n' for f in files), encoding='utf-8', newline='\n')
    print(len(files), 'payload files listed in SHA256SUMS.txt')


def listed_entries(root):
    rows = []
    for line in (root / 'SHA256SUMS.txt').read_text(encoding='utf-8').splitlines():
        if not line.strip():
            continue
        m = re.fullmatch(r'([0-9a-f]{64})  (.+)', line)
        if not m:
            raise SystemExit('Malformed manifest line: ' + line[:120])
        rows.append((m.group(1), m.group(2)))
    return rows


def record():
    p = ROOT / RECORD
    rel = json.loads(p.read_text(encoding='utf-8'))
    m40 = json.loads((ROOT / 'release-0362-m40.json').read_text(encoding='utf-8')).get('executables', {})
    m3 = json.loads((ROOT / 'release-0370-m3.json').read_text(encoding='utf-8')).get('executables', {})
    exes = {}
    for k in EXECUTABLES:
        f = ROOT / k
        if not f.is_file():
            raise SystemExit('Missing executable ' + k)
        h = sha(f)
        if h != (m40.get(k) or {}).get('sha256') or h != (m3.get(k) or {}).get('sha256'):
            raise SystemExit(k + ' differs from Milestone 4.0 / 0.37.0 M3; Milestone 4 rebuilds no executable: refused')
        exes[k] = {'sha256': h, 'milestone40Sha256': m40[k]['sha256'], 'milestone3Sha256': m3[k]['sha256'], 'rebuiltForMilestone4': False}
    if exes['native/mwcli.exe']['sha256'] != MWCLI:
        raise SystemExit('native/mwcli.exe is not EightMax 5.1 build 7d08acc7eb4577ee: refused')
    rel['executables'] = exes
    rel['windowsBinariesRebuilt'] = False
    p.write_text(json.dumps(rel, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('recorded', len(exes), 'executables (all identical to Milestone 4.0 and 0.37.0 M3)')


def package(out):
    out = Path(out).resolve()
    if ROOT == out or ROOT in out.parents:
        raise SystemExit('Write the ZIP outside the package tree')
    rows = listed_entries(ROOT)
    for h, name in rows:
        if sha(ROOT / name) != h:
            raise SystemExit('Manifest mismatch: ' + name)
    unlisted = sorted(set(payload_files()) - {n for _, n in rows})
    if unlisted:
        raise SystemExit('Payload files not in SHA256SUMS.txt: ' + ', '.join(unlisted[:10]))
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in [n for _, n in rows] + ['SHA256SUMS.txt']:
            zi = zipfile.ZipInfo(ROOT.name + '/' + name, date_time=STAMP)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.create_system = 3
            zi.external_attr = (0o100755 if name.endswith('.sh') else 0o100644) << 16
            z.writestr(zi, (ROOT / name).read_bytes(), compresslevel=9)
    with zipfile.ZipFile(out) as z:
        bad = z.testzip()
        n = len(z.namelist())
    if bad is not None:
        raise SystemExit('ZIP integrity failed at ' + bad)
    print(sha(out) + '  ' + out.name)
    print('entries', n, '(manifest entries', len(rows), '+ SHA256SUMS.txt)')


def verify(zip_path, json_out=None):
    zip_path = Path(zip_path).resolve()
    rec = {'format': 'eightmax-release-verification', 'version': 2, 'release': '0.37.0 Milestone 4', 'zip': zip_path.name, 'zipSha256': sha(zip_path), 'zipBytes': zip_path.stat().st_size}
    base = Path(tempfile.mkdtemp(prefix='em-0370m4-verify-'))
    dest = base / 'fresh extraction (spaces)'
    try:
        with zipfile.ZipFile(zip_path) as z:
            names = z.namelist()
            rec['entries'] = len(names)
            rec['crcOk'] = z.testzip() is None
            tops = {n.split('/')[0] for n in names}
            rec['singleTopFolder'] = len(tops) == 1
            rec['unsafePaths'] = [n for n in names if n.startswith('/') or '..' in n.split('/') or '\\' in n or ':' in n]
            z.extractall(dest)
            for zi in z.infolist():
                mode = (zi.external_attr >> 16) & 0o777
                if mode and not zi.is_dir():
                    os.chmod(dest / zi.filename, mode)
        root = dest / sorted(tops)[0]
        rows = listed_entries(root)
        listed = {n for _, n in rows}
        in_zip = {n.split('/', 1)[1] for n in names if '/' in n and not n.endswith('/')}
        rec['manifest'] = {'entries': len(rows), 'mismatches': [n for h, n in rows if not (root / n).is_file() or sha(root / n) != h],
                           'unlisted': sorted(in_zip - listed - {'SHA256SUMS.txt'}), 'missing': sorted(listed - in_zip),
                           'runtimeOutputInZip': sorted(n for n in in_zip if classify(n) != 'payload')}
        node = os.environ.get('EIGHTMAX_NODE', 'node')
        p = subprocess.run([node, str(root / 'tools' / 'release-integrity.cjs'), '--root', str(root), '--json', str(base / 'integrity.json')], capture_output=True, text=True)
        rec['releaseIntegrity'] = {'exitCode': p.returncode, 'summary': p.stdout.strip().splitlines()[0] if p.stdout.strip() else p.stderr.strip()[:300]}
        mw = root / 'native' / 'mwcli.exe'
        rec['mwcliSha256'] = sha(mw) if mw.is_file() else None
        rec['mwcliUnchanged'] = rec['mwcliSha256'] == MWCLI
        exes = json.loads((root / RECORD).read_text(encoding='utf-8')).get('executables', {})
        rec['executables'] = {k: {'recorded': v.get('sha256'), 'matches': (root / k).is_file() and sha(root / k) == v.get('sha256'), 'sameAsMilestone40': v.get('sha256') == v.get('milestone40Sha256') == v.get('milestone3Sha256')} for k, v in exes.items()}
        rec['executablesUnchanged'] = bool(exes) and all(x['matches'] and x['sameAsMilestone40'] for x in rec['executables'].values())
        forb = forbidden_programs(root)
        rec['newerEngineProgramsShipped'] = sorted(n for n in in_zip if (re.search(r'5\.2\d', n) and n.lower().endswith(('.exe', '.zip'))) or sha(root / n) in forb)
        rec['unexpectedExecutables'] = sorted(n for n in in_zip if n.lower().endswith(('.exe', '.dll')) and n not in exes and not re.fullmatch(r'evidence/.*/EightMaxWorkbench\.exe', n))
        rec['forbiddenProgramHashes'] = len(forb)
        newmods = ['src/game-format.js', 'src/seat-model.js', 'src/position-map.js', 'src/game-state.js', 'src/engine-adapter.js', 'src/game-format-ui.js', 'RUN-0370-MILESTONE1-TESTS.cmd', 'tools/m1-0370-tests.cjs',
                   'src/sim-tournament.js', 'src/sim-audit.js', 'RUN-0370-MILESTONE2-TESTS.cmd', 'tools/m2-0370-tests.cjs', 'tests/sim-tournament-0370m2.test.cjs', 'tests/sim-window-0370m2.test.cjs', 'tests/workbench-6max-0370m2.test.cjs', 'tests/release-0370m2.test.cjs',
                   'src/sim-cash.js', 'RUN-0370-MILESTONE3-TESTS.cmd', 'tools/m3-0370-tests.cjs', 'tests/sim-cash-0370m3.test.cjs', 'tests/sim-window-0370m3.test.cjs', 'tests/workbench-cash-0370m3.test.cjs', 'tests/release-0370m3.test.cjs',
                   'tests/windows/M3-Setup-Dialog.ps1', 'docs/USER-GUIDE-0.37.0-Milestone-3.md',
                   'src/engine-compat.js', 'src/engine-inspector.js', 'src/engine-registry.js', 'src/strategy-import.js', 'src/strategy-validate.js', 'src/solver-interface.js', 'src/engine-management-ui.js',
                   'engine-profiles/eightmax-5.25.json', 'engine-profiles/eightmax-5.24.json', 'engine-profiles/eightmax-5.1-embedded.json', 'tools/engine-tools-0370m4.cjs', 'tools/m4-0370-tests.cjs',
                   'RUN-0370-MILESTONE4-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M4-TESTS.txt', 'tests/engine-compat-0370m4.test.cjs', 'tests/engine-inspector-0370m4.test.cjs', 'tests/strategy-import-0370m4.test.cjs',
                   'tests/solver-interface-0370m4.test.cjs', 'tests/isolation-0370m4.test.cjs', 'tests/engine-management-ui-0370m4.test.cjs', 'tests/release-0370m4.test.cjs',
                   'docs/USER-GUIDE-0.37.0-Milestone-4.md', 'docs/ENGINE-ADAPTER-INTERFACE-0.37.0-M4.md', 'docs/STRATEGY-IMPORT-FORMATS-0.37.0-M4.md', 'docs/SOLVER-INTERFACE-0.37.0-M4.md']
        rec['milestoneFiles'] = {f: f in listed for f in newmods}
        m = rec['manifest']
        rec['ok'] = bool(rec['crcOk'] and rec['singleTopFolder'] and not rec['unsafePaths'] and not m['mismatches'] and not m['unlisted'] and not m['missing']
                         and not m['runtimeOutputInZip'] and p.returncode == 0 and rec['mwcliUnchanged'] and rec['executablesUnchanged'] and not rec['newerEngineProgramsShipped'] and not rec['unexpectedExecutables'] and rec['forbiddenProgramHashes'] >= 8
                         and all(rec['milestoneFiles'].values()))
        rec['extractedTo'] = 'a new temporary folder whose path contains spaces (deleted afterwards)'
    finally:
        shutil.rmtree(base, ignore_errors=True)
    text = json.dumps(rec, indent=1)
    if json_out:
        Path(json_out).write_text(text + '\n', encoding='utf-8')
    print(text)
    if not rec['ok']:
        raise SystemExit(1)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    if a[0] == 'record':
        record()
    elif a[0] == 'manifest':
        manifest()
    elif a[0] == 'package' and len(a) == 2:
        package(a[1])
    elif a[0] == 'verify' and len(a) in (2, 3):
        verify(a[1], a[2] if len(a) == 3 else None)
    else:
        raise SystemExit(__doc__)
