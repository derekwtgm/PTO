#!/usr/bin/env python3
"""EightMax Test Workbench 0.37.0 Milestone 6.5: STANDALONE POSTFLOP ROOT REFERENCE (independent of the Workbench JavaScript).

Reads a recorded hand (JSON lines, format 'eightmax-workbench-recorded-hand' v1) and reconstructs the postflop study root of the
decision before action K, straight from the record (the players' antes and blinds, every action's street and 'added' chips, the
board the action saw), with this file's own reading of the design rules (design sections 3 and 7.2; mw.cpp parseRules semantics):

  live seats   dealt-in seats that did not fold before the root street, in POSTFLOP order (first seat after the button first)
  prior        chips each live seat put in on the streets before the root (blinds and bets; antes are not prior)
  behind       start stack - ante - prior
  folded       non-zero earlier wagers of seats that folded before the root; a folded wager <= every live prior is merged into
               common (exact: every live seat is eligible for it either way); a folded wager above the largest prior is refused
  common       every ante + the merged folded wagers;  pot = common + sum(prior) + sum(folded); individual antes: a live seat that
               paid less than another seat's ante is refused unsupported-ante-side-pot (the ledger layers individual antes)
  board        the first 3 / 4 / 5 board cards (card number = rank * 4 + suit, ranks 23456789TJQKA, suits cdhs)
  route        2 live seats: hu-dcfr (effective stack = the smaller 'behind'); 3..6: mw-mccfr-postflop; more: unsupported-players;
               fewer than 2: no-decision
Amounts in big blinds. Python 3 standard library only.

Usage:
  python3 tools/standalone-spec-0370m65.py RECORD.jsonl --hand H --action K [--root auto|flop|turn|river]
  python3 tools/standalone-spec-0370m65.py RECORD.jsonl --batch OUT.jsonl
      (every postflop decision point of every hand and every root street from the flop to the decision's street: one line
       {record (0-based line), hand, action, root, ok, code?, reason?, root block})
stdout: a JSON summary. Exit 0 ok, 3 not representable (code / reason in the summary), 2 usage.
"""
import argparse
import json
import sys

RANKS = '23456789TJQKA'
SUITS = 'cdhs'
STREETS = ['preflop', 'flop', 'turn', 'river']
LEN = {'preflop': 0, 'flop': 3, 'turn': 4, 'river': 5}
MAX_POSTFLOP_SEATS = 6


class Refused(Exception):
    def __init__(self, code, reason):
        Exception.__init__(self, reason)
        self.code = code
        self.reason = reason


def card_number(text):
    return RANKS.index(text[0]) * 4 + SUITS.index(text[1])


def decision_before(rec, k):
    acts = rec['actions']
    if k < len(acts):
        return acts[k]
    if k == len(acts) and rec.get('result') is None and rec.get('pendingDecision'):
        return rec['pendingDecision']
    raise Refused('invalid-decision-point', 'no decision before action %d' % k)


def root_of(rec, k, root):
    """The postflop root of the decision before action k (root: 'auto' = the decision's street)."""
    here = decision_before(rec, k)
    street = here['street']
    if root == 'auto':
        root = street
    if root not in ('flop', 'turn', 'river'):
        raise Refused('unsupported-street-root', 'the root must be a postflop street (here %s)' % root)
    if STREETS.index(root) > STREETS.index(street):
        raise Refused('unsupported-street-root', 'the root %s is after the decision street %s' % (root, street))
    bb = rec['game']['bb']
    players = [p for p in rec['players'] if p['dealtIn']]
    nseats = len(rec['players'])
    ri = STREETS.index(root)
    ante = dict((p['seat'], p.get('antePaid') or 0) for p in players)
    wager = dict((p['seat'], p.get('blindPaid') or 0) for p in players)   # chips put in before the root (blinds + bets)
    folded_at = {}
    for a in rec['actions'][:k]:
        si = STREETS.index(a['street'])
        if si < ri:
            wager[a['seat']] += a.get('added') or 0
            if a['type'] == 'fold':
                folded_at[a['seat']] = a['street']
    button = rec['button']
    order = lambda s: (s - button - 1) % nseats
    live = sorted([p['seat'] for p in players if p['seat'] not in folded_at], key=order)
    if len(live) < 2:
        raise Refused('no-decision', 'fewer than two seats reach the %s' % root)
    if len(live) > MAX_POSTFLOP_SEATS:
        raise Refused('unsupported-players', '%d live seats at the %s root (at most %d)' % (len(live), root, MAX_POSTFLOP_SEATS))
    if here['seat'] not in live:
        raise Refused('no-decision', 'the acting seat is not live at the root')
    by = dict((p['seat'], p) for p in players)
    # individual antes are side-pot layers in the Workbench ledger: every ante in common is exact only when every live seat paid the
    # largest ante (a seat all-in for less than the ante is refused); the big-blind ante is dead money
    if rec['game'].get('anteType') != 'big-blind':
        top = max([0] + list(ante.values()))
        short = [s for s in live if ante[s] < top]
        if short:
            raise Refused('unsupported-ante-side-pot', 'live seat(s) %s paid less than the %s-chip ante another seat paid' % (short, top))
    prior = [wager[s] for s in live]
    behind = [by[s]['startStack'] - ante[s] - wager[s] for s in live]
    lo, hi = min(prior), max(prior)
    common = sum(ante.values())
    folded = []
    for s in sorted(folded_at, key=order):
        w = wager[s]
        if w <= 0:
            continue
        if w <= lo:
            common += w
        elif w <= hi:
            folded.append(w)
        else:
            raise Refused('engine-rules-mismatch', 'the folded wager of seat %d (%s) is above every live prior' % (s, w))
    pot = common + sum(prior) + sum(folded)
    board = [card_number(c) for c in here['board'][:LEN[root]]]
    if len(board) != LEN[root]:
        raise Refused('invalid-decision-point', 'the decision saw %d board cards; the %s root needs %d' % (len(board), root, LEN[root]))
    out = {'rootStreet': root, 'decisionStreet': street, 'live': [{'seat': s, 'position': by[s]['position']} for s in live],
           'board': board, 'priorBB': [x / bb for x in prior], 'behindBB': [x / bb for x in behind], 'foldedBB': [x / bb for x in folded],
           'commonBB': common / bb, 'potBB': pot / bb, 'heroSeat': here['seat']}
    if len(live) == 2:
        if prior[0] != prior[1]:
            raise Refused('engine-rules-mismatch', 'the two live seats put in different amounts before the %s' % root)
        eff = min(behind)
        if eff <= 0:
            raise Refused('no-decision', 'a live seat is all-in at the start of the %s' % root)
        out.update({'route': 'hu-dcfr', 'effectiveStackBB': eff / bb, 'oop': live[0], 'ip': live[1]})
    else:
        out['route'] = 'mw-mccfr-postflop'
    return out


def read_records(path):
    out = []
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if line:
                out.append(json.loads(line))
    return out


def main(argv):
    ap = argparse.ArgumentParser(description='Postflop study root from a recorded hand (independent reference, Milestone 6.5)')
    ap.add_argument('record')
    ap.add_argument('--hand', type=int)
    ap.add_argument('--action', type=int)
    ap.add_argument('--root', default='auto')
    ap.add_argument('--batch')
    a = ap.parse_args(argv)
    try:
        records = read_records(a.record)
    except (OSError, ValueError) as e:
        print(json.dumps({'ok': False, 'code': 'usage', 'reason': 'cannot read %s: %s' % (a.record, e)}))
        return 2
    if a.batch:
        n = 0
        with open(a.batch, 'w', encoding='utf-8') as out:
            for ri, rec in enumerate(records):
                last = len(rec['actions']) + (1 if rec.get('result') is None and rec.get('pendingDecision') else 0)
                for k in range(last):
                    try:
                        street = decision_before(rec, k)['street']
                    except Refused:
                        continue
                    if street == 'preflop':
                        continue
                    for root in STREETS[1:STREETS.index(street) + 1]:
                        row = {'record': ri, 'hand': rec['hand'], 'action': k, 'root': root}
                        try:
                            row.update({'ok': True, 'value': root_of(rec, k, root)})
                        except Refused as e:
                            row.update({'ok': False, 'code': e.code, 'reason': e.reason})
                        except (KeyError, IndexError, TypeError, ValueError) as e:
                            row.update({'ok': False, 'code': 'invalid-decision-point', 'reason': 'record not readable: %r' % (e,)})
                        out.write(json.dumps(row, separators=(',', ':')) + '\n')
                        n += 1
        print(json.dumps({'ok': True, 'batch': a.batch, 'records': len(records), 'rows': n}))
        return 0
    if a.hand is None or a.action is None:
        print(json.dumps({'ok': False, 'code': 'usage', 'reason': '--hand and --action are required (or --batch)'}))
        return 2
    hits = [r for r in records if r.get('hand') == a.hand]
    if not hits:
        print(json.dumps({'ok': False, 'code': 'usage', 'reason': 'no hand %d in %s' % (a.hand, a.record)}))
        return 2
    try:
        v = root_of(hits[0], a.action, a.root)
    except Refused as e:
        print(json.dumps({'ok': False, 'code': e.code, 'reason': e.reason}))
        return 3
    print(json.dumps({'ok': True, 'value': v}))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
