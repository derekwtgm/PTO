'use strict'
// What the tests of the core share: a replay of the questions of the solvers 5.41 and 5.40, stand-ins for the solver and the history, and small tools.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), os = require('node:os'), { EventEmitter } = require('node:events')
const { Session, validateConfig } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js'), { Refusal } = require('../../app/service/errors.js'), { nobody, grown } = require('./numbers.js')

const BUILD = '0123456789abcdef'         // of the stand-in solver
const STREETS = ['preflop', 'flop', 'turn', 'river']

// ------------------------------------------------------------------ the questions

/** Reads a question to 5.39 as the real program does. */
function parse(wire) {
  const n = wire.split(' ').map(Number), [id, seat, boardLen, target, minimum] = n
  return { id, seat, target, minimum, hero: n.slice(5, 7), board: n.slice(7, 7 + boardLen), rows: Array.from({ length: 8 }, (_, i) => n.slice(7 + boardLen + 4 * i, 11 + boardLen + 4 * i)), prizes: n.slice(40 + boardLen, 48 + boardLen) }
}

/** The parts of a question to 5.41 (docs/design-6.14.md 1.1): { name: [numbers] }, for "seen" { seat: numbers }. The order in which they come is no matter, a part that comes twice is. */
function parts(wire, no = (why) => { throw new Error(why + ': ' + wire) }) {
  const words = wire.split(' '), out = { seen: {} }
  for (let at = 0; at < words.length;) {
    const name = words[at++], count = words[at++], list = words.slice(at, at += Number(count)).map(Number)
    if (!/^[a-z]+$/.test(name) || !/^[1-9]\d*$/.test(count) || list.length !== Number(count) || !list.every(Number.isSafeInteger)) no('the part "' + name + '" is not complete')
    if (name === 'seen') { if (out.seen[list[0]] || list.length !== 142) no('what is known about a player is wrong'); out.seen[list[0]] = list.slice(1) } else { if (out[name]) no('the part "' + name + '" comes twice'); out[name] = list }
  }
  return out
}

/**
 * Reads a question to 5.41 or 5.40 and plays its hand again with rules of its own: written from SPEC.md 4.1 and the rules of the game, not
 * from the app. Tells who has to act, on which street, with how many chips, and what is allowed. Throws when the line cannot be true.
 * over: it is a finished hand (--read541): nobody has to act any more, and whose cards are asked about does not matter.
 */
function replay(wire, over = false) {
  const no = (why) => { throw new Error('This question cannot be right, ' + why + ': ' + wire) }, newest = wire.startsWith('hand '), more = newest ? parts(wire, no) : null
  if (!newest && !/^\d+( \d+)*$/.test(wire)) no('it holds more than whole numbers')
  const n = newest ? more.hand : wire.split(' ').map(Number); let at = 0
  const one = () => n[at++], some = (k) => n.slice(at, at += k)
  const q = { id: one(), roll: one(), seed: one(), sb: one(), bb: one(), ante: one(), kind: one(), straddle: one(), rake: one(), cap: one(), dealer: one(), seat: one(), chips: some(8), hero: some(2) }
  q.board = some(one()); if (!newest) { q.prizes = some(8); q.also = one() } q.steps = Array.from({ length: one() }, () => some(2))
  if (at !== n.length || n.includes(undefined)) no('its length is wrong')
  if (newest) {
    const { hand, seen, prizes = [], field = [], adapt = null, also = [0], effort = [2], style = [null], shown = [], ...others } = more, pairs = (list, k) => Array.from({ length: list.length / k }, (_, i) => list.slice(k * i, k * i + k))
    if (Object.keys(others).length || also.length > 1 || effort.length !== 1 || style.length !== 1 || field.length % 2 || shown.length % 3 || (adapt && (adapt.length !== 3 || adapt[0] !== 1 || adapt[1] < 0 || adapt[1] > 1000 || adapt[2] < 1)) || (Object.keys(seen).length && !adapt)) no('its parts do not fit')
    if (prizes.some((x, i) => x < 1 || x > (prizes[i - 1] ?? x)) || (field.length && !prizes.length) || field.some((x) => x < 1) || effort[0] > 4 || style[0] > 8 || (shown.length && !over)) no('a number is outside its limits')
    Object.assign(q, { prizes, field: pairs(field, 2), adapt, seen, also: also[0], effort: effort[0], style: style[0], shown: pairs(shown, 3) })
    if (over) q.hero = q.hero.filter((c) => c !== -1)
  }
  const known = [...q.hero, ...q.board, ...(q.shown || []).flatMap(([, ...cards]) => cards)]
  if (q.id < 1 || q.id >= 2 ** 31 || q.roll > 999 || q.seed > 2 ** 53 || q.sb < 1 || q.bb < q.sb || q.kind > 1 || q.rake > 1000 || known.some((c) => c < 0 || c > 51) || new Set(known).size !== known.length) no('a number is outside its limits')

  const seats = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => q.chips[i] > 0), round = (i) => [...seats.filter((x) => x > i), ...seats.filter((x) => x <= i)]      // clockwise, seat i comes last
  if (seats.length < 2 || !seats.includes(q.dealer)) no('nobody can have dealt')
  const left = q.chips.slice(), bet = left.map(() => 0), total = bet.slice(), answered = bet.map(() => null), out = new Set()      // answered: the bet a player has answered last on this street
  const pay = (i, chips, live = true) => { const x = Math.min(chips, left[i]); left[i] -= x; total[i] += x; if (live) bet[i] += x }
  const [small, big] = seats.length === 2 ? [q.dealer, round(q.dealer)[0]] : round(q.dealer), first = round(big)[0]
  if (!q.kind) for (const i of seats) pay(i, q.ante, false)
  pay(small, q.sb); pay(big, q.bb); if (q.kind) pay(big, q.ante, false)
  let price = q.bb, step = q.bb, queue = round(big), street = 0
  if (q.straddle && seats.length > 3 && left[first] > q.straddle) { pay(first, q.straddle); price = step = q.straddle; queue = round(first) }

  /** The next player who has to act, on this street or a later one, or null. */
  const next = () => {
    for (;;) {
      const live = seats.filter((i) => !out.has(i)), able = live.filter((i) => left[i] > 0)
      queue = able.length < 2 && able.every((i) => bet[i] >= price) ? [] : queue.filter((i) => able.includes(i))
      if (live.length < 2) return null
      if (queue.length) return queue[0]
      if (street === 3) return null
      street++; price = 0; step = q.bb; bet.fill(0); answered.fill(null); queue = round(q.dealer)
    }
  }
  const allowed = (i) => {
    const owes = Math.max(0, price - bet[i]), most = bet[i] + left[i], open = answered[i] === null || price - answered[i] >= step
    return { canCheck: owes === 0, callAmount: Math.min(owes, left[i]), canRaise: open && most > price && seats.some((x) => x !== i && !out.has(x) && left[x] > 0), minRaiseTo: price + step, maxRaiseTo: most }
  }
  let turn = next(), quiet = true; const who = []        // quiet: nobody has called or raised yet; who: the seat of each action
  for (const [what, to] of q.steps) {
    if (turn === null) no('the hand ended before its last action')
    const i = turn, l = allowed(i); queue = queue.filter((x) => x !== i); who.push(i)
    if (what !== 2 && to !== 0) no('only a raise has an amount')
    if (what === 0) { if (l.canCheck) no('somebody gave up for nothing'); out.add(i) } else if (what === 1) { if (l.callAmount) quiet = false; pay(i, l.callAmount) } else if (what === 2) {
      if (!l.canRaise || to <= price || to > l.maxRaiseTo || (to < l.minRaiseTo && to !== l.maxRaiseTo)) no('a raise was not possible')
      const full = to - price >= step, waiting = queue
      pay(i, to - bet[i]); if (full) step = to - price
      price = to; quiet = false; queue = round(i).filter((x) => x !== i && (full || waiting.includes(x) || bet[x] < price))
    } else no('an action is unknown')
    answered[i] = price; turn = next()
  }
  const rows = left.map((x, i) => [x, bet[i], total[i], seats.includes(i) && !out.has(i) ? 0 : 1])
  if (over) {
    if (turn !== null || q.hero.length) no('the hand is not over')
    if (seats.length - out.size > 1 ? q.board.length !== 5 : q.board.length !== [0, 3, 4, 5][street]) no('the board belongs to another street')
    return { ...q, seats, rows, who }
  }
  if (turn !== q.seat) no(turn === null ? 'nobody has to act' : 'seat ' + turn + ' has to act')
  if (q.board.length !== [0, 3, 4, 5][street]) no('the board belongs to another street')
  const legal = allowed(turn)
  if (q.also === 1 ? legal.canCheck : q.also && (!legal.canRaise || q.also <= price || q.also > legal.maxRaiseTo || (q.also < legal.minRaiseTo && q.also !== legal.maxRaiseTo))) no('the choice to value too is not possible')
  return { ...q, street: STREETS[street], price, legal, rows, who, first: street === 0 && quiet && queue.length > 2 }      // first: two or more players come after, nobody is in yet
}

/** Everything the replay of a question tells must be so at the table that asked it. Returns the replay. */
function prove(q, t) {
  const r = replay(q.wire), l = t.legal(), limits = (x) => ({ canCheck: x.canCheck, callAmount: x.callAmount, canRaise: x.canRaise, ...(x.canRaise ? { minRaiseTo: x.minRaiseTo, maxRaiseTo: x.maxRaiseTo } : {}) })
  assert.deepEqual({ seat: r.seat, street: r.street, hero: r.hero, board: r.board, price: r.price, dealer: r.dealer, sb: r.sb, bb: r.bb, ante: r.ante, rows: r.rows, legal: limits(r.legal) },
    { seat: t.actor, street: t.street, hero: t.players[t.actor].cards, board: t.board, price: t.currentBet, dealer: t.dealer, sb: t.blinds.sb, bb: t.blinds.bb, ante: t.blinds.ante,
      rows: Array.from({ length: 8 }, (_, i) => { const p = t.players[i]; return p ? [p.stack, p.bet, p.total, p.folded ? 1 : 0] : [0, 0, 0, 1] }), legal: limits(l) })
  return r
}

/** What 5.41 is told besides the hand must be what the settings and the last answers of --read541 say. own: the asking seat, about whom nothing is told. */
function proveMore(r, g, own) {
  const { config: c, habits } = g, on = c.adapt !== 'off' && habits && r.style === null, unit = (list) => list.map((x) => Math.round(x * 100)), trust = { careful: [1, 250, 30], normal: [1, 150, 12], quick: [1, 75, 5], own: [1, Math.round(c.adaptZ * 100), c.adaptLeast] }[c.adapt]
  const prizes = c.stage ? unit(c.stage.prizes) : c.mode !== 'tournament' ? [] : c.payouts === 'own' ? (c.prizes.length > 1 ? unit(c.prizes) : []) : { winner: [], top2: [6500, 3500], top3: [5000, 3000, 2000], top4: [4000, 3000, 2000, 1000] }[c.payouts]
  assert.deepEqual({ prizes: r.prizes, field: r.field, adapt: r.adapt, seen: r.seen }, { prizes, field: c.stage ? c.stage.others.map((x) => [Math.max(1, Math.round(x.stackBB * 100)), x.players]) : [], adapt: on ? trust : null,
    seen: on ? Object.fromEntries(habits.seats.flatMap((x, seat) => x && seat !== own ? [[seat, x.seen]] : [])) : {} })
}

// Every question to 5.41 and 5.40 that a table asks in any test of the core is proved. What does not fit makes the test file fail at its end.
const wrong = [], proofs = { count: 0, on: true }, { question, reading } = GameTable.prototype
const proved = (g, check) => { if (!proofs.on) return; proofs.count++; try { check() } catch (e) { if (wrong.length < 5) wrong.push('Table ' + g.id + ', hand ' + g.handNo + ': ' + e.message) } }
GameTable.prototype.question = function (...a) {
  const q = question.apply(this, a)
  if (q.version !== '5.39') proved(this, () => {
    const r = prove(q, this.t), who = this.config.players?.[r.seat]
    if (q.version === '5.41') { assert.equal(r.style, r.seat === this.you ? null : ({ learned: 0, calls: 1, tight: 2, wild: 3, random: 4, shoves: 5, folds: 6, raises: 7, big: 8 })[who] ?? null); proveMore(r, this, r.seat) } else assert.ok(!this.config.stage)
  })
  return q
}
// The same for what --read541 is asked: the whole hand as it was played at this table, and no cards but those that everybody saw at the end.
GameTable.prototype.reading = function (...a) {
  const q = reading.apply(this, a)
  if (q) proved(this, () => {
    const r = replay(q.wire, true), { t, result } = this, live = r.seats.filter((i) => !r.rows[i][3])
    if (!result) return                // read after the game was continued: the table does not show the hand any more
    assert.deepEqual([r.board, r.chips.slice(0, t.players.length), r.steps.length], [t.board, this.record().players.reduce((all, p) => { all[p.seat] = p.before; return all }, new Array(t.players.length).fill(0)), this.actions.length])
    assert.deepEqual(r.rows.slice(0, t.players.length).map((x) => x[3]), t.players.map((p) => p.cards.length && !p.folded ? 0 : 1))
    assert.deepEqual(r.shown, live.length > 1 && t.board.length === 5 ? live.map((i) => [i, ...t.players[i].cards]) : []); proveMore({ ...r, style: null }, this, null)
  })
  return q
}
test.after(() => assert.deepEqual(wrong, [], 'questions that do not describe their table'))
/** For tests that damage a table on purpose. */
const unproved = (fn) => { proofs.on = false; try { return fn() } finally { proofs.on = true } }

// ------------------------------------------------------------------ the answers

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0 }

/** A well-formed answer of 5.39. It depends only on the situation, never on the question number: like the real solver. */
function brain539(wire) {
  const q = parse(wire), [stack, bet] = q.rows[q.seat], call = Math.min(stack, q.target - bet), choices = []
  if (call > 0) choices.push({ type: 'fold', amount: 0 })
  choices.push({ type: call > 0 ? 'call' : 'check', amount: 0 })
  if (q.minimum) for (const to of new Set([Math.min(q.minimum, stack + bet), Math.min(stack + bet, q.minimum + Math.round(stack / 5)), stack + bet])) choices.push({ type: 'raise', amount: to })
  const h = hash(wire.slice(wire.indexOf(' '))), roll = h % 100, pick = choices.length > 2 && roll < 22 ? 2 + (h >>> 8) % (choices.length - 2) : call > 0 && roll < 50 ? 0 : call > 0 ? 1 : 0
  const live = q.rows.filter((r) => !r[3]).length, exact = q.board.length === 5 && live === 2, extended = !exact && h % 7 === 0
  return { build: BUILD, id: q.id, type: choices[pick].type, amount: choices[pick].amount, samples: exact ? 990 : extended ? 32768 : 16384, continueEV: 1.5, se: exact ? 0 : 0.5, ms: 12.5, exact, extended,
    utility: q.prizes[0] > 0 ? 'ICM' : 'chips', choices: choices.map((c, i) => ({ ...c, value: i === pick ? 50 : i - 10 })) }
}

/** The part of a question of 5.40 that says what has happened: without its number, its luck and the choice that is only valued. */
const situation = (wire) => { const w = wire.split(' '), n = Number(w[22]); return [...w.slice(3, 31 + n), ...w.slice(32 + n)].join(' ') }

/** A well-formed answer of 5.40 (SPEC.md 4.1). Shares and values depend only on the situation; what is chosen follows from the roll of the question. */
function brain540(wire) {
  const q = replay(wire), { legal: l } = q, h = hash(situation(wire)), choices = l.canCheck ? [{ type: 'check', amount: 0 }] : [{ type: 'fold', amount: 0 }], value = (k) => (hash(h + ' ' + k) % 2000 - 800) / 4
  if (!l.canCheck && !(q.first && l.canRaise)) choices.push({ type: 'call', amount: 0 })      // as the real one: who comes in first with two or more players behind raises or folds
  if (l.canRaise) { const least = Math.min(l.minRaiseTo, l.maxRaiseTo); for (const to of new Set([least, Math.min(l.maxRaiseTo, least + Math.round(l.maxRaiseTo / 5)), l.maxRaiseTo])) choices.push({ type: 'raise', amount: to }) }
  const parts = choices.map((x, i) => ({ fold: 28, check: 60, call: 45 })[x.type] ?? (h >>> 4 * i & 15)), all = parts.reduce((a, b) => a + b), shares = parts.map((x) => Math.floor(x * 1000 / all))
  shares[0] += 1000 - shares.reduce((a, b) => a + b)
  const list = choices.map((x, i) => ({ ...x, value: x.type === 'fold' ? 0 : value(x.type + x.amount), share: shares[i] })), extra = q.also === 1 ? { type: 'call', amount: 0 } : { type: 'raise', amount: q.also }
  let left = q.roll; const chosen = list.find((x) => (left -= x.share) < 0), extended = list.length > 1 && h % 7 === 0
  if (q.also && !list.some((x) => x.type === extra.type && x.amount === extra.amount)) list.push({ ...extra, value: value(extra.type + extra.amount), share: 0, also: true })
  return { build: BUILD, mode: '5.40', id: q.id, type: chosen.type, amount: chosen.amount, roll: q.roll, samples: list.length === 1 ? 0 : extended ? 16384 : 4096, se: 3.5, ms: 12.5, extended, close: extended && h % 3 > 0, learned: h % 5 > 0,
    utility: q.prizes[0] > 0 ? 'ICM' : 'chips', choices: list, assumed: q.rows.map((r, i) => r[3] || i === q.seat ? -1 : q.steps.length ? hash(h + ' ' + i) % 1001 : 1000) }
}

/** What a stand-in of 5.41 takes into account: the hand without its number and its luck, the prizes, and those players who have been seen often enough. */
const counted = (q) => Object.entries(q.seen).filter(([seat, x]) => x[0] >= 1000 * q.adapt[2] && !q.rows[seat][3] && Number(seat) !== q.seat)
const situation541 = (q) => JSON.stringify([q.sb, q.bb, q.ante, q.kind, q.straddle, q.rake, q.cap, q.dealer, q.seat, q.chips, q.hero, q.board, q.steps, q.prizes, q.field, q.style, counted(q)])

/** A well-formed answer of 5.41 (docs/design-6.14.md 1.2), in the same way: up to 24 choices, and every method where it can be. No raise is higher than what somebody can match. */
function brain541(wire) {
  const q = replay(wire), { legal: l } = q, h = hash(situation541(q)), choices = l.canCheck ? [{ type: 'check', amount: 0 }] : [{ type: 'fold', amount: 0 }], two = q.rows.filter((r) => !r[3]).length === 2, value = (k) => (hash(h + ' ' + k) % 2000 - 800) / 4
  if (!l.canCheck) choices.push({ type: 'call', amount: 0 })
  const cap = Math.min(l.maxRaiseTo, Math.max(l.minRaiseTo, ...q.rows.map(([stack, bet, , out], i) => out || !stack || i === q.seat ? 0 : stack + bet)))
  if (l.canRaise) { const least = Math.min(l.minRaiseTo, l.maxRaiseTo), sizes = 1 + h % 10, step = (cap - least) / (2 * sizes); for (const to of new Set([least, cap, ...Array.from({ length: q.style === null ? 2 * sizes : 1 }, (_, i) => Math.round(least + i * step))])) choices.push({ type: 'raise', amount: to }) }
  const parts = choices.map((x, i) => ({ fold: 28, check: 60, call: 45 })[x.type] ?? (i < 6 ? h >>> 4 * i & 15 : 0)), all = parts.reduce((a, b) => a + b), shares = parts.map((x) => Math.floor(x * 1000 / all))
  shares[0] += 1000 - shares.reduce((a, b) => a + b)
  const own = choices.map((x, i) => ({ ...x, value: q.style !== null || x.type === 'fold' ? 0 : value(x.type + x.amount), se: 0, noise: 0, share: shares[i], learned: q.style !== null ? shares[i] : i < 6 ? (hash(h + 'l' + i) % 160) : 0 })), list = q.style === null ? own : own.filter((x) => x.share)
  let left = q.roll; const chosen = list.find((x) => (left -= x.share) < 0), extra = q.also === 1 ? { type: 'call', amount: 0 } : { type: 'raise', amount: q.also }
  if (q.also && !list.some((x) => x.type === extra.type && x.amount === extra.amount)) list.push({ ...extra, value: value(extra.type + extra.amount), se: 0, noise: 0, share: 0, learned: 0, also: true })
  const method = q.style !== null ? 'style' : list.length === 1 ? 'learned' : two && !l.canRaise && !l.canCheck && q.street !== 'river' ? 'exact' : two && q.street === 'river' ? 'solved' : 'played'
  const samples = method === 'played' ? 1024 * 2 ** (h % 5) * [0.25, 0.5, 1, 4, 16][q.effort] : method === 'solved' ? 60 + h % 100 : 0
  // noise: how unsure the difference to its own best choice is, far less than the errors of the two values say
  const top = own.reduce((a, x) => x.value > a.value ? x : a)
  if (method === 'played' || method === 'solved') list.forEach((x, i) => { x.se = x.type === 'fold' && !q.prizes.length ? 0 : method === 'solved' ? 1.5 : 3.5; x.noise = x === top ? 0 : 1.25 + i / 8 })
  return { build: BUILD, mode: '5.41', id: q.id, type: chosen.type, amount: chosen.amount, roll: q.roll, method, samples, se: list.find((x) => x.type === chosen.type && x.amount === chosen.amount).se, gap: method === 'solved' ? (h % 9 - 1) / 1e5 : 0, ms: 12.5, learned: q.style !== null || h % 5 > 0, unknown: 0.125,
    utility: q.prizes.length ? 'ICM' : 'chips', ...(q.prizes.length ? { risk: q.style === null ? 1.25 : 1 } : {}), choices: list,
    assumed: q.rows.map((r, i) => r[3] || i === q.seat || q.style !== null ? -1 : q.steps.length ? hash(h + ' ' + i) % 1001 : 1000), adapted: q.style === null ? counted(q).map(([seat]) => Number(seat)) : [] }
}

/** A well-formed answer of --read541 (docs/design-6.14.md 1.3): the hands of each player are counted, the other numbers follow from what they did. */
function readBrain(wire) {
  const q = replay(wire, true), least = 1000 * (q.adapt ? q.adapt[2] : 12), acted = (seat) => q.who.filter((x) => x === seat).length
  return { build: BUILD, mode: 'read541', id: q.id, ms: 0.34, seats: q.seats.map((seat) => {
    const h = hash([seat, q.steps, q.board, q.shown].join()), seen = grown(q.seen[seat] || nobody(), (i, n) => hash(h + ' ' + i) % n, acted(seat)), used = seen[0] >= least
    const trait = (i) => ({ did: 10 + (seen[i] & 63), usual: 40.25, z: seen[i + 1] % 5000 / 1000, counts: used && i % 2 > 0 })
    return { seat, hands: seen[0] / 1000, decisions: seen[1] / 1000, loose: 0.5 + (seen[2] % 400) / 1000, used, sure: used ? 99.5 : 12.25, needed: 86.6386, traits: { plays: trait(3), raises: trait(4), allin: trait(5), folds: trait(6), calls: trait(7), size: trait(8) }, seen }
  }) }
}
/** The answer of the stand-in to a question or a ticket. */
const think = ({ wire, version }) => ({ '5.41': brain541, '5.40': brain540, '5.39': brain539 })[version](wire)

/** An answer that chooses this action, for certain. */
function choose(q, type, amount = 0) {
  const r = think(q), others = r.choices.filter((x) => !x.also && (x.type !== type || x.amount !== amount)), newest = q.version === '5.41', few = newest ? others.slice(0, 23) : others
  if (q.version === '5.39') return { ...r, type, amount, choices: [...others.map((x) => ({ ...x, value: 1 })), { type, amount, value: 7 }] }
  const choices = [...few.map((x) => ({ ...x, share: 0 })), { type, amount, value: 7, share: 1000, ...(newest ? { se: 0, learned: 100 } : {}) }]
  if (newest) return { ...r, type, amount, choices, ...(r.method === 'style' ? {} : choices.length === 1 ? { method: 'learned', samples: 0, gap: 0 } : r.method === 'solved' ? {} : { method: 'played', samples: 1024, gap: 0 }) }
  return { ...r, type, amount, extended: false, close: false, samples: others.length ? 4096 : 0, choices }
}

// ------------------------------------------------------------------ stand-ins

/** Stands in for the Solver class. behave(what the question says, number) may return { delay, reply, error, never }. */
class FakeSolver extends EventEmitter {
  constructor(behave = () => ({})) { super(); this.behave = behave; this.asked = 0; this.open = new Set(); this.state = 'ready'; this.killed = 0; this.log = [] }
  status() { return { status: this.state, text: this.state === 'ready' ? 'Ready' : 'The solver program is missing.', version: '5.41', build: BUILD, busy: this.open.size, queued: 0, slots: 4, study: 0 } }
  decide({ id, wire, version, signal, deadline }) {
    const n = ++this.asked, q = { id, wire, version }
    return this.#answer(q, () => this.behave({ version, ...(version === '5.39' ? parse : replay)(wire) }, n), think, { signal, deadline })
  }
  /** Only what a finished hand says about the players is asked in this way. behave gets { reading: true } and may answer in the same way. */
  async ask({ args, wire, signal, deadline, lane }) {
    assert.deepEqual([args, lane], [['--read541'], 'play']); this.read = (this.read || 0) + 1
    return (await this.#answer({ wire, reading: true }, () => this.behave({ reading: true, ...replay(wire, true) }, this.read), ({ wire: line }) => readBrain(line), { signal, deadline })).reply
  }
  #answer(q, behave, answer, { signal, deadline }) {
    const fail = (code) => Object.assign(new Refusal(code, 'fake solver: ' + code), { code })
    if (this.state !== 'ready') return Promise.reject(fail(this.state))
    const b = behave() || {}
    q.timers = []; this.open.add(q); this.log.push(q)
    return new Promise((resolve, reject) => {
      const end = (fn, x) => { q.timers.forEach(clearTimeout); if (this.open.delete(q)) fn(x) }
      signal?.addEventListener('abort', () => end(reject, fail('aborted')), { once: true })
      q.kill = () => end(reject, fail('aborted'))
      q.timers.push(setTimeout(() => end(reject, fail('late')), Math.max(0, deadline - performance.now())))
      if (b.never) return
      const go = () => b.error ? end(reject, fail(b.error)) : end(resolve, { reply: b.reply ? b.reply(answer(q)) : answer(q), waitMs: 0, solveMs: b.delay || 0 })
      if (b.delay) q.timers.push(setTimeout(go, b.delay)); else setImmediate(go)
    })
  }
  killAll() { this.killed++; for (const q of [...this.open]) q.kill() }
}

/** Keeps everything, writes nothing. */
class FakeHistory {
  constructor() { this.decisions = []; this.hands = []; this.events = []; this.begun = []; this.ended = []; this.order = [] }
  #keep(list, kind, x) { list.push(x); this.order.push([kind, x]) }
  begin(s) { this.#keep(this.begun, 'begin', s) }
  add(d) { this.#keep(this.decisions, 'decision', d) }
  hand(h) { this.#keep(this.hands, 'hand', h) }
  event(e) { this.#keep(this.events, 'event', e) }
  end(e) { this.#keep(this.ended, 'end', e) }
}

/** What the class Solver needs to know about the real programs in the folder EMW_INPUTS, as tools/inputs.json names them. Without that folder the tests with them are skipped. */
const inputs = process.env.EMW_INPUTS, needs = { skip: inputs ? false : 'EMW_INPUTS is not set' }
function programs(system = 'linux') {
  const { solver, ...pinned } = require('../../tools/inputs.json'), of = (name) => ({ file: path.join(inputs, system, name), sha256: pinned[system]['solver/' + name].sha256 }), { file: exe, sha256 } = of(system === 'linux' ? 'mwcli' : 'mwcli.exe')
  return { exe, sha256, build: solver.build, version: solver.version, data: [{ version: '5.41', ...of('live541.dat') }, { version: '5.40', ...of('live540.dat') }] }
}
/** The real solver, checked in the same way as at the start of the app. */
async function realSolver(o = {}) {
  const { Solver } = require('../../app/service/solver.js'), solver = new Solver({ ...programs(), ...o })
  for (const step of ['verify', 'selfTest']) { const r = await solver[step](); assert.ok(r.ok, step + ': ' + JSON.stringify(r)) }
  return solver
}

/**
 * For tests of what is asked and answered, not of how fast: other programs can need this computer at the same time. CALM goes to the session, whose
 * clock then goes slower, and a patient solver gives every question more time.
 */
const PATIENT_MS = 45000, CALM = { now: () => performance.now() / 30, reviewLimit: 4 * PATIENT_MS }
function patient(solver) { for (const name of ['decide', 'ask']) { const real = solver[name]; solver[name] = (q) => real.call(solver, { ...q, deadline: performance.now() + PATIENT_MS }) } return solver }
/** Do other programs use this computer so much that its speed says nothing about the app? Windows gives no such number; there the speed always counts. */
const busy = () => os.loadavg()[0] > 2 * os.availableParallelism()

// ------------------------------------------------------------------ tools

const until = async (test, ms = 10000, what = test.toString()) => { const end = performance.now() + ms; while (!test()) { if (performance.now() > end) throw new Error('Did not happen in ' + ms + ' ms: ' + what); await new Promise((r) => setTimeout(r, 2)) } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const open = []
function session(behave, options = {}) { const solver = options.solver || new FakeSolver(behave), history = new FakeHistory(), s = new Session({ solver, history, ...options, solver }); open.push(s); return { s, solver, history } }
test.after(() => { for (const s of open) s.emergency('test') })
const code = (fn) => { try { fn() } catch (e) { return e.code } return 'accepted' }
const state = (s) => s.view().session.state, table = (s, id) => s.view().tables[id - 1]
const actions = (s) => s.view().tables.reduce((n, t) => n + t.stats.decisions, 0)
const MAX = { speed: 'max', seed: 1234 }
const rnd = (n) => Math.floor(Math.random() * n)

/** A table of its own, without a session. over: what differs from the standard settings. */
const game = (over = {}, { id = 1, seed = 11, saved } = {}) => new GameTable({ id, seed, build: BUILD, config: validateConfig({ tables: 1, ...over }), saved })

/** Random numbers that are the same each time. below(n): a whole number from 0 to n - 1. */
class Luck {
  constructor(seed) { this.x = seed >>> 0 || 1 }
  below(n) { this.x ^= this.x << 13; this.x >>>= 0; this.x ^= this.x >>> 17; this.x ^= this.x << 5; this.x >>>= 0; return Math.floor(this.x / 2 ** 32 * n) }
}

/** Any allowed action. calm: 0 = as many raises as anything else, higher = fewer raises and folds, so that hands last longer. */
function anything(t, luck, calm = 1) {
  const l = t.legal(), least = Math.min(l.minRaiseTo, l.maxRaiseTo)
  if (l.canRaise && luck.below(3 + 3 * calm) === 0) return { type: 'raise', amount: [least, l.maxRaiseTo, least + luck.below(l.maxRaiseTo - least + 1), Math.min(l.maxRaiseTo, least + luck.below(3 * t.blinds.bb)), Math.min(l.maxRaiseTo, least + luck.below(t.pot() + 1))][luck.below(5)] }
  return { type: l.canCheck ? 'check' : luck.below(2 + calm) === 0 ? 'fold' : 'call', amount: 0 }
}

module.exports = { BUILD, parse, parts, replay, prove, proofs, unproved, hash, brain539, brain540, brain541, readBrain, situation, think, choose, FakeSolver, FakeHistory, needs, programs, realSolver, patient, CALM, busy, until, sleep, session, code, state, table, actions, MAX, rnd, game, Luck, anything }
