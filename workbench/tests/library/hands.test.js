'use strict'
// The hands of the library: kept from the history, changed, deleted, found again with every filter and order; step by step and with all that
// was possible at each step, also when cards are not known and when a hand is not finished.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { LIBRARY, folder, Luck, hand, cards, plain, SENTENCE } = require('./helpers.js'), { play } = require('../core/hands.js'), { nobody } = require('../core/numbers.js'), { History } = require('../../app/service/history.js'), { frames: replay } = require('../../app/service/replay.js')
const { createLibrary } = require(path.join(LIBRARY, 'index.js')), { keyOf, idsOf } = require(path.join(LIBRARY, 'hands.js')), { complete, frames, steps } = require(path.join(LIBRARY, 'walk.js')), { MARKS } = require(path.join(LIBRARY, 'marks.js'))

const open = (o = {}) => { const log = [], lib = createLibrary({ dir: folder('library'), log: (t) => log.push(t), ...o }); return Object.assign(lib, { log, hands: lib.parts.hands, ask: (address, x) => lib.routes[address](typeof x === 'string' ? new URLSearchParams(x) : x) }) }
const told = (code) => (e) => e.name === 'UserError' && e.code === code && SENTENCE.test(e.message)
const CASH = { mode: 'cash', seats: 6, stackBB: 100, rake: 5, rakeCap: 3, straddle: true, ante: 'none' }, TOURNAMENT = { mode: 'tournament', seats: 5, stackBB: 20, blinds: 'turbo', ante: 'big', payouts: 'top3' }, MINE = { mode: 'practice', seats: 4, stackBB: 60, you: true }

/** A real history with the hands of three sessions: [{ session, hands: [record], decisions }]. */
async function history(each = 12) {
  const h = new History({ dir: folder('history') }), sessions = []
  for (const [i, config] of [CASH, TOURNAMENT, MINE].entries()) {
    const id = 'abcdef0' + i + '-1', about = { id, startedAt: 1766440000000 + i, hands: [], config: null }, all = []
    const g = play({ config, seed: i + 5, hands: each, session: id }, (hand, decisions) => { for (const a of hand.actions) if (a.ms !== null) a.ms += 0.37; all.push([hand, decisions]) }); about.config = g.config; h.begin({ id, startedAt: about.startedAt, config: g.config })
    for (const [hand, decisions] of all) { for (const d of decisions) h.add(d); h.hand(hand); about.hands.push({ hand, decisions }) }
    sessions.push(about)
  }
  await h.flush(); return { h, sessions }
}

test('a hand of the history is kept as it was played, once, and is still there after a new start', async () => {
  const { h, sessions } = await history(), dir = folder('library'), lib = open({ dir, history: h }), ids = new Set()
  for (const [i, { id: session, hands }] of sessions.entries()) for (const { hand, decisions } of hands) {
    const { id, same } = await lib.ask('POST /api/library/hand/keep', { session, table: hand.table, hand: hand.hand }); assert.match(id, /^[0-9a-f]{8}$/); assert.equal(same, false); ids.add(id); const kept = lib.hands.get(id)
    for (const k of Object.keys(hand)) assert.deepEqual(kept[k], k === 'actions' ? hand[k].map((a) => ({ ...a, ms: a.ms && Math.round(a.ms) })) : hand[k], k); assert.deepEqual(kept.decisions, plain(decisions.map(({ source, session: s, table, hand: n, ...d }) => d)))
    assert.deepEqual([kept.origin, kept.hero, kept.kind, kept.title, kept.note, kept.tags, kept.star, kept.review], [i === 2 ? 'you' : 'simulator', hand.you, i === 1 ? 'tournament' : 'cash', '', '', [], false, null]); assert.equal(kept.playedAt, Math.floor(hand.endedAt / 1000) * 1000); assert.ok(Date.now() - kept.addedAt < 60000)
    assert.deepEqual(kept.rules, [{ rakePercent: 5, rakeCapBB: 3, prizes: null, others: null, straddle: 200 }, { rakePercent: 0, rakeCapBB: 0, prizes: [50, 30, 20].slice(0, hand.players.length), others: null, straddle: 0 }, { rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, straddle: 0 }][i])
    const again = await lib.ask('POST /api/library/hand/keep', { session, table: hand.table, hand: hand.hand }); assert.deepEqual(again, { id, same: true })
  }
  assert.equal(ids.size, 36); assert.equal(lib.view().hands, 36); await lib.close(); const next = open({ dir }); assert.deepEqual(next.hands.list(), lib.hands.list()); for (const id of ids) assert.deepEqual(next.hands.get(id), lib.hands.get(id)); assert.equal(next.view().problem, null)
  await assert.rejects(lib.ask('POST /api/library/hand/keep', { session: sessions[0].id, table: 1, hand: 999 }), told('no-hand')); for (const wrong of [{}, { hand: 'x' }, { session: 5, hand: 1 }, { hand: 1, table: 'x' }]) await assert.rejects(lib.ask('POST /api/library/hand/keep', wrong), told('bad-request'))
})

test('a hand in which somebody paid a blind out of turn: the page gets who has paid how much, and why it cannot be judged', async () => {
  const lib = open(), raw = (posts, more = {}) => ({ sb: 50, bb: 100, ante: 0, anteType: 'none', straddle: 0, posts, dealer: 0, unfinished: true, board: [], kind: 'cash', origin: 'import', hero: 3, players: [0, 1, 2, 3, 4].map((seat) => ({ seat, before: 10000, cards: seat === 3 ? cards('AhKd') : null })), actions: [], ...more })
  const said = 'In this hand somebody paid an extra blind, because they were new at the table or had missed one. The solver cannot be asked about that, so the hand can be looked at, but not judged. '
  for (const [posts, words] of [[[{ seat: 4, live: 100, dead: 0 }], 'CO paid 1.0 BB.'], [[{ seat: 4, live: 0, dead: 50 }, { seat: 3, live: 100, dead: 50 }], 'UTG paid 1.5 BB, of which 0.5 BB only lies in the pot. CO paid 0.5 BB, which only lies in the pot.']]) {
    const { id } = lib.hands.take(raw(posts)), got = await lib.ask('GET /api/library/hand', 'id=' + id); assert.deepEqual(got.notes, [said + words]); assert.deepEqual(got.hand.posts.map((p) => p.seat), posts.map((p) => p.seat).sort()); assert.equal(got.frames[0].pot, 150 + posts.reduce((s, p) => s + p.live + p.dead, 0))
    const { id: played } = lib.hands.take(raw(posts, { actions: [{ seat: 3, type: posts.length > 1 ? 'check' : 'call', amount: 0 }] })); await assert.rejects(async () => lib.ask('POST /api/library/scenario/from', { id: played, step: 0 }), (e) => told('missed-blind')(e) && said.trim() === e.message)
  }
  // nothing about it stands beside other hands, and their ids are what they always were
  const { id } = lib.hands.take(raw(undefined)), got = await lib.ask('GET /api/library/hand', 'id=' + id); assert.equal(got.notes, undefined); assert.equal('posts' in got.hand, false); assert.equal(id, keyOf(complete(raw([])).hand).slice(0, 8)); assert.equal(id, '700f0c69')
})

test('the file that the page History saves can be added too: every hand with its game, its prizes, its rake and the user, as if it was kept there', async () => {
  const STAGE = { mode: 'practice', seats: 5, stackBB: 30, stage: { prizes: [40, 30, 20, 10], others: [{ players: 3, stackBB: 25 }] } }, text = (h) => JSON.stringify(h.exportJson({ app: 'x' }))
  for (const [i, config] of [CASH, TOURNAMENT, MINE, STAGE].entries()) {
    const h = new History({ dir: folder('history') }), session = 'abcdef1' + i + '-1', all = [], g = play({ config, seed: i + 5, hands: 6, session }, (hand, decisions) => all.push([hand, decisions])); h.begin({ id: session, source: 'simulator', startedAt: 1766440000000, config: g.config }); for (const [hand, decisions] of all) { for (const d of decisions) h.add(d); h.hand(hand) } await h.flush()
    const a = open({ history: h }), b = open(), whole = (l) => l.hands.find(new URLSearchParams('sort=oldest')).map((x) => { const { addedAt, ...rest } = l.hands.get(x.id); return rest }); for (const [hand] of all) await a.ask('POST /api/library/hand/keep', { session, table: hand.table, hand: hand.hand })
    const got = await b.ask('POST /api/library/import', { text: text(h) }); assert.deepEqual([got.added, got.same, got.skipped], [all.length, 0, []]); assert.deepEqual(whole(b), whole(a)); assert.deepEqual([(await b.ask('POST /api/library/import', { text: text(h) })).same, (await a.ask('POST /api/library/import', { text: text(h) })).same], [all.length, all.length]); const [first] = whole(b); assert.equal(first.kind, i % 2 ? 'tournament' : 'cash'); assert.deepEqual([first.origin, first.hero === null], i === 2 ? ['you', false] : ['simulator', true])
    // a file without the settings of the session, or with others than there can be: the hands are read, and nothing is invented
    const file = JSON.parse(text(h)); for (const wrong of [null, 'x', { mode: 'tournament', payouts: 'own', prizes: 'x' }, { mode: 'practice', stage: { prizes: [[]] } }]) { const c = open(), { added, skipped } = await c.ask('POST /api/library/import', { text: JSON.stringify({ ...file, session: { ...file.session, config: wrong } }) }); assert.deepEqual([added, skipped], [all.length, []], JSON.stringify(wrong)); assert.ok(whole(c).every((x) => x.rules.prizes === null && x.rules.others === null)) }
  }
  const h = new History({ dir: folder('history') }); h.begin({ id: 'abcdef20-1', source: 'x-platform', startedAt: 1 }); h.hand({ source: 'x-platform', session: 'abcdef20-1', table: null, hand: 1, startedAt: 1, endedAt: 2, bb: 100, board: [], pot: 150, players: [], actions: [], winners: [], showdown: false, text: '' }); h.hand({ source: 'x-platform', session: 'abcdef20-1', table: null, hand: 2, startedAt: 1, endedAt: 2, bb: 100, board: [], pot: 150, players: [], actions: [], winners: [], showdown: false, text: '' }); await h.flush()
  const got = await open().ask('POST /api/library/import', { text: text(h) }); assert.equal(got.added, 0); assert.deepEqual(got.skipped.map((x) => x.reason), ['This file holds hands of a bot platform. The app saves too little about them to play them again.'])
})

test('a stage of a larger tournament, and a hand of an old version without the chips', async () => {
  const [{ hand: h, decisions }] = (await history(2)).sessions[2].hands, stage = { prizes: [30, 20, 10], others: [{ players: 12, stackBB: 30 }] }, seen = { 1: nobody(7) }, trust = { z: 0.75, least: 5 }; let answer = { hand: { ...h, trust, seen }, decisions, config: { mode: 'practice', stage } }; const lib = open({ history: { record: async () => answer } })
  const { id } = await lib.ask('POST /api/library/hand/keep', { hand: 1 }), kept = lib.hands.get(id); assert.equal(kept.kind, 'tournament'); assert.deepEqual([kept.rules.prizes, kept.rules.others], [[30, 20, 10], stage.others]); assert.deepEqual([kept.seen, kept.trust], [seen, trust])
  answer = { hand: h, decisions, config: { mode: 'tournament', payouts: 'winner', rake: 5, rakeCap: 3, straddle: true } }; const other = open({ history: { record: async () => answer } }), { id: first } = await other.ask('POST /api/library/hand/keep', { hand: 1 }); assert.deepEqual([other.hands.get(first).kind, other.hands.get(first).rules], ['tournament', { rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, straddle: 0 }], 'what is only for cash games does not count')
  answer = { hand: { ...h, players: h.players.map(({ before, ...p }) => p) }, decisions, config: null }; await assert.rejects(lib.ask('POST /api/library/hand/keep', { hand: 1 }), told('no-chips'))
})

test('the same hand has the same id, whatever is written beside it; every other hand has another one', () => {
  const o = { seats: 6, hero: 'CO', cards: { CO: 'AhKd' }, play: 'UTG r250, HJ f, CO c, BTN f, SB f, BB f | 7c8d2s | UTG b300, CO f' }, first = complete(hand(o)).hand, key = keyOf(first), lib = open(), id = lib.hands.put(hand(o)); assert.equal(id, idsOf(key)[0])
  const doubled = hand(o); for (const x of [doubled.players, doubled.actions].flat()) { if (x.before) x.before *= 10; if (x.amount) x.amount *= 10 } doubled.sb *= 10; doubled.bb *= 10; doubled.players.find((p) => p.cards).cards.reverse(); doubled.board = [doubled.board[2], doubled.board[0], doubled.board[1]]
  assert.equal(lib.hands.put({ ...doubled, hero: 0, title: 'x', kind: 'tournament' }), id, 'other chips, another order of the cards'); assert.equal(lib.hands.count, 1); assert.equal(lib.hands.get(id).title, '')
  const others = [{ dealer: 1 }, { cards: { CO: 'AhKs' } }, { cards: { CO: 'AhKd', BTN: '2c2d' } }, { play: o.play.replace('b300', 'b301') }, { play: o.play.replace('7c8d2s', '7c8d2h') }, { stacks: { BB: 9999 } }, { ante: 10 }, { ref: '77' }, { ref: '78' }], ids = others.map((x) => lib.hands.put(hand({ ...o, ...x }))); assert.equal(new Set([id, ...ids]).size, others.length + 1)
  const long = (turn, river) => keyOf(complete(hand({ seats: 2, play: `BTN/SB c, BB x | 7c8d2s | BB x, BTN/SB x | ${turn} | BB x, BTN/SB x | ${river} | BB b200, BTN/SB f` })).hand); assert.equal(long('3h', '4c'), long('3h', '4c')); assert.notEqual(long('3h', '4c'), long('4c', '3h'), 'the turn and the river are not the same')
  const blind = (dealer) => keyOf(complete({ sb: 50, bb: 100, ante: 0, anteType: 'none', dealer, players: [{ seat: 0, before: 50, cards: cards('AhAd') }, { seat: 1, before: 50, cards: cards('KhKd') }], board: cards('2c3c7d9sJh'), actions: [] }).hand); assert.notEqual(blind(0), blind(1), 'both are all-in with their blinds: only the button tells who paid which')
  // two hands whose ids begin alike: the later one gets the next digits, and is found again
  const other = hand({ ...o, dealer: 2 }), k = keyOf(complete(other).hand), taken = idsOf(k)[0], store = lib.store('hands'); store.put({ ...lib.hands.get(id), id: taken, key: 'something else' }); assert.equal(lib.hands.put(other), idsOf(k)[1]); assert.equal(lib.hands.put(other), idsOf(k)[1])
})

test('a hand that could not have happened is not taken', () => {
  const lib = open(), o = { seats: 3, play: 'BTN r250, SB f, BB c | 7c8d2s | BB x, BTN b300, BB f' }, bad = (change, words) => { const h = hand(o); change(h); assert.throws(() => lib.hands.put(h), (e) => told('impossible')(e) && e.status === 400 && words.test(e.message), String(words)) }
  bad((h) => { h.actions[0].amount = 150 }, /BTN cannot raise to 150 here: possible is from 200 to 10,000/); bad((h) => { h.actions[1].seat = 2 }, /turn of SB here, not of BB/); bad((h) => { h.actions[3].type = 'call' }, /BB cannot call here: there is no bet/); bad((h) => { h.actions[2].type = 'check' }, /BB cannot check here: 150 must be called/)
  bad((h) => { h.actions.pop() }, /stops too soon: it is the turn of BB/); bad((h) => { h.actions.push({ seat: 0, type: 'check', amount: 0 }) }, /action after the end/); bad((h) => { h.board = [] }, /flop are missing/); bad((h) => { h.board.push(9) }, /more shared cards/); bad((h) => { h.board[1] = h.board[0] }, /same card/); bad((h) => { h.players[1].cards = [5, 5] }, /same card/)
  bad((h) => { h.board = h.board.slice(0, 2) }, /cards of this hand/); bad((h) => { h.dealer = 7 }, /button/); bad((h) => { h.players[0].before = 0 }, /stack/); bad((h) => { h.sb = 0 }, /blinds/); bad((h) => { h.straddle = 200 }, /straddle/); bad((h) => { h.players = [h.players[0]] }, /2 to 8 players/); bad((h) => { h.winners = [{ seat: 1, amount: 900 }] }, /folded cannot win/); bad((h) => { h.winners = [{ seat: 0, amount: 901 }] }, /there was 550 to win/); bad((h) => { h.rake = 2000 }, /taken from the pot/)
  const shown = (cards, more) => hand({ seats: 2, cards, play: 'BTN/SB c, BB x | 7c8d2s | BB x, BTN/SB x | 3h | BB x, BTN/SB x | 4c | BB x, BTN/SB x', ...more }); assert.throws(() => lib.hands.put(shown({ BB: 'AhAd' })), told('impossible'), 'who won?'); assert.throws(() => lib.hands.put(shown({ BB: 'AhAd', 'BTN/SB': 'KhKd' }, { wins: 'BTN/SB' })), /best hand/); assert.ok(lib.hands.put(shown({ BB: 'AhAd', 'BTN/SB': 'KhKd' }))); assert.equal(lib.hands.count, 1)
})

test('step by step and what was possible, against what the table itself had offered', () => {
  let n = 0
  for (const [i, config] of [CASH, TOURNAMENT, MINE, { mode: 'practice', seats: 8, stacks: [3, 20, 55, 100, 8, 2.1, 30, 200] }].entries()) {
    let offered = []; const watch = (g) => { if (!g.playing) return; const { canCheck, callAmount, canRaise, minRaiseTo, maxRaiseTo } = g.t.legal(); offered.push({ actor: g.t.actor, pot: g.pot, canCheck, callAmount, canRaise, minRaiseTo, maxRaiseTo }) }
    play({ config, seed: i + 40, hands: 60, watch }, (h, decisions) => {
      const seen = offered, list = steps(h), all = frames({ ...h, hero: h.players[0].seat, decisions }); offered = []; assert.equal(list.length, h.actions.length); assert.deepEqual(all, replay(h, decisions).map((f) => ({ ...f, hero: h.players[0].seat }))); n += list.length
      for (const [k, s] of list.entries()) {
        const { type, amount, seat, street, position, paid, allIn } = h.actions[k], o = seen[k], f = all[k], p = f.seats[seat], fresh = f.street !== street
        assert.deepEqual([s.step, s.type, s.amount, s.seat, s.street, s.position, s.paid, s.allIn], [k, type, amount, seat, street, position, paid, allIn]); assert.deepEqual([o.actor, o.pot, o.canCheck, o.canCheck ? 0 : o.callAmount, o.canRaise], [s.seat, s.pot, s.legal.canCheck, s.legal.callAmount, s.legal.canRaise]); if (o.canRaise) assert.deepEqual([Math.min(o.minRaiseTo, o.maxRaiseTo), o.maxRaiseTo], [s.legal.minRaiseTo, s.legal.maxRaiseTo])
        assert.equal(s.toCall, s.legal.callAmount); assert.deepEqual([f.actions.length, f.pot, p.stack, fresh ? 0 : p.bet], [k, s.pot, s.stack, s.bet]); assert.equal(s.players, f.seats.filter((x) => x.position && !x.folded).length); assert.equal(s.currentBet, fresh ? 0 : Math.max(street === 'preflop' ? h.bb : 0, ...f.seats.map((x) => x.bet)), 'a big blind that was all-in for less still asks for a whole one')
      }
    })
  }
  assert.ok(n > 1500, String(n))
})

test('cards that nobody knows are null in every frame, and nothing else changes', () => {
  const luck = new Luck(6); play({ config: CASH, seed: 9, hands: 40 }, (h, decisions) => {
    const hidden = new Set(h.players.filter(() => luck.below(2)).map((p) => p.seat)), some = { ...h, decisions, players: h.players.map((p) => (hidden.has(p.seat) ? { ...p, cards: null } : p)) }, before = JSON.stringify(some), want = replay(h, decisions); for (const f of want) { f.hero = null; for (const s of f.seats) if (hidden.has(s.seat)) s.cards = null }
    assert.deepEqual(frames(some), want); assert.deepEqual(steps(some), steps(h)); assert.equal(JSON.stringify(some), before)
  })
  const strange = complete(hand({ seats: 2, play: 'BTN/SB f' })).hand; for (const decisions of [[{}], [{ seat: 0, pot: 150, street: 'preflop', type: 'fold', amount: 0 }], 'x', null]) assert.equal(frames({ ...strange, decisions }).length, 3)
})

test('a hand that is not finished: it stops at the question', () => {
  const lib = open(), h = hand({ seats: 6, hero: 'BB', cards: { BB: 'AhKd' }, unfinished: true, play: 'UTG r250, HJ f, CO c, BTN f, SB f, BB c | 7c8d2s' }), id = lib.hands.put({ ...h, origin: 'training', title: 'A question' }), kept = lib.hands.get(id), { hand: shown, frames: all, decisions } = lib.ask('GET /api/library/hand', 'id=' + id)
  assert.deepEqual([kept.unfinished, kept.winners, kept.showdown, kept.text, kept.pot, kept.origin, shown.title], [true, [], false, 'The hand is not finished', 800, 'training', 'A question']); assert.equal(decisions.length, 6); assert.deepEqual([all.at(-1).actor, all.at(-1).street, all.at(-1).board.length, all.at(-1).pot, all.at(-1).status], [h.hero, 'flop', 3, 800, 'dealing']); assert.equal(all.some((f) => f.result), false); assert.deepEqual(all.at(-1).seats.map((s) => s.stack).slice(0, 6), [10000, 9950, 9750, 9750, 10000, 9750])
  const [line] = lib.ask('GET /api/library/hands', '').hands; assert.deepEqual([line.hero.resultBB, line.potBB], [null, 8]); assert.ok(!line.marks.some((m) => /^(end|result):/.test(m))); assert.notEqual(lib.hands.put({ ...h, unfinished: undefined, board: [], actions: h.actions.slice(0, 1).concat(h.actions.slice(1, 6).map((a) => ({ seat: a.seat, type: 'fold', amount: 0 }))) }), id)
  const first = lib.hands.put({ ...hand({ seats: 3, hero: 'BTN', cards: { BTN: '7c7d' }, unfinished: true, play: '' }) }), { frames: one, decisions: none } = lib.ask('GET /api/library/hand', 'id=' + first); assert.deepEqual([one.length, one[0].actor, none], [1, 0, []])
})

test('title, note, tags, star and hero can be changed; the marks follow, and wrong things are refused', () => {
  const lib = open(), id = lib.hands.put(hand({ seats: 6, hero: 'CO', cards: { CO: 'AhKd', BB: '7c7d' }, play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | 7h8d2s | BB x, CO b300, BB r900, CO f' })), change = (x) => lib.ask('POST /api/library/hand/change', { id, ...x }), rev = lib.view().rev
  const { hand: line } = change({ title: '  A   raise on\nthe flop ', note: 'First line\r\nsecond line  \n', tags: [' Check-raise ', 'cbet', 'check-raise', 'a,b', ''], star: true }); assert.ok(lib.view().rev > rev); const h = lib.hands.get(id)
  assert.deepEqual([h.title, h.note, h.tags, h.star], ['A raise on the flop', 'First line\nsecond line', ['Check-raise', 'cbet', 'a b'], true]); assert.deepEqual(line, lib.ask('GET /api/library/hands', '').hands[0]); assert.deepEqual([line.title, line.star, line.hero.position, line.hero.resultBB, line.loss], ['A raise on the flop', true, 'CO', -5.5, null]); assert.ok(line.marks.includes('result:lost') && !line.marks.includes('play:own-check-raise'))
  change({ title: 'A\u0000 raise\u202e on the\x85flop', note: '\x07First\u2028second\tline \ufeff', tags: ['\u0000=2+2', '\u200bc\u00adbet'] }); assert.deepEqual((({ title, note, tags }) => [title, note, tags])(lib.hands.get(id)), ['A raise on the flop', 'First\nsecond\tline', ['=2+2', 'cbet']], 'without what nobody can see'); change({ note: h.note, tags: h.tags })
  change({ hero: 5 + 1 - 4 }); const bb = lib.hands.get(id); assert.equal(bb.players.find((p) => p.seat === 2).position, 'BB'); assert.deepEqual([bb.hero, lib.hands.summary(bb).hero.resultBB], [2, 6]); for (const m of ['position:BB', 'result:won', 'play:own-check-raise', 'hand-flop:three']) assert.ok(bb.marks.includes(m), m); assert.equal(bb.title, 'A raise on the flop')
  change({ hero: null }); assert.equal(lib.hands.summary(lib.hands.get(id)).hero, null); assert.ok(!lib.hands.get(id).marks.some((m) => m.startsWith('position:')))
  for (const [x, code] of [[{ title: 5 }, 'bad-request'], [{ note: 'x'.repeat(5001) }, 'too-long'], [{ title: 'x'.repeat(121) }, 'too-long'], [{ tags: ['river', 'y'.repeat(41)] }, 'too-long'], [{ tags: 'x' }, 'bad-request'], [{ tags: [5] }, 'bad-request'], [{ tags: Array.from({ length: 21 }, (_, i) => 't' + i) }, 'too-many-tags'], [{ star: 1 }, 'bad-request'], [{ hero: 7 }, 'no-seat']]) assert.throws(() => change(x), told(code)); assert.throws(() => lib.ask('POST /api/library/hand/change', { id: 'nobody', star: true }), (e) => told('no-hand')(e) && e.status === 404)
  assert.equal(change({ title: 'x'.repeat(120) + ' ' }).hand.title, 'x'.repeat(120)); assert.deepEqual(change({}).hand.tags, ['Check-raise', 'cbet', 'a b']); assert.deepEqual(change({ tags: ['y'.repeat(40)] }).hand.tags, ['y'.repeat(40)]); change({ tags: ['Check-raise', 'cbet', 'a b'] })
  // nothing else can be changed from outside, and nobody is told that it was
  const before = lib.hands.get(id), all = { review: { decisions: [] }, marks: [], origin: 'you', board: [], players: [], prizes: [50, 30, 20], kind: 'tournament' }; for (const x of [all, { title: 'New', ...all }, ...Object.entries(all).map(([k, v]) => ({ [k]: v }))]) assert.throws(() => change(x), (e) => told('bad-request')(e) && /A hand has no "\w+" that can be changed/.test(e.message)); assert.deepEqual(lib.hands.get(id), before)
})

test('prizes, players at other tables and the rake of a hand from a text can be filled in later: checked, and the review that did not count them is gone', () => {
  const lib = open(), spot = require(path.join(LIBRARY, 'spot.js')), none = { rakePercent: null, rakeCapBB: null }, play = 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | 7h8d2s | BB x, CO b300, BB f', put = (more, own = 'AhKd') => lib.hands.put(hand({ seats: 6, hero: 'CO', cards: { CO: own }, play, origin: 'import', ...more })), rules = (id) => { const { rakePercent, rakeCapBB, prizes, others } = lib.hands.get(id).rules; return [rakePercent, rakeCapBB, prizes, others] }
  const change = (id, x) => lib.ask('POST /api/library/hand/change', { id, rules: x }), reviewed = (id) => lib.hands.change(id, { review: { version: '5.41', decisions: [{ step: 2, seat: lib.hands.get(id).hero, word: 'big', loss: 3 }] } }), marked = (id) => lib.hands.get(id).marks.filter((m) => m.startsWith('review:')).join(), notes = (id) => spot.untold(spot.fromHand(lib.hands.get(id), 2))
  // a tournament: the way the review of 6.14 was tested, then as the page sends it
  const t = put({ kind: 'tournament', rules: { rakePercent: 0, rakeCapBB: 0 } }); assert.deepEqual([rules(t), notes(t)], [[0, 0, null, null], ['Counted in chips, because the prizes are not known.']]); reviewed(t); assert.equal(marked(t), 'review:big'); const rev = lib.view().rev
  const got = change(t, { prizes: [50, 30, 20], others: null }); assert.equal(got.dropped, true); assert.deepEqual(got.rules, lib.hands.get(t).rules); assert.deepEqual([got.hand.loss, lib.hands.get(t).review, marked(t), rules(t), notes(t)], [null, null, 'review:none', [0, 0, [50, 30, 20], null], []]); assert.ok(lib.view().rev > rev); assert.deepEqual(spot.fromHand(lib.hands.get(t), 2).prizes, [50, 30, 20]); assert.deepEqual(lib.ask('GET /api/library/hand', 'id=' + t).hand.rules.prizes, [50, 30, 20])
  reviewed(t); assert.equal(change(t, { prizes: '50; 30; 20', others: '' }).dropped, undefined); assert.equal(marked(t), 'review:big', 'the same again changes nothing'); assert.equal(change(t, { others: '12 x 25' }).dropped, true); assert.deepEqual(rules(t), [0, 0, [50, 30, 20], [{ players: 12, stackBB: 25 }]], 'what is left out stays'); lib.ask('POST /api/library/hand/change', { id: t, title: 'Bubble', rules: { prizes: ' ', others: ' ' } }); assert.deepEqual([rules(t), notes(t).length, lib.hands.get(t).title], [[0, 0, null, null], 1, 'Bubble'])
  // a cash game
  const c = put({ kind: 'cash', rules: none }, 'AhQd'); assert.deepEqual(notes(c), ['The rake of this game is not known and was not counted.']); reviewed(c); assert.equal(change(c, { rakePercent: '4,5 %', rakeCapBB: '3' }).dropped, true); assert.deepEqual([rules(c), notes(c)], [[4.5, 3, null, null], []]); assert.deepEqual([spot.fromHand(lib.hands.get(c), 2)].map((s) => [s.rakePercent, s.rakeCapBB]), [[4.5, 3]])
  for (const [x, want] of [[{ rakeCapBB: '' }, [4.5, 0]], [{ rakePercent: 0 }, [0, 0]], [{ rakePercent: '' }, [null, null]], [{ rakePercent: 5, rakeCapBB: 2 }, [5, 2]], [{ rakePercent: null, rakeCapBB: null }, [null, null]]]) { change(c, x); assert.deepEqual(rules(c).slice(0, 2), want, JSON.stringify(x)) } assert.equal(notes(c).length, 1)
  // what is wrong is refused, and nothing of it is kept, neither what was right beside it
  const refused = (id, x, code, words) => { const old = lib.hands.get(id); assert.throws(() => lib.ask('POST /api/library/hand/change', { id, note: 'x', rules: x }), (e) => told(code)(e) && words.test(e.message), JSON.stringify(x)); assert.deepEqual(lib.hands.get(id), old) }
  for (const [x, words] of [[{ prizes: 'half' }, /must be percent/], [{ prizes: '20, 30, 50' }, /no place may get more/], [{ prizes: [80, 40] }, /more than 100 percent/], [{ others: '12 x 25' }, /only when there are prizes/], [{ prizes: '60, 40', others: '12' }, /for example 12 x 25/]]) refused(t, x, 'bad-situation', words)
  for (const [x, words] of [[{ rakePercent: 51 }, /between 0 and 50 percent/], [{ rakePercent: 'five' }, /between 0 and 50 percent/], [{ rakePercent: 5, rakeCapBB: -1 }, /between 0 and 10,000/], [{ rakePercent: {} }, /between 0 and 50 percent/], [{ prizes: '60, 40' }, /cash game has no prizes/]]) refused(c, x, 'bad-situation', words)
  refused(t, { rakePercent: 5 }, 'bad-rake', /takes no rake from the pots/); refused(c, { rakeCapBB: 3 }, 'bad-rake', /says nothing without the rake/); for (const x of [null, 5, [], 'x', { straddle: 200 }, { prices: '60, 40' }]) refused(t, x, 'bad-request', /./)
  // the app knows these itself
  for (const [origin, words] of [['simulator', /the simulator has played it/], ['you', /the simulator has played it/], ['training', /belong to its scenario/]]) refused(put({ kind: 'tournament', origin }, { simulator: 'AhJd', you: 'AhTd', training: 'Ah9d' }[origin]), { prizes: '60, 40' }, 'known', words)
})

test('a review: the largest mistake of the hero is found by its word, its size and its mark', () => {
  const lib = open(), id = lib.hands.put(hand({ seats: 2, hero: 'BB', cards: { BB: '7c7d', 'BTN/SB': 'AhKd' }, play: 'BTN/SB r250, BB c | 7h8d2s | BB x, BTN/SB b300, BB f' })), line = () => lib.ask('GET /api/library/hands', '').hands[0], mark = () => line().marks.filter((m) => m.startsWith('review:')).join(), d = (step, seat, word, loss, more) => ({ step, seat, word, loss, ...more })
  assert.deepEqual([line().loss, mark()], [null, 'review:none']); lib.hands.change(id, { review: { version: '5.41', decisions: [d(0, 0, 'big', 9), d(1, 1, 'best', 0.02), d(2, 1, 'fine', 0.08)] } }); assert.deepEqual([line().loss, mark()], [0, 'review:clean'], 'a mistake of the other player is none of the hero')
  lib.hands.change(id, { review: { version: '5.41', decisions: [d(1, 1, 'small', 0.4), d(2, 1, 'fine', 0.09), d(4, 1, 'mistake', 1.254), d(5, 1, null, null)] } }); assert.deepEqual([line().loss, mark()], [1.25, 'review:mistake']); assert.equal(lib.ask('GET /api/library/hand', 'id=' + id).review.version, '5.41'); assert.deepEqual(lib.ask('GET /api/library').counts.reviewed, 1)
  lib.hands.change(id, { review: { decisions: [d(1, 1, 'big', 3.5, { lossBB: 2.5 })] } }); assert.deepEqual([line().loss, mark()], [2.5, 'review:big'], 'with prizes the loss is a share of them, and lossBB says it in big blinds'); assert.equal(lib.ask('GET /api/library/hands', 'loss=2.6').total, 0); assert.equal(lib.ask('GET /api/library/hands', 'loss=2.5').total, 1)
  lib.hands.change(id, { hero: 0 }); assert.deepEqual([line().loss, mark()], [null, 'review:none'], 'the review was about the other seat'); lib.hands.change(id, { review: null }); assert.equal(lib.hands.get(id).review, null)
})

test('a review by an earlier build of the solver says so to the page; what is stored stays as it is', () => {
  const lib = open({ solver: { status: () => ({ build: now }) } }), id = lib.hands.put(hand({ seats: 2, hero: 'BB', cards: { BB: '7c7d' }, play: 'BTN/SB r250, BB f' })), review = (x) => { lib.hands.change(id, { review: { version: '5.41', build: 'old', decisions: [], ...x } }); return lib.ask('GET /api/library/hand', 'id=' + id).review }, words = 'An earlier build of solver 5.41 made this review. "Review again" asks the one in this program.'; let now = 'new'
  assert.deepEqual(review({}).notes, [words]); assert.deepEqual(review({ notes: ['Another sentence.'] }).notes, ['Another sentence.', words]); assert.deepEqual(lib.hands.get(id).review.notes, ['Another sentence.'], 'nothing is written into the review itself'); assert.match(words, SENTENCE)
  for (const x of [{ build: 'new' }, { build: undefined }, { version: '5.40' }]) assert.equal(review(x).notes, undefined, JSON.stringify(x)); now = undefined; assert.equal(review({}).notes, undefined, 'the build of this program is not known yet')
  lib.hands.change(id, { review: null }); assert.equal(lib.ask('GET /api/library/hand', 'id=' + id).review, null)
})

test('every filter and every order, against looking at the hands one by one', async () => {
  const { h, sessions } = await history(40), lib = open({ history: h }), luck = new Luck(12), words = ['River', 'bluff', 'look again', 'Turn'], all = []
  for (const { id: session, hands } of sessions) for (const { hand } of hands) {
    const { id } = await lib.ask('POST /api/library/hand/keep', { session, table: 1, hand: hand.hand }), hero = luck.below(4) ? luck.of(hand.players).seat : null, day = Date.UTC(2026, 10, 1 + luck.below(50), 12)
    lib.store('hands').change(id, { playedAt: day }); lib.hands.change(id, { hero, star: luck.below(3) === 0, tags: words.filter(() => luck.below(3) === 0), title: luck.below(2) ? 'Hand of ' + luck.of(words) : '', note: luck.below(2) ? 'I should have ' + luck.of(['folded', 'called']) : '', ...(luck.below(2) && hero !== null && { review: { decisions: [{ seat: hero, word: luck.of(['best', 'small', 'big']), loss: luck.below(500) / 100 }] } }) }); all.push(id)
  }
  const lines = () => all.map((id) => { const x = lib.hands.get(id); return { ...lib.hands.summary(x), note: x.note, addedAt: x.addedAt, at: all.indexOf(id) } }), list = lines(), marks = [...new Set(list.flatMap((x) => x.marks))], ask = (q) => lib.ask('GET /api/library/hands', new URLSearchParams(q).toString())
  const known = (a, b, x, y) => (a === null) - (b === null) || (a === null ? 0 : x - y), order = { newest: (a, b) => b.playedAt - a.playedAt, oldest: (a, b) => a.playedAt - b.playedAt, pot: (a, b) => b.potBB - a.potBB, won: (a, b) => known(a.hero, b.hero, b.hero?.resultBB, a.hero?.resultBB), lost: (a, b) => known(a.hero, b.hero, a.hero?.resultBB, b.hero?.resultBB), loss: (a, b) => known(a.loss, b.loss, b.loss, a.loss), added: () => 0 }
  let found = 0
  for (let i = 0; i < 600; i++) {
    const q = {}, tests = []; if (!luck.below(3)) { const m = luck.of(marks), other = luck.of(marks), group = (x) => x.split(':')[0], or = group(m) === group(other) && !MARKS.get(m).several; q.mark = m + ',' + other; tests.push((x) => (or ? x.marks.includes(m) || x.marks.includes(other) : x.marks.includes(m) && x.marks.includes(other))) }
    if (!luck.below(4)) { const chosen = [...new Set([luck.of(words), luck.of(words)])]; q.tag = chosen.join(',').toLowerCase(); tests.push((x) => chosen.every((t) => x.tags.includes(t))) } if (!luck.below(5)) { q.star = '1'; tests.push((x) => x.star) } if (!luck.below(5)) { q.kind = 'cash'; tests.push((x) => x.kind === 'cash') } if (!luck.below(5)) { q.origin = 'you,import'; tests.push((x) => x.origin === 'you') }
    if (!luck.below(4)) { const day = Date.UTC(2026, 10, 1 + luck.below(50), 12); q.from = luck.below(2) ? String(day) : new Date(day).toISOString().slice(0, 10); tests.push((x) => x.playedAt >= day) } if (!luck.below(4)) { const day = Date.UTC(2026, 10, 1 + luck.below(50), 12); q.to = luck.below(2) ? String(day) : new Date(day).toISOString().slice(0, 10); tests.push((x) => x.playedAt <= day) }
    if (!luck.below(5)) { q.loss = '1.5'; tests.push((x) => x.loss !== null && x.loss >= 1.5) } if (!luck.below(4)) { q.text = luck.of(['FOLDED', 'river hand', 'wins', 'with a pair', 'zzz']); tests.push((x) => q.text.toLowerCase().split(' ').every((w) => (x.title + ' ' + x.note + ' ' + x.text + ' ' + x.tags.join(' ')).toLowerCase().includes(w))) }
    if (luck.below(4)) q.sort = luck.of([...Object.keys(order), 'nonsense']); const want = list.filter((x) => tests.every((t) => t(x))).sort((a, b) => (order[q.sort] || order.newest)(a, b) || b.at - a.at), offset = luck.below(3) ? 0 : luck.below(20), limit = luck.below(2) ? 50 : 1 + luck.below(30); if (offset) q.offset = offset; if (limit !== 50) q.limit = limit
    const got = ask(q); assert.equal(got.total, want.length, JSON.stringify(q)); assert.deepEqual(got.hands, want.slice(offset, offset + limit).map(({ note, addedAt, at, ...x }) => x), JSON.stringify(q)); found += want.length
  }
  assert.ok(found > 1500, String(found)); assert.equal(ask({ limit: 100000 }).hands.length, 120); assert.equal(ask({ limit: 0 }).hands.length, 1); assert.equal(ask({ limit: 'x', offset: -5 }).hands.length, 50); assert.equal(ask({ mark: 'nothing:known' }).total, 0); assert.equal(ask({ from: 'yesterday', to: '' }).total, 120)
  // the numbers beside the filters are what the filters find
  const { counts, tags, marks: numbers, limits } = lib.ask('GET /api/library'); assert.equal(counts.hands, 120); assert.equal(counts.star, ask({ star: 1 }).total); assert.deepEqual(counts.kind, { cash: ask({ kind: 'cash' }).total, tournament: ask({ kind: 'tournament' }).total }); assert.deepEqual(counts.origin, { you: 40, simulator: 80 }); assert.equal(counts.reviewed, list.filter((x) => x.loss !== null).length); assert.equal(limits.hands, 20000)
  assert.deepEqual(new Set(numbers.map((m) => m.id)), new Set(marks)); for (const m of numbers) { assert.equal(ask({ mark: m.id }).total, m.hands, m.id); assert.ok(m.name && m.group) } assert.deepEqual(tags.map((t) => t.id), [...words].sort((a, b) => a.localeCompare(b))); for (const t of tags) assert.equal(ask({ tag: t.id }).total, t.hands)
})

test('hands are deleted for good, and only those', async () => {
  const dir = folder('library'), lib = open({ dir }), ids = [250, 260, 270, 280].map((x) => lib.hands.put(hand({ seats: 2, play: 'BTN/SB r' + x + ', BB f' }))); assert.deepEqual(lib.ask('POST /api/library/hand/delete', { ids: [ids[1], ids[3], 'nobody'] }), { deleted: 2 }); assert.equal(lib.view().hands, 2); assert.throws(() => lib.ask('GET /api/library/hand', 'id=' + ids[1]), told('no-hand'))
  for (const wrong of [{}, { ids: 'x' }, { ids: [5] }]) assert.throws(() => lib.ask('POST /api/library/hand/delete', wrong), told('bad-request')); await lib.close(); assert.deepEqual(open({ dir }).hands.list().map((h) => h.id), [ids[2], ids[0]]); assert.equal(open({ dir }).hands.put(hand({ seats: 2, play: 'BTN/SB r260, BB f' })), ids[1], 'it may come again')
})

test('the library without a file of a part, and with one that is broken: the rest works', () => {
  const broken = path.join(folder('parts'), 'study.js'); fs.writeFileSync(broken, 'throw new Error("no")'); const lib = open({ files: { study: broken, training: 'nowhere.js' } }); assert.equal(lib.hands.put(hand({ seats: 2, play: 'BTN/SB f' })).length, 8); assert.match(lib.log.join('\n'), /cannot be used \(study\): Error: no/); assert.match(lib.log.join('\n'), /no part "training"/); assert.match(lib.view().problem, SENTENCE)
})
