#!/usr/bin/env node
'use strict'
// Random hands, played by solver 5.41 itself at all seats, with odd moves in between. Each decision is held against the solver's own values: how much does it give away against the choice that it thinks is best?
// This finds refused questions and decisions that nobody can explain. A loss by its own values need not be a mistake: before the flop it calls some raises on purpose, so that raising with any two cards does not pay (Live::price).
// node tests/solver/sweep.js <mwcli> <decisions> <number for the dice> <results.jsonl> [prizes]      the result can also be read alone: node tests/solver/sweep.js <results.jsonl>
const fs = require('node:fs'), { spawn } = require('node:child_process')
const NAMES = { 2: ['BTN', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['BTN', 'SB', 'BB', 'CO'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], 8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] }, STREET = ['before the flop', 'flop', 'turn', 'river'], ODD = 0.22
const show = (c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3], sum = (a) => a.reduce((x, y) => x + y, 0)

/** Sums and the decisions that give away most. A "?" behind a move: an odd one, not the solver's own. */
function tell(file, most = 12) {
  const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)), refused = rows.filter((r) => r.error), unit = rows.some((r) => r.prizes) ? ' % of the prizes' : ' big blinds'
  console.log(rows.length + ' decisions, ' + refused.length + ' refused'); for (const r of refused.slice(0, 5)) console.log('REFUSED: ' + r.error + ' | ' + r.question.replace(/\n/g, ' '))
  for (const [name, list] of [['all hands', rows.filter((r) => !r.error)], ['hands without an odd move', rows.filter((r) => !r.error && !r.said.includes('?'))]]) {
    console.log(name + ':'); for (let s = 0; s < 4; s++) { const a = list.filter((r) => r.street === s); if (a.length) console.log('  ' + STREET[s] + ': ' + a.length + ' decisions, given away on average ' + (sum(a.map((r) => r.loss)) / a.length).toFixed(4) + unit + ', beyond chance ' + (sum(a.map((r) => r.clear)) / a.length).toFixed(4)) }
    for (const r of list.sort((a, b) => b.clear - a.clear).slice(0, most)) console.log('    ' + r.clear.toFixed(3) + ' ' + r.n + ' players, ' + [...new Set(r.bb)].join('/') + ' BB' + (r.prizes ? ', prizes ' + r.prizes.join('/') : '') + ', ' + r.seat + ' ' + r.cards + (r.board ? ' on ' + r.board : '') + ', pot ' + r.pot + ', to call ' + r.call + ' | ' + r.said + ' | ' + r.choices.filter((c) => c[2] > 20 || c[4] === Math.max(...r.choices.map((x) => x[4]))).map((c) => c[0] + (c[1] ? ' ' + c[1] : '') + ' ' + c[2] / 10 + ' % (learned ' + c[3] / 10 + ') ' + c[4] + ' ± ' + c[5]).join('; '))
  }
}
async function sweep(exe, want, seed, out, money) {
  let z = BigInt(seed) * 0x9e3779b97f4a7c15n & 0xffffffffffffffffn, asked = 0; const file = fs.createWriteStream(out)
  const rnd = () => { z = z + 0x9e3779b97f4a7c15n & 0xffffffffffffffffn; let x = z; x = (x ^ x >> 30n) * 0xbf58476d1ce4e5b9n & 0xffffffffffffffffn; x = (x ^ x >> 27n) * 0x94d049bb133111ebn & 0xffffffffffffffffn; x ^= x >> 31n; return Number(x >> 11n) / 2 ** 53 }, pick = (a) => a[Math.floor(rnd() * a.length)]
  const ask = (text) => new Promise((done) => { const p = spawn(exe, ['--live541']); let t = '', e = ''; p.stdout.on('data', (x) => { t += x }); p.stderr.on('data', (x) => { e += x }); p.on('close', (c) => { if (c) return done({ error: (e || 'ended with ' + c).trim() }); try { done(JSON.parse(t.replace(/\binf\b|\bnan\b/g, 'null'))) } catch { done({ error: 'not JSON: ' + t.slice(0, 200) }) } }); p.stdin.on('error', () => {}); p.stdin.end(text + '\n') })
  const hand = async () => {
    const n = pick([2, 2, 3, 4, 6, 6, 6, 8]), prizes = money ? pick([[50, 30, 20], [65, 35], [40, 25, 15, 12, 8]]) : null, same = Math.round(100 * Math.exp(Math.log(6) + rnd() * Math.log(money ? 8 : 25))), chips = Array.from({ length: n }, () => rnd() < 0.6 ? same : Math.max(150, Math.round(same * Math.exp((rnd() - 0.5) * 1.6))))
    const deck = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] } const own = chips.map((_, i) => deck.slice(2 * i, 2 * i + 2)), board = deck.slice(2 * n, 2 * n + 5)
    const left = chips.slice(), inn = Array(n).fill(0), gone = Array(n).fill(false), acted = Array(n).fill(false), seen = Array(n).fill(0), steps = [], said = [], big = n === 2 ? 1 : 2, small = n === 2 ? 0 : 1; let pot = 0, street = 0, high = 100, step = 100, turn = n < 4 ? 0 : 3
    const put = (s, x) => { x = Math.min(x, left[s]); left[s] -= x; return x }, can = (s) => !gone[s] && left[s] > 0, seats = chips.map((_, s) => s); for (const s of seats) pot += put(s, 10); inn[small] = put(small, 50); inn[big] = put(big, 100)
    const goesOn = () => {
      while (true) {
        const open = seats.filter((s) => can(s) && (!acted[s] || inn[s] < high)); if (seats.filter((s) => !gone[s]).length < 2) return false
        if (open.length && (seats.filter(can).length > 1 || open.some((s) => inn[s] < high))) { while (!can(turn) || (acted[turn] && inn[turn] >= high)) turn = (turn + 1) % n; return true }
        if (street === 3) return false; pot += sum(inn); inn.fill(0); acted.fill(false); seen.fill(0); high = 0; step = 100; street++; turn = 1; said.push('|'); if (seats.filter(can).length < 2) return false
      }
    }
    while (goesOn() && asked < want && steps.length < 48) {
      const s = turn, b = board.slice(0, [0, 3, 4, 5][street]), h = [1, Math.floor(rnd() * 1000), 1 + Math.floor(rnd() * 1e6), 50, 100, 10, 0, 0, 0, 0, 0, s, ...Array.from({ length: 8 }, (_, i) => i < n ? chips[i] : 0), ...own[s], b.length, ...b, steps.length / 2, ...steps]
      const question = 'hand ' + h.length + ' ' + h.join(' ') + (prizes ? '\nprizes ' + prizes.length + ' ' + prizes.map((x) => x * 100).join(' ') : ''), a = await ask(question); asked++; if (a.error) { file.write(JSON.stringify({ error: a.error, question }) + '\n'); return }
      const c = a.choices.filter((x) => !x.also), best = c.reduce((x, y) => y.value > x.value ? y : x), unit = 100; let loss = 0, clear = 0; for (const x of c) { const d = (best.value - x.value) / unit, e = Math.hypot(best.noise || 0, x.noise || 0) / unit; loss += x.share / 1000 * d; if (d > 3 * e) clear += x.share / 1000 * d }
      file.write(JSON.stringify({ n, bb: chips.map((x) => x / 100), prizes, seat: NAMES[n][s], street, pot: (pot + sum(inn)) / 100, call: Math.max(0, high - inn[s]) / 100, cards: own[s].map(show).join(''), board: b.map(show).join(''), said: said.join(' '), method: a.method, loss: +loss.toFixed(4), clear: +clear.toFixed(4), choices: c.map((x) => [x.type, x.amount / 100, x.share, x.learned, +(x.value / unit).toFixed(3), +((x.noise || 0) / unit).toFixed(3)]), question }) + '\n')
      let r = rnd() * 1000, x = c[c.length - 1]; for (const y of c) if ((r -= y.share) < 0) { x = y; break } let type = x.type, to = x.amount, odd = ''; const top = left[s] + inn[s], least = high + step, may = top > high && (!acted[s] || high - seen[s] >= step) && seats.some((i) => i !== s && can(i))      // may: an all-in for less than a full raise does not open the raising again
      if (rnd() < ODD) { odd = '?'; const k = rnd(); if (k < 0.15 && high > inn[s]) type = 'fold'; else if (k < 0.4 || !may) type = 'call'; else { type = 'raise'; to = top <= least ? top : Math.min(top, Math.round(least * Math.exp(rnd() * Math.log(top / least)))); if (to > 0.9 * top) to = top } }
      if (type === 'fold') { gone[s] = true; steps.push(0, 0) } else if (type !== 'raise') { inn[s] += put(s, Math.max(0, high - inn[s])); steps.push(1, 0) } else { to = Math.min(to, top); step = Math.max(step, to - high); inn[s] += put(s, to - inn[s]); high = to; steps.push(2, to) }
      said.push(NAMES[n][s] + ':' + (type === 'fold' ? 'f' : type === 'raise' ? 'r' + to / 100 : 'c') + odd); acted[s] = true; seen[s] = high; turn = (turn + 1) % n
    }
  }
  const worker = async () => { while (asked < want) await hand() }; await Promise.all([worker(), worker(), worker()]); await new Promise((done) => file.end(done))
}
const args = process.argv.slice(2); if (require.main === module) { if (args.length === 1) tell(args[0]); else if (args.length < 4) { console.error('node sweep.js <mwcli> <decisions> <number for the dice> <results.jsonl> [prizes]'); process.exit(2) } else sweep(args[0], Number(args[1]), Number(args[2]), args[3], args[4] === 'prizes').then(() => tell(args[3])) }
module.exports = { sweep, tell }
