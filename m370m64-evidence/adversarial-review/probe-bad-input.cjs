const fs = require('fs');
const ROOT = '/home/user/work/dev64/EightMax-Test-Workbench';
const A = require(ROOT + '/analysis/analyzer.cjs'), R = require(ROOT + '/src/solver-analysis-result.js');
const HR = require(ROOT + '/src/hand-replay.js'), RH = require(ROOT + '/src/recorded-hand.js'), T = require(ROOT + '/src/solver-translate-535.js'), DV = require(ROOT + '/src/decision-validator.js'), CS = require(ROOT + '/analysis/chart-source.cjs');
process.on('unhandledRejection', (e) => { console.log('UNHANDLED REJECTION', e); });
const line = fs.readFileSync(ROOT + '/tests/fixtures/m64/charts/hands.jsonl', 'utf8').split('\n')[0];
const good = JSON.parse(line);
const weird = [null, undefined, 42, 'x', '', '{}', '[]', [], {}, { game: null }, Object.create(null), JSON.parse('{"__proto__":{"ok":true}}'),
  Object.assign(JSON.parse(line), { actions: null }), Object.assign(JSON.parse(line), { players: 'x' }), Object.assign(JSON.parse(line), { board: [1, 2] }),
  Object.assign(JSON.parse(line), { hand: 1e300 }), line + '\n' + line, '{"a":' + '['.repeat(5000) + ']'.repeat(5000) + '}'];
const ks = [0, -1, 1.5, 1e9, '3', null, NaN, Infinity, 7];
(async () => {
  const an = A.createAnalyzer({ cache: false, env: {}, workBase: '/tmp/claude-0/review64/wb2' });
  let n = 0, bad = 0;
  for (const rec of weird) for (const k of ks) {
    n++;
    let r; try { r = await an.analyze(rec, k, { source: 'auto' }); } catch (e) { console.log('THREW', e.message); bad++; continue; }
    const v = R.validate(r);
    if (!v.ok || (r.source.kind !== 'none' && rec !== good)) { bad++; console.log('bad result', typeof rec, k, r.source.kind, v.problems.slice(0, 3)); }
  }
  // pure modules with junk
  for (const x of [null, {}, { ok: true }, { ok: true, format: {}, legal: {} }, { kind: 'eightmax-workbench-decision-point', version: 1, ok: true }]) {
    for (const f of [() => T.translate(x), () => DV.validate(x, {}), () => DV.legalActionsFromDecisionPoint(x), () => HR.classify(x), () => CS.lookup(x), () => R.decisionPointSummary(x), () => T.mapNodeActions(x, {}), () => T.checkNode(x, {})]) {
      n++; try { f(); } catch (e) { bad++; console.log('pure threw', e.message); }
    }
  }
  console.log('calls', n, 'problems', bad);
  an.close();
})();
