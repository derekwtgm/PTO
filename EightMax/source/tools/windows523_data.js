// EightMax 5.23: the study files of measurement B (source/tools/kit523/specs) and the reference file of the Windows
// section "5.23" (validation/5.23/windows/data523.json), recorded from the Linux build.
//   node tools/windows523_data.js <release root> <linux mwcli> [--check]
// The specs are the form's Turn and River examples with eight players, all hands, Exact cards, External sampling,
// with the default trainer and with Automatic (which chooses rbes): plan-5.23.json, B amendment 2. --check only
// verifies that the committed specs are the ones the page makes and that data523.json holds what the Linux mwcli writes.
// data523.json: for each spec at 48 MiB and one thread, the state that mwcli --memory523 saves (save=) and the final
// checkpoint of mwcli --monitor with the same budget, threads and segments; the two must be one state (G1).
'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto'), os = require('node:os');
const args = process.argv.slice(2), check = args.includes('--check'), [rootArg, mwcli] = args.filter(a => a !== '--check');
if (!rootArg || !mwcli) { console.error('usage: node windows523_data.js <release root> <linux mwcli> [--check]'); process.exit(2); }
const root = path.resolve(rootArg), specDir = path.join(root, 'source/tools/kit523/specs'), out = path.join(root, 'validation/5.23/windows');
const EM = require('./loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const specs = {};
for (const [street, n] of [['Turn', 8], ['River', 8]]) for (const trainer of ['default', 'rbes']) {
  const spot = EM.multiwayExample(n, street, 8);
  Object.assign(spot, { abstraction: 'exact', memoryMiB: 224, privateMode: 'sampled', trainer: trainer === 'rbes' ? 'auto' : 'default', batchDeals: 1, traversal: 'external' });
  spot.seats.forEach(s => { s.range = 'random'; });
  const g = EM.MultiwayGame({ ...EM.multiwaySpotConfig(spot), engine: 'native' });
  if (g.trainerChoice.trainer !== trainer) throw Error(street + ' ' + trainer + ': the page chose ' + g.trainerChoice.trainer);
  specs[street.toLowerCase() + n + '-all-' + trainer] = JSON.stringify(g.nativeSpec());
}
let bad = 0;
for (const [k, text] of Object.entries(specs)) {
  const f = path.join(specDir, k + '.json');
  if (check) { const same = fs.existsSync(f) && fs.readFileSync(f, 'utf8') === text; console.log((same ? 'identical ' : 'DIFFERENT ') + 'kit523/specs/' + k + '.json'); bad += !same; }
  else { fs.mkdirSync(specDir, { recursive: true }); fs.writeFileSync(f, text); }
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em523-'));
const run = (a) => { const r = cp.spawnSync(mwcli, a, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) throw Error(a.join(' ') + ': ' + r.stderr); return r; };
const states = {};
for (const k of Object.keys(specs)) {
  const spec = path.join(specDir, k + '.json'), st = path.join(tmp, k + '.state'), res = path.join(tmp, k + '.json'), mon = path.join(tmp, 'mon-' + k);
  run(['--memory523', spec, res, 'memory=48', 'threads=1', 'seconds=3600', 'save=' + st]);
  run(['--monitor', spec, mon, 'updates=10000000', 'seconds=3600', 'threads=1', 'memory=48', 'eval=none', 'keep=last']);
  const r = JSON.parse(fs.readFileSync(res, 'utf8')), a = JSON.parse(fs.readFileSync(path.join(mon, 'analytics.json'), 'utf8'));
  const ck = path.join(mon, path.basename(a.finalCheckpoint.replace(/\\/g, '/')));
  states[k] = { budgetMiB: 48, threads: 1, updates: r.updates, rows: r.rows, stop: r.stop.reason, sha256: sha(st), monitorUpdates: a.evaluations[a.evaluations.length - 1].updates, monitorSha256: sha(ck) };
  if (states[k].sha256 !== states[k].monitorSha256 || r.updates !== states[k].monitorUpdates || r.stop.reason !== 'memory budget') throw Error(k + ': --memory523 and --monitor disagree (G1)');
}
fs.rmSync(tmp, { recursive: true, force: true });
const data = { tool: 'tools/windows523_data.js', build: run(['--build-id']).stdout.trim().replace(/^EightMaxBuild=/, ''), note: 'G1 (plan-5.23.json, 5.23 build): the state mwcli --memory523 saves equals the final checkpoint of mwcli --monitor with the same spec, budget, threads and segments; both recorded on Linux with one thread at 48 MiB.', states };
const dataFile = path.join(out, 'data523.json');
if (check) {
  const old = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  for (const k of Object.keys(states)) { const same = old.states[k] && old.states[k].sha256 === states[k].sha256 && old.states[k].updates === states[k].updates; console.log((same ? 'identical ' : 'DIFFERENT ') + 'state of ' + k + ' (' + states[k].sha256 + ')'); bad += !same; }
  console.log(bad ? bad + ' difference(s)' : 'every spec and every state identical'); process.exit(bad ? 1 : 0);
}
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(dataFile, JSON.stringify(data, null, 1) + '\n');
console.log('written ' + Object.keys(specs).length + ' specs and ' + path.relative(root, dataFile) + ': ' + Object.entries(states).map(([k, s]) => k + ' ' + s.updates + ' updates ' + s.sha256.slice(0, 12)).join(', '));
