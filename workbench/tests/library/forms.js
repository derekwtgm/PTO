'use strict'
// One hand in six wordings, as different programs write finished hands. Made from the record of a hand, without the writer of the app, so that
// the reader (app/service/library/text.js) can be tried with thousands of hands. Every wording has its own habits: signs of the money, the order of
// ante and blinds in the first line, what the number behind "raises" means, where the winner stands, whether a bet that nobody called is told.
const RANKS = '23456789TJQKA', SUITS = 'cdhs', card = (c) => RANKS[Math.floor(c / 4)] + SUITS[c % 4]
const STREET = ['FLOP', 'TURN', 'RIVER'], sum = (list) => list.reduce((a, b) => a + b, 0)
/** Who has paid a blind out of turn (h.posts), in the words of a wording: [who, "small & big blinds", sum]; and the ante of a player without such chips. */
const late = (h) => (h.posts || []).map(({ seat, live, dead }) => [seat, live && dead ? 'small & big blinds' : live ? 'big blind' : 'small blind', live + dead]), anteOf = (h, p) => p.ante - (h.posts?.find((x) => x.seat === p.seat)?.dead || 0), isLate = (h, p) => h.posts?.some((x) => x.seat === p.seat)
const group = (digits, sign) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, sign)
/** Money in cents (chips) as text. How a wording writes it: before, after the number; point and thousands; and how many chips make one unit. */
const money = ({ before = '', after = '', point = '.', thousands = '', per = 1, always = false }) => (x) => {
  const units = Math.floor(x / per), rest = per > 1 ? String(Math.round(x % per)).padStart(String(per).length - 1, '0') : ''
  return before + group(String(units), thousands) + (per > 1 && (always || Number(rest)) ? point + rest : '') + after
}

/** Everything a wording needs to know about the course of a hand: for each action the bet before and after it, and what was not called at the end. */
function course(h) {
  const bet = new Map(h.players.map((p) => [p.seat, p.blind])), paid = new Map(h.players.map((p) => [p.seat, p.ante + p.blind])), won = new Map(h.winners.map((w) => [w.seat, w.amount])); let street = 'preflop', top = Math.max(h.bb, h.straddle)
  const actions = h.actions.map((a) => {
    if (a.street !== street) { street = a.street; top = 0; for (const k of bet.keys()) bet.set(k, 0) }
    const had = bet.get(a.seat), last = top; bet.set(a.seat, had + a.paid); paid.set(a.seat, paid.get(a.seat) + a.paid); top = Math.max(top, had + a.paid); return { ...a, had, to: had + a.paid, last }
  })
  const back = h.players.map((p) => ({ seat: p.seat, amount: p.stack - p.before + paid.get(p.seat) - (won.get(p.seat) || 0) })).filter((x) => x.amount), folded = new Set(h.actions.filter((a) => a.type === 'fold').map((a) => a.seat))
  return { actions, back, won, live: h.players.filter((p) => !folded.has(p.seat)) }
}

/**
 * o: { names (seat -> name), number, at (time as text of this wording), money (see above), noise() -> lines that do not matter, hero (seat or null), show (all cards at the showdown, or only those that won) }
 * Each wording returns the lines of the hand.
 */
const FORMS = {
  /** "alice: raises $2 to $3", uncalled bets are told, summary with seats. */
  colon(h, o) {
    const m = o.money, { actions, back, won, live } = course(h), out = [], n = (s) => o.names.get(s), cash = h.kind === 'cash', from = h.players.findIndex((p) => p.seat > h.dealer), order = from < 0 ? h.players : [...h.players.slice(from), ...h.players.slice(0, from)]
    out.push(cash ? 'Hand #' + o.number + ":  Hold'em No Limit (" + m(h.sb) + '/' + m(h.bb) + ' USD) - ' + o.at + ' ET' : 'Hand #' + o.number + ": Tournament #7788, $1.00+$0.10 USD Hold'em No Limit - Level IV (" + m(h.sb) + '/' + m(h.bb) + ') - ' + o.at + ' ET', "Table '7788 12' 8-max Seat #" + (h.dealer + 1) + ' is the button')
    for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + ' (' + m(p.before) + ' in chips) ')
    for (const p of order) if (anteOf(h, p)) out.push(n(p.seat) + ': posts the ante ' + m(anteOf(h, p)) + (anteOf(h, p) === p.before ? ' and is all-in' : ''))
    for (const [s, what, x] of late(h)) { const p = h.players.find((y) => y.seat === s); out.push(n(s) + ': posts ' + what + ' ' + m(x) + (p.ante + p.blind === p.before ? ' and is all-in' : '')) }
    for (const p of order) if (p.blind && !isLate(h, p)) out.push(n(p.seat) + ': posts ' + (p.position.endsWith('SB') ? 'small blind ' : p.position === 'BB' ? 'big blind ' : 'straddle ') + m(p.blind) + (p.ante + p.blind === p.before ? ' and is all-in' : ''))
    out.push('*** HOLE CARDS ***'); const own = h.players.find((p) => p.seat === o.hero); if (own) out.push('Dealt to ' + n(o.hero) + ' [' + own.cards.map(card).join(' ') + ']')
    let k = 0; const open = (street) => { while (k < street) { k++; const at = k + 2, first = h.board.slice(0, k === 1 ? 3 : at - 1).map(card).join(' '); out.push('*** ' + STREET[k - 1] + ' *** [' + first + ']' + (k > 1 ? ' [' + card(h.board[at - 1]) + ']' : '')) } }
    for (const a of actions) { open(['preflop', 'flop', 'turn', 'river'].indexOf(a.street)); out.push(...o.noise()); const end = a.allIn ? ' and is all-in' : ''; out.push(n(a.seat) + ': ' + (a.type === 'fold' ? 'folds ' : a.type === 'check' ? 'checks ' : a.type === 'call' ? 'calls ' + m(a.paid) + end : a.last ? 'raises ' + m(a.to - a.last) + ' to ' + m(a.to) + end : 'bets ' + m(a.to) + end)) }
    open(Math.max(0, h.board.length - 2)); for (const b of back) out.push('Uncalled bet (' + m(b.amount) + ') returned to ' + n(b.seat))
    if (h.showdown) { out.push('*** SHOW DOWN ***'); for (const p of live) out.push(n(p.seat) + ': ' + (o.show || won.has(p.seat) ? 'shows [' + p.cards.map(card).join(' ') + '] (a hand)' : 'mucks hand')) }
    for (const [s, x] of won) { const side = x > 3 ? Math.floor(x / 3) : 0; if (side) out.push(n(s) + ' collected ' + m(side) + ' from side pot'); out.push(n(s) + ' collected ' + m(x - side) + ' from ' + (side ? 'main ' : '') + 'pot') }
    if (!h.showdown) out.push(n(live[0].seat) + ": doesn't show hand ")
    out.push('*** SUMMARY ***', 'Total pot ' + m(sum([...won.values()]) + h.rake) + ' | Rake ' + m(h.rake) + ' '); if (h.board.length) out.push('Board [' + h.board.map(card).join(' ') + ']')
    for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + (p.seat === h.dealer ? ' (button)' : '') + (won.has(p.seat) ? ' collected (' + m(won.get(p.seat)) + ')' : live.includes(p) ? ' lost' : " folded before Flop (didn't bet)"))
    return out
  },
  /** "alice raises 0.04€ to 0.06€": no colons, the ante is the first number of the first line, nothing is said about uncalled bets. */
  plain(h, o) {
    const m = o.money, { actions, won, live } = course(h), out = [], n = (s) => o.names.get(s), cash = h.kind === 'cash', stakes = cash ? m(h.sb) + '/' + m(h.bb) : h.ante + '/' + h.sb + '/' + h.bb
    out.push((cash ? 'CashGame' : 'Tournament "Evening #3 "gold"" buyIn: 0.90€ + 0.10€ level: 4') + ' - HandId: #' + o.number + ' - Holdem no limit (' + stakes + ') - ' + o.at + ' UTC', "Table: 'Nice 05' 8-max (real money) Seat #" + (h.dealer + 1) + ' is the button')
    for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + ' (' + m(p.before) + ')')
    out.push('*** ANTE/BLINDS ***'); for (const p of h.players) if (anteOf(h, p)) out.push(n(p.seat) + ' posts ante ' + m(anteOf(h, p))); for (const p of h.players) if (p.blind && !isLate(h, p)) out.push(n(p.seat) + ' posts ' + (p.position.endsWith('SB') ? 'small blind ' : p.position === 'BB' ? 'big blind ' : 'straddle ') + m(p.blind))
    for (const [s, what, x] of late(h)) out.push(n(s) + ' posts ' + what + ' ' + m(x) + ' out of position')
    const own = h.players.find((p) => p.seat === o.hero); if (own) out.push('Dealt to ' + n(o.hero) + ' [' + own.cards.map(card).join(' ') + ']'); out.push('*** PRE-FLOP *** ')
    let k = 0; const open = (street) => { while (k < street) { k++; const at = k + 2; out.push('*** ' + STREET[k - 1] + ' *** [' + h.board.slice(0, k === 1 ? 3 : at - 1).map(card).join(' ') + ']' + (k > 1 ? '[' + card(h.board[at - 1]) + ']' : '')) } }
    for (const a of actions) { open(['preflop', 'flop', 'turn', 'river'].indexOf(a.street)); out.push(...o.noise()); const end = a.allIn ? ' and is all-in' : ''; out.push(n(a.seat) + (a.type === 'fold' ? ' folds' : a.type === 'check' ? ' checks' : a.type === 'call' ? ' calls ' + m(a.paid) + end : a.last ? ' raises ' + m(a.to - a.last) + ' to ' + m(a.to) + end : ' bets ' + m(a.to) + end)) }
    open(Math.max(0, h.board.length - 2)); if (h.showdown) { out.push('*** SHOW DOWN ***'); for (const p of live) if (o.show || won.has(p.seat)) out.push(n(p.seat) + ' shows [' + p.cards.map(card).join(' ') + '] (One pair : 2)') }
    for (const [s, x] of won) out.push(n(s) + ' collected ' + m(x) + ' from pot')
    out.push('*** SUMMARY ***', 'Total pot ' + m(sum([...won.values()]) + h.rake) + ' | ' + (h.rake ? 'Rake ' + m(h.rake) : 'No rake')); if (h.board.length) out.push('Board: [' + h.board.map(card).join(' ') + ']')
    for (const [s, x] of won) out.push('Seat ' + (s + 1) + ': ' + n(s) + ' won ' + m(x)); return out
  },
  /** "alice raises [$2.50]": what is added to the pot; cards with commas; the winner stands behind the summary. */
  added(h, o) {
    const m = o.money, { actions, back, won, live } = course(h), out = [], n = (s) => o.names.get(s), cards = (list) => '[ ' + list.map(card).join(', ') + ' ]', uncalled = new Map(back.map((b) => [b.seat, b.amount]))
    out.push('***** Hand History for Game ' + o.number + ' *****', m(h.sb) + '/' + m(h.bb) + ' Blinds No Limit Holdem - *** ' + o.at, (h.kind === 'cash' ? '' : 'Tournament #55 ') + 'Table Athens 8 Max (Real Money)', 'Seat ' + (h.dealer + 1) + ' is the button', 'Total number of players : ' + h.players.length + '/8')
    for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + ' ( ' + m(p.before) + ' )'); for (const p of h.players) if (p.ante) out.push(n(p.seat) + ' posts ante [' + m(p.ante) + ']')
    for (const p of h.players) if (p.blind) out.push(n(p.seat) + ' posts ' + (p.position.endsWith('SB') ? 'small blind' : p.position === 'BB' ? 'big blind' : 'straddle') + ' [' + m(p.blind) + '].')
    out.push('** Dealing down cards **'); const own = h.players.find((p) => p.seat === o.hero); if (own) out.push('Dealt to ' + n(o.hero) + ' ' + cards(own.cards))
    let k = 0; const open = (street) => { while (k < street) { k++; out.push('** Dealing ' + STREET[k - 1].toLowerCase() + ' ** ' + cards(k === 1 ? h.board.slice(0, 3) : [h.board[k + 1]])) } }
    for (const a of actions) { open(['preflop', 'flop', 'turn', 'river'].indexOf(a.street)); out.push(...o.noise()); out.push(n(a.seat) + ' ' + (a.type === 'fold' ? 'folds' : a.type === 'check' ? 'checks' : a.type === 'call' ? 'calls [' + m(a.paid) + ']' : a.allIn ? 'is all-In  [' + m(a.paid) + ']' : a.last ? 'raises [' + m(a.paid) + ']' : 'bets [' + m(a.paid) + ']')) }
    open(Math.max(0, h.board.length - 2)); out.push('** Summary **'); if (h.showdown) for (const p of live) out.push(n(p.seat) + (o.show || won.has(p.seat) ? ' shows ' : ' did not show his hand') + (o.show || won.has(p.seat) ? cards(p.cards) : ''))
    // here the chips that nobody called are counted as won
    for (const p of live) { const x = (won.get(p.seat) || 0) + (uncalled.get(p.seat) || 0); if (x) out.push(n(p.seat) + ' collected [ ' + m(x) + ' ]') }
    return out
  },
  /** "alice raises to $3", the button after the blinds, "wins the pot", the time before the day. */
  to(h, o) {
    const m = o.money, { actions, back, won, live } = course(h), out = [], n = (s) => o.names.get(s), [day, clock] = o.at.split(' ')
    out.push('Game #' + o.number + ': ' + (h.kind === 'cash' ? 'Table Foo (8 max)' : '$1 + $0.10 Sit & Go (4455), Table 1') + ' - ' + m(h.sb) + '/' + m(h.bb) + (h.ante ? ' Ante ' + m(h.ante) : '') + " - No Limit Hold'em - " + clock + ' ET - ' + day)
    for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + ' (' + m(p.before) + ')'); for (const p of h.players) if (p.ante) out.push(n(p.seat) + ' antes ' + m(p.ante).replace(/^/, '') )
    for (const p of h.players) if (p.blind) out.push(n(p.seat) + ' posts the ' + (p.position.endsWith('SB') ? 'small blind' : p.position === 'BB' ? 'big blind' : 'straddle') + ' of ' + m(p.blind) + (p.ante + p.blind === p.before ? ', and is all in' : ''))
    out.push('The button is in seat #' + (h.dealer + 1), '*** HOLE CARDS ***'); const own = h.players.find((p) => p.seat === o.hero); if (own) out.push('Dealt to ' + n(o.hero) + ' [' + own.cards.map(card).join(' ') + ']')
    let k = 0; const open = (street) => { while (k < street) { k++; const at = k + 2; out.push('*** ' + STREET[k - 1] + ' *** [' + h.board.slice(0, k === 1 ? 3 : at - 1).map(card).join(' ') + ']' + (k > 1 ? ' [' + card(h.board[at - 1]) + ']' : '') + ' (Total Pot: $7, 2 Players)') } }
    for (const a of actions) { open(['preflop', 'flop', 'turn', 'river'].indexOf(a.street)); out.push(...o.noise()); const end = a.allIn ? ', and is all in' : ''; out.push(n(a.seat) + ' ' + (a.type === 'fold' ? 'folds' : a.type === 'check' ? 'checks' : a.type === 'call' ? 'calls ' + m(a.paid) + end : a.last ? 'raises to ' + m(a.to) + end : 'bets ' + m(a.to) + end)) }
    open(Math.max(0, h.board.length - 2)); for (const b of back) out.push('Uncalled bet of ' + m(b.amount) + ' returned to ' + n(b.seat))
    if (h.showdown) { out.push('*** SHOW DOWN ***'); for (const p of live) out.push(n(p.seat) + (o.show || won.has(p.seat) ? ' shows [' + p.cards.map(card).join(' ') + '] a pair of Kings' : ' mucks')) }
    for (const [s, x] of won) out.push(n(s) + ' wins the pot (' + m(x) + ')' + (h.showdown ? ' with a pair of Kings' : '')); out.push('*** SUMMARY ***', 'Total pot ' + m(sum([...won.values()]) + h.rake) + ' | Rake ' + m(h.rake)); if (h.board.length) out.push('Board: [' + h.board.map(card).join(' ') + ']')
    for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + (p.seat === h.dealer ? ' (button)' : '') + (live.includes(p) ? ' did not show' : ' folded before the Flop')); return out
  },
  /** The players are called by their places, "Raises $4 to $6", "All-in $20", open cards of everybody. */
  places(h, o) {
    const m = o.money, { actions, back, won, live } = course(h), out = [], n = (s) => { const p = h.players.find((x) => x.seat === s), name = p.position === 'BTN' ? 'Dealer' : p.position.endsWith('SB') ? 'Small Blind' : p.position === 'BB' ? 'Big Blind' : p.position; return name + (s === o.hero ? ' [ME]' : '') }
    out.push('Hand #' + o.number + ' TBL#12345678 HOLDEM No Limit - ' + o.at); for (const p of h.players) out.push('Seat ' + (p.seat + 1) + ': ' + n(p.seat) + ' (' + m(p.before) + ' in chips)')
    out.push(n(h.dealer) + '  : Set dealer [' + (h.dealer + 1) + '] '); for (const p of h.players) if (anteOf(h, p)) out.push(n(p.seat) + '  : Ante chip ' + m(anteOf(h, p)) + ' ')
    for (const { seat, live, dead } of h.posts || []) { if (dead) out.push(n(seat) + '  : Posts dead chip ' + m(dead) + ' '); if (live) out.push(n(seat) + '  : Posts chip ' + m(live) + ' ') }
    for (const p of h.players) if (p.blind && !isLate(h, p)) out.push(n(p.seat) + '  : ' + (p.position.endsWith('SB') ? 'Small Blind ' : p.position === 'BB' ? 'Big blind ' : 'Straddle ') + m(p.blind) + ' '); out.push('*** HOLE CARDS ***'); for (const p of h.players) out.push(n(p.seat) + '  : Card dealt to a spot [' + p.cards.map(card).join(' ') + '] ')
    let k = 0; const open = (street) => { while (k < street) { k++; const at = k + 2; out.push('*** ' + STREET[k - 1] + ' *** [' + h.board.slice(0, k === 1 ? 3 : at - 1).map(card).join(' ') + ']' + (k > 1 ? ' [' + card(h.board[at - 1]) + ']' : '')) } }
    for (const a of actions) { open(['preflop', 'flop', 'turn', 'river'].indexOf(a.street)); out.push(...o.noise()); out.push(n(a.seat) + '  : ' + (a.type === 'fold' ? 'Folds' : a.type === 'check' ? 'Checks' : a.allIn ? (a.type === 'raise' && a.last ? 'All-in(raise) ' + m(a.paid) + ' to ' + m(a.to) : 'All-in ' + m(a.paid)) : a.type === 'call' ? 'Calls ' + m(a.paid) : a.last ? 'Raises ' + m(a.paid) + ' to ' + m(a.to) : 'Bets ' + m(a.paid)) + ' ') }
    open(Math.max(0, h.board.length - 2)); for (const b of back) out.push(n(b.seat) + '  : Return uncalled portion of bet ' + m(b.amount) + ' '); if (h.showdown) for (const p of live) out.push(n(p.seat) + '  : Showdown [' + p.cards.map(card).join(' ') + '] (High Card)'); else out.push(n(live[0].seat) + '  : Does not show [' + live[0].cards.map(card).join(' ') + '] (High Card)')
    for (const [s, x] of won) out.push(n(s) + '  : Hand result ' + m(x) + ' '); out.push('Enter(Auto), Leave(Auto)', '*** SUMMARY ***', 'Total Pot(' + m(sum([...won.values()]) + h.rake) + ')'); if (h.board.length) out.push('Board [' + h.board.map(card).join(' ') + ']'); for (const p of h.players) out.push('Seat+' + (p.seat + 1) + ': ' + n(p.seat) + ' [Does not show]'); return out
  },
}
/** The same as "colon", but the number behind "raises" is the new bet, without a word about it; dashes instead of stars, and the winner only in the summary. */
FORMS.bare = (h, o) => {
  const lines = FORMS.colon(h, o).map((x) => x.replace(/ raises \S+ to /, ' raises ').replace(/^\*\*\* (.+?) \*\*\*/, '--- $1 ---')), m = o.money, { won } = course(h)
  return lines.filter((x) => !/ collected \S+ from /.test(x)).map((x) => { const s = /^Seat (\d): /.exec(x), got = s && won.get(Number(s[1]) - 1); return got && / collected /.test(x) ? x.replace(/ collected .*/, ' showed and won (' + m(got) + ') with a pair') : x })
}

module.exports = { FORMS, money, card, course }
