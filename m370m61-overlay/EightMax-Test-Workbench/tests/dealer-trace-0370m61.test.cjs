'use strict';
// 0.37.0 Milestone 6.1: the simulator window's trace events (activation, mouse activation, capture lost, the button's own press and
// release, non-client presses, a stalled window thread) are recorded in the oracle with the window's QPC microseconds and are never a
// press, a release or an action: a trace event between a release and its action does not turn the click into a lost click, and the lost-
// click count still sees a release whose next press/action message is not its action.
const test = require('node:test'), assert = require('node:assert/strict'), FD = require('../src/fixture-dealer.js');

test('M6.1 dealer: trace events are recorded and do not change the lost-click count', () => {
  const events = [], d = new FD.TableDealer({ table: 2, handGapMs: 0, send: () => {}, record: (e) => events.push(e) });
  try {
    d.onWindow({ type: 'ready', client: { x: 0, y: 0, w: 800, h: 500 } });
    const ev = (type, control) => d.onWindow({ type, x: 600, y: 470, control, enabled: true, rev: d.rev, t: 1000, us: 5000 });
    const tr = (what, control) => d.onWindow({ type: 'trace', what, control, info: 'x', fg: true, us: 5001, t: 1000 });
    const ctl = d.legal().call ? 'call' : 'check';
    tr('mouse-activate', ctl); ev('mouse-down', ctl); tr('btn-down', ctl); ev('mouse-up', ctl); tr('btn-up', ctl); tr('capture-lost', ctl);
    d.onWindow({ type: 'action', control: ctl, wager: '', rev: d.rev, us: 5002 });
    assert.equal(d.counts.releasesWithoutAction, 0, 'trace events between the release and the action are not a lost click');
    assert.equal(d.counts.accepted, 1); assert.equal(d.counts.traces, 4);
    const kinds = events.map((e) => e.kind); assert.ok(kinds.includes('trace'));
    assert.equal(events.find((e) => e.kind === 'mouse-down').us, 5000, 'the press keeps the window clock'); assert.equal(events.find((e) => e.kind === 'action').us, 5002);
    // a real lost click is still counted when trace events come in between
    ev('mouse-down', 'fold'); ev('mouse-up', 'fold'); tr('capture-lost', 'fold'); d.onWindow({ type: 'shown', rev: d.rev, t: 1001 });
    assert.equal(d.counts.releasesWithoutAction, 1);
  } finally { d.dispose(); }
});
