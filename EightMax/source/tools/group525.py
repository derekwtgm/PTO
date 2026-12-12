#!/usr/bin/env python3
"""EightMax 5.25 item 3 on the development machine: runs every unit of the grouped comparison with
`eqtime --unit525` (the runner the Windows kit uses, tools/eqtime525_group.hpp), N processors at a time, one unit per
processor; resumable (a finished unit has its file and is skipped). Then concatenates the rows into rows.jsonl for
tools/group525_analyse.py. Plan: release-5.25/plan-5.25.json, item 3 and amendment 1.
  group525.py <eqtime> <specs dir> <out dir> <cpus comma> [budgets comma, default 16,64]"""
import os, subprocess, sys, threading, queue
exe, specs, out, cpus = sys.argv[1], sys.argv[2], sys.argv[3], [int(c) for c in sys.argv[4].split(',')]
budgets = [float(b) for b in (sys.argv[5] if len(sys.argv) > 5 else '16,64').split(',')]
pairs = [(g, ab) for g in ('rg-hu-flop', 'rg-flop3c') for ab in ('compact', 'detailed')]
seeds = list(range(5251, 5261))
os.makedirs(os.path.join(out, 'units'), exist_ok=True)
unit_file = lambda g, ab, s, b: os.path.join(out, 'units', '%s-%s-%d-%gs.jsonl' % (g, ab, s, b))
q = queue.Queue()
for b in budgets:
    for s in seeds:
        for g, ab in pairs:
            if not os.path.exists(unit_file(g, ab, s, b)): q.put((g, ab, s, b))
lock = threading.Lock()
def work(cpu):
    while True:
        try: g, ab, s, b = q.get_nowait()
        except queue.Empty: return
        r = subprocess.run([exe, '--unit525', os.path.join(specs, '%s-%s-%d.json' % (g, ab, s)), g, ab, str(s), '%g' % b, str(cpu), unit_file(g, ab, s, b)])
        with lock: print('unit', g, ab, s, '%gs' % b, 'exit', r.returncode, flush=True)
ts = [threading.Thread(target=work, args=(c,)) for c in cpus]
for t in ts: t.start()
for t in ts: t.join()
with open(os.path.join(out, 'rows.jsonl'), 'w') as o:
    for b in budgets:
        for g, ab in pairs:
            for s in seeds:
                f = unit_file(g, ab, s, b)
                if os.path.exists(f): o.write(open(f).read())
print('ALL DONE', flush=True)
