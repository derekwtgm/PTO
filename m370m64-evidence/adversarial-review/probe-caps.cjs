const fs = require('fs');
const ROOT = '/home/user/work/dev64/EightMax-Test-Workbench';
const RH = require(ROOT + '/src/recorded-hand.js'), HR = require(ROOT + '/src/hand-replay.js'), T = require(ROOT + '/src/solver-translate-535.js'), CS = require(ROOT + '/analysis/chart-source.cjs');
const lines = fs.readFileSync(ROOT + '/tests/fixtures/m64/charts/hands.jsonl', 'utf8').split('\n').filter(Boolean);
const rec = JSON.parse(lines[30]);
console.log('game.rake', JSON.stringify(rec.game.rake), 'dealtIn', rec.game.dealtIn, 'result', rec.result === null ? 'null (unfinished)' : 'set');
const k = rec.source && rec.source.scenario ? rec.source.scenario.heroActionIndex : rec.actions.length;
for (const caps of [null, { '8': 100 }, { '8': 0 }]) {
  const r = JSON.parse(JSON.stringify(rec)); if (caps) r.game.rake.capsByPlayers = caps;
  const v = RH.validate(r), dp = HR.decisionPoint(r, k);
  const L = CS.lookup(dp), tr = T.translate(dp);
  console.log('capsByPlayers', JSON.stringify(caps), '| record valid', v.ok, '| dp.ok', dp.ok, '| dp.format.rake', JSON.stringify(dp.format && dp.format.rake),
    '| chart lookup ok', L.ok, L.ok ? L.source.chartId + ' label: ' + L.source.label : (L.reasons || []).slice(0, 2).join(' / '),
    '| translate ok', tr.ok, tr.ok ? 'spec.cash=' + JSON.stringify(tr.spec.cash) : tr.code);
}
