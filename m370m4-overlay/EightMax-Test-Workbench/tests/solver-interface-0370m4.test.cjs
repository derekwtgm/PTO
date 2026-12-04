'use strict';
// EightMax Test Workbench 0.37.0 Milestone 4: the standardised solver interface 1.0 (src/solver-interface.js), validated with SYNTHETIC
// requests (examples/solver-interface, including future interface versions) and with OFFLINE fixtures (real 5.25 study results expressed
// as interface requests and answered by the offline responder). No engine is started; nothing reaches gameplay, capture or input.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), SYN = path.join(ROOT, 'examples', 'solver-interface'), FX = path.join(ROOT, 'examples', 'engine-fixtures', 'strategies');
const SIF = require('../src/solver-interface.js'), SI = require('../src/strategy-import.js'), EC = require('../src/engine-compat.js');
const PROFILES = fs.readdirSync(path.join(ROOT, 'engine-profiles')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'engine-profiles', f), 'utf8')));
const CAT = EC.catalogFrom(PROFILES), sha256 = async (b) => crypto.createHash('sha256').update(b).digest('hex');
const fixtures = {}; for (const d of fs.readdirSync(SYN)) for (const f of fs.readdirSync(path.join(SYN, d))) fixtures[f.replace(/\.json$/, '')] = { dir: d, ...JSON.parse(fs.readFileSync(path.join(SYN, d, f), 'utf8')) };
async function studyResults() { const out = []; for (const f of fs.readdirSync(path.join(FX, '5.25')).filter((f) => f.endsWith('.result.json')).sort()) out.push(await SI.inspect({ name: f, bytes: fs.readFileSync(path.join(FX, '5.25', f)) }, { sha256 })); return out; }

test('the synthetic fixtures are exactly what the generator writes', () => {
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'make-solver-interface-fixtures-0370m4.cjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.ok(Object.keys(fixtures).length >= 30); assert.ok(Object.values(fixtures).every((x) => x.synthetic === true));
});

test('every synthetic request, capabilities and response fixture meets its expectation (valid, invalid with the expected code, future versions)', () => {
  for (const [name, fx] of Object.entries(fixtures)) {
    const m = fx.message; let r;
    if (m.type === 'strategy-request') r = SIF.validateRequest(m);
    else if (m.type === 'capabilities') { r = SIF.negotiate({ interfaceVersions: ['1.0'], capabilities: ['format.tournament-8max'] }, m); r.warnings = SIF.validateCapabilities(m).warnings; }
    else r = SIF.validateResponse(m, fixtures[fx.expect.forRequest].message);
    assert.equal(r.ok, fx.expect.ok, name + ': ' + JSON.stringify(r.errors));
    if (fx.expect.errorCode) assert.equal(r.errors[0].code, fx.expect.errorCode, name);
    if (fx.expect.warningCode) assert.ok((r.warnings || []).some((w) => w.code === fx.expect.warningCode), name + ' warning ' + fx.expect.warningCode);
    if (fx.expect.negotiatedVersion) assert.equal(r.interfaceVersion, fx.expect.negotiatedVersion, name);
  }
  const counts = { future: 0, requests: 0, responses: 0 }; for (const fx of Object.values(fixtures)) counts[fx.dir]++;
  assert.ok(counts.future >= 5 && counts.requests >= 15 && counts.responses >= 7, JSON.stringify(counts));
});

test('the interface specifies every required element and its error vocabulary', () => {
  const req = fixtures['valid-cash-6max-straddle-rake-flop'].message;
  for (const k of ['game', 'seats', 'pot', 'hand', 'history', 'legalActions', 'betSizing', 'want']) assert.ok(k in req, k);
  for (const k of ['formatId', 'players', 'blinds', 'ante', 'payoff', 'rake', 'straddle']) assert.ok(k in req.game, 'game.' + k);
  assert.ok(Array.isArray(req.hand.holeCards) && Array.isArray(req.hand.board));
  for (const c of ['invalid-request', 'unsupported-interface-version', 'unsupported-capability', 'unsupported-game-format', 'illegal-action-set', 'no-strategy-available', 'engine-unavailable', 'native-decision-execution-disabled', 'timeout', 'internal-error']) assert.ok(SIF.ERROR_CODES[c], c);
  assert.deepEqual(SIF.MESSAGE_TYPES, ['capabilities', 'negotiation', 'strategy-request', 'strategy-response', 'error']);
  const need = SIF.requiredCapabilities(req); for (const c of ['format.cash-6max', 'strategy.cash', 'rake.percent', 'rake.cap', 'rake.no-flop-no-drop', 'straddle.utg-live-2bb', 'strategy.postflop', 'stacks.unequal']) assert.ok(need.includes(c), c);
});

test('capability negotiation against the shipped engine profiles: agreed, refused and out-of-scope capabilities', () => {
  const caps525 = SIF.capabilitiesMessage(CAT.get('eightmax-5.25')), caps51 = SIF.capabilitiesMessage(CAT.get('eightmax-5.1-embedded'));
  assert.equal(SIF.validateCapabilities(caps525).ok, true); assert.equal(caps525.decisionExecution, false);
  const t6 = SIF.requiredCapabilities(fixtures['valid-tournament-6max-icm-bb-call'].message), cash = SIF.requiredCapabilities(fixtures['valid-cash-6max-straddle-rake-flop'].message);
  let n = SIF.negotiate({ interfaceVersions: ['1.0'], capabilities: t6 }, caps525); assert.equal(n.ok, true); assert.equal(n.interfaceVersion, '1.0'); assert.deepEqual(n.outOfScope, []);
  n = SIF.negotiate({ interfaceVersions: ['1.0'], capabilities: cash }, caps525); assert.equal(n.ok, true); assert.ok(n.outOfScope.includes('strategy.cash'), 'cash is agreed but flagged out of scope');
  n = SIF.negotiate({ interfaceVersions: ['1.0'], capabilities: t6 }, caps51); assert.equal(n.ok, false); assert.equal(n.errors[0].code, 'unsupported-capability'); assert.ok(n.refused.some((r) => r.id === 'format.tournament-6max'));
  const v1 = SIF.capabilitiesMessage(CAT.get('eightmax-5.25'), ['1.0', '1.4']); n = SIF.negotiate({ interfaceVersions: ['1.0'], capabilities: [] }, v1); assert.equal(n.interfaceVersion, '1.0', 'the highest common minor');
  const tamper = { ...caps525, decisionExecution: true }; assert.equal(SIF.validateCapabilities(tamper).ok, false);
});

test('offline fixtures: real 5.25 study decisions expressed as interface requests validate, and the offline responder answers them exactly', async () => {
  const ins = await studyResults(), R = new SIF.OfflineStudyResponder(ins); let answered = 0, notExpressible = [];
  for (const x of ins) for (const v of x.content.variants) {
    let req; try { req = SIF.requestFromStudyResult(x, v.name); } catch (e) { assert.equal(e.code, 'not-expressible'); notExpressible.push(x.content.fixtureId + '/' + v.name); continue; }
    const vr = SIF.validateRequest(req); assert.ok(vr.ok, req.requestId + ': ' + JSON.stringify(vr.errors));
    const resp = R.respond(req), rr = SIF.validateResponse(resp, req); assert.ok(rr.ok, req.requestId + ': ' + JSON.stringify(rr.errors)); assert.equal(resp.type, 'strategy-response', req.requestId + ': ' + resp.message);
    const last = v.budgets.filter((b) => b.complete).slice(-1)[0], total = last.actions.reduce((a, m) => a + m.frequency.mean, 0);
    resp.actions.forEach((a, i) => assert.ok(Math.abs(a.frequency - last.actions[i].frequency.mean / total) < 1e-12, req.requestId + ' ' + a.id));
    assert.equal(resp.source.approximated, false); assert.equal(resp.source.sha256, x.original.sha256); answered++;
  }
  assert.ok(answered >= 19, answered + ' answered'); assert.deepEqual(notExpressible, ['known-sat-akq-river/baseline'], 'the one decision whose seats the study does not name is reported, not guessed');
});

test('the responder never approximates: changed hands, sizes or stacks get no-strategy-available; ambiguous matches are refused unless pinned', async () => {
  const ins = await studyResults(), R = new SIF.OfflineStudyResponder(ins), x = ins.find((i) => i.content.fixtureId === 'flop3-queens-6max-small');
  const base = SIF.requestFromStudyResult(x, 'baseline');
  const variant = (mut) => { const r = JSON.parse(JSON.stringify(base)); mut(r); return R.respond(r); };
  assert.equal(variant(() => {}).type, 'strategy-response');
  assert.equal(variant((r) => { r.hand.holeCards = ['2h', '4h']; }).code, 'no-strategy-available', 'another hand');
  assert.equal(variant((r) => { r.hand.holeCards = ['2h', '3h']; }).code, 'invalid-request', 'a card shared with the board is rejected, not looked up');
  assert.equal(variant((r) => { r.legalActions[1].toBB += 0.1; }).code, 'no-strategy-available', 'another bet size');
  assert.equal(variant((r) => { r.seats.find((s) => s.status === 'active').stackBB += 1; }).code, 'no-strategy-available', 'another stack');
  const { context, ...unpinned } = base; const amb = R.respond(unpinned); assert.equal(amb.code, 'no-strategy-available'); assert.match(amb.message, /none is picked silently/); void context;
  const bad = JSON.parse(JSON.stringify(base)); bad.interfaceVersion = '2.0'; assert.equal(R.respond(bad).code, 'unsupported-interface-version');
  const broken = JSON.parse(JSON.stringify(base)); broken.legalActions = []; assert.equal(R.respond(broken).code, 'illegal-action-set');
});

test('the interface module is independent of capture, recognition and input, and starts nothing', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'solver-interface.js'), 'utf8');
  const req = [...src.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]).sort(); assert.deepEqual(req, ['./engine-compat.js', './position-map.js']);
  for (const w of ['screen-capture', 'vision', 'capture-manager', 'input-', 'windows-input-driver', 'execution-adapters', 'simulator-controls', 'child_process', 'XMLHttpRequest', 'fetch(', 'WebSocket']) assert.ok(!src.includes(w), 'solver-interface.js must not reference ' + w);
});
