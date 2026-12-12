#!/usr/bin/env python3
"""EightMax Test Workbench 0.37.0 Milestone 6.4: STANDALONE SPEC REFERENCE (independent of the Workbench JavaScript).

Reads a recorded hand (JSON lines, format 'eightmax-workbench-recorded-hand' v1) and writes the EightMax 5.35 multiway study
(mwcli spec protocol 4; cash rake / straddle: protocol 5, cash-5.20-v1) and the node request of the decision before action K.
Python 3 standard library only. Written from the engine documents (native/MW-PROTOCOL.md, native/mw_es.hpp Rules::build /
advance / nextStreet, native/mw.cpp parseRules, native/cash520.hpp) and the translation rules of the milestone design, NOT from
the JavaScript translator: the table state is taken straight from the record (players' antes / blinds, the actions' amounts and
'before' values), and the betting tree is this file's own model of the engine.

Usage:
  python3 tools/standalone-spec-0370m64.py RECORD.jsonl --hand H --action K --out-spec spec.json --out-node node.json
          [--deals N] [--seed S] [--payoff chip|icm] [--no-hero-action]
  python3 tools/standalone-spec-0370m64.py RECORD.jsonl --batch OUT.jsonl [--payoff chip|icm]
      (every decision point of every hand: one line {record (0-based line), hand, action, ok, code, reason, canonicalSha256, node, expected})
stdout: a JSON summary (ok, canonicalSha256, the mwcli commands to run). Exit 0 ok, 3 unsupported (summary has code/reason), 2 usage.

Translation rules (shared with the design, section 4): root = the first preflop action that is not a fold (or the hero's decision
if it comes first); live seats = dealt-in seats in preflop order that did not fold before the root; blind versus blind at a table of
3+ keeps the seat before the small blind as a live seat that folds; a straddle keeps every seat. Units are big blinds. Menus as the
module header of src/solver-translate-535.js documents them (preflop cap 4, opens [abs 2.2, all-in], raises [3x, all-in];
postflop cap 2, bets [33%, 66%, 100%, all-in], raises [3x, all-in]); a recorded size the tree lacks is appended to its list
(opens absolute, re-raises and postflop raises as a multiple of the price, postflop bets as a pot fraction, all-in kind 0; an
absolute size if the formula is not exact); an unused menu size within one chip of the recorded size at that node is replaced by it;
at most 5 per list (unused menu sizes dropped from the end); caps raised as needed.
"""
import argparse
import hashlib
import json
import math
import sys

RANKS = '23456789TJQKA'
SUITS = 'cdhs'
EPS = 1e-8          # mw_es.hpp
TOL = 1e-9          # amount equality with the record (big blinds)
STREET_LEN = {'preflop': 0, 'flop': 3, 'turn': 4, 'river': 5}
LEN_STREET = {0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river'}
SEED = 1899539349
POSTFLOP = {'cap': 2, 'bets': [[2, 0.33], [2, 0.66], [2, 1], [0, 0]], 'raises': [[3, 3], [0, 0]]}
MENUS = {'preflop': {'cap': 4, 'bets': [[4, 2.2], [0, 0]], 'raises': [[3, 3], [0, 0]]},
         'flop': POSTFLOP, 'turn': POSTFLOP, 'river': POSTFLOP}


class Unsupported(Exception):
    def __init__(self, code, reason):
        Exception.__init__(self, reason)
        self.code = code
        self.reason = reason


def card_number(text):
    return RANKS.index(text[0]) * 4 + SUITS.index(text[1])


def combo_number(x, y):
    lo, hi = min(x, y), max(x, y)
    return sum(51 - i for i in range(lo)) + (hi - lo - 1)


_WHOLE = None


def whole_range():
    """The full sorted range [comboId, cardA, cardB, weight 1] (range index == comboId); one shared list, never changed."""
    global _WHOLE
    if _WHOLE is None:
        _WHOLE = sorted(([combo_number(a, b), a, b, 1.0] for a in range(52) for b in range(a + 1, 52)), key=lambda r: r[0])
    return _WHOLE


# ---------------------------------------------------------------- canonical text (sorted keys, numbers to 1e-9)
def _num(x):
    k = int(math.floor(x * 1e9 + 0.5))
    if k == 0:
        return '0'
    sign = '-' if k < 0 else ''
    k = abs(k)
    whole, frac = divmod(k, 1000000000)
    out = str(whole)
    if frac:
        out += '.' + ('%09d' % frac).rstrip('0')
    return sign + out


_RANGE_CANON = None


def canonical(v):
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return _num(float(v)) if v == v and v not in (float('inf'), float('-inf')) else 'null'
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, list):
        return '[' + ','.join(canonical(x) for x in v) + ']'
    if isinstance(v, dict):
        return '{' + ','.join(json.dumps(k, ensure_ascii=False) + ':' + canonical(v[k]) for k in sorted(v)) + '}'
    raise TypeError('cannot write %r' % (v,))


def canonical_spec(spec):
    """canonical(spec), with the (always full, identical) ranges written once and reused."""
    global _RANGE_CANON
    if _RANGE_CANON is None:
        _RANGE_CANON = canonical(whole_range())
    shallow = dict(spec)
    n = len(spec['hands'])
    shallow['hands'] = '@HANDS@'
    text = canonical(shallow)
    return text.replace('"@HANDS@"', '[' + ','.join([_RANGE_CANON] * n) + ']')


# ---------------------------------------------------------------- the engine's betting model (mw_es.hpp)
class Tree(object):
    """Betting states of a protocol-4 study, generated from its rules like the engine does."""

    def __init__(self, spec):
        r = spec['rules']
        self.n = spec['n']
        self.stack = list(r['stacks'])
        self.base = r['pot0']
        self.blinds = list(r['posted'])
        self.may_open = list(r['open'])
        self.no_limp = bool(r['noLimp']) or bool(r['shove'])
        self.shove = bool(r['shove'])
        self.menu = {}
        for key, row in r['sizes'].items():
            self.menu[int(key)] = row
        self.straddled = bool(spec.get('cash', {}).get('straddle'))

    def state(self, length, before, street_put, alive, last_to, price, full, raises, after_seat):
        n = self.n
        total = [before[i] + street_put[i] for i in range(n)]
        behind = [max(0.0, self.stack[i] - total[i]) for i in range(n)]
        can_act = [alive[i] and behind[i] > EPS for i in range(n)]
        n_alive = sum(1 for x in alive if x)
        n_act = sum(1 for x in can_act if x)
        if length == 0 and n_act <= 1:
            price = min(price, max(street_put[i] for i in range(n) if alive[i]))
        pot = self.base + sum(total)
        node = {'length': length, 'before': list(before), 'put': list(street_put), 'alive': list(alive), 'last': list(last_to),
                'price': price, 'full': full, 'raises': raises, 'pot': pot, 'total': total, 'behind': behind,
                'actor': None, 'kind': 'decision', 'moves': [], 'facing': False, 'no_call': False, 'gate': None, 'used': []}
        actor = None
        if n_alive > 1:
            seat = after_seat
            for _ in range(n):
                seat = (seat + 1) % n
                if can_act[seat] and (street_put[seat] < price - EPS or (n_act > 1 and last_to[seat] < 0)):
                    actor = seat
                    break
        if actor is None:
            node['kind'] = 'chance' if (n_alive > 1 and n_act >= 2 and length < 5 and not (self.shove and length == 0)) else 'terminal'
            return node
        node['actor'] = actor
        cap_left = self.stack[actor] - before[actor]
        facing = price > street_put[actor] + EPS
        node['facing'] = facing
        node['all_in_to'] = cap_left
        moves = [street_put[actor]]
        if facing:
            moves.append(min(price, cap_left))
        others = [i for i in range(n) if alive[i] and i != actor]
        opp_all_in = any(behind[i] <= EPS and street_put[i] > EPS for i in others)
        can_answer = any(self.stack[i] - before[i] > price + EPS for i in others)
        if length == 0 and raises == 0 and facing and cap_left > price + EPS and n_act > 1 and not opp_all_in and self.no_limp:
            moves = moves[:1]
            node['no_call'] = True
        row = self.menu[length]
        which = ('raises' if raises else 'bets') if length == 0 else ('raises' if facing else 'bets')
        reopened = last_to[actor] < 0 or price - last_to[actor] >= full - EPS
        node['gate'] = {'answer': can_answer, 'cap': raises < row['cap'], 'open': facing or self.may_open[actor], 'reopened': reopened, 'list': which}
        node['first_raise'] = len(moves)
        if can_answer and raises < row['cap'] and (facing or self.may_open[actor]) and reopened:
            targets = []
            for idx, (kind, value) in enumerate(row[which]):
                if kind == 4:
                    to = value
                elif kind == 3:
                    to = value * price
                elif kind == 2:
                    to = price + value * (pot + (price - street_put[actor] if facing else 0.0))
                elif kind == 1:
                    widest = max([behind[i] if (alive[i] and i != actor) else 0.0 for i in range(n)] or [0.0])
                    eff = min(behind[actor], widest)
                    streets_left = 1 if length == 0 else 6 - length
                    to = price + ((1 + 2 * eff / pot) ** (1.0 / streets_left) - 1) / 2 * pot
                else:
                    to = cap_left
                to = min(cap_left, max(price + full, to))
                node['used'].append((idx, to))
                if to > price + EPS and all(abs(t - to) >= EPS for t in targets):
                    targets.append(to)
            moves.extend(sorted(targets))
        node['moves'] = moves
        return node

    def first(self):
        zero = [0.0] * self.n
        fresh = [-1.0] * self.n
        if self.straddled:
            return self.state(0, zero, self.blinds, [True] * self.n, fresh, 2.0, 2.0, 0, 0)
        return self.state(0, zero, self.blinds, [True] * self.n, fresh, 1.0, 1.0, 0, -1)

    def act(self, node, slot):
        seat = node['actor']
        to = node['moves'][slot]
        alive = list(node['alive'])
        put = list(node['put'])
        last = list(node['last'])
        if node['facing'] and slot == 0:
            alive[seat] = False
        put[seat] = to
        last[seat] = to
        up = to > node['price'] + EPS
        return self.state(node['length'], node['before'], put, alive, last, to if up else node['price'],
                          max(node['full'], to - node['price']) if up else node['full'], node['raises'] + (1 if up else 0), seat)

    def deal(self, node):
        lead = (1 if self.n == 2 else self.n - 2)
        nxt = 3 if node['length'] == 0 else node['length'] + 1
        return self.state(nxt, node['total'], [0.0] * self.n, node['alive'], [-1.0] * self.n, 0.0, 1.0, 0, lead - 1)


# ---------------------------------------------------------------- the record -> the table before action K
def table_before(rec, k):
    players = rec['players']
    seats = len(players)
    dealt = [p['seat'] for p in players if p['dealtIn']]
    by_seat = dict((p['seat'], p) for p in players)
    # preflop order: from the seat after the big blind round to the big blind (the straddler stays first)
    order = []
    s = rec['bbSeat']
    for _ in range(seats):
        s = (s + 1) % seats
        if s in dealt:
            order.append(s)
    if order[-1] != rec['bbSeat']:
        raise Unsupported('invalid-decision-point', 'the big blind is not last in preflop order')
    acts = rec['actions']
    if k < len(acts):
        here = acts[k]
        rec_act = here
    elif k == len(acts) and rec.get('result') is None and rec.get('pendingDecision'):
        here = rec['pendingDecision']
        rec_act = None
    else:
        raise Unsupported('invalid-decision-point', 'no decision before action %d' % k)
    hist = []
    for a in acts[:k]:
        if a['type'] == 'raise':
            to = a['to']
        elif a['type'] == 'call':
            to = a['before']['bet'] + a['added']
        else:
            to = None
        hist.append({'seat': a['seat'], 'street': a['street'], 'type': a['type'], 'to': to, 'added': a['added']})
    recorded = None
    if rec_act is not None:
        if rec_act['type'] == 'raise':
            recorded = (rec_act['type'], rec_act['to'])
        elif rec_act['type'] == 'call':
            recorded = (rec_act['type'], rec_act['before']['bet'] + rec_act['added'])
        else:
            recorded = (rec_act['type'], None)
    return {'order': order, 'p': by_seat, 'hist': hist, 'hero': here['seat'], 'street': here['street'], 'board': list(here['board']),
            'before': here['before'], 'recorded': recorded}


# ---------------------------------------------------------------- the study
def study(rec, k, payoff='chip', hero_action=True, seed=SEED, rng=1):
    g = rec['game']
    bb = float(g['bb'])
    cash = g['classification'] == 'cash'
    t = table_before(rec, k)
    order, P, hist = t['order'], t['p'], t['hist']
    notes = []
    context = rec.get('tournamentContext')
    if payoff not in ('chip', 'icm'):
        raise Unsupported('unsupported-payoff', 'payoff %s' % payoff)
    if payoff == 'icm' and (cash or not context or not isinstance(context.get('payouts'), list)):
        raise Unsupported('unsupported-payoff', 'ICM needs a tournament context with payouts')
    straddle = cash and g.get('straddle') and rec.get('straddleSeat', -1) >= 0
    rake = None
    if cash and g.get('rake') and g['rake'].get('percent', 0) > 0:
        rk = g['rake']
        if not (0 < rk['percent'] / 100.0 <= 0.25):
            raise Unsupported('unsupported-cash-feature', 'rake rate out of range')
        if rk.get('noFlopNoDrop') is False:
            raise Unsupported('unsupported-cash-feature', 'no flop no drop is off')
        rake = {'rate': rk['percent'] / 100.0}
        # the cap for the number of players dealt in (capsByPlayers, 0 = no cap) replaces the flat cap
        cap = rk.get('cap')
        caps = rk.get('capsByPlayers')
        dealt = str(sum(1 for p in rec['players'] if p.get('dealtIn')))
        if isinstance(caps, dict) and dealt in caps:
            cap = caps[dealt]
        if cap:
            rake['cap'] = cap / bb
    if straddle:
        if g['straddle']['amount'] != 2 * g['bb'] or g['sb'] * 2 != g['bb'] or order[0] != rec['straddleSeat']:
            raise Unsupported('unsupported-cash-feature', 'only a 2 bb straddle by the first seat, with a 0.5 bb small blind')
    # who is out before the root
    gone = set()
    if not straddle:
        for h in hist:
            if h['street'] != 'preflop' or h['type'] != 'fold':
                break
            gone.add(h['seat'])
    live = [s for s in order if s not in gone]
    bvb = False
    if not straddle and len(live) == 2 and len(order) > 2 and order.index(live[0]) > 0:
        back = order[order.index(live[0]) - 1]
        gone.discard(back)
        live = [s for s in order if s not in gone]
        bvb = True
    n = len(live)
    if n < 2 or n > 8:
        raise Unsupported('unsupported-players', '%d live seats' % n)
    if t['hero'] not in live:
        raise Unsupported('invalid-decision-point', 'the hero folded before the root')
    # big-blind ante: the engine counts it as the big blind's own side-pot contribution, the Workbench as dead money; they differ only
    # when a live seat can be all-in for less than the big blind plus the ante (refused, as in src/solver-translate-535.js)
    if g.get('anteType') == 'big-blind' and g.get('ante', 0) > 0 and any(P[s]['startStack'] < g['bb'] + g['ante'] for s in live):
        raise Unsupported('unsupported-ante-side-pot', 'a live stack below the big blind plus the big-blind ante')
    E = dict((s, i) for i, s in enumerate(live))
    stacks = [(P[s]['startStack'] - P[s]['antePaid']) / bb for s in live]
    antes = [P[s]['antePaid'] / bb for s in live]
    blinds = [P[s]['blindPaid'] / bb for s in live]
    dead = sum(P[s]['antePaid'] for s in order if s in gone)
    common = dead / bb
    pot0 = (dead + sum(P[s]['antePaid'] for s in live)) / bb
    if straddle:
        want = [2.0 if e == 0 else min(stacks[e], 1.0) if e == n - 1 else min(stacks[e], 0.5) if e == n - 2 else 0.0 for e in range(n)]
        if want != blinds or not stacks[0] > 2:
            raise Unsupported('unsupported-cash-feature', 'posted blinds do not follow the straddle rule')
    elif rake and n >= 3 and blinds[0] != 0:
        raise Unsupported('unsupported-cash-feature', 'posted[0] must be 0')
    icm = None
    if payoff == 'icm':
        others = [P[s]['startStack'] - P[s]['antePaid'] for s in order if s in gone]
        # a seat that folded before the root keeps what it had after its ante
        others = [x / bb for x in others] + [x / bb for x in context.get('otherStacks', [])]
        if n + len(others) > 16 or any(not x > 0 for x in others):
            raise Unsupported('unsupported-payoff', 'ICM of more than 16 players or an empty stack')
        pay = list(context['payouts'])[:n + len(others)]
        # mw.cpp: start lists every player (the study seats first, then the others), others the other players again
        icm = {'start': [P[s]['startStack'] / bb for s in live] + others, 'payouts': pay, 'others': others}
    steps = [dict(h, e=E[h['seat']]) for h in hist if h['seat'] in E]
    menus = dict((st, {'cap': MENUS[st]['cap'], 'bets': [[kv[0], kv[1], 'menu'] for kv in MENUS[st]['bets']],
                       'raises': [[kv[0], kv[1], 'menu'] for kv in MENUS[st]['raises']]}) for st in MENUS)
    no_limp = True

    def make_spec():
        sizes = {}
        for st in ('preflop', 'flop', 'turn', 'river'):
            m = menus[st]
            sizes[str(STREET_LEN[st])] = {'cap': m['cap'], 'bets': [[x[0], x[1]] for x in m['bets']], 'raises': [[x[0], x[1]] for x in m['raises']]}
        spec = {'protocol': 4, 'algorithm': 'external', 'engine': 'EightMax multiway', 'n': n, 'board': [], 'anteOf': list(antes),
                'device': 'cpu', 'gpuMiB': 512, 'hands': [whole_range() for _ in range(n)],
                'rules': {'stacks': stacks, 'prior': [0] * n, 'folded': [], 'common': common, 'pot0': pot0, 'ownAnte': list(antes),
                          'posted': blinds, 'open': [True] * n, 'pre': True, 'shove': False, 'noLimp': no_limp, 'sizes': sizes},
                'batchDeals': 1, 'weighting': 'linear', 'regretMatching': 'standard', 'actionStreams': 'shared', 'actionSeed': seed,
                'state': {'rng': rng, 'actionRng': seed, 'iterations': 0, 'trainingDeals': 0, 'stateVisits': 0},
                'abstraction': 'compact', 'groupKeys': {'abstraction': 'compact', 'small': [False] * n}}
        if icm:
            spec['icm'] = icm
        if rake or straddle:
            spec['protocol'] = 5
            spec['baseProtocol'] = 4
            spec['cash'] = {'model': 'cash-5.20-v1'}
            if rake:
                spec['cash']['rake'] = rake
            if straddle:
                spec['cash']['straddle'] = {'seat': 0, 'amount': 2}
        return spec

    hero_e = E[t['hero']]
    rec_type, rec_to = t['recorded'] if (t['recorded'] and hero_action) else (None, None)

    def play(spec):
        """Follow the line. Returns ('ok', node, slots, used) or ('need', what, step_index, used)."""
        tree = Tree(spec)
        node = tree.first()
        slots = []
        used = set()
        line = steps + [None]
        for i, st in enumerate(line):
            while node['kind'] == 'chance':
                node = tree.deal(node)
            street = t['street'] if st is None else st['street']
            seat = hero_e if st is None else st['e']
            if node['kind'] != 'decision' or LEN_STREET[node['length']] != street or node['actor'] != seat:
                raise Unsupported('engine-rules-mismatch', 'the engine does not reach the recorded actor at step %d' % i)
            kind = rec_type if st is None else st['type']
            amount = rec_to if st is None else st['to']
            target = None if amount is None else amount / bb
            slot = None
            if kind == 'fold':
                if not node['facing']:
                    raise Unsupported('engine-rules-mismatch', 'fold without a bet')
                slot = 0
            elif kind == 'check':
                if node['facing']:
                    raise Unsupported('engine-rules-mismatch', 'check facing a bet')
                slot = 0
            elif kind == 'call':
                if not node['facing']:
                    raise Unsupported('engine-rules-mismatch', 'call without a bet')
                if node['no_call']:
                    return ('need', ('limp',), i, used)
                if abs(node['moves'][1] - target) > TOL:
                    raise Unsupported('engine-rules-mismatch', 'call amount differs')
                slot = 1
            elif kind == 'raise':
                for j in range(node['first_raise'], len(node['moves'])):
                    if abs(node['moves'][j] - target) <= TOL:
                        slot = j
                        break
                if slot is None:
                    gate = node['gate']
                    if not (gate['answer'] and gate['open'] and gate['reopened']) or (not gate['cap'] and node['raises'] + 1 > 8):
                        if st is not None:
                            raise Unsupported('unsupported-size', 'the engine has no raise at step %d' % i)
                        slot = -1
                    elif not gate['cap']:
                        return ('need', ('cap', street, node['raises'] + 1), i, used)
                    else:
                        close = [idx for idx, to in node['used'] if abs(to - target) * bb < 1]   # menu sizes within one chip
                        return ('need', ('size', street, gate['list'], fitting_size(node, target, street), target, close), i, used)
                if slot is not None and slot >= 0:
                    for idx, to in node['used']:
                        if abs(to - target) < EPS:
                            used.add((street, node['gate']['list'], idx))
            if st is None:
                g2 = node['gate']
                if t['before']['canRaise'] and g2 and g2['answer'] and g2['open'] and g2['reopened'] and not g2['cap'] and node['raises'] + 1 <= 8:
                    return ('need', ('cap', street, node['raises'] + 1), i, used)
                return ('ok', node, slots, used)
            slots.append(slot)
            node = tree.act(node, slot)
        raise Unsupported('engine-rules-mismatch', 'the line does not reach the hero')

    for _ in range(64):
        spec = make_spec()
        res = play(spec)
        if res[0] == 'ok':
            break
        what = res[1]
        if what[0] == 'limp':
            no_limp = False
            continue
        if what[0] == 'cap':
            menus[what[1]]['cap'] = what[2]
            continue
        street, which, size, target = what[1], what[2], what[3], what[4]
        lst = menus[street][which]
        for j in sorted(what[5], reverse=True):
            if j < len(lst) and lst[j][2] == 'menu' and lst[j][0] != 0 and (street, which, j) not in res[3]:
                del lst[j]
        if len(lst) >= 5:
            drop = None
            for j in range(len(lst) - 1, -1, -1):
                if lst[j][2] == 'menu' and lst[j][0] != 0 and (street, which, j) not in res[3]:
                    drop = j
                    break
            if drop is None:
                raise Unsupported('unsupported-size', 'the %s %s list is full' % (street, which))
            del lst[drop]
        entry = [size[0], size[1], 'recorded']
        lst.append(entry)
        again = play(make_spec())
        if again[0] == 'need' and again[1][0] == 'size' and again[2] == res[2]:
            if entry[0] != 4:
                entry[0], entry[1] = 4, target
            else:
                raise Unsupported('unsupported-size', 'size %r cannot be put exactly into the tree' % target)
    else:
        raise Unsupported('unsupported-size', 'the size search did not settle')
    node, slots = res[1], res[2]
    # the node against the record's own 'before' values
    b = t['before']
    if abs(node['pot'] - b['pot'] / bb) > TOL or abs(node['price'] - b['currentBet'] / bb) > TOL or abs(node['behind'][hero_e] - b['stack'] / bb) > TOL \
            or abs(node['put'][hero_e] - b['bet'] / bb) > TOL:
        raise Unsupported('engine-rules-mismatch', 'the engine node differs from the record (pot %r/%r price %r/%r)' % (node['pot'], b['pot'] / bb, node['price'], b['currentBet'] / bb))
    hero = P[t['hero']]
    cid = combo_number(card_number(hero['holeCards'][0]), card_number(hero['holeCards'][1]))
    request = {'path': slots, 'board': [card_number(c) for c in t['board']], 'rangeSeat': hero_e, 'offset': cid, 'limit': 1}
    expected = {'actor': hero_e, 'street': t['street'], 'pot': node['pot'], 'price': node['price'], 'behind': node['behind'],
                'committed': node['total'], 'actions': node['moves']}
    return spec, request, expected, {'liveSeats': live, 'blindVersusBlind': bvb, 'heroComboId': cid}


def read_records(path):
    out = []
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if line:
                out.append(json.loads(line))
    return out


def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def main(argv):
    ap = argparse.ArgumentParser(description='EightMax 5.35 spec + node request from a recorded hand (independent reference)')
    ap.add_argument('record')
    ap.add_argument('--hand', type=int)
    ap.add_argument('--action', type=int)
    ap.add_argument('--out-spec')
    ap.add_argument('--out-node')
    ap.add_argument('--deals', type=int, default=20000)
    ap.add_argument('--seed', type=int, default=SEED)
    ap.add_argument('--payoff', default='chip')
    ap.add_argument('--no-hero-action', action='store_true')
    ap.add_argument('--batch')
    a = ap.parse_args(argv)
    try:
        records = read_records(a.record)
    except (OSError, ValueError) as e:
        print(json.dumps({'ok': False, 'code': 'usage', 'reason': 'cannot read %s: %s' % (a.record, e)}))
        return 2
    if a.batch:
        with open(a.batch, 'w', encoding='utf-8') as out:
            for ri, rec in enumerate(records):
                last = len(rec['actions']) + (1 if rec.get('result') is None and rec.get('pendingDecision') else 0)
                for k in range(last):
                    row = {'record': ri, 'hand': rec['hand'], 'action': k}
                    try:
                        spec, req, exp, info = study(rec, k, a.payoff, not a.no_hero_action, a.seed)
                        row.update({'ok': True, 'canonicalSha256': sha(canonical_spec(spec)), 'node': req, 'nodeCanonical': canonical(req),
                                    'expected': exp, 'protocol': spec['protocol'], 'n': spec['n']})
                    except Unsupported as e:
                        row.update({'ok': False, 'code': e.code, 'reason': e.reason})
                    except (KeyError, IndexError, TypeError, ValueError) as e:
                        row.update({'ok': False, 'code': 'invalid-decision-point', 'reason': 'record not readable: %r' % (e,)})
                    out.write(json.dumps(row, separators=(',', ':')) + '\n')
        print(json.dumps({'ok': True, 'batch': a.batch, 'records': len(records)}))
        return 0
    if a.hand is None or a.action is None or not a.out_spec or not a.out_node:
        print(json.dumps({'ok': False, 'code': 'usage', 'reason': '--hand, --action, --out-spec and --out-node are required'}))
        return 2
    hits = [r for r in records if r.get('hand') == a.hand]
    if not hits:
        print(json.dumps({'ok': False, 'code': 'usage', 'reason': 'no hand %d in %s' % (a.hand, a.record)}))
        return 2
    try:
        spec, req, exp, info = study(hits[0], a.action, a.payoff, not a.no_hero_action, a.seed)
    except Unsupported as e:
        print(json.dumps({'ok': False, 'code': e.code, 'reason': e.reason}))
        return 3
    with open(a.out_spec, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(spec, separators=(',', ':')))
    with open(a.out_node, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(req, separators=(',', ':')))
    print(json.dumps({'ok': True, 'hand': a.hand, 'action': a.action, 'canonicalSha256': sha(canonical_spec(spec)), 'node': req,
                      'expected': exp, 'liveSeats': info['liveSeats'], 'blindVersusBlind': info['blindVersusBlind'],
                      'run': ['mwcli %s %d 1 study.state 2048' % (a.out_spec, a.deals), 'mwcli --node %s study.state %s 2048' % (a.out_spec, a.out_node)]}))
    return 0


def fitting_size(node, target, street):
    """[kind, value] that gives the target at this node (the documented choice of kinds)."""
    if abs(target - node['all_in_to']) <= TOL:
        return (0, 0)
    if street == 'preflop':
        return (4, target) if node['raises'] == 0 else (3, target / node['price'])
    if not node['facing']:
        return (2, (target - node['price']) / node['pot'])
    return (3, target / node['price'])


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
