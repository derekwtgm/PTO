'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6 - write a SAVED TOURNAMENT file (the same versioned format the simulator console's "save"
 * command writes) by playing a few hands of a simulated tournament in this process with the scripted bots. Used by the Windows check of the
 * setup dialog's "Resume saved tournament" field (tests\windows\M6-Setup-Dialog.ps1) and by its Linux test. No window, no input, no
 * external program, no solver.
 *   node tools/saved-tournament-0370m6.cjs --out FILE [--format tournament-6max|tournament-8max] [--preset turbo-hands] [--hands 6] [--seed 7]
 * Prints one JSON line: {file, format, preset, hand, level, playersLeft, stacks}. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), ST = require(path.join(ROOT, 'src', 'sim-tournament.js')), TS = require(path.join(ROOT, 'src', 'tournament-structure.js'));
function arg(k, d) { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; }
function make(o) {
  const format = o.format || 'tournament-6max', preset = o.preset || 'turbo-hands', hands = Number(o.hands || 6), seed = Number(o.seed || 7);
  if (!/^tournament-[68]max$/.test(format)) throw Error('format must be tournament-6max or tournament-8max');
  if (!(hands >= 1 && hands <= 200)) throw Error('hands must be 1 to 200');
  const setup = ST.setupFromOptions({ format, structure: TS.structureFromOptions({ preset }), payouts: TS.payoutPreset('top-3', 1000) }).setup;
  const ses = new ST.TournamentSession({ setup, seed, policy: new ST.ScriptedPolicy(seed, 'passive') });   // passive bots: the tournament is still running when saved
  let played = 0;
  for (let guard = 0; played < hands && guard < 100000; guard++) {
    if (ses.t.status === 'playing') { const d = ses.policy.decide(ses.t); ses.t.execute(ses.t.request(d.type, d.amount, 1), 1); continue; }
    if (played > 0 && ses.complete) break;
    ses.advance(6000); const r = ses.nextHand(); if (r === 'started') played++; else if (r === 'complete') break;
  }
  while (ses.t.status === 'playing') { const d = ses.policy.decide(ses.t); ses.t.execute(ses.t.request(d.type, d.amount, 1), 1); }   // save BETWEEN hands
  const text = ses.save(); ST.TournamentSession.load(text);   // the file loads back (versioned, checked)
  const body = JSON.parse(JSON.parse(text).body);
  if (ses.complete || body.table.stacks.filter((x) => x > 0).length < 2) throw Error('the tournament finished before it could be saved (seed ' + seed + '); use another --seed');
  return { text, info: { format, preset, handsPlayed: played, hand: ses.t.hand, level: ses.level().number, playersLeft: body.table.stacks.filter((x) => x > 0).length, stacks: body.table.stacks } };
}
if (require.main === module) {
  const out = arg('out', null); if (!out) { console.error('--out FILE is required'); process.exit(2); }
  try { const { text, info } = make({ format: arg('format'), preset: arg('preset'), hands: arg('hands'), seed: arg('seed') }); fs.writeFileSync(out, text); console.log(JSON.stringify({ file: path.resolve(out), ...info })); }
  catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { make };
