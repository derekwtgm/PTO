import json, sys
a = json.load(open(sys.argv[1])); b = json.load(open(sys.argv[2]))
diffs = []
def walk(x, y, p):
    if isinstance(x, dict) and isinstance(y, dict):
        for k in sorted(set(x) | set(y)):
            if k not in x: diffs.append((p + '/' + k, 'missing in mine', y[k] if not isinstance(y[k], list) else '...')); continue
            if k not in y: diffs.append((p + '/' + k, 'missing in theirs', x[k])); continue
            walk(x[k], y[k], p + '/' + k)
    elif isinstance(x, list) and isinstance(y, list):
        if len(x) != len(y): diffs.append((p, 'length', len(x), len(y))); return
        for i, (u, v) in enumerate(zip(x, y)): walk(u, v, p + '[%d]' % i)
    elif isinstance(x, bool) or isinstance(y, bool):
        if x is not y: diffs.append((p, x, y))
    elif isinstance(x, (int, float)) and isinstance(y, (int, float)):
        if x != y: diffs.append((p, x, y, 'abs diff', abs(x - y)))
    elif x != y: diffs.append((p, x, y))
walk(a, b, '')
print(len(diffs), 'differences (numbers compared as exact doubles; 1 == 1.0)')
for d in diffs[:40]: print(d)
