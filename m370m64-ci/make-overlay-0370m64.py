#!/usr/bin/env python3
"""Write m370m64-overlay/ = the files of a Milestone 6.4 development tree that are new or differ from the Milestone 6.3 release ZIP.

Usage: python -I make-overlay-0370m64.py M63_ZIP DEV_TREE OVERLAY_DIR
  M63_ZIP      EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip (SHA-256 checked)
  DEV_TREE     the development EightMax-Test-Workbench folder
  OVERLAY_DIR  output folder (replaced): OVERLAY_DIR/EightMax-Test-Workbench/<changed files> and OVERLAY_DIR/DELETED.txt
The CI workflows assemble the 6.4 tree as: extract the 6.3 ZIP, copy the overlay over it, delete the files in DELETED.txt.
"""
import hashlib, os, shutil, sys, zipfile

M63_SHA256 = '9c2d82436d2128357b3865316766fada9a5f64ca4d14c84eed452eb69cb5acf5'
TOP = 'EightMax-Test-Workbench/'
SKIP_DIRS = {'.git', 'node_modules', '__pycache__'}


def main():
    zp, tree, outdir = sys.argv[1:4]
    h = hashlib.sha256(open(zp, 'rb').read()).hexdigest()
    if h != M63_SHA256:
        sys.exit('6.3 ZIP sha256 %s, expected %s' % (h, M63_SHA256))
    z = zipfile.ZipFile(zp)
    base = {}
    for n in z.namelist():
        if n.startswith(TOP) and not n.endswith('/'):
            base[n[len(TOP):]] = hashlib.sha256(z.read(n)).hexdigest()
    cur = {}
    for d, dirs, files in os.walk(tree):
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
        for f in files:
            p = os.path.join(d, f)
            rel = os.path.relpath(p, tree).replace(os.sep, '/')
            cur[rel] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    changed = sorted(r for r in cur if base.get(r) != cur[r])
    deleted = sorted(r for r in base if r not in cur)
    if os.path.exists(outdir):
        shutil.rmtree(outdir)
    for r in changed:
        dst = os.path.join(outdir, 'EightMax-Test-Workbench', *r.split('/'))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(tree, *r.split('/')), dst)
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, 'DELETED.txt'), 'w', encoding='utf-8', newline='\n') as f:
        for r in deleted:
            f.write(r + '\n')
    new = [r for r in changed if r not in base]
    print('overlay: %d files (%d new, %d changed), %d deleted' % (len(changed), len(new), len(changed) - len(new), len(deleted)))
    for r in changed:
        print(('  new  ' if r not in base else '  mod  ') + r)
    for r in deleted:
        print('  del  ' + r)


if __name__ == '__main__':
    main()
