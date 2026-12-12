// EightMax 5.20 (Phase 10, cash games; cash-5.20-v1): the native engine.
//
//   - protocol-5 specs: parse, every refusal with its message (DESIGN-5.20 sections 1-3);
//   - cashKey (section 3.2) of the three rows of tests/v520-tables.json, through the header of a trained state;
//   - the magic and the header fields of raked and straddled states (EMMC4, EMMC1; payoffModel, payoffKey), plain
//     states unchanged;
//   - the readers' refusals both ways (training and --gain): a cash state in a plain study, a plain state in a cash
//     study, a state of other cash rules; the same through the host's mw/import (esImport);
//   - --translate: a rake-only difference is allowed (target magic and payoff fields, cashFrom, evaluation only);
//     a straddle difference, or a rake difference between trees with other sizes, is refused; a cashFrom other than
//     "none" or a cashKey (the review's injected header) is refused by --gain, the host's mw/import and an EMCP36 archive;
//   - method exact-hu and exact on a raked game: "exploitability": null and the note; the utility names the rake;
//     the strategy explorer shows a terminal's rake;
//   - a decision study: the exact quality metric of a raked variant is not exploitability (the unraked text of 5.19);
//   - game identity: the gameHash of plain specs is the 5.19 value; a cash spec appends cash and baseProtocol (the
//     explicit text and EM.analytics.gameHash of this source agree; two rakes differ);
//   - a base-1 cash spec whose terminal pots are raked here (an implementation of section 1 written for this test)
//     passes the self-test's recomputation, and mw_create refuses a pot changed by a little; a base-3 (preflop tree)
//     cash spec likewise: EMMC3, refused both ways and by 5.19, no flop, no drop; mw_create refuses unraked pots under
//     cash rules (the review's shove/call tree), a missing straddle and a chance node from the preflop to the river;
//   - mwcli --selftest520 on the starter cases (source/tests/selftest520), and on the cases of tools/cases520.js
//     (bases 1, 3 and 4 of the JavaScript engine; skipped until that tool is in this source);
//   - earlier programs: the 5.19 mwcli refuses protocol 5 and the cash magics (EMMC4, EMMCG, a translated EMMC4 here;
//     EMMC1 and EMMC3 above); protocols 1 and 3 (plan B0(i))
//     train to the bytes of 5.19 and continue a 5.19 state to them.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const build = require('./native_build');
const src = path.resolve(__dirname, '..');
const cases = path.join(__dirname, 'selftest520'), tables = JSON.parse(fs.readFileSync(path.join(__dirname, 'v520-tables.json'), 'utf8'));
const cli = () => process.env.EM_TEST_MWCLI || build.cli().cli;
const old519 = process.env.EM_TEST_MWCLI_519 || '/home/user/old519/build/linux/mwcli';
const oldWeb = '/home/user/old519/source';
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em520n-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const run = (args, exe = null) => cp.spawnSync(exe || cli(), args.map(String), { encoding: 'utf8', timeout: 3600000, maxBuffer: 256 << 20, env: { ...process.env, EIGHTMAX_THREAD_CHOICE: 'fixed' } });
const write = (dir, name, value) => { const f = path.join(dir, name); fs.writeFileSync(f, typeof value === 'string' ? value : JSON.stringify(value)); return f; };
const spec = name => JSON.parse(fs.readFileSync(path.join(cases, 'specs', name), 'utf8'));
const plainOf = s => { const { cash, baseProtocol, ...rest } = s; return { ...rest, protocol: baseProtocol }; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// EMMW1/EMMW3/EMMC1 headers are the mw_info text, which carries wall-clock fields (seconds, scheduling): such states
// are compared by their counters and rows, every other state byte for byte
const stable = f => { const b = fs.readFileSync(f), hl = b.readUInt32LE(8); if (b[4] === 52) return sha(f); const h = JSON.parse(b.subarray(12, 12 + hl).toString('utf8'));
  for (const k of ['seconds', 'scheduling', 'scoreCalibrationSeconds', 'automaticProjectedScoreSeconds']) delete h[k]; return crypto.createHash('sha256').update(b.subarray(0, 8)).update(JSON.stringify(h)).update(b.subarray(12 + hl)).digest('hex'); };
const header = f => { const b = fs.readFileSync(f), hl = b.readUInt32LE(8); return { magic: b.subarray(0, 8).toString('latin1'), head: JSON.parse(b.subarray(12, 12 + hl).toString('utf8')) }; };
const train = (dir, s, updates, out, from = null, exe = null) => { const f = typeof s === 'string' ? s : write(dir, path.basename(out) + '.json', s); return run([f, updates, 1, out, 1024, ...(from ? [from] : [])], exe); };
const gain = (dir, s, state, method = 'exact-hu', exe = null) => { const f = typeof s === 'string' ? s : write(dir, 'g' + Math.random().toString(36).slice(2) + '.json', s); const r = run(['--gain', f, state, write(dir, 'rq.json', { method, threads: 1, maxVisits: 2000000000 }), 2048], exe); let j = null; try { j = JSON.parse(r.stdout); } catch { /* error text */ } return { r, j }; };
const refusal = (dir, s) => { const out = path.join(dir, 'refused.state'); try { fs.rmSync(out); } catch { /* none */ } const r = train(dir, s, 0, out); return { r, written: fs.existsSync(out), text: r.stderr + r.stdout }; };
// cashKey (section 3.2): FNV-1a 64 of the text, with BigInt
const fnv = text => { let h = 0xcbf29ce484222325n; for (const c of Buffer.from(text, 'latin1')) { h ^= BigInt(c); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h.toString(16).padStart(16, '0'); };
const bits = v => { const b = Buffer.alloc(8); b.writeDoubleBE(v); return b.toString('hex'); };
const keyText = c => 'rate=' + (c.rake ? bits(c.rake.rate) : 'none') + ';cap=' + (c.rake && c.rake.cap !== undefined ? bits(c.rake.cap) : 'none') + ';straddle=' + (c.straddle ? '0:' + bits(c.straddle.amount) : 'none');
// the JavaScript engine of this source (web/) in a child process: some tests below load the 5.19 libraries into this one
const childJs = (body, ...args) => {
  const pre = "const src=process.argv[1],fs=require('fs'),E=require(src+'/tools/loadlib');for(const l of ['lib_runouts','lib_wide','lib_river','lib_river_ui','lib_archive','lib_dashboard'])require(src+'/web/'+l+'.js');" +
    "const g48=require(src+'/tools/games48.js'),game=(k,o={})=>({...g48.base,...g48.byKey[k][2],privateSeed:1,...o}),arg=process.argv.slice(2);(async()=>{";
  const r = cp.spawnSync(process.execPath, ['-e', pre + body + "})().catch(e=>{process.stderr.write(String(e&&e.stack||e));process.exit(1);});", src, ...args.map(String)], { encoding: 'utf8', timeout: 600000, maxBuffer: 256 << 20 });
  assert.equal(r.status, 0, r.stderr); return r.stdout;
};
// a copy of a state with its header changed (the row checksum covers the rows only)
const rehead = (file, change, out) => { const b = fs.readFileSync(file), hl = b.readUInt32LE(8), h = JSON.parse(b.subarray(12, 12 + hl).toString('utf8')); change(h);
  const text = Buffer.from(JSON.stringify(h), 'utf8'), n = Buffer.alloc(4); n.writeUInt32LE(text.length); fs.writeFileSync(out, Buffer.concat([b.subarray(0, 8), n, text, b.subarray(12 + hl)])); return out; };

test('5.20 protocol 5: parse and every refusal with its message', { timeout: 600000 }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), pre = spec('pre4-straddle-rake5cap3-1500.json');
  for (const s of [river, pre, spec('pre3-straddle-1500.json'), spec('pre4-rake5cap3-1500.json')]) { const r = train(dir, s, 0, path.join(dir, 'ok.state')); assert.equal(r.status, 0, r.stderr); }
  const M = 'cash-5.20-v1', refused = [
    [{ ...river, cash: undefined }, 'Protocol 5 needs a "cash" object'],
    [{ ...river, baseProtocol: 2 }, 'needs "baseProtocol" 1, 3 or 4'],
    [{ ...river, baseProtocol: undefined }, 'needs "baseProtocol" 1, 3 or 4'],
    [{ ...plainOf(river), cash: river.cash }, 'cash rules need protocol 5'],
    [{ ...river, cash: { model: 'cash-5.19', rake: { rate: 0.05 } } }, 'Unknown cash.model'],
    [{ ...river, cash: { model: M } }, 'needs a rake or a straddle'],
    [{ ...river, cash: { model: M, rake: { rate: 0.05 }, extra: 1 } }, 'Unknown key in the cash rules'],
    [{ ...river, cash: { model: M, rake: { rate: 0.05, cap: 1, round: 0.5 } } }, 'Unknown key in cash.rake'],
    [{ ...river, cash: { model: M, rake: { rate: 0 } } }, 'cash.rake.rate must be above 0 and at most 0.25'],
    [{ ...river, cash: { model: M, rake: { rate: 0.2500001 } } }, 'cash.rake.rate must be above 0 and at most 0.25'],
    [{ ...river, cash: { model: M, rake: { rate: '0.05' } } }, 'cash.rake.rate must be above 0 and at most 0.25'],
    [{ ...river, cash: { model: M, rake: { rate: 0.05, cap: 0 } } }, 'cash.rake.cap must be a positive number'],
    [{ ...river, cash: { model: M, rake: { rate: 0.05, cap: null } } }, 'cash.rake.cap must be a positive number'],
    [{ ...river, cash: { model: M, rake: 0.05 } }, 'cash.rake must be an object'],
    [{ ...river, icm: { start: [20, 20], others: [], payouts: [1] } }, 'cannot be combined with a tournament payoff (icm)'],
    [{ ...river, cash: { model: M, straddle: { seat: 0, amount: 2 } } }, '5.20 supports a 2 bb straddle by the first seat to act only'],
    [{ ...pre, cash: { model: M, straddle: { seat: 1, amount: 2 } } }, '5.20 supports a 2 bb straddle by the first seat to act only'],
    [{ ...pre, cash: { model: M, straddle: { seat: 0, amount: 3 } } }, '5.20 supports a 2 bb straddle by the first seat to act only'],
    [{ ...pre, cash: { model: M, straddle: { seat: 0, amount: 2, size: 2 } } }, '5.20 supports a 2 bb straddle by the first seat to act only'],
    [{ ...pre, rules: { ...pre.rules, posted: [0, 0, 0.5, 1] } }, 'posted blinds do not match the straddle'],
    [{ ...pre, rules: { ...pre.rules, posted: [2, 0, 0.5, 0.5] } }, 'posted blinds do not match the straddle'],
    [{ ...pre, cash: { model: M, rake: { rate: 0.05 } } }, 'posted blinds do not match the straddle'],
    [{ ...pre, rules: { ...pre.rules, stacks: [2, 20, 20, 20] } }, 'The straddler needs more than 2 bb'],
    [{ ...pre, rules: { ...pre.rules, shove: true } }, 'cannot be combined with shove mode'],
    [{ ...river, protocol: 6 }, 'Unsupported native protocol version'],
  ];
  for (const [s, msg] of refused) { const x = refusal(dir, JSON.parse(JSON.stringify(s))); assert.notEqual(x.r.status, 0, msg); assert.ok(x.text.includes(msg), msg + ' -- got: ' + x.text); assert.ok(!x.written, 'nothing is written: ' + msg); }
  // a straddle needs at least three seats and a preflop start (the table rows "refused-heads-up" and a postflop board)
  const hu = { ...pre, n: 2, hands: pre.hands.slice(0, 2), anteOf: [0, 0], rules: { ...pre.rules, stacks: [20, 20], prior: [0, 0], ownAnte: [0, 0], posted: [0.5, 1], open: [true, true] } };
  const x = refusal(dir, hu); assert.ok(x.text.includes('5.20 supports a 2 bb straddle by the first seat to act only'), x.text);
});

test('5.20 cashKey of the three rows of tests/v520-tables.json; magic and header of raked and straddled states; plain states unchanged', { timeout: 600000 }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), pre3 = spec('pre3-straddle-1500.json');
  for (const row of tables.cashKey) {
    const cash = { model: 'cash-5.20-v1', ...(row.rake ? { rake: row.rake } : {}), ...(row.straddle ? { straddle: row.straddle } : {}) };
    assert.equal(keyText(cash), row.text);
    const s = row.straddle ? (row.rake ? { ...pre3, cash } : { ...pre3, cash }) : { ...river, cash };
    const out = path.join(dir, 'k.state'), r = train(dir, s, 10, out); assert.equal(r.status, 0, r.stderr);
    const { magic, head } = header(out);
    assert.equal(magic, 'EMMC4\0\0\0'); assert.equal(head.protocol, 1); assert.equal(head.specProtocol, 4);
    assert.equal(head.payoffModel, 'cash-5.20-v1'); assert.equal(head.payoffKey, fnv(row.text), row.text);
    assert.equal(head.studyId, s.studyId, 'no study id is derived for cash');
    const info = JSON.parse(r.stdout); assert.equal(info.payoffKey, fnv(row.text));
    const si = JSON.parse(run(['--state-info', out]).stdout); assert.equal(si.state.cash, true); assert.equal(si.state.header.payoffKey, fnv(row.text));
  }
  // the plain study: EMMW4 and no field of its own
  const out = path.join(dir, 'p.state'), r = train(dir, plainOf(river), 10, out); assert.equal(r.status, 0, r.stderr);
  const { magic, head } = header(out); assert.equal(magic, 'EMMW4\0\0\0'); assert.equal(head.payoffModel, undefined); assert.equal(head.payoffKey, undefined); assert.equal(head.cashFrom, undefined);
  const si = JSON.parse(run(['--state-info', out]).stdout); assert.equal(si.state.cash, undefined);
  if (fs.existsSync(old519)) { const o = path.join(dir, 'p519.state'); assert.equal(train(dir, plainOf(river), 10, o, null, old519).status, 0); assert.equal(sha(o), sha(out), 'a plain study trains to the 5.19 bytes'); }
});

test('5.20 readers: a cash state in a plain study, a plain state in a cash study, other cash rules: refused both ways, nothing written', { timeout: 600000 }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), plain = plainOf(river), other = { ...river, cash: { model: 'cash-5.20-v1', rake: { rate: 0.1 } } };
  const pre = spec('pre4-straddle-rake5cap3-1500.json'), prePlain = { ...pre, cash: { model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, rules: { ...pre.rules, posted: [0, 0, 0.5, 1] } };
  const rs = path.join(dir, 'r.state'), ps = path.join(dir, 'p.state'), ss = path.join(dir, 's.state');
  assert.equal(train(dir, river, 50, rs).status, 0); assert.equal(train(dir, plain, 50, ps).status, 0); assert.equal(train(dir, pre, 50, ss).status, 0);
  const cases = [[plain, rs, 'State has cash rules (rake or straddle) and this study has none'], [river, ps, 'This cash study needs a state trained with its cash rules'],
    [other, rs, 'State belongs to a study with different cash rules (rake or straddle)'], [prePlain, ss, 'State belongs to a study with different cash rules (rake or straddle)']];
  for (const [s, state, msg] of cases) {
    const out = path.join(dir, 'c.state'); try { fs.rmSync(out); } catch { /* none */ }
    const r = train(dir, s, 5, out, state); assert.equal(r.status, 1, msg); assert.ok(r.stderr.includes(msg), msg + ' -- ' + r.stderr); assert.ok(!fs.existsSync(out));
    if (s.n === 2) { const g = gain(dir, s, state); assert.notEqual(g.r.status, 0); assert.ok(g.r.stderr.includes(msg), g.r.stderr); }
  }
  // continuing in its own study gives the bytes of straight training
  const half = path.join(dir, 'h.state'), whole = path.join(dir, 'w.state'), cont = path.join(dir, 'x.state');
  assert.equal(train(dir, river, 20, half).status, 0); assert.equal(train(dir, river, 40, whole).status, 0); assert.equal(train(dir, river, 20, cont, half).status, 0);
  assert.equal(sha(cont), sha(whole), 'a raked study continues to the bytes of straight training');
  // the format-level readers accept EMMC4: compression, --compare (which lists cash among the differing fields)
  const z = path.join(dir, 'r.emz'), back = path.join(dir, 'back.state');
  assert.equal(run(['--compress', rs, z]).status, 0); assert.equal(run(['--decompress', z, back]).status, 0); assert.equal(sha(back), sha(rs));
  const cmp = run(['--compare', write(dir, 'a.json', river), rs, rs, 'specB=' + write(dir, 'b.json', other), 'gains=none']); const c = JSON.parse(cmp.stdout);
  assert.equal(c.compatible, false); assert.deepEqual(c.differingGameFields, ['cash']);
  const same = JSON.parse(run(['--compare', write(dir, 'a2.json', river), rs, whole, 'gains=none']).stdout); assert.equal(same.compatible, true); assert.equal(same.A.cash.payoffModel, 'cash-5.20-v1');
});

test('5.20 --translate: a rake-only difference is allowed (target magic, payoff fields, cashFrom; evaluated, never trained); other cash differences are refused', { timeout: 900000 }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), plain = plainOf(river), other = { ...river, cash: { model: 'cash-5.20-v1', rake: { rate: 0.1 } } };
  const R = write(dir, 'r.json', river), P = write(dir, 'p.json', plain), O = write(dir, 'o.json', other), rs = path.join(dir, 'r.state'), ps = path.join(dir, 'p.state');
  assert.equal(train(dir, R, 400, rs).status, 0); assert.equal(train(dir, P, 400, ps).status, 0);
  const tr = (a, st, b, out) => { const r = run(['--translate', a, st, b, out, 'nearest', 2048]); let j = null; try { j = JSON.parse(r.stdout); } catch { /* error */ } return { r, j }; };
  const key = JSON.parse(train(dir, R, 0, path.join(dir, 'z.state')).stdout).payoffKey;
  for (const [a, st, b, cashTarget, from] of [[R, rs, P, false, key], [P, ps, R, true, 'none'], [R, rs, O, true, key]]) {
    const out = path.join(dir, 't.state'), x = tr(a, st, b, out); assert.equal(x.r.status, 0, x.r.stderr);
    assert.equal(x.j.nodesAnsweredByOneNodeWithTheSameActions, x.j.decisionNodes); assert.equal(x.j.actionsOutsideTheSourceTree, 0); assert.equal(x.j.branchesWithoutASourceNode, 0); assert.equal(x.j.sourcePartsThatEnded, 0);
    const { magic, head } = header(out); assert.equal(magic, cashTarget ? 'EMMC4\0\0\0' : 'EMMW4\0\0\0'); assert.equal(head.cashFrom, from); assert.equal(head.translated, 'map-5.18-v1');
    if (cashTarget) assert.equal(head.payoffModel, 'cash-5.20-v1'); else assert.equal(head.payoffModel, undefined);
    const g = gain(dir, b, out); assert.equal(g.r.status, 0, g.r.stderr); assert.ok(Number.isFinite(g.j.nashConv));
    const c = train(dir, b, 1, path.join(dir, 'c.state'), out); assert.equal(c.status, 1); assert.ok(c.stderr.includes('translated'), c.stderr); assert.ok(!fs.existsSync(path.join(dir, 'c.state')));
  }
  // a raked strategy translated into its own raked study keeps its exact-hu bits (plan C1(f))
  { const out = path.join(dir, 'own.state'); assert.equal(tr(R, rs, R, out).r.status, 0); const a = gain(dir, R, rs).j, b = gain(dir, R, out).j;
    assert.equal(b.nashConvBits, a.nashConvBits); assert.deepEqual(b.seats.map(s => s.gainBits), a.seats.map(s => s.gainBits)); }
  // refused: a straddle difference; a rake difference between trees with other bet sizes
  const pre = spec('pre4-straddle-rake5cap3-1500.json'), S = write(dir, 's.json', pre), ss = path.join(dir, 's.state'); assert.equal(train(dir, S, 100, ss).status, 0);
  const noStraddle = write(dir, 'ns.json', { ...pre, cash: { model: 'cash-5.20-v1', rake: pre.cash.rake }, rules: { ...pre.rules, posted: [0, 0, 0.5, 1] } });
  let x = tr(S, ss, noStraddle, path.join(dir, 'x.state')); assert.equal(x.r.status, 1); assert.ok(x.r.stderr.includes('different cash rules'), x.r.stderr); assert.ok(!fs.existsSync(path.join(dir, 'x.state')));
  const wider = write(dir, 'w.json', { ...plain, rules: { ...plain.rules, sizes: { ...plain.rules.sizes, 5: { ...plain.rules.sizes['5'], bets: [[2, 0.5], [2, 1], [0, 0]] } } } });
  x = tr(R, rs, wider, path.join(dir, 'x.state')); assert.equal(x.r.status, 1); assert.ok(x.r.stderr.includes('different cash rules'), x.r.stderr);
  // equal cash objects: other sizes translate as in 5.18
  const widerRaked = write(dir, 'wr.json', { ...river, rules: { ...river.rules, sizes: { ...river.rules.sizes, 5: { ...river.rules.sizes['5'], bets: [[2, 0.5], [2, 1], [0, 0]] } } } });
  x = tr(R, rs, widerRaked, path.join(dir, 'x.state')); assert.equal(x.r.status, 0, x.r.stderr); assert.ok(x.j.actionsOutsideTheSourceTree > 0); assert.equal(header(path.join(dir, 'x.state')).head.cashFrom, key);
});

// The review's injection: "cashFrom" of a translated state is copied into mw_info (/api/mw/status) and every export
test('5.20 "cashFrom" of a translated state is "none" or a cashKey only: the injected header of the review is refused (--gain, host import, EMCP36 archive); the field is written escaped', { timeout: 900000 }, async t => {
  const dir = tmp(t);
  // the JavaScript specs (an EMCP36 archive carries the page's configuration): a raked heads-up river and its plain twin
  const specs = JSON.parse(childJs("const cfg=game('hu-river');process.stdout.write(JSON.stringify({P:E.MultiwayGame(cfg).nativeSpec(),R:E.MultiwayGame({...cfg,cash:{rake:{rate:0.05,cap:1}}}).nativeSpec()}));"));
  assert.equal(specs.R.protocol, 5); assert.equal(specs.P.protocol, 4);
  const R = write(dir, 'r.json', specs.R), P = write(dir, 'p.json', specs.P), rs = path.join(dir, 'r.state'), ts = path.join(dir, 't.state');
  assert.equal(train(dir, R, 200, rs).status, 0);
  const x = run(['--translate', R, rs, P, ts, 'nearest', 2048]); assert.equal(x.status, 0, x.stderr);
  const key = header(rs).head.payoffKey; assert.equal(header(ts).magic, 'EMMW4\0\0\0'); assert.equal(header(ts).head.cashFrom, key);
  const INJECTED = 'x","payoffModel":"cash-5.20-v1","z":"y';   // decoded: a forged payoffModel in the status JSON
  const inj = rehead(ts, h => { h.cashFrom = INJECTED; }, path.join(dir, 'inj.state'));
  assert.equal(gain(dir, P, rehead(ts, () => {}, path.join(dir, 'same.state'))).r.status, 0, 'the rewritten header itself is accepted');
  for (const v of [INJECTED, "it's", 'ABCDEF0123456789', key.slice(1), key + '0', 'NONE', '', 12345, null, true]) {
    const g = gain(dir, P, v === INJECTED ? inj : rehead(ts, h => { h.cashFrom = v; }, path.join(dir, 'bad.state')));
    assert.equal(g.r.status, 1, JSON.stringify(v)); assert.ok(g.r.stderr.includes('Bad translated state header'), JSON.stringify(v) + ': ' + g.r.stderr);
  }
  assert.equal(gain(dir, P, rehead(ts, h => { h.cashFrom = 'none'; }, path.join(dir, 'none.state'))).r.status, 0, '"none" is a valid cashFrom');
  if (!process.env.EM_TEST_HOST && !fs.existsSync(path.join(src, '..', 'build', 'linux', 'eightmax'))) { t.diagnostic('no eightmax host (EM_TEST_HOST): host import and EMCP36 checks not run'); return; }
  // EMCP36 native-codec archives of the translated state (checked by cp36::verify), as the page writes them (lib_wide.js archiveState)
  const it = header(ts).head.iterations;
  const archive = (state, out) => { childJs("const cfg=game('hu-river'),bytes=new Uint8Array(fs.readFileSync(arg[0])),st={bytes,meta:EM.checkpointPayload({...cfg,strategyBudgetMiB:112},{kind:'wide',external:true,iterations:+arg[1]},['x'])};" +
    "fs.writeFileSync(arg[2],Buffer.from(await (await EM.archiveBlob(st)).blob.arrayBuffer()));", state, it, out); return fs.readFileSync(out); };
  const good = archive(ts, path.join(dir, 'good.emcp')), bad = archive(inj, path.join(dir, 'inj.emcp'));
  const { withHost, home } = require('./checkpoint_host');
  const json = async r => { const text = await r.text(); try { return { http: r.status, ...JSON.parse(text) }; } catch { return { http: r.status, text }; } };
  await withHost(home(t), {}, async (api, url) => {
    const imp = bytes => fetch(url + '/api/mw/import', { method: 'POST', headers: { 'X-EightMax': '1', 'Content-Type': 'application/octet-stream' }, body: bytes });
    assert.equal((await json(await api('mw/init', JSON.stringify(specs.P)))).http, 200);
    let j = await json(await imp(fs.readFileSync(inj))); assert.equal(j.http, 400); assert.equal(j.error, 'Bad translated state header');
    j = await json(await imp(fs.readFileSync(ts))); assert.equal(j.http, 200, JSON.stringify(j));
    const st = await json(await api('mw/status')); assert.equal(st.http, 200, st.text); assert.equal(st.engine.cashFrom, key); assert.equal(st.engine.payoffModel, undefined);
    const save = async body => { const r = await fetch(url + '/api/checkpoint/write', { method: 'POST', headers: { 'X-EightMax': '1' }, body }); return { http: r.status, text: await r.text() }; };
    let w = await save(good); assert.equal(w.http, 200, w.text);
    w = await save(bad); assert.equal(w.http, 400, w.text); assert.ok(w.text.includes('Bad translated state header'), w.text);
  });
});

test('5.20 reports of a raked game: exploitability null with the note, the rake in the utility, the explorer terminal; a straddle without rake is unchanged', { timeout: 900000 }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), plain = plainOf(river), three = spec('river3-rake5cap1-2000.json');
  const rs = path.join(dir, 'r.state'), ps = path.join(dir, 'p.state'), ts = path.join(dir, 't.state');
  assert.equal(train(dir, river, 500, rs).status, 0); assert.equal(train(dir, plain, 500, ps).status, 0); assert.equal(train(dir, three, 300, ts).status, 0);
  const byMethod = {};
  for (const method of ['exact-hu', 'exact']) {
    const r = gain(dir, river, rs, method).j, p = gain(dir, plain, ps, method).j; assert.ok(r && p, method); byMethod[method] = r;
    assert.equal(r.exploitability, null); assert.equal(r.exploitabilityNote, 'raked game: not constant-sum'); assert.ok(Number.isFinite(r.nashConv) && r.nashConv >= -1e-12);
    assert.equal(r.utility.model, 'chip'); assert.deepEqual(r.utility.rake, { model: 'cash-5.20-v1', rate: 0.05, cap: 1 }); assert.ok(r.utility.convention.includes('chips collected after rake (cash-5.20-v1)'));
    assert.ok(Number.isFinite(p.exploitability)); assert.equal(p.utility.rake, undefined);
    // sum of the policy values = pot0 - E[R] < pot0 (the rake leaves the table)
    const sum = r.seats.reduce((a, s) => a + s.policyValue, 0); assert.ok(sum < 10 - 0.4 && sum > 10 - 1, 'pot0 - E[R]: ' + sum);
    assert.ok(Math.abs(p.seats.reduce((a, s) => a + s.policyValue, 0) - 10) < 1e-9);
  }
  // exact-hu and exact agree on the raked game (no constant-sum shortcut in either): every seat's values and NashConv
  const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  for (const k of ['policyValue', 'bestResponseValue', 'gain']) byMethod['exact-hu'].seats.forEach((s, p) => assert.ok(close(s[k], byMethod.exact.seats[p][k]), k + ' of seat ' + p + ': ' + s[k] + ' against ' + byMethod.exact.seats[p][k]));
  assert.ok(close(byMethod['exact-hu'].nashConv, byMethod.exact.nashConv));
  const t3 =gain(dir, three, ts, 'exact').j; assert.ok(t3); assert.equal(t3.exploitability, null); assert.ok(t3.exploitabilityNote.includes('More than two seats'));
  // --verify labels the utility and the limitations
  const v = JSON.parse(run(['--verify', write(dir, 'r.json', river), rs, 'method=exact']).stdout); assert.equal(v.game.utility, 'chip after rake (cash-5.20-v1)'); assert.ok(v.aggregate.exploitabilityNote.startsWith('raked game: not constant-sum'));
  assert.ok(v.limitations.some(x => x.includes('rake')));
  const vp = JSON.parse(run(['--verify', write(dir, 'p.json', plain), ps, 'method=exact']).stdout); assert.equal(vp.game.utility, 'chip'); assert.equal(vp.game.cash, undefined);
  // the explorer at a terminal: check, check (rake 0.5 of the 10 bb pot) and bet, call (pot 20: 5% equals the 1 bb cap)
  const node = (st, s, path_) => JSON.parse(run(['--node', write(dir, 'n.json', s), st, write(dir, 'q.json', { path: path_, board: [] })]).stdout);
  const cc = node(rs, river, [0, 0]); assert.equal(cc.node.kind, 'terminal'); assert.equal(cc.node.rake, 0.5); assert.equal(cc.node.potsLabel, 'pots after rake (cash-5.20-v1)'); assert.ok(Math.abs(cc.node.pots[0].amount - 9.5) < 1e-12);
  const bc = node(rs, river, [1, 1]); assert.equal(bc.node.rake, 1); assert.ok(Math.abs(bc.node.pots[0].amount - 19) < 1e-12);
  const pc = node(ps, plain, [0, 0]); assert.equal(pc.node.rake, undefined); assert.equal(pc.node.potsLabel, undefined);
  // utility "icm" in a cash study: refused with a reason
  const ev = run(['--ev', write(dir, 'e.json', river), rs, write(dir, 'eq.json', { path: [], board: [], hands: [0], utility: 'icm' })]); assert.notEqual(ev.status, 0); assert.ok(ev.stderr.includes('cash rules'), ev.stderr);
});

test('5.20 decision study: the exact quality metric of a raked variant is not exploitability, not even with two players; an unraked variant keeps the 5.19 text', { timeout: 600000 }, t => {
  const dir = tmp(t), fx = JSON.parse(fs.readFileSync(path.join(src, 'studies', 'known-akq-river.emfix.json'), 'utf8')), v = fx.variants[0];
  assert.equal(v.nativeSpec.protocol, 4); assert.equal(v.nativeSpec.n, 2);
  const raked = { ...v, name: 'raked', nativeSpec: { ...v.nativeSpec, protocol: 5, baseProtocol: 4, cash: { model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 1 } } } };
  const study = (f, exe = null) => { const out = path.join(dir, 's' + Math.random().toString(36).slice(2) + '.json'), r = run(['--study', write(dir, 'fx.json', f), out, 'quiet=1', 'seeds=1', 'budgets=100'], exe); assert.equal(r.status, 0, r.stderr); return JSON.parse(fs.readFileSync(out, 'utf8')).variants; };
  const [plain, rk] = study({ ...fx, variants: [v, raked] });
  assert.equal(plain.qualityMetric.kind, 'exact'); assert.equal(rk.qualityMetric.kind, 'exact'); assert.equal(rk.utility.model, 'cash-5.20-v1');
  assert.ok(rk.qualityMetric.meaning.includes('with a rake (cash-5.20-v1) it is not exploitability, not even with two players (the raked game is not constant-sum)'), rk.qualityMetric.meaning);
  assert.ok(plain.qualityMetric.meaning.includes('in games with more than two players it is not exploitability'), plain.qualityMetric.meaning);
  if (fs.existsSync(old519)) assert.equal(plain.qualityMetric.meaning, study(fx, old519)[0].qualityMetric.meaning, 'the 5.19 text');
});

test('5.20 game identity: plain gameHash unchanged (5.19 mwcli); a cash spec appends cash and baseProtocol (the explicit text, EM.analytics.gameHash; two rakes differ)', { timeout: 600000 }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), plain = plainOf(river);
  const fixtures = path.join(src, 'studies'); const specs = [plain];
  for (const f of fs.existsSync(fixtures) ? fs.readdirSync(fixtures).filter(f => f.endsWith('.json')).slice(0, 6) : []) { const j = JSON.parse(fs.readFileSync(path.join(fixtures, f), 'utf8')); for (const v of j.variants || []) if (v.nativeSpec) specs.push(v.nativeSpec); }
  const hashOf = (s, exe) => { const f = write(dir, 'h.json', s), st = path.join(dir, 'h.state'); assert.equal(train(dir, f, 0, st, null, exe).status, 0); return JSON.parse(run(['--verify', f, st, 'method=sampled', 'samples=64', 'timeMs=100'], exe).stdout).game.gameHash; };
  // the plain gameHash against the 5.19 mwcli when it is there; the cash identity below needs no 5.19 binary
  if (fs.existsSync(old519)) { let n = 0; for (const s of specs.slice(0, 8)) { if (s.protocol !== 4) continue; assert.equal(hashOf(s), hashOf(s, old519), 'gameHash of a plain spec'); n++; } assert.ok(n >= 1); }
  else t.diagnostic('the 5.19 mwcli is not at ' + old519 + ': the plain gameHash is not compared with 5.19 here');
  // a cash spec: the identity text (analytics.hpp, lib_dashboard.js) appends "cash=<canon>;baseProtocol=4;" to the text of
  // IDENTITY_KEYS; gameHash = its SHA-256, first 16 hex digits. canon written out here: %.17g numbers, sorted keys.
  const g17 = x => { if (Object.is(x, -0)) return '-0'; if (x === 0) return '0'; const exp = +x.toExponential(16).split('e')[1];
    if (exp < -4 || exp >= 17) { const [m, e] = x.toExponential(16).split('e'); return m.replace(/\.?0+$/, '') + 'e' + (+e < 0 ? '-' : '+') + String(Math.abs(+e)).padStart(2, '0'); }
    const f = x.toFixed(Math.max(0, 16 - exp)); return f.includes('.') ? f.replace(/\.?0+$/, '') : f; };
  const canon = v => v === null || v === undefined ? 'null' : typeof v === 'boolean' ? String(v) : typeof v === 'number' ? g17(v) : typeof v === 'string' ? '"' + v + '"' :
    Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : '{' + Object.keys(v).sort().map(k => '"' + k + '":' + canon(v[k])).join(',') + '}';
  const KEYS = ['protocol', 'algorithm', 'n', 'board', 'anteOf', 'hands', 'rules', 'icm', 'groupKeys', 'turnGroups', 'riverGroups', 'abstraction'];
  const text = s => KEYS.map(k => k + '=' + canon(s[k]) + ';').join(''), sha16 = x => crypto.createHash('sha256').update(x, 'utf8').digest('hex').slice(0, 16);
  const other = { ...river, cash: { model: 'cash-5.20-v1', rake: { rate: 0.1, cap: 1 } } };
  const hp = hashOf(plain), h = hashOf(river), ho = hashOf(other);
  assert.equal(hp, sha16(text(plain)), 'the plain identity text');
  assert.equal(h, sha16(text(river) + 'cash={"model":"cash-5.20-v1","rake":{"cap":1,"rate":0.050000000000000003}};baseProtocol=4;'), 'the cash identity text');
  assert.equal(ho, sha16(text(other) + 'cash={"model":"cash-5.20-v1","rake":{"cap":1,"rate":0.10000000000000001}};baseProtocol=4;'));
  assert.notEqual(h, hp); assert.notEqual(ho, h, 'two specs that differ only in the rake');
  // the JavaScript gameHash (web/lib_dashboard.js of this source) of the same three specs
  const js = JSON.parse(childJs("const out=[];for(const f of arg)out.push(await EM.analytics.gameHash(JSON.parse(fs.readFileSync(f,'utf8'))));process.stdout.write(JSON.stringify(out));",
    write(dir, 'j1.json', plain), write(dir, 'j2.json', river), write(dir, 'j3.json', other)));
  assert.deepEqual(js, [hp, h, ho]);
});

test('5.20 a base-1 cash spec: the JavaScript-built raked pots pass the self-test recomputation; a pot changed by a little fails it', { timeout: 900000 }, t => {
  const dir = tmp(t);
  const E = require(path.join(fs.existsSync(oldWeb) ? oldWeb : src, 'tools/loadlib')); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(fs.existsSync(oldWeb) ? oldWeb : src, 'web', l));
  const g48 = require(path.join(fs.existsSync(oldWeb) ? oldWeb : src, 'tools/games48.js'));
  const base1 = g48.spec('hu-river', 5201, { traversal: 'full' }); assert.equal(base1.protocol, 1);
  // section 1 written out for this test: unmerged entries from the seats' contributions (prior 0, common 10)
  const rate = 0.05, cap = 1, EPS = 1e-8;
  const raked = (total, live, common) => {
    const seats = total.map((_, i) => i), active = seats.filter(i => live[i]), e = [];
    const keep = (a, el, ret) => { if (a > EPS) e.push({ a, el, ret }); };
    keep(common, active, false); let last = 0;
    for (const level of [...new Set(total)].sort((x, y) => x - y)) { if (level <= last + EPS) continue; const paid = seats.filter(i => total[i] >= level - EPS), el = paid.filter(i => live[i]);
      if (paid.length === 1) keep((level - last) * paid.length, paid, true); else if (!el.length) { const top = Math.max(...active.map(i => total[i])); keep((level - last) * paid.length, active.filter(i => total[i] >= top - EPS), false); } else keep((level - last) * paid.length, el, false); last = level; }
    let T = 0; for (const x of e) if (!x.ret) T += x.a; let R = rate * T; if (R > cap) R = cap; const f = (T - R) / T, out = [];
    for (const x of e) { const a = x.ret ? x.a : x.a * f, p = out[out.length - 1]; if (p && p[1].join() === x.el.join()) p[0] += a; else out.push([a, x.el.slice()]); }
    return out;
  };
  let terminals = 0;
  const nodes = base1.nodes.map(nd => { if (nd[0] !== 2) return nd; terminals++; const total = nd[1], live = [0, 1].map(p => nd[2].some(q => q[1].includes(p))); return [2, total, raked(total, live, 10)]; });
  const spec1 = { protocol: 5, baseProtocol: 1, cash: { model: 'cash-5.20-v1', rake: { rate, cap } }, ...Object.fromEntries(Object.entries(base1).filter(([k]) => k !== 'protocol')), nodes };
  const casesDir = path.join(dir, 'cases'); fs.mkdirSync(path.join(casesDir, 'specs'), { recursive: true });
  fs.copyFileSync(path.join(cases, 'tables.json'), path.join(casesDir, 'tables.json'));
  for (const f of ['hu-river-rake5cap1-3000.json', 'pre4-straddle-rake5cap3-1500.json']) fs.copyFileSync(path.join(cases, 'specs', f), path.join(casesDir, 'specs', f));
  write(path.join(casesDir, 'specs'), 'base1-hu-river-rake5cap1-500.json', spec1);
  // the state of a base-1 cash study: EMMC1 with the payoff fields; refused by the plain study and by 5.19
  const st = path.join(dir, 'b1.state'), r = train(dir, spec1, 200, st); assert.equal(r.status, 0, r.stderr);
  const { magic, head } = header(st); assert.equal(magic, 'EMMC1\0\0\0'); assert.equal(head.payoffModel, 'cash-5.20-v1'); assert.equal(head.payoffKey, fnv('rate=' + bits(rate) + ';cap=' + bits(cap) + ';straddle=none'));
  const back = train(dir, { ...base1, nodes }, 1, path.join(dir, 'x.state'), st); assert.equal(back.status, 1); assert.ok(back.stderr.includes('State has cash rules'), back.stderr);
  const plainState = path.join(dir, 'p1.state'); assert.equal(train(dir, base1, 20, plainState).status, 0); assert.equal(header(plainState).magic, 'EMMW1\0\0\0');
  const fwd = train(dir, spec1, 1, path.join(dir, 'y.state'), plainState); assert.equal(fwd.status, 1); assert.ok(fwd.stderr.includes('This cash study needs a state trained with its cash rules'), fwd.stderr);
  const cont = path.join(dir, 'c.state'), whole = path.join(dir, 'w.state'); assert.equal(train(dir, spec1, 200, cont, st).status, 0); assert.equal(train(dir, spec1, 400, whole).status, 0); assert.equal(stable(cont), stable(whole));
  if (fs.existsSync(old519)) { const o = train(dir, base1, 1, path.join(dir, 'o.state'), st, old519); assert.notEqual(o.status, 0); assert.ok(o.stderr.includes('Not an EMMW1 state'), o.stderr); }
  // record, then all: the base-1 spec's invariant uses the inferred common chips
  const work = path.join(dir, 'work'); fs.mkdirSync(work);
  let x = run(['--selftest520', casesDir, work, 'record']); assert.equal(x.status, 0, x.stdout + x.stderr); fs.copyFileSync(path.join(work, 'recorded.json'), path.join(casesDir, 'recorded.json'));
  x = run(['--selftest520', casesDir, work, 'all']);
  const line = x.stdout.split('\n').find(l => l.includes('invariant base1-hu-river')); assert.ok(line && line.startsWith('PASS'), line);
  assert.ok(JSON.parse(line.slice(line.indexOf(': ') + 2)).terminals === terminals);
  // one terminal's pots changed by 1e-9: mw_create recomputes the pots of a base-1/3 cash tree and refuses the spec, and
  // the self-test reports it; so are the unraked pots under the raked header
  const bad = JSON.parse(JSON.stringify(spec1)); const k = bad.nodes.findIndex(nd => nd[0] === 2 && nd[2].length === 1); bad.nodes[k][2][0][0] += 1e-9;
  for (const s of [bad, { ...spec1, nodes: base1.nodes }]) { const y = refusal(dir, s); assert.equal(y.r.status, 1); assert.ok(y.text.includes('terminal pots do not follow the cash rules'), y.text); assert.ok(!y.written); }
  write(path.join(casesDir, 'specs'), 'base1-hu-river-rake5cap1-500.json', bad);
  x = run(['--selftest520', casesDir, work, 'all']); const l2 = x.stdout.split('\n').find(l => l.includes('spec base1-hu-river')); assert.ok(l2 && l2.startsWith('FAIL') && l2.includes('terminal pots do not follow the cash rules'), l2); assert.equal(x.status, 1);
});

test('5.20 a base-3 cash spec (preflop tree): EMMC3, refused both ways and by 5.19, continues to straight training; no flop, no drop in the self-test recomputation', { timeout: 900000 }, t => {
  const dir = tmp(t), web = fs.existsSync(oldWeb) ? oldWeb : src;
  const E = require(path.join(web, 'tools/loadlib')); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(web, 'web', l));
  const g48 = require(path.join(web, 'tools/games48.js')), none = { bets: '', raises: '', maxBets: 1 };
  const base3 = E.MultiwayGame({ ...g48.base, traversal: 'full', preflop: { mode: 'linked', opens: '2.5,a', raises: 'a', maxBets: 2, limps: true }, dealt: 3, anteType: 'none', common: 0, board: '', stacks: [10, 10, 10],
    ranges: ['AsAh,7c2d', 'KsKh,8c3d', 'QsQh,6d5d'], privateSeed: 1, streets: { flop: none, turn: none, river: none } }).nativeSpec();
  assert.equal(base3.protocol, 3);
  // section 1 written out for this test (common 0, no antes): a terminal below a preflop decision with one live seat
  // keeps its pots (no flop, no drop); every other terminal is raked
  const rate = 0.1, cap = 1, EPS = 1e-8;
  const raked = (total, live) => {
    const seats = total.map((_, i) => i), active = seats.filter(i => live[i]), e = []; let last = 0;
    for (const level of [...new Set(total)].sort((x, y) => x - y)) { if (level <= last + EPS) continue; const paid = seats.filter(i => total[i] >= level - EPS), el = paid.filter(i => live[i]);
      const w = paid.length === 1 ? paid : el.length ? el : active.filter(i => total[i] >= Math.max(...active.map(j => total[j])) - EPS); if ((level - last) * paid.length > EPS) e.push({ a: (level - last) * paid.length, el: w, ret: paid.length === 1 }); last = level; }
    let T = 0; for (const x of e) if (!x.ret) T += x.a; let R = rate * T; if (R > cap) R = cap; const f = (T - R) / T, out = [];
    for (const x of e) { const a = x.ret ? x.a : x.a * f, p = out[out.length - 1]; if (p && p[1].join() === x.el.join()) p[0] += a; else out.push([a, x.el.slice()]); }
    return out;
  };
  const parentLen = base3.nodes.map(() => 0); base3.nodes.forEach(nd => { if (nd[0] === 0) for (const c of nd[3]) parentLen[c] = nd[2]; });
  let foldOuts = 0, terminals = 0;
  const nodes = base3.nodes.map((nd, i) => { if (nd[0] !== 2) return nd; terminals++; const live = [0, 1, 2].map(p => nd[2].some(q => q[1].includes(p)));
    if (parentLen[i] === 0 && live.filter(Boolean).length === 1) { foldOuts++; return nd; } return [2, nd[1], raked(nd[1], live)]; });
  assert.ok(foldOuts > 0 && foldOuts < terminals);
  const { protocol, ...rest } = base3, spec3 = { protocol: 5, baseProtocol: protocol, cash: { model: 'cash-5.20-v1', rake: { rate, cap } }, ...rest, nodes }, plain3 = { ...base3, nodes };
  // refused by mw_create (cash520TreeRefusal): the unraked pots under the raked header; the review's case, a 5.19 shove/call
  // tree (the same nodes as a linked all-in-or-fold tree) under cash rules, by its unraked pots or the missing straddle
  // at its root; a chance node from the preflop to the river (shove mode)
  const shove = E.MultiwayGame({ ...g48.base, traversal: 'full', engine: 'native', preflop: { mode: 'shove' }, dealt: 3, anteType: 'none', common: 0, board: '', stacks: [10, 8, 12], ranges: ['AsAh,7c2d', 'KsKh,8c3d', 'QsQh,6d5d'], privateSeed: 3 }).nativeSpec();
  const { protocol: shoveProtocol, ...shoveRest } = shove; assert.equal(shoveProtocol, 3);
  const toRiver = JSON.parse(JSON.stringify(spec3)), c0 = toRiver.nodes.find(nd => nd[0] === 1 && nd[1] === 0); assert.equal(toRiver.nodes[c0[2]][0], 0); toRiver.nodes[c0[2]][2] = 5;
  for (const [s, msg] of [[{ ...spec3, nodes: base3.nodes }, 'terminal pots do not follow the cash rules'], [{ protocol: 5, baseProtocol: 3, cash: { model: 'cash-5.20-v1', rake: { rate: 0.05 } }, ...shoveRest }, 'terminal pots do not follow the cash rules'],
    [{ protocol: 5, baseProtocol: 3, cash: { model: 'cash-5.20-v1', straddle: { seat: 0, amount: 2 } }, ...shoveRest }, 'terminal pots do not follow the cash rules (no 2 bb straddle by seat 0)'], [toRiver, 'Cash rules (rake or straddle) cannot be combined with shove mode']]) {
    const y = refusal(dir, s); assert.equal(y.r.status, 1, msg); assert.ok(y.text.includes(msg), msg + ' -- got: ' + y.text); assert.ok(!y.written);
  }
  const st = path.join(dir, 'b3.state'); assert.equal(train(dir, spec3, 200, st).status, 0);
  const { magic, head } = header(st); assert.equal(magic, 'EMMC3\0\0\0'); assert.equal(head.payoffModel, 'cash-5.20-v1'); assert.equal(head.payoffKey, fnv('rate=' + bits(rate) + ';cap=' + bits(cap) + ';straddle=none'));
  const back = train(dir, plain3, 1, path.join(dir, 'x.state'), st); assert.equal(back.status, 1); assert.ok(back.stderr.includes('State has cash rules (rake or straddle) and this study has none'), back.stderr); assert.ok(!fs.existsSync(path.join(dir, 'x.state')));
  const ps = path.join(dir, 'p3.state'); assert.equal(train(dir, base3, 20, ps).status, 0); assert.equal(header(ps).magic, 'EMMW3\0\0\0');
  const fwd = train(dir, spec3, 1, path.join(dir, 'y.state'), ps); assert.equal(fwd.status, 1); assert.ok(fwd.stderr.includes('This cash study needs a state trained with its cash rules'), fwd.stderr);
  const cont = path.join(dir, 'c.state'), whole = path.join(dir, 'w.state'); assert.equal(train(dir, spec3, 200, cont, st).status, 0); assert.equal(train(dir, spec3, 400, whole).status, 0); assert.equal(stable(cont), stable(whole));
  if (fs.existsSync(old519)) { const o = train(dir, base3, 1, path.join(dir, 'o.state'), st, old519); assert.notEqual(o.status, 0); assert.ok(o.stderr.includes('Not an EMMW1 state'), o.stderr); }
  // the self-test: the JavaScript-built pots against the rule (common 0 from the sidecar), fold-outs not raked
  const casesDir = path.join(dir, 'cases'); fs.mkdirSync(path.join(casesDir, 'specs'), { recursive: true }); fs.copyFileSync(path.join(cases, 'tables.json'), path.join(casesDir, 'tables.json'));
  for (const f of ['hu-river-rake5cap1-3000.json', 'pre3-straddle-1500.json']) fs.copyFileSync(path.join(cases, 'specs', f), path.join(casesDir, 'specs', f));
  write(path.join(casesDir, 'specs'), 'base3-pf3-rake10cap1.json', spec3); write(path.join(casesDir, 'specs'), 'base3-pf3-rake10cap1.case.json', { updates: 300, prior: [0, 0, 0], folded: [], common: 0 });
  const work = path.join(dir, 'work'); fs.mkdirSync(work);
  let x = run(['--selftest520', casesDir, work, 'record']); assert.equal(x.status, 0, x.stdout + x.stderr); fs.copyFileSync(path.join(work, 'recorded.json'), path.join(casesDir, 'recorded.json'));
  x = run(['--selftest520', casesDir, work, 'all']); assert.equal(x.status, 0, x.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n'));
  const line = x.stdout.split('\n').find(l => l.startsWith('PASS invariant base3-pf3')); assert.ok(line, x.stdout);
  const j = JSON.parse(line.slice(line.indexOf(': ') + 2)); assert.equal(j.terminals, terminals); assert.equal(j.preflopFoldOuts, foldOuts); assert.equal(j.notRaked, foldOuts); assert.equal(j.inputs, 'case file'); assert.equal(j.largestLayerDifference, 0);
  assert.ok(x.stdout.includes('PASS state base3-pf3-rake10cap1: SHA-256 as recorded after 300 updates'));
});

test('5.20 mwcli --selftest520 on the starter cases', { timeout: 3600000 }, t => {
  const work = tmp(t), r = run(['--selftest520', cases, work, 'all']);
  assert.equal(r.status, 0, r.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n') + r.stderr);
  const lines = r.stdout.split('\n').filter(l => /^(PASS|FAIL) /.test(l));
  assert.ok(lines.length >= tables.rake.length + tables.straddle.length + 6 * 3);
  for (const row of tables.rake) assert.ok(lines.includes(lines.find(l => l.startsWith('PASS tables rake ' + row.name + ':'))), row.name);
  for (const row of tables.straddle) assert.ok(lines.find(l => l.startsWith('PASS tables straddle ' + row.name + ':')), row.name);
  // the invariant covers terminals where the cap binds, where it does not and where rate x T equals it, preflop fold-outs and returned excess
  const inv = lines.filter(l => l.startsWith('PASS invariant ')).map(l => JSON.parse(l.slice(l.indexOf(': ') + 2)));
  const sum = k => inv.reduce((a, j) => a + j[k], 0);
  for (const k of ['capBinds', 'capNotBinding', 'rateTimesTEqualsCap', 'preflopFoldOuts', 'withReturnedExcess']) assert.ok(sum(k) > 0, k);
  const rep = JSON.parse(fs.readFileSync(path.join(work, 'selftest520.json'), 'utf8')); assert.equal(rep.model, 'cash-5.20-v1'); assert.equal(rep.failed, 0); assert.equal(rep.passed, lines.length);
  // usage: exit 2
  assert.equal(run(['--selftest520', cases]).status, 2); assert.equal(run(['--selftest520', cases, work, 'nothing']).status, 2); assert.equal(run(['--selftest520', work, work]).status, 2);
});

// esImport (the host's mw/import, which the page uses for native states): the magic first, then the cash key
test('5.20 host import (esImport): a raked state into its study and back to the same bytes; refused in a plain study, a plain state refused in the raked study, other cash rules refused', { timeout: 900000, skip: process.env.EM_TEST_HOST || fs.existsSync(path.join(src, '..', 'build', 'linux', 'eightmax')) ? false : 'no eightmax host (EM_TEST_HOST)' }, async t => {
  const { withHost, home } = require('./checkpoint_host');
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), plain = plainOf(river), other = { ...river, cash: { model: 'cash-5.20-v1', rake: { rate: 0.1 } } };
  const rs = path.join(dir, 'r.state'), ps = path.join(dir, 'p.state');
  assert.equal(train(dir, river, 50, rs).status, 0); assert.equal(train(dir, plain, 50, ps).status, 0);
  const json = async r => { const text = await r.text(); try { return { http: r.status, ...JSON.parse(text) }; } catch { return { http: r.status, text }; } };
  await withHost(home(t), {}, async (api, url) => {
    const init = async s => { const j = await json(await api('mw/init', JSON.stringify(s))); assert.equal(j.http, 200, JSON.stringify(j).slice(0, 300)); return j; };
    const imp = bytes => fetch(url + '/api/mw/import', { method: 'POST', headers: { 'X-EightMax': '1', 'Content-Type': 'application/octet-stream' }, body: bytes });
    const raked = await init(river); assert.equal(raked.engine.payoffModel, 'cash-5.20-v1'); assert.equal(raked.engine.payoffKey, fnv(keyText(river.cash)));
    assert.equal((await json(await imp(fs.readFileSync(rs)))).http, 200);
    const back = Buffer.from(await (await api('mw/state')).arrayBuffer()); assert.equal(crypto.createHash('sha256').update(back).digest('hex'), sha(rs), 'the raked state exports to its own bytes');
    let j = await json(await imp(fs.readFileSync(ps))); assert.equal(j.http, 400); assert.equal(j.error, 'This cash study needs a state trained with its cash rules');
    const plainInit = await init(plain); assert.equal(plainInit.engine.payoffModel, undefined); assert.equal(plainInit.engine.payoffKey, undefined);
    j = await json(await imp(fs.readFileSync(rs))); assert.equal(j.http, 400); assert.equal(j.error, 'State has cash rules (rake or straddle) and this study has none');
    assert.equal((await json(await imp(fs.readFileSync(ps)))).http, 200);
    await init(other);
    j = await json(await imp(fs.readFileSync(rs))); assert.equal(j.http, 400); assert.equal(j.error, 'State belongs to a study with different cash rules (rake or straddle)');
  });
});

// The cases of the JavaScript engine (bases 1, 3 and 4), once tools/cases520.js is in this source (at integration):
// written, recorded and checked by --selftest520 as they are (the JavaScript-built pots of bases 1 and 3 equal the
// rule recomputed natively)
const cases520 = process.env.EM_TEST_CASES520 || path.join(src, 'tools', 'cases520.js');   // EM_TEST_CASES520: the tool of another source tree
test('5.20 mwcli --selftest520 on the cases of tools/cases520.js (bases 1, 3 and 4 of the JavaScript engine)', { timeout: 3600000, skip: fs.existsSync(cases520) ? false : 'tools/cases520.js (the JavaScript implementation of 5.20) is not in this source yet' }, t => {
  const dir = tmp(t), out = path.join(dir, 'cases'), work = path.join(dir, 'work'); fs.mkdirSync(work);
  const g = cp.spawnSync(process.execPath, [cases520, out], { encoding: 'utf8', timeout: 1200000 }); assert.equal(g.status, 0, g.stderr + g.stdout);
  const rec = run(['--selftest520', out, work, 'record']); assert.equal(rec.status, 0, rec.stdout + rec.stderr);
  fs.copyFileSync(path.join(work, 'recorded.json'), path.join(out, 'recorded.json'));
  const r = run(['--selftest520', out, work, 'all']); assert.equal(r.status, 0, r.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n') + r.stderr);
  const inv = r.stdout.split('\n').filter(l => l.startsWith('PASS invariant ')).map(l => JSON.parse(l.slice(l.indexOf(': ') + 2)));
  for (const base of [1, 3, 4]) assert.ok(inv.some(j => j.base === base), 'a base-' + base + ' case');
  for (const j of inv.filter(x => x.base !== 4)) { assert.equal(j.inputs, 'case file'); assert.equal(j.layerMismatches, 0); }
});

test('5.20 earlier programs: the 5.19 mwcli refuses protocol 5 and every cash magic (EMMC4, EMMCG, a translated EMMC4); protocols 1 and 3 train to the 5.19 bytes and continue a 5.19 state (plan B0(i))', { timeout: 900000, skip: fs.existsSync(old519) && fs.existsSync(oldWeb) ? false : 'the 5.19 tree is not at /home/user/old519' }, t => {
  const dir = tmp(t), river = spec('hu-river-rake5cap1-3000.json'), pre = spec('pre4-straddle-rake5cap3-1500.json');
  for (const s of [river, pre]) { const out = path.join(dir, 'o.state'), r = train(dir, s, 1, out, null, old519); assert.equal(r.status, 1); assert.ok(r.stderr.includes('Unsupported native protocol version'), r.stderr); assert.ok(!fs.existsSync(out)); }
  // the cash states, each with the plain spec the 5.19 mwcli is offered: EMMC4 (raked river, straddled preflop), EMMCG (a
  // grouped base-1 study: the compact six-seat flop of this source's JavaScript engine) and the EMMC4 that --translate
  // writes for a raked target from a plain source
  const grouped = JSON.parse(childJs("const cfg=game('flop6',{abstraction:'compact',traversal:'full'});process.stdout.write(JSON.stringify({C:E.MultiwayGame({...cfg,cash:{rake:{rate:0.05,cap:2}}}).nativeSpec(),P:E.MultiwayGame(cfg).nativeSpec()}));"));
  assert.equal(grouped.C.protocol, 5); assert.equal(grouped.C.baseProtocol, 1); assert.ok(grouped.C.groupKeys); assert.equal(grouped.P.protocol, 1);
  const cashStates = [];
  for (const [s, plain, magic] of [[river, plainOf(river), 'EMMC4'], [pre, { ...plainOf(pre), rules: { ...pre.rules, posted: [0, 0, 0.5, 1] } }, 'EMMC4'], [grouped.C, grouped.P, 'EMMCG']]) {
    const st = path.join(dir, 'c' + cashStates.length + '.state'); assert.equal(train(dir, s, 20, st).status, 0); assert.equal(header(st).magic, magic + '\0\0\0'); cashStates.push([st, plain, magic]); }
  { const R = write(dir, 'tr.json', river), P = write(dir, 'tp.json', plainOf(river)), ps = path.join(dir, 'tp.state'), ts = path.join(dir, 'tt.state'); assert.equal(train(dir, P, 50, ps).status, 0);
    const x = run(['--translate', P, ps, R, ts, 'nearest', 2048]); assert.equal(x.status, 0, x.stderr); assert.equal(header(ts).magic, 'EMMC4\0\0\0'); assert.equal(header(ts).head.translated, 'map-5.18-v1');
    cashStates.push([ts, plainOf(river), 'translated EMMC4']); }
  for (const [st, plain, magic] of cashStates) {
    for (const p of [plain, { ...plain, studyId: undefined }]) { const out = path.join(dir, 'o.state'); const r = train(dir, p, 1, out, st, old519); assert.equal(r.status, 1, magic); assert.ok(/Not an EMMW4|Not an EMMW1|Invalid native magic/.test(r.stderr), magic + ': ' + r.stderr); assert.ok(!fs.existsSync(out));
      // (--gain streams external-sampling states only: it refuses every base-1 study before reading the state)
      const g = gain(dir, p, st, 'exact', old519); assert.notEqual(g.r.status, 0, magic); assert.ok((magic === 'EMMCG' ? /requires an external-sampling study/ : /Not an EMMW4|Invalid native magic/).test(g.r.stderr), magic + ' --gain: ' + g.r.stderr); }
  }
  const E = require(path.join(oldWeb, 'tools/loadlib')); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(oldWeb, 'web', l));
  const g48 = require(path.join(oldWeb, 'tools/games48.js'));
  const s1 = g48.spec('hu-river', 5201, { traversal: 'full' }), s3 = g48.spec('river3-chip', 5202, { traversal: 'full', icm: { payouts: [50, 30, 20] }, dealt: 3 });
  const pre3 = E.MultiwayGame({ ...g48.base, traversal: 'full', engine: 'native', preflop: { mode: 'shove' }, dealt: 3, anteType: 'none', common: 0, board: '', stacks: [10, 8, 12], ranges: ['AsAh,7c2d', 'KsKh,8c3d', 'QsQh,6d5d'], privateSeed: 3 }).nativeSpec();
  for (const s of [s1, s3, pre3]) {
    assert.ok(s.protocol === 1 || s.protocol === 3, 'protocol ' + s.protocol);
    const f = write(dir, 'b.json', s), a = path.join(dir, 'a.state'), b = path.join(dir, 'b.state'), half = path.join(dir, 'half.state'), c = path.join(dir, 'c.state');
    assert.equal(train(dir, f, 200, a, null, old519).status, 0); assert.equal(train(dir, f, 200, b).status, 0); assert.equal(stable(a), stable(b), 'protocol ' + s.protocol + ': the 5.19 bytes');
    assert.equal(train(dir, f, 100, half, null, old519).status, 0); assert.equal(train(dir, f, 100, c, half).status, 0); assert.equal(stable(c), stable(a), 'protocol ' + s.protocol + ': a 5.19 state continued by 5.20');
  }
});
