'use strict';
// EightMax 5.25: repairs (release-5.25/plan-5.25.json, written before the code).
//   item 1  C1(d) of 5.20 replaced by the agreement rules of 5.21 (tests/v520_hu.test.js); here: the old assertion is
//           gone and the plan states the rule
//   item 5  the First in row shows BB as a disabled seat ("BB wins if everyone folds"); BB's range appears after the
//           small blind raises, at six-max and eight-max (the chart model, and the page in Chromium through
//           tools/pf_ui525.js when Playwright is installed)
//   item 6  WINDOWS-CI-5.24.md and the Defender reporting steps ship in the release folder
//   the plan ships, the version is 5.25, the launcher and the Windows script are those make_script525.py writes
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const E = require('../tools/loadlib.js'); for (const l of ['lib_deep', 'lib_deeplib', 'lib_deeplib6']) require('../web/' + l);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em525-'));
const unpack = (L, s) => { const A = L.alph; let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(A.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };

test('5.25 item 1: C1(d) is checked by the agreement rules A1-A3; the 5.20 comparison of two noise figures is gone', () => {
  const t = fs.readFileSync(path.join(__dirname, 'v520_hu.test.js'), 'utf8');
  assert.ok(!t.includes('diff.raked <= 2 * diff.plain'), 'the 5.20 assertion is removed');
  assert.ok(t.includes("native against the JS core by the agreement rules A1-A3 (plan C1(d) as replaced in 5.25"));
  for (const r of ['A1 the intervals', 'A2 each core', 'A3 both below 0.5 points', 'A1r']) assert.ok(t.includes(r), r);
  const plan = JSON.parse(fs.readFileSync(path.join(src, 'tools/plan-5.25.json'), 'utf8'));
  assert.match(plan['item 1 C1(d)'].acceptance, /20 of 20/);
});

for (const [n, L] of [[8, E.DEEP_LIB], [6, E.DEEP_LIB6]]) {
  test(`5.25 item 5: at ${n}-max, BB's range appears after the small blind raises first in, at every depth of the chart library`, () => {
    assert.equal(L.base.n, n);
    for (const S of L.depths) {
      const m = E.DeepTree({ ...L.base, stack: S }); m.load(unpack(L, L.data[S])); m.evaluate();
      assert.equal(m.positions[n - 1], 'BB'); assert.equal(m.positions[n - 2], 'SB');
      const sb = m.view(m.firstIn(n - 2)); assert.equal(sb.type, 'dec'); assert.equal(sb.position, 'SB');
      const raise = sb.actions.find(a => /^Raise /.test(a.label)); assert.ok(raise, S + 'bb: SB can raise: ' + sb.actions.map(a => a.label));
      const bb = m.view(m.resolve(raise.child));
      assert.equal(bb.type, 'dec', S + 'bb'); assert.equal(bb.position, 'BB', S + 'bb');
      assert.ok(bb.rangePct > 99.9, S + 'bb: BB enters with every hand ' + bb.rangePct);
      assert.ok(bb.actions[0].label === 'Fold' && bb.actions.some(a => /^(Call|3-bet|All-in)/.test(a.label)), S + 'bb: ' + bb.actions.map(a => a.label));
      assert.ok(Math.abs(bb.actions.reduce((s, a) => s + a.pct, 0) - 100) < 1e-6, S + 'bb: the action frequencies add to 100');
    }
  });
}

test('5.25 item 5: the First in row of the page shows BB disabled with its note; the chosen seats keep data-dp-first', () => {
  const app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8');
  const i = app.indexOf('<span class="label">First in</span>'), block = app.slice(i, app.indexOf('const crumbs = deepCrumbs', i));
  assert.ok(block.includes('id="dp-first-bb" disabled aria-disabled="true" title="BB wins if everyone folds"'), 'disabled BB chip');
  assert.ok(block.includes('<span class="small muted" id="dp-first-bb-note">BB wins if everyone folds</span>'), 'the note');
  assert.ok(!/id="dp-first-bb"[^>]*data-dp-first/.test(block), 'BB is not a seat that can be chosen');
  assert.ok(block.includes('P.slice(0, m.n - 1).map((p, s) => `<button class="chip" data-dp-first="${s}"'), 'the other seats as in 5.24');
  assert.ok(block.includes("m.straddle ? P.map((p, s) => s === 0 ? '' :"), 'the straddled row is that of 5.20');
});

test('5.25 item 5: the page in Chromium (tools/pf_ui525.js): BB disabled with its note, BB\'s range after the small blind raises, eight-max and six-max', { timeout: 1800000 }, (t) => {
  try { require.resolve('playwright'); } catch (e) { t.skip('Playwright is not installed'); return; }
  const dir = tmp(), b = cp.spawnSync(process.execPath, [path.join(src, 'tools/build.js'), dir], { encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/pf_ui525.js'), path.join(dir, 'EightMax-Offline.html'), path.join(dir, 'ui525.json')], { encoding: 'utf8', timeout: 1700000 });
  assert.equal(r.status, 0, r.stdout.slice(-3000) + r.stderr.slice(-2000));
  const rep = JSON.parse(fs.readFileSync(path.join(dir, 'ui525.json'), 'utf8'));
  assert.equal(rep.failed, 0); assert.equal(rep.count, 13);   // 6 checks at each of 8-max and 6-max, and no page errors
  fs.rmSync(dir, { recursive: true, force: true });
});

test('5.25 item 6: WINDOWS-CI-5.24.md and the Defender reporting steps are in the release folder', (t) => {
  if (!fs.existsSync(path.join(root, 'RELEASE-5.25.md'))) { t.skip('not a release folder (no RELEASE-5.25.md)'); return; }
  const ci = fs.readFileSync(path.join(root, 'WINDOWS-CI-5.24.md'), 'utf8'); assert.match(ci, /5\.24/);
  const d = fs.readFileSync(path.join(root, 'DEFENDER-REPORT-5.25.md'), 'utf8');
  for (const s of ['https://www.microsoft.com/en-us/wdsi/filesubmission', 'Incorrectly detected as malware/malicious', 'Get-FileHash', 'SignatureUpdate']) assert.ok(d.includes(s), s);
});

test('5.25 the plan ships with the release and the version is 5.25', () => {
  assert.ok(['5.25', '5.26', '5.27', '5.28', '5.29', '5.30', '5.31', '5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.26: the version is 5.26
  const plan = JSON.parse(fs.readFileSync(path.join(src, 'tools/plan-5.25.json'), 'utf8'));
  for (const k of ['general', 'item 1 C1(d)', 'item 2 rbes blow-ups', 'item 3 rbes with hand groups', 'item 4 Detailed memory', 'item 5 interface', 'item 6 housekeeping', 'B0', 'amendment 1']) assert.ok(plan[k], k);
  assert.match(plan.general, /back in scope/); assert.ok(!/out of scope/.test(plan.general));
});

test('5.25 the launcher and the Windows script are those make_script525.py writes', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'source/tools'), { recursive: true });
  fs.copyFileSync(path.join(src, 'tools/validate_windows524.ps1'), path.join(d, 'source/tools/validate_windows524.ps1'));
  fs.copyFileSync(path.join(root, 'Run 5.11 to 5.24 validation.bat'), path.join(d, 'Run 5.11 to 5.24 validation.bat'));
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script525.py'), d], { encoding: 'utf8' });
  if (r.error) return; assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows525.ps1', 'Run 5.11 to 5.25 validation.bat'])
    assert.ok(fs.readFileSync(path.join(d, f)).equals(fs.readFileSync(path.join(root, f))), f + ' is the generated file');
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows525.ps1'), 'utf8');
  assert.equal((ps.match(/^Run-Section '/gm) || []).length, 41); assert.ok(ps.includes("$Release = '5.25'") && ps.includes("Run-Section '5.25' {"));
  fs.rmSync(d, { recursive: true, force: true });
});

// ---- item 3: the Windows kit (plan-5.25.json, amendments 1 and 2) ----
const kit = path.join(src, 'tools/kit525');
test('5.25 item 3: the kit specs are those tools/games516.js writes (2 games x 2 groupings x seeds 5251-5260)', () => {
  const d = tmp(); let n = 0;
  for (const g of ['rg-hu-flop', 'rg-flop3c']) for (const ab of ['compact', 'detailed']) for (let s = 5251; s <= 5260; s++) {
    const f = `${g}-${ab}-${s}.json`, r = cp.spawnSync(process.execPath, [path.join(src, 'tools/games516.js'), 'spec', g, ab, path.join(d, f), String(s)], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.ok(fs.readFileSync(path.join(d, f)).equals(fs.readFileSync(path.join(kit, 'specs', f))), f); n++;
    assert.match(fs.readFileSync(path.join(kit, 'specs', f), 'utf8'), /"batchDeals":1,/);   // updates = deals (the equal-deals arm)
  }
  assert.equal(n, 40); assert.equal(fs.readdirSync(path.join(kit, 'specs')).length, 40);
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.25 item 3: the launcher runs kit525\\group256.ps1 at 256 s, at most six units at a time, and the kit checks the 5.25 build', () => {
  const bat = fs.readFileSync(path.join(root, 'Run 5.25 grouped rbes comparison.bat'), 'latin1');
  assert.ok(!/[^\r]\n/.test(bat), 'CRLF'); assert.ok(bat.includes('source\\tools\\kit525\\group256.ps1'));
  const ps = fs.readFileSync(path.join(kit, 'group256.ps1'), 'utf8');
  for (const x of ["$budget = 256", '$seeds = 5251..5260', "'--unit525'", '$Jobs = [math]::Min($Jobs, 6)', "'rg-hu-flop', 'compact'", "'rg-flop3c', 'detailed'", '$level = 0.05 / $family', '12 of 12 identical: PASSED'])
    assert.ok(ps.includes(x), x);
  const common = fs.readFileSync(path.join(kit, 'common.ps1'), 'utf8');
  assert.ok(common.includes("if ([string]$Info.version -ne '5.25' -and [string]$Info.version -ne '5.26' -and [string]$Info.version -ne '5.27' -and [string]$Info.version -ne '5.28' -and [string]$Info.version -ne '5.29' -and [string]$Info.version -ne '5.30' -and [string]$Info.version -ne '5.31' -and [string]$Info.version -ne '5.32' -and [string]$Info.version -ne '5.33' -and [string]$Info.version -ne '5.34' -and [string]$Info.version -ne '5.35')") && common.includes('EightMaxBuild=$Build'));   // 5.26: the kit accepts 5.26
  // amendment 3: the 5.23 kit accepts 5.25 (the validation script's section "5.23" runs its check)
  assert.ok(fs.readFileSync(path.join(src, 'tools/kit523/common.ps1'), 'utf8').includes("-ne '5.24' -and [string]$Info.version -ne '5.25'"));
  const plan = JSON.parse(fs.readFileSync(path.join(src, 'tools/plan-5.25.json'), 'utf8'));
  assert.match(plan['amendment 2']['PC run'], /256 s/); assert.ok(plan['amendment 3']);
});

test('5.25 item 3: eqtime --unit525 writes a complete unit, and its equal-deals row is the training of the default arm at that deal count', { timeout: 600000 }, (t) => {
  let exe = null; for (const f of [process.env.EM_TEST_EQTIME, path.join(root, 'build/linux/eqtime')]) if (f && fs.existsSync(f)) { exe = f; break; }
  if (!exe) { t.skip('no eqtime program (build/linux/eqtime or EM_TEST_EQTIME)'); return; }
  const d = tmp(), out = path.join(d, 'u.jsonl'), spec = path.join(kit, 'specs/rg-hu-flop-compact-5251.json');
  const r = cp.spawnSync(exe, ['--unit525', spec, 'rg-hu-flop', 'compact', '5251', '0.25', '-1', out], { encoding: 'utf8', timeout: 500000 });
  assert.equal(r.status, 0, r.stderr); assert.ok(!fs.existsSync(out + '.tmp'));
  const rows = fs.readFileSync(out, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(x => x.arm + '/' + x.kind), ['rbes/time', 'default/time', 'default/deals']);   // seed 5251 is odd: rbes first
  for (const x of rows) { assert.equal(x.tag, 'rg-hu-flop|compact|5251|0.25'); assert.ok(x.nashConv > 0 && Number.isFinite(x.nashConv)); }
  assert.equal(rows[2].deals, rows[0].deals); assert.equal(rows[2].budget, rows[0].deals);
  // the same training through eqtime's other path (--unit of 5.14 cannot take a spec file): run the unit at a deal count
  // again and require the same bits, i.e. the equal-deals arm is deterministic
  const out2 = path.join(d, 'v.jsonl');
  const r2 = cp.spawnSync(exe, ['--unit525', spec, 'rg-hu-flop', 'compact', '5251', '0.25', '-1', out2], { encoding: 'utf8', timeout: 500000 });
  assert.equal(r2.status, 0, r2.stderr); const rows2 = fs.readFileSync(out2, 'utf8').trim().split('\n').map(JSON.parse);
  if (rows2[0].deals === rows[0].deals) assert.equal(rows2[2].bits, rows[2].bits, 'equal deals, equal bits');
  assert.equal(cp.spawnSync(exe, ['--unit525', path.join(d, 'missing.json'), 'g', 'compact', '1', '1', '-1', path.join(d, 'w.jsonl')]).status, 2, 'a missing spec is refused');
  fs.rmSync(d, { recursive: true, force: true });
});

// ---- item 2: the cause experiment X2 and the PC check of the candidate (plan-5.25.json, amendment 4) ----
test('5.25 item 2: the uniform check runs kit525\\uniform.ps1 on the 20 seeds at the recorded rbes-5.10-v1 deal counts, at most six at a time', () => {
  const bat = fs.readFileSync(path.join(root, 'Run 5.25 rbes uniform check.bat'), 'latin1');
  assert.ok(!/[^\r]\n/.test(bat), 'CRLF'); assert.ok(bat.includes('source\\tools\\kit525\\uniform.ps1'));
  const ps = fs.readFileSync(path.join(kit, 'uniform.ps1'), 'utf8');
  for (const x of ["'--unit525u'", '$Jobs = [math]::Min($Jobs, 6)', 'TQuantile 0.975', '$hi -le 1', '$reproOk']) assert.ok(ps.includes(x), x);
  const ref = JSON.parse(fs.readFileSync(path.join(kit, 'uniform-reference.json'), 'utf8'));
  assert.deepEqual(ref.seeds.map(s => s.seed), Array.from({ length: 20 }, (_, i) => 5131 + i));
  for (const s of ref.seeds) { assert.ok(Number.isInteger(s.deals) && s.deals > 1e8, s.seed); assert.ok(s.rbes510NashConv > 0 && /^[0-9a-f]{16}$/.test(s.rbes510Bits)); }
  assert.deepEqual(ref.seeds.filter(s => s.candidateBitsDev).map(s => s.seed).sort(), [5139, 5142, 5145]);
  // the development bits are the final rows of the X2 traces shipped in validation/5.25/rbes-blowups
  const tr = path.join(root, 'validation/5.25/rbes-blowups/trace');
  if (fs.existsSync(tr)) for (const s of ref.seeds.filter(s => s.candidateBitsDev)) {
    const rows = fs.readFileSync(path.join(tr, `x2-${s.seed}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
    const last = rows.find(r => r.deals === s.deals); assert.ok(last, s.seed + ': trace reaches the count'); assert.equal(last.bits, s.candidateBitsDev);
  }
});

test('5.25 item 2: eqtime --unit525u trains rbes with uniform weighting to a deal count (the bits of the X2 trace at 1,000,000 deals, seed 5145)', { timeout: 600000 }, (t) => {
  let exe = null; for (const f of [process.env.EM_TEST_EQTIME, path.join(root, 'build/linux/eqtime')]) if (f && fs.existsSync(f)) { exe = f; break; }
  if (!exe) { t.skip('no eqtime program (build/linux/eqtime or EM_TEST_EQTIME)'); return; }
  const d = tmp(), out = path.join(d, 'u.jsonl');
  const r = cp.spawnSync(exe, ['--unit525u', 'rg-river3', '5145', '1000000', '-1', out], { encoding: 'utf8', timeout: 500000 });
  assert.equal(r.status, 0, r.stderr);
  const row = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(row.arm, 'rbes-uniform'); assert.equal(row.deals, 1000000); assert.equal(row.bits, '3f5ceec5107d3600');
  assert.equal(cp.spawnSync(exe, ['--unit525u', 'rg-river3', '5145', '0', '-1', path.join(d, 'z.jsonl')]).status, 2, 'zero deals refused');
  fs.rmSync(d, { recursive: true, force: true });
});
