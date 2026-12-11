(function (EM) {
'use strict';
// Malmuth-Harville ICM, exact via dynamic programming over finishing sets.
// Only finishing sets smaller than the number of paid places can pay, so the DP
// visits just those sets, in the same increasing order and with the same
// floating-point operations as the full 2^n sweep (results are bit-identical):
// with 16 players and 3 paid places that is 137 sets instead of 65,536.
const icmScratch=new Map();   // n -> reusable probability table (zeroed after each use)
const popcount=x=>{let c=0;while(x){x&=x-1;c++;}return c;};
function icmRaw(stacks, payouts) {
  const n = stacks.length;
  const res = new Float64Array(n);
  if (n === 0) return res;
  if (n > 16) throw new Error('ICM supports up to 16 players');
  const P = Math.min(payouts.length, n);
  let total = 0; for (const s of stacks) total += s;
  const size = 1 << n;
  // Sparse sweep only when it visits a small share of the 2^n sets.
  let sets = 0, c = 1; for (let k = 0; k < P; k++) { sets += c; c = c * (n - k) / (k + 1); }
  if (sets * 6 > size) return icmRawReference(stacks, payouts);
  let prob = icmScratch.get(n);
  if (!prob) { prob = new Float64Array(size); icmScratch.set(n, prob); }
  const touched = [0];
  prob[0] = 1;
  for (let mask = 0; mask < size;) {
    const pm = prob[mask];
    if (pm !== 0) {
      const k = popcount(mask);
      // msum as the full sweep builds it: 0 + stacks from the highest set bit down
      let msum = 0;
      for (let b = n - 1; b >= 0; b--) if (mask & (1 << b)) msum = msum + stacks[b];
      const rem = total - msum;
      if (rem > 1e-12) {
        const pay = payouts[k];
        for (let i = 0; i < n; i++) {
          if (mask & (1 << i)) continue;
          const p = pm * stacks[i] / rem;
          if (p === 0) continue;
          res[i] += p * pay;
          const to = mask | (1 << i);
          if (prob[to] === 0) touched.push(to);
          prob[to] += p;
        }
      }
    }
    // next mask in increasing order with fewer than P set bits (the full sweep skips the rest)
    let next = mask + 1;
    while (next < size && popcount(next) >= P) next += next & -next;
    mask = next;
  }
  for (const m of touched) prob[m] = 0;
  return res;
}
// The original full sweep, kept as a reference for tests.
function icmRawReference(stacks, payouts) {
  const n = stacks.length;
  const res = new Float64Array(n);
  if (n === 0) return res;
  if (n > 16) throw new Error('ICM supports up to 16 players');
  const P = Math.min(payouts.length, n);
  let total = 0; for (const s of stacks) total += s;
  const size = 1 << n;
  const prob = new Float64Array(size), msum = new Float64Array(size), pc = new Uint8Array(size);
  prob[0] = 1;
  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask, rest = mask ^ low;
    msum[mask] = msum[rest] + stacks[31 - Math.clz32(low)];
    pc[mask] = pc[rest] + 1;
  }
  for (let mask = 0; mask < size; mask++) {
    const pm = prob[mask];
    if (pm === 0) continue;
    const k = pc[mask];
    if (k >= P) continue;
    const rem = total - msum[mask];
    if (rem <= 1e-12) continue;
    const pay = payouts[k];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) continue;
      const p = pm * stacks[i] / rem;
      if (p === 0) continue;
      res[i] += p * pay;
      prob[mask | (1 << i)] += p;
    }
  }
  return res;
}

// finalStacks may contain busted (0) players; they take the lowest open places,
// ordered by starting stack (bigger starting stack finishes higher).
function icmWithBusts(finalStacks, startStacks, payouts) {
  const n = finalStacks.length;
  const alive = [], busted = [];
  for (let i = 0; i < n; i++) (finalStacks[i] > 1e-9 ? alive : busted).push(i);
  const res = new Float64Array(n);
  const eq = icmRaw(alive.map(i => finalStacks[i]), payouts.slice(0, alive.length));
  alive.forEach((p, k) => { res[p] = eq[k]; });
  busted.sort((a, b) => startStacks[b] - startStacks[a]);
  for (let k = 0; k < busted.length;) {
    let end = k + 1;
    while (end < busted.length && Math.abs(startStacks[busted[end]] - startStacks[busted[k]]) < 1e-9) end++;
    let pool = 0;
    for (let j = k; j < end; j++) pool += payouts[alive.length + j] || 0;
    for (let j = k; j < end; j++) res[busted[j]] = pool / (end - k);
    k = end;
  }
  return res;
}

function parseNumberList(str) {
  return (str || '').split(/[\s,;]+/).filter(Boolean).map(x => {
    const v = parseFloat(x.replace(/[$%]/g, ''));
    if (!(v >= 0)) throw new Error('Not a number: "' + x + '"');
    return v;
  });
}

// Tournament utility is applied to each complete chip outcome, never to an
// average chip stack. Other players retain their entered stacks throughout.
function multiwayICM(cfg, stacks, prior, n, ownAnte) {
  if (!cfg.icm) return null;
  if (cfg.icm.model === 'satellite-field') return multiwaySatelliteField(cfg, stacks, prior, n, ownAnte);   // 5.13
  if (cfg.icm.model !== undefined) throw Error('Unknown ICM model');
  if (cfg.icm.bounty || cfg.icm.fgs) return multiwayTour515(cfg, stacks, prior, n, ownAnte);   // 5.15
  const payouts=cfg.icm.payouts, others=cfg.icm.others || [], count=n+others.length;
  if (!Array.isArray(others) || others.some(x=>!Number.isFinite(x)||x<=0) || count>16)
    throw Error('ICM needs positive other-player stacks and at most 16 players total');
  if (count<Math.max(cfg.dealt??n,n+(cfg.folded?.length||0)))
    throw Error('Include all other remaining players in ICM, including the seats that folded');
  if (!Array.isArray(payouts) || !payouts.length || payouts.length>count ||
      payouts.some((x,i)=>!Number.isFinite(x)||x<0||(i && x>payouts[i-1])) || !(payouts[0]>0))
    throw Error('Enter positive, descending remaining payouts; use zero for unpaid places');
  const own=ownAnte || Array.from({length:n},()=>cfg.dealt===undefined?0:0.1);
  const original=cfg.icm.startStacks || stacks.map((s,p)=>s+prior[p]+own[p]);
  if (!Array.isArray(original)||original.length!==n||original.some((s,p)=>!Number.isFinite(s)||s<=0||s+1e-8<stacks[p]+prior[p]+own[p]))
    throw Error('ICM hand-start stacks must cover the chips behind and earlier wagers');
  const start=[...original,...others], cache=new Map(), pool=payouts.reduce((a,b)=>a+b,0);
  function evaluate(final) {
    const key=Array.from(final).join(',');
    let value=cache.get(key);
    if (!value) {
      value=Float64Array.from(icmWithBusts([...final,...others],start,payouts).slice(0,n));
      if(cache.size>=65536)cache.delete(cache.keys().next().value); // about 10 MB for six seats
      cache.set(key,value);
    }
    return value;
  }
  return {evaluate,native:{start,payouts,others},unit:'prize units',utility:'icm',prizePool:pool,
    reportThreshold:pool*0.001,players:count};
}
// 5.15: the multiway study's utility under the tournament payoff model tour-5.15-v1 (lib_tour515.js):
//   {icm:{payouts, others, bounty:{kind:'ko'|'pko'|share, heads:[seats..., others...] | one number}, fgs:{depth, table?}}}
// fgs.table (indices of [seats..., others...] in position order) defaults, for a preflop study, to the players dealt
// in: the first (dealt - seats) of "others" are the seats that folded before the study, earliest position first,
// then the study's seats. Future hands use 0.5/1 blinds and the study's ante.
function multiwayTour515(cfg, stacks, prior, n, ownAnte) {
  const I = cfg.icm, payouts = I.payouts, others = I.others || [], count = n + others.length;
  if (!Array.isArray(others) || others.some(x => !Number.isFinite(x) || x <= 0) || count > 16) throw Error('ICM needs positive other-player stacks and at most 16 players total');
  if (count < Math.max(cfg.dealt ?? n, n + (cfg.folded?.length || 0))) throw Error('Include all other remaining players in ICM, including the seats that folded');
  if (!Array.isArray(payouts) || !payouts.length || payouts.length > count || payouts.some((x, i) => !Number.isFinite(x) || x < 0 || (i && x > payouts[i - 1])) || (!(payouts[0] > 0) && !I.bounty))
    throw Error('Enter positive, descending remaining payouts; use zero for unpaid places');
  const own = ownAnte || Array.from({ length: n }, () => cfg.dealt === undefined ? 0 : 0.1);
  const original = I.startStacks || stacks.map((s, p) => s + prior[p] + own[p]);
  if (!Array.isArray(original) || original.length !== n || original.some((s, p) => !Number.isFinite(s) || s <= 0 || s + 1e-8 < stacks[p] + prior[p] + own[p])) throw Error('ICM hand-start stacks must cover the chips behind and earlier wagers');
  const start = [...original, ...others];
  let bounty = null, fgs = null;
  if (I.bounty) {
    const share = I.bounty.share !== undefined ? +I.bounty.share : I.bounty.kind === 'ko' ? 1 : 0.5;
    const h = I.bounty.heads, heads = Array.isArray(h) ? (h.length === 1 ? Array(count).fill(+h[0]) : h.map(Number)) : Array(count).fill(+h);
    if (heads.length !== count) throw Error('Enter one bounty for all, or one for every player: the study seats in order, then the other players in the order of their stacks (' + count + ' in all)');
    bounty = { share, heads };
  }
  if (I.fgs && +I.fgs.depth) {
    let table = I.fgs.table;
    if (!table) {
      if (!cfg.preflop || cfg.dealt === undefined) throw Error('Future hands are available for preflop studies (the table and its positions must be known)');
      const early = cfg.dealt - n; table = [...Array.from({ length: early }, (_, i) => n + i), ...Array.from({ length: n }, (_, i) => i)];
    }
    const am = EM.anteModel(cfg);
    fgs = { depth: +I.fgs.depth, table, smallBlind: 0.5, bigBlind: 1, ante: am.amount, anteType: am.type };
  }
  const M = EM.tour515({ start, seats: n, prizes: payouts, bounty, fgs }), cache = new Map(), pool = payouts.reduce((a, b) => a + b, 0) + M.headsTotal;
  // final: chips of the seats after the hand; pots and scores (lib_pots.js) say who won the last pot of a seat that is out
  function evaluate(final, pots, scores) {
    const won = bounty && pots ? EM.tour515Winners(n, pots, scores, final) : null;
    if (bounty && !pots && Array.from(final).some(x => !(x > 1e-9))) throw Error('This engine path does not report who won a pot; bounties need the native engine or the pot list');
    const key = Array.from(final).join(',') + (won ? '|' + won.join(',') : '');
    let value = cache.get(key);
    if (!value) { value = M.evaluate(final, won); if (cache.size >= 65536) cache.delete(cache.keys().next().value); cache.set(key, value); }
    return value;
  }
  return { evaluate, native: M.native, unit: 'prize units', utility: 'icm', payoffModel: EM.TOUR515_MODEL, tournamentModel: M.summary, prizePool: pool, reportThreshold: pool * 0.001, players: count };
}
// ============================================================
// 5.13 SATELLITES
// ============================================================
// A satellite pays N equal prizes. With at most 16 players it is the ICM above with N equal payouts:
// "satellite 4" (or "4 seats") in any payout field means 1, 1, 1, 1.
function parsePayouts(str) {
  const m = /^\s*(?:(?:sat|satellite|seats)\s*[:=]?\s*(\d+)|(\d+)\s*seats?)\s*$/i.exec(str || '');
  if (!m) return parseNumberList(str);
  const n = +(m[1] || m[2]);
  if (!(n >= 1 && n <= 15)) throw new Error('A satellite of this kind awards 1 to 15 seats (at most 16 players); larger fields use the satellite-field model');
  return Array(n).fill(1);
}
// Players at other tables: "120x25, 30x60, 14" = 120 players with 25 bb, 30 with 60 bb, one with 14 bb.
function parseField(str) {
  const groups = [];
  for (const part of String(str || '').split(/[\s,;]+/).filter(Boolean)) {
    const m = /^(\d+)\s*[x×*]\s*(\d+(?:\.\d+)?)$/i.exec(part), one = /^\d+(?:\.\d+)?$/.test(part);
    if (!m && !one) throw new Error('Field entry "' + part + '" is not "count x stack" or a stack');
    const count = m ? +m[1] : 1, stack = m ? +m[2] : +part;
    if (!(count >= 1) || !(stack > 0)) throw new Error('Field entry "' + part + '" needs a positive stack and a count of at least 1');
    groups.push([stack, count]);
  }
  return groups;
}
// The satellite-field payoff model "satfield-5.13-v1": the JavaScript mirror of native/satfield513.hpp. It performs
// the same IEEE operations in the same order (no Math.exp, no Math.log), so both write the same bits
// (tests/v513.test.js compares them through mwcli --satfield). The mathematics is explained there.
const SAT_MODEL = 'satfield-5.13-v1', SAT_MAX_SEATS = 2000, SAT_MAX_FIELD = 5000, SAT_MAX_WORK = 2.0e6;
const SAT_FACT = [6227020800, 479001600, 39916800, 3628800, 362880, 40320, 5040, 720, 120, 24, 6];
function satExp(x) {
  if (!(x < 0)) return 1.0;
  if (x < -700.0) return 0.0;
  const LN2HI = 6.93147180369123816490e-01, LN2LO = 1.90821492927058770002e-10, INVLN2 = 1.44269504088896338700e+00;
  const kf = Math.floor(x * INVLN2 + 0.5);
  const r = (x - kf * LN2HI) - kf * LN2LO;
  let p = 1.0 / SAT_FACT[0];
  for (let i = 1; i < 11; i++) p = p * r + 1.0 / SAT_FACT[i];
  p = p * r + 0.5; p = p * r + 1.0; p = p * r + 1.0;
  // exact scaling by 2^kf (kf is between -1010 and 0 here; two steps keep the factor a normal number)
  return kf < -1000 ? p * Math.pow(2, -1000) * Math.pow(2, kf + 1000) : p * Math.pow(2, kf);
}
const SAT_GLX = [0.18343464249564980493947614236018, 0.52553240991632898581773904918925, 0.79666647741362673959155393647583, 0.96028985649753623168356086856947];
const SAT_GLW = [0.36268378337836198296515044927720, 0.31370664587788728733796220198660, 0.22238103445337447054435599442624, 0.10122853629037625915253135430996];
function satelliteField(seats, groups) {
  let players = 0, chips = 0;
  for (const g of groups) { if (!(g[0] > 0) || !Number.isFinite(g[0]) || !(g[1] >= 1) || g[1] !== Math.floor(g[1])) throw new Error('Every field group needs a positive stack and a count of at least 1'); players += g[1]; chips += g[0] * g[1]; }
  if (!(seats >= 1 && seats <= SAT_MAX_SEATS) || seats !== Math.floor(seats)) throw new Error('Seats must be a whole number from 1 to 2000');
  if (players < 1 || players > SAT_MAX_FIELD) throw new Error('The field must hold 1 to 5000 players at other tables');
  if (players < seats + 1) throw new Error('The field must hold more players than there are seats (otherwise use the ordinary ICM with equal prizes: "satellite ' + seats + '")');
  if (players * seats > SAT_MAX_WORK) throw new Error('Field players x seats must not exceed 2,000,000');
  const mean = chips / players;
  const expected = time => { let e = 0; for (const g of groups) e += g[1] * (1.0 - satExp(-(g[0] / mean) * time)); return e; };
  let lo = 0, hi = 1; for (let i = 0; i < 200 && expected(hi) < seats; i++) hi *= 2;
  for (let i = 0; i < 80; i++) { const mid = 0.5 * (lo + hi); if (expected(mid) < seats) lo = mid; else hi = mid; }
  const tau = 0.5 * (lo + hi);
  const root = Math.ceil(Math.sqrt(seats)), M = Math.min(256, Math.max(64, 8 * root)), h = 1.0 / M, edge = [0.0];
  { let e = h; const small = []; for (let i = 0; i < 20; i++) { e *= 0.5; small.push(e); } for (let i = 19; i >= 0; i--) edge.push(small[i]); }
  for (let k = 1; k < M; k++) edge.push(k * h);
  { let e = h; for (let i = 0; i < 20; i++) { e *= 0.5; edge.push(1.0 - e); } } edge.push(1.0);
  const t = [], w = [];
  for (let e = 0; e + 2 < edge.length; e++) {
    const a = edge[e], b = edge[e + 1], half = 0.5 * (b - a), mid = 0.5 * (a + b);
    for (let q = 0; q < 8; q++) {
      const j = q < 4 ? 3 - q : q - 4, x = q < 4 ? -SAT_GLX[j] : SAT_GLX[j];
      const y = mid + half * x, one = 1.0 - y;
      t.push(tau * y / one); w.push(SAT_GLW[j] * half * tau / (one * one));
    }
  }
  const K = t.length, cdf = new Float64Array(K * 8), d = new Float64Array(seats);
  for (let k = 0; k < K; k++) {
    d.fill(0); d[0] = 1.0; let top = 0;
    for (const g of groups) {
      const miss = satExp(-(g[0] / mean) * t[k]), hit = 1.0 - miss;
      for (let r = 0; r < g[1]; r++) {
        const upto = top + 1 < seats ? top + 1 : seats - 1;
        for (let c = upto; c >= 1; c--) d[c] = d[c] * miss + d[c - 1] * hit;
        d[0] = d[0] * miss; top = upto;
      }
    }
    let run = 0;
    for (let c = 0; c < seats; c++) { run += d[c]; const b = seats - 1 - c; if (b < 8) cdf[k * 8 + b] = run; }
  }
  // stacks of the table's seats after the hand (bb) -> their seat probabilities
  function evaluate(stacks) {
    const n = stacks.length, out = new Float64Array(n), live = [], rate = [];
    for (let i = 0; i < n; i++) if (stacks[i] > 1e-9) { live.push(i); rate.push(stacks[i] / mean); }
    const a = live.length, miss = new Float64Array(8), acc = new Float64Array(8), pb = new Float64Array(8);
    if (a > 8) throw new Error('The satellite-field model takes at most eight seats at the table');
    for (let k = 0; k < K; k++) {
      const time = t[k];
      for (let j = 0; j < a; j++) miss[j] = satExp(-rate[j] * time);
      for (let i = 0; i < a; i++) {
        pb[0] = 1.0; let top = 0;
        for (let j = 0; j < a; j++) if (j !== i) {
          const m = miss[j], hgt = 1.0 - m;
          pb[top + 1] = pb[top] * hgt;
          for (let c = top; c >= 1; c--) pb[c] = pb[c] * m + pb[c - 1] * hgt;
          pb[0] = pb[0] * m; top++;
        }
        let g = 0; for (let b = 0; b <= top; b++) g += pb[b] * cdf[k * 8 + b];
        acc[i] += w[k] * rate[i] * miss[i] * g;
      }
    }
    for (let j = 0; j < a; j++) out[live[j]] = acc[j] > 1.0 ? 1.0 : acc[j];
    return out;
  }
  return { model: SAT_MODEL, seats, groups: groups.map(g => [g[0], g[1]]), players, chips, mean, tau, nodes: K, evaluate };
}
// The multiway study's utility for {icm:{model:'satellite-field', seats, field:[[stack,count],...]}}.
function multiwaySatelliteField(cfg, stacks, prior, n, ownAnte) {
  const I = cfg.icm; if (n > 8) throw Error('The satellite-field model takes at most eight seats at the table');
  if (I.payouts || (I.others && I.others.length)) throw Error('The satellite-field model takes seats and a field, not payouts or other stacks');
  const F = satelliteField(I.seats, I.field || []);
  const own = ownAnte || Array.from({ length: n }, () => cfg.dealt === undefined ? 0 : 0.1);
  const original = I.startStacks || stacks.map((s, p) => s + prior[p] + own[p]);
  if (!Array.isArray(original) || original.length !== n || original.some((s, p) => !Number.isFinite(s) || s <= 0 || s + 1e-8 < stacks[p] + prior[p] + own[p]))
    throw Error('ICM hand-start stacks must cover the chips behind and earlier wagers');
  const cache = new Map();
  function evaluate(final) {
    const key = Array.from(final).join(',');
    let value = cache.get(key);
    if (!value) { value = F.evaluate(Array.from(final)); if (cache.size >= 65536) cache.delete(cache.keys().next().value); cache.set(key, value); }
    return value;
  }
  return { evaluate, native: { model: 'satellite-field', seats: F.seats, start: original, field: F.groups }, unit: 'seat probability', utility: 'icm', payoffModel: SAT_MODEL,
    prizePool: 1, reportThreshold: 0.001, players: n + F.players, satellite: { seats: F.seats, fieldPlayers: F.players, meanFieldStack: F.mean, nodes: F.nodes } };
}
Object.assign(EM, { icmRaw, icmRawReference, icmWithBusts, parseNumberList, multiwayICM, parsePayouts, parseField, satelliteField, satExp, SATELLITE_MODEL: SAT_MODEL });
})(globalThis.EM || (globalThis.EM = {}));
