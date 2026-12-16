"""EightMax Test Workbench 0.37.0 Milestone 6.6 - release builder (from tools/make-release-0370m65.py; design m66 sections 1 and 7).

  python3 -I tools/make-release-0370m66.py paths [DIR]
        every file whose ZIP entry path (with the top folder EightMax-Test-Workbench/) is longer than 120 characters; exit 1 if there is one
  python3 -I tools/make-release-0370m66.py record
        write the computed parts of release-0370-m66.json (executables, bundled solver programs, the Milestone 6.5 files changed, the
        new files, the removed files) against the frozen Milestone 6.5 manifest evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt
  python3 -I tools/make-release-0370m66.py manifest
        regenerate SHA256SUMS.txt from the payload of the working tree
  python3 -I tools/make-release-0370m66.py package OUT.zip [SOURCE]
        the Workbench ZIP EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip and, beside it, BUILD-IDENTITY-0.37.0-Milestone-6.6.json
  python3 -I tools/make-release-0370m66.py combined OUT.zip --solver-docs DIR [SOURCE]
        the COMBINED standalone package EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip: the same Workbench entries (5.37 bundled,
        its own Node.js runtime, nothing to install) + EightMax-5.37/<the 5.37 documents> + one top-level READ-ME.txt; beside it
        <OUT stem>.identity.json. A named 5.37 document that is missing is a refusal (exit 1), never a silent skip.
  python3 -I tools/make-release-0370m66.py verify ZIP [IDENTITY.json [OUT.json]]
        extract ZIP into a NEW folder whose path has spaces and check every file against SHA256SUMS.txt, the release record, the
        limits and (when given) the identity file (ZIP SHA-256, entries, engines, executables)
  python3 -I tools/make-release-0370m66.py verify-beside BESIDE.zip ZIP IDENTITY.json [OUT.json]
        the evidence-beside archive: exactly the files evidenceBeside of the ZIP's release record names, each with its recorded SHA-256,
        none in the ZIP, and ZIP manifest + beside files = the tree manifest the identity records (treeManifestSha256)
  python3 -I tools/make-release-0370m66.py fullsize [SOURCE] [--json OUT.json]
        the size of ONE ZIP of the whole payload (beside files included), built into a temporary file: the measurement behind the split
  SOURCE (package / combined / fullsize): --commit REV (default: --commit HEAD, the COMMITTED tree of this repository, read with git archive;
        uncommitted changes are never packaged) or --tree DIR --workbench-commit SHA (a tree assembled by CI from the Milestone 6.5
        RC2 ZIP + m370m66-overlay, which is not a git checkout; SHA is the overlay head of m370m66-overlay/BASE.txt).

Rules (strict, as in Milestones 3.1-6.5):
  - deterministic: the same source gives the same bytes (fixed entry time STAMP, sorted entries, fixed attributes, DEFLATE level 9);
    the identity files hold no time and no local path
  - every ZIP entry path is at most 120 characters INCLUDING its top folder; every file and the ZIP itself are below 100 MiB
  - the payload is exactly SHA256SUMS.txt (+ the manifest itself): every listed file has its SHA-256, no payload file is unlisted, and
    nothing under test-results/ (runtime output) or release/ (built archives) is packaged
  - the seven Workbench executables (desktop host, capture, input, test table, WGC, native/mwcli.exe = EightMax 5.1, the bundled Node.js
    runtime/node/node.exe) are byte-identical to Milestone 6.5 (6.6 rebuilds no executable): the user installs nothing
  - solver programs: only those of the shipped trust store solvers/TRUSTED-ENGINES.json whose engineId, manifest SHA-256 and program
    SHA-256 are pinned in tests/fixtures/m65/pinned-engines-0370m65.cjs, each with the files its trusted manifest lists
"""
import datetime, hashlib, io, json, os, re, shutil, subprocess, sys, tarfile, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOP = 'EightMax-Test-Workbench'
RELEASE = '0.37.0 Milestone 6.6'
WORKBENCH_VERSION = '0.37.0-m6.6'
ZIP_NAME = 'EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip'
IDENTITY_NAME = 'BUILD-IDENTITY-0.37.0-Milestone-6.6.json'
COMBINED_NAME = 'EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip'
BESIDE_NAME = 'EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip'
BESIDE_LIST = 'EVIDENCE-BESIDE-SHA256SUMS.txt'
# The EVIDENCE-BESIDE split (package R-W2): with EightMax 5.37 bundled one ZIP of the whole payload is above GitHub's 100 MiB file
# limit (measured by `fullsize`, recorded in evidence/0.37.0-m66/release-full-payload-size.json). The screenshots (.png) and compressed
# run logs (.gz) of the Milestone 6.5 and 6.6 development evidence are read by no program, test or tool of the package (only named in
# documents); they ship in a second archive beside the ZIP (as EightMax 5.36 shipped EightMax-5.36-evidence-beside.zip), with the paths
# they have in the tree under EightMax-Test-Workbench/. It is extracted into ITS OWN folder, never over the Workbench folder: the ZIP's
# SHA256SUMS.txt lists exactly the files the ZIP holds, so beside files inside the Workbench folder would be unlisted files there.
# The release record lists every such file with its SHA-256 (evidenceBeside); `verify-beside` checks that the ZIP and the beside
# archive together are exactly the tree (its manifest SHA-256). Older evidence (Milestone 6.4 and before) stays in the ZIP.
BESIDE_RULE = re.compile(r'^evidence/0\.37\.0-m6[56]/.+\.(png|gz)$')
# the file time of every entry (local time without a zone): in the past in every time zone when the ZIP is made (6.4 release run
# 48938363920: an extracted file dated later than the start of a test looked like a file the test wrote)
STAMP = (2026, 12, 15, 12, 0, 0)
RECORD = 'release-0370-m66.json'
PREVIOUS = 'release-0370-m65.json'
M65_ZIP_NAME = 'EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip'
M65_ZIP_SHA256 = '441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65'
M65_SUMS = 'evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt'     # the SHA256SUMS.txt of the 6.5 RC2 ZIP (frozen)
M65_SUMS_SHA256 = '0fcf91a83eb011ada753819b0845fa69750f98164860baae43d20846aa82c960'
PINS = 'tests/fixtures/m65/pinned-engines-0370m65.cjs'
TRUST = 'solvers/TRUSTED-ENGINES.json'
EXECUTABLES = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe', 'desktop/bin/EightMaxCapture.exe',
               'desktop/bin/EightMaxWgc.exe', 'native/mwcli.exe', 'runtime/node/node.exe']
RUNTIME = ['runtime/node/node.exe', 'runtime/node/LICENSE', 'runtime/node/PROVENANCE.json']
MWCLI51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'
MAX_ENTRY = 120                       # characters of a ZIP entry path, top folder included
MAX_FILE = 100 * 1024 * 1024          # bytes (GitHub refuses files of 100 MiB and more)
EXCLUDED_PREFIXES = ('test-results/', 'release/')
SKIP_DIRS = {'.git', 'node_modules', '__pycache__'}
# the COMBINED package: the documents of the EightMax 5.37 solver tree that it carries (every one REQUIRED), their folder, the READ-ME
SOLVER_DOCS = ['README.txt', 'RELEASE-5.37.md', 'BUILD-IDENTITY-5.37.md', 'API-COMPATIBILITY-5.37.md', 'PC-TESTS-5.37.md']
SOLVER_DOCS_DIR = 'EightMax-5.37'
COMBINED_README = 'READ-ME.txt'
COMBINED_ENGINE = 'eightmax-5.37'
# a published file never names a local path (design m66 0.3; the sanitiser of the main thread writes <home>, <tmp>, ...)
LOCAL_PATH = re.compile(r'/home/[A-Za-z0-9_.-]+/|/tmp/claude|/root/|[A-Za-z]:\\Users\\[^\\<%]')


class Refused(SystemExit):
    pass


def refuse(msg):
    raise Refused('REFUSED: ' + msg)


def sha_bytes(b):
    return hashlib.sha256(b).hexdigest()


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def entry_len(rel, top=TOP):
    return len(top + '/' + rel) if top else len(rel)


def too_long(rels):
    return sorted((r for r in rels if entry_len(r) > MAX_ENTRY), key=lambda r: (-entry_len(r), r))


def policy(root):
    return json.loads((root / 'release-integrity-policy.json').read_text(encoding='utf-8'))


def classify(rel, pol):
    parts = rel.split('/')
    if parts[0] in pol['developmentMetadataFolders']:
        return 'development'
    if parts[-1] in pol['operatingSystemMetadataFiles']:
        return 'os-metadata'
    if parts[0] in pol['runtimeOutputFolders'] and len(parts) > 1:
        return 'runtime-output'
    return 'payload'


def tree_files(root):
    out = []
    for d, dirs, files in os.walk(root):
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
        for f in files:
            p = Path(d) / f
            if f == '.git' and Path(d) == Path(root):
                continue   # a git worktree's .git is a file
            if p.is_symlink():
                refuse('link in the package tree: ' + p.relative_to(root).as_posix())
            out.append(p.relative_to(root).as_posix())
    return sorted(out)


def payload_files(root):
    pol = policy(root)
    return [r for r in tree_files(root) if r != 'SHA256SUMS.txt' and classify(r, pol) == 'payload']


def read_sums(text):
    rows = []
    for line in text.splitlines():
        if not line.strip():
            continue
        m = re.fullmatch(r'([0-9a-f]{64})  (.+)', line)
        if not m:
            refuse('malformed manifest line: ' + line[:120])
        name = m.group(2)
        if name.startswith('/') or '\\' in name or '..' in name.split('/') or ':' in name:
            refuse('unsafe manifest path: ' + name[:120])
        rows.append((m.group(1), name))
    return rows


def m65_sums(root):
    p = root / M65_SUMS
    if not p.is_file() or sha(p) != M65_SUMS_SHA256:
        refuse(M65_SUMS + ' is missing or not the frozen Milestone 6.5 manifest')
    return dict((n, h) for h, n in read_sums(p.read_text(encoding='utf-8')))


# ------------------------------------------------------------------------------------------------------------ engines and executables
def node_cmd(root):
    if os.environ.get('EIGHTMAX_NODE'):
        return os.environ['EIGHTMAX_NODE']
    if os.name == 'nt' and (root / 'runtime/node/node.exe').is_file():
        return str(root / 'runtime/node/node.exe')
    return 'node'


def pinned(root):
    """The pins of the tests (engine programs and the Windows fake engine), read through Node from the test fixture itself."""
    js = "const P=require(process.argv[1]);process.stdout.write(JSON.stringify({engines:P.ENGINES,winFake:P.WIN_FAKE}))"
    try:
        p = subprocess.run([node_cmd(root), '-e', js, str(root / PINS)], capture_output=True, text=True, timeout=120)
    except (OSError, subprocess.TimeoutExpired) as e:
        refuse('cannot read the pins ' + PINS + ' (Node.js: ' + str(e)[:200] + ')')
    if p.returncode != 0:
        refuse('cannot read the pins ' + PINS + ': ' + p.stderr.strip()[:300])
    return json.loads(p.stdout)


def version_key(v):
    return tuple(int(x) for x in re.findall(r'\d+', str(v)))


def engines(root):
    """[engine], solver files, problems: every engine of the shipped trust store, checked against the pins of the tests and its manifest;
    problems are listed, never ignored. The default engine is the engine manager's choice without a selection: the newest supported
    engine (analysis/engine-manager.cjs; a rollback engine only when selected)."""
    out, problems, files = [], [], set()
    pins = pinned(root)
    trust = json.loads((root / TRUST).read_text(encoding='utf-8'))
    for e in trust.get('engines', []):
        eid = e['engineId']
        pin = pins['engines'].get(eid)
        if not pin:
            problems.append(eid + ' is in the trust store but not pinned in ' + PINS)
            continue
        mf = 'solvers/' + eid + '/ENGINE-MANIFEST.json'
        if not (root / mf).is_file() or sha(root / mf) != e['manifestSha256'] or e['manifestSha256'] != pin['manifestSha256']:
            problems.append(mf + ' is not the trusted and pinned manifest')
            continue
        m = json.loads((root / mf).read_text(encoding='utf-8'))
        base = '' if m.get('filesRelativeTo') == 'application' else 'solvers/' + eid + '/'
        files.add(mf)
        for x in m['files']:
            rel = base + x['path']
            files.add(rel)
            if not (root / rel).is_file() or sha(root / rel) != x['sha256']:
                problems.append(rel + ' differs from ' + mf)
        prog = base + m['program']
        if prog != pin['program'] or e['programSha256'] != pin['programSha256'] or not (root / prog).is_file() or sha(root / prog) != pin['programSha256']:
            problems.append(prog + ' is not the pinned program of ' + eid)
            continue
        if m.get('build') != e.get('build') or m.get('engineVersion') != e.get('engineVersion'):
            problems.append(mf + ': build / version differ from the trust store')
        out.append({'engineId': eid, 'version': e.get('engineVersion'), 'build': e.get('build'), 'status': e.get('status'), 'apiVersion': e.get('apiVersion'),
                    'program': prog, 'programSha256': sha(root / prog), 'programBytes': (root / prog).stat().st_size,
                    'manifest': mf, 'manifestSha256': e['manifestSha256'], 'resultCompatibleWith': m.get('resultCompatibleWith', [])})
    sup = [x for x in out if x['status'] == 'supported']
    default = max(sup, key=lambda x: version_key(x['version']))['engineId'] if sup else None
    for x in out:
        x['default'] = x['engineId'] == default
    out.sort(key=lambda x: (-int(x['default']), [-n for n in version_key(x['version'])], x['engineId']))
    return out, files, problems, pins


def executables(root):
    """{path: {...}} of the seven Workbench executables, each byte-identical to the Milestone 6.5 record (refused otherwise)."""
    prev = json.loads((root / PREVIOUS).read_text(encoding='utf-8')).get('executables', {})
    exes = {}
    for k in EXECUTABLES:
        if not (root / k).is_file():
            refuse(k + ' is missing')
        h = sha(root / k)
        if h != (prev.get(k) or {}).get('sha256'):
            refuse(k + ' differs from Milestone 6.5: Milestone 6.6 rebuilds no executable')
        exes[k] = {'sha256': h, 'milestone65Sha256': prev[k]['sha256'], 'rebuiltForMilestone66': False}
    if exes['native/mwcli.exe']['sha256'] != MWCLI51:
        refuse('native/mwcli.exe is not EightMax 5.1 build 7d08acc7eb4577ee')
    return exes


# ------------------------------------------------------------------------------------------------------------ record and manifest
def changes(root):
    """(changed, new, removed) relative to the frozen Milestone 6.5 manifest."""
    old = m65_sums(root)
    now = payload_files(root)
    changed = sorted(f for f in now if f in old and sha(root / f) != old[f])
    new = sorted(f for f in now if f not in old)
    removed = sorted(f for f in old if f not in set(now))
    return changed, new, removed


GROUPS = ['newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'newCiDrafts', 'otherNewFiles']


def group_new(new):
    g = {k: [] for k in GROUPS}
    for f in new:
        if re.fullmatch(r'(src|analysis)/[^/]+\.(js|cjs)', f):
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
        elif f.startswith('ci-drafts/'):
            g['newCiDrafts'].append(f)
        elif f.startswith(('solvers/', 'examples/', 'evidence/', 'engine-profiles/', 'engine-install/')) or f.endswith('.json'):
            g['newData'].append(f)
        else:
            g['otherNewFiles'].append(f)
    return g


def record():
    p = ROOT / RECORD
    rel = json.loads(p.read_text(encoding='utf-8'))
    exes = executables(ROOT)
    eng, _, problems, _ = engines(ROOT)
    if problems:
        refuse('solver programs: ' + '; '.join(problems))
    changed, new, removed = changes(ROOT)
    if removed:
        refuse('Milestone 6.5 files removed: ' + ', '.join(removed[:10]))
    rel['executables'] = exes
    rel['windowsBinariesRebuilt'] = False
    rel['rebuiltExecutables'] = {}
    rel['bundledSolverPrograms'] = {e['program']: {'engineId': e['engineId'], 'version': e['version'], 'build': e['build'], 'sha256': e['programSha256'],
                                                   'status': e['status'], 'default': e['default']} for e in eng}
    rel['changedModules'] = changed
    rel.update(group_new([f for f in new if f != RECORD]))
    rel['removedFiles'] = removed
    rel['evidenceBeside'] = {'archive': BESIDE_NAME, 'rule': BESIDE_RULE.pattern, 'list': BESIDE_LIST,
                             'why': 'with EightMax 5.37 bundled the whole payload compresses above the 100 MiB file limit of GitHub; the screenshots and compressed '
                                    'run logs of the Milestone 6.5 and 6.6 development evidence are read by no program, test or tool of the package, so they ship '
                                    'in ' + BESIDE_NAME + ' (the tree paths under ' + TOP + '/; extract it into its own folder, never over the Workbench folder, '
                                    'whose SHA256SUMS.txt lists exactly the files of the ZIP); '
                                    'the ZIP SHA256SUMS.txt lists the files the ZIP holds',
                             'files': [{'path': f, 'sha256': sha(ROOT / f), 'bytes': (ROOT / f).stat().st_size} for f in payload_files(ROOT) if BESIDE_RULE.match(f)]}
    p.write_text(json.dumps(rel, indent=1) + '\n', encoding='utf-8', newline='\n')
    print('recorded: %d executables identical to Milestone 6.5; %d solver programs; %d Milestone 6.5 files changed; %d new; %d removed'
          % (len(exes), len(eng), len(changed), len(new) - (1 if RECORD in new else 0), len(removed)))


def manifest():
    files = payload_files(ROOT)
    bad = [f for f in files if f.startswith(EXCLUDED_PREFIXES)]
    if bad:
        refuse('runtime output or built archives in the tree: ' + ', '.join(bad[:10]))
    long_ = too_long(files)
    if long_:
        refuse('entries longer than %d characters: %s' % (MAX_ENTRY, ', '.join(long_[:10])))
    big = [f for f in files if (ROOT / f).stat().st_size >= MAX_FILE]
    if big:
        refuse('files of 100 MiB or more: ' + ', '.join(big))
    (ROOT / 'SHA256SUMS.txt').write_text(''.join(sha(ROOT / f) + '  ' + f + '\n' for f in files), encoding='utf-8', newline='\n')
    print(len(files), 'payload files listed in SHA256SUMS.txt')


# ------------------------------------------------------------------------------------------------------------ source of a package
def git(args, cwd):
    p = subprocess.run(['git', '-C', str(cwd)] + args, capture_output=True, timeout=600)
    if p.returncode != 0:
        refuse('git ' + ' '.join(args) + ': ' + p.stderr.decode('utf-8', 'replace').strip()[:300])
    return p.stdout


def export_commit(rev, dest):
    """The COMMITTED tree of `rev` of this repository, written to dest by git archive (uncommitted changes never reach it)."""
    commit = git(['rev-parse', '--verify', rev + '^{commit}'], ROOT).decode().strip()
    data = git(['archive', '--format=tar', commit], ROOT)
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        for m in t.getmembers():
            if m.issym() or m.islnk():
                refuse('link in commit ' + commit + ': ' + m.name)
            if m.name.startswith('/') or '..' in m.name.split('/'):
                refuse('unsafe path in commit ' + commit + ': ' + m.name)
        t.extractall(dest)
    return commit


class Source:
    """root: the tree to package; commit: the Workbench commit it is; kind: git-commit or assembled-tree."""
    def __init__(self, opts):
        self.tmp = None
        if opts.get('tree'):
            if opts.get('commit'):
                refuse('--tree and --commit exclude each other')
            wc = opts.get('workbench-commit') or ''
            if not re.fullmatch(r'[0-9a-f]{40}', wc):
                refuse('--tree needs --workbench-commit with the full 40-character commit of the tree (m370m66-overlay/BASE.txt head)')
            self.root, self.commit, self.kind = Path(opts['tree']).resolve(), wc, 'assembled-tree'
            self.describe = 'an assembled tree given with --tree (in the release CI: the Milestone 6.5 RC2 ZIP + m370m66-overlay), head %s' % wc
        else:
            self.tmp = Path(tempfile.mkdtemp(prefix='em-0370m66-src-'))
            self.root = self.tmp / 'tree'
            self.root.mkdir()
            self.commit, self.kind = export_commit(opts.get('commit') or 'HEAD', self.root), 'git-commit'
            self.describe = 'git archive of commit %s' % self.commit
        if not (self.root / 'SHA256SUMS.txt').is_file():
            refuse('the source has no SHA256SUMS.txt: ' + self.describe)

    def close(self):
        if self.tmp:
            shutil.rmtree(self.tmp, ignore_errors=True)


def beside_files(root):
    """{path: sha256} of the evidence-beside files named by the release record (each must match BESIDE_RULE)."""
    rec = json.loads((root / RECORD).read_text(encoding='utf-8')) if (root / RECORD).is_file() else {}
    files = (rec.get('evidenceBeside') or {}).get('files') or []
    out = {}
    for f in files:
        if not BESIDE_RULE.match(f.get('path', '')):
            refuse('evidenceBeside names ' + str(f.get('path')) + ', which is not development evidence (rule ' + BESIDE_RULE.pattern + ')')
        out[f['path']] = f['sha256']
    return out


def checked_names(root):
    """(ship, beside, sums_bytes): the entries of the Workbench ZIP (relative to the top folder, SHA256SUMS.txt included), the
    evidence-beside files and the SHA256SUMS.txt of the ZIP. Every SHA256SUMS.txt row of the tree is verified; every rule of the module
    docstring is checked; a problem is a refusal."""
    rows = read_sums((root / 'SHA256SUMS.txt').read_text(encoding='utf-8'))
    names = [n for _, n in rows]
    if len(set(names)) != len(names):
        refuse('SHA256SUMS.txt lists a file twice')
    for h, n in rows:
        if not (root / n).is_file() or sha(root / n) != h:
            refuse('manifest mismatch: ' + n)
    unlisted = sorted(set(payload_files(root)) - set(names))
    if unlisted:
        refuse('payload files not in SHA256SUMS.txt: ' + ', '.join(unlisted[:10]))
    excluded = [n for n in names if n.startswith(EXCLUDED_PREFIXES)]
    if excluded:
        refuse('test-results/ or release/ content listed: ' + ', '.join(excluded[:10]))
    missing_rt = [f for f in RUNTIME if f not in names]
    if missing_rt:
        refuse('the bundled runtime is incomplete (users would have to install Node.js): ' + ', '.join(missing_rt))
    bes = beside_files(root)
    listed = dict((n, h) for h, n in rows)
    for f, h in bes.items():
        if listed.get(f) != h:
            refuse('evidenceBeside: ' + f + ' is not in SHA256SUMS.txt with the recorded SHA-256 (run record, then manifest)')
    rule_now = sorted(n for n in names if BESIDE_RULE.match(n))
    if rule_now != sorted(bes):
        refuse('evidenceBeside of ' + RECORD + ' does not name exactly the files of its rule (run record)')
    ship_rows = [(h, n) for h, n in rows if n not in bes]
    sums_bytes = ''.join(h + '  ' + n + '\n' for h, n in ship_rows).encode('utf-8')
    names = sorted([n for _, n in ship_rows] + ['SHA256SUMS.txt'])
    long_ = too_long(names + sorted(bes))
    if long_:
        refuse('entries longer than %d characters: %s' % (MAX_ENTRY, ', '.join(long_[:10])))
    big = [n for n in names if (root / n).stat().st_size >= MAX_FILE]
    if big:
        refuse('files of 100 MiB or more: ' + ', '.join(big))
    if RECORD not in names:
        refuse(RECORD + ' (the release record) is not in the payload')
    return names, sorted(bes), sums_bytes


def stamp_ok():
    if datetime.datetime(*STAMP) > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(hours=14):
        refuse('STAMP %s is not yet in the past in every time zone' % (STAMP,))


def write_zip(out, items):
    """items: [(entry name, bytes)] in the order given. Deterministic: entry time STAMP, Unix attributes 0644 (0755 for .sh), DEFLATE 9."""
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name, data in items:
            if len(name) > MAX_ENTRY:
                refuse('entry longer than %d characters: %s' % (MAX_ENTRY, name))
            if len(data) >= MAX_FILE:
                refuse(name + ' is 100 MiB or more')
            zi = zipfile.ZipInfo(name, date_time=STAMP)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.create_system = 3
            zi.external_attr = (0o100755 if name.endswith('.sh') else 0o100644) << 16
            z.writestr(zi, data, compresslevel=9)
    with zipfile.ZipFile(out) as z:
        bad = z.testzip()
        names = z.namelist()
    if bad is not None:
        refuse('ZIP integrity failed at ' + bad)
    size = out.stat().st_size
    if size >= MAX_FILE:
        out.unlink()
        refuse('the ZIP would be %d bytes: 100 MiB or more (GitHub refuses it); nothing written' % size)
    return {'sha256': sha(out), 'bytes': size, 'entries': len(names), 'longestEntryChars': max(len(n) for n in names),
            'longestEntry': max(names, key=lambda n: (len(n), n)), 'entryTime': '%04d-%02d-%02d %02d:%02d:%02d' % STAMP}


def workbench_identity(src, names, sums_bytes):
    root = src.root
    eng, _, problems, _ = engines(root)
    if problems:
        refuse('solver programs: ' + '; '.join(problems))
    exes = executables(root)
    rec = json.loads((root / RECORD).read_text(encoding='utf-8'))
    recorded = rec.get('bundledSolverPrograms') or {}
    now = {e['program']: e['programSha256'] for e in eng}
    if {k: v.get('sha256') for k, v in recorded.items()} != now:
        refuse(RECORD + ' bundledSolverPrograms does not name the bundled programs (run record)')
    if {k: v.get('sha256') for k, v in (rec.get('executables') or {}).items()} != {k: v['sha256'] for k, v in exes.items()}:
        refuse(RECORD + ' executables does not name the executables (run record)')
    prov = json.loads((root / 'runtime/node/PROVENANCE.json').read_text(encoding='utf-8'))
    return {
        'workbench': {'name': 'EightMax Test Workbench', 'release': RELEASE, 'version': WORKBENCH_VERSION, 'commit': src.commit, 'source': src.kind,
                      'sourceDescription': src.describe, 'releaseRecord': RECORD, 'manifest': {'file': 'SHA256SUMS.txt', 'sha256': sha_bytes(sums_bytes), 'files': len(names) - 1,
                                                                      'treeManifestSha256': sha(root / 'SHA256SUMS.txt')}},
        'engines': eng,
        'defaultEngine': next((e['engineId'] for e in eng if e['default']), None),
        'nativeEngine': {'path': 'native/mwcli.exe', 'version': '5.1', 'build': '7d08acc7eb4577ee', 'sha256': exes['native/mwcli.exe']['sha256']},
        'executables': {k: v['sha256'] for k, v in exes.items()},
        'runtime': {'node': {'path': 'runtime/node/node.exe', 'version': prov.get('version'), 'sha256': exes['runtime/node/node.exe']['sha256']},
                    'note': 'the bundled Node.js runs every tool and test; nothing is installed on the PC (Python is never needed there)'},
        'limits': {'maxEntryChars': MAX_ENTRY, 'maxFileBytes': MAX_FILE, 'excluded': list(EXCLUDED_PREFIXES)},
    }


def opts_of(argv, allowed):
    o, i = {}, 0
    while i < len(argv):
        k = argv[i]
        if not k.startswith('--') or k[2:] not in allowed or i + 1 >= len(argv):
            raise SystemExit(__doc__)
        o[k[2:]] = argv[i + 1]
        i += 2
    return o


def workbench_items(root, names, sums_bytes):
    return [(TOP + '/' + n, sums_bytes if n == 'SHA256SUMS.txt' else (root / n).read_bytes()) for n in names]


def beside_items(root, beside):
    lst = ''.join(sha(root / n) + '  ' + TOP + '/' + n + '\n' for n in beside).encode('utf-8')
    return [(BESIDE_LIST, lst)] + [(TOP + '/' + n, (root / n).read_bytes()) for n in beside]


def check_out(out, src):
    out = Path(out).resolve()
    for r in (ROOT, src.root):
        if out == r or r in out.parents:
            refuse('write the ZIP outside the package tree')
    out.parent.mkdir(parents=True, exist_ok=True)
    return out


def package(out, opts):
    stamp_ok()
    src = Source(opts)
    try:
        out = check_out(out, src)
        names, beside, sums_bytes = checked_names(src.root)
        ident = workbench_identity(src, names, sums_bytes)
        z = write_zip(out, workbench_items(src.root, names, sums_bytes))
        bout = out.parent / BESIDE_NAME
        bz = write_zip(bout, beside_items(src.root, beside))
    finally:
        src.close()
    doc = {'format': 'eightmax-build-identity', 'version': 1, 'release': RELEASE, 'kind': 'workbench-zip', 'tool': 'tools/make-release-0370m66.py package',
           'zip': dict({'name': out.name}, **z),
           'evidenceBeside': dict({'name': bout.name, 'files': len(beside), 'list': BESIDE_LIST, 'note': 'extract into its own folder, never over the Workbench folder (the ZIP SHA256SUMS.txt lists exactly the files of the ZIP); verify-beside checks that ZIP + beside archive = the tree manifest'}, **bz),
           **ident,
           'deterministic': 'the same source gives the same ZIP bytes (fixed entry time, sorted entries, fixed attributes, DEFLATE level 9)'}
    idf = out.parent / IDENTITY_NAME
    idf.write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(z['sha256'] + '  ' + out.name)
    print('entries %d; longest entry %d characters; bytes %d; identity %s' % (z['entries'], z['longestEntryChars'], z['bytes'], idf.name))
    print(bz['sha256'] + '  ' + bout.name + ' (%d evidence files, %d bytes)' % (len(beside), bz['bytes']))
    return doc


def solver_docs(d, bundled):
    """[(name, bytes)] of the REQUIRED 5.37 documents; a missing one, a local path in one, or a build identity document that does not name
    the bundled 5.37 program is a refusal."""
    d = Path(d)
    if not d.is_dir():
        refuse('--solver-docs is not a folder: ' + str(d.name))
    missing = [n for n in SOLVER_DOCS if not (d / n).is_file()]
    if missing:
        refuse('named 5.37 document(s) missing from the solver folder: ' + ', '.join(missing) + ' (nothing is skipped silently)')
    out = []
    for n in SOLVER_DOCS:
        b = (d / n).read_bytes()
        t = b.decode('utf-8', 'replace')
        if LOCAL_PATH.search(t):
            refuse(n + ' names a local path (run the sanitiser first)')
        out.append((n, b))
    bi = dict(out)['BUILD-IDENTITY-5.37.md'].decode('utf-8', 'replace')
    for need in (bundled['build'], bundled['programSha256']):
        if need not in bi:
            refuse('BUILD-IDENTITY-5.37.md does not name %s of the bundled %s program: the documents are not those of the bundled build' % (need, COMBINED_ENGINE))
    return out


def combined_readme(ident, docs):
    e = next(x for x in ident['engines'] if x['engineId'] == COMBINED_ENGINE)
    others = ', '.join('%s (%s, build %s)' % (x['version'], x['status'], x['build']) for x in ident['engines'] if x['engineId'] != COMBINED_ENGINE)
    lines = [
        'EightMax Test Workbench 0.37.0 Milestone 6.6 with EightMax 5.37 - combined standalone package',
        '=' * 94,
        '',
        'This ZIP holds two folders. Nothing needs to be installed: the Workbench brings its own Node.js (runtime\\node\\node.exe) and',
        'EightMax 5.37 is already bundled inside it as the default solver engine. Python is NOT needed.',
        '',
        '  EightMax-Test-Workbench\\   the Workbench, byte for byte the same files as EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip.',
        '                             EightMax 5.37 is in EightMax-Test-Workbench\\solvers\\eightmax-5.37\\ (mwcli.exe, build %s,' % e['build'],
        '                             SHA-256 %s).' % e['programSha256'],
        '                             Also selectable with ENGINES.cmd: EightMax %s.' % others,
        '  %s\\             the documents of the EightMax 5.37 solver release: %s.' % (SOLVER_DOCS_DIR, ', '.join(n for n, _ in docs)),
        '',
        'The screenshots and compressed run logs of the Milestone 6.5 and 6.6 development evidence are not in this ZIP (it must stay',
        'below 100 MiB); they are in %s. No program needs them.' % BESIDE_NAME,
        'Extract that archive into its OWN new folder, never over EightMax-Test-Workbench\\: the Workbench checks that its folder holds',
        'exactly the files its SHA256SUMS.txt lists, and extra files there make its release checks fail.',
        '',
        'How to start',
        '  1. Extract the whole ZIP (right-click, Extract All) into a new folder with a short path, for example C:\\EightMax\\.',
        '     Every path in the ZIP is at most 120 characters, so Windows Explorer can extract it into a short folder.',
        '  2. Open EightMax-Test-Workbench\\READ-ME-FIRST.txt. The offline solver analysis: RUN-SOLVER-ANALYSIS.cmd (it uses the engine',
        '     selected with ENGINES.cmd, else the default engine EightMax 5.37). The engine identity: RUN-SOLVER-ANALYSIS.cmd identity.',
        '  3. The Milestone 6.6 tests on this PC: EightMax-Test-Workbench\\READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt and',
        '     RUN-0370-MILESTONE6.6-TESTS.cmd. The 5.37 thread and GPU checks: %s\\PC-TESTS-5.37.md.' % SOLVER_DOCS_DIR,
        '',
        'Identity (also in the .identity.json file beside this ZIP)',
        '  Workbench %s, commit %s' % (ident['workbench']['version'], ident['workbench']['commit']),
        '  Workbench manifest EightMax-Test-Workbench\\SHA256SUMS.txt: SHA-256 %s (%d files)' % (ident['workbench']['manifest']['sha256'], ident['workbench']['manifest']['files']),
    ]
    for x in ident['engines']:
        lines.append('  engine %-22s %-6s build %s %-9s %s %s' % (x['engineId'], x['version'], x['build'], x['status'], x['programSha256'], '(default)' if x['default'] else ''))
    lines += [
        '',
        'Results are the solver\'s numbers for its own model. No percentage of game-theory-optimal accuracy is claimed. Gameplay never uses',
        'a solver; nothing is sent to a table. PASS is reported only for a test that ran and passed; NOT RUN, SKIPPED, BLOCKED, CANCELLED',
        'and TIMED OUT are never a pass.',
        '']
    return ('\r\n'.join(l.rstrip() for l in lines)).encode('utf-8')


def combined(out, opts):
    stamp_ok()
    docs_dir = opts.pop('solver-docs', None)
    if not docs_dir:
        refuse('combined needs --solver-docs DIR (the EightMax 5.37 tree with %s)' % ', '.join(SOLVER_DOCS))
    src = Source(opts)
    try:
        out = check_out(out, src)
        names, beside, sums_bytes = checked_names(src.root)
        ident = workbench_identity(src, names, sums_bytes)
        bundled = next((x for x in ident['engines'] if x['engineId'] == COMBINED_ENGINE), None)
        if not bundled or not bundled['default']:
            refuse('the Workbench does not bundle %s as its default engine' % COMBINED_ENGINE)
        docs = solver_docs(docs_dir, bundled)
        items = [(COMBINED_README, combined_readme(ident, docs))]
        items += [(SOLVER_DOCS_DIR + '/' + n, b) for n, b in docs]
        items += workbench_items(src.root, names, sums_bytes)
        z = write_zip(out, items)
    finally:
        src.close()
    doc = {'format': 'eightmax-build-identity', 'version': 1, 'release': RELEASE + ' with EightMax 5.37', 'kind': 'combined-standalone-package',
           'tool': 'tools/make-release-0370m66.py combined', 'zip': dict({'name': out.name}, **z),
           'layout': {'readMe': COMBINED_README, 'workbenchFolder': TOP + '/', 'solverDocumentsFolder': SOLVER_DOCS_DIR + '/',
                      'workbenchEntriesSameAs': ZIP_NAME + ' (the same files and bytes; the same SHA256SUMS.txt)'},
           'solverDocuments': [{'name': n, 'sha256': sha_bytes(b), 'bytes': len(b)} for n, b in docs],
           **ident}
    idf = out.with_name(out.stem + '.identity.json')
    idf.write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(z['sha256'] + '  ' + out.name)
    print('entries %d; longest entry %d characters; bytes %d; identity %s' % (z['entries'], z['longestEntryChars'], z['bytes'], idf.name))
    return doc


# ------------------------------------------------------------------------------------------------------------ verify
def verify(zip_path, identity=None, json_out=None):
    zip_path = Path(zip_path).resolve()
    rec = {'format': 'eightmax-release-verification', 'version': 4, 'release': RELEASE, 'zip': zip_path.name, 'zipSha256': sha(zip_path),
           'zipBytes': zip_path.stat().st_size, 'zipBelow100MiB': zip_path.stat().st_size < MAX_FILE}
    base = Path(tempfile.mkdtemp(prefix='em-0370m66-verify-'))
    dest = base / 'fresh extraction (spaces)'
    try:
        with zipfile.ZipFile(zip_path) as z:
            infos = z.infolist()
            names = [i.filename for i in infos]
            rec['entries'] = len(names)
            rec['crcOk'] = z.testzip() is None
            rec['unsafePaths'] = [n for n in names if n.startswith('/') or '..' in n.split('/') or '\\' in n or ':' in n]
            rec['longestEntryChars'] = max(len(n) for n in names)
            rec['entriesOver120Chars'] = [n for n in names if len(n) > MAX_ENTRY]
            rec['filesOf100MiBOrMore'] = [i.filename for i in infos if i.file_size >= MAX_FILE]
            rec['entryTimes'] = sorted({'%04d-%02d-%02d %02d:%02d:%02d' % i.date_time for i in infos})
            if rec['unsafePaths']:
                raise Refused('unsafe paths')
            z.extractall(dest)
        tops = sorted({n.split('/')[0] for n in names})
        rec['kind'] = 'combined' if COMBINED_README in tops else 'workbench'
        expect_tops = sorted([COMBINED_README, SOLVER_DOCS_DIR, TOP]) if rec['kind'] == 'combined' else [TOP]
        rec['topLevel'] = tops
        rec['topLevelOk'] = tops == expect_tops
        root = dest / TOP
        rows = read_sums((root / 'SHA256SUMS.txt').read_text(encoding='utf-8'))
        listed = {n for _, n in rows}
        in_zip = {n.split('/', 1)[1] for n in names if n.startswith(TOP + '/') and not n.endswith('/')}
        pol = policy(root)
        rec['manifest'] = {'entries': len(rows), 'mismatches': [n for h, n in rows if not (root / n).is_file() or sha(root / n) != h],
                           'unlisted': sorted(in_zip - listed - {'SHA256SUMS.txt'}), 'missing': sorted(listed - in_zip),
                           'runtimeOutputOrArchives': sorted(n for n in in_zip if classify(n, pol) != 'payload' or n.startswith(EXCLUDED_PREFIXES))}
        rec['runtimeBundled'] = all(f in in_zip for f in RUNTIME)
        bes = sorted(f['path'] for f in (json.loads((root / RECORD).read_text(encoding='utf-8')).get('evidenceBeside') or {}).get('files', []))
        rec['evidenceBeside'] = {'named': len(bes), 'inZip': [f for f in bes if f in in_zip], 'listed': [f for f in bes if f in listed],
                                 'outsideRule': [f for f in bes if not BESIDE_RULE.match(f)], 'ruleFilesInZip': sorted(f for f in in_zip if BESIDE_RULE.match(f))}
        p = subprocess.run([node_cmd(root), str(root / 'tools' / 'release-integrity.cjs'), '--root', str(root), '--json', str(base / 'integrity.json')], capture_output=True, text=True)
        rec['releaseIntegrity'] = {'exitCode': p.returncode, 'summary': p.stdout.strip().splitlines()[0] if p.stdout.strip() else p.stderr.strip()[:300]}
        try:
            exes = executables(root)
            rec['executablesIdenticalTo65'] = True
        except Refused as e:
            exes, rec['executablesIdenticalTo65'] = {}, str(e)
        eng, solver_files, problems, _ = engines(root)
        rec['engines'] = {'problems': problems, 'list': [{k: e[k] for k in ('engineId', 'version', 'build', 'status', 'programSha256', 'default')} for e in eng]}
        in_solvers = sorted(n for n in in_zip if n.startswith('solvers/'))
        rec['unexpectedSolverFiles'] = [n for n in in_solvers if n not in solver_files and n != TRUST and not re.search(r'/(IDENTITY\.json|README\.txt)$', n)]
        r66 = json.loads((root / RECORD).read_text(encoding='utf-8'))
        rec['recordMatches'] = {k: v.get('sha256') for k, v in (r66.get('bundledSolverPrograms') or {}).items()} == {e['program']: e['programSha256'] for e in eng}
        if rec['kind'] == 'combined':
            rec['solverDocuments'] = sorted(n.split('/', 1)[1] for n in names if n.startswith(SOLVER_DOCS_DIR + '/'))
            rec['solverDocumentsOk'] = rec['solverDocuments'] == sorted(SOLVER_DOCS)
            rec['solverDocumentSha256'] = {n: sha(dest / SOLVER_DOCS_DIR / n) for n in rec['solverDocuments']}
        if identity:
            idoc = json.loads(Path(identity).read_text(encoding='utf-8'))
            rec['identity'] = {'file': Path(identity).name, 'zipSha256': idoc['zip']['sha256'] == rec['zipSha256'], 'zipBytes': idoc['zip']['bytes'] == rec['zipBytes'],
                               'entries': idoc['zip']['entries'] == rec['entries'], 'longest': idoc['zip']['longestEntryChars'] == rec['longestEntryChars'],
                               'manifest': idoc['workbench']['manifest']['sha256'] == sha(root / 'SHA256SUMS.txt'),
                               'engines': [(e['engineId'], e['build'], e['programSha256']) for e in idoc['engines']] == [(e['engineId'], e['build'], e['programSha256']) for e in eng],
                               'executables': idoc['executables'] == {k: v['sha256'] for k, v in exes.items()}}
            if rec['kind'] == 'combined':
                # every 5.37 document of the ZIP byte-equal to the one the identity names (name and SHA-256)
                rec['identity']['solverDocuments'] = {d['name']: d['sha256'] for d in idoc.get('solverDocuments') or []} == rec['solverDocumentSha256']
        m = rec['manifest']
        rec['ok'] = bool(rec['crcOk'] and rec['topLevelOk'] and not rec['entriesOver120Chars'] and not rec['filesOf100MiBOrMore'] and rec['zipBelow100MiB']
                         and rec['entryTimes'] == ['%04d-%02d-%02d %02d:%02d:%02d' % STAMP]
                         and not m['mismatches'] and not m['unlisted'] and not m['missing'] and not m['runtimeOutputOrArchives'] and rec['runtimeBundled']
                         and p.returncode == 0 and rec['executablesIdenticalTo65'] is True and not problems and not rec['unexpectedSolverFiles'] and rec['recordMatches']
                         and not any(rec['evidenceBeside'][k] for k in ('inZip', 'listed', 'outsideRule', 'ruleFilesInZip'))
                         and rec.get('solverDocumentsOk', True) and all((rec.get('identity') or {'x': True}).get(k) for k in (rec.get('identity') or {'x': True}) if k != 'file'))
        rec['extractedTo'] = 'a new temporary folder whose path contains spaces (deleted afterwards)'
    except Refused as e:
        rec['ok'], rec['refused'] = False, str(e)
    finally:
        shutil.rmtree(base, ignore_errors=True)
    text = json.dumps(rec, indent=1)
    if json_out:
        Path(json_out).write_text(text + '\n', encoding='utf-8')
    print(text)
    if not rec['ok']:
        raise SystemExit(1)


def verify_beside(beside_path, zip_path, identity, json_out=None):
    """The evidence-beside archive against the release ZIP and its identity: its entries are exactly EVIDENCE-BESIDE-SHA256SUMS.txt + the
    files evidenceBeside of the ZIP's release record names, each with the recorded SHA-256 (and the list file says the same), none is in
    the ZIP, and the SHA256SUMS.txt of the ZIP + the beside files, in tree order, is exactly the tree manifest whose SHA-256 the identity
    records (treeManifestSha256): the two archives together are the complete committed tree."""
    beside_path, zip_path = Path(beside_path).resolve(), Path(zip_path).resolve()
    rec = {'format': 'eightmax-evidence-beside-verification', 'version': 1, 'release': RELEASE, 'beside': beside_path.name, 'besideSha256': sha(beside_path),
           'zip': zip_path.name, 'zipSha256': sha(zip_path)}
    try:
        idoc = json.loads(Path(identity).read_text(encoding='utf-8'))
        with zipfile.ZipFile(zip_path) as z:
            znames = set(z.namelist())
            record = json.loads(z.read(TOP + '/' + RECORD).decode('utf-8'))
            ship = read_sums(z.read(TOP + '/SHA256SUMS.txt').decode('utf-8'))
        named = {f['path']: f['sha256'] for f in (record.get('evidenceBeside') or {}).get('files') or []}
        with zipfile.ZipFile(beside_path) as b:
            rec['crcOk'] = b.testzip() is None
            bnames = b.namelist()
            got = {n[len(TOP) + 1:]: sha_bytes(b.read(n)) for n in bnames if n.startswith(TOP + '/')}
            lst = read_sums(b.read(BESIDE_LIST).decode('utf-8')) if BESIDE_LIST in bnames else None
        rec['entries'] = len(bnames)
        rec['longestEntryChars'] = max(len(n) for n in bnames)
        rec['entriesOver120Chars'] = [n for n in bnames if len(n) > MAX_ENTRY]
        rec['otherEntries'] = sorted(n for n in bnames if n != BESIDE_LIST and not n.startswith(TOP + '/'))
        rec['named'] = len(named)
        rec['missing'] = sorted(set(named) - set(got))
        rec['notNamed'] = sorted(set(got) - set(named))
        rec['sha256Mismatches'] = sorted(n for n in named if n in got and got[n] != named[n])
        rec['listOk'] = lst is not None and sorted(lst) == sorted((h, TOP + '/' + n) for n, h in named.items())
        rec['alsoInZip'] = sorted(n for n in named if TOP + '/' + n in znames or n in {x for _, x in ship})
        union = sorted(ship + [(h, n) for n, h in named.items()], key=lambda r: r[1])
        rec['unionManifestSha256'] = sha_bytes(''.join(h + '  ' + n + '\n' for h, n in union).encode('utf-8'))
        rec['treeManifestSha256'] = idoc['workbench']['manifest']['treeManifestSha256']
        rec['identityZipSha256'] = idoc['zip']['sha256'] == rec['zipSha256']
        rec['identityBesideSha256'] = (idoc.get('evidenceBeside') or {}).get('sha256') == rec['besideSha256']
        rec['ok'] = bool(rec['crcOk'] and not rec['entriesOver120Chars'] and not rec['otherEntries'] and rec['named'] >= 1 and not rec['missing'] and not rec['notNamed']
                         and not rec['sha256Mismatches'] and rec['listOk'] and not rec['alsoInZip'] and rec['unionManifestSha256'] == rec['treeManifestSha256']
                         and rec['identityZipSha256'] and rec['identityBesideSha256'] and beside_path.stat().st_size < MAX_FILE)
    except (Refused, KeyError, ValueError, OSError, zipfile.BadZipFile) as e:
        rec['ok'], rec['refused'] = False, str(e)[:300]
    text = json.dumps(rec, indent=1)
    if json_out:
        Path(json_out).write_text(text + '\n', encoding='utf-8')
    print(text)
    if not rec['ok']:
        raise SystemExit(1)


def fullsize(opts, json_out=None):
    """The size of ONE ZIP of the whole payload (the evidence-beside files included, the full SHA256SUMS.txt of the tree), built with the
    settings of `package` into a temporary file that is deleted: the measurement that decides whether the evidence-beside split is
    needed (a ZIP of 100 MiB or more cannot be stored on GitHub). Writes no package."""
    src = Source(opts)
    tmp = Path(tempfile.mkdtemp(prefix='em-0370m66-fullsize-'))
    try:
        checked_names(src.root)
        rows = read_sums((src.root / 'SHA256SUMS.txt').read_text(encoding='utf-8'))
        names = sorted([n for _, n in rows] + ['SHA256SUMS.txt'])
        items = [(TOP + '/' + n, (src.root / n).read_bytes()) for n in names]
        out = tmp / 'full.zip'
        with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for name, data in items:
                zi = zipfile.ZipInfo(name, date_time=STAMP)
                zi.compress_type, zi.create_system = zipfile.ZIP_DEFLATED, 3
                zi.external_attr = (0o100755 if name.endswith('.sh') else 0o100644) << 16
                z.writestr(zi, data, compresslevel=9)
        size = out.stat().st_size
        bes = beside_files(src.root)
        doc = {'format': 'eightmax-release-full-payload-size', 'version': 1, 'release': RELEASE, 'tool': 'tools/make-release-0370m66.py fullsize',
               'workbenchCommit': src.commit, 'source': src.kind, 'treeManifestSha256': sha(src.root / 'SHA256SUMS.txt'),
               'settings': 'the settings of package: entry time %04d-%02d-%02d %02d:%02d:%02d, sorted entries, DEFLATE level 9; Python %s, zlib %s'
                           % (STAMP + (sys.version.split()[0], __import__('zlib').ZLIB_RUNTIME_VERSION)),
               'entries': len(items), 'fullZipBytes': size, 'limitBytes': MAX_FILE, 'fullZipBelowLimit': size < MAX_FILE,
               'evidenceBesideFiles': len(bes), 'evidenceBesideBytes': sum((src.root / n).stat().st_size for n in bes),
               'splitNeeded': size >= MAX_FILE,
               'note': 'the ZIP of the whole payload is the measured fullZipBytes; the bytes depend on the zlib build (another zlib may give other DEFLATE bytes)'}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
        src.close()
    text = json.dumps(doc, indent=1)
    if json_out:
        Path(json_out).write_text(text + '\n', encoding='utf-8', newline='\n')
    print(text)
    return doc


def paths(d):
    root = Path(d).resolve() if d else ROOT
    rels = tree_files(root)
    long_ = too_long(rels)
    print('files', len(rels), '- longest entry', max(entry_len(r) for r in rels), 'characters (limit %d, top folder included)' % MAX_ENTRY)
    for r in long_:
        print('%4d  %s' % (entry_len(r), r))
    raise SystemExit(1 if long_ else 0)


def main(a):
    if not a:
        raise SystemExit(__doc__)
    src_opts = {'commit', 'tree', 'workbench-commit'}
    if a[0] == 'paths' and len(a) in (1, 2):
        paths(a[1] if len(a) == 2 else None)
    elif a[0] == 'record' and len(a) == 1:
        record()
    elif a[0] == 'manifest' and len(a) == 1:
        manifest()
    elif a[0] == 'package' and len(a) >= 2:
        package(a[1], opts_of(a[2:], src_opts))
    elif a[0] == 'combined' and len(a) >= 2:
        combined(a[1], opts_of(a[2:], src_opts | {'solver-docs'}))
    elif a[0] == 'verify-beside' and len(a) in (4, 5):
        verify_beside(a[1], a[2], a[3], a[4] if len(a) == 5 else None)
    elif a[0] == 'fullsize' and len(a) >= 1:
        rest, jo = a[1:], None
        if '--json' in rest:
            i = rest.index('--json')
            if i + 1 >= len(rest):
                raise SystemExit(__doc__)
            jo = rest[i + 1]
            rest = rest[:i] + rest[i + 2:]
        fullsize(opts_of(rest, src_opts), jo)
    elif a[0] == 'verify' and len(a) in (2, 3, 4):
        verify(a[1], a[2] if len(a) >= 3 else None, a[3] if len(a) == 4 else None)
    else:
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:])
