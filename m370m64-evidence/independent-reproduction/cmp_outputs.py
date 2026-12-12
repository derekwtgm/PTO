import json, struct, sys
FI = sys.argv[1]; D = sys.argv[2]
bits = lambda x: struct.pack('>d', x).hex()
exp = json.load(open(FI + '/expected.json'))
node = json.load(open(D + '/node-out.json'))
ev = json.load(open(D + '/ev-out.json'))
cev = json.load(open(FI + '/expected-ev-output.json'))
item = node['hands']['items'][0]
print('node.kind/street/actor/facing/pot/price/effectiveStack/stateId/visited:', [node['node'][k] for k in ('kind','street','actor','facing','pot','price','effectiveStack','stateId','visited')])
print('node.behind/committed:', node['node']['behind'], node['node']['committed'])
print('history:', [[h['seat'], h['slot'], h['action'], h['to']] for h in node['history']])
print('actions:', [[a['slot'], a['name'], a['to']] for a in node['actions']])
print('hero item cards/row/key/blocked:', item['cards'], item.get('row'), item.get('key'), item.get('blocked'), 'reachUsesUniform', item.get('reachUsesUniform'))
fb = [bits(x) for x in item['average']]
print('freq bits mine', fb, 'equal committed', fb == exp['frequencyBits'])
print('freq', item['average'], 'sum', sum(item['average']))
print('aggregate average', node['aggregate']['average'], 'committed', [a['frequency'] for a in exp['hero']['aggregate']], node['aggregate']['average'] == [a['frequency'] for a in exp['hero']['aggregate']])
h = ev['hands'][0]; ch = cev['hands'][0]
print('ev status/method:', ev.get('status'), ev.get('method') or ev.get('execution', {}).get('method'), 'committed', cev.get('status'))
print('evBits mine', h['evBits'], 'equal committed', h['evBits'] == exp['evBits'])
print('ev', h['ev'])
for k in ('stdErr', 'fallbackShare', 'strategy', 'fromDecision', 'ci95', 'best'):
    print(k, 'equal committed:', h.get(k) == ch.get(k), h.get(k))
print('coverage influence', ev['coverage'].get('influence'), cev['coverage'].get('influence'), ev['coverage'].get('warning')[:120] if ev['coverage'].get('warning') else None)
# compare whole EV output except time-like keys
def strip(o):
    if isinstance(o, dict): return {k: strip(v) for k, v in o.items() if k not in ('elapsedMs', 'deadline', 'execution', 'ms', 'seconds', 'wallMs', 'timing', 'work')}
    if isinstance(o, list): return [strip(x) for x in o]
    return o
a, b = strip(ev), strip(cev)
print('EV output equal to committed apart from elapsedMs/deadline/execution/work keys:', a == b)
if a != b:
    for k in sorted(set(a) | set(b)):
        if a.get(k) != b.get(k): print('  differs:', k)
print('sunk', ev.get('sunk'), 'utility', ev.get('utility', {}).get('model'))
