"""EightMax Test Workbench 0.37.0 Milestone 3 - release builder (the Milestone 3.1-4.0 / 0.37.0 M1 packaging rules, unchanged).

  python3 -I tools/make-release-0370m3.py record            write release-0370-m3.json: every executable on disk, checked to be EXACTLY the
                                                            Milestone 4.0 executable (no executable is rebuilt in Milestone 3)
  python3 -I tools/make-release-0370m3.py manifest          regenerate SHA256SUMS.txt from the immutable payload
  python3 -I tools/make-release-0370m3.py package OUT.zip   package every listed file (OUT outside the tree)
  python3 -I tools/make-release-0370m3.py verify ZIP [JSON] extract ZIP into a NEW folder whose path has spaces and verify it

The payload is defined by release-integrity-policy.json (unchanged). Packaging and verification are strict: every ZIP entry listed in
SHA256SUMS.txt with its SHA-256, no unlisted payload file, tools/release-integrity.cjs passes on the extracted copy, the EightMax 5.1 engine
native/mwcli.exe is byte-identical, every executable equals the one recorded in release-0370-m3.json (= Milestone 4.0), and no EightMax 5.24
file is in the package (5.24 is described, never shipped or connected, in Milestone 3)."""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POLICY = json.loads((ROOT / 'release-integrity-policy.json').read_text(encoding='utf-8'))
STAMP = (2026, 12, 3, 22, 0, 0)
RECORD = 'release-0370-m3.json'
EXECUTABLES = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe', 'desktop/bin/EightMaxCapture.exe', 'desktop/bin/EightMaxWgc.exe', 'native/mwcli.exe', 'runtime/node/node.exe']
MWCLI = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'
FORBIDDEN_524 = {'47bfda80cc6cd2ff90b249ef828887633dea2f34bfc6166dfc5c77908b0d8c03', 'cc0ba06c1516f344055d45f52981abe6564981e5b42eb7884b3c48839e289946',
                 'd137235f9af3fb521d339f0decbefda15d6493fc2912e2226f07e99e3331e4a2', '519b0daacddff071f4a5ccd737a28e28f7a84b76b0f1a411cc13c9e0713750e4'}  # 5.24 mwcli, EightMax, gpustress, eqtime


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
    exes = {}
    for k in EXECUTABLES:
        f = ROOT / k
        if not f.is_file():
            raise SystemExit('Missing executable ' + k)
        h = sha(f)
        if h != (m40.get(k) or {}).get('sha256'):
            raise SystemExit(k + ' differs from Milestone 4.0; Milestone 3 rebuilds no executable: refused')
        exes[k] = {'sha256': h, 'milestone40Sha256': m40[k]['sha256'], 'rebuiltForMilestone3': False}
    if exes['native/mwcli.exe']['sha256'] != MWCLI:
        raise SystemExit('native/mwcli.exe is not EightMax 5.1 build 7d08acc7eb4577ee: refused')
    rel['executables'] = exes
    rel['windowsBinariesRebuilt'] = False
    p.write_text(json.dumps(rel, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('recorded', len(exes), 'executables (all identical to Milestone 4.0)')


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
    rec = {'format': 'eightmax-release-verification', 'version': 2, 'release': '0.37.0 Milestone 3', 'zip': zip_path.name, 'zipSha256': sha(zip_path), 'zipBytes': zip_path.stat().st_size}
    base = Path(tempfile.mkdtemp(prefix='em-0370m3-verify-'))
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
        rec['executables'] = {k: {'recorded': v.get('sha256'), 'matches': (root / k).is_file() and sha(root / k) == v.get('sha256'), 'sameAsMilestone40': v.get('sha256') == v.get('milestone40Sha256')} for k, v in exes.items()}
        rec['executablesUnchanged'] = bool(exes) and all(x['matches'] and x['sameAsMilestone40'] for x in rec['executables'].values())
        rec['eightMax524Shipped'] = sorted(n for n in in_zip if re.search(r'5\.24', n) and n.lower().endswith(('.exe', '.zip')) or (n.endswith('.exe') and sha(root / n) in FORBIDDEN_524))
        newmods = ['src/game-format.js', 'src/seat-model.js', 'src/position-map.js', 'src/game-state.js', 'src/engine-adapter.js', 'src/game-format-ui.js', 'RUN-0370-MILESTONE1-TESTS.cmd', 'tools/m1-0370-tests.cjs',
                   'src/sim-tournament.js', 'src/sim-audit.js', 'RUN-0370-MILESTONE2-TESTS.cmd', 'tools/m2-0370-tests.cjs', 'tests/sim-tournament-0370m2.test.cjs', 'tests/sim-window-0370m2.test.cjs', 'tests/workbench-6max-0370m2.test.cjs', 'tests/release-0370m2.test.cjs',
                   'src/sim-cash.js', 'RUN-0370-MILESTONE3-TESTS.cmd', 'tools/m3-0370-tests.cjs', 'tests/sim-cash-0370m3.test.cjs', 'tests/sim-window-0370m3.test.cjs', 'tests/workbench-cash-0370m3.test.cjs', 'tests/release-0370m3.test.cjs',
                   'tests/windows/M3-Setup-Dialog.ps1', 'docs/USER-GUIDE-0.37.0-Milestone-3.md']
        rec['milestoneFiles'] = {f: f in listed for f in newmods}
        m = rec['manifest']
        rec['ok'] = bool(rec['crcOk'] and rec['singleTopFolder'] and not rec['unsafePaths'] and not m['mismatches'] and not m['unlisted'] and not m['missing']
                         and not m['runtimeOutputInZip'] and p.returncode == 0 and rec['mwcliUnchanged'] and rec['executablesUnchanged'] and not rec['eightMax524Shipped']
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
