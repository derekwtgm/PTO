# Poker-rule legality of every returned action, from my own derived decision facts (chips).
import json, math, sys
FI = '/home/user/work/dev64/EightMax-Test-Workbench/examples/solver-analysis/first-integration'
def check(resfile, decfile):
    dec = json.load(open(decfile))['decision']; r = json.load(open(FI + '/' + resfile))
    bet, stack, cur, last = dec['heroStreetBet'], dec['heroStack'], dec['currentBet'], dec['lastRaise']
    allin_to = bet + stack; min_to = min(cur + last, allin_to)
    out = []
    for a in r['actions']:
        k, to = a['kind'], a['toChips']
        if k == 'fold': ok = cur > bet and to == bet; why = 'facing %d more; fold keeps %d in' % (cur - bet, bet)
        elif k == 'check': ok = cur == bet; why = 'check only when nothing to call'
        elif k == 'call': ok = to == min(cur, allin_to) and to - bet == dec['callAmount']; why = 'call to %d adds %d (stack %d)' % (to, to - bet, stack)
        elif k == 'raise': ok = min_to <= to < allin_to and to - cur >= last; why = 'raise to %d: increment %d >= last full raise %d, within [%d,%d)' % (to, to - cur, last, min_to, allin_to)
        elif k == 'all-in': ok = to == allin_to and to > cur; why = 'all-in to %d = stack %d + bet %d; %s raise' % (to, stack, bet, 'full' if to - cur >= last else 'short')
        else: ok = False; why = 'unknown kind'
        out.append([a['label'], k, to, ok, why])
    fr = [a['frequency'] for a in r['actions']]; ev = [a['evBB'] for a in r['actions']]
    return {'file': resfile, 'actions': out, 'allLegal': all(o[3] for o in out), 'freqSum': sum(fr),
            'freqInRange': all(0 <= f <= 1 for f in fr), 'evFinite': all(e is None or math.isfinite(e) for e in ev),
            'noDuplicates': len(set((o[1], o[2]) for o in out)) == len(out), 'gtoClaim': r['gtoClaim'], 'accuracyVerified': r['accuracyVerified']}
for rf, df in (('workbench-result.json', 'derive-2.5.json'), ('precomputed-2.0-result.json', 'derive-2.0.json'), ('approximation-2.5-result.json', 'derive-2.5.json')):
    print(json.dumps(check(rf, df), indent=0))
