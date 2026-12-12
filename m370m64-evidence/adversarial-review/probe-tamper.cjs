const path = require('path'), fs = require('fs');
const ROOT = '/home/user/work/dev64/EightMax-Test-Workbench';
const U = require(ROOT + '/src/solver-analysis-ui.js');
const A = require(ROOT + '/analysis/analyzer.cjs');
const orig = JSON.parse(fs.readFileSync(ROOT + '/examples/solver-analysis/first-integration/workbench-result.json', 'utf8'));
console.log('orig kind', orig.source.kind, 'actions', orig.actions.map(a => [a.id, a.frequency, a.evBB]));
const t = JSON.parse(JSON.stringify(orig));
// fabricate: put 100% on the all-in, invent EVs
t.actions.forEach((a) => { a.frequency = a.kind === 'all-in' ? 1 : 0; a.evBB = a.kind === 'all-in' ? 9.99 : -1; });
const v0 = U.verifyResult(orig), v1 = U.verifyResult(t);
console.log('UI original verdict', v0.verdict, ' tampered verdict', v1.verdict);
console.log('UI tampered checks:', v1.checks.map(c => (c.notCheckable ? 'NC ' : c.ok ? 'ok ' : 'FAIL ') + c.name).join('\n  '));
(async () => {
  const an = A.createAnalyzer({ cache: false, workBase: '/tmp/claude-0/review64/wb' });
  const r = await an.verifyResult(t, {});
  console.log('analyzer.verifyResult (no recompute) tampered ok =', r.ok, 'failed checks:', r.checks.filter(c => !c.ok).map(c => c.name));
  an.close();
})();
