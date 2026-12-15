#!/usr/bin/env node
'use strict';
// EightMax 5.36 compatibility suite runner (m65-design.md 2.5).
//
//   node run-compat.cjs <mwcli path> [--wine] [--out results.json] [--expected expected.json] [--record expected.json]
//                       [--only id,id] [--work DIR] [--keep] [--ranges]
//   (default --out: compat-results.json in the current directory)
//
// For every case of suite.json: train the spec (fixed deals, threads, memory), hash the state (SHA-256), run every
// --node / --ev / --gain request and record the node output SHA-256 (raw bytes, and after CRLF -> LF), the EV bits
// (hands[].evBits, status) and the gain bits (seats[].gainBits). --record writes these values as the expected values
// (made with the 5.35 Linux mwcli); otherwise every value is compared with --expected (default expected.json) and
// results.json gets one PASS/FAIL per check and a summary. Node outputs are compared raw first; when the raw bytes
// differ only by CRLF line ends (Windows text-mode stdout) the check passes as "PASS (after CRLF->LF)" and says so.
// --wine runs a Windows .exe through Wine with the minimal environment of m65-design.md 0.2 (functional evidence only).
// --ranges (5.36 only) also runs every --ranges check of ranges.json (reach == --node reach for every hand).
// Exit 0: every check passed; 1: a check failed; 2: usage.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), cp = require('node:child_process');
const HERE = __dirname;
// Wine: the minimal environment of m65-design.md 0.2; EM_WINE_HOME (default: the home directory) and EM_WINEPREFIX (default: .wine in it) set them.
const WINE_ENV = { HOME: process.env.EM_WINE_HOME || os.homedir(), PATH: '/usr/bin:/bin', WINEPREFIX: process.env.EM_WINEPREFIX || path.join(process.env.EM_WINE_HOME || os.homedir(), '.wine'), WINEDEBUG: '-all' };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function args(argv) {
  const o = { wine: false, out: null, expected: path.join(HERE, 'expected.json'), record: null, only: null, work: null, keep: false, ranges: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw new Error(a + ' needs a value'); return argv[++i]; };
    if (a === '--wine') o.wine = true; else if (a === '--out') o.out = v(); else if (a === '--expected') o.expected = v();
    else if (a === '--record') o.record = v(); else if (a === '--only') o.only = v().split(','); else if (a === '--work') o.work = v();
    else if (a === '--keep') o.keep = true; else if (a === '--ranges') o.ranges = true;
    else if (a.startsWith('--')) throw new Error('unknown option ' + a); else rest.push(a);
  }
  if (rest.length !== 1) throw new Error('give exactly one mwcli path');
  o.program = path.resolve(rest[0]);
  if (!fs.existsSync(o.program)) throw new Error('no such program ' + o.program);
  if (!o.out) o.out = path.join(process.cwd(), o.record ? 'compat-record-results.json' : 'compat-results.json');   // never inside the suite folder
  return o;
}

function run(o, cwd, argv, timeoutMs) {
  const t0 = Date.now();
  const r = o.wine ? cp.spawnSync('wine', [o.program, ...argv], { cwd, env: WINE_ENV, timeout: timeoutMs, maxBuffer: 1 << 30 })
    : cp.spawnSync(o.program, argv, { cwd, timeout: timeoutMs, maxBuffer: 1 << 30 });
  return { status: r.status, signal: r.signal, stdout: r.stdout || Buffer.alloc(0), stderr: (r.stderr || Buffer.alloc(0)).toString('utf8'), ms: Date.now() - t0, error: r.error ? String(r.error) : null };
}
const lastJson = (buf) => { const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim()); return JSON.parse(lines[lines.length - 1]); };

function main(argv) {
  let o; try { o = args(argv); } catch (e) { console.error(e.message); return 2; }
  const suite = JSON.parse(fs.readFileSync(path.join(HERE, 'suite.json'), 'utf8'));
  const expected = o.record ? null : JSON.parse(fs.readFileSync(o.expected, 'utf8'));
  const work = o.work || fs.mkdtempSync(path.join(os.tmpdir(), 'em-compat-'));
  fs.mkdirSync(work, { recursive: true });
  const bid = run(o, work, ['--build-id'], 120000);
  const build = (bid.stdout.toString('utf8').match(/EightMaxBuild=([0-9a-f]{16})/) || [])[1] || null;
  const out = { format: 'eightmax-compat-results', version: 1, program: o.program, programSha256: sha(fs.readFileSync(o.program)), wine: o.wine, build,
    platform: process.platform, started: new Date().toISOString(), cases: [], checks: [] };
  const rec = { format: 'eightmax-compat-expected', version: 1, producedBy: { program: o.program, programSha256: out.programSha256, build }, cases: {} };
  const check = (c, name, pass, detail) => { const x = { case: c, check: name, outcome: pass === true ? 'PASS' : pass === false ? 'FAIL' : pass, detail }; out.checks.push(x); if (!o.record) console.log(x.outcome + ' ' + c + ' ' + name + (detail && x.outcome !== 'PASS' ? ' ' + JSON.stringify(detail) : '')); return x; };
  if (!o.record && expected.producedBy) check('suite', 'expected values exist', true, { expectedBuild: expected.producedBy.build, thisBuild: build });
  for (const c of suite.cases) {
    if (o.only && !o.only.includes(c.id)) continue;
    const dir = path.join(work, c.id); fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(HERE, c.spec), path.join(dir, 'spec.json'));
    for (const q of c.requests) fs.copyFileSync(path.join(HERE, 'specs', q.file), path.join(dir, q.file));
    const cr = { id: c.id, train: c.train, requests: [] }; out.cases.push(cr);
    const t = run(o, dir, ['spec.json', String(c.train.deals), String(c.train.threads), 'case.state', String(c.train.memMiB)], 900000);
    cr.trainExit = t.status; cr.trainMs = t.ms;
    if (t.status !== 0) { check(c.id, 'train', false, { exit: t.status, signal: t.signal, stderr: t.stderr.slice(0, 400), error: t.error }); continue; }
    let info = null; try { info = lastJson(t.stdout); } catch (e) { /* recorded below */ }
    const stateBytes = fs.readFileSync(path.join(dir, 'case.state'));
    const state = { sha256: sha(stateBytes), bytes: stateBytes.length, iterations: info && info.iterations, trainingDeals: info && info.trainingDeals, rows: info && info.rows, limitReached: info && info.limitReached };
    cr.state = state; cr.info = info ? { tableMiB: info.tableMiB, wallSeconds: info.wallSeconds, processPeakRssMiB: info.processPeakRssMiB, reservedTables: info.reservedTables || null } : null;
    const exp = expected && expected.cases[c.id];
    const recCase = { train: c.train, state, requests: {} };
    if (exp) check(c.id, 'state sha256', exp.state.sha256 === state.sha256, { expected: exp.state.sha256, actual: state.sha256 });
    else if (!o.record) check(c.id, 'state sha256', 'NOT RUN', 'no expected value');
    for (const q of c.requests) {
      const r = run(o, dir, [q.verb, 'spec.json', 'case.state', q.file, String(c.train.memMiB)], 900000);
      const rr = { file: q.file, verb: q.verb, label: q.label, exit: r.status, ms: r.ms }; cr.requests.push(rr);
      if (r.status !== 0) { rr.stderr = r.stderr.slice(0, 400); if (exp) check(c.id, q.file, false, { exit: r.status, stderr: rr.stderr }); recCase.requests[q.file] = { exit: r.status, stderr: rr.stderr }; continue; }
      const raw = r.stdout, lf = Buffer.from(raw.toString('binary').replace(/\r\n/g, '\n'), 'binary');
      const v = { rawSha256: sha(raw), lfSha256: sha(lf), crlf: raw.includes('\r\n') };
      if (q.verb === '--ev') { const j = lastJson(raw); v.status = j.status; v.evBits = j.hands.map((h) => h.evBits); }
      if (q.verb === '--gain') { const j = lastJson(raw); v.gainBits = j.seats.map((s) => s.gainBits); }
      Object.assign(rr, v); recCase.requests[q.file] = v;
      const e = exp && exp.requests[q.file];
      if (!e) { if (!o.record) check(c.id, q.file, 'NOT RUN', 'no expected value'); continue; }
      if (q.verb === '--node') {
        const outcome = e.rawSha256 === v.rawSha256 ? 'PASS' : e.rawSha256 === v.lfSha256 ? 'PASS (after CRLF->LF)' : 'FAIL';
        const x = check(c.id, q.file + ' node output sha256', outcome === 'FAIL' ? false : true, { expected: e.rawSha256, raw: v.rawSha256, afterCrlfToLf: v.lfSha256, crlf: v.crlf, comparedAs: outcome });
        x.comparedAs = outcome === 'FAIL' ? 'raw and after CRLF->LF' : outcome === 'PASS' ? 'raw bytes' : 'after CRLF->LF';
      } else if (q.verb === '--ev') {
        check(c.id, q.file + ' evBits', JSON.stringify(e.evBits) === JSON.stringify(v.evBits) && v.status === 'completed', { expectedStatus: e.status, status: v.status, same: JSON.stringify(e.evBits) === JSON.stringify(v.evBits) });
      } else if (q.verb === '--gain') {
        check(c.id, q.file + ' gainBits', JSON.stringify(e.gainBits) === JSON.stringify(v.gainBits), { expected: e.gainBits, actual: v.gainBits });
      }
    }
    rec.cases[c.id] = recCase;
    if (o.ranges) rangesChecks(o, c, dir, check);
    if (!o.keep) fs.rmSync(path.join(dir, 'case.state'), { force: true });
  }
  out.finished = new Date().toISOString();
  const counts = {}; for (const x of out.checks) counts[x.outcome] = (counts[x.outcome] || 0) + 1;
  const failed = out.checks.filter((x) => x.outcome === 'FAIL').length, notRun = out.checks.filter((x) => x.outcome === 'NOT RUN').length;
  out.summary = { checks: out.checks.length, counts, failed, notRun, allPass: !o.record && failed === 0 && notRun === 0 };
  if (o.record) { fs.writeFileSync(o.record, JSON.stringify(rec, null, 1) + '\n'); console.log('recorded ' + Object.keys(rec.cases).length + ' cases -> ' + o.record); }
  fs.writeFileSync(o.out, JSON.stringify(out, null, 1) + '\n');
  if (!o.keep && !o.work) fs.rmSync(work, { recursive: true, force: true });
  console.log(JSON.stringify(out.summary));
  return o.record ? (out.cases.every((c) => c.trainExit === 0 && c.requests.every((r) => r.exit === 0)) ? 0 : 1) : failed ? 1 : 0;
}

// --ranges: for each listed node, one --ranges call (all seats) and one --node call per seat; every reach must be the
// same number (both print %.17g), usesUniform == reachUsesUniform, blockedCount == blocked hands, node object bytes equal.
function extractObject(text, key) {
  const at = text.indexOf('"' + key + '":'); if (at < 0) return null;
  let i = text.indexOf('{', at), depth = 0, inStr = false;
  for (let j = i; j < text.length; j++) {
    const ch = text[j];
    if (inStr) { if (ch === '\\') j++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (!depth) return text.slice(i, j + 1); }
  }
  return null;
}
function rangesChecks(o, c, dir, check) {
  const all = JSON.parse(fs.readFileSync(path.join(HERE, 'ranges.json'), 'utf8')).cases.filter((x) => x.case === c.id);
  for (const rq of all) {
    const rf = 'ranges-' + rq.label.replace(/[^a-z0-9]+/gi, '-') + '.json';
    fs.writeFileSync(path.join(dir, rf), JSON.stringify(rq.request));
    const r = run(o, dir, ['--ranges', 'spec.json', 'case.state', rf, String(c.train.memMiB)], 900000);
    if (r.status !== 0) { check(c.id, 'ranges ' + rq.label, false, { exit: r.status, stderr: r.stderr.slice(0, 300) }); continue; }
    const text = r.stdout.toString('utf8'), j = JSON.parse(text);
    const seats = rq.request.seats || j.seats.map((s) => s.seat);
    let hands = 0, bad = [], uniform = 0, blocked = 0;
    const nodeBytes = extractObject(text, 'node');
    for (const s of j.seats) {
      const nf = 'node-' + rf.replace('.json', '') + '-' + s.seat + '.json';
      const body = { path: rq.request.path || [], rangeSeat: s.seat, offset: 0, limit: 1326 }; if (rq.request.board) body.board = rq.request.board;
      fs.writeFileSync(path.join(dir, nf), JSON.stringify(body));
      const n = run(o, dir, ['--node', 'spec.json', 'case.state', nf, String(c.train.memMiB)], 900000);
      if (n.status !== 0) { bad.push({ seat: s.seat, nodeExit: n.status }); continue; }
      const nt = n.stdout.toString('utf8'), nj = JSON.parse(nt);
      if (extractObject(nt, 'node') !== nodeBytes) bad.push({ seat: s.seat, what: 'node object bytes differ' });
      const items = nj.hands.items;
      if (items.length !== s.total || s.reach.length !== s.total) bad.push({ seat: s.seat, what: 'count', items: items.length, total: s.total });
      const uni = []; let blk = 0;
      for (const it of items) {
        hands++; if (it.reachUsesUniform) uni.push(it.i); if (it.blocked) blk++;
        if (!(Object.is(it.reach, s.reach[it.i]))) bad.push({ seat: s.seat, i: it.i, node: it.reach, ranges: s.reach[it.i] });
      }
      if (JSON.stringify(uni) !== JSON.stringify(s.usesUniform)) bad.push({ seat: s.seat, what: 'usesUniform', node: uni.length, ranges: s.usesUniform.length });
      if (blk !== s.blockedCount) bad.push({ seat: s.seat, what: 'blockedCount', node: blk, ranges: s.blockedCount });
      let mass = 0, um = 0; for (let i = 0; i < s.reach.length; i++) { mass += s.reach[i]; if (s.usesUniform.includes(i)) um += s.reach[i]; }
      if (!(Math.abs(mass - s.mass) <= 1e-12 * Math.max(1, mass))) bad.push({ seat: s.seat, what: 'mass', sum: mass, reported: s.mass });
      uniform += s.usesUniform.length; blocked += s.blockedCount;
    }
    check(c.id, 'ranges ' + rq.label, bad.length === 0, { seats, hands, usesUniformHands: uniform, blockedHands: blocked, mismatches: bad.slice(0, 5), expectUniform: rq.expectUniform || false, expectBlocked: rq.expectBlocked || false,
      uniformAsExpected: rq.expectUniform ? uniform > 0 : true, blockedAsExpected: rq.expectBlocked ? blocked > 0 : true });
    if (rq.expectUniform && !(uniform > 0)) check(c.id, 'ranges ' + rq.label + ' has uniform fallbacks', false, { uniform });
    if (rq.expectBlocked && !(blocked > 0)) check(c.id, 'ranges ' + rq.label + ' has blocked hands', false, { blocked });
  }
}

process.exitCode = main(process.argv.slice(2));
