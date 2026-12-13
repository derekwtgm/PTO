#!/usr/bin/env python3
"""EightMax Test Workbench 0.37.0 Milestone 6.5: development-machine paths in the files that Milestone 6.5 adds.

Development tool (not shipped: the release ships no new Python script, tests/isolation-0370m64.test.cjs). Run it in the Workbench
tree (or set EM_WORKBENCH_ROOT); the same rule is checked by tests/path-hygiene-0370m65.test.cjs in the tree.

The release record (release-0370-m65.json, written by tools/make-release-0370m65.py record) lists the new files of the milestone.
Evidence and documents written on the development machine may name its folders (home folder, scratch folder, worktrees, temporary
folders). They are replaced by placeholders, the same ones the documents use:
    <repo>     the Workbench development tree or one of its worktrees
    <dev>      the other development trees under the development folder
    <scratch>  the scratch folder of the development session
    <home>     the home folder
    <tmp>      a temporary folder
Files inherited from Milestone 6.4 and earlier are not edited (they are released as they were); a changed 6.4 file may keep the
occurrences its 6.4 version had (tests/fixtures/m65/path-hygiene-inherited-0370m65.json, counted from the 6.4 ZIP).

    python3 -I path-hygiene-0370m65.py check              exit 0 when no new file names a development-machine path, 1 otherwise
    python3 -I path-hygiene-0370m65.py fix                rewrite the new files (text, .gz, .tgz members); then check
    python3 -I path-hygiene-0370m65.py inherited M64_ZIP  write the inherited-count fixture from the 6.4 ZIP

Synthetic arguments in tests (for example '--out /tmp/a') are kept: under tests/ only the home, scratch and development folders count.
After fix, run tools/make-release-0370m65.py record and manifest again (the SHA-256 of a rewritten file changes).
"""
import gzip, io, json, os, re, sys, tarfile, zipfile

ROOT = os.path.abspath(os.environ.get('EM_WORKBENCH_ROOT') or os.getcwd())   # the Workbench tree (default: the current folder)
RECORD = os.path.join(ROOT, 'release-0370-m65.json')
INHERITED = os.path.join(ROOT, 'tests', 'fixtures', 'm65', 'path-hygiene-inherited-0370m65.json')
NEW_KEYS = ['newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'otherNewFiles']
SELF = {'tests/path-hygiene-0370m65.test.cjs'}   # its own rule examples

# ordered: the most specific first
RULES = [
    (re.compile(rb'/home/user/work/dev65/EightMax-Test-Workbench'), b'<repo>'),
    (re.compile(rb'/home/user/work/dev65-wt/[A-Za-z0-9_-]+'), b'<repo>'),
    (re.compile(rb'/tmp/claude-0/s/[0-9a-f]+/scratchpad'), b'<scratch>'),
    (re.compile(rb'/tmp/claude-0[A-Za-z0-9_./-]*'), b'<tmp>'),
    (re.compile(rb'/home/user/work'), b'<dev>'),
    (re.compile(rb'/home/user'), b'<home>'),
    (re.compile(rb'(?<![A-Za-z0-9_.])/root(?=/)'), b'<home>'),
]
TMP_RULE = (re.compile(rb'(?<![A-Za-z0-9_.<>-])/tmp/'), b'<tmp>/')
# what counts as a development-machine path
STRICT = re.compile(rb'/home/user|/tmp/claude|claude-0/|(?<![A-Za-z0-9_.])/root/')
LOOSE_TMP = re.compile(rb'(?<![A-Za-z0-9_.<>-])/tmp/')


def is_test(rel):
    return rel.startswith('tests/') and not rel.startswith('tests/fixtures/')


def count(rel, data):
    n = len(STRICT.findall(data))
    if not is_test(rel):
        n += len(LOOSE_TMP.findall(data))
    return n


def rewrite(rel, data):
    for rx, to in RULES:
        data = rx.sub(to, data)
    if not is_test(rel):
        data = TMP_RULE[0].sub(TMP_RULE[1], data)
    return data


def payloads(rel, raw):
    """The bytes to scan: plain files as they are, .gz decompressed, .tgz/.tar.gz members decompressed, .zip members."""
    if rel.endswith(('.tgz', '.tar.gz')):
        out = []
        with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as t:
            for m in t.getmembers():
                if m.isfile():
                    out.append(t.extractfile(m).read())
                out.append(m.name.encode())
        return out
    if raw[:2] == b'\x1f\x8b':
        return [gzip.decompress(raw)]
    if raw[:4] == b'PK\x03\x04':
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            return [z.read(n) for n in z.namelist()] + [n.encode() for n in z.namelist()]
    return [raw]


def fixed(rel, raw):
    if rel.endswith(('.tgz', '.tar.gz')):
        src = tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz')
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode='wb', mtime=0) as gz, tarfile.open(fileobj=gz, mode='w', format=tarfile.PAX_FORMAT) as dst:
            for m in src.getmembers():
                body = src.extractfile(m).read() if m.isfile() else None
                m.name = rewrite(rel, m.name.encode()).decode()
                if body is not None:
                    body = rewrite(rel, body)
                    m.size = len(body)
                    dst.addfile(m, io.BytesIO(body))
                else:
                    dst.addfile(m)
        src.close()
        return buf.getvalue()
    if raw[:2] == b'\x1f\x8b':
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode='wb', mtime=0) as gz:
            gz.write(rewrite(rel, gzip.decompress(raw)))
        return buf.getvalue()
    if raw[:4] == b'PK\x03\x04':
        raise SystemExit('path-hygiene: %s is a ZIP; rewrite it by hand' % rel)
    return rewrite(rel, raw)


def new_files():
    rec = json.load(open(RECORD, encoding='utf-8'))
    files = []
    for k in NEW_KEYS:
        files += rec.get(k, [])
    return sorted(set(f for f in files if f not in SELF)), rec.get('changedModules', [])


def inherited():
    if not os.path.exists(INHERITED):
        return {}
    return json.load(open(INHERITED, encoding='utf-8'))['counts']


def check(verbose=True):
    new, changed = new_files()
    inh = inherited()
    problems = []
    for rel in new + changed:
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p):
            continue
        n = sum(count(rel, b) for b in payloads(rel, open(p, 'rb').read()))
        allowed = inh.get(rel, 0) if rel in changed else 0
        if n > allowed:
            problems.append((rel, n, allowed))
    if verbose:
        for rel, n, allowed in problems:
            print('path-hygiene: %s: %d development-machine path(s)%s' % (rel, n, ' (6.4 had %d)' % allowed if allowed else ''))
        print('path-hygiene: %d new and %d changed files checked, %d with development-machine paths' % (len(new), len(changed), len(problems)))
    return problems


def fix():
    new, _ = new_files()
    changed_files = []
    for rel in new:
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p):
            continue
        raw = open(p, 'rb').read()
        if sum(count(rel, b) for b in payloads(rel, raw)) == 0:
            continue
        out = fixed(rel, raw)
        if out != raw:
            open(p, 'wb').write(out)
            changed_files.append(rel)
    for rel in changed_files:
        print('path-hygiene: rewrote', rel)
    print('path-hygiene: %d files rewritten; run tools/make-release-0370m65.py record and manifest again' % len(changed_files))


def write_inherited(m64_zip):
    _, changed = new_files()
    counts = {}
    with zipfile.ZipFile(m64_zip) as z:
        names = z.namelist()
        prefix = names[0].split('/')[0] + '/'
        for rel in changed:
            n = prefix + rel
            if n in names:
                c = sum(count(rel, b) for b in payloads(rel, z.read(n)))
                if c:
                    counts[rel] = c
    os.makedirs(os.path.dirname(INHERITED), exist_ok=True)
    with open(INHERITED, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'format': 'eightmax-path-hygiene-inherited', 'version': 1,
                   'note': 'development-machine paths that changed Milestone 6.4 files already had in the 6.4 ZIP (counted by tools/path-hygiene-0370m65.py inherited)',
                   'counts': counts}, f, indent=1, sort_keys=True)
        f.write('\n')
    print('path-hygiene: inherited counts for %d changed files written' % len(counts))


def main(argv):
    if argv[:1] == ['check']:
        return 1 if check() else 0
    if argv[:1] == ['fix']:
        fix()
        return 1 if check() else 0
    if argv[:1] == ['inherited'] and len(argv) == 2:
        write_inherited(argv[1])
        return 0
    sys.stderr.write(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
