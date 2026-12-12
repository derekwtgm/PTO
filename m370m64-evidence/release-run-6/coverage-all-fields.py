# Compares EVERY field of a Windows coverage.json (option U) with the package's Linux coverage.json and prints, per field path, how many
# values differ and two examples (Windows / Linux). Arrays are compared element by element in order.
# Usage: python3 -I coverage-all-fields.py WINDOWS_COVERAGE_JSON LINUX_COVERAGE_JSON
import json, sys, collections
w = json.load(open(sys.argv[1], encoding='utf-8-sig')); l = json.load(open(sys.argv[2], encoding='utf-8-sig'))
diffs = collections.OrderedDict(); same = [0]
def note(p, a, b):
    d = diffs.setdefault(p, {'count': 0, 'examples': []}); d['count'] += 1
    if len(d['examples']) < 2: d['examples'].append([a if not isinstance(a, (dict, list)) else type(a).__name__, b if not isinstance(b, (dict, list)) else type(b).__name__])
def cmp(a, b, p):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in list(a) + [k for k in b if k not in a]:
            if k not in a or k not in b: note(p + '.' + k + ' (present on one side only)', k in a, k in b)
            else: cmp(a[k], b[k], p + '.' + k)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b): note(p + ' (length)', len(a), len(b))
        for x, y in zip(a, b): cmp(x, y, p + '[]')
    elif a != b: note(p, a, b)
    else: same[0] += 1
cmp(w, l, '')
print(f'fields with the same value: {same[0]}; field paths with a difference: {len(diffs)}')
for p, d in diffs.items(): print(f"{d['count']:5d}  {p}  e.g. {json.dumps(d['examples'], ensure_ascii=False)[:200]}")
