#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: what the pinned EightMax 5.35 chart libraries can answer EXACTLY (analysis/chart-source.cjs).
 *
 *   node tools/chart-check-0370m64.cjs [coverage] [--json] [--libraries id,id]   coverage table of every pinned library (default: all, the
 *                                                                               experimental ones included)
 *   node tools/chart-check-0370m64.cjs hazards [--json]                         the silent-substitution hazard of EightMax's own loader
 *                                                                               (notes B 0.4) next to this module's exact-match guard
 *   node tools/chart-check-0370m64.cjs lookup --hands F.jsonl [--hand N] --action K [--json] [--range] [--approximate]
 *                                                                               one decision point of a recorded hand
 *   node tools/chart-check-0370m64.cjs fixtures [--write]                       rebuild tests/fixtures/m64/charts/hands.jsonl from
 *                                                                               scenarios.json (tools/record-hands-0370m64.cjs scenarios);
 *                                                                               without --write: compare only
 * Exit codes: 0 ok; 1 a check failed (load refused, lookup refused, fixtures differ); 2 usage error.
 * Offline and read-only (fixtures --write writes only hands.jsonl). Nothing here claims game-theory optimality. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const CS = require(path.join(ROOT, 'analysis', 'chart-source.cjs'));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'm64', 'charts');

class UsageError extends Error { constructor(m) { super(m); this.exitCode = 2; } }
function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2).replace(/-([a-z])/g, (m, c) => c.toUpperCase());
    if (['json', 'range', 'write', 'approximate'].includes(k)) o[k] = true;
    else { if (i + 1 >= argv.length) throw new UsageError('--' + a.slice(2) + ' needs a value'); o[k] = argv[++i]; }
  }
  return o;
}
const pad = (s, n) => (String(s) + ' '.repeat(n)).slice(0, Math.max(n, String(s).length));
const range = (a) => (a.length === 1 ? String(a[0]) : a.length > 6 ? a[0] + '..' + a[a.length - 1] + ' (' + a.length + ')' : a.join(','));

// ------------------------------------------------------------------ coverage
function coverage(o) {
  const ids = o.libraries ? String(o.libraries).split(',') : Object.keys(CS.LIBRARIES);
  const src = CS.load({ libraries: ids });
  if (!src.ok) return { code: 1, text: 'chart libraries refused: ' + src.code + ': ' + src.message + '\n', json: src };
  const cov = src.coverage({ libraries: ids });
  const lines = [];
  lines.push('# EightMax ' + CS.SOLVER.version + ' (build ' + CS.SOLVER.build + ') chart coverage - exact matches only (analysis/chart-source.cjs)');
  lines.push('# files: ' + src.files.length + ' pinned files verified (SHA-256 + size); vm context: ' + src.context.hostGlobals + '; ' + src.context.codeGeneration);
  for (const f of src.files) lines.push('#   ' + f.sha256 + '  ' + pad(f.bytes, 7) + ' ' + f.file);
  lines.push('');
  lines.push('## Libraries');
  lines.push(pad('library', 15) + pad('global', 15) + pad('type', 12) + pad('game', 38) + pad('depths (BB)', 22) + pad('model', 22) + pad('expl. bb/hand', 24) + 'shown first / experimental');
  for (const id of ids) {
    const L = CS.LIBRARIES[id], rows = cov.rows.filter((r) => r.library === id), ex = rows.map((r) => r.exploitability).filter((x) => x != null);
    const game = L.classification === 'cash' ? L.seats.join('/') + ' seats, no ante, rake 5% cap 3 BB' : L.seats[0] + ' dealt, classic ante 0.1 BB';
    lines.push(pad(id, 15) + pad('EM.' + L.global, 15) + pad(L.type, 12) + pad(game, 38) + pad(range(L.depths), 22) + pad(L.model, 22) + pad(ex.length ? Math.min(...ex).toPrecision(3) + '..' + Math.max(...ex).toPrecision(3) : '-', 24) + (L.shownFirst ? 'yes' : 'no') + ' / ' + (L.experimental ? 'yes' : 'no'));
  }
  lines.push('');
  lines.push('## Tree charts per depth (decisions by what the actor faces; terminals)');
  lines.push(pad('library', 11) + pad('n', 3) + pad('BB', 5) + pad('nodes', 7) + pad('dec', 6) + pad('first-in', 9) + pad('vsLimp', 7) + pad('vsOpen', 7) + pad('vs3b', 6) + pad('vs4b', 6) + pad('vs5b', 6) + pad('foldOut', 8) + pad('HUflop', 7) + pad('3way', 6) + pad('4way', 6) + pad('allIn', 7) + pad('maxIn', 6) + pad('sizes open/sb/iso/3bIP/3bOOP/4b', 32) + 'expl.');
  for (const r of cov.rows.filter((x) => x.type !== 'pushfold')) {
    const z = r.sizes;
    lines.push(pad(r.library, 11) + pad(r.n, 3) + pad(r.depth, 5) + pad(r.nodes, 7) + pad(r.decisions, 6) + pad(r.facing.unopened, 9) + pad(r.facing.vsLimp, 7) + pad(r.facing.vsOpen, 7) + pad(r.facing.vs3bet, 6) + pad(r.facing.vs4bet, 6) + pad(r.facing.vs5bet, 6)
      + pad(r.terminals.foldOut, 8) + pad(r.terminals.flopHU, 7) + pad(r.terminals.flop3, 6) + pad(r.terminals.flop4, 6) + pad(r.terminals.allIn, 7) + pad(r.maxIn, 6)
      + pad([z.open, z.sbOpen, z.iso, z.m3ip, z.m3oop, z.m4].join('/') + (z.m5 ? ' 5b ' + z.m5 : ''), 32) + (r.exploitability == null ? '-' : Number(r.exploitability.toPrecision(3))));
  }
  lines.push('');
  lines.push('## Push/fold charts (first in: all-in or fold; facing the all-in: call or fold; the first caller ends the action)');
  for (const id of ids.filter((x) => CS.LIBRARIES[x].type === 'pushfold')) {
    const rows = cov.rows.filter((r) => r.library === id);
    lines.push(id + ': depths ' + range(rows.map((r) => r.depth)) + ' BB; ' + rows[0].decisions + ' decisions per depth (first-in jam ' + rows[0].lines.firstInJam.join(', ') + '; ' + rows[0].lines.callVsJam + ' call-vs-jam pairs); exploitability ' + Math.min(...rows.map((r) => r.exploitability)) + '..' + Math.max(...rows.map((r) => r.exploitability)) + ' bb');
  }
  lines.push('');
  lines.push('## Standard spots per chart (at 25 BB for tournaments, 100 BB for cash; every depth has the same spots with its own sizes)');
  for (const r of cov.rows.filter((x) => x.type !== 'pushfold' && (x.depth === 25 || (x.classification === 'cash' && x.depth === 100)))) {
    lines.push('- ' + r.library + ' ' + r.n + '-max ' + r.depth + ' BB, first in: ' + r.firstIn.join('; '));
    for (const b of r.bbVsOpen) lines.push('    ' + b);
  }
  lines.push('');
  lines.push('## Answered exactly (everything else is refused with every reason; approximation only on explicit request)');
  lines.push('- tournaments, 8 dealt (8max-518, 8max-pushfold) or 6 dealt (6max-518, 6max-535, 6max-pushfold): classic ante exactly 0.1 BB per dealt seat, SB 0.5, all stacks equal to a chart depth');
  lines.push('  (deep 15/20/25/30/40/50/60/80/100 BB, push/fold 3..25 BB), preflop, every amount on the path equal to a chart size (1e-9 BB) on a line of the chart tree');
  lines.push('- cash, 8 or 6 dealt (cash-528, cash-520): no ante, no straddle, rake 5% capped at 3 BB with no flop no drop, all stacks 100/150/200/250 BB, chart sizes (open 2.5, SB 3, iso 4, 3-bet 3x/4x, 4-bet 2.3x, 5-bet 2.2x)');
  lines.push('- not answerable from a chart: BB ante, no ante (tournament), other ante amounts, unequal stacks, depths between chart depths, other sizes (e.g. a 2.5 BB open at 25 BB),');
  lines.push('  more than 3 players in a pot (5.18 rules; pf-5.19-v1 allows 4), open-limps other than the SB, players entering a 3-bet pot cold, postflop decisions, ICM payoff, straddles,');
  lines.push('  cash without the 5% / 3 BB rake, 2-5 and 7 players dealt');
  return { code: 0, text: lines.join('\n') + '\n', json: { solver: cov.solver, files: cov.files, context: src.context, rows: cov.rows } };
}

// ------------------------------------------------------------------ hazards
function hazards() {
  const src = CS.load({ libraries: ['8max-518'] });
  if (!src.ok) return { code: 1, text: 'chart libraries refused: ' + src.code + '\n', json: src };
  const probes = [['none (anteType none)', { anteType: 'none' }], ['classic 0.125', { ante: 0.125 }], ['stack 24', { stack: 24 }], ['stack 26', { stack: 26 }],
    ['BB ante 1 BB', { anteType: 'bba', ante: 1 }], ['stack 20', { stack: 20 }], ['stack 30', { stack: 30 }], ['unequal (one 24.6)', { stacks: [25, 25, 25, 25, 25, 25, 25, 24.6] }], ['6 players', { n: 6 }]];
  const rows = probes.map(([what, o]) => Object.assign({ what }, src.hazardProbe('8max-518', 25, o)));
  const lines = ['# EightMax DeepTree.load() with the shipped 8-max 25 BB data (classic 0.1) in a tree of another configuration (notes B 0.4)'];
  for (const r of rows) lines.push(pad(r.what, 22) + (r.loaded ? 'LOADS WITHOUT ERROR (root pot ' + r.rootPot + ' BB)' : 'refused by the library: ' + r.error));
  lines.push('# analysis/chart-source.cjs refuses every configuration above before any tree is used: players dealt, ante type and amount, sb,');
  lines.push('# equal stacks at a chart depth, every size on the path; it then checks the built tree (sizes, model, antes, stacks, root pot) and the node state.');
  return { code: rows.filter((r) => r.loaded).length === 4 ? 0 : 1, text: lines.join('\n') + '\n', json: rows };
}

// ------------------------------------------------------------------ one lookup
function lookupCmd(o) {
  if (!o.hands || o.action === undefined) throw new UsageError('lookup needs --hands FILE.jsonl and --action K (and --hand N when the file has several hands)');
  const RH = require(path.join(ROOT, 'src', 'recorded-hand.js')), HR = require(path.join(ROOT, 'src', 'hand-replay.js'));
  const p = RH.parseJsonl(fs.readFileSync(path.resolve(o.hands), 'utf8'));
  if (p.errors.length) return { code: 1, text: 'the hand file has errors: ' + JSON.stringify(p.errors.slice(0, 3)) + '\n', json: p.errors };
  const rec = o.hand === undefined ? p.records[0] : p.records.find((r) => String(r.hand) === String(o.hand));
  if (!rec) throw new UsageError('no hand ' + o.hand + ' in ' + o.hands);
  const k = Number(o.action); if (!Number.isInteger(k) || k < 0) throw new UsageError('--action is an action index');
  const dp = HR.decisionPoint(rec, k);
  const r = o.approximate ? CS.approximate(dp, { allowApproximation: true, includeRange: !!o.range }) : CS.lookup(dp, { includeRange: !!o.range });
  const lines = [];
  lines.push('# ' + (rec.source && rec.source.scenario && rec.source.scenario.script && rec.source.scenario.script.label || o.hands) + '  hand ' + rec.hand + ' action ' + k + '  ' + dp.hero.position + ' ' + dp.hero.cards.join('') + '  pot ' + dp.bb.pot + ' BB, to call ' + dp.bb.legal.callAmount + ' BB');
  if (!r.ok) { lines.push('REFUSED ' + r.code); for (const x of r.reasons) lines.push('  - ' + x); return { code: 1, text: lines.join('\n') + '\n', json: r }; }
  lines.push((r.kind === 'approximation' ? 'APPROXIMATION ' : 'EXACT ') + r.source.label);
  lines.push('  line ' + JSON.stringify(r.node.line) + '  pot ' + r.node.potBB + ' BB  to call ' + r.node.toCallBB + ' BB');
  lines.push('  range: ' + r.aggregate.frequencies.map((a) => a.label + ' ' + (a.frequency * 100).toFixed(2) + '%').join(' | '));
  lines.push('  ' + r.heroClass.name + ': ' + r.actions.map((a) => a.label + ' ' + (a.frequency * 100).toFixed(1) + '% (EV ' + (a.evBB == null ? 'n/a' : a.evBB.toFixed(3)) + ')').join(' | '));
  if (r.recordedAction) lines.push('  recorded ' + r.recordedAction.type + (r.recordedAction.toBB != null ? ' to ' + r.recordedAction.toBB + ' BB' : '') + ': ' + (r.recordedAction.inChart ? r.recordedAction.chartLabel + ' ' + (r.recordedAction.frequency * 100).toFixed(1) + '%' : 'not a chart action'));
  for (const a of r.alternatives || []) lines.push('  also exact: ' + a.label + ': ' + a.actions.map((x) => x.label + ' ' + (x.frequency * 100).toFixed(1) + '%').join(' | '));
  for (const w of r.warnings) lines.push('  note: ' + w);
  for (const m of (r.approximation && r.approximation.mapping) || []) lines.push('  mapped: ' + m.what + ' ' + m.from + ' -> ' + m.to);
  return { code: 0, text: lines.join('\n') + '\n', json: r };
}

// ------------------------------------------------------------------ fixtures
function fixtures(o) {
  const T = require(path.join(ROOT, 'tools', 'record-hands-0370m64.cjs')), RH = require(path.join(ROOT, 'src', 'recorded-hand.js'));
  const S = JSON.parse(fs.readFileSync(path.join(FIX, 'scenarios.json'), 'utf8'));
  const recs = S.scenarios.map((sc) => { const r = T.runScenario(sc.script); return r.record; });
  const text = RH.toJsonl(recs), file = path.join(FIX, 'hands.jsonl');
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null, same = old === text;
  if (o.write && !same) fs.writeFileSync(file, text);
  const notOk = recs.filter((r) => !r.replayCheck.ok).length;
  return { code: notOk || (!o.write && !same) ? 1 : 0, text: recs.length + ' scenarios, replay ok ' + (recs.length - notOk) + '/' + recs.length + ', hands.jsonl ' + (same ? 'identical' : o.write ? 'written' : 'DIFFERS (run with --write)') + '\n', json: { scenarios: recs.length, same, replayFailures: notOk } };
}

function main(argv) {
  let o;
  try {
    o = parseArgs(argv);
    const cmd = o._[0] || 'coverage';
    const r = cmd === 'coverage' ? coverage(o) : cmd === 'hazards' ? hazards() : cmd === 'lookup' ? lookupCmd(o) : cmd === 'fixtures' ? fixtures(o) : (() => { throw new UsageError('unknown command ' + cmd + ' (coverage, hazards, lookup, fixtures)'); })();
    process.stdout.write(o.json ? JSON.stringify(r.json, null, 1) + '\n' : r.text);
    return r.code;
  } catch (e) {
    process.stderr.write(JSON.stringify({ ok: false, error: e instanceof UsageError ? 'usage' : 'error', message: e.message }) + '\n');
    return e instanceof UsageError ? 2 : 1;
  }
}
if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { main, coverage, hazards, lookupCmd, fixtures };
