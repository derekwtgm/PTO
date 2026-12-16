# S1: summaries of the c1d520 investigation from the JSON files in this folder. python3 -I analyze.py <folder>
import json, sys, os
os.chdir(sys.argv[1] if len(sys.argv) > 1 else '.')
def L(f):
  try: return json.load(open(f))
  except Exception: return {}
js = json.load(open('js-traj.json')); J = {k: {p['it']: p['ex'] for p in js[k]['points']} for k in js}
T = {(c, k): {x['it']: x['ex'] for x in json.load(open('traj-%s-%s.json' % (c, k)))['checks']} for c in ['gen', 'avx2'] for k in ['plain', 'raked']}
out = []
p = out.append
p('## trajectories (checkEvery=1, 1000 iterations, threads 1)')
for k in ['plain', 'raked']:
  g, a = T['gen', k], T['avx2', k]
  p('== %s: first iteration where the gen and avx2 exploitability bits differ: %s' % (k, next((i for i in sorted(g) if g[i] != a[i]), None)))
  p('it gen avx2 js |gen-avx2| |gen-js| |avx2-js|')
  for i in [1, 2, 3, 5, 10, 20, 50, 100, 200, 300, 500, 700, 1000]:
    jj = J[k].get(i)
    p('%d %.10g %.10g %s %.3e %s %s' % (i, g[i], a[i], '%.10g' % jj if jj is not None else '-', abs(g[i] - a[i]), '%.3e' % abs(g[i] - jj) if jj is not None else '-', '%.3e' % abs(a[i] - jj) if jj is not None else '-'))
  for lo, hi in [(1, 100), (101, 1000), (500, 1000)]:
    d = [abs(g[i] - a[i]) for i in range(lo, hi + 1)]; r = [abs(g[i] - a[i]) / g[i] for i in range(lo, hi + 1)]
    p('iterations %d-%d: max |gen-avx2| %.3e, max relative %.3e, mean relative %.3e; avx2 below gen at %d of %d' % (lo, hi, max(d), max(r), sum(r) / len(r), sum(1 for i in range(lo, hi + 1) if a[i] < g[i]), hi - lo + 1))
p('## the c1d520 rule |native_raked - js_raked| <= 2|native_plain - js_plain| + 1e-4 at the iterations where the JS core was measured')
for c in ['gen', 'avx2']:
  for i in sorted(J['plain']):
    du = abs(T[c, 'plain'][i] - J['plain'][i]); dr = abs(T[c, 'raked'][i] - J['raked'][i]); b = 2 * du + 1e-4
    p('%d %s du %.3e dr %.3e bound %.3e %s' % (i, c, du, dr, b, 'pass' if dr <= b else 'FAIL'))
p('## iterates: max |gen - avx2| of the per-hand action probabilities and of the EVs (precision=full)')
for k in ['plain', 'raked']:
  for n in [1, 10, 100, 1000]:
    row = []
    for r in ['root', 'p0', 'p01']:
      g = L('nodes/node-gen-%s-%d-%s.json' % (k, n, r)); a = L('nodes/node-avx2-%s-%d-%s.json' % (k, n, r))
      row.append('%s (%d actions) strategy %.3e ev %.3e' % (r, len(g['actions']), max(abs(x - y) for x, y in zip(g['strategy'], a['strategy'])), max(abs(x - y) for gg, aa in zip(g['ev'], a['ev']) for x, y in zip(gg, aa))))
    p('%s %d: %s' % (k, n, ' | '.join(row)))
p('## check64 (double evaluation of the stored strategy)')
for k in ['plain', 'raked']:
  for n in [100, 1000]:
    for c in ['gen', 'avx2']:
      d = L('c64-%s-%s-%d.json' % (c, k, n)); p('%s %d %s double %.10g float32 %.10g interval %s' % (k, n, c, d['double']['pct'], d['float32']['pct'], d['double'].get('interval')))
print('\n'.join(out))
