// EightMax 5.24: the reference file of the Windows section "5.24" (validation/5.24/windows/data524.json), recorded
// from the Linux build.
//   node tools/windows524_data.js <release root> <linux mwcli> [--check]
// The study is the form's Turn example with eight players, all hands, Exact cards, External sampling, Trainer
// Automatic, at a strategy budget of 2,048 MiB: 5.24 chooses rbes for it (5.22 and 5.23 chose the default trainer
// above 1,536 MiB). Its spec is byte for byte source/tools/kit523/specs/turn8-all-rbes.json (the budget is not part of
// a spec), so the engine receives nothing new. data524.json: the state mwcli writes for that spec after 40 updates with
// a budget of 2,048 MiB, one thread. --check only verifies that the page still makes that spec and that the file holds
// what the Linux mwcli writes.
'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto'), os = require('node:os');
const args = process.argv.slice(2), check = args.includes('--check'), [rootArg, mwcli] = args.filter(a => a !== '--check');
if (!rootArg || !mwcli) { console.error('usage: node windows524_data.js <release root> <linux mwcli> [--check]'); process.exit(2); }
const root = path.resolve(rootArg), specFile = path.join(root, 'source/tools/kit523/specs/turn8-all-rbes.json'), out = path.join(root, 'validation/5.24/windows');
const EM = require('./loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const spot = EM.multiwayExample(8, 'Turn', 8);
Object.assign(spot, { abstraction: 'exact', memoryMiB: 2048, privateMode: 'sampled', trainer: 'auto', batchDeals: 1, traversal: 'external' });
spot.seats.forEach(s => { s.range = 'random'; });
const g = EM.MultiwayGame({ ...EM.multiwaySpotConfig(spot), engine: 'native' });
if (g.trainerChoice.trainer !== 'rbes' || g.trainerChoice.how !== 'automatic') throw Error('the page did not choose rbes automatically at 2,048 MiB: ' + JSON.stringify(g.trainerChoice));
const text = JSON.stringify(g.nativeSpec());
if (fs.readFileSync(specFile, 'utf8') !== text) throw Error('the spec of the Automatic study at 2,048 MiB is not kit523/specs/turn8-all-rbes.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em524-')), st = path.join(tmp, 'auto2048.state');
const r = cp.spawnSync(mwcli, [specFile, '40', '1', st, '2048'], { encoding: 'utf8', maxBuffer: 1 << 26 });
if (r.status !== 0) throw Error('mwcli: ' + r.stderr);
const state = { spec: 'source/tools/kit523/specs/turn8-all-rbes.json', updates: 40, threads: 1, memoryMiB: 2048, sha256: sha(st) };
fs.rmSync(tmp, { recursive: true, force: true });
const dataFile = path.join(out, 'data524.json');
if (check) {
  const old = JSON.parse(fs.readFileSync(dataFile, 'utf8')), same = old.state.sha256 === state.sha256 && old.trainer === 'rbes';
  console.log('identical spec kit523/specs/turn8-all-rbes.json (the Automatic study at 2,048 MiB)');
  console.log((same ? 'identical ' : 'DIFFERENT ') + 'state after 40 updates (' + state.sha256 + ')');
  console.log(same ? 'every spec and every state identical' : '1 difference'); process.exit(same ? 0 : 1);
}
const data = { tool: 'tools/windows524_data.js', build: cp.spawnSync(mwcli, ['--build-id'], { encoding: 'utf8' }).stdout.trim().replace(/^EightMaxBuild=/, ''),
  note: '5.24: the Automatic study at 2,048 MiB trains with rbes; its spec is the 5.23 rbes spec byte for byte; the state after 40 updates, one thread, budget 2,048 MiB, recorded on Linux.',
  trainer: g.trainerChoice.trainer, how: g.trainerChoice.how, state };
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(dataFile, JSON.stringify(data, null, 1) + '\n');
console.log('written ' + path.relative(root, dataFile) + ': ' + state.sha256);
