#!/usr/bin/env python3
"""EightMax 5.25 item 3: analysis of the rows group525.py writes (release-5.25/plan-5.25.json, item 3 and amendment 1).
Written before the run. Per pair (game, grouping) and budget: d_s = ln(NashConv rbes / NashConv default) over the
paired seeds at equal training time; two-sided t interval of the mean at level 0.05/8 (Bonferroni over 4 pairs x 2
budgets). better: interval below 0; worse: above 0; else unresolved. Rule G per grouping: rbes is a candidate only if
it is better on both games of the grouping and worse on none, at both budgets, with no table limit reached where the
default did not; the verdict that matters still waits for the user's PC. Equal deals are reported as information.
usage: group525_analyse.py rows.jsonl [out.json]"""
import json, math, sys
from statistics import mean, stdev

def tq(p, df):
    # two-sided Student t quantile: P(|T| > q) = p, by bisection on the regularized incomplete beta function
    def ibeta(x, a, b):
        if x <= 0: return 0.0
        if x >= 1: return 1.0
        lb = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1 - x)
        def cf(x, a, b):
            qab, qap, qam = a + b, a + 1, a - 1; c, d = 1.0, 1 - qab * x / qap
            d = 1 / (d if abs(d) > 1e-300 else 1e-300); h = d
            for m in range(1, 400):
                m2 = 2 * m; aa = m * (b - m) * x / ((qam + m2) * (a + m2))
                d = 1 + aa * d; d = 1 / (d if abs(d) > 1e-300 else 1e-300); c = 1 + aa / c if abs(1 + aa / c) > 1e-300 else 1e-300; h *= d * c
                aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
                d = 1 + aa * d; d = 1 / (d if abs(d) > 1e-300 else 1e-300); c = 1 + aa / c if abs(1 + aa / c) > 1e-300 else 1e-300; de = d * c; h *= de
                if abs(de - 1) < 1e-15: break
            return h
        return math.exp(lb) * cf(x, a, b) / a if x < (a + 1) / (a + b + 2) else 1 - math.exp(lb) * cf(1 - x, b, a) / b
    tail = lambda q: ibeta(df / (df + q * q), df / 2, 0.5)  # P(|T| > q)
    lo, hi = 0.0, 1e3
    for _ in range(200):
        mid = (lo + hi) / 2
        if tail(mid) > p: lo = mid
        else: hi = mid
    return (lo + hi) / 2

rows = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
rows = [r for r in rows if 'error' not in r]
by = {}
for r in rows:
    g, ab, s, b = r['tag'].split('|'); by.setdefault((g, ab, float(b)), {}).setdefault(int(s), {})[(r['arm'], r['kind'])] = r
LEVEL = 0.05 / 8
out = {'tool': 'group525_analyse.py', 'level': LEVEL, 'pairs': []}
verdict = {}
for (g, ab, b), seeds in sorted(by.items()):
    d, de, lim = [], [], []
    for s, a in sorted(seeds.items()):
        R, D, E = a.get(('rbes', 'time')), a.get(('default', 'time')), a.get(('default', 'deals'))
        if R and D: d.append(math.log(R['nashConv'] / D['nashConv'])); lim.append((R['limitReached'], D['limitReached']))
        if R and E: de.append(math.log(R['nashConv'] / E['nashConv']))
    e = {'game': g, 'grouping': ab, 'budget': b, 'n': len(d)}
    if len(d) >= 2:
        m, sd = mean(d), stdev(d); q = tq(LEVEL, len(d) - 1); h = q * sd / math.sqrt(len(d))
        e.update(meanLn=m, ratio=math.exp(m), ciRatio=[math.exp(m - h), math.exp(m + h)], t=q,
                 verdict='better' if m + h < 0 else 'worse' if m - h > 0 else 'unresolved',
                 limitWhereDefaultNot=sum(1 for x, y in lim if x and not y))
        if de: e['equalDealsRatio'] = math.exp(mean(de))
    out['pairs'].append(e); verdict.setdefault(ab, []).append(e)
out['ruleG'] = {}
for ab, es in verdict.items():
    full = len(es) == 4 and all(e.get('n', 0) >= 2 for e in es)
    worse = [e for e in es if e.get('verdict') == 'worse' or e.get('limitWhereDefaultNot', 0) > 0]
    better = all(e.get('verdict') == 'better' for e in es)
    out['ruleG'][ab] = ('incomplete' if not full else
                        'closed: rbes worse (or at the table limit where the default is not) on ' + ', '.join('%s %gs' % (e['game'], e['budget']) for e in worse) if worse else
                        'candidate on the development machine; the verdict waits for the user\'s PC' if better else
                        'not a candidate (not better on every pair at both budgets); the default stays')
for e in out['pairs']:
    print('%-11s %-9s %4gs n=%-2d ratio %-7s CI %-22s %-10s equal deals %s' % (e['game'], e['grouping'], e['budget'], e['n'], '%.3f' % e['ratio'] if 'ratio' in e else '-',
          '[%.3f, %.3f]' % tuple(e['ciRatio']) if 'ciRatio' in e else '-', e.get('verdict', '-'), '%.3f' % e['equalDealsRatio'] if 'equalDealsRatio' in e else '-'))
for k, v in out['ruleG'].items(): print('rule G', k + ':', v)
if len(sys.argv) > 2: json.dump(out, open(sys.argv[2], 'w'), indent=1)
