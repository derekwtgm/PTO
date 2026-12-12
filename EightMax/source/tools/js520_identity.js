// EightMax 5.20, plan rule B0(f): without cash rules the JavaScript multiway engine of 5.20 is the engine of 5.19.
//   node tools/js520_identity.js [web directory of the 5.19 source] [iterations]
// Runs the games48 and games58 spots and every variant of every study fixture (source/studies) in two child
// processes, one with the 5.19 web directory (default /home/user/old519/source/web) and one with this source's, and
// compares, per spot, the native spec (whole JSON), the studyId, the bytes of exportNative() and the snapshot JSON
// after the same number of JavaScript iterations (default 200), and metrics(128). Plan rule B0(i), protocols 1 and
// 3: the same spots with full betting traversal (protocol 1, and 3 for the ICM and preflop ones), two linked preflop
// spots (protocol 3), grouped full traversal (EMMWG) and three spots with exact deal enumeration (no native spec).
// Prints one line per spot and exits 1 on any difference or on a spot that throws in either version.
'use strict';
const cp = require('node:child_process'), path = require('node:path'), fs = require('node:fs'), crypto = require('node:crypto');
const LIBS = ['lib_cards', 'lib_eval', 'lib_pots', 'lib_icm', 'lib_information', 'lib_checkpoint', 'lib_eqdata', 'lib_pushfold', 'lib_fgs', 'lib_tour515', 'lib_runouts', 'lib_wide', 'lib_river'];
const sha = x => crypto.createHash('sha256').update(x).digest('hex');
// The spots: games48/games58 options with the games' base settings, and the fixtures' game configurations. The list is
// built here (tools of this source) and handed to both children as JSON, so both run exactly the same inputs.
function spots() {
  const g58 = require('./games58.js'), out = [];
  for (const g of g58.games) out.push(['games58 ' + g.key, { ...g58.base, ...g.options, privateSeed: 1 }]);
  // B0(i): full betting traversal (protocol 1; 3 with ICM or a preflop start)
  for (const g of g58.games) out.push(['games58 ' + g.key + ', full traversal', { ...g58.base, ...g.options, traversal: 'full', privateSeed: 1 }]);
  const none = { bets: '', raises: '', maxBets: 1 };
  const pf3 = { preflop: { mode: 'linked', opens: '2.5,a', raises: 'a', maxBets: 2, limps: false }, board: '', dealt: 3, common: 0, stacks: [10, 10, 10], ranges: ['random', 'random', 'random'],
    privateMode: 'sampled', abstraction: 'exact', traversal: 'full', evaluationDeals: 128, anteType: 'none', streets: { flop: none, turn: none, river: none }, privateSeed: 1 };
  out.push(['preflop three seats, full traversal (protocol 3)', pf3]);
  out.push(['preflop three seats, limps, flop all-in, classic ante, full traversal (protocol 3)', { ...pf3, anteType: 'classic', preflop: { ...pf3.preflop, limps: true }, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none } }]);
  for (const k of ['flop6', 'river3-chip']) out.push(['games58 ' + k + ', compact groups, full traversal', { ...g58.base, ...g58.byKey[k].options, abstraction: 'compact', traversal: 'full', privateSeed: 1 }]);
  for (const k of ['hu-river', 'hu-turn', 'river3-chip']) out.push(['games58 ' + k + ', exact deal enumeration', { ...g58.byKey[k].options, privateMode: 'exact' }]);
  const dir = path.join(__dirname, '../studies');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.emfix.json')).sort()) {
    const fx = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const v of fx.variants) out.push(['fixture ' + fx.id + ' / ' + v.name, v.game]);
  }
  return out;
}
if (process.argv[2] === '--child') {
  const web = process.argv[3], it = +process.argv[4], list = JSON.parse(fs.readFileSync(process.argv[5], 'utf8')), only = process.argv[6];
  for (const l of LIBS) require(path.join(web, l + '.js'));
  const EM = globalThis.EM, out = {};
  for (const [name, cfg] of list) {
    if (only !== undefined && name !== only) continue;
    const r = {};
    try {
      const g = EM.MultiwayGame(cfg), spec = g.nativeSupport ? (g.nativeSupport() ? null : g.nativeSpec()) : null;
      r.nativeSpec = spec ? sha(JSON.stringify(spec)) : 'not native: ' + (g.nativeSupport ? g.nativeSupport() : 'exact game');
      r.studyId = spec ? spec.studyId : null;
      g.iterate(it);
      r.exportNative = spec ? sha(Buffer.from(g.exportNative())) : null;
      r.snapshot = sha(JSON.stringify(g.snapshot(['a', 'b'])));
      r.metrics = sha(JSON.stringify(g.metrics(128)));
      r.iterations = g.iterations;
    } catch (e) { r.error = String(e && e.message || e); }
    out[name] = r;
  }
  process.stdout.write(JSON.stringify(out));
} else {
  const old = path.resolve(process.argv[2] || '/home/user/old519/source/web'), it = +process.argv[3] || 200, here = path.resolve(__dirname, '../web');
  const list = spots(), tmp = path.join(require('node:os').tmpdir(), 'js520-identity-' + process.pid + '.json');
  fs.writeFileSync(tmp, JSON.stringify(list));
  // Spots run in parallel children (two per spot: old and new), at most four processes at a time.
  const run = (web, name) => new Promise((resolve, reject) => {
    const c = cp.execFile(process.execPath, [__filename, '--child', web, String(it), tmp, name], { maxBuffer: 1 << 26 }, (e, so) => e ? reject(e) : resolve(JSON.parse(so)[name]));
  });
  (async () => {
    let bad = 0, errors = 0, next = 0; const rows = new Array(list.length);
    async function worker() {
      for (;;) {
        const i = next++; if (i >= list.length) return; const name = list[i][0];
        const [a, b] = await Promise.all([run(old, name), run(here, name)]);
        rows[i] = [name, a, b];
        // a spot with an error in either version compared nothing: it is a failure, even when both errors are equal
        const error = !!(a.error || b.error), same = !error && JSON.stringify(a) === JSON.stringify(b); if (!same) bad++; if (error) errors++;
        console.log((error ? 'ERROR      ' : same ? 'identical  ' : 'DIFFERENT  ') + name + ': ' + (error ? '5.19: ' + (a.error || 'no error') + '; here: ' + (b.error || 'no error') : 'studyId ' + a.studyId + ', ' + a.iterations + ' iterations, nativeSpec ' + String(a.nativeSpec).slice(0, 16) + ', exportNative ' + String(a.exportNative).slice(0, 16) + ', snapshot ' + a.snapshot.slice(0, 16)) + (same || error ? '' : '\n    5.19: ' + JSON.stringify(a) + '\n    here: ' + JSON.stringify(b)));
      }
    }
    await Promise.all([worker(), worker()]);
    fs.rmSync(tmp, { force: true });
    console.log(bad ? bad + ' of ' + list.length + ' spots DIFFER or fail (' + errors + ' with an error)' : list.length + ' of ' + list.length + ' spots identical (' + it + ' JavaScript iterations each)');
    process.exit(bad ? 1 : 0);
  })().catch(e => { fs.rmSync(tmp, { force: true }); console.error(e); process.exit(2); });
}
