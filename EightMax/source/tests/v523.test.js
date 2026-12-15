'use strict';
// EightMax 5.23: mwcli --memory523 (the engine on the path of the desktop application) and the two measurements of
// plan-5.23.json that ship with the release (source/tools/kit523). The rules are those of release-5.23/plan-5.23.json
// ("5.23 build", B amendment 3), written before the code.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const build = require('./native_build');
const src = path.join(__dirname, '..'), root = path.join(src, '..'), kit = path.join(src, 'tools/kit523');
const cli = build.cli(), skip = !cli.cli && (cli.why || 'mwcli unavailable');
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em523-'));
const STUDIES = ['turn8-all-default', 'turn8-all-rbes', 'river8-all-default', 'river8-all-rbes'];
const mw = (args, env = {}) => cp.spawnSync(cli.cli, args, { encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, ...env } });
// 5.36 (TEST-EXPECTATION-CHANGES-5.36.md): these studies stop at their 48 MiB budget. 5.36's reserved tables need no
// old + new copy to grow, so it trains further before the stop; the recorded states of 5.23 are those of the vector
// tables, which EIGHTMAX_RESERVED_TABLES=0 selects. They are checked byte for byte in that mode, as before, and the
// default mode must stop at the budget no earlier, with the state of an unstopped run of the same number of updates,
// and with --monitor writing its state.
const VECTOR = { EIGHTMAX_RESERVED_TABLES: '0' };
const dataFile = path.join(root, 'validation/5.23/windows/data523.json');

test('5.23 G1: --memory523 saves the recorded state of each study of measurement B and the final checkpoint of --monitor', { skip }, () => {
  const data = JSON.parse(fs.readFileSync(dataFile, 'utf8')), d = tmp();
  for (const k of STUDIES) for (const env of [VECTOR, {}]) {
    const tag = env.EIGHTMAX_RESERVED_TABLES ? '-vector' : '';
    const spec = path.join(kit, 'specs', k + '.json'), st = path.join(d, k + tag + '.state'), res = path.join(d, k + tag + '.json'), mon = path.join(d, 'mon-' + k + tag);
    let r = mw(['--memory523', spec, res, 'memory=48', 'threads=1', 'seconds=3600', 'save=' + st], env); assert.equal(r.status, 0, r.stderr);
    const j = JSON.parse(fs.readFileSync(res, 'utf8'));
    if (tag) { assert.equal(sha(st), data.states[k].sha256, k + ': the recorded state'); assert.equal(j.updates, data.states[k].updates); }
    else {
      assert.ok(j.updates >= data.states[k].updates, k + ': reserved tables stop no earlier (' + j.updates + ')');
      // the allowed difference (design m65 2.1): the stopped state is the state of a run of the same number of updates
      // that the budget does not stop (vector tables, 1024 MiB)
      const st2 = path.join(d, k + '-same.state'), res2 = path.join(d, k + '-same.json');
      const r2 = mw(['--memory523', spec, res2, 'memory=1024', 'threads=1', 'seconds=3600', 'updates=' + j.updates, 'save=' + st2], VECTOR); assert.equal(r2.status, 0, r2.stderr);
      const j2 = JSON.parse(fs.readFileSync(res2, 'utf8'));
      assert.equal(j2.updates, j.updates); assert.equal(j2.limitReached, false);
      assert.equal(sha(st2), sha(st), k + ': the stopped state is an unstopped run of ' + j.updates + ' updates');
    }
    assert.equal(j.stop.reason, 'memory budget'); assert.equal(j.limitReached, true);
    r = mw(['--monitor', spec, mon, 'updates=10000000', 'seconds=3600', 'threads=1', 'memory=48', 'eval=none', 'keep=last'], env); assert.equal(r.status, 0, r.stderr);
    const a = JSON.parse(fs.readFileSync(path.join(mon, 'analytics.json'), 'utf8'));
    assert.equal(sha(path.join(mon, path.basename(a.finalCheckpoint))), sha(st), k + tag + ': --monitor writes the same state');
  }
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.23 --memory523: the report (peaks of training and of the export, the table, the stop) and the build', { skip }, () => {
  const d = tmp(), res = path.join(d, 'r.json');
  const r = mw(['--memory523', path.join(kit, 'specs/turn8-all-default.json'), res, 'memory=48', 'threads=2', 'seconds=600']); assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(fs.readFileSync(res, 'utf8')); assert.deepEqual(JSON.parse(r.stdout), j, 'stdout is the file');
  const id = mw(['--build-id']).stdout.trim().replace(/^EightMaxBuild=/, '');
  assert.equal(j.tool, 'mwcli memory 5.23'); assert.equal(j.build, id); assert.equal(j.budgetMiB, 48); assert.equal(j.threads, 2);
  assert.equal(j.estimator, 'external sampling MCCFR'); assert.equal(j.stop.reason, 'memory budget');
  assert.ok(j.tableMiB > 0 && j.tableMiB <= 48 && j.rows > j.rowsBefore && j.updates > j.updatesBefore && j.segments >= 2);
  assert.ok(j.exportMiB > 0 && j.exportSeconds >= 0);
  const p = j.peakRssMiB; assert.ok(p.start > 0 && p.created >= p.start && p.trained >= p.created && p.exported >= p.trained, JSON.stringify(p));
  assert.equal(j.peakMiB, Math.max(p.trained, p.exported)); assert.equal(j.peakSource, process.platform === 'win32' ? 'PeakWorkingSetSize' : 'ru_maxrss');
  // export=0: no export, the peak is the peak of training
  const r0 = mw(['--memory523', path.join(kit, 'specs/turn8-all-rbes.json'), res, 'memory=48', 'threads=1', 'export=0']); assert.equal(r0.status, 0, r0.stderr);
  const j0 = JSON.parse(fs.readFileSync(res, 'utf8')); assert.equal(j0.exportMiB, null); assert.equal(j0.peakRssMiB.exported, null); assert.equal(j0.peakMiB, j0.peakRssMiB.trained);
  assert.match(j0.estimator, /^Rao-Blackwellised/);
  // the time limit and the update bound stop a run that has not reached the table limit
  const r1 = mw(['--memory523', path.join(kit, 'specs/turn8-all-default.json'), res, 'memory=1024', 'threads=1', 'updates=300', 'export=0']); assert.equal(r1.status, 0, r1.stderr);
  const j1 = JSON.parse(fs.readFileSync(res, 'utf8')); assert.equal(j1.stop.reason, 'maximum updates'); assert.equal(j1.updates, 300); assert.equal(j1.limitReached, false);
  const r2 = mw(['--memory523', path.join(kit, 'specs/turn8-all-rbes.json'), res, 'memory=1024', 'threads=1', 'seconds=0.5', 'export=0']); assert.equal(r2.status, 0, r2.stderr);
  assert.equal(JSON.parse(fs.readFileSync(res, 'utf8')).stop.reason, 'maximum elapsed training time');
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.23 --memory523 refuses what it cannot do (and writes nothing)', { skip }, () => {
  const d = tmp(), res = path.join(d, 'r.json'), spec = path.join(kit, 'specs/turn8-all-default.json');
  for (const bad of [['memory=0'], ['memory=70000'], ['threads=0'], ['seconds=0'], ['updates=0'], ['updates=10000001'], ['growth=1'], ['export=2'], ['export=0', 'save=' + path.join(d, 's')], ['save='], ['colour=red']]) {
    const r = mw(['--memory523', spec, res, ...bad]); assert.equal(r.status, 2, bad.join(' ') + ': ' + r.stderr); assert.ok(!fs.existsSync(res), bad.join(' '));
  }
  assert.equal(mw(['--memory523', spec]).status, 2, 'usage');
  assert.equal(mw(['--memory523', path.join(d, 'missing.json'), res]).status, 2);
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.23 the studies of measurement B are the ones the page makes, and the reference file holds the Linux states', { skip }, () => {
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/windows523_data.js'), root, cli.cli, '--check'], { encoding: 'utf8', maxBuffer: 1 << 24, env: { ...process.env, ...VECTOR } });   // 5.36: the recorded states are those of the vector tables
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /every spec and every state identical/);
});

test('5.23 the plan ships with the measurements and names the instrument; the scripts check the release build', () => {
  const plan = JSON.parse(fs.readFileSync(path.join(kit, 'plan-5.23.json'), 'utf8'));
  for (const k of ['general', 'A rbes at 1,024 s on rg-turn4 and rg-river3', 'B memory at 1,024, 1,536 and 2,048 MiB', 'B amendment 1', 'B amendment 2', '5.23 build', 'B amendment 3']) assert.ok(plan[k], k);
  assert.match(plan['B amendment 3'].instrument, /--memory523/); assert.match(plan['B amendment 2'].studies, /turn8-all and river8-all/);
  const mem = fs.readFileSync(path.join(kit, 'memory.ps1'), 'utf8'), common = fs.readFileSync(path.join(kit, 'common.ps1'), 'utf8'), rb = fs.readFileSync(path.join(kit, 'rbes1024.ps1'), 'utf8');
  assert.ok(mem.includes("'--memory523'") && !mem.includes("'--monitor'"), 'measurement B uses --memory523');
  assert.ok(mem.includes("amendment3 = $pj.'B amendment 3'"), 'the plan recorded with the results names amendment 3');
  assert.ok(mem.includes("$studies = @('turn8-all', 'river8-all')"));
  assert.ok(common.includes("[string]$Info.version -ne '5.23'") && common.includes('EightMaxBuild=$Build') && !common.includes('f238e05a4e03243f'), 'the scripts check the build of BUILD-INFO.json, not the 5.22 programs');
  assert.ok(rb.includes("'--unit522'") || rb.includes('--unit522'), 'the 1,024 s comparison runs the unit runner of eqtime');
  for (const f of ['turn8-all-default', 'turn8-all-rbes', 'river8-all-default', 'river8-all-rbes']) assert.ok(fs.existsSync(path.join(kit, 'specs', f + '.json')), f);
});

// 5.28 (plan-5.28.json item 5): the two long launchers gain two lines naming the thread limit; the rest is what make_script523.py writes
const strip528 = (b) => Buffer.from(b.toString('latin1').replace(/echo   Thread limit: by default half of the logical processors\.[^\r\n]*\r\necho   threads\.txt beside this launcher[^\r\n]*\[plan-5\.28\.json item 5\]\r\n/, ''), 'latin1');
test('5.23 the launchers and the validation script are those make_script523.py writes', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'source/tools'), { recursive: true });
  fs.copyFileSync(path.join(src, 'tools/validate_windows522.ps1'), path.join(d, 'source/tools/validate_windows522.ps1'));
  fs.copyFileSync(path.join(root, 'Run 5.11 to 5.22 validation.bat'), path.join(d, 'Run 5.11 to 5.22 validation.bat'));
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script523.py'), d], { encoding: 'utf8' });
  if (r.error) return; assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows523.ps1', 'Run 5.11 to 5.23 validation.bat', 'Run 5.23 measurement check.bat', 'Run 5.23 rbes 1024 s comparison.bat', 'Run 5.23 memory measurement.bat'])
    assert.ok(fs.readFileSync(path.join(d, f)).equals(strip528(fs.readFileSync(path.join(root, f)))), f + ' is the generated file');
  for (const [bat, ps] of [['Run 5.23 measurement check.bat', 'check.ps1'], ['Run 5.23 rbes 1024 s comparison.bat', 'rbes1024.ps1'], ['Run 5.23 memory measurement.bat', 'memory.ps1']]) {
    const t = fs.readFileSync(path.join(root, bat), 'latin1'); assert.ok(t.includes('source\\tools\\kit523\\' + ps) && fs.existsSync(path.join(kit, ps)), bat);
    assert.ok(!/[^\r]\n/.test(t), bat + ': CRLF');
  }
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows523.ps1'), 'utf8');
  assert.equal((ps.match(/^Run-Section '/gm) || []).length, 39); assert.equal((ps.match(/^Plan '5\.23' /gm) || []).length, 4);
  fs.rmSync(d, { recursive: true, force: true });
});
