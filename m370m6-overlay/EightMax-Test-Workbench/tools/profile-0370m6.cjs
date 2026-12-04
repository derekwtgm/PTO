'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6 - PERFORMANCE PROFILE of the Workbench's per-frame work on OFFLINE FIXTURES ONLY (the bundled
 * simulator's own renderer and dealer, in this process; no window, no input, no external program).
 *
 *   node tools/profile-0370m6.cjs [--root <application folder>] [--frames N] [--out FILE]
 *
 * --root profiles ANOTHER copy of the Workbench with the same fixtures (the Milestone 5 baseline for the comparison report): the fixtures
 * and timing code are this file's, the code under test is the root's src/. Stages, per format (tournament / cash, six-max / eight-max):
 *   render      the simulator draws a frame (fixture cost, not the Workbench's - reported for scale)
 *   strip       the status strip is read from the full frame (the optimized pipeline's revalidation / confirmation check)
 *   recognise   the screen reader turns the frame into an observation (OCR of stacks, bets, pot, cards, markers)
 *   track       the hand tracker ingests the observation (ledger, legality, seat states, tournament / cash bookkeeping)
 *   decide      the scripted test policy picks the next action (the simulator's bots; decisions are scripted, no solver)
 * Every stage is run on the SAME frames in the same order; nothing is skipped or cached between runs, and the tracker's checks are the
 * production checks (no validation is reduced to make a stage faster). Timings: process.hrtime, warm-up excluded, per frame.
 */
const path = require('path'), fs = require('fs'), os = require('os');
function arg(k, d) { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; }
const ROOT = path.resolve(arg('root', path.join(__dirname, '..'))), FRAMES = Number(arg('frames', '1500')), OUT = arg('out', null);
const R = (m) => require(path.join(ROOT, 'src', m));
const ST = R('sim-tournament.js'), SC = R('simulator-controls.js'), HS = R('hand-state.js'), FD = R('fixture-dealer.js'), STRIP = R('status-strip.js'), TS = R('tournament-structure.js');
let C = null; try { C = R('sim-cash.js'); } catch (e) { C = null; }
const now = () => process.hrtime.bigint(), ms = (a, b) => Number(b - a) / 1e6;
const st = (a) => { const v = a.slice().sort((x, y) => x - y); if (!v.length) return null; const q = (p) => v[Math.min(v.length - 1, Math.max(0, Math.ceil(p / 100 * v.length) - 1))]; return { n: v.length, mean: +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(4), p50: +q(50).toFixed(4), p95: +q(95).toFixed(4), p99: +q(99).toFixed(4), max: +v[v.length - 1].toFixed(4) }; };

function make(format) {
  const seats = format.endsWith('6max') ? 6 : 8; let clock = 0, d, eng;
  if (format.startsWith('tournament')) {
    const S = TS.preset('turbo-hands'), { setup } = ST.setupFromOptions({ format, structure: S, payouts: TS.payoutPreset('top-3', 1000) });
    d = new FD.TableDealer({ table: 1, seed: 11, setup, send: () => {}, now: () => clock });
    eng = new HS.HandStateEngine(1, { track: true, seats, expectedLayout: 'eightmax-' + seats + 'max-v2', tournament: 'auto', anteType: S.anteType, structure: S.levels.map((l) => ({ sb: l.small, bb: l.big, ante: S.anteType === 'none' ? 0 : l.ante })) });
  } else {
    const { setup } = C.cashFromOptions({ format, ...C.ACCEPTANCE_PRESET }), wr = C.workbenchRules(setup);
    d = new FD.TableDealer({ table: 1, seed: 11, setup, cashEvents: true, send: () => {}, now: () => clock });
    eng = new HS.HandStateEngine(1, { track: true, seats, expectedLayout: 'eightmax-' + seats + 'max-v2', tournament: 'off', cash: true, ...wr.stakes, straddle: wr.cash.straddle || undefined, rake: wr.cash.rake || undefined });
  }
  d.w = 800; d.h = 500; return { d, eng, seats, tick: (x) => { clock += x; } };
}

function profile(format) {
  const { d, eng, seats, tick } = make(format), reader = SC.tableReader(1, seats, 800), pol = new ST.ScriptedPolicy(11, undefined);
  const t = { render: [], strip: [], recognise: [], track: [], decide: [] }; let frames = 0, accepted = 0, refused = 0, warm = 50, hands = 0;
  d.start();
  for (let g = 0; frames < FRAMES + warm && g < FRAMES * 20; g++) {
    const a0 = now(), img = d.frame(), a1 = now(), s = STRIP.read(img), a2 = now(), r = reader.observe(img, { heroSeat: d.view, capturedAt: 0 }), a3 = now();
    let a4 = a3; if (r.ok) { const x = eng.ingest(r.observation); a4 = now(); if (x.accepted) accepted++; else refused++; }
    frames++;
    if (frames > warm) { t.render.push(ms(a0, a1)); if (s && s.ok !== undefined) t.strip.push(ms(a1, a2)); t.recognise.push(ms(a2, a3)); if (r.ok) t.track.push(ms(a3, a4)); }
    if (d.t.status === 'playing') { const b0 = now(), act = pol.decide(d.t), b1 = now(); if (frames > warm) t.decide.push(ms(b0, b1)); d.t.execute(d.t.request(act.type, act.amount, 1), 1); tick(4000); }
    else { hands++; tick(12000); if (d.start() === false) break; }   // the tournament finished: the frames measured so far are reported (count in 'frames')
  }
  d.dispose(); return finish();
  function finish() { const out = { format, frames: frames - warm, hands, accepted, refused, stagesMs: {} }; for (const [k, v] of Object.entries(t)) out.stagesMs[k] = st(v); out.workbenchPerFrameMeanMs = +((out.stagesMs.strip ? out.stagesMs.strip.mean : 0) + out.stagesMs.recognise.mean + (out.stagesMs.track ? out.stagesMs.track.mean : 0)).toFixed(4); return out; }
}

function main() {
  const formats = ['tournament-6max', 'tournament-8max', ...(C ? ['cash-6max', 'cash-8max'] : [])], t0 = Date.now();
  let version = null; try { version = R('engine.js').VERSION; } catch (e) { /* none */ }
  const results = formats.map(profile);
  const rep = { format: 'eightmax-m6-profile', version: 1, tool: 'tools/profile-0370m6.cjs', root: path.basename(ROOT), workbenchVersion: version, framesPerFormat: FRAMES, at: new Date().toISOString(), durationMs: Date.now() - t0,
    machine: { platform: process.platform + ' ' + os.release(), node: process.version, cpu: (os.cpus()[0] || {}).model, cores: os.cpus().length, ramGiB: +(os.totalmem() / 2 ** 30).toFixed(1) },
    scope: 'offline fixtures only: the bundled simulator renderer and dealer in-process; no window, no input, no external program', results };
  const text = JSON.stringify(rep, null, 1);
  if (OUT) fs.writeFileSync(OUT, text + '\n');
  for (const r of results) console.log(r.format.padEnd(16) + ' frames ' + r.frames + '  recognise p50 ' + r.stagesMs.recognise.p50 + ' ms  track p50 ' + (r.stagesMs.track ? r.stagesMs.track.p50 : '-') + ' ms  strip p50 ' + (r.stagesMs.strip ? r.stagesMs.strip.p50 : '-') + ' ms  workbench mean/frame ' + r.workbenchPerFrameMeanMs + ' ms  (accepted ' + r.accepted + ', refused ' + r.refused + ')');
  return rep;
}
if (require.main === module) main();
module.exports = { profile, main };
