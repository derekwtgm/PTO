'use strict';
// EightMax 5.24: the cap of 1,536 MiB on the automatic choice of rbes is removed (the 5.23 memory measurement on the
// user's PC), and the release carries a Defender allow tool. The rules are those of release-5.24/plan-5.24.json
// (T1 to T6), written before the code.
//   EM_TEST_OLD523_SRC=<the source folder of release 5.23>  enables the comparisons with 5.23 (T2 to T4).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const EM = require('../tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const old523 = process.env.EM_TEST_OLD523_SRC, oldSkip = !(old523 && fs.existsSync(path.join(old523, 'web/lib_wide.js'))) && 'EM_TEST_OLD523_SRC (the 5.23 source folder) is not set';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em524-'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// the configurations of the 5.22 trainer test (tests/v522.test.js), as data, for both releases
const BASE = { players: 2, engine: 'native', privateMode: 'sampled', abstraction: 'exact', traversal: 'external', board: 'Ks8d5h2c', common: 10, stacks: [20, 20], ranges: ['random', 'random'],
  streets: { turn: { bets: '50', raises: '', maxBets: 1 }, river: { bets: '50', raises: '', maxBets: 1 } } };
const CASES = [
  ['all conditions', {}], ['A1 JavaScript engine', { engine: null }], ['A2 full traversal', { traversal: 'full' }],
  ['A2 enumeration', { privateMode: 'exact', ranges: ['AhAd,KsKd', 'QhQd,JsJd'] }], ['A3 Detailed groups', { abstraction: 'detailed' }],
  ['A3 Ranked groups', { abstraction: 'ranked' }], ['A3 Compact groups', { abstraction: 'compact' }],
  ['A4 flop start', { board: 'Ks8d5h', streets: { flop: { bets: '50', raises: '', maxBets: 1 }, turn: { bets: '50', raises: '', maxBets: 1 }, river: { bets: '50', raises: '', maxBets: 1 } } }],
  ['A6 DCFR', { weighting: 'dcfr' }], ['A6 terminal baseline', { terminalBaseline: true }], ['A6 own-hand enumeration', { ownHandEnumeration: true }],
  ['A6 exploration', { opponentExploration: 0.2 }], ['A7 9 hands', { ranges: ['AhAd,AhAc,AdAc,AsAh,AsAd,AsAc,KhKd,KhKc,KdKc', 'random'] }],
  ['A7 both 9 hands', { ranges: ['AhAd,AhAc,AdAc,AsAh,AsAd,AsAc,KhKd,KhKc,KdKc', 'QhQd,QhQc,QdQc,QsQh,QsQd,QsQc,JhJd,JhJc,JdJc'] }]];
const BUDGETS = [112, 1024, 1536, 1537, 2048];
const TRAINERS = ['auto', 'rbes', 'default', undefined];
// one script, run against either source folder: every configuration, budget and trainer setting -> the choice, the spec
const MATRIX = `
const path = require('path'), crypto = require('crypto'), src = process.argv[1], input = JSON.parse(process.argv[2]);
const EM = require(path.join(src, 'tools/loadlib.js')); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require(path.join(src, 'web', l));
const out = {};
for (const [name, change] of input.cases) for (const b of input.budgets) for (const t of input.trainers) {
  const cfg = { ...input.base, ...change, strategyBudgetMiB: b, ...(t === null ? {} : { trainer: t }) }; if (change.engine === null) delete cfg.engine;   // the JavaScript engine: no engine key (null survives JSON)
  let r; try { const g = EM.MultiwayGame(cfg), c = g.trainerChoice; let spec = null; try { spec = JSON.stringify(g.nativeSpec()); } catch (e) { spec = 'none: ' + e.message; }
    r = { trainer: c.trainer, how: c.how, reason: c.reason, notes: c.notes, spec: crypto.createHash('sha256').update(spec).digest('hex'), resolved: g.resolvedConfig ? JSON.stringify(g.resolvedConfig) : null, hostId: g.trainerChoice.trainer === 'rbes' && spec.startsWith('{') ? EM.hostStudyId(JSON.parse(spec).studyId, EM.RBES_ID) : null };
  } catch (e) { r = { error: e.message }; }
  out[name + ' | ' + b + ' | ' + t] = r;
}
process.stdout.write(JSON.stringify(out));`;
const matrix = (dir) => { const r = cp.spawnSync(process.execPath, ['-e', MATRIX, path.join(dir), JSON.stringify({ base: BASE, cases: CASES, budgets: BUDGETS, trainers: TRAINERS.map(t => t === undefined ? null : t) })], { encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
const choose = (cfg) => EM.MultiwayGame(cfg).trainerChoice;

test('5.24 T1: Automatic with every condition met chooses rbes at every budget up to 2,048 MiB; a failing condition keeps the default for its reason', () => {
  assert.equal(EM.RBES_AUTO_MAX_BUDGET_MIB, 2048);
  for (const b of BUDGETS) { const c = choose({ ...BASE, strategyBudgetMiB: b, trainer: 'auto' }); assert.equal(c.trainer, 'rbes', b + ' MiB'); assert.equal(c.how, 'automatic'); assert.ok(!/strategy budget/.test(c.notes.join(' ')), b + ': no budget note'); }
  for (const [name, change, why] of [['A3', { abstraction: 'detailed' }, /Detailed hand groups/], ['A6', { weighting: 'dcfr' }, /DCFR/], ['A2', { traversal: 'full' }, /external sampling/]]) {
    const c = choose({ ...BASE, ...change, strategyBudgetMiB: 2048, trainer: 'auto' }); assert.equal(c.trainer, 'default', name); assert.match(c.reason, why, name);
    assert.ok(!/strategy budget/.test(c.reason + c.notes.join(' ')), name + ': the budget is no longer a reason at 2,048 MiB');
  }
  // the condition itself is kept for budgets above 2,048 MiB, which the page does not allow (the native budget limit)
  assert.throws(() => choose({ ...BASE, strategyBudgetMiB: 2049, trainer: 'auto' }), /Strategy budget must be between 1 and 2048 MiB/);
  assert.match(EM.chooseTrainer({ trainer: 'auto' }, { native: true, sampled: true, external: true, abstraction: 'exact', boardLength: 4, maxHands: 100, budgetMiB: 4096 }).reason, /above 2048 MiB, the largest budget at which the peak memory of rbes was measured/);
});

test('5.24 T2: against 5.23, every configuration, budget and trainer setting gives the same choice and spec, except Automatic above 1,536 MiB where 5.23 had only the cap against rbes', { skip: oldSkip }, () => {
  const a = matrix(old523), b = matrix(src); let same = 0, changed = 0; const changedKeys = [];
  assert.deepEqual(Object.keys(b), Object.keys(a));
  for (const k of Object.keys(a)) {
    const [, budget, trainer] = k.split(' | '), x = a[k], y = b[k];
    const onlyCap = x.trainer === 'default' && x.how === 'automatic' && /above 1536 MiB/.test(x.reason) && Number(budget) > 1536 && trainer === 'auto';
    if (onlyCap) { assert.equal(y.trainer, 'rbes', k); assert.equal(y.how, 'automatic', k); changed++; changedKeys.push(k); continue; }
    // the text of the budget condition changed (5.24 names the measurement), nothing else
    const strip = (o) => ({ ...o, notes: (o.notes || []).filter(n => !/strategy budget/.test(n)), reason: /strategy budget/.test(o.reason || '') ? 'budget' : o.reason, resolved: o.resolved && o.resolved.replace(/"notes":\[[^\]]*\]/g, '').replace(/"reason":"[^"]*strategy budget[^"]*"/g, '') });
    assert.deepEqual(strip(y), strip(x), k); same++;
  }
  // the cases where only the cap kept the default: 'all conditions' and 'A7 9 hands' at 1,537 and 2,048 MiB
  assert.equal(changed, 4, 'changed: ' + changedKeys.join('; ')); assert.equal(same + changed, CASES.length * BUDGETS.length * TRAINERS.length);
});

test('5.24 T3 and T4: a study saved by 5.23 keeps its trainer; the rbes spec at 2,048 MiB is the 5.23 rbes spec (bytes and host identifier)', { skip: oldSkip }, () => {
  const a = matrix(old523), b = matrix(src);
  // T3: 5.23 saved an Automatic study at 2,048 MiB with the default trainer; opened in 5.24 it keeps the default trainer
  const saved = JSON.parse(a['all conditions | 2048 | auto'].resolved); assert.equal(saved.trainer, 'default'); assert.equal(saved.trainerChoice.how, 'automatic');
  const g = EM.MultiwayGame(saved); assert.equal(g.trainerChoice.trainer, 'default'); assert.equal(g.trainerChoice.kept, true, 'kept from the saved study');
  assert.equal(sha(JSON.stringify(g.nativeSpec())), a['all conditions | 2048 | auto'].spec, 'the spec (and so the study identifier and the states) of 5.23');
  // ... and one saved with rbes at 1,024 MiB keeps rbes
  const savedR = JSON.parse(a['all conditions | 1024 | auto'].resolved); assert.equal(savedR.trainer, 'rbes');
  const gr = EM.MultiwayGame(savedR); assert.equal(gr.trainerChoice.trainer, 'rbes'); assert.equal(sha(JSON.stringify(gr.nativeSpec())), a['all conditions | 1024 | auto'].spec);
  // T4: 5.24's Automatic rbes at 2,048 MiB has the bytes and the host identifier of 5.23's explicit rbes at 2,048 MiB
  assert.equal(b['all conditions | 2048 | auto'].spec, a['all conditions | 2048 | rbes'].spec); assert.equal(b['all conditions | 2048 | auto'].hostId, a['all conditions | 2048 | rbes'].hostId);
  assert.ok(b['all conditions | 2048 | auto'].hostId);
});

test('5.24 T4 (Windows reference): the page makes the 5.23 rbes spec for the Automatic eight-player Turn study at 2,048 MiB, and data524.json holds the Linux state', () => {
  const build = require('./native_build'), cli = build.cli();
  if (!cli.cli) return;   // the spec half is checked by windows524_data.js too; without mwcli it cannot run
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/windows524_data.js'), root, cli.cli, '--check'], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /every spec and every state identical/);
});

const pwsh = ['pwsh', 'powershell'].find(p => !cp.spawnSync(p, ['-NoProfile', '-Command', 'exit 0']).error);
test('5.24 T5: the Defender tool checks the four programs against SHA256SUMS.txt and removes an exclusion that does not match', { skip: !pwsh && 'no PowerShell' }, () => {
  const ps1 = path.join(src, 'tools/allow_defender524.ps1'), d = tmp(), progs = ['EightMax.exe', 'mwcli.exe', 'eqtime.exe', 'gpustress.exe'];
  assert.ok(![...fs.readFileSync(ps1)].some(c => c > 127), 'ASCII');
  assert.ok(!/[0-9a-f]{64}/.test(fs.readFileSync(ps1, 'utf8')), 'no checksum is written into the script');
  const write = () => { fs.writeFileSync(path.join(d, 'SHA256SUMS.txt'), progs.map(p => { fs.writeFileSync(path.join(d, p), 'program ' + p); return sha(Buffer.from('program ' + p)) + '  ' + p; }).join('\n') + '\n'); };
  const STUB = "$global:log = @(); function Add-MpPreference { param($ExclusionPath) $global:log += ('add ' + (Split-Path -Leaf $ExclusionPath)) }; function Remove-MpPreference { param($ExclusionPath) $global:log += ('remove ' + (Split-Path -Leaf $ExclusionPath)) }; function Get-MpThreatDetection { @() }; ";
  const run = (args, stub) => cp.spawnSync(pwsh, ['-NoProfile', '-Command', (stub ? STUB : '') + "& '" + ps1 + "' " + args + "; $c = $LASTEXITCODE; if ($global:log) { 'LOG ' + ($global:log -join ',') }; exit $c"], { encoding: 'utf8', env: { ...process.env, ProgramFiles: d } });
  write();
  { // where ProgramFiles is not set (PowerShell outside Windows: the packaging check and the Linux run of the section)
    const env = { ...process.env }; delete env.ProgramFiles;
    const r0 = cp.spawnSync(pwsh, ['-NoProfile', '-File', ps1, '-CheckOnly', '-Root', d], { encoding: 'utf8', env });
    assert.equal(r0.status, 0, r0.stdout + r0.stderr); assert.match(r0.stdout, /4 of 4 programs match SHA256SUMS.txt/);
  }
  let r = run("-CheckOnly -Root '" + d + "'"); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /4 of 4 programs match SHA256SUMS.txt/); assert.match(r.stdout, /nothing is changed/);
  r = run("-Root '" + d + "'", true); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /LOG add EightMax.exe,add mwcli.exe,add eqtime.exe,add gpustress.exe/);
  fs.writeFileSync(path.join(d, 'eqtime.exe'), 'something else');
  r = run("-Root '" + d + "'", true); assert.equal(r.status, 3, r.stdout); assert.match(r.stdout, /eqtime.exe: does NOT match/); assert.match(r.stdout, /remove eqtime.exe/); assert.match(r.stdout, /3 of 4/);
  fs.rmSync(path.join(d, 'eqtime.exe'));
  r = run("-Root '" + d + "'", true); assert.equal(r.status, 2, r.stdout); assert.match(r.stdout, /eqtime.exe: missing; restoring/); assert.match(r.stdout, /eqtime.exe: MISSING/);
  r = run("-CheckOnly -Root '" + d + "'"); assert.equal(r.status, 2, r.stdout);
  fs.rmSync(path.join(d, 'SHA256SUMS.txt')); r = run("-CheckOnly -Root '" + d + "'"); assert.equal(r.status, 4, r.stdout); assert.match(r.stdout, /SHA256SUMS.txt is not in/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.24 T5/T6: the launchers and the validation script are those make_script524.py writes; the Defender launcher runs the tool as administrator', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'source/tools'), { recursive: true });
  fs.copyFileSync(path.join(src, 'tools/validate_windows523.ps1'), path.join(d, 'source/tools/validate_windows523.ps1'));
  fs.copyFileSync(path.join(root, 'Run 5.11 to 5.23 validation.bat'), path.join(d, 'Run 5.11 to 5.23 validation.bat'));
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script524.py'), d], { encoding: 'utf8' });
  if (r.error) return; assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows524.ps1', 'Run 5.11 to 5.24 validation.bat', 'Allow EightMax programs in Defender.bat'])
    assert.ok(fs.readFileSync(path.join(d, f)).equals(fs.readFileSync(path.join(root, f))), f + ' is the generated file');
  const bat = fs.readFileSync(path.join(root, 'Allow EightMax programs in Defender.bat'), 'latin1');
  assert.ok(!/[^\r]\n/.test(bat), 'CRLF'); assert.ok(bat.includes('-Verb RunAs') && bat.includes('source\\tools\\allow_defender524.ps1'));
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows524.ps1'), 'utf8');
  assert.equal((ps.match(/^Run-Section '/gm) || []).length, 40); assert.equal((ps.match(/^Plan '5\.24' /gm) || []).length, 3);
  assert.ok(ps.includes("$Release = '5.24'") && ps.includes('allow_defender524.ps1') && ps.includes('EM.RBES_AUTO_MAX_BUDGET_MIB=2048;'));
  // amendment 1: the 5.23 measurement scripts accept 5.24 and still check the build of BUILD-INFO.json
  const common = fs.readFileSync(path.join(src, 'tools/kit523/common.ps1'), 'utf8');
  assert.ok(common.includes("-ne '5.23' -and [string]$Info.version -ne '5.24'") && common.includes('EightMaxBuild=$Build'));   // 5.25 (amendment 3) adds 5.25 after these
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.24 the plan ships with the release and the version is 5.24 or later', () => {
  assert.ok(['5.24', '5.25', '5.26', '5.27', '5.28', '5.29', '5.30', '5.31', '5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.25: the version is 5.25
  const plan = JSON.parse(fs.readFileSync(path.join(src, 'tools/plan-5.24.json'), 'utf8'));
  for (const k of ['general', 'inputs', 'changes', 'unchanged', 'B0', 'new tests (decide the release)', 'amendment 1']) assert.ok(plan[k], k);
  assert.match(plan.inputs.M1, /the 1,536 MiB cap is removed/);
});
