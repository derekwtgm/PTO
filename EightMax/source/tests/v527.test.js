'use strict';
// EightMax 5.27 (release-5.27/plan-5.27.json, written before any measurement).
//   item 16   a postflop cash study of base protocol 1 or 3 with unequal earlier contributions carries them in the
//             spec (potInputs, outside the studyId); the native loader checks every terminal's pots against the cash
//             rules from them (cash520TreeRefusal, tree13v); such a spec written before 5.27 is refused with a reason
//   SL model  web/lib_deep.js cash-5.27-sl-v1 (measurement only, item 13 b): a straddled chart where the blinds may
//             limp; cash-5.20-v1 keeps its trees
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const build = require('./native_build');
const src = path.resolve(__dirname, '..'), EM = require(path.join(src, 'tools/loadlib'));
for (const l of ['lib_wasm', 'lib_postflop', 'lib_flops', 'lib_deep', 'lib_runouts', 'lib_wide', 'lib_river']) require(path.join(src, 'web', l));
const g48 = require(path.join(src, 'tools/games48.js'));
const cli = () => process.env.EM_TEST_MWCLI || build.cli().cli;
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em527-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const run = (args) => cp.spawnSync(cli(), args.map(String), { encoding: 'utf8', timeout: 3600000, maxBuffer: 256 << 20, env: { ...process.env, EIGHTMAX_THREAD_CHOICE: 'fixed' } });
const write = (dir, name, value) => { const f = path.join(dir, name); fs.writeFileSync(f, JSON.stringify(value)); return f; };
const body = (f) => { const b = fs.readFileSync(f); const i = b.indexOf(0x0a); return b.subarray(i + 1).toString('base64'); };   // the state without its header line (timing fields)

// a raked three-seat river study, base protocol 1, unequal earlier contributions (prior [2, 5, 5], one seat folded after 1)
const river = (extra = {}) => EM.MultiwayGame({ ...g48.base, ...g48.byKey['river3-chip'][2], privateSeed: 1, traversal: 'full', prior: [2, 5, 5], folded: [1], cash: { rake: { rate: 0.05, cap: 1 } }, ...extra }).nativeSpec();

test('5.27 item 16: the spec carries potInputs, outside the studyId', () => {
  const s = river();
  assert.equal(s.protocol, 5); assert.equal(s.baseProtocol, 1);
  assert.deepEqual(s.potInputs, { prior: [2, 5, 5], folded: [1], common: s.potInputs.common });
  assert.ok(s.potInputs.common >= 0);
  assert.equal(s.studyId, '758d69d4f55f153e');   // the studyId 5.26 gives this study (potInputs are not part of it)
  // equal earlier contributions: no potInputs (the spec of 5.26)
  const eq = EM.MultiwayGame({ ...g48.base, ...g48.byKey['river3-chip'][2], privateSeed: 1, traversal: 'full', prior: [5, 5, 5], folded: [1], cash: { rake: { rate: 0.05, cap: 1 } } }).nativeSpec();
  assert.equal(eq.potInputs, undefined);
});

test('5.27 item 16: mwcli loads the spec with potInputs, refuses the spec without them, a tampered terminal and wrong inputs', { timeout: 1800000 }, t => {
  const dir = tmp(t), s = river(), { potInputs, ...old } = s;
  const ok = run([write(dir, 'new.json', s), 50, 1, path.join(dir, 'n.state'), 1024]);
  assert.equal(ok.status, 0, ok.stderr);
  const refuse = (spec, msg) => {
    const out = path.join(dir, 'x.state'); fs.rmSync(out, { force: true });
    const r = run([write(dir, 'x.json', spec), 1, 1, out, 1024]);
    assert.equal(r.status, 1, msg + ': ' + r.stderr); assert.ok((r.stderr + r.stdout).includes(msg), msg + ' -- got: ' + r.stderr); assert.ok(!fs.existsSync(out));
  };
  refuse(old, 'the earlier contributions are not in the spec (written before 5.27)');
  const t1 = JSON.parse(JSON.stringify(s)), term = t1.nodes.find(nd => nd[0] === 2 && nd[2].length >= 1); term[2][0][0] += 0.5;
  refuse(t1, 'terminal pots do not follow the cash rules');
  refuse({ ...s, potInputs: { ...potInputs, prior: [5, 2, 5] } }, 'terminal pots do not follow the cash rules');
  refuse({ ...s, potInputs: { ...potInputs, prior: [2, 5] } }, 'potInputs');
  refuse({ ...s, potInputs: { ...potInputs, common: -1 } }, 'potInputs');
});

test('5.27 item 16: potInputs do not change training (a state continues and equals a straight run)', { timeout: 1800000 }, t => {
  const dir = tmp(t), f = write(dir, 's.json', river()), a = path.join(dir, 'a.state'), b = path.join(dir, 'b.state'), w = path.join(dir, 'w.state');
  assert.equal(run([f, 200, 1, a, 1024]).status, 0);
  assert.equal(run([f, 200, 1, b, 1024, a]).status, 0);
  assert.equal(run([f, 400, 1, w, 1024]).status, 0);
  assert.equal(body(b), body(w));
});

test('5.27 cash-5.27-sl-v1: the blinds may limp a straddled pot; cash-5.20-v1 keeps its tree; refused without a straddle', () => {
  const cfg = { n: 6, stack: 100, rake: { rate: 0.05, cap: 3, growth: 2.4 }, straddle: true };
  const m0 = EM.DeepTree({ ...cfg, model: 'cash-5.20-v1' }), m1 = EM.DeepTree({ ...cfg, model: 'cash-5.27-sl-v1' });
  assert.equal(EM.DEEP_MODEL27SL, 'cash-5.27-sl-v1');
  assert.equal(m1.model, 'cash-5.27-sl-v1');
  assert.ok(m1.nodes.length > m0.nodes.length);
  const limps = (m) => m.nodes.filter(d => d.type === 0 && d.acts.some(a => a.label === 'Limp')).map(d => m.positions[d.x]);
  assert.ok(!limps(m0).includes('BB'));
  assert.ok(limps(m1).includes('SB') && limps(m1).includes('BB'));
  assert.throws(() => EM.DeepTree({ ...cfg, straddle: false, model: 'cash-5.27-sl-v1' }));
});

test('5.27: the PC kit pins Node.js by SHA-256, keeps at most 6 flop solves at a time, and carries the plan flops and the benchmark ranges', () => {
  const ps = fs.readFileSync(path.join(src, 'tools/kit527/run.ps1'), 'utf8'), pc = fs.readFileSync(path.join(src, 'tools/pc527.js'), 'utf8'), pf = fs.readFileSync(path.join(src, 'tools/pf527.js'), 'utf8');
  assert.ok(ps.includes("$NodeSha = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'") && ps.includes("$NodeVer = 'v22.23.5'") && ps.includes('Get-FileHash -Algorithm SHA256') && ps.includes('pc527.js'));
  // 5.28 (plan-5.28.json item 5): the number of flop solves at a time comes from the thread limit, still at most 6
  assert.ok(pf.includes('N = Math.max(1, Math.min(6, N || 3));') && pc.includes("pf.cashsolve(dir, flops, ['A', 'B', 'H'], SOLVES)") && pc.includes('SOLVES = Math.min(6, Math.max(1, LIMIT - LANES))'));
  assert.ok(pc.indexOf("step('c14-calibrate'") < pc.indexOf("step('c14-rbes'"), 'the calibration runs first, alone');
  assert.ok(pc.includes("'SB Limp, BB Check', '16', out, '--jobs', '1']"), 'the limped pot: one flop solve at a time (amendment 4)');
  for (const s of [ps, pc, pf]) assert.ok([...s].every(c => c.charCodeAt(0) < 128));
  const fl = JSON.parse(fs.readFileSync(path.join(src, 'tools/kit527/flops.json'), 'utf8')).flops, want = JSON.parse(fs.readFileSync(path.join(src, 'tools/kit526/flops-check.json'), 'utf8')).flops;
  assert.deepEqual(fl.map(f => f.text), want);
  const refs = JSON.parse(fs.readFileSync(path.join(src, 'tools/kit527/refs.json'), 'utf8')), ks = Object.keys(refs);
  assert.equal(ks.length, 1); assert.equal(refs[ks[0]].text, 'BTN Raise 2.5, BB Call 1.5'); assert.deepEqual(refs[ks[0]].rake, { rate: 0.05, cap: 3 });
});

test('5.27: validate_windows527.ps1 keeps the 42 sections of 5.26 and adds "5.27"; the one launcher runs it', () => {
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows527.ps1'), 'utf8'), old = fs.readFileSync(path.join(src, 'tools/validate_windows526.ps1'), 'utf8');
  const names = (t) => t.split(/\r?\n/).filter(l => l.startsWith("Run-Section '")).map(l => l.split("'")[1]);
  const want = names(old); want.splice(want.indexOf('configuration'), 0, '5.27');
  assert.deepEqual(names(ps), want);
  assert.equal(names(ps).length, 43); assert.ok(ps.includes("$Release = '5.27'") && ps.includes("tool = 'validate_windows527.ps1'"));
  assert.ok(ps.includes("Join-Path $Root 'validation\\5.27\\windows\\i16'") && ps.includes("('source\\web\\' + $_)"));
  assert.ok([...ps].every(c => c.charCodeAt(0) < 128 && (c.charCodeAt(0) >= 32 || c === '\r' || c === '\n' || c === '\t')));
  const bat = fs.readFileSync(path.join(src, '..', 'Run 5.11 to 5.27 validation.bat'), 'utf8');
  assert.ok(bat.includes('validate_windows527.ps1" %*') && bat.includes('EightMax-5.27-results.zip'));
  for (const f of ['new.json', 'old.json']) assert.ok(fs.existsSync(path.join(src, '..', 'validation/5.27/windows/i16', f)), f);
});
