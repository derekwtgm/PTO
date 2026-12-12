#!/usr/bin/env python3
# REPRO 6.4: my own protocol-4 spec for the decision, written from notes A 5.1.1, MW-PROTOCOL.md and
# mw.cpp parseRules / mw_es.hpp Rules::build (NOT from the Workbench translator or the Python reference).
# Input: derive.py output (my own facts). Menus: the committed result's request (menus "default" listed in
# source.detail.menus) + the recorded CO open 2.5 bb. Output: spec.json, node.json, ev.json, plan.json.
import json, sys, os

dec = json.load(open(sys.argv[1]))['decision']
out = sys.argv[2]
order_variant = sys.argv[3] if len(sys.argv) > 3 else 'mine'
BBC = dec['blinds']['bb']
bb = lambda chips: chips / BBC                     # one correctly rounded division per number
eng = dec['engineSeats']                           # table seats in preflop order from the root actor (CO..BB)
n = len(eng)
ante = dec['blinds']['ante']
start = dict(zip(range(8), dec['startStacks']))
stacks = [bb(start[s] - ante) for s in eng]        # behind at the root after antes, before blinds
posted = [bb(dec['blinds']['sb']) if s == dec['sbSeat'] else bb(BBC) if s == dec['bbSeat'] else 0 for s in eng]
ownAnte = [bb(ante) for _ in eng]
common = bb(dec['deadAntes'])                      # antes of UTG, UTG+1, MP, HJ (folded before the root)
pot0 = bb(dec['deadAntes'] + ante * n)             # common + sum(ownAnte), computed in chips
# card numbers and the full 1326 range sorted by comboId
def combo(a, b): return sum(51 - i for i in range(a)) + (b - a - 1)
rng = [[combo(a, b), a, b, 1] for a in range(52) for b in range(a + 1, 52)]
assert [h[0] for h in rng] == list(range(1326))
pre_bets = [[4, 2.2], [4, bb(250)], [0, 0]] if order_variant == 'mine' else [[4, 2.2], [0, 0], [4, bb(250)]]
post = {'cap': 2, 'bets': [[2, 0.33], [2, 0.66], [2, 1], [0, 0]], 'raises': [[3, 3], [0, 0]]}
SEED = 1899539349
spec = {
    'protocol': 4, 'algorithm': 'external', 'engine': 'EightMax multiway', 'n': n, 'board': [],
    'anteOf': ownAnte, 'device': 'cpu', 'gpuMiB': 512,
    'hands': [rng for _ in range(n)],
    'rules': {'stacks': stacks, 'prior': [0] * n, 'folded': [], 'common': common, 'pot0': pot0,
              'ownAnte': ownAnte, 'posted': posted, 'open': [True] * n, 'pre': True, 'shove': False, 'noLimp': True,
              'sizes': {'0': {'cap': 4, 'bets': pre_bets, 'raises': [[3, 3], [0, 0]]},
                        '3': post, '4': post, '5': post}},
    'batchDeals': 1, 'weighting': 'linear', 'regretMatching': 'standard', 'actionStreams': 'shared',
    'actionSeed': SEED,
    'state': {'rng': 1, 'actionRng': SEED, 'iterations': 0, 'trainingDeals': 0, 'stateVisits': 0},
    'abstraction': 'compact', 'groupKeys': {'abstraction': 'compact', 'small': [False] * n},
}

# ---- minimal Python port of mw_es.hpp Rules::build / root / advance (preflop only) to find the path ----
EPS = 1e-9
R = spec['rules']
def build(length, previous, put, live, acted, price, full, count, last):
    s = {'put': list(put), 'live': list(live), 'acted': list(acted), 'previous': list(previous), 'full': full, 'count': count}
    total = [previous[p] + put[p] for p in range(n)]
    behind = [max(0.0, R['stacks'][p] - total[p]) for p in range(n)]
    acting = [live[p] and behind[p] > EPS for p in range(n)]
    liveCount, left = sum(live), sum(acting)
    s.update(total=total, behind=behind, pot=R['pot0'] + sum(total), price=price, actor=-1, to=[], facing=False)
    nxt = last
    if liveCount > 1:
        for _ in range(n):
            nxt = (nxt + 1) % n
            p = nxt
            if acting[p] and (put[p] < price - EPS or (left > 1 and acted[p] < 0)): s['actor'] = p; break
    if s['actor'] < 0: s['kind'] = 'not-decision'; return s
    p = s['actor']
    remaining = R['stacks'][p] - previous[p]; call = min(price, remaining)
    facing = price > put[p] + EPS; s['facing'] = facing
    to = [put[p], call] if facing else [put[p]]
    allInOpp = any(live[i] and i != p and behind[i] <= EPS and put[i] > EPS for i in range(n))
    respondent = any(live[i] and i != p and R['stacks'][i] - previous[i] > price + EPS for i in range(n))
    if length == 0 and count == 0 and facing and remaining > price + EPS and left > 1 and not allInOpp and (R['shove'] or R['noLimp']):
        to = to[:1]
    row = R['sizes']['0']
    if respondent and count < row['cap'] and (facing or R['open'][p]) and (acted[p] < 0 or price - acted[p] >= full - EPS):
        lst = row['raises'] if count else row['bets']
        am = []
        for kind, value in lst:
            t = remaining
            if kind == 4: t = value
            if kind == 3: t = value * price
            if kind == 2: t = price + value * (s['pot'] + (price - put[p] if facing else 0))
            t = min(remaining, max(price + full, t))
            if t > price + EPS and not any(abs(x - t) < EPS for x in am): am.append(t)
        to += sorted(am)
    s['to'] = to; s['kind'] = 'decision'
    return s
def advance(t, a):
    live, put, acted = list(t['live']), list(t['put']), list(t['acted'])
    p = t['actor']; to = t['to'][a]
    if t['facing'] and a == 0: live[p] = False
    put[p] = to; acted[p] = to
    inc = to > t['price'] + EPS
    return build(0, t['previous'], put, live, acted, to if inc else t['price'], max(t['full'], to - t['price']) if inc else t['full'],
                 t['count'] + (1 if inc else 0), p)
s = build(0, [0] * n, R['posted'], [True] * n, [-1] * n, 1, 1, 0, -1)
# recorded line from the root: CO raise to 250, BTN fold, SB fold (from my derived history)
line = dec['history'][dec['root']['i']:]
path = []
names = []
for pos, typ, to in line:
    if typ == 'fold': slot = 0
    elif typ == 'raise': slot = [i for i, x in enumerate(s['to']) if x > s['price'] + EPS and abs(x - bb(to)) < 1e-9][0]
    elif typ == 'call': slot = 1
    names.append([s['actor'], slot, s['to'][slot]])
    path.append(slot)
    s = advance(s, slot)
hero_engine_seat = eng.index(dec['heroSeat'])
assert s['actor'] == hero_engine_seat
plan = {'path': path, 'steps': names, 'heroNode': {'actor': s['actor'], 'pot': s['pot'], 'price': s['price'], 'facing': s['facing'],
        'behind': s['behind'], 'committed': s['total'], 'actions': s['to']}, 'heroRangeIndex': dec['heroComboId']}
node = {'path': path, 'board': [], 'rangeSeat': hero_engine_seat, 'offset': dec['heroComboId'], 'limit': 1}
ev = {'path': path, 'board': [], 'hands': [dec['heroComboId']], 'policy': 'average', 'method': 'auto', 'samples': 20000,
      'seed': 7, 'timeLimitMs': 600000, 'threads': 2}
os.makedirs(out, exist_ok=True)
json.dump(spec, open(out + '/spec.json', 'w'), separators=(',', ':'))
json.dump(node, open(out + '/node.json', 'w'), separators=(',', ':'))
json.dump(ev, open(out + '/ev.json', 'w'), separators=(',', ':'))
json.dump(plan, open(out + '/plan.json', 'w'), indent=1)
print(json.dumps(plan))
