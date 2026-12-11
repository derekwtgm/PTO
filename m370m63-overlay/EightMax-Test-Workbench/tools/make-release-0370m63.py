"""EightMax Test Workbench 0.37.0 Milestone 6.3 - release builder (the packaging rules of Milestones 3.1-6.2, unchanged).

  python3 -I tools/make-release-0370m63.py record            write the executables of release-0370-m63.json: every executable on disk is EITHER
                                                             exactly the Milestone 6.2 executable OR one of those Milestone 6.3 rebuilt ON
                                                             WINDOWS (the desktop host and the capture tool, which share desktop/CaptureService.cs),
                                                             with the same SHA-256 as the CI build record evidence/0.37.0-m63/build/m63-build.json,
                                                             evidence/build-evidence.json naming it, and the C# sources on disk identical to the
                                                             sources that build compiled (its build-evidence-ci.json)
  python3 -I tools/make-release-0370m63.py manifest          regenerate SHA256SUMS.txt from the immutable payload
  python3 -I tools/make-release-0370m63.py package OUT.zip   package every listed file (OUT outside the tree)
  python3 -I tools/make-release-0370m63.py verify ZIP [JSON] extract ZIP into a NEW folder whose path has spaces and verify it

Strict as before: every ZIP entry listed in SHA256SUMS.txt with its SHA-256, no unlisted payload file, tools/release-integrity.cjs passes on the
extracted copy, the EightMax 5.1 engine native/mwcli.exe is byte-identical, every executable equals the one recorded in release-0370-m63.json
(Milestone 6.2, or the Milestone 6.3 Windows rebuild), and no program of a newer engine is in the package. Milestone 6.3 connects no solver."""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POLICY = json.loads((ROOT / 'release-integrity-policy.json').read_text(encoding='utf-8'))
STAMP = (2026, 12, 7, 21, 0, 0)
RECORD = 'release-0370-m63.json'
PREVIOUS = 'release-0370-m62.json'
BUILD = 'evidence/0.37.0-m63/build/m63-build.json'
BUILD_EVIDENCE_CI = 'evidence/0.37.0-m63/build/build-evidence-ci.json'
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


def rebuilt_ok(root, k, h):
    """None when executable k with hash h is the Milestone 6.3 Windows rebuild of the shipped sources; otherwise the reason it is not."""
    b = json.loads((root / BUILD).read_text(encoding='utf-8-sig'))
    bci = json.loads((root / BUILD_EVIDENCE_CI).read_text(encoding='utf-8-sig'))
    if k not in b.get('shippedFromThisBuild', []):
        return 'not rebuilt in Milestone 6.3'
    if b['executables'][k]['sha256'] != h:
        return 'differs from the Windows CI build ' + str(b['ci']['runId'])
    if not str(b.get('buildHost', '')).startswith('Windows'):
        return 'the build record does not name a Windows build host'
    ev = json.loads((root / 'evidence/build-evidence.json').read_text(encoding='utf-8'))
    o = ev['outputs'].get(k) or {}
    if o.get('sha256') != h or o.get('crossCompiled') is not False or (o.get('rebuiltIn') or {}).get('milestone') != '0.37.0-milestone-6.3' or (bci.get('outputs', {}).get(k) or {}).get('sha256') != h:
        return 'evidence/build-evidence.json does not record this Windows build'
    for src, sh in (o.get('sourceHashes') or {}).items():
        if not (root / src).is_file() or sha(root / src) != sh or ((bci['outputs'][k].get('sourceHashes') or {}).get(src)) != sh:
            return src + ' differs from the source the Windows build compiled'
    if not o.get('sourceHashes'):
        return 'no source hashes recorded'
    return None


def record():
    p = ROOT / RECORD
    rel = json.loads(p.read_text(encoding='utf-8'))
    m5 = json.loads((ROOT / PREVIOUS).read_text(encoding='utf-8')).get('executables', {})
    exes, rebuilt = {}, {}
    for k in EXECUTABLES:
        f = ROOT / k
        if not f.is_file():
            raise SystemExit('Missing executable ' + k)
        h = sha(f)
        if h == (m5.get(k) or {}).get('sha256'):
            exes[k] = {'sha256': h, 'milestone62Sha256': m5[k]['sha256'], 'rebuiltForMilestone63': False}
            continue
        why = rebuilt_ok(ROOT, k, h)
        if why:
            raise SystemExit(k + ' differs from Milestone 6.2 and is not an accepted Milestone 6.3 Windows rebuild (' + why + '): refused')
        exes[k] = {'sha256': h, 'milestone62Sha256': m5[k]['sha256'], 'rebuiltForMilestone63': True}
        rebuilt[k] = rel['rebuiltExecutables'][k]
        if rebuilt[k]['sha256'] != h or rebuilt[k]['replaces'] != m5[k]['sha256']:
            raise SystemExit(k + ': rebuiltExecutables in ' + RECORD + ' does not match the file / the Milestone 6.2 binary')
    if exes['native/mwcli.exe']['sha256'] != MWCLI:
        raise SystemExit('native/mwcli.exe is not EightMax 5.1 build 7d08acc7eb4577ee: refused')
    if set(rebuilt) != set(rel.get('rebuiltExecutables', {})):
        raise SystemExit('rebuiltExecutables lists ' + ', '.join(sorted(rel.get('rebuiltExecutables', {}))) + ' but the rebuilt files on disk are ' + ', '.join(sorted(rebuilt)))
    rel['executables'] = exes
    rel['windowsBinariesRebuilt'] = bool(rebuilt)
    p.write_text(json.dumps(rel, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('recorded', len(exes), 'executables:', len(rebuilt), 'rebuilt on Windows in Milestone 6.3 (' + ', '.join(sorted(rebuilt)) + '), the others identical to Milestone 6.2')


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
    rec = {'format': 'eightmax-release-verification', 'version': 2, 'release': '0.37.0 Milestone 6.3', 'zip': zip_path.name, 'zipSha256': sha(zip_path), 'zipBytes': zip_path.stat().st_size}
    base = Path(tempfile.mkdtemp(prefix='em-0370m63-verify-'))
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
        m5x = json.loads((root / PREVIOUS).read_text(encoding='utf-8')).get('executables', {})
        rec['executables'] = {k: {'recorded': v.get('sha256'), 'matches': (root / k).is_file() and sha(root / k) == v.get('sha256'),
                                  'sameAsMilestone62': v.get('sha256') == (m5x.get(k) or {}).get('sha256'),
                                  'windowsRebuild': None if v.get('sha256') == (m5x.get(k) or {}).get('sha256') else (rebuilt_ok(root, k, v.get('sha256')) or 'ok')} for k, v in exes.items()}
        rec['rebuiltInMilestone63'] = sorted(k for k, x in rec['executables'].items() if x['windowsRebuild'] == 'ok')
        rec['executablesAccountedFor'] = bool(exes) and len(exes) == 7 and all(x['matches'] and (x['sameAsMilestone62'] or x['windowsRebuild'] == 'ok') for x in rec['executables'].values())
        forb = forbidden_programs(root)
        rec['newerEngineProgramsShipped'] = sorted(n for n in in_zip if (re.search(r'5\.2\d', n) and n.lower().endswith(('.exe', '.zip'))) or sha(root / n) in forb)
        rec['unexpectedExecutables'] = sorted(n for n in in_zip if n.lower().endswith(('.exe', '.dll')) and n not in exes and not re.fullmatch(r'evidence/.*/EightMaxWorkbench\.exe', n))
        rec['forbiddenProgramHashes'] = len(forb)
        newmods = ['src/game-format.js', 'src/seat-model.js', 'src/position-map.js', 'src/game-state.js', 'src/engine-adapter.js', 'src/game-format-ui.js', 'RUN-0370-MILESTONE1-TESTS.cmd', 'tools/m1-0370-tests.cjs',
                   'src/sim-tournament.js', 'src/sim-audit.js', 'RUN-0370-MILESTONE2-TESTS.cmd', 'tools/m2-0370-tests.cjs', 'tests/sim-tournament-0370m2.test.cjs', 'tests/sim-window-0370m2.test.cjs', 'tests/workbench-6max-0370m2.test.cjs', 'tests/release-0370m2.test.cjs',
                   'src/sim-cash.js', 'RUN-0370-MILESTONE3-TESTS.cmd', 'tools/m3-0370-tests.cjs', 'tests/sim-cash-0370m3.test.cjs', 'tests/sim-window-0370m3.test.cjs', 'tests/workbench-cash-0370m3.test.cjs', 'tests/release-0370m3.test.cjs',
                   'tests/windows/M3-Setup-Dialog.ps1', 'docs/USER-GUIDE-0.37.0-Milestone-3.md',
                   'src/tournament-structure.js', 'src/icm.js', 'src/tournament-ui.js', 'tools/tournament-campaign-0370m5.cjs', 'tools/tournament-session-windows-0370m5.cjs', 'tools/icm-reference-0370m5.py',
                   'tools/m5-0370-tests.cjs', 'RUN-0370-MILESTONE5-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M5-TESTS.txt', 'release-0370-m5.json', 'examples/icm/icm-reference-0370m5.json', 'docs/EightMax-0.37.0-Milestone-5-ICM-Validation.md', 'docs/EightMax-0.37.0-Milestone-5-Development-Report.md', 'docs/EightMax-0.37.0-Milestone-5-Deferred-Tests.md',
                   'tests/tournament-structure-0370m5.test.cjs', 'tests/tournament-session-0370m5.test.cjs', 'tests/tournament-tracking-0370m5.test.cjs', 'tests/tournament-campaign-0370m5.test.cjs',
                   'tests/icm-0370m5.test.cjs', 'tests/tournament-ui-0370m5.test.cjs', 'tests/windows/M5-Setup-Dialog.ps1', 'tests/release-0370m5.test.cjs', 'docs/USER-GUIDE-0.37.0-Milestone-5.md', 'docs/TOURNAMENT-RULES-0.37.0-M5.md', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md']
        newmods += ['tools/m6-0370-tests.cjs', 'tools/state-oracle-0370m6.cjs', 'tools/profile-0370m6.cjs', 'RUN-0370-MILESTONE6-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6-TESTS.txt', 'release-0370-m6.json',
                    'evidence/0.37.0-m61/build/m61-build.json', 'evidence/0.37.0-m6/build/build-evidence-ci.json', 'tests/input-safety-0370m6.test.cjs', 'tests/outcome-classes-0370m6.test.cjs', 'tests/state-oracle-0370m6.test.cjs', 'tests/late-frame-0370m6.test.cjs', 'tests/cross-check-0370m6.test.cjs', 'tools/cross-check-0370m6.cjs', 'tools/saved-tournament-0370m6.cjs',
                    'tests/ocr-cache-0370m6.test.cjs', 'tests/memory-growth-0370m6.test.cjs', 'tests/release-0370m6.test.cjs', 'tests/windows/M6-Process-Ownership.ps1', 'tests/windows/M6-Setup-Dialog.ps1',
                    'docs/USER-GUIDE-0.37.0-Milestone-6.md', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md', 'evidence/0.37.0-m6/build/m6-build.json']
        newmods += ['tools/m61-0370-tests.cjs', 'RUN-0370-MILESTONE6.1-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.1-TESTS.txt', 'release-0370-m61.json', 'evidence/0.37.0-m61/build/build-evidence-ci.json', 'src/boundary-trace.js',
                    'tools/host-trace-0370m61.cjs', 'tools/host-contention-probe-0370m61.cjs', 'tools/make-release-0370m61.py', 'tests/release-0370m61.test.cjs', 'tests/m61-runner-0370.test.cjs', 'tests/run-abort-0370m61.test.cjs',
                    'tests/press-trace-0370m61.test.cjs', 'tests/dealer-trace-0370m61.test.cjs', 'tests/boundary-trace-0370m61.test.cjs', 'tests/memory-roles-0370m61.test.cjs', 'tests/host-trace-0370m61.test.cjs', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.1.md']
        newmods += ['tools/m62-0370-tests.cjs', 'RUN-0370-MILESTONE6.2-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.2-TESTS.txt', PREVIOUS, 'evidence/0.37.0-m62/build/m62-build.json', 'evidence/0.37.0-m62/build/build-evidence-ci.json',
                    'tools/tear-probe-0370m62.cjs', 'tools/boundary-replay-0370m62.cjs', 'tools/make-release-0370m62.py', 'tests/release-0370m62.test.cjs', 'tests/m62-runner-0370.test.cjs',
                    'tests/seating-replay-0370m62.test.cjs', 'tests/memory-retention-0370m62.test.cjs', 'tests/tear-probe-0370m62.test.cjs', 'tests/raise-modes-0370m62.test.cjs', 'tests/exclusive-window-0370m62.test.cjs',
                    'tests/host-probe-0370m62.test.cjs', 'tests/host-slots-0370m62.test.cjs', 'tools/evidence-frames-0370m62.cjs', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md']
        newmods += ['tools/m63-0370-tests.cjs', 'tools/capacity-0370m63.cjs', 'RUN-0370-MILESTONE6.3-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.3-TESTS.txt', RECORD, BUILD, BUILD_EVIDENCE_CI,
                    'src/raw-capture.js', 'src/frame-pool.js', 'src/frame-stamp.js', 'tools/make-release-0370m63.py', 'tests/release-0370m63.test.cjs', 'tests/m63-runner-0370.test.cjs',
                    'tests/confirmation-journal-0370m63.test.cjs', 'tests/memory-judgement-0370m63.test.cjs', 'tests/raw-transport-0370m63.test.cjs', 'tests/capture-scenarios-0370m63.test.cjs', 'tests/fixture-buffers-0370m63.test.cjs', 'tests/stand-in-table-window-0370m63.cjs', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md']
        # Milestone 4 files: its release record's modules and data, its tools and its test suites (named from the record, so this packager
        # itself refers to no Milestone 4 module: tests/isolation-0370m4.test.cjs)
        rel4 = json.loads((root / 'release-0370-m4.json').read_text(encoding='utf-8'))
        m4tests = sorted(n for n in listed if re.fullmatch(r'tests/[a-z0-9-]+-0370m4\.test\.cjs', n))
        newmods += [f for f in rel4['newModules'] + rel4['newData'] if not f.endswith('/')] + ['tools/m4-0370-tests.cjs', 'RUN-0370-MILESTONE4-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M4-TESTS.txt', 'docs/USER-GUIDE-0.37.0-Milestone-4.md'] + m4tests
        rec['milestone4TestSuites'] = len(m4tests)
        rec['milestoneFiles'] = {f: f in listed for f in newmods}
        m = rec['manifest']
        rec['ok'] = bool(rec['crcOk'] and rec['singleTopFolder'] and not rec['unsafePaths'] and not m['mismatches'] and not m['unlisted'] and not m['missing']
                         and not m['runtimeOutputInZip'] and p.returncode == 0 and rec['mwcliUnchanged'] and rec['executablesAccountedFor'] and not rec['newerEngineProgramsShipped'] and not rec['unexpectedExecutables'] and rec['forbiddenProgramHashes'] >= 8
                         and all(rec['milestoneFiles'].values()) and rec['milestone4TestSuites'] >= 7)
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
