'use strict'
// The replay of finished hands: random hands of every kind of game, compared after every step with the chips on the table while they
// were played. The special situations are counted, so that none of them is missing without anybody noticing. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { SERVICE } = require('./helpers.js'), { play } = require('../core/hands.js'), { frames } = require(path.join(SERVICE, 'replay.js')), { said, saidYou } = require(path.join(SERVICE, 'session.js')), { shown } = require(path.join(SERVICE, 'decision.js'))

const sum = (list) => list.reduce((a, b) => a + b, 0), plain = (x) => JSON.parse(JSON.stringify(x)), CARDS = { preflop: 0, flop: 3, turn: 4, river: 5 }
/** What the table shows while the hand is played. */
const look = ({ t, playing }) => ({ playing, street: t.street, board: t.board.slice(), actor: playing ? t.actor : -1, pot: t.pot(), players: t.players.map((p) => ({ stack: p.stack, bet: p.bet, total: p.total, folded: p.folded, cards: p.cards.slice() })) })
const chips = (f) => f.seats.map((s) => [s.stack, s.bet, s.total])

/** Every rule that a replay has to keep, whatever was played. seen: how often each special situation came up. */
function compare(h, decisions, steps, seats, seen) {
  const f = frames(plain(h), plain(decisions), seats), last = f.at(-1), what = () => JSON.stringify(h), n = h.actions.length, inHand = new Map(h.players.map((p) => [p.seat, p])), start = sum(h.players.map((p) => p.before))
  const runOut = f.length - n - 2; assert.ok(runOut >= 0 && runOut <= 3, what())
  for (const [i, x] of f.entries()) {
    assert.equal(x.revision, i); assert.equal(x.note, x.text); assert.ok(x.note && !/undefined|null|NaN/.test(x.note), x.note); assert.equal(x.seats.length, seats); assert.deepEqual([x.id, x.hand, x.sb, x.bb, x.ante, x.anteType, x.straddle, x.dealer, x.you], [h.table, h.hand, h.sb, h.bb, h.ante, h.anteType, h.straddle, h.dealer, h.you])
    assert.equal(x.pot, sum(x.seats.map((s) => s.total)), 'pot = what everybody has put in'); assert.equal(x.board.length, CARDS[x.street]); assert.deepEqual(x.board, h.board.slice(0, x.board.length)); assert.equal(x.actions.length, Math.min(i, n))
    for (const s of x.seats) {
      const p = inHand.get(s.seat); assert.ok([s.stack, s.bet, s.total].every((c) => Number.isSafeInteger(c) && c >= 0) && s.bet <= s.total, 'nobody below zero'); assert.equal(s.out, !p); assert.deepEqual(s.cards, p ? p.cards : []); assert.equal(s.position, p ? p.position : null)
      if (p && x !== last) assert.equal(s.stack + s.total, p.before); if (!p) assert.deepEqual([s.stack, s.total, s.folded, s.allIn, s.last], [0, 0, false, false, null])
      assert.equal(s.allIn, x !== last && !!p && !s.folded && s.stack === 0)
    }
    if (i) for (const s of x.seats) assert.ok(s.total >= f[i - 1].seats[s.seat].total && (s.folded || !f[i - 1].seats[s.seat].folded))
  }
  // step by step beside the table: steps[0] is the table after the deal, steps[i] after action i. While it plays, its chips count
  const [dealt] = steps; assert.equal(steps.length, n + 1); assert.deepEqual([f[0].status, f[0].street, f[0].actions, f[0].decision, f[0].result], ['dealing', 'preflop', [], null, null])
  if (dealt.playing) { assert.deepEqual(chips(f[0]), dealt.players.slice(0, seats).map((p) => [p.stack, p.bet, p.total])); assert.equal(f[0].actor, dealt.actor) }
  for (let i = 1; i <= n; i++) {
    const x = f[i], a = h.actions[i - 1], before = steps[i - 1], after = steps[i], s = x.seats[a.seat], open = a.street !== 'preflop' && before.players.every((p) => p.bet === 0), told = { ...a, bb: h.bb, canCheck: open }
    assert.deepEqual([x.status, x.street, x.board], ['acting', before.street, before.board], 'a street begins with its first action'); assert.equal(a.seat, before.actor); assert.deepEqual(s.last, { type: a.type, amount: a.amount }); assert.equal(x.result, null)
    assert.deepEqual(x.seats.map((y) => y.bet), before.players.slice(0, seats).map((p, k) => p.bet + (k === a.seat ? a.paid : 0)))
    if (after.playing) { assert.deepEqual(x.seats.map((y) => [y.stack, y.total]), after.players.slice(0, seats).map((p) => [p.stack, p.total])); assert.deepEqual(x.seats.map((y) => y.folded), after.players.slice(0, seats).map((p, k) => p.folded && inHand.has(k))); assert.equal(x.actor, after.street === a.street ? after.actor : -1) } else assert.equal(x.actor, -1)
    assert.equal(x.note, a.seat === h.you ? saidYou(told) : a.position + ' ' + said(told)); assert.deepEqual(x.decision, plain(shown(decisions[i - 1])), 'the decision behind this action')
    if (open && a.type === 'raise' && !a.allIn) { assert.match(x.note, / bets? /); seen.bet++ } if (a.seat === h.you) { assert.match(x.note, /^You (fold|check|call|raise|bet|go) ?/); seen.you++ }
  }
  // the missing cards of an all-in come street by street, each in its own picture, without a bet on the table
  for (let i = n + 1; i < f.length - 1; i++) { const x = f[i], from = f[i - 1].street; assert.equal(CARDS[x.street], x.street === 'flop' ? 3 : CARDS[from] + 1); assert.deepEqual([x.status, x.actor, x.decision, x.result, x.note], ['dealing', -1, null, null, 'The ' + x.street + ' is dealt']); assert.ok(x.seats.every((s) => s.bet === 0)); assert.deepEqual(x.seats.map((s) => s.stack), f[n].seats.map((s) => s.stack)) }
  assert.deepEqual([last.status, last.actor, last.note, last.pot, last.board, last.decision], ['result', -1, h.text, h.pot, h.board, null]); assert.deepEqual(last.result, { winners: plain(h.winners), showdown: h.showdown, text: h.text })
  for (const p of h.players) assert.deepEqual([last.seats[p.seat].stack, last.seats[p.seat].bet], [p.stack, 0]); assert.equal(sum(last.seats.map((s) => s.stack)) + h.rake, start)

  // what happened in this hand
  // sizes: what everybody has bet; the ante of the big blind is in the pot, but nobody has to call it
  const live = last.seats.filter((s) => !s.out && !s.folded), sizes = h.players.map((p) => last.seats[p.seat].total - (h.anteType === 'big' ? p.ante : 0)).sort((a, b) => b - a), won = sum(h.winners.map((w) => w.amount)), forced = h.players.filter((p) => p.blind).length
  seen.hands++; seen.frames += f.length; if (!n) seen.blindsAlone++; if (runOut) { seen.runOut++; seen['runOut' + runOut]++ } if (!h.board.length) seen.foldedPreflop++; if (h.board.length && !h.showdown) seen.foldedLater++; if (h.players.length === 2) seen.headsUp++; if (h.players.length < seats) seen.emptySeats++
  if (h.showdown && new Set(live.map((s) => s.total)).size > 1 && live.length > 2) seen.sidePot++; if (won + h.rake < h.pot) { seen.goesBack++; assert.equal(h.pot - h.rake - won, sizes[0] - sizes[1]) } if (h.winners.length > 1) seen.severalWinners++
  if (h.straddle) { seen.straddle++; assert.ok(forced === 3 || h.players.some((p) => p.before === p.ante), 'three pay, or the ante has taken the last chips'); assert.equal(Math.max(...h.players.map((p) => p.blind)) <= h.straddle, true) } if (h.anteType === 'big' && h.ante) { seen.bigAnte++; assert.equal(h.players.filter((p) => p.ante).length <= 1, true) } if (h.rake) seen.rake++; if (h.players.some((p) => p.before && p.before === p.ante + p.blind)) seen.allInByBlinds++
  if (new Set(h.players.map((p) => p.before)).size > 1) seen.differentStacks++
  return f
}
const counter = () => new Proxy({}, { get: (o, k) => o[k] ?? 0 })
/** Plays hands and compares each of them. */
function run(config, seeds, hands, seen = counter(), style) {
  for (const seed of seeds) { let steps = []; play({ config, seed, hands, style, watch: (g) => { if (!g.actions.length) steps = []; steps.push(look(g)) } }, (h, d) => { compare(h, d, steps, config.seats || 8, seen) }) }
  return seen
}
const happened = (seen, ...names) => { for (const k of names) assert.ok(seen[k] >= 5, k + ' came up only ' + seen[k] + ' times'); console.log('# ' + Object.entries({ ...seen }).map(([k, v]) => k + ' ' + v).join(', ')) }

test('practice hands: every step shows the chips that were on the table', () => {
  const seen = counter(); for (let seats = 2; seats <= 8; seats++) run({ seats, stackBB: [2.1, 25, 200][seats % 3], ante: ['each', 'big', 'none'][seats % 3] }, [seats, 50 + seats], 60, seen)
  run({ seats: 4, stacks: [5, 30, 80, 2.1], ante: 'each' }, [1, 2, 3], 60, seen); run({ seats: 8, solver: '5.39' }, [4], 40, seen)
  happened(seen, 'foldedPreflop', 'foldedLater', 'runOut1', 'runOut2', 'runOut3', 'headsUp', 'sidePot', 'goesBack', 'severalWinners', 'bigAnte', 'bet', 'differentStacks')
})

test('tournaments: players without chips are gone, and the blinds alone can decide a hand', () => {
  const seen = counter(); run({ mode: 'tournament', stackBB: 10, blinds: 'turbo', levelHands: 2, payouts: 'top3' }, [1, 2, 3, 4], 110, seen); run({ mode: 'tournament', seats: 3, stackBB: 10, blinds: 'turbo', levelHands: 1, ante: 'big' }, [5, 6, 7], 110, seen); run({ mode: 'tournament', seats: 5, stackBB: 12, blinds: 'rising', levelHands: 1, ante: 'none', payouts: 'top2' }, [8], 100, seen)
  happened(seen, 'emptySeats', 'headsUp', 'blindsAlone', 'allInByBlinds', 'runOut3', 'sidePot', 'goesBack', 'severalWinners', 'bigAnte', 'foldedPreflop')
})

test('cash games: straddle, rake and buying in again', () => {
  const seen = counter(); run({ mode: 'cash', stackBB: 30, straddle: true, rake: 5, rakeCap: 3 }, [1, 2, 3], 100, seen); run({ mode: 'cash', seats: 4, stackBB: 5, straddle: true, rake: 10, ante: 'none', refill: 'always' }, [4, 5], 100, seen); run({ mode: 'cash', seats: 3, stackBB: 100, straddle: true, rake: 2.5 }, [6], 60, seen); run({ mode: 'cash', seats: 2, stackBB: 20 }, [7], 60, seen)
  happened(seen, 'straddle', 'rake', 'sidePot', 'goesBack', 'runOut3', 'foldedPreflop', 'foldedLater', 'severalWinners', 'headsUp', 'differentStacks')
})

test('the user\'s own hands: "You ...", also when the solver could not look at a decision', () => {
  const seen = counter(); run({ you: true, stackBB: 60 }, [1, 2], 70, seen); run({ you: true, mode: 'tournament', stackBB: 15, seats: 6, blinds: 'rising', levelHands: 4 }, [3], 120, seen); run({ you: true, mode: 'cash', stackBB: 100, straddle: true, rake: 3 }, [4], 60, seen, 'calm')
  happened(seen, 'you', 'bet', 'emptySeats', 'straddle', 'severalWinners'); assert.ok(seen.you > 200)
  const words = new Set(); play({ config: { you: true, stackBB: 40 }, seed: 9, hands: 150 }, (h, d) => { for (const f of frames(h, d)) if (/^You /.test(f.note)) words.add(f.note.replace(/[\d,.]+ BB/, 'X').replace(/(win|share) .*/, '$1')) })
  for (const w of ['You fold', 'You check', 'You call X', 'You raise to X', 'You bet X', 'You go all-in to X', 'You call all-in with X', 'You win']) assert.ok(words.has(w), w + ' of ' + [...words].join('; '))
})

test('a picture has every field that a table on the page has', async () => {
  const { Session } = require(path.join(SERVICE, 'session.js')), { History } = require(path.join(SERVICE, 'history.js')), { StandIn } = require('../core/hands.js'), { until } = require('./helpers.js')
  const history = new History(), s = new Session({ solver: new StandIn(), history }); let live = null; s.on('hand', () => { live ??= s.view().tables[0] }); s.start({ tables: 1, speed: 'max', mode: 'tournament', seats: 5 }); await until('some hands', () => history.finished.items.length > 3); s.stop()
  const r = await history.record({ table: 1, hand: 2 }), f = frames(r.hand, r.decisions, r.config.seats), keys = (x) => Object.keys(x).sort()
  for (const x of f) { assert.deepEqual(keys(x), [...keys(live), 'note'].sort()); for (const seat of x.seats) assert.deepEqual(keys(seat), keys(live.seats[0])); assert.deepEqual(keys(x.stats), keys(live.stats)); if (x.decision) assert.deepEqual(keys(x.decision), keys(live.decision)) }
  assert.deepEqual(keys(f.at(-1).result), keys(live.result)); assert.deepEqual(keys(f[1].actions[0]), keys(r.hand.actions[0])); assert.equal(live.seats.length, 5)
})

test('a decision that is missing or damaged leaves its picture without one, and the others keep theirs', () => {
  let looked = 0
  play({ seed: 5, hands: 30, config: { seats: 4, stackBB: 100 } }, (h, d) => {
    for (let i = 0; i < d.length; i++) { const f = frames(h, d.filter((_, k) => k !== i)); looked++; f.slice(1, d.length + 1).forEach((x, k) => { if (k === i) assert.equal(x.decision, null); else assert.equal(x.decision.id, d[k].id) }); assert.equal(f.length, frames(h, d).length) }
    assert.ok(frames(h, []).every((x) => x.decision === null)); assert.ok(frames(h).length > 1); assert.equal(frames(h, d.map((x) => ({ ...x, pot: x.pot + 1 }))).filter((x) => x.decision).length, 0, 'decisions of another hand')
  }); assert.ok(looked > 200)
})

test('the pictures do not share what changes from one to the next', () => {
  play({ seed: 6, hands: 3 }, (h, d) => { const before = plain([h, d]), f = frames(h, d), other = plain(f.slice(1)); f[0].seats[0].stack = -1; f[0].board.push(99); f[0].actions.push('x'); f[0].stats.hands = 9; assert.deepEqual(plain(f.slice(1)), other); assert.deepEqual(plain([h, d]), before) })
})

const refused = (h, code, text) => assert.throws(() => frames(h), (e) => { assert.equal(e.name, 'UserError'); assert.equal(e.code, code); assert.match(e.message, text); assert.match(e.message, /^[A-Z].*\.$/); return true })
test('hands of 6.12 and of a bot platform are refused with a sentence', () => {
  const read = (part) => fs.readdirSync(path.join(__dirname, 'fixtures')).filter((x) => x.includes(part)).flatMap((f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l))).filter((x) => x.kind === 'hand')
  const old = read('53e37f56'), bot = read('41afb196'); assert.ok(old.length && bot.length); for (const h of old) refused(h, 'no-replay', /earlier version.*choose a newer hand/); for (const h of bot) refused(h, 'no-replay', /bot platform.*choose a hand of the simulator/)
})

test('a damaged record is refused with a sentence, never shown wrongly', () => {
  let hand; play({ seed: 12, hands: 40, config: { mode: 'cash', stackBB: 50, rake: 5, seats: 6 } }, (h) => { if (h.showdown && h.actions.some((a) => a.street === 'river') && h.rake) hand ??= plain(h) }); assert.ok(hand); assert.ok(frames(hand).length > 5)
  const broken = { 'no bb': (h) => { h.bb = 0 }, 'a word for a number': (h) => { h.pot = '100' }, 'no text': (h) => { delete h.text }, 'no board': (h) => { delete h.board }, 'a short board': (h) => { h.board.pop() }, 'two boards cards': (h) => { h.board.length = 2 }, 'a card twice': (h) => { h.board[0] = h.players[0].cards[0] }, 'no such card': (h) => { h.board[0] = 52 }, 'one card': (h) => { h.players[1].cards.pop() }, 'no cards': (h) => { delete h.players[1].cards },
    'a player twice': (h) => { h.players[1].seat = h.players[0].seat }, 'a seat that does not exist': (h) => { h.players[1].seat = 8 }, 'a dealer who does not play': (h) => { h.dealer = 7 }, 'chips below zero': (h) => { h.players[0].stack = -5 }, 'half a chip': (h) => { h.players[0].before += 0.5 }, 'chips from nowhere': (h) => { h.players[0].before += 10 }, 'more blind than chips': (h) => { h.players[0].blind = h.players[0].before + 1 }, 'another pot': (h) => { h.pot += 1; h.rake += 1; h.players[0].before += 1 },
    'an action of nobody': (h) => { h.actions[0].seat = 7 }, 'an unknown action': (h) => { h.actions[0].type = 'jump' }, 'no street': (h) => { delete h.actions[0].street }, 'the streets in a wrong order': (h) => { h.actions.at(-1).street = 'flop' }, 'more paid than there is': (h) => { h.actions[0].paid = 1e9 }, 'nothing paid for a raise': (h) => { h.actions.find((a) => a.type === 'raise').paid = 0 }, 'an action is missing': (h) => { h.actions.splice(h.actions.findIndex((a) => a.paid), 1) },
    'an action after the fold': (h) => { h.actions.splice(1, 0, { ...h.actions[0], type: 'fold', paid: 0, amount: 0 }, h.actions[0]) }, 'no winners': (h) => { h.winners = null }, 'a winner who does not play': (h) => { h.winners[0].seat = 7 }, 'nobody plays': (h) => { h.players = [] }, 'an unknown ante': (h) => { h.anteType = 'x' }, 'a wrong seat of the user': (h) => { h.you = 'me' } }
  for (const [what, harm] of Object.entries(broken)) { const h = plain(hand); harm(h); try { refused(h, 'bad-record', /record is damaged/) } catch (e) { throw new Error(what + ': ' + e.message) } }
  // a call with more chips than there are, in a pot that agrees with it
  const call = plain(hand), a = call.actions.findLast((x) => x.type === 'call'), had = frames(call)[call.actions.indexOf(a)].seats[a.seat].stack, more = had + 5 - a.paid; a.paid += more; call.pot += more; refused(call, 'bad-record', /record is damaged/)
  // everybody folds to the big blind, who does nothing: what it has paid is checked all the same
  let walk; play({ seed: 3, hands: 200, config: { seats: 3 }, style: 'calm' }, (h) => { if (h.actions.every((a) => a.type === 'fold')) walk ??= plain(h) }); assert.equal(frames(walk).length, 4); const big = walk.players.find((p) => !walk.actions.some((a) => a.seat === p.seat)); walk.pot += big.before + 5 - big.blind; big.blind = big.before + 5; refused(walk, 'bad-record', /record is damaged/)
})
