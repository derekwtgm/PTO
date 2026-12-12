// EightMax 5.28 (plan-5.28.json item 3): charts of the cash model cash-5.28-pt-v1 (web/lib_deep.js: cash-5.20-v1 with a
// rake growth factor per pot type) and its library web/lib_deeplib528.js. A copy of tools/gen_deep520.js (which keeps its
// bytes and still writes the library of cash-5.20-v1) with the model, the growth option and the library's names changed.
//
//   node gen_deep528.js chart --out <chart.json> --seats N --depth S [options]
//        one chart: solved with the library's stop rule, or a fixed number of iterations (--iterations)
//   node gen_deep528.js library [--out web/lib_deeplib528.js] --seats 8,6 --depths 100,150,200,250 [options] [--jobs J]
//        every chart of the library (EM.DEEP_LIB528), each one solved in its own process (cached in $EIGHTMAX_CHART_DIR or
//        build/charts528, reused when its configuration is the same)
//
// Options: --rate R --cap C (rake, R a fraction: 0.05; no --cap: no cap) --growth limped=G,raised=G,threeBet=G,fourBet=G
// (each G a number; default the model's values EM.DEEP_PT28_GROWTH: 2.4, 2.4, 1.856, 2.4), --ante none|classic:A|bba:A (default
// none), --maxIn 3|4, --cold (no --straddle: the model has none), --sizes open=2.5,sbOpen=3,iso=4,threeBetIP=3,threeBetOOP=4,fourBet=2.3,fiveBet=2.2,
// --tol T (preflop stop rule, bb per hand, default 0.0015), --maxIter M (default 8000), --iterations K (fixed count).
// The stop rule goes on until the packed chart (6-bit frequencies, as the library stores it) has an exploitability of at
// most 0.002 bb per hand, or fails (exit 1) when M iterations do not get there.
'use strict';
process.env.EXTRA_LIBS = 'lib_deep.js';
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const MODEL = 'cash-5.28-pt-v1', LIMIT = 0.002, TYPES = ['limped', 'raised', 'threeBet', 'fourBet'];
const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
// run-length coding of gen_deep.js: '.' + char + ALPH[run - 4]
function rle(s) { let o = ''; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 67) j++; const run = j - i; o += run >= 4 ? '.' + s[i] + ALPH[run - 4] : s.slice(i, j); i = j; } return o; }
function unrle(s) { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(ALPH.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; }

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (['straddle', 'cold', 'provisional'].includes(k)) o[k] = true;
    else { if (i + 1 >= argv.length) throw new Error('--' + k + ' needs a value'); o[k] = argv[++i]; }
  }
  return o;
}
// the growth factors by pot type, always written out in the chart configuration (so that a chart names its values)
function growthOf(g) {
  const t = { ...EM.DEEP_PT28_GROWTH };
  if (g != null) for (const part of String(g).split(',')) { const [k, v] = part.split('='); if (!TYPES.includes(k) || !(+v >= 1)) throw new Error('Bad growth ' + part + ' (limped=G,raised=G,threeBet=G,fourBet=G)'); t[k] = +v; }
  return t;
}
// the chart configuration (only the keys that are given: no key with a default value)
function cfgOf(o, n, S) {
  const cfg = { n, stack: S, model: MODEL };
  if (o.ante && o.ante !== 'none') { const [type, amt] = o.ante.split(':'); if (!['classic', 'bba'].includes(type) || !(+amt > 0)) throw new Error('--ante none|classic:A|bba:A'); cfg.anteType = type; cfg.ante = +amt; }
  if (o.straddle) throw new Error('Model ' + MODEL + ' has no straddle: straddled charts stay cash-5.20-v1 (tools/gen_deep520.js)');
  if (o.rate != null) { cfg.rake = { rate: +o.rate }; if (o.cap != null) cfg.rake.cap = +o.cap; cfg.rake.growth = growthOf(o.growth); }
  else if (o.cap != null || o.growth != null) throw new Error('--cap and --growth need --rate');
  if (o.straddle) cfg.straddle = true;
  if (o.maxIn != null) cfg.maxIn = +o.maxIn;
  if (o.cold) cfg.cold = true;
  if (o.sizes) for (const part of o.sizes.split(',')) { const [k, v] = part.split('='); if (!['open', 'sbOpen', 'iso', 'threeBetIP', 'threeBetOOP', 'fourBet', 'fiveBet'].includes(k) || !(+v > 0)) throw new Error('Bad size ' + part); cfg[k] = +v; }
  return cfg;
}

function solveChart(cfg, o) {
  const t0 = Date.now(), m = EM.DeepTree(cfg), maxIter = +o.maxIter || 8000, fixed = o.iterations != null ? +o.iterations : null;
  let tol = +o.tol || 0.0015, ex = Infinity, exq = Infinity, pack = null;
  const log = () => console.log('  ' + cfg.n + ' seats ' + cfg.stack + ' bb: ' + m.iterations + ' it, ' + ex.toFixed(5) + ' bb, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  for (;;) {
    if (fixed != null) { while (m.iterations < fixed) { m.iterate(Math.min(25, fixed - m.iterations)); if (m.iterations % 250 === 0) { ex = m.exploitability(); log(); } } ex = m.exploitability(); }
    else while (m.iterations < maxIter) { m.iterate(25); ex = m.exploitability(); if (m.iterations % 250 === 0) log(); if (ex < tol) break; }
    pack = m.pack();
    const q = EM.DeepTree(cfg); q.load(pack); exq = q.exploitability();
    if (fixed != null || exq <= LIMIT) break;
    if (m.iterations >= maxIter) throw new Error(cfg.n + ' seats ' + cfg.stack + ' bb: the packed chart has an exploitability of ' + exq.toFixed(5) + ' bb after ' + m.iterations + ' iterations (' + LIMIT + ' needed); raise --maxIter');
    tol *= 0.7;
  }
  const out = { release: '5.28', model: MODEL, n: cfg.n, stack: cfg.stack, cfg, iterations: m.iterations, exploitability: ex, exploitabilityPacked: exq, meetsLimit: exq <= LIMIT,
    rake: m.rake, growth: m.growth, straddle: m.straddle, maxIn: m.maxIn, cold: m.cold, sizes: m.sizes, nodes: m.nodes.length, decisions: m.decisions,
    seconds: (Date.now() - t0) / 1000, stopRule: fixed != null ? { iterations: fixed } : { tol: +o.tol || 0.0015, packedAtMost: LIMIT, maxIter }, pack };
  console.log(cfg.n + ' seats ' + cfg.stack + ' bb: ' + m.iterations + ' iterations, exploitability ' + ex.toFixed(5) + ' bb, packed ' + exq.toFixed(5) + ' bb, ' + out.seconds.toFixed(0) + ' s');
  return out;
}

function library(o) {
  const seats = (o.seats || '8,6').split(',').map(Number), depths = (o.depths || '100,150,200,250').split(',').map(Number).sort((a, b) => a - b);
  if (o.rate == null) throw new Error('The library is raked: give --rate and --cap');
  const outFile = path.resolve(o.out || path.join(__dirname, '../web/lib_deeplib528.js'));
  const dir = path.resolve(process.env.EIGHTMAX_CHART_DIR || path.join(__dirname, '../build/charts528')); fs.mkdirSync(dir, { recursive: true });
  const jobs = [];
  for (const n of seats) for (const S of depths) {
    const cfg = cfgOf(o, n, S), id = crypto.createHash('sha256').update(JSON.stringify(cfg)).digest('hex').slice(0, 12);
    jobs.push({ n, S, cfg, file: path.join(dir, 'cash528-' + n + '-' + S + '-' + id + '.json') });
  }
  const pass = ['--tol', '--maxIter', '--rate', '--cap', '--growth', '--ante', '--maxIn', '--sizes'].flatMap(k => (o[k.slice(2)] != null ? [k, String(o[k.slice(2)])] : [])).concat(o.straddle ? ['--straddle'] : [], o.cold ? ['--cold'] : []);
  const J = +o.jobs || 1, todo = jobs.filter(j => !fs.existsSync(j.file));
  return new Promise((resolve, reject) => {
    let running = 0, k = 0, failed = null;
    const next = () => {
      if (failed) { if (!running) reject(failed); return; }
      if (k >= todo.length) { if (!running) resolve(); return; }
      while (running < J && k < todo.length) {
        const j = todo[k++]; running++;
        const child = cp.spawn(process.execPath, [__filename, 'chart', '--out', j.file + '.tmp', '--seats', String(j.n), '--depth', String(j.S), ...pass], { stdio: ['ignore', 'inherit', 'inherit'] });
        child.on('exit', (code) => { running--; if (code) failed = new Error('the chart ' + j.n + ' seats ' + j.S + ' bb failed (exit ' + code + ')'); else fs.renameSync(j.file + '.tmp', j.file); next(); });
      }
    };
    next();
  }).then(() => {
    const charts = {}, growth = growthOf(o.growth);
    for (const j of jobs) {
      const c = JSON.parse(fs.readFileSync(j.file, 'utf8'));
      if (JSON.stringify(c.cfg) !== JSON.stringify(j.cfg)) throw new Error(j.file + ' was solved for another configuration');
      // a chart ships only if its packed exploitability is at most 0.002 bb and it loads to its recorded value
      const q = EM.DeepTree(j.cfg); q.load(unrle(rle(c.pack))); const ex = q.exploitability();
      if (!(c.exploitabilityPacked <= LIMIT) || ex !== c.exploitabilityPacked) throw new Error(j.n + ' seats ' + j.S + ' bb: packed exploitability ' + c.exploitabilityPacked + ', loads to ' + ex);
      (charts[j.n] || (charts[j.n] = {}))[j.S] = { data: rle(c.pack), meta: { model: MODEL, rake: c.rake, growth: c.growth, iterations: c.iterations, ex, straddle: c.straddle, maxIn: c.maxIn, cold: c.cold, ante: j.cfg.anteType ? j.cfg.anteType + ' ' + j.cfg.ante : 'none', nodes: c.nodes } };   // no seconds: the file is reproducible
    }
    const base = cfgOf(o, 0, 0); delete base.n; delete base.stack;
    const lib = { model: MODEL, alph: ALPH, ...(o.provisional ? { provisional: true } : {}), seats, depths, rake: { rate: base.rake.rate, ...(base.rake.cap != null ? { cap: base.rake.cap } : {}) }, growth, base, charts };
    const js = "(function (EM) {\n'use strict';\n// Preflop chart model " + MODEL + " (5.28, cash games, rake growth per pot type): " + seats.join(' and ') + " seats, " + depths.join(', ') + " bb, rake " + (base.rake.rate * 100) + "%" + (base.rake.cap != null ? " capped at " + base.rake.cap + " bb" : " without a cap") +
      ", growth " + JSON.stringify(growth) + (o.provisional ? " (PROVISIONAL: growth not measured yet)" : "") + ". Written by tools/gen_deep528.js; run-length coded.\nEM.DEEP_LIB528 = " + JSON.stringify(lib) + ";\n})(globalThis.EM || (globalThis.EM = {}));\n";
    fs.writeFileSync(outFile, js);
    console.log('wrote ' + outFile + ', ' + js.length + ' bytes: ' + jobs.map(j => j.n + 'x' + j.S + ' ' + charts[j.n][j.S].meta.ex.toFixed(5)).join(', '));
  });
}

module.exports = { MODEL, LIMIT, cfgOf, growthOf, solveChart, rle, unrle };
if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  const fail = (e) => { console.error(e.stack || String(e)); process.exit(1); };
  try {
    const o = args(rest);
    if (cmd === 'chart') {
      if (!o.out || !o.seats || !o.depth) throw new Error('usage: node gen_deep528.js chart --out <chart.json> --seats N --depth S [options]');
      const res = solveChart(cfgOf(o, +o.seats, +o.depth), o);
      fs.writeFileSync(o.out, JSON.stringify(res));
    } else if (cmd === 'library') library(o).catch(fail);
    else { console.error('usage: node gen_deep528.js chart|library ... (see the head of this file)'); process.exit(2); }
  } catch (e) { fail(e); }
}
