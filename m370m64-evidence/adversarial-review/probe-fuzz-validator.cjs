// Differential check: decision-validator legality vs HandLedger.apply (independent oracle) on every decision point of the sample hands.
const fs = require('fs');
const ROOT = '/home/user/work/dev64/EightMax-Test-Workbench';
const RH = require(ROOT + '/src/recorded-hand.js'), HR = require(ROOT + '/src/hand-replay.js'), LG = require(ROOT + '/src/hand-ledger.js'), DV = require(ROOT + '/src/decision-validator.js');
const files = [ROOT + '/examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl', ROOT + '/tests/fixtures/m64/charts/hands.jsonl'];
let dps = 0, cands = 0, mismatch = [];
function ledgerAt(rec, k) {
  const L = new LG.HandLedger(HR.ledgerConfig(rec)), board = rec.board.map(RH.cardFromString);
  const deal = () => { while (L.status === 'awaiting-board') { const need = L.street === 0 ? 3 : 1; L.dealBoard(board.slice(L.board.length, L.board.length + need)); } };
  for (let j = 0; j < k; j++) { deal(); const a = rec.actions[j]; L.apply({ seat: a.seat, type: a.type, amount: a.to }); }
  deal(); return L;
}
for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
  const rec = JSON.parse(line);
  for (let k = 0; k < rec.actions.length; k++) {
    const dp = HR.decisionPoint(rec, k); if (!dp.ok) continue; dps++;
    const Lg = dp.legal, bet = dp.hero.streetBet, cb = dp.currentBet;
    const tos = new Set([0, bet, cb, cb + 1, Lg.minRaiseTo - 1, Lg.minRaiseTo, Lg.fullMinRaiseTo - 1, Lg.fullMinRaiseTo, Lg.maxRaiseTo - 1, Lg.maxRaiseTo, Lg.maxRaiseTo + 1, bet + Lg.callAmount, bet + Lg.callAmount - 1]);
    const tries = [['fold', bet], ['check', bet], ['call', bet + Lg.callAmount], ['call', bet + Lg.callAmount + 1], ['all-in', Lg.maxRaiseTo], ['all-in', Lg.maxRaiseTo - 1]];
    for (const t of tos) if (Number.isSafeInteger(t) && t >= 0) tries.push(['raise', t]);
    for (const [kind, to] of tries) {
      cands++;
      const a = { id: DV.actionId(kind, to), kind, toChips: to, toBB: to / dp.format.bb, frequency: 1, evBB: null, legal: true };
      const v = DV.validate(dp, { source: { kind: 'native-calculation', label: 'probe' }, actions: [a] });
      const legalCodes = v.problems.filter((p) => !['legal-flag-mismatch', 'node-missing'].includes(p.code));
      const dvLegal = legalCodes.length === 0;
      let ledgerLegal = true, L;
      try {
        L = ledgerAt(rec, k);
        const type = kind === 'all-in' ? 'raise' : kind;
        const e = L.apply({ seat: dp.hero.seat, type, amount: to });
        if (kind === 'call' && e.to !== to) ledgerLegal = false;            // a call must reach exactly the call total
        if (kind === 'all-in' && !e.allIn) ledgerLegal = false;
        if (kind === 'fold' || kind === 'check') { /* amount ignored by the ledger */ }
      } catch (e) { ledgerLegal = false; }
      if (dvLegal !== ledgerLegal) mismatch.push({ key: RH.recordKey(rec), k, kind, to, dvLegal, ledgerLegal, problems: v.problems.map((p) => p.code), legal: Lg });
    }
  }
}
console.log('decision points', dps, 'candidate actions', cands, 'mismatches', mismatch.length);
for (const m of mismatch.slice(0, 8)) console.log(JSON.stringify(m));
