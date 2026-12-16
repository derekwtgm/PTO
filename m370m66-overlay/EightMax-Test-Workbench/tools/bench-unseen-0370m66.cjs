#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package B, design section 6 item 2): the UNSEEN VALIDATION SET - >= 60 decisions drawn
 * with a FIXED SEED from recorded hand files that the 134-cell sample and the 62-decision study do NOT use, stratified by street and
 * format, 8-max tournaments first. OFFLINE: nothing is trained here.
 *
 * Sources (SOURCES below; every one is listed in the set file with its SHA-256 and hand count):
 *   - the committed recorded hand file examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl (8-max tournament,
 *     25 bb, SB 50 / BB 100 / ante 10 chips = SB 0.5 / BB 1 / ante 0.1 BB, starting pot 2.3 BB);
 *   - recorded hand files GENERATED here by the in-tree recorder (tools/record-hands-0370m64.cjs recordHands: the unmodified simulator,
 *     scripted play, deterministic: the same options give the byte-identical file; its SHA-256 is recorded and checked by --check).
 *     Tournaments use the tournament default SB 50 / BB 100 / ante 10 (individual), cash games SB 50 / BB 100, no ante.
 * Exclusion rule (EXCLUSION below; applied to every candidate, the counts are in the set file):
 *   E1  a source file named by a tool or fixture that builds the 134/62 sets (TOOLS_OF_SETS are scanned for '*.jsonl' names) is refused;
 *   E2  a decision whose hand (record key) is the hand of a cell of the 6.4 matrix (tools/solver-coverage-0370m64.cjs buildMatrix, 1,034
 *       cells: the 134-cell native subset and the 62 cells are among them) or of the 6.5 coverage matrix
 *       (tools/coverage-matrix-0370m65.cjs buildMatrix, 2,776 situations) is excluded;
 *   E3  a decision whose PUBLIC SPOT (spotKey: format, blinds, ante, straddle, rake, every dealt-in seat's starting stack in BB by position,
 *       the action line to the decision with amounts in BB, the street and the hero position; hole cards and board left out) equals the
 *       spot of any cell of those two matrices is excluded (the same situation with other cards is not unseen);
 *   E4  a decision point that does not replay (src/hand-replay.js decisionPoints ok false) is excluded.
 * Draw: strata = format x street with the quotas QUOTAS (8-max tournaments first and largest). Formats are drawn in the order
 * tournament-8max, tournament-6max, cash-8max, cash-6max and, within a format, the streets river, turn, flop, preflop (the rarest first).
 * In a stratum the eligible decisions are ordered by sha256(seed | source | recordKey | actionIndex) and taken in that order, at most ONE
 * decision per hand over the whole set. A stratum with too few eligible decisions is reported as a shortfall (never filled from
 * another stratum); fewer than 60 decisions in total is an error.
 *
 *   node tools/bench-unseen-0370m66.cjs --out SET.json [--md SET.md] [--seed 660601]
 *   node tools/bench-unseen-0370m66.cjs --check SET.json     (rebuild and compare byte for byte; exit 0 same, 1 different)
 * The set file embeds the full record of every drawn decision (recordLine: the canonical JSON line of src/recorded-hand.js toLine, with its SHA-256), so the benchmark tools need no generated file
 * (tools/solver-coverage-0370m65.cjs --set-file, tools/stability-0370m66.cjs --set-file).
 * Exit: 0 ok; 1 check differs / too few decisions; 2 usage error.
 * Exports: TOOL, FORMAT, SOURCES, QUOTAS, STREET_ORDER, FORMAT_ORDER, TOOLS_OF_SETS, spotKey, excludedSources, matrixExclusions,
 *          candidatesOf, draw, buildSet, loadSet, cellsOfSet, renderMarkdown, main. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..');
const RHT = require('./record-hands-0370m64.cjs'), HR = require('../src/hand-replay.js'), RH = require('../src/recorded-hand.js');

const TOOL = 'tools/bench-unseen-0370m66.cjs';
const FORMAT = 'eightmax-bench-unseen-set', VERSION = 1;
const DEFAULT_SEED = 660601;
const DEFAULT_SET = 'tests/fixtures/m66/bench/unseen-set-0370m66.json';
const T_BLINDS = Object.freeze({ sb: 50, bb: 100, ante: 10 });   // the tournament default: SB 0.5 / BB 1 / ante 0.1 BB (8-max starting pot 2.3 BB)
const SOURCES = Object.freeze([
  Object.freeze({ id: 't8-file-s21', kind: 'file', format: 'tournament-8max', path: 'examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl' }),
  Object.freeze({ id: 't8-25bb-s6601', kind: 'generated', format: 'tournament-8max', options: Object.freeze({ mode: 'tournament', format: 'tournament-8max', seed: 6601, hands: 200, style: 'mixed', independent: true, stack: 2500, ...T_BLINDS }) }),
  Object.freeze({ id: 't8-15bb-s6602', kind: 'generated', format: 'tournament-8max', options: Object.freeze({ mode: 'tournament', format: 'tournament-8max', seed: 6602, hands: 150, style: 'mixed', independent: true, stack: 1500, ...T_BLINDS }) }),
  Object.freeze({ id: 't8-40bb-s6603', kind: 'generated', format: 'tournament-8max', options: Object.freeze({ mode: 'tournament', format: 'tournament-8max', seed: 6603, hands: 150, style: 'passive', independent: true, stack: 4000, ...T_BLINDS }) }),
  Object.freeze({ id: 't6-25bb-s6611', kind: 'generated', format: 'tournament-6max', options: Object.freeze({ mode: 'tournament', format: 'tournament-6max', seed: 6611, hands: 200, style: 'mixed', independent: true, stack: 2500, ...T_BLINDS }) }),
  Object.freeze({ id: 'c8-100bb-s6621', kind: 'generated', format: 'cash-8max', options: Object.freeze({ mode: 'cash', format: 'cash-8max', seed: 6621, hands: 200, style: 'mixed', sb: 50, bb: 100, ante: 0, stack: 10000 }) }),
  Object.freeze({ id: 'c6-100bb-s6631', kind: 'generated', format: 'cash-6max', options: Object.freeze({ mode: 'cash', format: 'cash-6max', seed: 6631, hands: 200, style: 'mixed', sb: 50, bb: 100, ante: 0, stack: 10000 }) }),
]);
const STREET_ORDER = Object.freeze(['river', 'turn', 'flop', 'preflop']);
const FORMAT_ORDER = Object.freeze(['tournament-8max', 'tournament-6max', 'cash-8max', 'cash-6max']);
const QUOTAS = Object.freeze({   // decisions per street; total 64 (>= 60), 8-max tournaments 36
  'tournament-8max': Object.freeze({ preflop: 9, flop: 9, turn: 9, river: 9 }),
  'tournament-6max': Object.freeze({ preflop: 3, flop: 3, turn: 3, river: 3 }),
  'cash-8max': Object.freeze({ preflop: 2, flop: 2, turn: 2, river: 2 }),
  'cash-6max': Object.freeze({ preflop: 2, flop: 2, turn: 2, river: 2 }),
});
const MIN_DECISIONS = 60;
const TOOLS_OF_SETS = Object.freeze(['tools/solver-coverage-0370m64.cjs', 'tools/solver-coverage-0370m65.cjs', 'tools/decisions62-0370m65.cjs', 'tools/coverage-matrix-0370m65.cjs', 'tools/record-hands-0370m64.cjs', 'tests/fixtures/m65/coverage/cells62.json']);
const EXCLUSION = Object.freeze([
  'E1: a source file named by a tool or fixture that builds the 134/62 sets (' + TOOLS_OF_SETS.join(', ') + ') is refused',
  'E2: a decision whose hand (record key) is the hand of a cell of the 6.4 matrix (tools/solver-coverage-0370m64.cjs buildMatrix; contains the 134-cell sample and the 62 cells) or of the 6.5 coverage matrix (tools/coverage-matrix-0370m65.cjs buildMatrix) is excluded',
  'E3: a decision whose public spot (spotKey: format, blinds, ante, straddle, rake, starting stacks in BB by position, the action line to the decision in BB, street, hero position; cards left out) equals the spot of any cell of those matrices is excluded',
  'E4: a decision point that does not replay (src/hand-replay.js decisionPoints ok false) is excluded',
  'at most one decision per hand over the whole set',
]);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const r2 = (x) => Math.round(x * 100) / 100;
const usage = (m) => Object.assign(new Error(m), { usage: true });

// ------------------------------------------------------------------------------------------------------------------- spots
/** The public spot of a decision point (cards and board left out), as a short hash and its text. */
function spotKey(dp) {
  const f = dp.format, bb = f.bb;
  const stacks = dp.seats.filter((s) => s.dealtIn !== false).map((s) => s.position + '=' + r2(s.startStack / bb)).sort().join(',');
  const line = (dp.history || []).map((h) => h.position + ':' + h.street + ':' + h.type + (h.to === null || h.to === undefined ? '' : '@' + r2(h.to / bb))).join(' ');
  const text = [f.formatId, 'sb' + r2(f.sb / bb), 'ante' + r2((f.ante || 0) / bb) + (f.anteType || ''), 'straddle' + (f.straddle ? r2(f.straddle / bb) : 0), 'rake' + JSON.stringify(f.rake || null), stacks, line, dp.street, dp.hero ? dp.hero.position : '-'].join('|');
  return { key: sha256(text).slice(0, 24), text };
}
/** E1: the '*.jsonl' names in the tools / fixtures that build the 134/62 sets. */
function excludedSources(root) {
  const out = new Set();
  for (const rel of TOOLS_OF_SETS) {
    const f = path.join(root || ROOT, rel); if (!fs.existsSync(f)) continue;
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/[A-Za-z0-9_./-]+\.jsonl/g)) out.add(m[0]);
  }
  return [...out].sort();
}
/** E2 / E3: the record keys and spot keys of every cell of the 6.4 matrix and of the 6.5 coverage matrix. */
function matrixExclusions() {
  const C64 = require('./solver-coverage-0370m64.cjs'), CM = require('./coverage-matrix-0370m65.cjs');
  const recordKeys = new Set(), spotKeys = new Set(); const counts = { m64: 0, m65: 0, failed: 0 };
  for (const [name, cells] of [['m64', C64.buildMatrix().cells], ['m65', CM.buildMatrix().cells]]) {
    for (const c of cells) {
      if (!c.script) continue;
      let r; try { r = RHT.runScenario(c.script); } catch (e) { counts.failed++; continue; }
      counts[name]++; recordKeys.add(r.summary.recordKey);
      const dp = HR.decisionPoint(r.record, r.summary.heroActionIndex); if (dp && dp.ok) spotKeys.add(spotKey(dp).key);
    }
  }
  return { recordKeys, spotKeys, counts };
}

// ------------------------------------------------------------------------------------------------------------------- sources
/** The records of a source and its text SHA-256 (files are read from the tree; generated sources are recorded now). */
function loadSource(src, root) {
  if (src.kind === 'file') {
    const text = fs.readFileSync(path.join(root || ROOT, src.path), 'utf8');
    return { text, records: text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) };
  }
  const r = RHT.recordHands(Object.assign({}, src.options));
  if (r.summary.replayOk !== r.records.length + '/' + r.records.length || r.summary.recorderErrors) throw new Error('source ' + src.id + ': replay check failed (' + r.summary.replayOk + ', recorder errors ' + r.summary.recorderErrors + ')');
  return { text: r.text, records: r.records };
}
/** Every decision point of every source with its exclusion verdict. */
function candidatesOf(sources, excl, root) {
  const out = [], perSource = [];
  const banned = new Set(excl.sources || []);
  for (const src of sources) {
    if (src.kind === 'file' && (banned.has(src.path) || banned.has(path.basename(src.path)) || [...banned].some((b) => b.endsWith('/' + path.basename(src.path))))) throw new Error('E1: the source ' + src.path + ' is named by a tool of the 134/62 sets');
    const { text, records } = loadSource(src, root);
    const st = { id: src.id, kind: src.kind, format: src.format, path: src.path || null, options: src.options || null, sha256: sha256(text), hands: records.length, decisions: 0, excluded: { E2: 0, E3: 0, E4: 0 }, eligible: 0 };
    for (const rec of records) {
      if (!rec.game || rec.game.formatId !== src.format) throw new Error('source ' + src.id + ': hand ' + rec.hand + ' is ' + (rec.game && rec.game.formatId) + ', not ' + src.format);
      const key = RH.recordKey(rec);
      for (const dp of HR.decisionPoints(rec)) {
        if (!(dp.actionIndex < rec.actions.length)) continue;   // the recorded actions only (a pending decision has no recorded action)
        st.decisions++;
        if (!dp.ok) { st.excluded.E4++; continue; }
        if (excl.recordKeys.has(key)) { st.excluded.E2++; continue; }
        const sk = spotKey(dp);
        if (excl.spotKeys.has(sk.key)) { st.excluded.E3++; continue; }
        st.eligible++;
        out.push({ source: src.id, format: src.format, street: dp.street, recordKey: key, hand: rec.hand, actionIndex: dp.actionIndex, dp, spot: sk, record: rec });
      }
    }
    perSource.push(st);
  }
  return { candidates: out, perSource };
}

// ------------------------------------------------------------------------------------------------------------------- draw
function drawHash(seed, c) { return sha256(seed + '|' + c.source + '|' + c.recordKey + '|' + c.actionIndex); }
/** The stratified draw (see the header). Returns {picked, strata}. */
function draw(candidates, seed, quotas) {
  const Qs = quotas || QUOTAS, used = new Set(), picked = [], strata = [];
  for (const fmt of FORMAT_ORDER) {
    if (!Qs[fmt]) continue;
    for (const street of STREET_ORDER) {
      const want = Qs[fmt][street] || 0;
      const pool = candidates.filter((c) => c.format === fmt && c.street === street).map((c) => ({ c, h: drawHash(seed, c) })).sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
      let got = 0;
      for (const { c, h } of pool) { if (got >= want) break; const hk = c.source + '|' + c.recordKey; if (used.has(hk)) continue; used.add(hk); picked.push(Object.assign({ drawHash: h }, c)); got++; }
      strata.push({ format: fmt, street, quota: want, eligible: pool.length, drawn: got, shortfall: want - got });
    }
  }
  return { picked, strata };
}
const SHORT = Object.freeze({ 'tournament-8max': 't8', 'tournament-6max': 't6', 'cash-8max': 'c8', 'cash-6max': 'c6' });

/** Build the set document (deterministic: no clock). */
function buildSet(o) {
  const seed = o && Number.isSafeInteger(o.seed) ? o.seed : DEFAULT_SEED, root = (o && o.root) || ROOT;
  const ex = matrixExclusions(), srcBan = excludedSources(root);
  const { candidates, perSource } = candidatesOf((o && o.sources) || SOURCES, { recordKeys: ex.recordKeys, spotKeys: ex.spotKeys, sources: srcBan }, root);
  const { picked, strata } = draw(candidates, seed, o && o.quotas);
  const n = {};
  const decisions = picked.map((c) => {
    const k = SHORT[c.format] + ':' + c.street; n[k] = (n[k] || 0) + 1;
    const dp = c.dp, f = dp.format, live = dp.seats.filter((s) => s.dealtIn !== false && s.status !== 'folded').length;
    const opening = Array.isArray(c.record.players) ? c.record.players.reduce((a, p) => a + (p.antePaid || 0) + (p.blindPaid || 0), 0) : null;
    return { id: 'U66:' + k + ':' + String(n[k]).padStart(2, '0'), format: c.format, street: c.street, source: c.source, recordKey: c.recordKey, hand: c.hand, actionIndex: c.actionIndex,
      live, heroPosition: dp.hero ? dp.hero.position : null, tags: HR.classify(dp), startingPotBB: opening === null ? null : r2(opening / f.bb), effectiveStackBB: r2(dp.effectiveStack / f.bb),
      blinds: { sb: f.sb, bb: f.bb, ante: f.ante || 0, anteType: f.anteType || null, straddle: f.straddle || null, rake: f.rake || null }, payoff: 'chip', spotKey: c.spot.key, drawHash: c.drawHash.slice(0, 16),
      recordSha256: sha256(RH.toLine(c.record)), recordLine: RH.toLine(c.record) };
  });
  const byStreet = {}, byFormat = {};
  for (const d of decisions) { byStreet[d.street] = (byStreet[d.street] || 0) + 1; byFormat[d.format] = (byFormat[d.format] || 0) + 1; }
  const doc = { format: FORMAT, version: VERSION, createdBy: { workbench: '0.37.0-m6.6', tool: TOOL }, offlineOnly: true, purpose: 'unseen validation set of the 6.6 benchmark (design 6 item 2): decisions from recorded hand files that the 134-cell sample and the 62-decision study do not use',
    seed, minDecisions: MIN_DECISIONS, quotas: o && o.quotas ? o.quotas : QUOTAS, formatOrder: FORMAT_ORDER, streetOrder: STREET_ORDER, tournamentDefault: 'SB 0.5 / BB 1 / ante 0.1 BB (chips 50 / 100 / 10, individual ante); 8-max starting pot 2.3 BB',
    sources: perSource, exclusion: { rules: EXCLUSION, excludedSourceNames: srcBan, matrixCells: ex.counts, matrixRecordKeys: ex.recordKeys.size, matrixSpotKeys: ex.spotKeys.size },
    strata, total: decisions.length, byStreet, byFormat, fingerprint: sha256(JSON.stringify(decisions.map((d) => [d.id, d.recordKey, d.actionIndex, d.recordSha256]))), decisions };
  return doc;
}
function serialise(doc) { return JSON.stringify(doc, null, 1) + '\n'; }

// ------------------------------------------------------------------------------------------------------------------- use
/** Read a set file and check its form (format, version, decisions with record and actionIndex). */
function loadSet(file) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (d.format !== FORMAT || d.version !== VERSION) throw new Error(file + ': not an ' + FORMAT + ' version ' + VERSION);
  if (!Array.isArray(d.decisions) || !d.decisions.length) throw new Error(file + ': no decisions');
  const ids = new Set();
  for (const x of d.decisions) {
    if (typeof x.id !== 'string' || ids.has(x.id)) throw new Error(file + ': decision id missing or repeated: ' + x.id); ids.add(x.id);
    if (typeof x.recordLine !== 'string' || !Number.isSafeInteger(x.actionIndex)) throw new Error(file + ': decision ' + x.id + ' has no recordLine / actionIndex');
    if (sha256(x.recordLine) !== x.recordSha256) throw new Error(file + ': decision ' + x.id + ': recordLine does not match recordSha256');
    Object.defineProperty(x, 'record', { value: JSON.parse(x.recordLine), enumerable: false });
  }
  return d;
}
/** The cells of a set file for the benchmark tools: Map id -> {id, record, actionIndex, recordKey, payoff, street, format, features}. */
function cellsOfSet(doc) {
  return new Map(doc.decisions.map((x) => [x.id, { id: x.id, record: x.record, actionIndex: x.actionIndex, recordKey: x.recordKey, payoff: x.payoff || 'chip', street: x.street, format: x.format, features: x.tags || [], set: 'unseen' }]));
}

function renderMarkdown(doc) {
  const o = ['# Unseen validation set - EightMax Test Workbench 0.37.0 Milestone 6.6 (package B)', '', 'Generated by `' + TOOL + '` (seed ' + doc.seed + '). OFFLINE: nothing trained. ' + doc.total + ' decisions (minimum ' + doc.minDecisions + '). Fingerprint `' + doc.fingerprint + '`.', '', '## Sources', '',
    '| source | kind | format | file / recorder options | SHA-256 | hands | decision points | excluded E2 / E3 / E4 | eligible |', '|---|---|---|---|---|---:|---:|---|---:|'];
  for (const s of doc.sources) o.push('| `' + s.id + '` | ' + s.kind + ' | ' + s.format + ' | ' + (s.path ? '`' + s.path + '`' : '`' + JSON.stringify(s.options) + '`') + ' | `' + s.sha256.slice(0, 16) + '...` | ' + s.hands + ' | ' + s.decisions + ' | ' + s.excluded.E2 + ' / ' + s.excluded.E3 + ' / ' + s.excluded.E4 + ' | ' + s.eligible + ' |');
  o.push('', '## Exclusion rule', '', ...doc.exclusion.rules.map((r) => '- ' + r), '', 'Source names found in those tools (E1): ' + (doc.exclusion.excludedSourceNames.map((x) => '`' + x + '`').join(', ') || 'none') + '. Matrix cells replayed: ' + JSON.stringify(doc.exclusion.matrixCells) + '; record keys ' + doc.exclusion.matrixRecordKeys + ', spot keys ' + doc.exclusion.matrixSpotKeys + '.', '',
    '## Strata (format x street)', '', '| format | street | quota | eligible | drawn | shortfall |', '|---|---|---:|---:|---:|---:|');
  for (const s of doc.strata) o.push('| ' + s.format + ' | ' + s.street + ' | ' + s.quota + ' | ' + s.eligible + ' | ' + s.drawn + ' | ' + s.shortfall + ' |');
  o.push('', '## Decisions', '', '| id | source | hand | action | live | hero | pot at start (BB) | effective stack (BB) | tags |', '|---|---|---:|---:|---:|---|---:|---:|---|');
  for (const d of doc.decisions) o.push('| `' + d.id + '` | ' + d.source + ' | ' + d.hand + ' | ' + d.actionIndex + ' | ' + d.live + ' | ' + d.heroPosition + ' | ' + d.startingPotBB + ' | ' + d.effectiveStackBB + ' | ' + d.tags.join(', ') + ' |');
  return o.join('\n') + '\n';
}

function parseArgs(argv) {
  const o = { seed: DEFAULT_SEED };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--md') o.md = next(); else if (a === '--check') o.check = next();
    else if (a === '--seed') { o.seed = Number(next()); if (!(Number.isSafeInteger(o.seed) && o.seed >= 0)) throw usage('--seed: a whole number'); }
    else throw usage('unknown argument ' + a);
  }
  if (!o.out && !o.check) throw usage('--out SET.json or --check SET.json is required');
  return o;
}
function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  if (o.check) {
    const old = fs.readFileSync(o.check, 'utf8'), seed = JSON.parse(old).seed;
    const text = serialise(buildSet({ seed }));
    const same = text === old;
    out('RESULT: ' + (same ? 'SAME' : 'DIFFERENT') + ': the rebuilt unseen set (seed ' + seed + ') ' + (same ? 'is byte for byte ' : 'differs from ') + o.check + ' (SHA-256 ' + sha256(text) + ')\n');
    return same ? 0 : 1;
  }
  const doc = buildSet({ seed: o.seed });
  fs.writeFileSync(o.out, serialise(doc));
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(doc));
  const short = doc.strata.filter((s) => s.shortfall > 0);
  out('RESULT: ' + doc.total + ' decisions (' + JSON.stringify(doc.byStreet) + ', ' + JSON.stringify(doc.byFormat) + '), fingerprint ' + doc.fingerprint + (short.length ? '; SHORTFALL in ' + short.map((s) => s.format + ' ' + s.street + ' ' + s.shortfall).join(', ') : '') + '\n');
  return doc.total >= MIN_DECISIONS ? 0 : 1;
}

module.exports = Object.freeze({ TOOL, FORMAT, VERSION, DEFAULT_SEED, DEFAULT_SET, SOURCES, QUOTAS, STREET_ORDER, FORMAT_ORDER, TOOLS_OF_SETS, EXCLUSION, MIN_DECISIONS, spotKey, excludedSources, matrixExclusions,
  loadSource, candidatesOf, drawHash, draw, buildSet, serialise, loadSet, cellsOfSet, renderMarkdown, parseArgs, main });

if (require.main === module) process.exitCode = main(process.argv.slice(2));
