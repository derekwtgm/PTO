#!/usr/bin/env python3
# Compare my independently derived facts (derive-2.5.json) with comparison.json facts and the result decision point.
import json, sys
mine = json.load(open(sys.argv[1]))['decision']
fi = sys.argv[2]
cmp_ = json.load(open(fi + '/comparison.json'))
res = json.load(open(fi + '/workbench-result.json'))
B = 100.0
mymap = {
    'hero seat and position': [mine['heroSeat'], mine['heroPos']],
    'hero hole cards': mine['heroCards'],
    'button, small blind, big blind seats': [mine['button'], mine['sbSeat'], mine['bbSeat']],
    'positions by seat': mine['positions'],
    'starting stacks (seats 0..7)': mine['startStacks'],
    'blinds and antes': mine['blinds'],
    'opening pot (antes + blinds)': mine['openingPot'],
    'betting history before the decision': mine['history'],
    'pot / current bet / to call': [mine['pot'], mine['currentBet'], mine['toCall']],
    'hero stack and street bet': [mine['heroStack'], mine['heroStreetBet']],
    'effective stack (chips, street bets included)': mine['effectiveStack'],
    'legal action kinds': mine['legalKinds'],
    'raise range (to)': mine['raiseRange'],
    'recorded hero action': mine['recorded'],
}
out = []
for f in cmp_['facts']:
    if f['name'] in mymap:
        m = mymap[f['name']]
        out.append((f['name'], m == f['expected'], m == f['workbench'], m))
    else:
        out.append((f['name'], None, None, 'not a table fact (engine fact, checked separately)'))
for o in out: print(json.dumps(o))
dp = res['input']['decisionPoint']
r = lambda x: round(x / B, 6)
checks = {
    'potBB': (dp['potBB'], r(mine['pot'])), 'currentBetBB': (dp['currentBetBB'], r(mine['currentBet'])),
    'toCallBB': (dp['legal']['toCallBB'], r(mine['toCall'])), 'callAmountBB': (dp['legal']['callAmountBB'], r(mine['callAmount'])),
    'minRaiseToBB': (dp['legal']['minRaiseToBB'], r(mine['raiseRange'][0])), 'maxRaiseToBB': (dp['legal']['maxRaiseToBB'], r(mine['raiseRange'][1])),
    'hero.stackBB': (dp['hero']['stackBB'], r(mine['heroStack'])), 'hero.streetBetBB': (dp['hero']['streetBetBB'], r(mine['heroStreetBet'])),
    'hero.committedBB': (dp['hero']['committedBB'], r(mine['heroCommitted'])), 'effectiveStackBB': (dp['effectiveStackBB'], r(mine['effectiveStack'])),
    'seats stack/bet/committed': ([[s['seat'], s['stackBB'], s['streetBetBB'], s['committedBB']] for s in dp['seats']],
                                  [[int(k), r(mine['stacksBySeat'][str(k)]), r(mine['betsBySeat'][str(k)]), r(mine['committedBySeat'][str(k)])] for k in [s['seat'] for s in dp['seats']]]),
    'seat order (preflop)': ([s['seat'] for s in dp['seats']], [3, 4, 5, 6, 7, 0, 1, 2]),
    'statuses': ([s['status'] for s in dp['seats']], ['folded'] * 4 + ['active', 'folded', 'folded', 'active']),
    'hero rangeIndex': (res['hero']['rangeIndex'], mine['heroComboId']),
    'liveSeats engine->table': ([x['tableSeat'] for x in res['source']['detail']['liveSeats']], mine['engineSeats']),
    'dead money chips': (res['source']['detail']['model']['deadMoney']['chips'], mine['deadAntes']),
    'rootAt': ([res['source']['detail']['model']['rootAt'][k] for k in ('historyIndex', 'seat', 'position')], [mine['root']['i'], mine['root']['seat'], mine['root']['pos']]),
    'action toChips': ([a['toChips'] for a in res['actions']], [mine['heroStreetBet'], mine['currentBet'], 750, mine['raiseRange'][1]]),
}
for k, (a, b) in checks.items(): print(json.dumps([k, a == b, a, b]))
