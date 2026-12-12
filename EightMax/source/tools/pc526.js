// EightMax 5.26: the run for the user's PC (plan-5.26.json items 9 and 10), resumable: every finished step is kept.
//   node pc526.js <work-dir> <mwcli> [quick]
// Item 10 first: the three-way pot HJ open / SB call / BB call, six-max 25 bb, against a solve on 24 flops (amendment 2).
// Item 9 only when tools/kit526/extension.json exists (the benchmark of 5.26 passed): per chart the 8 most frequent
// single-raised and 3-bet heads-up pots, fitted in rounds, then checked on the 64 held-out flops.
// "quick" (the hosted Windows check): 1 three-way flop with 2M updates, no extension.
'use strict';
const P = require('./pf526.js'), P19 = require('./pf519.js'), EM = globalThis.EM;
const fs = require('fs'), path = require('path');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const [work, mw, mode] = process.argv.slice(2), quick = mode === 'quick', kit = path.join(__dirname, 'kit526');
const log = (s) => { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; console.log(line); fs.appendFileSync(path.join(work, 'progress.log'), line + '\n'); };
const step = async (name, fn) => { const m = path.join(work, 'steps', name + '.done'); if (fs.existsSync(m)) return; log('start ' + name); const t0 = Date.now(); await fn(); fs.mkdirSync(path.dirname(m), { recursive: true }); fs.writeFileSync(m, String((Date.now() - t0) / 1000)); log('done  ' + name + ' (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)'); };
const S4_TOL = 1.0, MAX_ROUNDS = 4, K = 8;

function selectPots(dir) {
  const { m } = P.loadChart(dir, 'E'), rows = []; let tot = 0;
  P19.visit(m, (nd, reach, mass) => { if (nd.type !== 2 || nd.allIn) return; tot += mass; if (nd.players.length !== 2) return; const r = nd.line.filter(e => e.kind >= 2).length; if (r === 1 || r === 2) rows.push({ key: nd.key, mass, raises: r, text: nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ') }); });
  rows.sort((a, b) => b.mass - a.mass);
  const pots = rows.slice(0, K).map(r => ({ ...r, shareOfFlops: r.mass / tot }));
  W(path.join(dir, 'pots.json'), { K, pots, shareOfFlops: pots.reduce((a, r) => a + r.shareOfFlops, 0) });
  return pots;
}
async function extendChart(n, S, flops) {
  const dir = path.join(work, 'ext-' + n + '-' + S), tag = n + '-max ' + S + ' bb';
  fs.mkdirSync(dir, { recursive: true });
  await step('ext-' + n + '-' + S + '-E', () => { process.env.PF526_TOL = '0.0015'; process.env.PF526_MAXIT = '3000'; P.chart(dir, n, S, 'E'); });
  const pots = fs.existsSync(path.join(dir, 'pots.json')) ? J(path.join(dir, 'pots.json')).pots : selectPots(dir), keys = pots.map(p => p.key);
  const st = fs.existsSync(path.join(dir, 'rounds.json')) ? J(path.join(dir, 'rounds.json')) : { rounds: [] };
  for (let r = 1; r <= MAX_ROUNDS; r++) {
    const prev = r === 1 ? 'E' : 'R' + (r - 1), sub = path.join(dir, 'r' + r);
    if (st.stoppedAfter) break;
    await step('ext-' + n + '-' + S + '-r' + r + '-refs', () => P.refs(dir, prev, keys, sub));
    await step('ext-' + n + '-' + S + '-r' + r + '-solve', () => P.solve(sub, flops, ['A']));
    await step('ext-' + n + '-' + S + '-r' + r + '-chart', () => {
      for (const k of keys) P.fit(sub, flops, 'A', k);
      P.tables(sub, 'A', keys, path.join(sub, 'tables.json'));
      process.env.PF526_TOL = '0.0015'; process.env.PF526_MAXIT = '3000'; P.chart(dir, n, S, 'R' + r, path.join(sub, 'tables.json'));
      if (r >= 2) {
        const a = P.s4vector(P19.chartStats(P.loadChart(dir, 'R' + (r - 1)).m)), b = P.s4vector(P19.chartStats(P.loadChart(dir, 'R' + r).m)), d = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
        st.rounds.push({ from: r - 1, to: r, largestMove: d, agree: d < S4_TOL }); log(tag + ': round ' + (r - 1) + ' -> ' + r + ' largest move ' + d.toFixed(2) + ' points');
        if (d < S4_TOL) st.stoppedAfter = r;
      }
      if (r === MAX_ROUNDS && !st.stoppedAfter) st.stoppedAfter = r;
      W(path.join(dir, 'rounds.json'), st);
    });
  }
  const last = st.stoppedAfter, sub = path.join(dir, 'r' + last);
  // held out: the ranges the last round's fit used (chart R(last-1) or E), so that the fit and the estimate are compared on the same ranges
  await step('ext-' + n + '-' + S + '-heldout', async () => {
    await P.solve(sub, flops, ['H']);
    const res = keys.map(k => P.compare1(sub, flops, k, 'A')), passed = res.filter(x => x.pass).length, agree = st.rounds.length > 0 && st.rounds[st.rounds.length - 1].agree;
    const out = { chart: tag, n, S, rounds: st.rounds, lastRound: last, pots: res.map(x => ({ pot: x.pot, pass: x.pass, D: x.D, maeEstimate: x.point.maeEst, maeFit: x.point.maeFit })), passed, of: res.length,
      heldOutOk: passed >= 0.8 * res.length, roundsAgree: agree, shownFirst: passed >= 0.8 * res.length && agree };
    W(path.join(dir, 'verdict.json'), out);
    log(tag + ': held-out PASS on ' + passed + ' of ' + res.length + ' pots, last rounds ' + (agree ? 'agree' : 'do NOT agree') + ' -> ' + (out.shownFirst ? 'the new chart may be shown first' : 'the 5.18 chart stays first'));
  });
}

(async () => {
  fs.mkdirSync(work, { recursive: true });
  const flops = path.join(work, 'flops.json');
  if (!fs.existsSync(flops)) P.draw(flops);
  const ref = J(path.join(kit, 'flops-check.json'));
  if (JSON.stringify(J(flops).flops.map(f => f.text)) !== JSON.stringify(ref.flops)) throw new Error('the flops drawn here are not the flops of plan-5.26.json');
  log('EightMax 5.26 PC run in ' + work + (quick ? ' (quick)' : ''));
  // ---- item 10 ----
  const t = path.join(work, 'three-6-25');
  await step('three-chart', () => { process.env.PF526_TOL = '0.0005'; process.env.PF526_MAXIT = '6000'; P.chart(t, 6, 25, 'E'); });
  await step('three-prep', () => P.threePrep(t, flops, quick ? 1 : 24));
  await step('three-run', () => P.threeRun(t, mw, quick ? 2000000 : +(process.env.PF526_THREE_DEALS || 100000000), 3));
  await step('three-report', () => P.threeReport(t, path.join(kit, 'benchmark-compare.json')));
  // ---- item 9 ----
  const ext = path.join(kit, 'extension.json');
  if (!quick && fs.existsSync(ext)) for (const c of J(ext).charts) await extendChart(c.n, c.S, flops);
  else log(quick ? 'quick run: no extension' : 'no extension: the benchmark of 5.26 did not pass (item 9 runs only if it passes)');
  log('FINISHED');
})().catch(e => { log('FAILED: ' + (e.stack || e)); process.exit(1); });
