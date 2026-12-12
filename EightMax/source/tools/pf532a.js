// EightMax 5.32, part 2 (release-5.32/plan-5.32.json part2_stageA): Stage A of EXTENSION-PROPOSAL-5.30.md.
// The 7 unsolved heads-up pots of six-max 25 bb, each on the 64 + 64 flops of the set D532 retained and on the 164
// reference flops of 5.26, at that pot's ranges (292 flop solves a pot, 2,044 in all; tools/pf519.js flopJob, unchanged),
// and rule F1 (V11 and A11 of plan-5.30.json on each pot against its own reference), the chance count and the stop rule.
//
//   node pf532a.js kit      <kit dir> <flopset.json> <pots.json> <flops-5.26.json>   write the kit files and manifest
//   node pf532a.js devtimes <kit dir> <work dir>          the first 6 jobs of every pot, 3 at a time, timed (development
//                                                         machine; written into the kit for the PC's runtime estimate)
//   node pf532a.js report   <work dir> <kit dir> [quick]  F1 per pot, the count of passing pots, the stop rule (F6: the
//                                                         same command recomputes the PC's zip here)
'use strict';
const P = require('./pf530.js');
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), zlib = require('zlib');
const NC = 169, pi = EM.initPushFoldTables().pi, SEED_BOOT = 5300002, NBOOT = 2000, BENCH_KEY = '3:Raise 2|5:Call 1';
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o)), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const KIT_FILES = ['pots.json', 'flopset.json', 'refflops.json', 'devtimes.json'];
const potId = (k) => k.replace(/[^A-Za-z0-9]+/g, '_');

// ---------------- the kit ----------------
function kit(kitDir, flopsetFile, potsFile, flops526File) {
  fs.mkdirSync(kitDir, { recursive: true });
  const R = J(potsFile), FS = J(flopsetFile), fl = J(flops526File).flops;
  const order = ['4:Limp|5:Check', '2:Raise 2|5:Call 1', '1:Raise 2|5:Call 1', '0:Raise 2|5:Call 1', '4:Limp|5:Raise 3|4:Call 2', '4:Raise 3|5:Call 2', '0:Raise 2|4:Call 1.5'];   // plan part2_stageA.pots
  const pots = order.map((k, i) => { if (!R[k]) throw new Error('no pot ' + k); return { order: i + 1, key: k, text: R[k].text, shareOfDeals: R[k].mass, ref: R[k] }; });
  W(path.join(kitDir, 'pots.json'), { plan: 'plan-5.32.json part2_stageA', source: 'validation/5.30/item10/generality/pots.json', sourceSha256: sha(fs.readFileSync(potsFile)), pots });
  W(path.join(kitDir, 'flopset.json'), { method: FS.method, K: FS.K, sets: FS.sets.map(s => ({ set: s.set, flops: s.flops.map(f => ({ index: f.index, text: f.text, cards: f.cards, weight: f.weight })) })) });
  W(path.join(kitDir, 'refflops.json'), { source: 'validation/5.26/benchmark/flops.json', flops: fl.map(f => ({ draw: f.draw, set: f.set, cards: f.cards, text: f.cards.map(EM.cardStr).join('') })) });
  if (!fs.existsSync(path.join(kitDir, 'devtimes.json'))) W(path.join(kitDir, 'devtimes.json'), { note: 'not measured yet', pots: {} });
  manifest(kitDir);
  console.log('kit: ' + pots.length + ' pots, ' + FS.method + ' (' + FS.sets.map(s => s.flops.length).join(' + ') + ' flops), ' + fl.length + ' reference flops');
}
function manifest(kitDir) { W(path.join(kitDir, 'manifest.json'), Object.fromEntries(KIT_FILES.map(f => [f, sha(fs.readFileSync(path.join(kitDir, f)))]))); }
function checkKit(kitDir) {
  const m = J(path.join(kitDir, 'manifest.json')), bad = KIT_FILES.filter(f => sha(fs.readFileSync(path.join(kitDir, f))) !== m[f]);
  if (bad.length) throw new Error('the kit files do not match their SHA-256 (' + bad.join(', ') + '): the release folder is damaged; extract the archive again');
  return m;
}
// the jobs of one pot, in launcher order: set 1, set 2 and reference flops alternating
function potJobs(K, pot) {
  const FS = K.flopset, ref = K.refflops.flops, s1 = FS.sets[0].flops, s2 = FS.sets[1].flops, jobs = [];
  const sj = (st, f) => ({ id: 'S' + st + '-' + String(f.index).padStart(4, '0') + '-' + f.text, part: 'set' + st, cards: f.cards, weight: f.weight, text: f.text });
  for (let i = 0; i < Math.max(s1.length, s2.length, ref.length); i++) {
    if (i < s1.length) jobs.push(sj(1, s1[i]));
    if (i < s2.length) jobs.push(sj(2, s2[i]));
    if (i < ref.length) jobs.push({ id: 'R-' + ref[i].set + String(ref[i].draw).padStart(3, '0') + '-' + ref[i].text, part: 'ref', cards: ref[i].cards, draw: ref[i].draw, text: ref[i].text });
  }
  return jobs.map(j => ({ ...j, pot: pot.order, key: pot.key, ref: pot.ref }));
}
const potDir = (work, pot) => path.join(work, 'pot-' + pot.order + '-' + potId(pot.key));
function loadKit(kitDir) { checkKit(kitDir); return { pots: J(path.join(kitDir, 'pots.json')).pots, flopset: J(path.join(kitDir, 'flopset.json')), refflops: J(path.join(kitDir, 'refflops.json')), devtimes: J(path.join(kitDir, 'devtimes.json')) }; }
const digest = (r) => sha(JSON.stringify({ iterations: r.iterations, num: r.num, den: r.den }));

// one flop solve in a child process (tools/pf519.js flop, unchanged); the result is written to .tmp and renamed
function solveOne(dir, j) {
  const jf = path.join(dir, j.id + '.job'), of = path.join(dir, j.id + '.json');
  W(jf, { id: j.id, ref: j.ref, cards: j.cards, w: 1 });
  return new Promise((res, rej) => { const child = cp.execFile(process.execPath, [path.join(__dirname, 'pf519.js'), 'flop', jf, of + '.tmp'], { maxBuffer: 1 << 26 }, (err, so, se) => {
    CHILDREN.delete(child);
    if (err) return rej(new Error('flop solve ' + j.id + ' failed: ' + (se || err.message)));
    const r = J(of + '.tmp');
    if (r.key !== j.key || JSON.stringify(r.cards) !== JSON.stringify(j.cards)) return rej(new Error('flop solve ' + j.id + ': the result is for another job'));
    fs.renameSync(of + '.tmp', of); fs.rmSync(jf, { force: true }); res(r);
  }); CHILDREN.add(child); });
}
// the solves still running: ended by killAll() when the runner is stopped (Ctrl+C, the window closed), so none is left behind
const CHILDREN = new Set();
function killAll() { for (const c of CHILDREN) { try { c.kill(); } catch (e) { /* already gone */ } } CHILDREN.clear(); }
// a pool of N workers over a list of jobs; onDone(job, result) after each
async function pool(dir, jobs, N, onDone) {
  fs.mkdirSync(dir, { recursive: true });
  let k = 0, failed = null;
  const worker = async () => { while (k < jobs.length && !failed) { const j = jobs[k++]; try { const r = await solveOne(dir, j); onDone(j, r); } catch (e) { failed = failed || e; } } };
  await Promise.all(Array.from({ length: Math.max(1, N) }, worker));
  if (failed) throw failed;
}

// ---------------- the development machine's timing (for the PC estimate) ----------------
async function devtimes(kitDir, work) {
  const K = loadKit(kitDir), out = { note: 'the first 6 jobs of every pot solved on the development machine, 3 at a time (4 logical processors); seconds as measured inside the solve; digest = SHA-256 of {iterations, num, den}', machine: { cpus: require('os').cpus().length, model: require('os').cpus()[0].model, node: process.version }, pots: {} };
  for (const pot of K.pots) {
    const jobs = potJobs(K, pot).slice(0, 6), d = potDir(work, pot), rows = [];
    const todo = jobs.filter(j => !fs.existsSync(path.join(d, j.id + '.json')));
    await pool(d, todo, 3, (j, r) => console.log('  pot ' + pot.order + ' ' + j.id + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.seconds.toFixed(0) + ' s'));
    for (const j of jobs) { const r = J(path.join(d, j.id + '.json')); rows.push({ id: j.id, seconds: r.seconds, iterations: r.iterations, hands: r.hands, digest: digest(r) }); }
    out.pots[pot.order] = { key: pot.key, text: pot.text, jobs: rows, meanSeconds: rows.reduce((a, r) => a + r.seconds, 0) / rows.length };
    console.log('pot ' + pot.order + ' ' + pot.text + ': mean ' + out.pots[pot.order].meanSeconds.toFixed(0) + ' s a solve');
  }
  W(path.join(kitDir, 'devtimes.json'), out); manifest(kitDir);
  return out;
}

// ---------------- rule F1 per pot, the count and the stop rule ----------------
function aggW(ref, res, weights) { return P.aggW(ref, res, weights); }
function f1(K, pot, dir) {
  const jobs = potJobs(K, pot), have = jobs.filter(j => fs.existsSync(path.join(dir, j.id + '.json')));
  if (have.length < jobs.length) return { order: pot.order, key: pot.key, text: pot.text, shareOfDeals: pot.shareOfDeals, solved: have.length, of: jobs.length, verdict: 'NO VERDICT (' + have.length + ' of ' + jobs.length + ' solves)' };
  const ref = pot.ref, load = (j) => { const r = J(path.join(dir, j.id + '.json')); if (r.key !== pot.key || JSON.stringify(r.cards) !== JSON.stringify(j.cards)) throw new Error(j.id + ' belongs to another job'); for (const k of ['num', 'den']) for (const p of [ref.oop, ref.ip]) if (!r[k][p].every(Number.isFinite)) throw new Error(j.id + ': a ' + k + ' value is not finite'); return r; };
  const set = (s) => { const js = jobs.filter(j => j.part === 'set' + s); return { res: js.map(load), w: js.map(j => j.weight) }; };
  const S1 = set(1), S2 = set(2), R = jobs.filter(j => j.part === 'ref').map(load);
  const est = { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est };
  const u1 = aggW(ref, S1.res, S1.w), u2 = aggW(ref, S2.res, S2.w), uR = aggW(ref, R, null);
  const werr = (a, b) => P.werrP(ref, a, b, true).both;
  const stat = (rs) => { const r = aggW(ref, rs, null); return { e: werr(est, r), u1: werr(u1, r), u2: werr(u2, r) }; };
  const pt = stat(R), rnd = P.mulberry32(SEED_BOOT), D1 = [], D2 = [];
  for (let b = 0; b < NBOOT; b++) { const s = []; for (let i = 0; i < R.length; i++) s.push(R[Math.floor(rnd() * R.length)]); const st = stat(s); D1.push(st.e - st.u1); D2.push(st.e - st.u2); }
  const ci = (v) => { const s = v.slice().sort((a, b) => a - b); return [s[Math.floor(0.025 * NBOOT)], s[Math.ceil(0.975 * NBOOT) - 1]]; };
  const d1 = { point: pt.e - pt.u1, ci95: ci(D1) }, d2 = { point: pt.e - pt.u2, ci95: ci(D2) }, v11 = d1.ci95[0] > 0 && d2.ci95[0] > 0;
  const m12 = werr(u1, u2), m1e = werr(u1, est), m2e = werr(u2, est), a11 = m12 < Math.min(m1e, m2e);
  const all = [...S1.res, ...S2.res, ...R], secs = all.map(r => r.seconds);
  return { order: pot.order, key: pot.key, text: pot.text, shareOfDeals: pot.shareOfDeals, solved: all.length, of: jobs.length,
    mse: { e_uR: pt.e, u1_uR: pt.u1, u2_uR: pt.u2 }, V11: { D1: d1, D2: d2, pass: v11 }, A11: { mse_u1_u2: m12, mse_u1_e: m1e, mse_u2_e: m2e, pass: a11 },
    verdict: v11 && a11 ? 'PASS' : 'FAIL', solves: { meanSeconds: secs.reduce((a, b) => a + b, 0) / secs.length, iterations: [Math.min(...all.map(r => r.iterations)), Math.max(...all.map(r => r.iterations))], largestExploitabilityPctPot: Math.max(...all.map(r => r.exploitabilityPctPot)), atIterationCap: all.filter(r => r.exploitabilityPctPot > 0.5).length },
    values: { u1, u2, uR } };
}
function report(work, kitDir, quick, log = console.log) {
  const K = loadKit(kitDir), rows = K.pots.map(pot => f1(K, pot, potDir(work, pot))), done = rows.filter(r => r.verdict === 'PASS' || r.verdict === 'FAIL'), passed = done.filter(r => r.verdict === 'PASS');
  // reported, not deciding (F6): the PC's solves of the jobs the development machine timed, number for number
  const same = []; for (const pot of K.pots) { const dv = K.devtimes.pots[pot.order]; if (!dv) continue; for (const j of dv.jobs) { const f = path.join(potDir(work, pot), j.id + '.json'); if (fs.existsSync(f)) same.push({ pot: pot.order, id: j.id, identical: digest(J(f)) === j.digest }); } }
  const complete = done.length === K.pots.length && !quick;
  const out = { release: '5.32', plan: 'plan-5.32.json part2_stageA', flopset: K.flopset.method, quick: !!quick, pots: rows.map(r => { const { values, ...rest } = r; return rest; }),
    count: { potsWithAVerdict: done.length, passingF1: passed.length, expectedByChanceAtMost: 0.175, chanceOf3OrMoreAtMost: 0.058 },
    stopRule: complete ? (passed.length < 3 ? 'STOP: fewer than three of the 7 Stage A pots pass F1; the line of work stops (plan part2_stageA.stopRule)' : 'GO ON: ' + passed.length + ' of the 7 Stage A pots pass F1; rules F2 to F6 apply in a later release') : 'NO VERDICT: ' + (quick ? 'a quick trial' : done.length + ' of 7 pots finished'),
    sameAsDevelopmentMachine: { note: 'reported, not deciding', compared: same.length, identical: same.filter(x => x.identical).length, rows: same } };
  WP(path.join(work, 'stageA-report.json'), out);
  W(path.join(work, 'stageA-values.json'), rows.filter(r => r.values).map(r => ({ order: r.order, key: r.key, values: r.values })));
  const f4 = (x) => (x * 1e4).toFixed(2), L = ['EightMax 5.32 Stage A (' + K.flopset.method + ', 64 + 64 flops, 164 reference flops a pot)' + (quick ? ': QUICK TRIAL, not a result' : ''), ''];
  for (const r of rows) L.push('  pot ' + r.order + ' ' + r.text + ' (' + (100 * r.shareOfDeals).toFixed(1) + '% of deals): ' + (r.V11 ? 'MSE x 1e4 estimate ' + f4(r.mse.e_uR) + ', set 1 ' + f4(r.mse.u1_uR) + ', set 2 ' + f4(r.mse.u2_uR) + '; V11 D1 ' + f4(r.V11.D1.point) + ' [' + r.V11.D1.ci95.map(f4).join(', ') + '], D2 ' + f4(r.V11.D2.point) + ' [' + r.V11.D2.ci95.map(f4).join(', ') + ']; A11 ' + (r.A11.pass ? 'pass' : 'fail') + ' -> F1 ' : '') + r.verdict);
  L.push('', 'Pots passing F1: ' + passed.length + ' of ' + done.length + ' with a verdict (by chance alone at most 0.175 expected of 7).', out.stopRule, '', 'Solves also made on the development machine: ' + same.length + ', identical number for number: ' + out.sameAsDevelopmentMachine.identical + ' (reported, not deciding).');
  fs.writeFileSync(path.join(work, 'summary.txt'), L.join('\n') + '\n');
  for (const l of L) if (l) log(l);
  return out;
}

// ---------------- a small ZIP writer (deflate, forward-slash names), so the runner can write its zip itself ----------------
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function listFiles(base, keep) { const out = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (keep(f)) out.push(f); } })(base); return out; }
function writeZip(zipFile, base, keep = (f) => !/\.(job|tmp)$/.test(f)) {
  const files = listFiles(base, keep), parts = [], central = []; let off = 0;
  const dosTime = (d) => ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dosDate = (d) => (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  for (const f of files) {
    const name = Buffer.from(path.relative(base, f).split(path.sep).join('/'), 'utf8'), data = fs.readFileSync(f), comp = zlib.deflateRawSync(data, { level: 6 }), crc = crc32(data), mt = fs.statSync(f).mtime;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(dosTime(mt), 10); h.writeUInt16LE(dosDate(mt), 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(dosTime(mt), 12); c.writeUInt16LE(dosDate(mt), 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, name, comp); central.push(c, name); off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  fs.writeFileSync(zipFile + '.tmp', Buffer.concat([...parts, cd, e])); fs.renameSync(zipFile + '.tmp', zipFile);
  return files.length;
}

module.exports = { kit, checkKit, loadKit, potJobs, potDir, solveOne, pool, devtimes, f1, report, writeZip, crc32, digest, killAll };
if (require.main === module) {
  const [cmd, a, b, c, d] = process.argv.slice(2);
  const done = (p) => Promise.resolve(p).then(() => process.exit(0), (e) => { console.error(e.stack || e.message || e); process.exit(1); });
  if (cmd === 'kit') kit(a, b, c, d);
  else if (cmd === 'devtimes') done(devtimes(a, b));
  else if (cmd === 'report') report(a, b, c === 'quick');
  else { console.error('usage: node pf532a.js kit|devtimes|report ... (see the head of this file)'); process.exit(2); }
}
