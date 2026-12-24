'use strict'
// With the same seed a table of 6.13 deals what it dealt in 6.12, and with the old way of deciding it plays the same hands to the last chip.
// fixtures/cards-6.12.json was recorded with the tables of 6.12 and the stand-in solver of its tests, which is brain539 of helpers.js.
const test = require('node:test'), assert = require('node:assert/strict'), { createHash } = require('node:crypto')
const { think, game, Luck, anything, choose } = require('./helpers.js')
const { games } = require('./fixtures/cards-6.12.json')

const tell = (g) => { const t = g.t; return [g.round, t.hand, t.blinds.sb + '/' + t.blinds.bb + '/' + t.blinds.ante, t.dealer, t.players.map((p) => p.cards.join('-')).join(' '), t.board.join('-'), g.actions.map((a) => a.seat + a.type[0] + (a.amount || '')).join(' '), t.players.map((p) => p.stack).join(' ')].join('|') }
const name = ({ config: c, seed }) => c.mode + ', ' + c.seats + ' players, ' + c.stackBB + ' BB, seed ' + seed

test('the recording covers practice hands and tournaments, with 8 and with 6 players', () => assert.deepEqual([...new Set(games.map((x) => x.config.mode + x.config.seats))].sort(), ['practice6', 'practice8', 'tournament6', 'tournament8']))

for (const x of games) test('the old way of deciding plays every hand as in 6.12: ' + name(x), () => {
  const g = game({ ...x.config, solver: '5.39' }, { id: x.table, seed: x.seed }), all = []; let n = 0
  while (all.length < x.hands) { if (g.deal() === 'won') continue; while (g.playing) { const k = g.issue(++n, 0); g.commit(k, { reply: think(k) }, 1) } all.push(tell(g)); const k = all.length - 1; if (k < x.first.length) assert.equal(all[k], x.first[k]) }
  assert.equal(n, x.actions); assert.equal(createHash('sha256').update(all.join('\n')).digest('hex'), x.sha256)
})

for (const x of games) test('the new way of deciding is dealt the same cards: ' + name(x), () => {
  for (const style of [1, 4]) {
    const g = game(x.config, { id: x.table, seed: x.seed }), luck = new Luck(style); let same = 0, boards = 0
    for (const line of x.dealt) {
      if (g.deal() === 'won') break
      while (g.playing) { const a = anything(g.t, luck, style), k = g.issue(1, 0); g.commit(k, { reply: choose(k, a.type, a.amount) }, 1) }
      const [round, hand, dealer, cards, board] = line.split('|'), mine = g.t.players.map((p) => p.cards.join('-')).join(' '), own = g.t.board.join('-')
      if (x.config.mode === 'tournament' && (/^ |  | $/.test(cards) || /^ |  | $/.test(mine))) break          // somebody is out: from here on the cards go to other seats
      assert.deepEqual([g.round, g.t.hand, g.t.dealer, mine], [Number(round), Number(hand), Number(dealer), cards]); same++
      const [short, long] = [own, board].sort((a, b) => a.length - b.length); assert.ok(long.startsWith(short), 'hand ' + hand + ': ' + own + ' and ' + board); boards += short !== ''
    }
    assert.ok(x.config.mode === 'practice' ? same === x.dealt.length && boards > 10 : same >= 1, same + ' hands, ' + boards + ' boards')
  }
})
