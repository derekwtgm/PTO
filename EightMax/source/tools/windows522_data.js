// EightMax 5.22: the reference files of the Windows section "5.22" (validation/5.22/windows), recorded from the Linux
// build. The Windows programs must reproduce them on the user's PC.
//   node tools/windows522_data.js <release root> <linux mwcli>
//   writes validation/5.22/windows/{data522.json, six-seat.spec.json, rbes.spec.json, default.spec.json, rbes-batch.spec.json}
'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto'), os = require('node:os');
const [rootArg, mwcli] = process.argv.slice(2);
if (!rootArg || !mwcli) { console.error('usage: node windows522_data.js <release root> <linux mwcli>'); process.exit(2); }
const root = path.resolve(rootArg), out = path.join(root, 'validation/5.22/windows');
const EM = require('./loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
fs.mkdirSync(out, { recursive: true });
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// item 3: a six-seat preflop study (shove/call, dealt six) for the native exported report
const six = EM.MultiwayGame({ ...EM.multiwaySpotConfig(EM.multiwayExample(6, 'Shove / call', 6)), engine: 'native' }).nativeSpec();
// item 1: a turn study with 11 hands a seat, Exact cards, external sampling: Automatic chooses rbes; the same study
// with the default trainer has the spec and identifier of 5.21
const RB = { players: 2, engine: 'native', privateMode: 'sampled', abstraction: 'exact', traversal: 'external', board: 'Ks8d5h2c', common: 10, stacks: [20, 20],
  ranges: ['AhAd,AhAc,AdAc,KhKd,KhKc,KdKc,QhQd,QhQc,QdQc,JhJd,JhJc', 'AsKs,AcKc,AdKd,TsTd,TsTc,TdTc,9s9d,9s9c,9d9c,8s8d,8s8c'],
  streets: { turn: { bets: '50', raises: '', maxBets: 1 }, river: { bets: '50', raises: '', maxBets: 1 } } };
const auto = EM.MultiwayGame({ ...RB, trainer: 'auto' }), dflt = EM.MultiwayGame({ ...RB, trainer: 'default' });
if (auto.trainerChoice.trainer !== 'rbes' || dflt.trainerChoice.trainer !== 'default') throw Error('the reference study does not choose as expected');
const batch = EM.MultiwayGame({ ...RB, trainer: 'auto', batchDeals: 4, actionStreams: 'deal' });
const specs = { 'six-seat': six, rbes: auto.nativeSpec(), default: dflt.nativeSpec(), 'rbes-batch': batch.nativeSpec() };
for (const [k, s] of Object.entries(specs)) fs.writeFileSync(path.join(out, k + '.spec.json'), JSON.stringify(s));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em522-'));
const run = (spec, n, threads) => { const f = path.join(tmp, spec + '-' + n + '-' + threads + '.state'); const r = cp.spawnSync(mwcli, [path.join(out, spec + '.spec.json'), String(n), String(threads), f, '256'], { encoding: 'utf8' }); if (r.status !== 0) throw Error(spec + ': ' + r.stderr); return { sha256: sha(f), header: JSON.parse(fs.readFileSync(f).subarray(12, 12 + fs.readFileSync(f).readUInt32LE(8)).toString()) }; };
const states = {
  rbes: run('rbes', 400, 1), default: run('default', 400, 1), rbesBatch1: run('rbes-batch', 100, 1), rbesBatch4: run('rbes-batch', 100, 4)
};
if (states.rbesBatch1.sha256 !== states.rbesBatch4.sha256) throw Error('a frozen batch must write one state for every thread count');
const data = {
  tool: 'windows522_data.js', build: EM.BUILD ? EM.BUILD.build : null,
  positionNames: Object.fromEntries([2, 3, 4, 5, 6, 7, 8].map(n => [n, EM.positionNames(n)])),
  sixSeat: { spec: 'six-seat.spec.json', positions: EM.positionNames(6) },
  trainer: {
    rbesStudyId: specs.rbes.studyId, hostRbesStudyId: EM.hostStudyId(specs.rbes.studyId, EM.RBES_ID), defaultStudyId: specs.default.studyId,
    rbesReason: auto.trainerChoice.reason, defaultSpecHasNoEstimator: specs.default.estimator === undefined,
    states: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, { sha256: v.sha256, studyId: v.header.studyId, estimator: v.header.estimator || null, iterations: v.header.iterations }]))
  }
};
if (data.trainer.states.rbes.studyId !== data.trainer.hostRbesStudyId || data.trainer.states.rbes.estimator !== EM.RBES_ID) throw Error('the host does not derive the rbes identifier the page computes');
if (data.trainer.states.default.studyId !== data.trainer.defaultStudyId || data.trainer.states.default.estimator !== null) throw Error('the default state is not the default study\'s');
fs.writeFileSync(path.join(out, 'data522.json'), JSON.stringify(data, null, 1) + '\n');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('written: ' + out + ' (' + Object.keys(specs).length + ' specs, ' + Object.keys(states).length + ' states)');
