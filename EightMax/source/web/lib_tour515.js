(function (EM) {
'use strict';
// 5.15: the tournament payoff model "tour-5.15-v1" - knockout / progressive-knockout bounties and future-game
// simulation of the next hands. The JavaScript mirror of native/tour515.hpp; the comment there defines the model.
//
//   V_0(x, h) = ICM(x) + (x_i / X) * (heads still out)             the "pool rule" (a model, see the native header)
//   V_d(x, h) = value of the next hand, played as the push/fold game of lib_pushfold.js among the players left at
//               the table (button one seat on), every outcome y worth: bounty cash paid in it + V_{d-1}(y, h')
//
// o = { start: [hand-start stacks, study seats first], seats: n, prizes: [...],
//       bounty: { share: 1 | 0.5 | k, heads: [one per player of start] },
//       fgs: { depth, table: [indices of start in position order], smallBlind, bigBlind, ante, anteType } }
const MODEL = 'tour-5.15-v1', MAX_DEPTH = 6, MAX_WORK = 2000;
const workOf = (nt, d) => { let w = 1; for (let i = 1; i < d; i++) w *= nt + 1.5 * nt * (nt - 1); return w; };
function tour515(o) {
  const start = Array.from(o.start, Number), n = o.seats | 0, prizes = Array.from(o.prizes, Number), players = start.length;
  if (players < 2 || players > 16 || n < 2 || n > 8 || n > players) throw new Error('The tournament model takes 2 to 8 study seats and at most 16 players');
  if (start.some(x => !(x > 0) || !Number.isFinite(x))) throw new Error('Every hand-start stack must be above 0');
  if (!prizes.length || prizes.length > players || prizes.some((x, i) => !Number.isFinite(x) || x < 0 || (i && x > prizes[i - 1]))) throw new Error('Enter descending prizes, at most one per player');
  const share = o.bounty ? +o.bounty.share : 0, depth = o.fgs ? o.fgs.depth | 0 : 0;
  if (!o.bounty && !depth) throw new Error('The tournament model needs bounties, future hands or both');
  if (!o.bounty && !(prizes[0] > 0)) throw new Error('Without bounties the first prize must be above 0');
  let heads = new Array(players).fill(0), headsTotal = 0;
  if (o.bounty) {
    if (!(share > 0 && share <= 1)) throw new Error('The bounty share paid at once must be above 0 and at most 1 (1 = knockout, 0.5 = progressive knockout)');
    heads = Array.from(o.bounty.heads || [], Number);
    if (heads.length !== players) throw new Error('Enter one bounty for every player (study seats first, then the other players)');
    if (heads.some(h => !Number.isFinite(h) || h < 0)) throw new Error('A bounty cannot be negative');
    if (!heads.some(h => h > 0)) throw new Error('At least one bounty must be above 0');
    for (const h of heads) headsTotal += h;
  }
  const table = depth ? Array.from(o.fgs.table || [], x => x | 0) : [], seatAt = new Array(n).fill(-1), otherStack = [], otherHead = [];
  const sb = depth && o.fgs.smallBlind != null ? +o.fgs.smallBlind : 0.5, bb = depth && o.fgs.bigBlind != null ? +o.fgs.bigBlind : 1, ante = depth && o.fgs.ante != null ? +o.fgs.ante : 0;
  const anteType = depth && (o.fgs.anteType === 'classic' || o.fgs.anteType === 'bba') ? o.fgs.anteType : 'none';
  let work = 0;
  if (depth) {
    if (depth < 1 || depth > MAX_DEPTH || depth !== +o.fgs.depth) throw new Error('Future hands: a whole number from 1 to 6');
    const nt = table.length, seen = new Array(players).fill(false);
    if (nt < 2 || nt > 8) throw new Error('Future hands need 2 to 8 players at the table, in position order');
    table.forEach((g, k) => { if (!(g >= 0 && g < players) || seen[g]) throw new Error('The table of the future hands lists every player once'); seen[g] = true; if (g < n) seatAt[g] = k; });
    if (seatAt.some(k => k < 0)) throw new Error('The table of the future hands must contain every study seat');
    for (let g = 0; g < players; g++) if (!seen[g]) { otherStack.push(start[g]); otherHead.push(heads[g]); }
    if (!(sb >= 0 && bb > 0 && sb <= bb && ante >= 0 && ante <= 10 && bb <= 1000)) throw new Error('Future hands: blinds need 0 <= small blind <= big blind and an ante from 0 to 10');
    work = workOf(nt, depth);
    if (work > MAX_WORK) { let most = 1; while (most < MAX_DEPTH && workOf(nt, most + 1) <= MAX_WORK) most++;
      throw new Error(`${depth} future hands at a table of ${nt} need up to ${work} future-hand solutions for one outcome of the studied hand (limit ${MAX_WORK}): at most ${most} hands at this table size`); }
  }
  const solved = new Map(); let solves = 0;
  const bounty = share > 0;
  // V_0 for the nt table players: ICM with the bust rule, plus the pool rule
  function base(nt, x, st, h, paid) {
    const res = Array.from(EM.icmWithBusts([...x, ...otherStack], [...st, ...otherStack], prizes.slice(0, paid)).slice(0, nt));
    if (bounty) {
      let pool = 0, chips = 0;
      for (let i = 0; i < nt; i++) if (x[i] > 1e-9) pool += h[i];
      for (let i = 0; i < nt; i++) chips += x[i];
      for (let i = 0; i < otherStack.length; i++) { pool += otherHead[i]; chips += otherStack[i]; }
      for (let i = 0; i < nt; i++) res[i] += x[i] / chips * pool;
    }
    return res;
  }
  function solveNext(d, m, stacks, hh, pays, top, report) {
    const ck = d + (top && depth === 1 ? 't' : '') + '|' + pays + '|' + stacks.join(',') + '|' + hh.join(',');
    if (!report && solved.has(ck)) return solved.get(ck);
    let unit = 0; for (let i = 0; i < pays; i++) unit += prizes[i];
    if (bounty) unit += headsTotal;
    let val = null;
    try {
      const g = EM.PushFold({ n: m, stacks, sb, bb, anteType, ante, model: 'icm', payouts: prizes.slice(0, pays), others: otherStack, unit,
        terminal: (v, w, l) => {
          const h2 = hh.slice(); let cash = 0;
          if (bounty && w >= 0 && l >= 0 && v[l] <= 1e-9) { cash = share * hh[l]; h2[w] += (1 - share) * hh[l]; h2[l] = 0; }
          const out = value(d - 1, m, Array.from(v), stacks, h2, pays, false);
          if (cash !== 0) out[w] += cash;
          return Float64Array.from(out);
        } });
      g.solve({ maxIter: top && depth === 1 ? 120 : 60, tol: 1e-7 });
      val = Array.from(g.values());
      if (report) Object.assign(report, { results: g.results(), iterations: g.iterations, unit });
    } catch (e) { if (!/all-in from posting/.test(String(e && e.message))) throw e; val = null; }
    if (solved.size >= 400000) solved.clear();
    solved.set(ck, val); solves++;
    return val;
  }
  // V_d for the nt table players in the position order of the hand that just ended (the last one was the big blind)
  function value(d, nt, x, st, h, paid, top) {
    const res = base(nt, x, st, h, paid);
    if (!d) return res;
    const order = [];
    for (let k = 1; k <= nt; k++) { const p = k % nt; if (x[p] > 1e-9) order.push(p); }
    const m = order.length;
    if (m < 2) return res;
    const left = m + otherStack.length, pays = Math.min(paid, left);
    if (!bounty) {
      let any = false, flat = true;
      for (let i = 0; i < pays; i++) { any = any || prizes[i] > 0; flat = flat && Math.abs(prizes[i] - prizes[0]) < 1e-12; }
      if (!any || (flat && left <= pays)) return res;
    }
    const val = solveNext(d, m, order.map(p => x[p]), order.map(p => h[p]), pays, top, null);
    if (val) order.forEach((p, k) => { res[p] = val[k]; });
    return res;
  }
  // The value of one outcome of the studied hand to the study seats. final[p]: the stack of seat p after the hand;
  // won[p] (read only for a seat without chips): bit mask of the seats that won the last pot seat p was in.
  function evaluate(final, won) {
    const fin = Array.from(final).slice(0, n), cash = new Array(n).fill(0), h = heads.slice(0, n); let lost = 0;
    if (bounty) for (let p = 0; p < n; p++) if (fin[p] <= 1e-9 && heads[p] > 0) {
      const w = ((won && won[p]) | 0) & ~(1 << p); let c = 0; for (let e = 0; e < n; e++) if (w >> e & 1) c++;
      h[p] = 0; lost += c ? share * heads[p] : heads[p];
      for (let e = 0; e < n; e++) if (w >> e & 1) { cash[e] += share * heads[p] / c; h[e] += (1 - share) * heads[p] / c; }
    }
    if (!depth) {
      const icm = EM.icmWithBusts([...fin, ...start.slice(n)], start, prizes).slice(0, n), out = new Float64Array(n);
      let all = 0; const pool = headsTotal - lost;
      for (let p = 0; p < n; p++) all += fin[p];
      for (let g = n; g < players; g++) all += start[g];
      for (let p = 0; p < n; p++) out[p] = icm[p] + (cash[p] + fin[p] / all * pool);
      return out;
    }
    const nt = table.length, x = [], st = [], hh = [];
    for (let k = 0; k < nt; k++) { const g = table[k]; st.push(start[g]); x.push(g < n ? fin[g] : start[g]); hh.push(g < n ? h[g] : heads[g]); }
    const res = value(depth, nt, x, st, hh, prizes.length, true), out = new Float64Array(n);
    for (let p = 0; p < n; p++) out[p] = res[seatAt[p]] + cash[p];
    return out;
  }
  // the first future hand after an outcome (for reports): players, stacks and the push/fold solution
  function nextHand(final, won) {
    if (!depth) return null;
    const fin = Array.from(final).slice(0, n), h = heads.slice();
    if (bounty) for (let p = 0; p < n; p++) if (fin[p] <= 1e-9) { const w = ((won && won[p]) | 0) & ~(1 << p); let c = 0; for (let e = 0; e < n; e++) if (w >> e & 1) c++; for (let e = 0; e < n; e++) if (w >> e & 1) h[e] += (1 - share) * heads[p] / c; h[p] = 0; }
    const nt = table.length, ids = [], x = [], hh = [];
    for (let k = 1; k <= nt; k++) { const g = table[k % nt], s = g < n ? fin[g] : start[g]; if (s > 1e-9) { ids.push(g); x.push(s); hh.push(h[g]); } }
    const report = {}, pays = Math.min(prizes.length, ids.length + otherStack.length);
    const val = ids.length >= 2 ? solveNext(depth, ids.length, x, hh, pays, true, report) : null;
    return { played: !!val, players: ids, stacks: x, values: val, ...report };
  }
  const native = { model: 'tour-5.15', start, others: start.slice(n), prizes,
    ...(bounty ? { bounty: { share, heads } } : {}),
    ...(depth ? { fgs: { depth, table, smallBlind: sb, bigBlind: bb, ante, anteType } } : {}) };
  const summary = [bounty ? (share === 1 ? 'knockout bounties' : share === 0.5 ? 'progressive-knockout bounties' : `bounties (${share} paid at once)`) : '', depth ? `${depth} future hand${depth > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
  return { model: MODEL, evaluate, nextHand, native, summary, share, heads, headsTotal, depth, table, work, players, get solves() { return solves; } };
}
// winners of the last pot of every seat that is out, from the pot list of a terminal (lib_pots.js layout)
function lastPotWinners(n, pots, scores, final) {
  const won = new Array(n).fill(0);
  for (let p = 0; p < n; p++) {
    if (final[p] > 1e-9) continue;
    let best = null;
    for (const pot of pots) if (pot.amount > 0 && pot.eligible.includes(p) && (!best || pot.eligible.length < best.eligible.length)) best = pot;
    if (!best) continue;
    let top = -Infinity; for (const e of best.eligible) if (scores[e] > top) top = scores[e];
    for (const e of best.eligible) if (scores[e] === top) won[p] |= 1 << e;
  }
  return won;
}
Object.assign(EM, { tour515, tour515Winners: lastPotWinners, TOUR515_MODEL: MODEL, TOUR515_MAX_WORK: MAX_WORK, tour515Work: workOf });
})(globalThis.EM || (globalThis.EM = {}));
