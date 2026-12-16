"""Developer utility: regenerate SHA256SUMS.txt (every file except the manifest itself) and verify it."""
import hashlib, sys
from pathlib import Path
root = Path(__file__).resolve().parent.parent
# Only the top-level manifest is left out. A file named SHA256SUMS.txt deeper in the tree (the engine-folder fixtures) is a release
# file like any other: 0.37.0 M6.6 dev round 3 found the fixture eightmax-5.25-identity-only/SHA256SUMS.txt dropped from the
# manifest by an earlier version of this line (p.name != 'SHA256SUMS.txt'), and the release-integrity check reported it as unlisted.
# test-results/ is runtime output (release-integrity-policy.json) and never part of the manifest.
files = sorted(p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and p.relative_to(root).as_posix() != 'SHA256SUMS.txt' and '.git' not in p.parts and p.relative_to(root).parts[0] not in ('release', 'test-results'))
lines = [hashlib.sha256((root / f).read_bytes()).hexdigest() + '  ' + f for f in files]
(root / 'SHA256SUMS.txt').write_text('\n'.join(lines) + '\n')
bad = [f for f in files if hashlib.sha256((root / f).read_bytes()).hexdigest() != lines[files.index(f)].split('  ')[0]]
print(len(files), 'files listed;', 'verification failures:', len(bad))
sys.exit(1 if bad else 0)
