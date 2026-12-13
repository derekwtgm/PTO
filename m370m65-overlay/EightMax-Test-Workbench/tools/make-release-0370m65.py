"""EightMax Test Workbench 0.37.0 Milestone 6.5 - release builder: the Milestone 6.4 ZIP plus the changes of the Milestone 6.5 tree.

  python3 -I tools/make-release-0370m65.py paths [DIR]          every file whose ZIP entry path (with the top folder EightMax-Test-Workbench/)
                                                                is longer than 120 characters; exit 1 if there is one
  python3 -I tools/make-release-0370m65.py relocate             move the files of the tree whose entry path is longer than 120 characters to
                                                                short paths and write the mapping evidence/RELOCATED-PATHS-0370m65.json (once;
                                                                run again it only checks the mapping)
  python3 -I tools/make-release-0370m65.py record               write the computed parts of release-0370-m65.json (executables, bundled solver
                                                                programs, the Milestone 6.4 files changed, the new files, the removed files)
  python3 -I tools/make-release-0370m65.py manifest             regenerate SHA256SUMS.txt from the immutable payload
  python3 -I tools/make-release-0370m65.py overlay M64_ZIP OUT  OUT/EightMax-Test-Workbench/<new or changed files> + OUT/DELETED.txt: the 6.5 tree
                                                                as changes to the Milestone 6.4 ZIP (SHA-256 checked)
  python3 -I tools/make-release-0370m65.py assemble M64_ZIP OVERLAY DEST
                                                                DEST/EightMax-Test-Workbench = the 6.4 ZIP + OVERLAY - OVERLAY/DELETED.txt (CI)
  python3 -I tools/make-release-0370m65.py package OUT.zip [--base M64_ZIP]
                                                                package every listed file (OUT outside the tree). --base is a CHECK only (the
                                                                bytes written are the same with or without it): every 6.4 entry the record does
                                                                not name as changed or removed must have its 6.4 CRC-32 and size, every changed
                                                                one must differ, every new one must be named; any difference fails
  python3 -I tools/make-release-0370m65.py verify ZIP [JSON]    extract ZIP into a NEW folder whose path has spaces and check every file against
                                                                the release manifest and the release record

Rules (strict, as in Milestones 3.1-6.4, plus the Milestone 6.5 limits):
  - every ZIP entry path is at most 120 characters INCLUDING the top folder (the 6.4 ZIP had 178-character entries; Windows Explorer refused
    to extract it into a deep folder on the operator PC: "Error 0x80010135: Path too long"); every file is below 100 MiB (GitHub's file
    limit) and so is the ZIP
  - every entry is listed in SHA256SUMS.txt with its SHA-256; no unlisted payload file; tools/release-integrity.cjs passes on the extracted copy
  - the seven Workbench executables are byte-identical to Milestone 6.4 (6.5 rebuilds no executable); native/mwcli.exe is EightMax 5.1
  - solver programs: only those of the shipped trust store solvers/TRUSTED-ENGINES.json whose engineId, manifest SHA-256 and program SHA-256
    are pinned in the tests (tests/fixtures/m65/pinned-engines-0370m65.cjs), each with exactly the files its trusted manifest lists; plus the
    Windows fake engine of the tests (pinned there). No program of another engine (EightMax 5.24, 5.25, ...) is shipped.
  - the relocated files (evidence/RELOCATED-PATHS-0370m65.json) are byte-identical to the Milestone 6.4 files they replace
"""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOP = 'EightMax-Test-Workbench'
POLICY = json.loads((ROOT / 'release-integrity-policy.json').read_text(encoding='utf-8'))
# the file time of every entry (local time without a zone): it must be in the past in every time zone when the ZIP is made (Milestone 6.4
# release run 1, 48938363920: an extracted file dated later than the start of a test looked like a file the test wrote)
STAMP = (2026, 12, 11, 12, 0, 0)
RECORD = 'release-0370-m65.json'
PREVIOUS = 'release-0370-m64.json'
M64_ZIP_NAME = 'EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip'
M64_ZIP_SHA256 = 'adb50299cfc19cf6a51db3b472bff413de1e2fd3e53883e051844b52ee4b2fe2'
M64_SUMS = 'evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt'      # the SHA256SUMS.txt of the 6.4 ZIP (frozen; pinned by the isolation test)
M64_SUMS_SHA256 = 'e1de5c745ecab1832fb27adddd955903d96c53dffe854f74dcf7f53e1d3b9ad4'
MAPPING = 'evidence/RELOCATED-PATHS-0370m65.json'
PINS = 'tests/fixtures/m65/pinned-engines-0370m65.cjs'
TRUST = 'solvers/TRUSTED-ENGINES.json'
EXECUTABLES = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe', 'desktop/bin/EightMaxCapture.exe', 'desktop/bin/EightMaxWgc.exe', 'native/mwcli.exe', 'runtime/node/node.exe']
MWCLI51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'
MAX_ENTRY = 120                       # characters of a ZIP entry path, top folder included
MAX_FILE = 100 * 1024 * 1024          # bytes (GitHub refuses files of 100 MiB and more)
RELOCATED_DIR = 'evidence/0.36.2-m3/relocated'
# the deep folders of the Milestone 3 Windows CI evidence and the short folder each one moves to (inside RELOCATED_DIR/<run>/)
DIR_CODES = [(re.compile(r'^evidence/0\.36\.2-m3/windows-ci-(\d+)/results$'), 'r'),
             (re.compile(r'^evidence/0\.36\.2-m3/windows-ci-(\d+)/results/host-start$'), 'h'),
             (re.compile(r'^evidence/0\.36\.2-m3/windows-ci-(\d+)/results/host-start/cache/([0-9a-f]{64})$'), 'c')]
# a folder name that alone makes its entry too long: renamed (its tests and README name the new folder)
RENAMED_DIRS = {'examples/engine-fixtures/engine-folders/eightmax-5.24-repository-identity-only': 'examples/engine-fixtures/engine-folders/eightmax-5.24-repo'}
SKIP_DIRS = {'.git', 'node_modules', '__pycache__'}


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def sha_bytes(b):
    return hashlib.sha256(b).hexdigest()


def entry_len(rel):
    return len(TOP + '/' + rel)


def classify(rel):
    parts = rel.split('/')
    if parts[0] in POLICY['developmentMetadataFolders']:
        return 'development'
    if parts[-1] in POLICY['operatingSystemMetadataFiles']:
        return 'os-metadata'
    if parts[0] in POLICY['runtimeOutputFolders'] and len(parts) > 1:
        return 'runtime-output'
    return 'payload'


def tree_files(root):
    out = []
    for d, dirs, files in os.walk(root):
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
        for f in files:
            p = Path(d) / f
            if f == '.git' and Path(d) == Path(root):
                continue   # a git worktree's .git is a file, not a folder
            if p.is_symlink():
                raise SystemExit('Link in the package tree: ' + str(p))
            out.append(p.relative_to(root).as_posix())
    return sorted(out)


def payload_files(root=ROOT):
    return [r for r in tree_files(root) if r != 'SHA256SUMS.txt' and classify(r) == 'payload']


def read_sums(text):
    rows = []
    for line in text.splitlines():
        if not line.strip():
            continue
        m = re.fullmatch(r'([0-9a-f]{64})  (.+)', line)
        if not m:
            raise SystemExit('Malformed manifest line: ' + line[:120])
        rows.append((m.group(1), m.group(2)))
    return rows


def m64_sums(root=ROOT):
    p = root / M64_SUMS
    if sha(p) != M64_SUMS_SHA256:
        raise SystemExit(M64_SUMS + ' is not the frozen Milestone 6.4 manifest')
    return dict((n, h) for h, n in read_sums(p.read_text(encoding='utf-8')))


def too_long(rels):
    return sorted((r for r in rels if entry_len(r) > MAX_ENTRY), key=lambda r: (-entry_len(r), r))


# ------------------------------------------------------------------------------------------------------------ relocation of deep paths
def short_name(name, limit):
    """name itself when it fits; else the stem cut to fit with '~' before the extension (two-part extensions such as .err.txt are kept)."""
    if len(name) <= limit:
        return name
    m = re.search(r'((?:\.[A-Za-z0-9]{1,8}){1,2})$', name)
    ext = m.group(1) if m else ''
    return name[:limit - len(ext) - 1].rstrip(' .-') + '~' + ext


def plan_relocation(rels):
    """[(original, relocated)] for every file whose entry is too long; deterministic; refuses what it cannot place."""
    plan, used, caches = [], set(rels), {}
    for rel in too_long(rels):
        d, name = rel.rsplit('/', 1)
        target = None
        for old, new in RENAMED_DIRS.items():
            if d == old:
                target = new + '/' + name
        if target is None:
            for rx, code in DIR_CODES:
                m = rx.match(d)
                if not m:
                    continue
                run = m.group(1)
                if code == 'c':
                    key = (run, m.group(2))
                    if key not in caches:
                        caches[key] = 'c%d' % (1 + sum(1 for k in caches if k[0] == run))
                    code = caches[key]
                folder = RELOCATED_DIR + '/' + run + '/' + code
                target = folder + '/' + short_name(name, MAX_ENTRY - entry_len(folder + '/'))
                break
        if target is None:
            raise SystemExit('No relocation rule for a too long path (%d characters): %s' % (entry_len(rel), rel))
        if target in used:
            raise SystemExit('Relocation collision: ' + rel + ' -> ' + target)
        if entry_len(target) > MAX_ENTRY:
            raise SystemExit('Relocated path still too long: ' + target)
        used.add(target)
        plan.append((rel, target))
    return plan


def relocate():
    mp = ROOT / MAPPING
    if mp.is_file():
        problems = check_mapping(ROOT)
        print('mapping exists:', MAPPING, '-', 'OK' if not problems else 'PROBLEMS: ' + '; '.join(problems[:10]))
        left = too_long(payload_files())
        if left:
            print('still too long:', *left, sep='\n  ')
        raise SystemExit(1 if problems or left else 0)
    plan = plan_relocation(payload_files())
    old = m64_sums()
    entries = []
    for src, dst in plan:
        h = sha(ROOT / src)
        if old.get(src) != h:
            raise SystemExit(src + ' differs from the Milestone 6.4 manifest: refused (only unchanged 6.4 files are relocated)')
        (ROOT / dst).parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(ROOT / src), str(ROOT / dst))
        entries.append({'original': src, 'relocated': dst, 'sha256': h, 'bytes': (ROOT / dst).stat().st_size,
                        'originalEntryChars': entry_len(src), 'relocatedEntryChars': entry_len(dst)})
    for src, _ in plan:   # remove the folders left empty
        d = (ROOT / src).parent
        while d != ROOT and d.is_dir() and not any(d.iterdir()):
            d.rmdir()
            d = d.parent
    doc = {'format': 'eightmax-relocated-paths', 'version': 1, 'release': '0.37.0 Milestone 6.5', 'tool': 'tools/make-release-0370m65.py relocate',
           'why': 'The Milestone 6.4 ZIP had entries of up to 178 characters (with the top folder EightMax-Test-Workbench/). Windows Explorer refused to extract '
                  'it into a deep folder on the operator PC ("Error 0x80010135: Path too long"). Milestone 6.5 limits every entry to %d characters, top folder '
                  'included. The files below were moved, byte for byte, from their Milestone 6.4 path to a short one. The Milestone 3 Windows CI evidence keeps '
                  'its run number; "r" is results/, "h" results/host-start/, "c1", "c2" the two host-start cache folders (their full names are the original '
                  'paths); a name that alone is too long is cut, with "~" before its extension.' % MAX_ENTRY,
           'limitEntryChars': MAX_ENTRY, 'topFolder': TOP + '/', 'renamedFolders': [{'original': k, 'relocated': v} for k, v in RENAMED_DIRS.items()],
           'entries': entries}
    mp.write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('relocated', len(entries), 'files; mapping', MAPPING)


def mapping(root):
    p = root / MAPPING
    return json.loads(p.read_text(encoding='utf-8')) if p.is_file() else None


def check_mapping(root):
    """Every relocated file exists with the SHA-256 of its Milestone 6.4 original, the original path is gone, and every path fits."""
    doc, problems = mapping(root), []
    if not doc:
        return ['missing ' + MAPPING]
    old = m64_sums(root)
    for e in doc['entries']:
        f = root / e['relocated']
        if not f.is_file():
            problems.append('missing relocated file ' + e['relocated'])
        elif sha(f) != e['sha256']:
            problems.append(e['relocated'] + ' differs from its recorded SHA-256')
        if old.get(e['original']) != e['sha256']:
            problems.append(e['original'] + ': the recorded SHA-256 is not the Milestone 6.4 one')
        if (root / e['original']).exists():
            problems.append(e['original'] + ' still exists beside its relocated copy')
        if entry_len(e['relocated']) > MAX_ENTRY:
            problems.append(e['relocated'] + ' is too long')
    return problems


# ------------------------------------------------------------------------------------------------------------ manifest and record
def manifest():
    files = payload_files()
    long_ = too_long(files)
    if long_:
        raise SystemExit('Entries longer than %d characters (run relocate, or shorten): %s' % (MAX_ENTRY, ', '.join(long_[:10])))
    big = [f for f in files if (ROOT / f).stat().st_size >= MAX_FILE]
    if big:
        raise SystemExit('Files of 100 MiB or more: ' + ', '.join(big))
    (ROOT / 'SHA256SUMS.txt').write_text(''.join(sha(ROOT / f) + '  ' + f + '\n' for f in files), encoding='utf-8', newline='\n')
    print(len(files), 'payload files listed in SHA256SUMS.txt')


def node_cmd():
    return os.environ.get('EIGHTMAX_NODE', 'node')


def pinned(root):
    """The pins of the tests (engine programs and the Windows fake engine), read through Node from the test fixture itself."""
    js = ("const P=require(process.argv[1]);process.stdout.write(JSON.stringify({engines:P.ENGINES,winFake:P.WIN_FAKE}))")
    p = subprocess.run([node_cmd(), '-e', js, str(root / PINS)], capture_output=True, text=True)
    if p.returncode != 0:
        raise SystemExit('cannot read the pins ' + PINS + ': ' + p.stderr.strip()[:300])
    return json.loads(p.stdout)


def solver_programs(root):
    """{path: {...}} of every solver program the release may ship, from the trust store, checked against the pins of the tests and the
    manifests; problems are listed, never ignored."""
    out, problems, files = {}, [], set()
    pins = pinned(root)
    trust = json.loads((root / TRUST).read_text(encoding='utf-8'))
    for e in trust.get('engines', []):
        pin = pins['engines'].get(e['engineId'])
        if not pin:
            problems.append(e['engineId'] + ' is in the trust store but not pinned in ' + PINS)
            continue
        mf = 'solvers/' + e['engineId'] + '/ENGINE-MANIFEST.json'
        if not (root / mf).is_file() or sha(root / mf) != e['manifestSha256'] or e['manifestSha256'] != pin['manifestSha256']:
            problems.append(mf + ' is not the trusted and pinned manifest')
            continue
        m = json.loads((root / mf).read_text(encoding='utf-8'))
        base = '' if m.get('filesRelativeTo') == 'application' else 'solvers/' + e['engineId'] + '/'
        files.add(mf)
        for x in m['files']:
            rel = base + x['path']
            files.add(rel)
            if not (root / rel).is_file() or sha(root / rel) != x['sha256']:
                problems.append(rel + ' differs from ' + mf)
        prog = base + m['program']
        if prog != pin['program'] or e['programSha256'] != pin['programSha256'] or not (root / prog).is_file() or sha(root / prog) != pin['programSha256']:
            problems.append(prog + ' is not the pinned program of ' + e['engineId'])
            continue
        out[prog] = {'engineId': e['engineId'], 'version': e.get('engineVersion'), 'build': e.get('build'), 'sha256': pin['programSha256'], 'status': e.get('status')}
    return out, files, problems, pins


def changes(root=ROOT):
    """(changed, new, removed) relative to the frozen Milestone 6.4 manifest; the relocated originals are 'removed'."""
    old, now = m64_sums(root), {f: None for f in payload_files(root)}
    changed = sorted(f for f in now if f in old and sha(root / f) != old[f])
    new = sorted(f for f in now if f not in old)
    removed = sorted(f for f in old if f not in now)
    return changed, new, removed


def group_new(new):
    g = {'newModules': [], 'newTools': [], 'newTests': [], 'newTestFixtures': [], 'newData': [], 'newDocuments': [], 'newLaunchers': [], 'relocatedFiles': [], 'otherNewFiles': []}
    reloc = {e['relocated'] for e in (mapping(ROOT) or {'entries': []})['entries']}
    for f in new:
        if f in reloc:
            g['relocatedFiles'].append(f)
        elif re.fullmatch(r'(src|analysis)/[^/]+\.(js|cjs)', f):
            g['newModules'].append(f)
        elif f.startswith('tools/'):
            g['newTools'].append(f)
        elif re.fullmatch(r'tests/[^/]+\.(test\.)?cjs', f) or f.startswith('tests/windows/'):
            g['newTests'].append(f)
        elif f.startswith('tests/'):
            g['newTestFixtures'].append(f)
        elif f.startswith('docs/') or re.fullmatch(r'READ-ME[^/]*\.txt', f):
            g['newDocuments'].append(f)
        elif re.fullmatch(r'[^/]+\.cmd', f):
            g['newLaunchers'].append(f)
        elif f.startswith(('solvers/', 'examples/', 'evidence/', 'engine-profiles/')) or f.endswith('.json'):
            g['newData'].append(f)
        else:
            g['otherNewFiles'].append(f)
    return g


def record():
    p = ROOT / RECORD
    rel = json.loads(p.read_text(encoding='utf-8'))
    prev = json.loads((ROOT / PREVIOUS).read_text(encoding='utf-8')).get('executables', {})
    exes = {}
    for k in EXECUTABLES:
        h = sha(ROOT / k)
        if h != (prev.get(k) or {}).get('sha256'):
            raise SystemExit(k + ' differs from Milestone 6.4: Milestone 6.5 rebuilds no executable (refused)')
        exes[k] = {'sha256': h, 'milestone64Sha256': prev[k]['sha256'], 'rebuiltForMilestone65': False}
    if exes['native/mwcli.exe']['sha256'] != MWCLI51:
        raise SystemExit('native/mwcli.exe is not EightMax 5.1 build 7d08acc7eb4577ee: refused')
    progs, _, problems, _ = solver_programs(ROOT)
    if problems:
        raise SystemExit('solver programs refused: ' + '; '.join(problems))
    mp = check_mapping(ROOT)
    if mp:
        raise SystemExit('relocation mapping: ' + '; '.join(mp[:10]))
    changed, new, removed = changes()
    reloc = {e['original'] for e in mapping(ROOT)['entries']}
    if set(removed) - reloc:
        raise SystemExit('Milestone 6.4 files removed without relocation: ' + ', '.join(sorted(set(removed) - reloc)[:10]))
    rel['executables'] = exes
    rel['windowsBinariesRebuilt'] = False
    rel['rebuiltExecutables'] = {}
    rel['bundledSolverPrograms'] = progs
    rel['changedModules'] = changed
    rel.update(group_new(new))
    rel['removedFiles'] = removed
    rel['relocation'] = {'mapping': MAPPING, 'files': len(mapping(ROOT)['entries']), 'limitEntryChars': MAX_ENTRY}
    p.write_text(json.dumps(rel, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('recorded: %d executables identical to Milestone 6.4; %d solver programs; %d Milestone 6.4 files changed; %d new; %d relocated' % (len(exes), len(progs), len(changed), len(new), len(removed)))


# ------------------------------------------------------------------------------------------------------------ overlay / assemble / package
def check_base_zip(zp):
    h = sha(zp)
    if h != M64_ZIP_SHA256:
        raise SystemExit('the Milestone 6.4 ZIP has SHA-256 %s, expected %s' % (h, M64_ZIP_SHA256))


def base_entries(zp):
    z = zipfile.ZipFile(zp)
    return z, {n[len(TOP) + 1:]: n for n in z.namelist() if n.startswith(TOP + '/') and not n.endswith('/')}


def overlay(zp, outdir):
    check_base_zip(zp)
    z, base = base_entries(zp)
    cur = payload_files() + ['SHA256SUMS.txt']
    changed = [r for r in cur if r not in base or sha_bytes(z.read(base[r])) != sha(ROOT / r)]
    deleted = sorted(r for r in base if r not in cur)
    out = Path(outdir).resolve()
    if ROOT == out or ROOT in out.parents:
        raise SystemExit('Write the overlay outside the package tree')
    if out.exists():
        shutil.rmtree(out)
    for r in changed:
        dst = out / TOP / r
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / r, dst)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'DELETED.txt').write_text(''.join(r + '\n' for r in deleted), encoding='utf-8', newline='\n')
    print('overlay: %d files (%d new, %d changed), %d deleted' % (len(changed), sum(1 for r in changed if r not in base), sum(1 for r in changed if r in base), len(deleted)))


def assemble(zp, ovl, dest):
    check_base_zip(zp)
    dest, ovl = Path(dest), Path(ovl)
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zp) as z:
        if z.testzip() is not None:
            raise SystemExit('the Milestone 6.4 ZIP is damaged')
        z.extractall(dest)
    app = dest / TOP
    shutil.copytree(ovl / TOP, app, dirs_exist_ok=True)
    gone = [l for l in (ovl / 'DELETED.txt').read_text(encoding='utf-8').splitlines() if l.strip()] if (ovl / 'DELETED.txt').is_file() else []
    for r in gone:
        if '..' in r.split('/') or r.startswith('/'):
            raise SystemExit('unsafe DELETED.txt line: ' + r)
        f = app / r
        if f.is_file():
            f.unlink()
        d = f.parent
        while d != app and d.is_dir() and not any(d.iterdir()):
            d.rmdir()
            d = d.parent
    for zi in zipfile.ZipFile(zp).infolist():
        mode = (zi.external_attr >> 16) & 0o777
        if mode and not zi.is_dir() and (dest / zi.filename).is_file():
            os.chmod(dest / zi.filename, mode)
    for f in app.rglob('*.sh'):
        os.chmod(f, 0o755)
    print('assembled', app, '(6.4 ZIP + overlay, %d deleted)' % len(gone))


def base_problems(names, base_infos, read_tree, rec):
    """Problems of the 6.5 entries `names` against the 6.4 ZIP entries `base_infos` (path -> ZipInfo, top folder removed):
    every 6.4 entry that the record does not name as changed or removed must be in the 6.5 payload with the 6.4 CRC-32 and size; every
    entry the record names as changed must differ; every removed one must be absent; every 6.5 entry absent from the 6.4 ZIP must be a
    new file of the record."""
    import zlib
    changed, removed = set(rec.get('changedModules', [])), set(rec.get('removedFiles', []))
    new = set(f for k in ('newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'relocatedFiles', 'otherNewFiles') for f in rec.get(k, []))
    now, out = set(names), []
    for n, zi in sorted(base_infos.items()):
        if n == 'SHA256SUMS.txt':
            continue
        if n in removed:
            if n in now:
                out.append(n + ': recorded as removed, but still in the payload')
            continue
        if n not in now:
            out.append(n + ': in the 6.4 ZIP, missing from the payload and not recorded as removed')
            continue
        data = read_tree(n)
        same = len(data) == zi.file_size and (zlib.crc32(data) & 0xffffffff) == zi.CRC
        if n in changed and same:
            out.append(n + ': recorded as changed, but has the 6.4 CRC-32 and size')
        elif n not in changed and not same:
            out.append(n + ': differs from the 6.4 ZIP (CRC-32/size) and is not recorded as changed')
    for n in sorted(now - set(base_infos) - {'SHA256SUMS.txt', RECORD}):
        if n not in new:
            out.append(n + ': not in the 6.4 ZIP and not a new file of the record')
    return out


def package(out, base_zip=None):
    out = Path(out).resolve()
    if ROOT == out or ROOT in out.parents:
        raise SystemExit('Write the ZIP outside the package tree')
    import datetime
    if datetime.datetime(*STAMP) > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(hours=14):
        raise SystemExit('STAMP %s is not yet in the past in every time zone' % (STAMP,))
    rows = read_sums((ROOT / 'SHA256SUMS.txt').read_text(encoding='utf-8'))
    for h, name in rows:
        if sha(ROOT / name) != h:
            raise SystemExit('Manifest mismatch: ' + name)
    unlisted = sorted(set(payload_files()) - {n for _, n in rows})
    if unlisted:
        raise SystemExit('Payload files not in SHA256SUMS.txt: ' + ', '.join(unlisted[:10]))
    names = [n for _, n in rows] + ['SHA256SUMS.txt']
    long_ = too_long(names)
    if long_:
        raise SystemExit('Entries longer than %d characters: %s' % (MAX_ENTRY, ', '.join(long_[:10])))
    bz, base, from_base = None, {}, 0
    if base_zip:
        check_base_zip(base_zip)
        bz, base = base_entries(base_zip)
        # review finding R-12: --base is a CHECK that the 6.5 ZIP is the 6.4 ZIP plus exactly the recorded changes (the bytes written are
        # the tree's either way); any difference fails before a ZIP is written
        rec = json.loads((ROOT / RECORD).read_text(encoding='utf-8'))
        problems = base_problems(names, {n: bz.getinfo(base[n]) for n in base}, lambda n: (ROOT / n).read_bytes(), rec)
        if problems:
            raise SystemExit('--base: the tree is not the Milestone 6.4 ZIP plus the recorded changes:\n  ' + '\n  '.join(problems[:30]))
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in names:
            data = (ROOT / name).read_bytes()
            if bz is not None and name in base:
                old = bz.read(base[name])
                if old == data:
                    from_base += 1
            if len(data) >= MAX_FILE:
                raise SystemExit(name + ' is 100 MiB or more')
            zi = zipfile.ZipInfo(TOP + '/' + name, date_time=STAMP)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.create_system = 3
            zi.external_attr = (0o100755 if name.endswith('.sh') else 0o100644) << 16
            z.writestr(zi, data, compresslevel=9)
    with zipfile.ZipFile(out) as z:
        bad = z.testzip()
        n = len(z.namelist())
        longest = max(len(x) for x in z.namelist())
    if bad is not None:
        raise SystemExit('ZIP integrity failed at ' + bad)
    if out.stat().st_size >= MAX_FILE:
        raise SystemExit('the ZIP is %d bytes: 100 MiB or more (GitHub refuses it)' % out.stat().st_size)
    print(sha(out) + '  ' + out.name)
    print('entries', n, '(manifest entries', len(rows), '+ SHA256SUMS.txt); longest entry', longest, 'characters; bytes', out.stat().st_size)
    if bz is not None:
        print('from the Milestone 6.4 ZIP (byte-identical):', from_base, '- from the Milestone 6.5 tree (new or changed):', n - from_base)


# ------------------------------------------------------------------------------------------------------------ verify
def unexpected_executables(root, names, allowed, win_fake):
    """The .exe/.dll entries of `names` that are not an allowed program. Besides the Workbench executables, the trusted solver programs
    and the pinned Windows fake engine, only the desktop-host copies recorded as Milestone 3 CI evidence are accepted, and each one only
    at a path the relocation mapping names with its recorded SHA-256 (the original in the frozen 6.4 manifest with the same SHA-256), or
    at an unchanged path of the frozen 6.4 manifest with its 6.4 SHA-256 (review finding R-6: not any EightMaxWorkbench.exe under
    evidence/)."""
    reloc = {e['relocated']: e for e in (mapping(root) or {'entries': []})['entries']}
    old = m64_sums(root)
    def ok(n):
        if n in allowed:
            return True
        h = sha(root / n) if (root / n).is_file() else None
        if n == win_fake['path'] and h == win_fake['sha256']:
            return True
        if not re.fullmatch(r'evidence/[^\\]+/EightMaxWorkbench\.exe', n):
            return False
        e = reloc.get(n)
        if e is not None:
            return h == e['sha256'] and old.get(e['original']) == e['sha256']
        return old.get(n) is not None and h == old[n]
    return sorted(n for n in names if n.lower().endswith(('.exe', '.dll')) and not ok(n))


def verify(zip_path, json_out=None):
    zip_path = Path(zip_path).resolve()
    rec = {'format': 'eightmax-release-verification', 'version': 3, 'release': '0.37.0 Milestone 6.5', 'zip': zip_path.name, 'zipSha256': sha(zip_path),
           'zipBytes': zip_path.stat().st_size, 'zipBelow100MiB': zip_path.stat().st_size < MAX_FILE}
    base = Path(tempfile.mkdtemp(prefix='em-0370m65-verify-'))
    dest = base / 'fresh extraction (spaces)'
    try:
        with zipfile.ZipFile(zip_path) as z:
            infos = z.infolist()
            names = [i.filename for i in infos]
            rec['entries'] = len(names)
            rec['crcOk'] = z.testzip() is None
            tops = {n.split('/')[0] for n in names}
            rec['singleTopFolder'] = tops == {TOP}
            rec['unsafePaths'] = [n for n in names if n.startswith('/') or '..' in n.split('/') or '\\' in n or ':' in n]
            rec['longestEntryChars'] = max(len(n) for n in names)
            rec['entriesOver120Chars'] = [n for n in names if len(n) > MAX_ENTRY]
            rec['filesOf100MiBOrMore'] = [i.filename for i in infos if i.file_size >= MAX_FILE]
            z.extractall(dest)
            for zi in infos:
                mode = (zi.external_attr >> 16) & 0o777
                if mode and not zi.is_dir():
                    os.chmod(dest / zi.filename, mode)
        root = dest / TOP
        rows = read_sums((root / 'SHA256SUMS.txt').read_text(encoding='utf-8'))
        listed = {n for _, n in rows}
        in_zip = {n.split('/', 1)[1] for n in names if '/' in n and not n.endswith('/')}
        rec['manifest'] = {'entries': len(rows), 'mismatches': [n for h, n in rows if not (root / n).is_file() or sha(root / n) != h],
                           'unlisted': sorted(in_zip - listed - {'SHA256SUMS.txt'}), 'missing': sorted(listed - in_zip),
                           'runtimeOutputInZip': sorted(n for n in in_zip if classify(n) != 'payload')}
        p = subprocess.run([node_cmd(), str(root / 'tools' / 'release-integrity.cjs'), '--root', str(root), '--json', str(base / 'integrity.json')], capture_output=True, text=True)
        rec['releaseIntegrity'] = {'exitCode': p.returncode, 'summary': p.stdout.strip().splitlines()[0] if p.stdout.strip() else p.stderr.strip()[:300]}
        r65 = json.loads((root / RECORD).read_text(encoding='utf-8'))
        r64 = json.loads((root / PREVIOUS).read_text(encoding='utf-8')).get('executables', {})
        exes = r65.get('executables', {})
        rec['executables'] = {k: {'recorded': v.get('sha256'), 'matches': (root / k).is_file() and sha(root / k) == v.get('sha256'),
                                  'sameAsMilestone64': v.get('sha256') == (r64.get(k) or {}).get('sha256')} for k, v in exes.items()}
        rec['executablesAccountedFor'] = sorted(exes) == sorted(EXECUTABLES) and all(x['matches'] and x['sameAsMilestone64'] for x in rec['executables'].values())
        rec['mwcli51Unchanged'] = (root / 'native/mwcli.exe').is_file() and sha(root / 'native/mwcli.exe') == MWCLI51
        progs, solver_files, problems, pins = solver_programs(root)
        rec['solverPrograms'] = {'programs': progs, 'problems': problems, 'recordMatches': progs == r65.get('bundledSolverPrograms')}
        rec['unexpectedExecutables'] = unexpected_executables(root, in_zip, set(progs) | set(EXECUTABLES), pins['winFake'])
        in_solvers = sorted(n for n in in_zip if n.startswith('solvers/'))
        rec['unexpectedSolverFiles'] = [n for n in in_solvers if n not in solver_files and n != TRUST and not re.search(r'/(IDENTITY\.json|README\.txt)$', n)
                                         ]
        forb = {}
        for f in sorted((root / 'engine-profiles').glob('*.json')):
            d = json.loads(f.read_text(encoding='utf-8'))
            if d.get('adapterKind') == 'eightmax-legacy-embedded':
                continue
            for b in d['engine']['builds']:
                for pn, pv in b['programs'].items():
                    forb[pv['sha256']] = d['engine']['version'] + ' ' + pn
        rec['forbiddenProgramHashes'] = len(forb)
        rec['forbiddenProgramsShipped'] = sorted(n for n in in_zip if n.lower().endswith(('.exe', '.zip', '.dll')) and sha(root / n) in forb)
        rec['relocation'] = {'mapping': MAPPING, 'problems': check_mapping(root), 'files': len((mapping(root) or {'entries': []})['entries'])}
        # the record names exactly the changes against the frozen Milestone 6.4 manifest
        changed, new, removed = changes(root)
        named_new = set(f for k in ('newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'relocatedFiles', 'otherNewFiles') for f in r65.get(k, []))
        rec['record'] = {'changedMatches': sorted(r65.get('changedModules', [])) == changed, 'newMatches': named_new == set(new), 'removedMatches': sorted(r65.get('removedFiles', [])) == removed,
                         'changed': len(changed), 'new': len(new), 'removed': len(removed),
                         'newNotNamed': sorted(set(new) - named_new)[:20], 'namedNotNew': sorted(named_new - set(new))[:20]}
        for f in ('RUN-0370-MILESTONE6.5-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt', 'tools/m65-0370-tests.cjs', 'tools/make-release-0370m65.py', RECORD, MAPPING, TRUST, PINS):
            rec.setdefault('milestoneFiles', {})[f] = f in listed
        m = rec['manifest']
        rec['ok'] = bool(rec['crcOk'] and rec['singleTopFolder'] and not rec['unsafePaths'] and not rec['entriesOver120Chars'] and not rec['filesOf100MiBOrMore'] and rec['zipBelow100MiB']
                         and not m['mismatches'] and not m['unlisted'] and not m['missing'] and not m['runtimeOutputInZip'] and p.returncode == 0
                         and rec['executablesAccountedFor'] and rec['mwcli51Unchanged'] and not problems and rec['solverPrograms']['recordMatches']
                         and not rec['unexpectedExecutables'] and not rec['unexpectedSolverFiles'] and not rec['forbiddenProgramsShipped'] and rec['forbiddenProgramHashes'] >= 8
                         and not rec['relocation']['problems'] and all(v for k, v in rec['record'].items() if k.endswith('Matches')) and all(rec['milestoneFiles'].values()))
        rec['extractedTo'] = 'a new temporary folder whose path contains spaces (deleted afterwards)'
    finally:
        shutil.rmtree(base, ignore_errors=True)
    text = json.dumps(rec, indent=1)
    if json_out:
        Path(json_out).write_text(text + '\n', encoding='utf-8')
    print(text)
    if not rec['ok']:
        raise SystemExit(1)


def paths(d):
    root = Path(d).resolve() if d else ROOT
    rels = tree_files(root)
    long_ = too_long(rels)
    print('files', len(rels), '- longest entry', max(entry_len(r) for r in rels), 'characters (limit %d, top folder included)' % MAX_ENTRY)
    for r in long_:
        print('%4d  %s' % (entry_len(r), r))
    raise SystemExit(1 if long_ else 0)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    if a[0] == 'paths' and len(a) in (1, 2):
        paths(a[1] if len(a) == 2 else None)
    elif a[0] == 'relocate' and len(a) == 1:
        relocate()
    elif a[0] == 'record' and len(a) == 1:
        record()
    elif a[0] == 'manifest' and len(a) == 1:
        manifest()
    elif a[0] == 'overlay' and len(a) == 3:
        overlay(a[1], a[2])
    elif a[0] == 'assemble' and len(a) == 4:
        assemble(a[1], a[2], a[3])
    elif a[0] == 'package' and len(a) == 2:
        package(a[1])
    elif a[0] == 'package' and len(a) == 4 and a[2] == '--base':
        package(a[1], a[3])
    elif a[0] == 'verify' and len(a) in (2, 3):
        verify(a[1], a[2] if len(a) == 3 else None)
    else:
        raise SystemExit(__doc__)
