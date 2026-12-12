#!/usr/bin/env python3
# REPRO 6.4: independent derivation of the hero decision facts from the recorded JSONL only.
# Uses only: game (sb, bb, ante, anteType), button, players[seat,startStack,holeCards], actions[seat,type,to].
# Recomputes everything else by hand and checks the recorded 'before' fields and positions against it.
import json, sys

path, hand_no, k = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
recs = [json.loads(l) for l in open(path) if l.strip()]
rec = [r for r in recs if r['hand'] == hand_no][0]
g = rec['game']
SB, BB, ANTE = g['sb'], g['bb'], g['ante']
assert g['anteType'] == 'individual'
seats = sorted(p['seat'] for p in rec['players'] if p['dealtIn'])
N = len(seats)
btn = rec['button']
# clockwise order starting after the button
def nxt(s):
    i = seats.index(s); return seats[(i + 1) % N]
sb_seat = nxt(btn) if N > 2 else btn
bb_seat = nxt(sb_seat)
# 8-max position names, clockwise from the button
names8 = ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO']
pos = {}
s = btn
for i in range(N):
    pos[s] = names8[i] if N == 8 else None
    s = nxt(s)
problems = []
for p in rec['players']:
    if pos[p['seat']] != p['position']: problems.append(('position', p['seat'], pos[p['seat']], p['position']))
start = {p['seat']: p['startStack'] for p in rec['players']}
cards = {p['seat']: p['holeCards'] for p in rec['players']}
# all 16 hole cards + board unique and valid
allc = [c for p in rec['players'] for c in p['holeCards']] + rec['board']
RANKS, SUITS = '23456789TJQKA', 'cdhs'
for c in allc:
    if len(c) != 2 or c[0] not in RANKS or c[1] not in SUITS: problems.append(('card', c))
if len(set(allc)) != len(allc): problems.append(('duplicate cards',))
# posts
stack = dict(start); bet = {s: 0 for s in seats}; committed = {s: 0 for s in seats}
for s in seats:
    a = min(ANTE, stack[s]); stack[s] -= a; committed[s] += a
ante_paid = dict(committed)
for s, b in ((sb_seat, SB), (bb_seat, BB)):
    a = min(b, stack[s]); stack[s] -= a; bet[s] += a; committed[s] += a
for p in rec['players']:
    s = p['seat']
    if p['antePaid'] != ante_paid[s] or p['blindPaid'] != bet[s] or p['stackAfterPosts'] != stack[s]:
        problems.append(('posts', s))
opening_pot = sum(committed.values())
if opening_pot != rec['openingPot']: problems.append(('openingPot', opening_pot, rec['openingPot']))
# preflop order: first seat after BB
order = []
s = nxt(bb_seat)
for i in range(N): order.append(s); s = nxt(s)
if order[0] != rec['firstActor']: problems.append(('firstActor', order[0], rec['firstActor']))
status = {s: 'active' for s in seats}
cur, last_raise, street = BB, BB, 'preflop'
hist = []
dec = None
for a in rec['actions']:
    if a['street'] != street:
        # new street: bets reset
        street = a['street']; cur = 0; last_raise = BB
        for s2 in seats: bet[s2] = 0
    s2 = a['seat']
    pot = sum(committed.values())
    to_call = max(0, cur - bet[s2])
    call_amt = min(to_call, stack[s2])
    max_to = bet[s2] + stack[s2]
    min_to = min(cur + last_raise if cur > 0 else BB, max_to)
    can_raise = max_to > cur  # (no capped / short all-in reopen issues in this hand)
    mine = {'pot': pot, 'currentBet': cur, 'lastRaise': last_raise, 'stack': stack[s2], 'bet': bet[s2],
            'toCall': to_call, 'callAmount': call_amt, 'canCheck': to_call == 0, 'canRaise': can_raise,
            'minRaiseTo': min_to, 'maxRaiseTo': max_to}
    if mine != a['before']:
        problems.append(('before', a['i'], {kk: (mine[kk], a['before'].get(kk)) for kk in mine if mine[kk] != a['before'].get(kk)}))
    if a['i'] == k:
        live_others = [x for x in seats if x != s2 and status[x] != 'folded']
        eff = min(stack[s2] + bet[s2], max(stack[x] + bet[x] for x in live_others))
        dec = {'heroSeat': s2, 'heroPos': pos[s2], 'heroCards': cards[s2], 'button': btn, 'sbSeat': sb_seat, 'bbSeat': bb_seat,
               'positions': {str(x): pos[x] for x in seats}, 'startStacks': [start[x] for x in seats],
               'blinds': {'sb': SB, 'bb': BB, 'ante': ANTE, 'anteType': g['anteType']}, 'openingPot': opening_pot,
               'history': [[pos[h[0]], h[1], h[2]] for h in hist], 'pot': pot, 'currentBet': cur, 'toCall': to_call,
               'callAmount': call_amt, 'heroStack': stack[s2], 'heroStreetBet': bet[s2], 'heroCommitted': committed[s2],
               'effectiveStack': eff, 'effectiveStackBehindOnly': min(stack[s2], max(stack[x] for x in live_others)),
               'legalKinds': (['fold'] if to_call > 0 else []) + (['check'] if to_call == 0 else ['call']) +
                             (['raise', 'all-in'] if can_raise and min_to < max_to else (['all-in'] if can_raise else [])),
               'raiseRange': [min_to, max_to], 'lastRaise': last_raise, 'recorded': {'type': a['type'], 'to': cur if a['type'] == 'call' else a['to']},
               'liveSeatsPreflopOrder': [x for x in order if status[x] != 'folded'],
               'foldedBeforeRoot': None, 'deadAntes': None,
               'committedBySeat': {str(x): committed[x] for x in seats}, 'stacksBySeat': {str(x): stack[x] for x in seats},
               'betsBySeat': {str(x): bet[x] for x in seats}}
    # apply
    t = a['type']
    if t == 'fold':
        status[s2] = 'folded'; added = 0
    elif t == 'check':
        assert to_call == 0; added = 0
    elif t == 'call':
        added = call_amt; bet[s2] += added; stack[s2] -= added; committed[s2] += added
    elif t == 'raise':
        to = a['to']; assert min_to <= to <= max_to, (a['i'], to)
        added = to - bet[s2]; bet[s2] = to; stack[s2] -= added; committed[s2] += added
        if to - cur >= last_raise: last_raise = to - cur
        cur = to
    if added != a['added']: problems.append(('added', a['i'], added, a['added']))
    if stack[s2] == 0 and not a['allIn']: problems.append(('allIn', a['i']))
    hist.append((s2, t, a['to'] if t == 'raise' else None))
# root = first voluntary action; seats folded before it contribute dead antes
first_vol = next(h for h in rec['actions'] if h['type'] != 'fold')
fb = [h['seat'] for h in rec['actions'] if h['i'] < first_vol['i'] and h['type'] == 'fold']
dec['root'] = {'i': first_vol['i'], 'seat': first_vol['seat'], 'pos': pos[first_vol['seat']]}
dec['foldedBeforeRoot'] = [pos[x] for x in fb]
dec['deadAntes'] = sum(ante_paid[x] for x in fb)
dec['engineSeats'] = [x for x in order[order.index(first_vol['seat']):]]
# final pot / awards check
final_pot = sum(committed.values())
dec['finalPot'] = final_pot
if sum(rec['result']['awards']) != final_pot: problems.append(('awards', sum(rec['result']['awards']), final_pot))
for i, x in enumerate(seats):
    if rec['result']['finalStacks'][i] != stack[x] + rec['result']['awards'][i]: problems.append(('finalStack', x))
    if rec['result']['net'][i] != rec['result']['finalStacks'][i] - start[x]: problems.append(('net', x))
# hero range index
def card(c): return RANKS.index(c[0]) * 4 + SUITS.index(c[1])
def combo(a, b):
    a, b = min(a, b), max(a, b); return sum(51 - i for i in range(a)) + (b - a - 1)
hc = [card(c) for c in dec['heroCards']]
dec['heroCardNumbers'] = hc
dec['heroComboId'] = combo(*hc)
print(json.dumps({'problems': problems, 'decision': dec}, indent=1))
