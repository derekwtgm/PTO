#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 5: HEADLESS TOURNAMENT CAMPAIGN - complete deterministic tournaments, every hand audited.
 *
 *   node tools/tournament-campaign-0370m5.cjs [--per-format 1000] [--out DIR] [--seed-base 1]
 *
 * For each format (six-max, eight-max) plays --per-format complete tournaments, varying in a fixed rotation: the structure (8 presets:
 * fixed, standard / turbo / hyper-turbo / deep by time, standard / turbo / hyper-turbo by hands), the ante type (as the preset, then each of
 * none / individual / big-blind), the stack depth (preset, x0.5, x2, unequal stacks), empty seats, the payout structure (none,
 * winner-takes-all, 2, 3, 4 places, custom) and the scripted style (mixed, aggressive, passive). Every 7th tournament is saved after a hand,
 * LOADED into a new session and played on (save / resume path). The independent audit (src/sim-audit.js) checks every hand, every level,
 * every break and the finishing places and prizes. Exit code 0 only when every tournament completes with no audit problem.
 * Writes campaign-0370m5.json (totals, per-format statistics, every failure) to --out. Decisions are SCRIPTED TEST decisions (no solver).
 */
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const ST = require(path.join(ROOT, 'src', 'sim-tournament.js')), TS = require(path.join(ROOT, 'src', 'tournament-structure.js')), EM = require(path.join(ROOT, 'src', 'engine.js'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
const PER = Number(arg('per-format', '1000')), OUT = arg('out', null), BASE = Number(arg('seed-base', '1'));
const PRESETS = Object.keys(TS.PRESETS), ANTES = [null, 'none', 'individual', 'big-blind'], DEPTHS = [1, 0.5, 2, 'unequal'], PAYOUTS = [null, 'winner-takes-all', 'top-2', 'top-3', 'top-4', 'custom'], STYLES = ['mixed', 'aggressive', 'passive'];

/** The k-th tournament of a format (deterministic). */
function plan(format, k) {
  const n = format === 'tournament-6max' ? 6 : 8, pid = PRESETS[k % PRESETS.length], ante = ANTES[Math.floor(k / PRESETS.length) % ANTES.length], depth = DEPTHS[Math.floor(k / 3) % DEPTHS.length];
  const base = TS.preset(pid), o = { preset: pid }; if (ante && ante !== base.anteType) o.anteType = ante;
  if (typeof depth === 'number' && depth !== 1) o.startingStack = Math.max(200, Math.round(base.startingStack * depth / 10) * 10);
  const structure = TS.structureFromOptions(o), rng = new EM.RNG(k * 7919 + n);
  let stacks = null;
  if (depth === 'unequal') stacks = Array.from({ length: n }, () => Math.max(100, Math.round(structure.startingStack * (0.3 + rng.next() * 1.4) / 10) * 10));
  if (k % 5 === 4) { stacks = stacks || Array(n).fill(structure.startingStack); stacks[(k >> 1) % n] = 0; if (k % 10 === 9) stacks[(k + 3) % n] = 0; }
  const players = stacks ? stacks.filter((x) => x > 0).length : n, po = PAYOUTS[k % PAYOUTS.length];
  let payouts = null;
  if (po === 'custom') payouts = TS.payoutsFromPercent(players >= 3 ? [55.5, 30, 14.5] : [70, 30], 777 + k % 13); else if (po) { const pp = TS.payoutPreset(po, 1000 + (k % 7) * 111); payouts = pp.places.length <= players ? pp : TS.payoutPreset('top-2', 1000); }
  return { format, k, seed: BASE + k * 13 + (n === 6 ? 0 : 500000), structure, payouts, stacks, style: STYLES[k % STYLES.length], saveAtHand: k % 7 === 3 ? 2 + (k % 11) : 0 };
}

function run(p) {
  const { setup } = ST.setupFromOptions({ format: p.format, structure: p.structure, ...(p.stacks ? { stacks: p.stacks } : {}), ...(p.payouts ? { payouts: p.payouts } : {}) });
  return ST.runTournament({ setup, seed: p.seed, policy: p.style, saveAtHand: p.saveAtHand });
}

function main(PER_ = PER, OUT_ = OUT) {
  const PER = PER_, OUT = OUT_;
  const t0 = Date.now(), result = { tool: 'tournament-campaign-0370m5', perFormat: PER, formats: {}, failures: [], decisions: 'scripted test policy (sim-tournament.js ScriptedPolicy); no solver, no ICM in decisions' };
  for (const format of ST.SIMULATOR_FORMATS) {
    const F = result.formats[format] = { tournaments: 0, complete: 0, auditProblems: 0, hands: 0, actions: 0, savedAndResumed: 0, byPreset: {}, byAnteType: {}, byPayout: {}, stats: {}, maxLevelReached: 0, levelChanges: 0, breaks: 0, simultaneousEliminations: 0, tiedPlaces: 0, deadLevelRepairs: 0, prizesPaid: 0, prizePools: 0 };
    for (let k = 0; k < PER; k++) {
      const p = plan(format, k); let r;
      try { r = run(p); } catch (e) { result.failures.push({ format, k, seed: p.seed, preset: p.structure.id, error: e.message }); F.tournaments++; continue; }
      F.tournaments++; F.hands += r.hands; F.actions += r.actions; if (r.complete) F.complete++; F.auditProblems += r.audit.problems; if (r.loads) F.savedAndResumed++;
      F.byPreset[p.structure.id] = (F.byPreset[p.structure.id] || 0) + 1; F.byAnteType[p.structure.anteType] = (F.byAnteType[p.structure.anteType] || 0) + 1; const pk = p.payouts ? p.payouts.id + '/' + p.payouts.places.length : 'none'; F.byPayout[pk] = (F.byPayout[pk] || 0) + 1;
      F.maxLevelReached = Math.max(F.maxLevelReached, r.session.levelReached); F.levelChanges += r.session.levelChanges; F.breaks += r.session.breaks; F.deadLevelRepairs += r.deadLevelRepairs;
      if (p.payouts) { F.prizePools += p.payouts.prizePool; F.prizesPaid += r.session.paidOut; if (r.session.paidOut !== p.payouts.prizePool && r.complete) result.failures.push({ format, k, seed: p.seed, error: 'paid ' + r.session.paidOut + ' of ' + p.payouts.prizePool }); }
      for (const [key, v] of Object.entries(r.audit.stats)) if (typeof v === 'number') F.stats[key] = key.startsWith('max') ? Math.max(F.stats[key] || 0, v) : (F.stats[key] || 0) + v;
      if (!r.complete || r.audit.problems) result.failures.push({ format, k, seed: p.seed, preset: p.structure.id, anteType: p.structure.anteType, complete: r.complete, hands: r.hands, problems: r.audit.firstProblems.slice(0, 5) });
    }
    F.simultaneousEliminations = F.stats.simultaneousEliminations || 0; F.tiedPlaces = F.stats.tiedPlaces || 0;
  }
  result.ok = result.failures.length === 0 && Object.values(result.formats).every((F) => F.complete === F.tournaments && F.auditProblems === 0 && F.tournaments >= PER);
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'campaign-0370m5.json'), JSON.stringify(result, null, 1)); }
  for (const [f, F] of Object.entries(result.formats)) process.stdout.write(f + ': ' + F.complete + '/' + F.tournaments + ' complete, ' + F.hands + ' hands, audit problems ' + F.auditProblems + ', saved+resumed ' + F.savedAndResumed + ', level changes ' + F.levelChanges + ', breaks ' + F.breaks + ', max level ' + F.maxLevelReached + ', BB-ante hands ' + (F.stats.bbAnteHands || 0) + ', simultaneous eliminations ' + F.simultaneousEliminations + ', ties ' + F.tiedPlaces + '\n');
  process.stdout.write((result.ok ? 'PASS' : 'FAIL') + ' (' + result.failures.length + ' failures, ' + result.seconds + ' s)\n');
  if (result.failures.length) process.stdout.write(JSON.stringify(result.failures.slice(0, 5)) + '\n');
  return result;
}
if (require.main === module) process.exit(main().ok ? 0 : 1);
/** For tests: run quietly. */
function campaign(per) { const w = process.stdout.write; process.stdout.write = () => true; try { return main(per, null); } finally { process.stdout.write = w; } }
module.exports = { plan, run, main, campaign };
