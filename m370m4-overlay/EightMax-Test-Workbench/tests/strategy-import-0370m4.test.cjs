'use strict';
// EightMax Test Workbench 0.37.0 Milestone 4: offline strategy import, inspection and STRUCTURAL validation.
// The fixtures in examples/engine-fixtures/strategies are real files written by EightMax 5.25 (and 5.24) - see that folder's README; the
// corrupted, incompatible and duplicate cases below are made from them in memory. The native-state reader is checked against the engine's
// own node query (the *.node-oracle.json files, written by mwcli --node of 5.25) for every decision state and every hand.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), FX = path.join(ROOT, 'examples', 'engine-fixtures', 'strategies');
const SI = require('../src/strategy-import.js'), SV = require('../src/strategy-validate.js'), EC = require('../src/engine-compat.js');
const PROFILES = fs.readdirSync(path.join(ROOT, 'engine-profiles')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'engine-profiles', f), 'utf8')));
const CAT = EC.catalogFrom(PROFILES);
const sha256 = async (b) => crypto.createHash('sha256').update(b).digest('hex');
const read = (rel) => new Uint8Array(fs.readFileSync(path.join(FX, rel)));
const inspect = (rel, spec, bytes) => SI.inspect({ name: path.basename(rel), bytes: bytes || read(rel) }, { sha256, spec });
const specOf = (n) => JSON.parse(fs.readFileSync(path.join(FX, '5.25', 'states', n + '.spec.json'), 'utf8'));
const STATES = ['known-akq-river', 'btn25-open-6max-small', 'flop3-queens-6max-small', 'icm6-bb-call-small', 'cash-btn25-rake', 'cash-btn25-straddle', 'cash-flop3-queens-rake'];
function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p, out) : out.push(p); } return out; }
const status = (rep, id) => (rep.checks.find((c) => c.id === id) || {}).status;

test('every shipped strategy fixture is recognised and decoded (or explicitly reported as recognised-not-decoded)', async () => {
  const files = walk(FX).filter((f) => !/node-oracle/.test(f));
  assert.ok(files.length >= 35);
  const ins = await SI.inspectBatch(files.map((f) => ({ name: path.basename(f), bytes: new Uint8Array(fs.readFileSync(f)) })), { sha256 });
  const kinds = new Set(ins.map((x) => x.formatId));
  for (const k of ['eightmax-study-result-v1', 'eightmax-native-state-emmw4', 'eightmax-native-state-emmc4', 'eightmax-study-fixture-v1', 'eightmax-study-checkpoint-v1', 'eightmax-analytics-1', 'eightmax-training-v1', 'eightmax-compressed-state-emz1', 'eightmax-native-spec']) assert.ok(kinds.has(k), k);
  for (const x of ins) {
    assert.ok(x.recognised, x.original.name);
    if (x.formatId === 'eightmax-compressed-state-emz1') { assert.equal(x.decoded, false); assert.ok(Object.values(x.availability).every((a) => a.status === 'not-decoded')); assert.deepEqual(x.records, [], 'nothing is shown in place of an undecoded file'); }
    else assert.ok(x.decoded, x.original.name + ': ' + JSON.stringify(x.parseIssues));
    for (const k of SI.AVAILABILITY_ITEMS) assert.ok(x.availability[k] && x.availability[k].status, x.original.name + ' ' + k);
    const r = SV.validate(x, { catalog: CAT });
    assert.notEqual(r.verdict, 'structurally-invalid', x.original.name + ': ' + JSON.stringify(r.checks.filter((c) => c.status === 'fail')));
    assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false); assert.match(r.disclaimer, /does not make a strategy game-theory optimal/);
  }
});

test('the EMMW4 / EMMC4 reader agrees exactly with the engine\'s own node query for every decision state and every hand', async () => {
  let compared = 0;
  for (const n of STATES) {
    const oracle = JSON.parse(fs.readFileSync(path.join(FX, '5.25', 'states', n + '.node-oracle.json'), 'utf8'));
    const ins = await inspect('5.25/states/' + n + '.state', specOf(n));
    assert.equal(ins.original.sha256, oracle.stateSha256, n + ': the oracle belongs to this state file');
    assert.ok(ins.content.crc.ok, n + ' CRC');
    const ids = new Set(ins.records.map((r) => r.node.stateId)); assert.equal(oracle.nodes.length, ids.size, n + ': every decision state with rows is in the oracle');
    for (const node of oracle.nodes) {
      const st = ins.content.states[node.stateId];
      assert.equal(st.actor, node.actor); assert.equal(SI.STREET_BY_LEN[st.streetLen], node.street); assert.equal(st.actions, node.actions.length);
      const recs = ins.records.filter((r) => r.node.stateId === node.stateId);
      assert.deepEqual(recs[0].node.path, node.path, n + ' path of state ' + node.stateId);
      assert.equal(recs.length, node.hands.length, n + ' state ' + node.stateId + ': rows');
      for (const h of node.hands) {
        const r = recs.find((x) => x.hand.index === h.i); assert.ok(r, n + ' state ' + node.stateId + ' hand ' + h.i);
        assert.deepEqual(r.hand.cards, h.cards);
        if (r.frequencies === null || h.average === null) { assert.equal(r.frequencies, null); assert.equal(h.average, null, 'a zero-weight row: the engine gives no average strategy either; both show it as missing'); continue; }
        r.frequencies.forEach((f, a) => assert.ok(Math.abs(f - h.average[a]) <= 1e-12, n + ' state ' + node.stateId + ' hand ' + h.i + ' action ' + a + ': ' + f + ' vs ' + h.average[a]));
        compared++;
      }
    }
  }
  assert.ok(compared > 300, compared + ' strategy rows compared');
});

test('5.24 and 5.25 write byte-identical native states for the same study (verified backward compatibility), and their study results name their engines', async () => {
  const a = read('5.24/known-akq-river.state'), b = read('5.25/states/known-akq-river.state');
  assert.equal(Buffer.compare(Buffer.from(a), Buffer.from(b)), 0);
  const r24 = await inspect('5.24/known-akq-river.result.json'), r25 = await inspect('5.25/known-akq-river.result.json');
  assert.equal(r24.engine.version, '5.24'); assert.equal(r24.engine.build, '78d3759b04b55a3b'); assert.equal(r25.engine.version, '5.25'); assert.equal(r25.engine.build, '4479fa8a974291e7');
  const v24 = SV.validate(r24, { catalog: CAT, profile: CAT.get('eightmax-5.25') });
  assert.equal(status(v24, 'engine-identified'), 'pass'); assert.equal(status(v24, 'matches-selected-engine'), 'warn', 'a 5.24 file inspected for 5.25 is flagged, with the recorded basis');
  assert.match(v24.checks.find((c) => c.id === 'matches-selected-engine').detail, /verified-by-workbench/);
  const st = await inspect('5.25/states/known-akq-river.state', specOf('known-akq-river'));
  assert.equal(st.engine.source, 'not-recorded'); assert.equal(status(SV.validate(st, { catalog: CAT }), 'engine-identified'), 'not-checkable');
});

test('originals are preserved: inspection never changes the bytes, and the import tool copies them byte for byte', async () => {
  const rel = '5.25/states/cash-btn25-straddle.state', before = Buffer.from(read(rel)), bytes = read(rel);
  const ins = await inspect(rel, specOf('cash-btn25-straddle'), bytes);
  assert.equal(Buffer.compare(Buffer.from(bytes), before), 0); assert.equal(ins.original.sha256, crypto.createHash('sha256').update(before).digest('hex')); assert.equal(ins.original.preserved, true);
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'em-lib-'));
  try {
    const given = fs.readdirSync(path.join(FX, '5.25', 'states')).filter((f) => !/node-oracle/.test(f)).map((f) => path.join(FX, '5.25', 'states', f)).concat([path.join(FX, '5.25', 'known-akq-river.result.json')]);
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'engine-tools-0370m4.cjs'), 'import-strategies', ...given, '--library', lib], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const idx = JSON.parse(fs.readFileSync(path.join(lib, 'index.json'), 'utf8'));
    assert.equal(idx.entries.length, given.length);
    for (const e of idx.entries) { const copy = fs.readFileSync(path.join(lib, e.original)); assert.equal(crypto.createHash('sha256').update(copy).digest('hex'), e.sha256); assert.ok(fs.existsSync(path.join(lib, 'reports', e.sha256 + '.validation.txt'))); }
    assert.match(r.stdout, /not a claim that any strategy is GTO/);
    // the source folder is unchanged
    assert.equal(Buffer.compare(fs.readFileSync(path.join(FX, rel)), before), 0);
  } finally { fs.rmSync(lib, { recursive: true, force: true }); }
});

test('corrupted native states: a flipped byte, truncation, trailing bytes, a damaged magic and a broken header are all detected', async () => {
  const n = 'flop3-queens-6max-small', good = read('5.25/states/' + n + '.state'), spec = specOf(n);
  const flip = good.slice(); flip[flip.length - 9] ^= 0x40;
  let ins = await inspect(n + '.state', spec, flip), r = SV.validate(ins, { catalog: CAT });
  assert.equal(r.verdict, 'structurally-invalid'); assert.equal(status(r, 'checksum'), 'fail'); assert.equal(status(r, 'not-corrupted'), 'fail');
  ins = await inspect(n + '.state', spec, good.slice(0, good.length - 100)); r = SV.validate(ins, { catalog: CAT });
  assert.equal(status(r, 'not-truncated'), 'fail'); assert.ok(ins.parseIssues.some((p) => p.code === 'truncated-state'));
  const extra = new Uint8Array(good.length + 3); extra.set(good); ins = await inspect(n + '.state', spec, extra); r = SV.validate(ins, { catalog: CAT });
  assert.equal(status(r, 'no-trailing-bytes'), 'fail');
  const mag = good.slice(); mag[5] = 0x41; ins = await inspect(n + '.state', spec, mag); assert.equal(SV.validate(ins, { catalog: CAT }).verdict, 'structurally-invalid');
  const hdr = good.slice(); hdr[12] = 0x5b; // '{' -> '[': the header no longer parses
  ins = await inspect(n + '.state', spec, hdr); assert.ok(ins.parseIssues.some((p) => p.code === 'corrupted-state'));
  const bad = new Uint8Array([0x45, 0x4d, 0x4d, 0x57, 0x34]); ins = await inspect('tiny.state', null, bad); assert.equal(SV.validate(ins, { catalog: CAT }).verdict, 'structurally-invalid');
});

/** Rewrite a state: apply fn to its parsed rows, re-serialise and fix the CRC (to test checks beyond the checksum). */
function rewriteState(bytes, fn) {
  const b = Buffer.from(bytes), hl = b.readUInt32LE(8), h = JSON.parse(b.subarray(12, 12 + hl).toString()); let o = 12 + hl;
  const sc = b.readUInt32LE(o), statesEnd = o + 4 + sc * 9; const statesBuf = Buffer.from(b.subarray(o, statesEnd)); o = statesEnd;
  const rc = b.readUInt32LE(o); o += 4; const rows = [];
  for (let i = 0; i < rc; i++) { const k = b[o + 11], len = 12 + 16 * k; rows.push(Buffer.from(b.subarray(o, o + len))); o += len; }
  const out = fn(rows, statesBuf) || rows; const cnt = Buffer.alloc(4); cnt.writeUInt32LE(out.length);
  const body = Buffer.concat([statesBuf, cnt, ...out]); h.rowCrc32 = SI.crc32(body);
  const head = Buffer.from(JSON.stringify(h)), hlb = Buffer.alloc(4); hlb.writeUInt32LE(head.length);
  return new Uint8Array(Buffer.concat([b.subarray(0, 8), hlb, head, body]));
}

test('duplicate rows, negative or non-finite weights, wrong action counts, rows for chance states and missing rows are detected with a valid checksum', async () => {
  const n = 'btn25-open-6max-small', good = read('5.25/states/' + n + '.state'), spec = specOf(n);
  const run = async (fn) => { const ins = await inspect(n + '.state', spec, rewriteState(good, fn)); assert.ok(ins.content.crc.ok, 'the rewritten state has a correct CRC'); return SV.validate(ins, { catalog: CAT }); };
  let r = await run((rows) => rows.concat([rows[0]])); assert.equal(status(r, 'no-duplicate-rows'), 'fail');
  r = await run((rows) => { const x = Buffer.from(rows[1]); const k = x[11]; x.writeDoubleLE(-1, 12 + 8 * k); rows[1] = x; }); assert.equal(status(r, 'weights-non-negative'), 'fail');
  r = await run((rows) => { const x = Buffer.from(rows[2]); x.writeDoubleLE(NaN, 12); rows[2] = x; }); assert.equal(status(r, 'values-finite'), 'fail');
  r = await run((rows) => { const x = Buffer.from(rows[3]); x.writeUInt32LE(9999, 0); rows[3] = x; }); assert.equal(status(r, 'rows-reference-decisions'), 'fail');
  r = await run((rows) => { const x = Buffer.from(rows[4]); x[11] = x[11] - 1; rows[4] = x.subarray(0, 12 + 16 * x[11]); }); assert.equal(status(r, 'row-action-counts'), 'fail');
  r = await run((rows) => rows.slice(1)); assert.equal(status(r, 'rows-cover-ranges'), 'warn', 'a missing row is reported as missing (no strategy shown for it)');
  r = await run((rows) => { const x = Buffer.from(rows[0]); x.writeUInt16LE(500, 4); rows[0] = x; }); assert.equal(status(r, 'hole-cards-valid'), 'fail', 'a hand index outside the range');
  r = await run((rows) => { const x = Buffer.from(rows[0]); x[6] = 9; rows[0] = x; }); assert.equal(status(r, 'public-cards-valid'), 'fail', 'a board card on a preflop state');
});

test('a state without its spec reports what needs the companion file, and a spec from another study is refused', async () => {
  const ins = await inspect('5.25/states/icm6-bb-call-small.state'), r = SV.validate(ins, { catalog: CAT });
  assert.equal(ins.availability.ranges.status, 'needs-companion'); assert.equal(ins.availability.stacks.status, 'needs-companion');
  assert.equal(status(r, 'hole-cards-valid'), 'not-checkable'); assert.ok(ins.records.every((x) => x.hand.cards === null));
  assert.equal(ins.availability.expectedValues.status, 'not-in-file', 'EVs are not in a native state and are never estimated');
  const wrong = await inspect('5.25/states/icm6-bb-call-small.state', specOf('known-akq-river'));
  assert.ok(wrong.parseIssues.some((p) => p.code === 'spec-mismatch')); assert.equal(SV.validate(wrong, { catalog: CAT }).verdict, 'structurally-invalid');
});

test('study results: frequencies, legal actions, cards, duplicates, completeness and engine version are checked; mutations fail', async () => {
  const base = JSON.parse(fs.readFileSync(path.join(FX, '5.25', 'flop3-queens-6max-small.result.json'), 'utf8'));
  const run = async (mut) => { const j = JSON.parse(JSON.stringify(base)); mut(j); const ins = await SI.inspect({ name: 'm.result.json', bytes: Buffer.from(JSON.stringify(j)) }, { sha256 }); return SV.validate(ins, { catalog: CAT }); };
  let r = await run(() => {}); assert.equal(r.verdict, 'structurally-valid');
  r = await run((j) => { j.variants[0].budgets[0].actions[0].frequency.mean += 0.2; }); assert.equal(status(r, 'frequencies-normalised'), 'fail');
  r = await run((j) => { j.variants[0].budgets[0].actions[0].frequency.mean = 1.5; }); assert.equal(status(r, 'frequencies-in-range'), 'fail');
  r = await run((j) => { j.variants[0].decision.actions.unshift({ slot: 9, name: 'Fold', to: 0, label: 'Fold' }); }); assert.equal(status(r, 'actions-consistent'), 'fail', 'fold with nothing to call');
  r = await run((j) => { j.variants[0].decision.actions[1].to = 99; }); assert.equal(status(r, 'action-amounts-valid'), 'fail', 'a bet larger than the stack');
  r = await run((j) => { j.variants[1].name = j.variants[0].name; }); assert.equal(status(r, 'no-duplicate-variants'), 'fail');
  r = await run((j) => { j.variants[0].decision.hand = 'Qs' + j.variants[0].decision.hand.slice(2); j.fixture.description.board = 'Qs 7d 2c'; }); assert.equal(status(r, 'hand-and-board-valid'), 'fail');
  r = await run((j) => { j.variants[0].budgets[1].complete = false; j.completion.complete = false; j.completion.status = 'partial'; }); assert.equal(status(r, 'budgets-complete'), 'warn'); assert.equal(status(r, 'study-complete'), 'warn');
  r = await run((j) => { j.variants[0].budgets.pop(); }); assert.equal(status(r, 'budgets-match-plan'), 'fail', 'a missing budget record');
  r = await run((j) => { j.build = 'aaaaaaaaaaaaaaaa'; j.version = '5.99'; }); assert.equal(status(r, 'engine-identified'), 'warn', 'an unknown writer is reported as unverified'); assert.match(r.checks.find((c) => c.id === 'engine-identified').detail, /not supported or verified/); assert.notEqual(r.verdict, 'structurally-valid');
  r = await run((j) => { j.version = '5.24'; }); assert.equal(status(r, 'engine-identified'), 'fail', 'the build belongs to another version');
  r = await run((j) => { j.formatVersion = 2; }); assert.equal(r.verdict, 'structurally-invalid'); assert.equal(status(r, 'decoded'), 'fail');
});

test('study fixtures: ranges are parsed and cross-checked with the native spec', async () => {
  const base = JSON.parse(fs.readFileSync(path.join(FX, '5.25', 'btn25-open-small.emfix.json'), 'utf8'));
  const run = async (mut) => { const j = JSON.parse(JSON.stringify(base)); mut(j); return SV.validate(await SI.inspect({ name: 'f.emfix.json', bytes: Buffer.from(JSON.stringify(j)) }, { sha256 }), { catalog: CAT }); };
  assert.equal((await run(() => {})).verdict, 'structurally-valid');
  assert.equal(status(await run((j) => { j.variants[0].ranges[0].text = j.variants[0].ranges[0].text.replace('Kd8c', 'Kd8c,8cKd'); }), 'ranges-valid'), 'fail', 'duplicate combination');
  assert.equal(status(await run((j) => { j.variants[0].ranges[0].text = j.variants[0].ranges[0].text.replace('Kd8c', 'Kd9c'); }), 'ranges-match-native-spec'), 'fail');
  assert.equal(status(await run((j) => { j.variants[0].ranges[1].text = 'XxYy'; }), 'ranges-valid'), 'fail');
  assert.equal(status(await run((j) => { j.table.players = 9; }), 'table-players'), 'fail');
  const byName = (r) => Object.fromEntries(r.combos.map((c) => [SI.cardName(c.cards[1]) + SI.cardName(c.cards[0]), c.weight]));
  assert.deepEqual(byName(SI.parseRangeText('AsKd:0.5,Kd8c')), { AsKd: 0.5, Kd8c: 1 });
  // the engine's range notation (EightMax source/web/lib_cards.js): pairs, classes, plus and dash ranges, percentages, overwrite, board
  const n = (t, b) => SI.parseRangeText(t, b).combos.length;
  assert.equal(n('AA'), 6); assert.equal(n('22+'), 78); assert.equal(n('TT-77'), 24); assert.equal(n('AKs'), 4); assert.equal(n('AKo'), 12); assert.equal(n('AK'), 16);
  assert.equal(n('A5s+'), 36); assert.equal(n('A5s-A2s'), 16); assert.equal(n('KTo-K7o'), 48); assert.equal(n('random'), 1326); assert.equal(n('any,AA:0'), 1320);
  assert.equal(SI.parseRangeText('AA:50').combos[0].weight, 0.5); assert.equal(SI.parseRangeText('99:0.1').combos[0].weight, Math.fround(0.1));
  assert.equal(n('AA', SI.parseCards('AsKd2c')), 3, 'combinations with a board card are left out, as the engine does');
  assert.deepEqual(SI.parseRangeText('AsKd,AsKd:0.5').repeated, ['AsKd']); assert.ok(SI.parseRangeText('AAs').errors.length); assert.ok(SI.parseRangeText('A5s-K2s').errors.length);
});

test('corrupted, unrecognised and unsupported JSON files, checkpoint and training checksums', async () => {
  let ins = await SI.inspect({ name: 'x.result.json', bytes: Buffer.from('{"format":"EightMax study result", "formatVersion": 1, "variants": [') }, { sha256 });
  assert.equal(ins.recognised, false); assert.equal(ins.parseIssues[0].code, 'corrupted-json');
  ins = await SI.inspect({ name: 'y.json', bytes: Buffer.from('{"hello":1}') }, { sha256 }); assert.equal(ins.parseIssues[0].code, 'unrecognised-file');
  ins = await SI.inspect({ name: 'z.json', bytes: Buffer.from('{"format":"EightMax opponent model","formatVersion":1}') }, { sha256 }); assert.equal(ins.parseIssues[0].code, 'unsupported-format');
  ins = await SI.inspect({ name: 'a.json', bytes: Buffer.from('{"schema":"eightmax-analytics/2"}') }, { sha256 }); assert.equal(ins.parseIssues[0].code, 'unsupported-format-version');
  ins = await SI.inspect({ name: 'b.bin', bytes: new Uint8Array([1, 2, 3, 4, 5, 6]) }, { sha256 }); assert.equal(SV.validate(ins, { catalog: CAT }).verdict, 'structurally-invalid');
  // checkpoint manifest: verified, then a modified body
  const man = fs.readFileSync(path.join(FX, '5.25', 'checkpoint', 'manifest.json'), 'utf8');
  ins = await SI.inspect({ name: 'manifest.json', bytes: Buffer.from(man) }, { sha256 }); assert.equal(ins.content.bodySha256.ok, true);
  ins = await SI.inspect({ name: 'manifest.json', bytes: Buffer.from(man.replace('"status":"complete"', '"status":"complEte"')) }, { sha256 }); assert.equal(ins.content.bodySha256.ok, false); assert.equal(SV.validate(ins, { catalog: CAT }).verdict, 'structurally-invalid');
  // EMCP36 training archive: verified, then a damaged block
  const tr = read('older/eight-seat-3.6.emstudy');
  ins = await SI.inspect({ name: 't.emstudy', bytes: tr }, { sha256 }); assert.equal(ins.content.badBlocks, 0); assert.equal(ins.content.manifestHashOk, true); assert.equal(ins.content.innerMagic, 'EMMW4', 'the inner native checkpoint is recognised (not decoded)');
  const dmg = tr.slice(); dmg[dmg.length - 200] ^= 1; ins = await SI.inspect({ name: 't.emstudy', bytes: dmg }, { sha256 }); assert.equal(SV.validate(ins, { catalog: CAT }).verdict, 'structurally-invalid');
});

test('no approximation: zero-weight rows have no strategy, missing information is listed as unavailable, nothing is filled in', async () => {
  const ins = await inspect('5.25/states/cash-btn25-rake.state', specOf('cash-btn25-rake'));
  const zero = ins.records.filter((r) => r.frequencies === null); assert.ok(zero.length >= 1); assert.ok(zero.every((r) => r.weightSum === 0));
  const rep = SV.validate(ins, { catalog: CAT });
  assert.equal(status(rep, 'weights-normalisable'), 'warn'); assert.ok(rep.unavailable.some((u) => u.item === 'expectedValues'));
  assert.match(SV.toText(rep), /shown as missing, never approximated/);
  const res = await inspect('5.25/icm6-bb-call-small.result.json');
  assert.equal(res.availability.frequencies.status, 'partial', 'a study result holds the hero hand only'); assert.ok(res.records.every((r) => r.hand.text === 'AdTc'));
});

test('the validation report: text and JSON with a separate quoted section for the engine\'s own accuracy figures', async () => {
  const ins = await inspect('5.25/icm6-bb-call-small.result.json'), rep = SV.validate(ins, { catalog: CAT, profile: CAT.get('eightmax-5.25'), now: '2026-12-04T00:00:00Z' });
  assert.equal(rep.schema, 'eightmax-strategy-validation-report'); assert.deepEqual(Object.keys(rep.byCategory), SV.CATEGORIES);
  for (const c of SV.CATEGORIES) assert.ok(rep.byCategory[c].length >= 1, 'category ' + c + ' has a check');
  assert.ok(rep.engineReportedAccuracy.length === 4); const t = SV.toText(rep);
  assert.match(t, /Accuracy figures written by the engine itself \(quoted; NOT verified by the Workbench\)/); assert.match(t, /Structural validation only/);
  assert.ok(!/\bis GTO\b|\bGTO-verified\b|\bguaranteed\b/i.test(t.replace(/does not make a strategy game-theory optimal \(GTO\)/, '')), 'the report never claims GTO');
});
